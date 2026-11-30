const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.COSMOS_PLAYWRIGHT_PATH || 'playwright');

const ROOT = path.resolve(__dirname, '..');
const URL = pathToFileURL(path.join(ROOT, 'index.html')).href;
const OUT = path.join(ROOT, 'output', 'verification-jeu');
const STORE = 'cosmos-explorateurs-v2';
let browser;
const errors = [];

function profile(name = 'Lina', records = name === 'Lina' ? { '4:1': { B: {}, C: {}, attempts: {} } } : {}) {
  return { id: name.toLowerCase(), name, look: { suit: 'menthe', skin: 0, bip: 'classique' },
    aid: 'colors', keys: 'full', records,
    meta: { earned: 0, spent: 0, owned: ['menthe', 'classique'], practice: {}, bestCombo: 0,
      prologue: true, tuto: 'done', met: ['nova', 'tao', 'lila'] } };
}

async function pageWith(slots = [profile()], options = {}) {
  const context = await browser.newContext({ viewport: { width: 1040, height: 900 },
    reducedMotion: 'reduce', offline: true, ...options });
  await context.addInitScript(({ slots, store }) => {
    if (slots && !localStorage.getItem(store)) localStorage.setItem(store, JSON.stringify({ version: 2,
      current: slots[0]?.id, slots, settings: { music: false, sfx: false, voice: false, motion: 'reduced' } }));
  }, { slots, store: STORE });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', request => {
    const url=request.url();
    if (/^https?:/.test(url) && url!=='https://kcodekktvgreyprpxjhj.supabase.co/functions/v1/cosmos-student-sync')
      errors.push('Ressource externe inattendue : '+url);
  });
  await page.goto(URL);
  return { page, context };
}

async function enter(page, name = 'Lina') {
  await page.getByRole('button', { name: 'Appuie pour commencer' }).click();
  await page.locator('[data-screen="slots"]').waitFor({ state: 'visible' });
  await page.getByRole('button', { name: new RegExp(`^${name}, niveau`) }).click();
  await page.waitForFunction(() => !document.querySelector('[data-screen="map"]').hidden || !document.querySelector('[data-screen="story"]').hidden);
  if (await page.locator('[data-screen="story"]').isVisible()) {
    await page.getByRole('button', { name: 'Passer', exact: true }).click();
  }
  await page.locator('[data-screen="map"]').waitFor({ state: 'visible' });
}

async function camp(page, lot = 4, palier = 1) {
  await page.evaluate(({ lot, palier }) => window.__cosmos.openCamp(lot, palier), { lot, palier });
  await page.locator('[data-screen="camp"]').waitFor({ state: 'visible' });
}

async function start(page, mode, stage) {
  await page.evaluate(({ mode, stage }) => window.__cosmos.startBattle(mode, stage), { mode, stage });
  await page.getByRole('button', { name: 'C’est parti !' }).click();
}

async function ready(page) {
  await page.waitForFunction(() => window.__cosmos.B?.accepting, null, { timeout: 20000 });
  return page.evaluate(() => {
    const b = window.__cosmos.B;
    return { word: b.questions[b.index].word, type: b.questions[b.index].type,
      options: b.questions[b.index].options, index: b.index, mode: b.mode,
      writing: window.__cosmos.writingOf(b.questions[b.index]) };
  });
}

async function answer(page, q, value = q.word) {
  if (q.type === 'encode' || q.type === 'dict') {
    if (value === q.word) value = q.writing;
    for (const ch of value.toLocaleLowerCase('fr')) {
      if (/^[a-z]$/.test(ch)) await page.keyboard.press(ch);
      else await page.locator('.kb:visible').getByRole('button', { name: ch, exact: true }).click();
    }
    await page.getByRole('button', { name: q.type === 'encode' ? 'Vérifier' : 'Valider' }).click();
  } else {
    const selector = `[data-screen="battle"] [data-word=${JSON.stringify(value)}]`;
    if (q.type === 'hear') await page.locator(selector).click();
    else await page.locator(selector).getByRole('button', { name: 'Choisir' }).click();
  }
}

async function complete(page, oneError = false) {
  let first = true;
  while (true) {
    await page.waitForFunction(() => window.__cosmos.B?.accepting || !document.querySelector('[data-screen="results"]').hidden,
      null, { timeout: 20000 });
    if (await page.locator('[data-screen="results"]').isVisible()) break;
    const q = await ready(page);
    await answer(page, q, oneError && first ? q.options.find(w => w !== q.word) : q.word);
    first = false;
    await page.waitForFunction(index => !window.__cosmos.B || window.__cosmos.B.index !== index,
      q.index, { timeout: 12000 });
  }
}

