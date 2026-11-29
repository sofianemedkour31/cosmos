"""Migration unique du modèle HTML vers les fonctions de parcours dédiées."""
from pathlib import Path
import re

ROOT=Path(__file__).resolve().parents[1]
template=ROOT/'src/app.html'
text=template.read_text(encoding='utf-8')
extension=(ROOT/'src/journey.js').read_text(encoding='utf-8')


def function_range(source,name):
    m=re.search(r'^(?:async )?function '+re.escape(name)+r'\(',source,re.M)
    if not m:return None
    line_end=source.index('\n',m.start())
    if source[m.start():line_end].rstrip().endswith('}'):
        return m.start(),line_end+1
    end=re.search(r'^}\s*\n',source[line_end+1:],re.M)
    if not end:raise ValueError(name)
    return m.start(),line_end+1+end.end()


if '{{JOURNEY_CODE}}' in text:
    raise SystemExit('Migration déjà appliquée. Modifier src/app.html et src/journey.js directement.')
for original,new in [('bossCutIn','legacyBossCutIn'),('finishBattle','finishLegacyBattle'),('renderResults','renderLegacyResults')]:
    text=text.replace('function '+original+'(', 'function '+new+'(',1)
for name in re.findall(r'^(?:async )?function (\w+)\(',extension,re.M):
    span=function_range(text,name)
    if span:text=text[:span[0]]+text[span[1]:]

text=text.replace("const bossThe = n => ({1: 'Le Gardien', 2: 'Le Pirate', 3: 'L’Amiral'})[n];",
                  'const bossThe = n => trialInfo(B?.sector ?? SECTOR_VIEW,n).article;')
text=text.replace("const spellTime = (kind, p) => LIMITS[kind] * 1000 / DATA.bank[4][p].B[kind].length;",
                  'const spellTime = (kind,p) => LIMITS[kind]*1000/DATA.counts[kind][p-1];')
text=text.replace("const fmtSec = ms => `${String(Math.round(ms / 100) / 10).replace('.', ',')} s`;",
                  "const fmtSec = ms => `${(ms/1000).toLocaleString('fr-FR',{maximumFractionDigits:2})} s`;")
text=text.replace("const GRAPHS = ['eau', 'ain', 'ein', 'oin', 'ou', 'au', 'oi', 'on', 'om', 'an', 'am', 'en', 'em', 'in', 'im', 'ch', 'qu', 'ai', 'ei', 'eu', 'gn', 'ph'];",
 "const GRAPHS = ['euille','ouille','aille','eille','elle','ette','esse','erre','enne','euil','ouil','ill','ail','eil','tion','eau','ain','ein','oin','ien','ou','au','oi','on','om','an','am','en','em','in','im','un','um','yn','ym','ch','qu','ai','ei','eu','œu','gn','ph','ss','ay','oy','ge','gi','gy','ce','ci','fr','pr','br','gr','tr','cr','dr','vr','fl','pl','bl','cl','gl'].sort((a,b)=>b.length-a.length);")

text=text.replace("const stars = [4, 5, 6].reduce",'const stars = ALL_LOTS.reduce')
text=text.replace('${stars} étoiles sur 9','${stars} étoiles sur ${TOTAL_STARS}')
text=text.replace("'★'.repeat(stars) + '☆'.repeat(9 - stars)","`★ ${stars} / ${TOTAL_STARS} étoiles`")

text=text.replace("const questions = mode === 'patrol' ? [] : questionsFor(mode, stage, lot, palier);",
 "stage = {...stage, sector: stage.sector ?? (local ? sectorOf(lot) : SECTOR_VIEW)};\n  const questions = questionsFor(mode, stage, lot, palier);")
