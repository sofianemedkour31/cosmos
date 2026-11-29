/* Parcours complets : 20 lots, 60 étoiles, 3 épreuves par secteur.
   Les records historiques des boss du relais de BIP restent dans records.bosses. */
const ALL_LOTS = Object.keys(PLANETS).map(Number).sort((a,b) => a-b);
const TOTAL_STARS = ALL_LOTS.length * 3;
let TEACHER_SECTOR = 'all';
for (const lot of ALL_LOTS) LOTS[lot] = {...PLANETS[lot]};
for (const sector of SECTORS) sector.playable = true;

function trialCleared(sector, phase, records = REC()) {
  return sector === 1 ? Boolean(records.bosses?.[phase])
    : Boolean(records.sectorTrials?.[sector]?.[phase] || records.sectorsDone?.[sector]);
}
function sectorDone(i) { return trialCleared(i, 3); }
function sectorOpen(i) {
  if (i <= 0) return true;
  if (sectorStarted(i)) return true; // Reprise d'une partie commencée avant l'extension.
  return sectorOpen(i-1) && sectorDone(i-1);
}
function currentSector() {
  const started = SECTORS.map((s,i) => i).filter(i => sectorStarted(i) || sectorDone(i));
  const from = started.length ? Math.max(...started) : 0;
  for (let i=from; i<SECTORS.length; i++) if (sectorOpen(i) && !sectorDone(i)) return i;
  return SECTORS.findIndex((s,i) => sectorOpen(i) && !sectorDone(i)) >= 0
    ? SECTORS.findIndex((s,i) => sectorOpen(i) && !sectorDone(i)) : 6;
}
function chapter(i = SECTOR_VIEW) {
  return [1,2,3].find(p => !trialCleared(i,p)) || 4;
}
function enoughStars(phase, i = SECTOR_VIEW) {
  return SECTORS[i].lots.every(lot => peek(lot,phase).star);
}
function starAvailable(lot, phase) {
  const i=sectorOf(lot);
  return sectorOpen(i) && (phase===1 || (peek(lot,phase-1).star && trialCleared(i,phase-1)));
}
function planetLocked(lot) {
  const i=sectorOf(lot), list=SECTORS[i].lots, pos=list.indexOf(lot);
  return !sectorOpen(i) || (pos>0 && !starCount(list[pos-1]));
}
function recommended(i = SECTOR_VIEW) {
  const phase=chapter(i), sc=SECTORS[i];
  if (phase<=3) {
    for (const lot of sc.lots) if (!planetLocked(lot) && starAvailable(lot,phase) && !peek(lot,phase).star) return lot;
    if (enoughStars(phase,i) && grimoireReady(phase)) return i===1 ? 'boss' : 'gate';
    return sc.lots.find(l => starAvailable(l,phase)) || sc.lots[0];
  }
  return i===1 ? 'sector3' : 'gate';
}
function trialInfo(i,phase) {
  if (i===1) return {...BOSSES[phase], sectorIndex:i, phase, captives:captivesOf('boss',phase), article:bossTheLegacy(phase)};
  const sc=SECTORS[i], g=sc.guardian;
  return {name:g.name, short:g.name, article:g.name, sectorIndex:i, phase, sector:sc.name,
    intro:phase===3 ? 'Dernière épreuve ! Rends leur voix à mes signaux pour libérer mon prisonnier.'
      : `Voici mon épreuve ${phase}. Montre-moi que tu sais lire les signaux de ce secteur !`,
    win:phase===3 ? `${sc.name} retrouve sa voix !` : `Épreuve ${phase} réussie ! L’étoile ${phase+1} est ouverte sur les planètes du secteur.`,
    captives:captivesOf('sector',i)};
}
function bossTheLegacy(n) { return ({1:'Le Gardien',2:'Le Pirate',3:'L’Amiral'})[n]; }
function trialSprite(i,phase,px=4) { return i===1 ? foeCanvas(`boss${phase}`,0,px) : guardianCanvas(i,px); }
function renderFoe(foe,px=5) {
  return Number.isInteger(foe.guardianSector) ? trialSprite(foe.guardianSector,foe.phase,px) : foeCanvas(foe.sprite,foe.lot,px);
}
function goHome() { openSector(currentSector()); }
function openSector(i,sel) {
  i=Math.max(0,Math.min(6,Number(i)));
  SECTOR_VIEW=i;
  if (i===1) return openMap(sel);
  PREVIEW_SEL=sel ?? recommended(i);
  if (![...SECTORS[i].lots,'gate'].includes(PREVIEW_SEL)) PREVIEW_SEL=SECTORS[i].lots[0];
  go('map',el => renderJourneyMap(el,i),`[data-node="${PREVIEW_SEL}"]`);
}
function renderJourneyMap(el,i) {
  playMusic('map');
  const sc=SECTORS[i], phase=Math.min(3,chapter(i)), done=sectorDone(i), open=sectorOpen(i);
  const scene=h('div',{class:'scene',role:'group','aria-label':`Carte du secteur ${i+1} : ${sc.name}`});
  const bg=h('canvas',{class:'scene-bg',width:192,height:108,'aria-hidden':'true'});
  sceneBackdrop(bg,{seed:30+i*7,tint:sc.tint,decor:sc.decor});scene.append(bg);
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 100 100');svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('aria-hidden','true');
  sc.layout.slice(1).forEach(([,x,y],k) => {
    const [,x0,y0]=sc.layout[k], l=document.createElementNS(svg.namespaceURI,'line');
    for (const [a,v] of Object.entries({x1:x0,y1:y0,x2:x,y2:y,stroke:'#ffe6a088','stroke-dasharray':'1.6 1.6','vector-effect':'non-scaling-stroke'})) l.setAttribute(a,v);
    l.style.strokeWidth='2px';svg.append(l);
  });scene.append(svg);
  for (const [id,x,y] of sc.layout) {
    const gate=id==='gate', locked=gate ? !open || !enoughStars(phase,i) || !grimoireReady(phase) : planetLocked(id);
    const art=gate ? trialSprite(i,phase,2.6) : planetCanvas(id,{stars:starCount(id),px:2});
    const button=h('button',{class:'node',type:'button','data-node':id,'data-locked':locked,
      'data-done':gate && done,'aria-pressed':String(id)===String(PREVIEW_SEL),
      style:`left:${x}%;top:${y}%;--px:var(${gate?'--nb':'--np'})`,
      'aria-label':gate ? `Gardien du secteur : ${sc.guardian.name}` : `${PLANETS[id].name}, lot ${id}, ${starCount(id)} étoiles sur 3`,
      onclick:() => {sfx('move');selectJourneyNode(i,id);}},
      h('span',{class:'node-art'},art,gate && !done ? captiveBubble(captivesOf('sector',i)) : null,
        !gate && locked ? h('span',{class:'lock','aria-hidden':'true'},'☁') : null,
        id===recommended(i) ? h('span',{class:'lock rec blink','aria-hidden':'true'},'▼') : null),
      h('span',{class:'node-label'},gate ? done?'Gardien vaincu':`Épreuve ${phase}` : PLANETS[id].name),
      gate ? null : h('span',{class:'node-stars','aria-hidden':'true'},'★'.repeat(starCount(id))+'☆'.repeat(3-starCount(id))));
    scene.append(button);
  }
  scene.append(h('div',{class:'token'},h('div',{class:'float',style:'--px:var(--tp)'},heroCanvas(SLOT.look,2.2)),h('div',{class:'float d2',style:'--px:var(--tb)'},bipCanvas(SLOT.look.bip,1.6))));
  const pips=h('div',{class:'chapter-pips','aria-label':'Épreuves du gardien'},[1,2,3].map(p =>
    h('span',{class:'pip','data-state':trialCleared(i,p)?'done':p===phase?'now':'todo'},trialCleared(i,p)?'✓':String(p))));
  el.append(hud([h('button',{class:'btn small blue',type:'button',onclick:openGalaxy},h('span',{class:'ico','aria-hidden':'true'},'🌌'),'Galaxie')]),
    h('div',{class:'chapter-bar'},h('div',{},h('p',{class:'kicker'},`Secteur ${i+1} · ${sc.name}`),
      h('h2',{tabindex:'-1'},!open?'Aperçu du secteur':done?'Secteur libéré !':`Épreuve ${phase} — ${sc.guardian.name}`)),pips,sectorNav(i)),
    ...(!open ? [h('div',{class:'win dialog'},h('p',{class:'dialog-text'},`Termine les trois épreuves du secteur ${i} pour ouvrir ces missions.`))] : []),
    scene,h('div',{class:'win info',id:'map-info','aria-live':'polite'}));
  selectJourneyNode(i,PREVIEW_SEL,true);
}
function selectJourneyNode(i,id,initial=false) {
  PREVIEW_SEL=id;
  const el=screen('map'),sc=SECTORS[i],phase=Math.min(3,chapter(i)),gate=id==='gate';
  $$('.node',el).forEach(b => b.setAttribute('aria-pressed',b.dataset.node===String(id)));
  const pos=sc.layout.find(([k]) => k===id), token=$('.token',el);
  if (pos && token) {token.style.left=`${pos[1]}%`;token.style.top=`${pos[2]-9}%`;}
  const panel=$('#map-info',el),open=sectorOpen(i),info=trialInfo(i,phase),done=sectorDone(i);
  let title,text,action;
  if (!gate) {
    const p=PLANETS[id];title=p.title;
    text=planetLocked(id) ? !open ? `Termine le secteur ${i} pour atterrir ici.` : `Gagne une étoile sur ${PLANETS[id-1].name} pour dissiper le brouillard.`
      : id===1 ? 'Écoute et lis les voyelles, puis écris-les une par une. On prépare la lecture des mots.' : 'Entraîne-toi, écris le signal, puis gagne les trois étoiles.';
    action=planetLocked(id) ? h('span',{class:'badge'},'🔒 Verrouillé') : h('button',{class:'btn big',type:'button',onclick:() => openCamp(id)},'Atterrir');
  } else {
    title=info.name;
    if (done) {
      text=i===6 && SECTORS.every((s,k)=>sectorDone(k)) ? 'Toute la galaxie a retrouvé sa voix ! Les 60 étoiles sont allumées.' : `${sc.name} est libéré. Tu peux réviser ou continuer le voyage.`;
      action=h('div',{class:'row-actions'},
        h('button',{class:'btn big',type:'button',onclick:() => i<6?openSector(i+1):openGalaxy()},i<6?'Secteur suivant ▶':'Voir la galaxie'),
        h('button',{class:'btn blue',type:'button',onclick:() => startTrial(i,3)},'Rejouer le gardien'));
    } else if (!open || !enoughStars(phase,i)) {
      text=!open ? `Termine le secteur ${i} pour ouvrir ces épreuves.` : `Gagne l’étoile ${phase} sur ${sc.lots.map(l=>PLANETS[l].name).join(', ')} pour affronter le gardien.`;
      action=h('span',{class:'badge'},'🔒 Verrouillé');
    } else if (!grimoireReady(phase)) {
      text=`Apprends ces sorts en patrouille : ${missingText(missingSpells(phase))}.`;
      action=h('button',{class:'btn big blue',type:'button',onclick:() => openCamp(sc.lots[0],phase)},'📘 Aller en patrouille');
    } else {
      text=`${info.intro} ${phase<3?`Cette victoire ouvrira l’étoile ${phase+1}.`:`Tu pourras libérer ${namesOf(info.captives)} !`}`;
      action=h('button',{class:'btn big',type:'button',onclick:() => startTrial(i,phase)},'⚔ Affronter');
    }
  }
  panel.replaceChildren(h('div',{class:'info-art'},gate?trialSprite(i,phase,2.6):planetCanvas(id,{stars:starCount(id),px:1.6})),
    h('div',{},h('p',{class:'kicker'},gate?`Gardien · épreuve ${phase}/3`:`Planète · lot ${id}`),
      h('h3',{},title,' ',sayBtn(`${title}. ${text}`)),h('p',{},text),
      !gate?h('div',{class:'chips','aria-label':'Sons de la planète'},PLANETS[id].graphemes.split(' ').map(g=>h('span',{class:'chip'},g))):null),action);
  if (!initial) say(`${title}. ${text}`);
}
function startTrial(i,phase) {
  if (!sectorOpen(i) || (!trialCleared(i,phase) && (!enoughStars(phase,i) || !grimoireReady(phase)))) return;
  SECTOR_VIEW=i;startBattle('boss',{number:phase,sector:i});
}
function openCamp(lot,palier) {
  SECTOR_VIEW=sectorOf(lot);
  if (planetLocked(lot)) {openSector(SECTOR_VIEW,lot);return;}
  CAMP.lot=lot;
  CAMP.palier=palier || [1,2,3].find(n=>starAvailable(lot,n)&&!peek(lot,n).star) || [1,2,3].filter(n=>starAvailable(lot,n)).at(-1) || 1;
  go('camp',renderCamp);
}
function kindLabel(lot,kind) { return lot===1 ? kind==='words'?'suites de voyelles':'voyelles' : KIND[kind]; }
function writingOf(q) { return DATA.writing[q.word] || q.word; }
function makeQuestion(word,kind,lot,extras={}) { return {word,kind,lot,...extras}; }
function soundKey(value) {
  return (DATA.clips[value]?.ipa || norm(value)).replace(/ɡ/g,'g').replace(/œ̃/g,'ɛ̃').replace(/ʁ/g,'r');
}
function questionsFor(mode,stage,lot,palier) {
  if (mode==='boss'||mode==='patrol') return [];
  if (mode==='encoding') {
    const g=DATA.bank[lot][palier].A;
    return ['syllables','words'].flatMap(kind=>pickAdaptive(g[kind],3).map(word=>makeQuestion(word,kind,lot,{type:'encode'})));
  }
  if (mode==='sector') {
    const i=stage.sector??SECTOR_VIEW;
    return SECTORS[i].lots.flatMap((l,pos)=>['syllables','words'].map((kind,k)=>{
      const pool=DATA.bank[l][stage.number].A[kind],word=shuffled(pool)[0];
      return makeQuestion(word,kind,l,{type:(pos+k)%2?'read':'hear',options:choicesFor(word,pool)});
    }));
  }
  if (stage.kind==='dictation') {
    const d=DATA.dictation[lot].B;
    return [...d.syllables.slice(0,palier===1?3:5).map(word=>makeQuestion(word,'syllables',lot,{type:'dict',hint:DATA.hints[word]||''})),
      ...d.words.slice(0,palier).map(w=>makeQuestion(w.word,'words',lot,{type:'dict',hint:w.hint||''}))];
  }
  const g=DATA.bank[lot][palier][stage.variant];
  if (mode==='challenge') return shuffled(g[stage.kind]).map((word,i)=>makeQuestion(word,stage.kind,lot,{type:i%2?'read':'hear',options:choicesFor(word,g[stage.kind])}));
  return ['syllables','words'].flatMap(kind=>pickAdaptive(g[kind],3).map(word=>makeQuestion(word,kind,lot,{type:stage.practiceMode,options:choicesFor(word,g[kind])})));
}
function spellingHint(q,lot) { return DATA.hints[q.word] || ''; }
function instructionFor(q) {
  const prep=q.lot===1, unit=prep?(q.kind==='words'?'la suite de voyelles':'la voyelle'):(q.kind==='words'?'le mot':'la syllabe');
  if(q.type==='hear')return {icon:'🎧',text:'Écoute et trouve',voice:`Écoute, puis touche ${unit} écrite.`};
  if(q.type==='read')return {icon:'👁',text:'Lis et associe',voice:`Lis ${unit}, écoute les trois lectures, puis choisis la bonne.`};
  if(q.type==='encode')return {icon:'✎',text:'Écris le signal',voice:'Écoute, puis écris avec le clavier.'};
  return {icon:'✎',text:DICT_NAME,voice:'Écoute, puis écris sans modèle.'};
}
function showText(el,word,kind) {
  el.replaceChildren();const aid=SLOT.aid;
  if(kind==='syllables'||aid==='none'){el.textContent=word;return;}
  for(const [text,color] of DATA.groups[word]||[[word,'blue']]){
    const klass=color==='separator'?'':aid==='arcs'?(color==='silent'?'cg-silent':'cg-arc'):`cg-${color}`;
    el.append(h('span',{class:klass},text));
  }
}
function questItems(lot,palier) {
  const p=peek(lot,palier),nc=nextChallenge(lot,palier),bank=DATA.bank[lot][palier],out=[];
  const pd=m=>SLOT.meta.practice[`${lot}:${palier}:${m}`];
  out.push({sep:lot===1?'Préparation à la lecture · sans chrono':'Entraînement libre · sans chrono'});
  out.push({id:'hear',icon:'🎧',title:'Écoute et trouve',sub:'Écoute un signal, puis choisis ce qui est écrit.',state:pd('hear')?'done':'open',play:()=>startBattle('practice',{variant:'A',practiceMode:'hear'})});
  out.push({id:'read',icon:'👁',title:'Lis et associe',sub:'Lis, écoute trois lectures, choisis la bonne.',state:pd('read')?'done':'open',play:()=>startBattle('practice',{variant:'A',practiceMode:'read'})});
  out.push({sep:'Préparation'});
  out.push({id:'encoding',icon:'✎',title:'Écris le signal',sub:lot===1?'Écris des voyelles et des suites, une lettre par case.':'3 syllabes et 3 mots à écrire. Ouvre les défis.',state:p.encoded?'done':'next',play:()=>startBattle('encoding',{kind:'encoding'})});
  out.push({sep:'Grimoire · combat sans risque'});
  const missing=[];
  for(let lv=2;lv<=Math.min(3,palier+1);lv++)for(const k of ['syllables','words'])if(!learned(k,lv))missing.push(`${SPELLS[k][lv-1].name} ${spellCount(k,lv)}/${LEARN_GOAL}`);
  out.push({id:'patrol',icon:'📘',title:'Patrouille',sub:missing.length?`Apprends tes sorts : ${missing.join(' · ')}`:'Tous ces sorts sont appris. Entraîne-toi !',state:'open',play:()=>startBattle('patrol',{})});
  out.push({sep:'Défis · chrono · 1 erreur au plus'});
  for(const [v,k] of [['B','syllables'],['B','words'],['C','syllables'],['C','words']]){
    let state='locked',note='Réussis d’abord le défi précédent.';
    if(p[v][k]||p.star)state='done';else if(!p.encoded)note='Écris d’abord le signal.';
    else if(nc.variant===v&&nc.kind===k){state=nc.ready?'next':'tomorrow';note=nc.label;}
    out.push({id:v+k,icon:CHALLENGE[v].icon,title:`${CHALLENGE[v].name} · ${kindLabel(lot,k)}`,
      sub:`${bank[v][k].length} ${kindLabel(lot,k)} · ${LIMITS[k]} s de réponse`,state,note,play:()=>startBattle('challenge',{variant:v,kind:k})});
  }
  out.push({id:'dictation',icon:'★',title:DICT_NAME,sub:`${(palier===1?3:5)+palier} signaux à écrire · allume l’étoile !`,state:p.star?'done':nc.kind==='dictation'?'next':'locked',note:'Réussis d’abord Décollage et Grand saut.',play:()=>startBattle('challenge',{kind:'dictation'})});
  return out;
}
function campAdvice(lot,palier) {
  const p=peek(lot,palier),nc=nextChallenge(lot,palier),i=sectorOf(lot),ch=chapter(i);
  if(!starAvailable(lot,palier))return `Réussis l’épreuve ${palier-1} du gardien pour ouvrir cette étoile.`;
  if(p.star&&palier===ch&&enoughStars(ch,i)&&!grimoireReady(ch))return `Les planètes brillent ! Apprends ces sorts en patrouille : ${missingText(missingSpells(ch))}.`;
  if(p.star)return 'Cette étoile brille déjà ! Tu peux rejouer les entraînements et les patrouilles.';
  if(!p.encoded)return lot===1?'On écoute et on lit les voyelles. Puis on les écrit une par une pour préparer les défis !':'On s’entraîne, puis on écrit le signal pour ouvrir les défis !';
  if(nc.tomorrow)return nc.label;
  if(nc.kind==='dictation')return 'Dernière étape : écris le code de l’étoile pour l’allumer !';
  return `Prochain défi : ${CHALLENGE[nc.variant].name}, ${kindLabel(lot,nc.kind)}. Le chrono démarre après l’écoute.`;
}
function foeFor(mode,stage,lot) {
  const i=stage.sector??(lot?sectorOf(lot):SECTOR_VIEW);
  if(mode==='boss'){const info=trialInfo(i,stage.number);return {sprite:i===1?`boss${stage.number}`:SECTORS[i].guardian.shape,name:info.name,boss:true,guardianSector:i,phase:stage.number};}
  if(mode==='patrol')return {sprite:'zigzag',name:'Éclaireur du Silence',lot};
  if(mode==='practice')return {sprite:'target',name:'Cible d’entraînement'};
  if(mode==='encoding')return {sprite:'ondin',name:'Brouille-lettres',lot:'train'};
  if(mode==='sector')return {sprite:'gresillon',name:'Grésillon errant',lot:SECTORS[i].lots[0]};
  if(stage.kind==='dictation')return {sprite:'ondin',name:'Œil du Silence',lot};
  return stage.kind==='syllables'?{sprite:'gresillon',name:'Grésillon',lot}:{sprite:'zigzag',name:'Zigzag des ondes',lot};
}
function goalLines(mode,stage,n) {
  if(mode==='boss'){
    const i=stage.sector??SECTOR_VIEW,info=trialInfo(i,stage.number),lv=spellLevelMax(stage.number);
    return [`Épreuve ${stage.number}/3 : vide les ${BOSS_HP[stage.number]} PV du gardien avant de perdre les tiens.`,
      'Choisis une attaque : les mots frappent plus fort que les syllabes.',`Utilise des sorts appris de niveau ${lv}.`,
      i===1||stage.number===3?`Cette victoire libérera ${namesOf(info.captives)}.`:`Cette victoire ouvre l’étoile ${stage.number+1} des planètes du secteur.`];
  }
  if(mode==='patrol')return ['Le bouclier de BIP te protège : pas de perte de PV.',`Réussis un sort ${LEARN_GOAL} fois dans le temps pour l’apprendre.`,'Les réponses trop lentes ne comptent pas pour l’apprentissage.'];
  if(mode==='practice')return ['Entraînement libre : pas de chrono.','Si tu te trompes, BIP montre la bonne réponse.'];
  if(mode==='encoding')return [B.lot===1?'Écris trois voyelles et trois suites de voyelles, une lettre par case.':'Écris 3 syllabes et 3 mots.','BIP garde les lettres justes.'];
  if(mode==='sector')return [`Révision libre : ${n} signaux du secteur.`,'Pas de chrono.'];
  if(stage.kind==='dictation')return ['Écris chaque signal sans modèle.','Une erreur au plus dans les syllabes ; tous les mots doivent être justes.'];
  return [`Objectif : ${n-1} bonnes réponses sur ${n}.`,`Temps de réponse : ${LIMITS[stage.kind]} secondes.`,'Le chrono s’arrête pendant l’écoute.'];
}
async function bossCutIn(n) {
  const i=B.sector;
  if(i===1)return legacyBossCutIn(n);
  const cur=B,info=trialInfo(i,n);sfx('alarm');
  const ov=h('div',{class:'boss-alert',role:'alert','aria-label':`Alerte : ${info.name}`},h('div',{class:'ba-stripe'}),
    h('div',{class:'ba-mid'},pixelText('ALERTE BOSS',{px:5}),h('div',{class:'ba-sil'},trialSprite(i,n,6)),h('p',{class:'ba-name'},`${info.name} · épreuve ${n}`)),h('div',{class:'ba-stripe'}));
  GAME.append(ov);await wait(reduced()?500:2400);ov.remove();
}
function bossHint() {
  const n=B.stage.number,info=trialInfo(B.sector,n),lv=spellLevelMax(n),left=actionsLeft();
  return B.turn===0?`${info.name} résiste aux sorts faibles. Choisis un sort appris de niveau ${lv} !`
    :`Il te reste ${left} tours. Le gardien a encore ${B.bossHp} PV.`;
}
function castSpell(kind,level) {
  const lots=SECTORS[B.sector].lots,lot=B.mode==='patrol'?B.lot:shuffled(lots)[0];
  const pool=DATA.bank[lot][level][B.mode==='patrol'?'A':'B'][kind],fresh=pool.filter(w=>!B.seen.has(w));
  const word=shuffled(fresh.length?fresh:pool)[0];B.seen.add(word);
  const sp={...SPELLS[kind][level-1],level,kind,time:spellTime(kind,level)};B.spell=sp;
  B.questions.push(makeQuestion(word,kind,lot,{type:Math.random()<.5?'hear':'read',options:choicesFor(word,pool),spell:sp}));
  B.index=B.questions.length-1;drawQuestion();
}
async function finishBattle(timeout) {
  if(!B||B.finishing)return;
  if(B.mode!=='boss'||B.sector===1)return finishLegacyBattle(timeout);
  const R=B;R.finishing=true;R.accepting=false;pauseTimer();clearInterval(R.castTimer);
  const i=R.sector,p=R.stage.number,info=trialInfo(i,p),success=R.bossHp<=0,first=success&&!trialCleared(i,p);
  const before=rankInfo(SLOT.meta.earned).level;
  if(success){
    const records=REC();((records.sectorTrials||={})[i]||={})[p]=true;
    if(p===3)(records.sectorsDone||={})[i]=true;
    R.earned+=first?40:10;
  }
  SLOT.meta.earned+=R.earned;SLOT.meta.bestCombo=Math.max(SLOT.meta.bestCombo||0,R.maxCombo);persist();
  const after=rankInfo(SLOT.meta.earned),title=success?'Victoire !':'Le gardien résiste…';
  const line=success?info.win:`Il lui reste ${R.bossHp} PV. Entraîne-toi en patrouille, puis reviens !`;
  const next=()=>{
    if(first&&p===3)openRescue(info.captives,()=>openSector(i,'gate'));
    else openSector(i,'gate');
  };
  if(success)await bossExplode();
  if(B!==R)return;
  cancelBattle();
  go('results',el=>renderResults(el,{success,title,line,next,reward:first?{kind:'sectorTrial',sector:i,phase:p}:null,
    good:R.used.filter(u=>u.correct).length,total:R.used.length,combo:R.maxCombo,earned:R.earned,
    levelUp:after.level>before?after:null,foe:R.foe,mode:R.mode,R}));
}
function renderResults(el,r) {
  const reward=r.reward;
  renderLegacyResults(el,reward?.kind==='sectorTrial'?{...r,reward:null}:r);
  if(reward?.kind==='sectorTrial'){
    const i=reward.sector,p=reward.phase,info=trialInfo(i,p),card=h('div',{class:'win gold reward'},
      h('div',{style:'--px:3'},trialSprite(i,p,3)),h('div',{},h('p',{class:'kicker'},`Épreuve ${p}/3 réussie`),
        h('p',{},p===3?`Le secteur ${i+1} est libéré !`:`L’étoile ${p+1} est ouverte !`)));
    const button=$('[data-autofocus]',el);button.closest('.row-actions').before(card);
    if(p===3)button.textContent=`Libérer ${namesOf(info.captives)} ▶`;
  }
}
function allTrophies() {
  return h('div',{class:'trophies'},SECTORS.flatMap((sc,i)=>[1,2,3].map(p=>{
    const info=trialInfo(i,p),won=trialCleared(i,p);
    return h('div',{class:'trophy','data-won':won},h('div',{style:'--px:3'},trialSprite(i,p,3)),
      h('strong',{},info.name),h('span',{class:'muted'},`Secteur ${i+1} · épreuve ${p}`),
      won?h('button',{class:'btn small blue',type:'button',onclick:()=>startTrial(i,p)},'⚔ Rejouer') : h('span',{class:'badge'},'À gagner'));
  })));
}
function teacherLots() { return TEACHER_SECTOR==='all'?ALL_LOTS:SECTORS[Number(TEACHER_SECTOR)].lots; }
function teacherFilter() {
  return h('label',{class:'setting'},'Secteur affiché',h('select',{class:'btn blue','aria-label':'Secteur affiché',
    onchange:e=>{TEACHER_SECTOR=e.target.value;show('teacher',renderTeacher);}},
    h('option',{value:'all',selected:TEACHER_SECTOR==='all'},'Tous les secteurs'),
    SECTORS.map((sc,i)=>h('option',{value:String(i),selected:TEACHER_SECTOR===String(i)},`${i+1} · ${sc.name}`))));
}
function teacherTrials(records) {
  return SECTORS.map((s,i)=>`${i+1} : `+[1,2,3].map(p=>trialCleared(i,p,records)?'◆':'◇').join('')).join(' · ');
}
function tutoHook(name) {
  if(!SLOT||tuto()==='done')return;
  setTimeout(()=>{
    if(CURRENT!==name)return;
    const t=tuto(),first=SECTORS[SECTOR_VIEW].lots[0];
    if(name==='map'&&(t==='map'||t==='camp-hear')){
      if(SECTOR_VIEW===1)selectNode(first,true);else selectJourneyNode(SECTOR_VIEW,first,true);
      coach('#map-info .btn',`Voici ${PLANETS[first].name}, ta première planète ! Touche « Atterrir » pour t’y poser.`);
    }else if(name==='camp'){
      if(t==='map'||t==='camp-hear'){setTuto('camp-hear');coach('.quest[data-id="hear"] .btn','On commence par s’entraîner. Touche « Jouer ».');}
      else if(t==='camp-encode')coach('.quest[data-id="encoding"] .btn','Bravo ! Maintenant, écris le signal pour ouvrir les défis.');
      else if(t==='camp-challenge')coach('.quest[data-state="next"]','Les défis sont ouverts ! Tu peux encore t’entraîner ou te lancer.',{button:'Compris !',onButton:()=>setTuto('done')});
    }else if(name==='battle'&&B&&['practice','encoding'].includes(B.mode))coach('.encounter .btn','Quand tu es prêt, touche « C’est parti » !',{voice:false});
    else if(name==='results'&&['camp-encode','camp-challenge'].includes(t))coach('.result .btn.big','Touche « Continuer » !');
  },450);
}
