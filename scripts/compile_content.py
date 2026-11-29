"""Aligne les 20 banques sur les supports et prépare les enregistrements hors ligne.

Sources : banque_grilles.json / progression.json (lots 1-3 et 6-20), modèles
des lots 4-5 et banque originale conservée dans content/legacy-data.json.
"""
from pathlib import Path
from collections import defaultdict
import base64
import hashlib
import html
import json
import re
import sys
import unicodedata

ROOT = Path(__file__).resolve().parents[1]
CONTENT = ROOT / 'content'
TEMP = ROOT / 'tmp' / 'parcours'
SOURCES = ROOT / 'output' / 'supports_lecture' / 'sources'
CONTENT.mkdir(exist_ok=True)
TEMP.mkdir(parents=True, exist_ok=True)


def plain(s):
    return re.sub(r'[|\[\]]', '', s)


def chars(s):
    syll = 0
    silent = False
    out = []
    for ch in s:
        if ch == '|': syll += 1
        elif ch == '[': silent = True
        elif ch == ']': silent = False
        else: out.append((ch, syll, silent))
    return out


def sanitize(s):
    # Le n fait partie du graphème ein de « peint » ; seul le t est muet.
    return s.replace('pei[nt]', 'pein[t]')


def groups_for(s):
    if ' · ' in s:
        out = []
        for i, v in enumerate(s.split(' · ')):
            if i: out.append([' · ', 'separator'])
            out.append([v, 'blue' if i % 2 == 0 else 'orange'])
        return out
    out = []
    previous = None
    for ch, syll, silent in chars(s):
        color = 'silent' if silent else ('blue' if syll % 2 == 0 else 'orange')
        tag = (syll, color)
        if tag == previous: out[-1][0] += ch
        else: out.append([ch, color])
        previous = tag
    return out


VOWELS = 'aeiouyéèêëàâäîïôöùûüœæ'
NASALS = {'ain': 'ɛ̃', 'ein': 'ɛ̃', 'in': 'ɛ̃', 'im': 'ɛ̃',
          'an': 'ɑ̃', 'am': 'ɑ̃', 'en': 'ɑ̃', 'em': 'ɑ̃',
          'on': 'ɔ̃', 'om': 'ɔ̃', 'un': 'œ̃', 'um': 'œ̃', 'yn': 'ɛ̃', 'ym': 'ɛ̃'}
OVERRIDES = {
    'les':'le', 'des':'de', 'mes':'me', 'tes':'te', 'ses':'se',
    'nez':'ne', 'et':'ɛ', 'est':'ɛ', 'gym':'ʒim', 'gymnaste':'ʒimnast',
    'femme':'fam', 'monsieur':'məsjø', 'six':'sis', 'dix':'dis',
    'sixième':'sizjɛm', 'xylophone':'gzilofɔn', 'exil':'ɛgzil',
    'examen':'ɛgzamɛ̃', 'wagon':'vagɔ̃', 'kiwi':'kiwi', 'watt':'wat',
    'web':'wɛb', 'œuf':'œf', 'œufs':'ø', 'nœud':'nø',
    'peint':'pɛ̃', 'quai':'kɛ', 'paon':'pɑ̃', 'rien':'ʁjɛ̃',
    'bien':'bjɛ̃', 'chien':'ʃjɛ̃', 'lien':'ljɛ̃', 'mairie':'mɛʁi',
}