text=text.replace('B = {mode, stage, lot, palier, questions,','B = {mode, stage, sector: stage.sector, lot, palier, questions,')
text=text.replace('const foeSprite = foeCanvas(foe.sprite, foe.lot, 5);','const foeSprite = renderFoe(foe,5);')
text=text.replace("const where = mode === 'boss' ? `Duel · chapitre ${stage.number}`", "const where = mode === 'boss' ? `Duel · secteur ${B.sector+1} · épreuve ${stage.number}`")
text=text.replace("sceneBackdrop(bg, {seed: (B.lot || 4) * 7 + (stage.number || 0), tint: foe.boss ? [70, 30, 90] : [30, 60, 120], horizon: PLANET_PAL[B.lot || [4, 5, 6][(stage.number || 1) - 1]]});",
 "sceneBackdrop(bg, {seed:(B.lot||SECTORS[B.sector].lots[0])*7+(stage.number||0),tint:SECTORS[B.sector].tint,decor:SECTORS[B.sector].decor,horizon:PLANET_PAL[B.lot||SECTORS[B.sector].lots[0]]});")

text=text.replace('norm(q.word)','norm(writingOf(q))')
text=text.replace('norm(B.questions[B.index].word)','norm(writingOf(B.questions[B.index]))')
text=text.replace('const correct = norm(value) === norm(writingOf(q));',
 "const correct = norm(value) === norm(['encode','dict'].includes(q.type) ? writingOf(q) : q.word);")
text=text.replace("const full = [...'azertyuiopqsdfghjklmwxcvbnéèêàâîôûç'];",
                  "const full = [...new Set([...'azertyuiopqsdfghjklmwxcvbnéèêàâîôûçœëïùüöÿæ',...norm(writingOf(q))])];")
text=text.replace("B.ui.line.replaceChildren(B.dict, B.accepting ? h('span', {class: 'caret'}) : '');",
 "B.ui.line.replaceChildren(B.questions[B.index].lot===1 && B.questions[B.index].word.includes(' · ') ? [...B.dict].join(' · ') : B.dict, B.accepting ? h('span', {class: 'caret'}) : '');")
text=text.replace("`${q.kind === 'words' ? 'Mot' : 'Syllabe'} de ${plural(count, 'lettre')}`", "`${kindLabel(q.lot,q.kind)} · ${plural(count,'lettre')}`")
text=text.replace("q.kind === 'words' ? 'MOT' : 'SYLLABE'", "kindLabel(q.lot,q.kind).toLocaleUpperCase('fr')")
text=text.replace("next = success ? () => openMap(lot) : () => openCamp(lot, palier);", "next = success ? () => openSector(sectorOf(lot),lot) : () => openCamp(lot,palier);")
text=text.replace("back === 'galaxy' ? openGalaxy() : openMap();", "back === 'galaxy' ? openGalaxy() : openSector(SECTOR_VIEW);")

start=text.index("  } else if (JOURNAL_TAB === 'trophees') {")
end=text.index('\n  } else {',start)
text=text[:start]+"  } else if (JOURNAL_TAB === 'trophees') {\n    body=allTrophies();"+text[end:]

text=text.replace('const lotCells = [4, 5, 6].map','const lotCells = teacherLots().map')
text=text.replace("[1, 2, 3].map(n => slot.records.bosses?.[n] ? '◆' : '◇').join(' ')", 'teacherTrials(slot.records)')
text=text.replace("h('div', {class: 'win-title'}, '🔒 Espace enseignant'),", "h('div', {class: 'win-title'}, '🔒 Espace enseignant'), teacherFilter(),")
text=text.replace("['Explorateur', 'Orphée · p t c b d', 'Luma · g h au eau ou', 'Nacre · on om oi an am', 'Boss', 'Actions']",
 "['Explorateur', ...teacherLots().map(l=>`Lot ${l} · ${PLANETS[l].name} · ${PLANETS[l].graphemes}`), 'Gardiens','Actions']")
text=text.replace("{colspan: 6}","{colspan:teacherLots().length+3}")
text=text.replace("applyPrefs();\nskyResize();", "{{JOURNEY_CODE}}\n\napplyPrefs();\nskyResize();")
text=text.replace('startBattle, fxStill};','startBattle, fxStill, openSector, trialCleared, sectorDone, sectorOpen, currentSector, starAvailable, startTrial, questionsFor, writingOf};')
template.write_text(text,encoding='utf-8')
print('Modèle migré : parcours séparés, anciennes sauvegardes compatibles.')