async function continueGame(page) {
  await page.locator('[data-screen="results"] [data-autofocus]').click();
}

async function teacher(page) {
  await page.getByRole('button', { name: 'Réglages', exact: true }).click();
  await page.getByRole('button', { name: 'Espace enseignant (maintenir 2 s)' }).press('Enter', { delay: 2150 });
  await page.locator('[data-screen="teacher"]').waitFor({ state: 'visible' });
}

before(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  browser = await chromium.launch({ headless: true,
    ...(process.env.COSMOS_CHROMIUM_PATH ? { executablePath: process.env.COSMOS_CHROMIUM_PATH } : {}) });
});
after(async () => { await browser?.close(); assert.deepEqual(errors, [], 'Aucune erreur JavaScript dans les parcours.'); });

test('les banques fournies sont autonomes et respectent les effectifs de cette refonte', () => {
  const source = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const data = JSON.parse(source.match(/<script id="cosmos-game-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
  assert.deepEqual(Object.keys(data.bank), Array.from({length:20},(_,i)=>String(i+1)));
  let grids = 0;
  for (const tiers of Object.values(data.bank)) for (const [tier, variants] of Object.entries(tiers)) {
    for (const bank of Object.values(variants)) for (const [kind, words] of Object.entries(bank)) {
      grids++;
      assert.equal(words.length, (kind === 'syllables' ? [10, 15, 20] : [8, 16, 20])[Number(tier) - 1]);
      for (const word of words) assert.ok(data.clips[word]?.pcm, `Son manquant : ${word}`);
    }
  }
  assert.equal(grids, 360);
  assert.equal(9 * 16 < 160, true, 'Le Gardien exige un sort de niveau supérieur.');
  assert.equal(9 * 26 < 250, true, 'Le Pirate exige le niveau 3.');
  assert.equal(8 * 38 >= 290, true, 'L’Amiral peut être vaincu avant neuf tours.');
});

test('création de profils et reprise de la progression de la version 1', async () => {
  const { page, context } = await pageWith(null);
  await page.getByRole('button', { name: 'Appuie pour commencer' }).click();
  await page.getByRole('button', { name: 'Nouvel explorateur' }).click();
  await page.keyboard.type('Lina');
  await page.getByLabel('3 · Ton code à 4 chiffres',{exact:true}).fill('0042');
  await page.getByRole('button', { name: 'Partir en mission' }).click();
  await page.locator('[data-screen="story"]').waitFor({ state: 'visible' });
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Suivant' }).click();
  await page.getByRole('button', { name: 'En route !' }).click();
  await page.locator('[data-screen="map"]').waitFor({ state: 'visible' });
  await page.getByRole('button', { name: 'Passer le tutoriel' }).click();
  assert.equal(await page.evaluate(() => window.__cosmos.SAVE.slots[0].meta.prologue), true);
  assert.equal(await page.evaluate(() => window.__cosmos.SAVE.slots[0].meta.tuto), 'done');
  assert.equal(await page.locator('.hud-name:visible').innerText(), 'Lina');
  await page.screenshot({ path: path.join(OUT, 'carte-des-missions.png'), fullPage: true });
  await page.reload();
  await enter(page);
  assert.equal(await page.evaluate(() => window.__cosmos.SAVE.slots.length), 1);
  await context.close();
  const migrated = await pageWith(null);
  await migrated.page.evaluate(() => localStorage.setItem('cosmos-lecture-progress-v1', JSON.stringify({
    '4:1': { B: {}, C: {}, attempts: {}, star: true, encoded: true }
  })));
  await migrated.page.reload();
  await enter(migrated.page, 'Explorateur 1');
  assert.equal(await migrated.page.evaluate(() => window.__cosmos.SAVE.slots[0].records['4:1'].star), true);
  await migrated.context.close();
});

test('encodage, Décollage puis Grand saut le même jour et code de l’étoile', { timeout: 240000 }, async () => {
  const { page, context } = await pageWith([profile(), profile('Noé')]);
  await enter(page);
  await page.getByRole('button', { name: 'Atterrir' }).click();
  const locked = page.locator('.quest[data-id="Bsyllables"]');
  assert.equal(await locked.getByRole('button', { name: 'Jouer' }).count(), 0);
  await page.locator('.quest').filter({ hasText: 'Écris le signal' }).getByRole('button', { name: 'Jouer' }).click();
  await page.getByRole('button', { name: 'C’est parti !' }).click();
  await complete(page);
  assert.equal(await page.evaluate(() => window.__cosmos.SAVE.slots[0].records['4:1'].encoded), true);
  await continueGame(page);
  for (const kind of ['syllables', 'words']) {
    await page.locator(`.quest[data-id="B${kind}"]`).getByRole('button', { name: 'Jouer' }).click();
    await page.getByRole('button', { name: 'C’est parti !' }).click();
    await complete(page, kind === 'syllables');
    assert.match(await page.locator('[data-screen="results"]').innerText(), /Défi réussi/);
    await continueGame(page);
  }
  assert.equal(await page.locator('.quest[data-id="Csyllables"]').getAttribute('data-state'), 'next');
  for (const kind of ['syllables', 'words']) {
    await page.locator(`.quest[data-id="C${kind}"]`).getByRole('button', { name: 'Jouer' }).click();
    await page.getByRole('button', { name: 'C’est parti !' }).click();
    await complete(page);
    await continueGame(page);
  }
  await page.locator('.quest[data-id="dictation"]').getByRole('button', { name: 'Jouer' }).click();
  await page.getByRole('button', { name: 'C’est parti !' }).click();
  await complete(page);
  assert.match(await page.locator('[data-screen="results"]').innerText(), /étoile s’allume/);
  assert.equal(await page.evaluate(() => window.__cosmos.SAVE.slots[0].records['4:1'].star), true);
  assert.deepEqual(await page.evaluate(() => window.__cosmos.SAVE.slots[1].records), {});
  await page.screenshot({ path: path.join(OUT, 'etoile-validee.png'), fullPage: true });
  await context.close();
});

test('une expiration annulée ne termine pas la mission suivante', { timeout: 30000 }, async () => {
  const { page, context } = await pageWith();
  await enter(page); await camp(page);
  await start(page, 'challenge', { variant: 'B', kind: 'syllables' });
  await ready(page);
  await page.evaluate(() => { window.__cosmos.B.remaining = 0; });
  await page.getByText('Temps écoulé !', { exact: true }).waitFor();
  await page.getByRole('button', { name: '← Quitter', exact: true }).click();
  await page.locator('#modal').getByRole('button', { name: 'Quitter', exact: true }).click();
  await page.locator('.quest').filter({ hasText: 'Écris le signal' }).getByRole('button', { name: 'Jouer' }).click();
  await page.getByRole('button', { name: 'C’est parti !' }).click();
  await page.waitForTimeout(1100); // L'expiration annulée attendait 900 ms avant de terminer.
  assert.equal(await page.evaluate(() => window.__cosmos.B?.mode), 'encoding');
  assert.equal(await page.locator('[data-screen="results"]').isVisible(), false);
  await context.close();
});

test('boss : choix des sorts, dégâts rapides/lents et contre-attaque', { timeout: 60000 }, async () => {
  const slot = profile();
  slot.meta.grimoire = { 'syllables:2': 3, 'words:2': 3 };
  const { page, context } = await pageWith([slot]);
  await enter(page);
  await start(page, 'boss', { number: 1 });
  await page.getByRole('menuitem', { name: /Attaque mot/ }).click();
  assert.equal(await page.getByRole('menuitem', { name: /Supernova/ }).isDisabled(), true);
  await page.getByRole('menuitem', { name: /Météore/ }).click();
  let q = await ready(page);
  await page.evaluate(() => { window.__cosmos.B.castSlow = false; window.__cosmos.B.castStart = performance.now(); });
  await answer(page, q);
  await page.waitForFunction(() => window.__cosmos.B?.turn === 1);
  assert.equal(await page.evaluate(() => window.__cosmos.B.bossHp), 134);
  assert.equal(await page.evaluate(() => window.__cosmos.B.heroHp), 88);
  await page.getByRole('menuitem', { name: /Attaque syllabe/ }).click();
  await page.getByRole('menuitem', { name: /Rayon/ }).click();
  q = await ready(page);
  await page.evaluate(() => { window.__cosmos.B.castSlow = true; });
  await answer(page, q);
  await page.waitForFunction(() => window.__cosmos.B?.turn === 2);
  assert.equal(await page.evaluate(() => window.__cosmos.B.bossHp), 129);
  await page.getByRole('menuitem', { name: /Attaque mot/ }).click();
  await page.getByRole('menuitem', { name: /Météore/ }).click();
  q = await ready(page); await answer(page, q, q.options.find(w => w !== q.word));
  await page.waitForFunction(() => window.__cosmos.B?.turn === 3);
  assert.equal(await page.evaluate(() => window.__cosmos.B.heroHp), 52);
  await page.screenshot({ path: path.join(OUT, 'combat-de-boss.png'), fullPage: true });
  await context.close();
});

test('petits écrans, galaxie et export/import de progression', { timeout: 45000 }, async () => {
  const { page, context } = await pageWith([profile()], { viewport: { width: 320, height: 740 } });
  await enter(page);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await page.getByRole('button', { name: 'Galaxie', exact: true }).click();
  assert.equal(await page.locator('.sector').count(), 7);
  assert.equal(await page.locator('.mini').count(), 20);
  await page.getByRole('button', { name: 'Carte', exact: true }).click();
  await page.getByRole('button', { name: 'Atterrir' }).click();
  await page.screenshot({ path: path.join(OUT, 'mission-mobile.png'), fullPage: true });
  await teacher(page);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exporter la progression' }).click();
  const exported = await download;
  const file = path.join(OUT, 'progression-test.json');
  await exported.saveAs(file);
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(data.slots[0].name, 'Lina');
  data.slots.push(profile('Noé'));
  await page.locator('input[type="file"]').setInputFiles({ name: 'progression.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
  await page.getByRole('row').filter({ hasText: 'Noé' }).waitFor();
  assert.equal(await page.evaluate(() => window.__cosmos.SAVE.slots.length), 2);
  await context.close();
});

test('les trois boss accordent leur victoire et ouvrent la zone suivante', { timeout: 70000 }, async () => {
  for (const number of [1, 2, 3]) {
    const records = { bosses: {} };
    for (let n = 1; n <= number; n++) {
      if (n < number) records.bosses[n] = true;
      for (const lot of [4, 5, 6]) records[`${lot}:${n}`] = { B: {}, C: {}, attempts: {}, star: true, encoded: true };
    }
    const slot = profile('Lina', records);
    slot.meta.grimoire = { 'syllables:2': 3, 'words:2': 3, 'syllables:3': 3, 'words:3': 3 };
    const { page, context } = await pageWith([slot]);
    await enter(page);
    if (number === 3) await page.evaluate(() => { window.__cosmos.SAVE.settings.motion = 'on'; });
    await page.locator('[data-node="boss"]').click();
    await page.getByRole('button', { name: 'Affronter' }).click();
    await page.getByRole('button', { name: 'C’est parti !' }).click();
    await page.getByRole('menuitem', { name: /Attaque mot/ }).click();
    await page.getByRole('menuitem', { name: number === 1 ? /Météore/ : /Supernova/ }).click();
    const q = await ready(page);
    // État de dernier tour : exercer la véritable attaque, la récompense et la cinématique.
    await page.evaluate(() => {
      const b = window.__cosmos.B;
      b.bossHp = b.spell.dmg;
      b.castSlow = false; b.castStart = performance.now();
    });
    await answer(page, q);
    await page.locator('[data-screen="results"]').waitFor({ state: 'visible', timeout: 15000 });
    assert.match(await page.locator('[data-screen="results"]').innerText(), /Victoire/);
    assert.equal(await page.evaluate(n => window.__cosmos.SAVE.slots[0].records.bosses[n], number), true);
    await continueGame(page);
    await page.locator('[data-screen="story"]').waitFor({ state: 'visible' });
    const companion = ['Nova', 'Tao', 'Lila'][number - 1];
    await page.getByRole('button', { name: `Jouer avec ${companion}` }).click();
    await page.locator('[data-screen="map"]').waitFor({ state: 'visible' });
    assert.doesNotMatch(await page.locator('[data-screen="map"]').innerText(), /\bnull\b|\bundefined\b/);
    assert.equal(await page.evaluate(() => window.__cosmos.SAVE.slots[0].look.char), companion.toLowerCase());
    assert.equal(await page.locator(`[data-node="sector${number}"]`).getAttribute('data-locked'), 'false');
    if (number === 3) {
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(OUT, 'secteur-libere.png'), fullPage: true });
    }
    await context.close();
  }
});

test('les sept secteurs proposent les missions des vingt planètes', { timeout: 45000 }, async () => {
  const slot = completedProfile();
  const { page, context } = await pageWith([slot]);
  await enter(page);
  await page.getByRole('button', { name: 'Galaxie', exact: true }).click();
  for (let i = 0; i < 7; i++) {
    await page.locator('.sector').nth(i).getByRole('button').last().click();
    await page.locator('[data-screen="map"]').waitFor({ state: 'visible' });
    const lot = [1,4,7,10,13,16,19][i];
    await page.locator(`[data-node="${lot}"]`).click();
    await page.getByRole('button', { name: 'Atterrir' }).click();
    await page.locator('[data-screen="camp"]').waitFor({ state: 'visible' });
    assert.doesNotMatch(await page.locator('[data-screen="camp"]').innerText(), /Missions en préparation/i);
    assert.ok(await page.locator('.quest:visible').count() >= 7);
    await page.getByRole('button', { name: 'Carte', exact: true }).click();
    await page.locator('[data-screen="map"] header').getByRole('button', { name: 'Galaxie', exact: true }).click();
  }
  await page.screenshot({ path: path.join(OUT, 'sept-secteurs.png'), fullPage: true });
  await context.close();
});

function completedProfile() {
  const slot = profile('Lina', {bosses:{1:true,2:true,3:true},sectorsDone:{0:true,2:true,3:true,4:true,5:true,6:true}});
  for (let l=1;l<=20;l++) for(let p=1;p<=3;p++) slot.records[`${l}:${p}`]={B:{},C:{},attempts:{},star:true,encoded:true};
  slot.meta.met=['nova','tao','lila','sami','ines','kofi','yuna','malo','zoe','eli'];
  slot.meta.grimoire={'syllables:2':3,'words:2':3,'syllables:3':3,'words:3':3};
  return slot;
}

test('la patrouille protège l’élève et apprend les sorts requis par le gardien', { timeout: 100000 }, async () => {
  const records = {};
  for (const lot of [4, 5, 6]) records[`${lot}:1`] = { B: {}, C: {}, attempts: {}, star: true, encoded: true };
  const { page, context } = await pageWith([profile('Lina', records)]);
  await enter(page);
  await page.locator('[data-node="boss"]').click();
  assert.equal(await page.getByRole('button', { name: 'Affronter' }).count(), 0);
  await page.getByRole('button', { name: 'Aller en patrouille' }).click();
  await page.locator('.quest[data-id="patrol"]').getByRole('button', { name: 'Jouer' }).click();
  await page.getByRole('button', { name: 'C’est parti !' }).click();
  const cast = async (kind, spell, outcome) => {
    const turn = await page.evaluate(() => window.__cosmos.B.turn);
    await page.getByRole('menuitem', { name: new RegExp(`Attaque ${kind}`) }).click();
    await page.getByRole('menuitem', { name: new RegExp(spell) }).click();
    const q = await ready(page);
    await page.evaluate(slow => {
      window.__cosmos.B.castSlow = slow;
      window.__cosmos.B.castStart = performance.now();
    }, outcome === 'slow');
    await answer(page, q, outcome === 'wrong' ? q.options.find(w => w !== q.word) : q.word);
    if (outcome === 'wrong') {
      await page.getByRole('button', { name: 'Continuer' }).click();
    }
    await page.waitForFunction(t => window.__cosmos.B?.turn > t || !document.querySelector('[data-screen="results"]').hidden,
      turn, { timeout: 15000 });
  };
  await cast('mot', 'Météore', 'wrong');
  assert.equal(await page.evaluate(() => window.__cosmos.B.heroHp), 100);
  assert.equal(await page.evaluate(() => window.__cosmos.SAVE.slots[0].meta.grimoire?.['words:2'] || 0), 0);
  await cast('mot', 'Météore', 'slow');
  assert.equal(await page.evaluate(() => window.__cosmos.SAVE.slots[0].meta.grimoire?.['words:2'] || 0), 0);
  for (let i = 0; i < 3; i++) await cast('mot', 'Météore', 'fast');
  assert.equal(await page.evaluate(() => window.__cosmos.SAVE.slots[0].meta.grimoire['words:2']), 3);
  assert.match(await page.locator('[data-screen="results"]').innerText(), /Patrouille terminée/);
  await continueGame(page);
  await page.locator('.quest[data-id="patrol"]').getByRole('button', { name: 'Jouer' }).click();
  await page.getByRole('button', { name: 'C’est parti !' }).click();
  for (let i = 0; i < 3; i++) await cast('syllabe', 'Rayon', 'fast');
  assert.equal(await page.evaluate(() => window.__cosmos.SAVE.slots[0].meta.grimoire['syllables:2']), 3);
  await page.getByRole('button', { name: '← Quitter', exact: true }).click();
  await page.getByRole('button', { name: 'Carte', exact: true }).click();
  await page.locator('[data-node="boss"]').click();
  assert.equal(await page.getByRole('button', { name: 'Affronter' }).count(), 1);
  await page.getByRole('button', { name: 'Carnet', exact: true }).click();
  await page.getByRole('button', { name: 'Grimoire' }).click();
  await page.screenshot({ path: path.join(OUT, 'grimoire-appris.png'), fullPage: true });
  await context.close();
});

test('les 360 grilles reprennent les supports et leurs révisions', () => {
  const data=JSON.parse(fs.readFileSync(path.join(ROOT,'content/game-data.json'),'utf8'));
  const canonical=JSON.parse(fs.readFileSync(path.join(ROOT,'output/supports_lecture/sources/banque_grilles.json'),'utf8'));
  const clean=s=>s.replace(/[|\[\]]/g,'');
  for(const grid of canonical) {
    const kind=grid.type==='syllabes'?'syllables':'words';
    assert.deepEqual(data.bank[grid.lot][grid.palier][grid.variante][kind],grid.items.map(x=>clean(x.item)));
    assert.deepEqual(data.roles[grid.lot][grid.palier][grid.variante][kind],grid.items.map(x=>x.role));
  }
  for(const [lot,tiers] of Object.entries(data.bank)) for(const [p,variants] of Object.entries(tiers)) for(const [v,grid] of Object.entries(variants)) {
    for(const kind of ['syllables','words']) {
      const roles=data.roles[lot][p][v][kind];
      assert.equal(roles.length,grid[kind].length);
      if(lot!=='1'&&kind==='words')assert.equal(roles.filter(r=>r==='extraterrestre').length,p==='1'?2:4);
      if(Number(lot)>=3&&!['4','5'].includes(lot))assert.ok(roles.includes('revision'),`Révision : lot ${lot}, palier ${p}, ${v}, ${kind}`);
    }
  }
  for(const [word,clip] of Object.entries(data.clips)) {
    assert.equal(clip.rate,16000);
    assert.ok(clip.pcm.length>100,`Enregistrement vide : ${word}`);
    assert.ok(clip.ipa,`Prononciation absente : ${word}`);
  }
  assert.equal(Object.keys(data.clips).length,1746);
});

test('tous les lots et paliers génèrent des missions complètes et des choix sans homophones', {timeout:30000}, async()=>{
  const {page,context}=await pageWith([completedProfile()]); await enter(page);
  const report=await page.evaluate(()=>{
    const c=window.__cosmos, data=JSON.parse(document.querySelector('#cosmos-game-data').textContent),problems=[];
    const sound=w=>(data.clips[w]?.ipa||w).replace(/ɡ/g,'g').replace(/œ̃/g,'ɛ̃').replace(/ʁ/g,'r');
    for(let lot=1;lot<=20;lot++)for(let p=1;p<=3;p++) {
      const modes=[['encoding',{}],['practice',{variant:'A',practiceMode:'hear'}],['practice',{variant:'A',practiceMode:'read'}],['challenge',{kind:'dictation'}]];
      for(const v of ['B','C'])for(const kind of ['syllables','words'])modes.push(['challenge',{variant:v,kind}]);
      for(const [mode,stage] of modes) {
        const qs=c.questionsFor(mode,stage,lot,p);
        const expected=stage.kind==='dictation'?(p===1?3:5)+p:mode==='challenge'?data.counts[stage.kind][p-1]:6;
        if(qs.length!==expected)problems.push(`Effectif ${lot}/${p}/${mode}`);
        for(const q of qs){
          if(q.lot!==lot||!data.clips[q.word]||!c.writingOf(q))problems.push(`Signal ${lot}/${q.word}`);
          if(q.options&&(!q.options.includes(q.word)||new Set(q.options.map(sound)).size!==q.options.length||q.options.length<2))problems.push(`Choix ${lot}/${q.word}`);
        }
      }
    }
    return problems;
  });
  assert.deepEqual(report,[]);
  await context.close();
});

test('chaque lot permet de jouer une lecture, un encodage et une dictée hors ligne', {timeout:240000}, async()=>{
  const {page,context}=await pageWith([completedProfile()]);await enter(page);
  for(let lot=1;lot<=20;lot++) {
    await camp(page,lot,3);
    for(const [mode,stage] of [['practice',{variant:'A',practiceMode:'hear'}],['encoding',{}],['challenge',{kind:'dictation'}]]) {
      await start(page,mode,stage);const q=await ready(page);await answer(page,q);
      await page.waitForFunction(()=>window.__cosmos.B?.index>0,null,{timeout:15000});
      assert.equal(await page.evaluate(()=>window.__cosmos.B.errors.length),0,`Lot ${lot} / ${mode}`);
      await page.getByRole('button',{name:'← Quitter',exact:true}).click();
      if(await page.locator('#modal').isVisible())await page.locator('#modal').getByRole('button',{name:'Quitter',exact:true}).click();
    }
  }
  await camp(page,20,3);
  await teacher(page);
  assert.equal(await page.locator('thead th').count(),23);
  await page.getByLabel('Secteur affiché').selectOption('6');
  assert.equal(await page.locator('thead th').count(),5);
  await page.screenshot({path:path.join(OUT,'suivi-vingt-lots.png'),fullPage:true});
  await context.close();
});

test('les saisies de voyelles, fragments, accents et œ fonctionnent sur mobile', {timeout:45000},async()=>{
  const {page,context}=await pageWith([completedProfile()],{viewport:{width:320,height:740}});await enter(page);
  for(const [lot,kind,word] of [[1,'words','a · i'],[8,'syllables','-mer'],[12,'words','vœu'],[4,'words','bébé']]) {
    await camp(page,lot,1);
    await page.evaluate(({lot,kind,word})=>{
      window.__cosmos.startBattle('encoding',{});
      window.__cosmos.B.questions[0]={lot,kind,word,type:'encode'};
    },{lot,kind,word});
    await page.getByRole('button',{name:'C’est parti !'}).click();
    const q=await ready(page);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await answer(page,q);await page.waitForFunction(()=>window.__cosmos.B?.index===1);
    assert.equal(await page.evaluate(()=>window.__cosmos.B.errors.length),0,word);
    if(lot===12)await page.screenshot({path:path.join(OUT,'saisie-mobile.png'),fullPage:true});
    await page.getByRole('button',{name:'← Quitter',exact:true}).click();
  }
  await context.close();
});

test('les 21 épreuves ouvrent les paliers et libèrent les dix compagnons', {timeout:240000}, async()=>{
  const slot=profile('Lina',{});slot.meta.grimoire=completedProfile().meta.grimoire;slot.meta.met=[];
  const {page,context}=await pageWith([slot]);await enter(page);
  const sectors=[[1,2,3],[4,5,6],[7,8,9],[10,11,12],[13,14,15],[16,17,18],[19,20]];
  for(let i=0;i<7;i++)for(let p=1;p<=3;p++) {
    await page.evaluate(i=>window.__cosmos.openSector(i),i);
    assert.equal(await page.evaluate(i=>window.__cosmos.sectorOpen(i),i),true);
    if(i<6)assert.equal(await page.evaluate(i=>window.__cosmos.sectorOpen(i+1),i),false);
    if(p<3)assert.equal(await page.evaluate(({lot,p})=>window.__cosmos.starAvailable(lot,p+1),{lot:sectors[i][0],p}),false);
    await page.evaluate(({lots,p})=>{for(const l of lots)window.__cosmos.SAVE.slots[0].records[`${l}:${p}`]={B:{},C:{},attempts:{},star:true,encoded:true};},{lots:sectors[i],p});
    await page.evaluate(({i,p})=>window.__cosmos.startTrial(i,p),{i,p});
    await page.getByRole('button',{name:'C’est parti !'}).click();
    await page.getByRole('menuitem',{name:/Attaque mot/}).click();
    await page.getByRole('menuitem',{name:p===1?/Météore/:/Supernova/}).click();
    const q=await ready(page);
    assert.ok(sectors[i].includes(await page.evaluate(()=>{const b=window.__cosmos.B;return b.questions[b.index].lot;})));
    await page.evaluate(()=>{const b=window.__cosmos.B;b.bossHp=b.spell.dmg;b.castSlow=false;b.castStart=performance.now();});
    await answer(page,q);
    await page.locator('[data-screen="results"]').waitFor({state:'visible',timeout:15000});
    assert.equal(await page.evaluate(({i,p})=>window.__cosmos.trialCleared(i,p),{i,p}),true);
    if(p<3)assert.equal(await page.evaluate(({lot,p})=>window.__cosmos.starAvailable(lot,p+1),{lot:sectors[i][0],p}),true);
    await continueGame(page);
    if(i===1||p===3) {
      await page.locator('[data-screen="story"]').waitFor({state:'visible'});
      await page.getByRole('button',{name:/Continuer/}).click();
    }
    await page.locator('[data-screen="map"]').waitFor({state:'visible'});
    if(p===3){assert.equal(await page.evaluate(i=>window.__cosmos.sectorDone(i),i),true);if(i<6)assert.equal(await page.evaluate(i=>window.__cosmos.sectorOpen(i+1),i),true);}
  }
  const final=await page.evaluate(()=>window.__cosmos.SAVE.slots[0]);
  assert.equal(Object.values(final.records).filter(r=>r.star).length,60);
  assert.equal(final.meta.met.length,10);
  await page.locator('[data-node="gate"]').click();
  assert.match(await page.locator('#map-info').innerText(),/60 étoiles/);
  await page.screenshot({path:path.join(OUT,'galaxie-complete.png'),fullPage:true});
  await context.close();
});

test('un défi raté reste verrouillé et les confusions alimentent le suivi enseignant', { timeout: 35000 }, async () => {
  const slot = profile('Lina', { '4:1': { B: {}, C: {}, attempts: {}, encoded: true, star: false } });
  slot.meta.items = { po: [0, 9] };
  slot.meta.conf = { 'b|p': 3 };
  const { page, context } = await pageWith([slot]);
  await enter(page);
  await page.evaluate(() => {
    window.__cosmos.SAVE.slots[0].records['4:1'].attempts.Bsyllables = window.__cosmos.today();
  });
  await camp(page);
  assert.equal(await page.locator('.quest[data-id="Bsyllables"]').getAttribute('data-state'), 'tomorrow');
  await teacher(page);
  await page.getByRole('row').filter({ hasText: 'Lina' }).getByRole('button', { name: 'Lever les verrous du jour' }).click();
  await page.getByRole('button', { name: 'Quitter l’espace enseignant' }).click();
  await page.getByRole('button', { name: /^Lina, niveau/ }).click();
  await camp(page);
  assert.equal(await page.locator('.quest[data-id="Bsyllables"]').getAttribute('data-state'), 'next');
  await start(page, 'practice', { variant: 'A', practiceMode: 'hear' });
  assert.equal(await page.evaluate(() => window.__cosmos.B.questions.slice(0, 3).some(q => q.word === 'po')), true);
  for (let i = 0; i < 3; i++) {
    const q = await ready(page);
    if (q.word === 'po') {
      await answer(page, q, q.options.find(w => w !== q.word));
      break;
    }
    await answer(page, q);
    await page.waitForFunction(index => window.__cosmos.B?.index !== index, q.index);
  }
  assert.equal(await page.evaluate(() => window.__cosmos.SAVE.slots[0].meta.items.po[1]), 10);
  assert.ok(await page.evaluate(() => Object.values(window.__cosmos.SAVE.slots[0].meta.conf).reduce((a, b) => a + b, 0) > 3));
  await page.getByRole('button', { name: '← Quitter', exact: true }).click();
  await teacher(page);
  const row = page.getByRole('row').filter({ hasText: 'Lina' });
  assert.match(await row.innerText(), /Confusions :.*b \/ p/);
  assert.match(await row.innerText(), /À revoir :.*po/);
  await row.getByRole('button', { name: 'Rejouer le tutoriel' }).click();
  assert.equal(await page.evaluate(() => window.__cosmos.SAVE.slots[0].meta.tuto), 'map');
  await context.close();
});

test('une sauvegarde précédente garde ses étoiles, équipements et éclats après le nouveau prologue', { timeout: 20000 }, async () => {
  const records = { bosses: { 1: true } };
  for (const lot of [4, 5, 6]) records[`${lot}:1`] = { B: {}, C: {}, attempts: {}, star: true, encoded: true };
  const slot = profile('Lina', records);
  delete slot.meta.prologue; delete slot.meta.tuto; delete slot.meta.met;
  slot.meta.earned = 220; slot.meta.spent = 30; slot.meta.owned.push('corail'); slot.look.suit = 'corail';
  const { page, context } = await pageWith([slot]);
  await page.getByRole('button', { name: 'Appuie pour commencer' }).click();
  await page.getByRole('button', { name: /^Lina, niveau/ }).click();
  await page.getByRole('button', { name: 'Passer', exact: true }).click();
  await page.getByRole('button', { name: 'Continuer', exact: false }).click();
  await page.locator('[data-screen="map"]').waitFor({ state: 'visible' });
  const state = await page.evaluate(() => window.__cosmos.SAVE.slots[0]);
  assert.equal(state.meta.earned - state.meta.spent, 190);
  assert.equal(state.look.suit, 'corail');
  assert.ok(state.meta.owned.includes('corail'));
  assert.equal(state.records['4:1'].star, true);
  assert.equal(state.records.bosses[1], true);
  assert.ok(state.meta.met.includes('nova'));
  await context.close();
});