def phonemes(annotated, lot=0, fragment=False):
    """Prononciation explicite des fragments et pseudo-mots réguliers.

    Les mots réels nouveaux utilisent la prononciation lexicale de la voix
    française ; cette transcription sert aussi à écarter les homophones.
    """
    annotated = sanitize(annotated)
    original = plain(annotated).lower()
    if ' · ' in original:
        return ' '.join(phonemes(v, 1, True) for v in original.split(' · '))
    if original.startswith('-') and lot == 8:
        stem = original[1:]
        return phonemes(stem[:-2], 8, True) + 'e'
    if original in OVERRIDES and not (fragment and original in ('est',)):
        return OVERRIDES[original]
    items = chars(annotated.lower())
    w = ''.join(x[0] for x in items)
    silent = {i for i, x in enumerate(items) if x[2]}
    if w.startswith('-'):
        w = w[1:]
        silent = {i-1 for i in silent if i}
    out = []
    i = 0
    while i < len(w):
        if i in silent:
            i += 1
            continue
        ch = w[i]
        tail = w[i:]
        before = w[i-1] if i else ''
        matched = False
        for graph, ipa in [('euille','œj'),('ouille','uj'),('aille','aj'),('eille','ɛj'),
                           ('euil','œj'),('ouil','uj'),('aill','aj'),('eill','ɛj'),
                           ('ail','aj'),('eil','ɛj'),('ill','ij'),('tion','sjɔ̃'),
                           ('eau','o'),('œu','ø'),('eu','ø'),('ou','u'),('au','o'),
                           ('oi','wa'),('ai','ɛ'),('ei','ɛ'),('ay','ɛj'),('oy','waj'),
                           ('ch','ʃ'),('ph','f'),('gn','ɲ'),('qu','k')]:
            if not tail.startswith(graph): continue
            if graph == 'ill' and before in VOWELS: ipa = 'j'
            if graph in ('eu','œu'):
                end = i + len(graph)
                following = w[end:] if end < len(w) else ''
                if following and following[0] in 'rfl' and not all(j in silent for j in range(end,len(w))): ipa = 'œ'
            out.append(ipa); i += len(graph); matched = True; break
        if matched: continue
        for graph, ipa in [('ien','jɛ̃'),('oin','wɛ̃'),*NASALS.items()]:
            if not tail.startswith(graph):continue
            end = i+len(graph)
            nx = w[end] if end<len(w) else ''
            if nx and (nx in VOWELS or nx in 'nm'):continue
            if graph == 'ym' and w.startswith('gym'):continue
            out.append(ipa);i=end;matched=True;break
        if matched:continue
        if tail.startswith('ss'):
            out.append('s');i+=2;continue
        if tail.startswith('gu') and len(tail)>2 and tail[2] in 'eiéèê':
            out.append('g');i+=2;continue
        if tail.startswith(('er','ez')) and i+2==len(w) and (not fragment or original.startswith('-')):
            out.append('e');i+=2;continue
        if tail.startswith('et') and i+2==len(w) and lot==7:
            out.append('ɛ');i+=2;continue
        if ch=='e':
            following=w[i+1:]
            if i+1==len(w):
                out.append('ə' if fragment or w in ('le','me','se','je','ne','ce','que') else '')
            elif following.startswith(('ll','tt','ss','rr','nn')) or (following[0] in 'rlsc' and (len(following)==1 or following[1] not in VOWELS)):
                out.append('ɛ')
            else:out.append('ə')
        elif ch=='o':
            rest=''.join(c for j,c in enumerate(w[i+1:],i+1) if j not in silent)
            out.append('ɔ' if rest and rest[0] not in VOWELS and (len(rest)==1 or rest[1] not in VOWELS) else 'o')
        elif ch=='c':out.append('s' if len(tail)>1 and tail[1] in 'eiéèêy' else 'k')
        elif ch=='q':out.append('k')
        elif ch=='g':out.append('ʒ' if len(tail)>1 and tail[1] in 'eiéèêy' else 'g')
        elif ch=='s':out.append('z' if before in VOWELS and before and len(tail)>1 and tail[1] in VOWELS else 's')
        elif ch=='x':out.append('ks')
        elif ch=='w':out.append('w')
        elif ch=='h':pass
        elif ch in 'bdftklmnpvz':out.append(ch)
        elif ch=='r':out.append('ʁ')
        elif ch=='j':out.append('ʒ')
        elif ch=='ç':out.append('s')
        elif ch in 'aàâä':out.append('a')
        elif ch in 'iîïy':out.append('i')
        elif ch in 'uùûü':out.append('y')
        elif ch=='é':out.append('e')
        elif ch in 'èêë':out.append('ɛ')
        elif ch in 'ôö':out.append('o')
        elif ch=='œ':out.append('œ')
        elif ch=='æ':out.append('e')
        elif ch not in ' -·':raise ValueError(('Caractère inconnu',annotated,ch))
        if ch in 'bcdfgjklmnprstvz' and len(tail)>1 and tail[1]==ch:i+=1
        i+=1
    return ''.join(out)


def hint_for(annotated, lot):
    word=plain(annotated)
    hints=[]
    if ' · ' in word:hints.append('Écris les voyelles dans l’ordre, une par case, sans écrire les points.')
    if lot==1 and word=='y':hints.append('Utilise la lettre y.')
    if word.startswith('-') and lot==8:hints.append(f'Utilise la terminaison {word[-2:]}, sans écrire le tiret.')
    families={5:['eau','au','ou'],6:['om','on','oi','am','an'],7:['em','en','ai','ei','ê','et'],
              8:['er','ez','es'],11:['ain','ein','oin','ien','im','in'],12:['œu','eu','qu','gn','ph','k'],
              13:['ç','ge','gi','gy','ce','ci'],15:['elle','ette','esse','erre','enne'],
              16:['ss'],17:['euil','ouil','ail','eil','ill'],18:['euille','ouille','aille','eille'],
              19:['ay','oy','tion','w','x'],20:['un','um','yn','ym']}
    for graph in families.get(lot,[]):
        if graph in word.lower():
            hints.append(f'Pour ce signal, utilise {graph}.');break
    silents=re.findall(r'\[([^]]+)\]',annotated)
    if silents:hints.append('Lettres muettes données : '+', '.join(silents)+'.')
    return ' '.join(hints)


def make():
    old=json.loads((CONTENT/'legacy-data.json').read_text(encoding='utf-8'))
    grids=json.loads((SOURCES/'banque_grilles.json').read_text(encoding='utf-8'))
    progression=json.loads((SOURCES/'progression.json').read_text(encoding='utf-8'))
    data={'bank':{},'dictation':{},'groups':dict(old['groups']),'clips':{},'roles':{},
          'writing':{},'hints':{},'pedagogy':{},'counts':{'syllables':[10,15,20],'words':[8,16,20]}}
    specs={}
    audit=[]
    def register(item,lot,kind,role='cible',legacy=False):
        item=sanitize(item);key=plain(item)
        force=kind=='syllables' or role=='extraterrestre' or lot==1
        ipa=phonemes(item,lot,kind=='syllables')
        if legacy and old['clips'].get(key,{}).get('ipa'):ipa=old['clips'][key]['ipa'].replace('ɡ','g')
        candidate=dict(key=key,annotated=item,lot=lot,force=force,ipa=ipa,kind=kind,role=role)
        if key not in specs or (force and not specs[key]['force']):specs[key]=candidate
        if key not in data['groups'] or not legacy:data['groups'][key]=groups_for(item)
        data['writing'][key]=re.sub(r'[\s·-]','',key)
        hint=hint_for(item,lot)
        if hint:data['hints'][key]=hint
        return key
    for g in grids:
        lot=g['lot'];tier=str(g['palier']);variant=g['variante'];kind={'syllabes':'syllables','mots':'words'}[g['type']]
        bucket=data['bank'].setdefault(str(lot),{}).setdefault(tier,{}).setdefault(variant,{})
        bucket[kind]=[register(r['item'],lot,kind,r['role']) for r in g['items']]
        data['roles'].setdefault(str(lot),{}).setdefault(tier,{}).setdefault(variant,{})[kind]=[r['role'] for r in g['items']]
        audit.append({'lot':lot,'palier':int(tier),'variante':variant,'type':kind,'source':'banque_grilles.json',
                      'items':bucket[kind],'roles':data['roles'][str(lot)][tier][variant][kind]})
    # Les PDF 4-5 comportent 16 mots au palier 2 ; la version de départ avait omis le 12e mot réel.
    additions={4:{'A':'pot','B':'bal','C':'tabac'},5:{'A':'cou','B':'jaune','C':'mouche'}}
    legacy_notation={}
    for word,groups in old['groups'].items():
        chunks=[]
        for text,color in groups:
            if color=='silent':chunks.append('['+text+']')
            elif chunks and not chunks[-1].endswith(']'):chunks.append('|'+text)
            else:chunks.append(text)
        legacy_notation[word]=''.join(chunks)
    for lot in (4,5):
        data['bank'][str(lot)]=json.loads(json.dumps(old['bank'][str(lot)]))
        for tier,variants in data['bank'][str(lot)].items():
            for variant,kinds in variants.items():
                if tier=='2' and len(kinds['words'])==15:kinds['words'].insert(11,additions[lot][variant])
                for kind,words in kinds.items():
                    target = r'[pbtdc]' if lot == 4 else r'g|ou|au'
                    roles=['cible' if re.search(target, word.lower()) else 'revision' for word in words]
                    if kind=='words':
                        count=2 if tier=='1' else 4
                        roles[-count:]=['extraterrestre']*count
                    for word,role in zip(words,roles):register(legacy_notation.get(word,word),lot,kind,role,True)
                    data['roles'].setdefault(str(lot),{}).setdefault(tier,{}).setdefault(variant,{})[kind]=roles
                    audit.append({'lot':lot,'palier':int(tier),'variante':variant,'type':kind,
                                  'source':f'Lots_4-5_{"Syllabes_2" if kind=="syllables" else "Mots_3"}_aucune_aide.pdf',
                                  'items':words,'roles':roles})
    for lot in range(1,21):
        if lot in (4,5):
            if lot==4:sets=[(['pa','bo','di','cu','ta'],['bé|bé','to|mat[e]','do|mi|no']),(['po','du','bi','ca','té'],['ma|lad[e]','ca|po[t]','ti|pi'])]
            else:sets=[(['ga','bou','peau','gu','dou'],['gar[e]','ba|teau','boul[e]']),(['gou','tau','go','chou','beau'],['[h]ach[e]','jaun[e]','douch[e]'])]
        elif lot==1:
            sets=[(['a','i','o','u','é'],['a · i','é · o','u · è']),(['y','e','è','é','u'],['i · u','è · a','o · é'])]
        else:
            sets=[];d=progression[str(lot)]
            for which,v in enumerate('AB'):
                g=next(g for g in grids if g['lot']==lot and g['palier']==1 and g['variante']==v and g['type']=='syllabes')
                units=[r['item'] for r in g['items'] if r['role']=='cible']
                syll=units[:5] if which==0 else units[-5:]
                ix=0 if which==0 else 8
                sets.append((syll,[d['short'][ix],d['middle'][ix],d['long'][ix]]))
        data['dictation'][str(lot)]={}
        for v,(syll,words) in zip('AB',sets):
            data['dictation'][str(lot)][v]={'syllables':[register(x,lot,'syllables') for x in syll],
              'words':[{'word':register(w,lot,'words'),'hint':hint_for(sanitize(w),lot)} for w in words]}
        data['pedagogy'][str(lot)]={'preparatory':lot==1,'threeSyllablePseudowords':lot==2,
          'graph':progression.get(str(lot),{}).get('graph','p t c b d' if lot==4 else 'g h au eau ou'),
          'note':progression.get(str(lot),{}).get('note','Modèle original des lots 4 et 5.')}
    for lot in range(1,21):
        for tier in range(1,4):
            for variant in 'ABC':
                for kind,counts in data['counts'].items():
                    assert len(data['bank'][str(lot)][str(tier)][variant][kind])==counts[tier-1],(lot,tier,variant,kind)
    jobs={}
    voice='MSTTS_V110_frFR_HortenseM'
    for key,sp in specs.items():
        if ' · ' in key:
            pieces=[]
            for v in key.split(' · '):
                pieces.append(f'<phoneme alphabet="ipa" ph="{html.escape(phonemes(v,1,True),quote=True)}">son</phoneme>')
            body='<break time="150ms"/>'.join(pieces)
        elif sp['force']:
            if not sp['ipa']:raise ValueError(('Son vide',sp))
            body=f'<phoneme alphabet="ipa" ph="{html.escape(sp["ipa"],quote=True)}">son</phoneme>'
        else:body=html.escape(key.lstrip('-'))
        ssml=f'<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="fr-FR"><prosody rate="-8%">{body}</prosody></speak>'
        digest=hashlib.sha256((voice+ssml).encode('utf-8')).hexdigest()[:24]
        sp['audio_id']=digest
        jobs.setdefault(digest,{'id':digest,'ssml':ssml,'example':key})
    (CONTENT/'reading-data.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    (CONTENT/'pronunciations.json').write_text(json.dumps(specs,ensure_ascii=False,indent=2),encoding='utf-8')
    (CONTENT/'grids-audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2),encoding='utf-8')
    (TEMP/'audio-jobs.json').write_text(json.dumps(list(jobs.values()),ensure_ascii=False),encoding='utf-8')
    print(f'{len(audit)} grilles ; {len(specs)} items uniques ; {len(jobs)} enregistrements à synthétiser.')


if __name__=='__main__':
    make()
