"""Construit les cinq collections PDF, les fichiers par lot et la notice.
Exécution : python build_supports.py (reportlab et pypdf requis).
"""
from pathlib import Path
import csv
import json
import re
import shutil
import zipfile
from html import escape
from collections import defaultdict

from reportlab.pdfgen import canvas
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, KeepTogether
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from pypdf import PdfReader
from supports_data import LOTS

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'output' / 'supports_lecture'
PDF = ROOT / 'output' / 'pdf'
SRC = OUT / 'sources'
SINGLE = OUT / 'par_lot'
for d in (OUT, PDF, SRC, SINGLE):
    d.mkdir(parents=True, exist_ok=True)

FONT_CANDIDATES = [
    (Path('C:/Windows/Fonts/arial.ttf'), Path('C:/Windows/Fonts/arialbd.ttf')),
    (Path('/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf'),
     Path('/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf')),
]
for regular, bold in FONT_CANDIDATES:
    if regular.exists() and bold.exists():
        pdfmetrics.registerFont(TTFont('Reading', str(regular)))
        pdfmetrics.registerFont(TTFont('ReadingB', str(bold)))
        break
else:
    raise RuntimeError('Installer Arial ou Liberation Sans, ou adapter FONT_CANDIDATES.')

W, H = A4
BLUE = colors.HexColor('#1f5fa8')
ORANGE = colors.HexColor('#c2410c')
BADGE = colors.HexColor('#d9822b')
NAVY = colors.HexColor('#1e3a5f')
BLACK = colors.HexColor('#202938')
GREY = colors.HexColor('#a3a8b0')
LINE = colors.HexColor('#d7dde5')
PALE = colors.HexColor('#ebf5ec')
GREEN = colors.HexColor('#67b56f')
ARC = colors.HexColor('#516c99')

VERSIONS = [
    ('Syllabes_1_impregnation_syllabique', 'syllabes', 'color', 'Imprégnation syllabique'),
    ('Syllabes_2_aucune_aide', 'syllabes', 'black', 'Aucune aide'),
    ('Mots_1_impregnation_syllabique', 'mots', 'color', 'Imprégnation syllabique'),
    ('Mots_2_syllabes_reperees', 'mots', 'arcs', 'Syllabes repérées'),
    ('Mots_3_aucune_aide', 'mots', 'black', 'Aucune aide'),
]

SYL_REVIEW = {
    2:'a i o u é è', 3:'la fi a chu mé é',
    6:'pa bou ro fau mi teau', 7:'bon toi rou ca lam ré',
    8:'ven lai bou pon fé chi', 9:'bou ran lai pu chon vê',
    10:'fra tri bou dan mai ré', 11:'fla bri tou van rê pa',
    12:'pin loin bien plu fré mou', 13:'pheu gnou qui bain flou roi',
    14:'gi ça phou gné loin plu', 15:'ser pec ci phou bain fra',
    16:'bell[e] nett[e] per ce gnou loin', 17:'a|ssi i|sa bell[e] ser gné coin',
    18:'vail neil beuil fouil o|sa terr[e]',
    19:'naill[e] peill[e] feuill[e] rouill[e] a|si phou',
    20:'a|yé o|yé tion wa ax nouill[e]',
}

CATEGORIES = {
    2:['l','f','ch','s','m'], 3:['r','n','v','j','z'],
    6:['on','om','oi','an','am'], 7:['en','em','ai','ei','ê','et'],
    8:['er','ez','es'], 9:['fr','pr','br','gr','tr','cr','dr','vr'],
    10:['fl','pl','bl','cl','gl'], 11:['in','im','ain','ein','oin','ien'],
    12:['eu','œu','k','qu','gn','ph'], 13:['ge','gi','gy','ce','ci','ç'],
    14:['es','er','el','ec'], 15:['elle','ette','esse','erre','enne'],
    16:['ss','s'], 17:['ill','ail','eil','euil','ouil'],
    18:['aille','eille','euille','ouille'],
    19:['ay','oy','tion','w','x'], 20:['un','um','yn','ym'],
}

INVERSE = {
    2:'al il ol ul af if èf ach ich och uch as is os us',
    3:'ar ir or ur av iv ov uv az iz oz uz',
    6:'on om an am oi', 7:'en em ai ei', 8:'er ez es',
}

def plain(s):
    return re.sub(r'[|\[\]]', '', s)

def word_chars(s):
    """(caractère, numéro de syllabe, lettre muette)."""
    result, syll, silent = [], 0, False
    for ch in s:
        if ch == '|': syll += 1
        elif ch == '[': silent = True
        elif ch == ']': silent = False
        else: result.append((ch, syll, silent))
    return result

def category(n, s):
    w = plain(s).lower().lstrip('-')
    if n in (2,3,9,10):
        return next((p for p in sorted(CATEGORIES[n], key=len, reverse=True) if w.startswith(p)), None)
    if n == 13:
        if w.startswith('ç'): return 'ç'
        if w.startswith(('gé','gè','gê')): return 'ge'
        if w.startswith(('cé','cè','cê','cy')): return 'ce'
    if n == 16: return 'ss' if 'ss' in w else 's'
    return next((p for p in sorted(CATEGORIES[n], key=len, reverse=True) if p in w), None)

def target_present(n, s):
    w=plain(s).lower()
    if n == 13:
        return bool(re.search(r'g[eiéèêy]|c[eiéèê]|ç', w))
    if n == 16:
        return 'ss' in w or bool(re.search(r'[aeiouéèêy]s[aeiouéèêy]',w))
    nasals={'on','om','an','am','en','em','in','im','ain','ein','oin','ien','un','um','yn','ym'}
    for g in CATEGORIES[n]:
        for m in re.finditer(re.escape(g),w):
            if g in nasals and m.end()<len(w) and w[m.end()] in 'aeiouyéèêëîïôûùœnm':continue
            return True
    return False

def pseudo_orthography(s):
    w=plain(s).lower()
    # Une voyelle suivie d'une autre voyelle ne forme pas le graphème nasal.
    # Dans ces pseudo-mots, réserver m à b/p ; une consonne doublée n'est pas nasalisée.
    for m in re.finditer(r'om|am|em|im|um|ym',w):
        if m.end()==len(w):continue
        nxt=w[m.end()]
        if nxt in 'aeiouyéèêëîïôûùœ':continue
        if nxt not in 'bp':return False
    if re.search(r'(?<![aeio])(an|on|en|in|un|yn)(?=[bp])',w):return False
    return True

def permutation(values, v):
    # Variantes en ordre distinct ; ne modifie pas les mots eux-mêmes.
    if v == 0: return values
    if v == 1: return values[1::2] + values[::2]
    return list(reversed(values[::2])) + list(reversed(values[1::2]))

def future_graphemes(n,s):
    """Contrôle des familles non encore enseignées, en tenant compte du contexte."""
    w=plain(s).lower()
    found=[]
    if n in (1,2,3):
        allowed=set('aiyoueéè')
        if n>=2:allowed.update('lfchs m'.replace(' ',''))
        if n>=3:allowed.update('rnvjz')
        if any(ch.isalpha() and ch not in allowed for ch in w):found.append('lettre future')
    checks=[
        (6,r'(on|om|oi|an|am)(?![aeiouyéèêëîïôûùœnm])'),
        (7,r'(en|em)(?![aeiouyéèêëîïôûùœnm])|ai|ei|ê|et$'),
        (8,r'(er|ez|es)$'),
        (9,r'fr|pr|br|gr|tr|cr|dr|vr'),
        (10,r'fl|pl|bl|cl|gl'),
        (11,r'(in|im|ain|ein|oin|ien)(?![aeiouyéèêëîïôûùœnm])'),
        (12,r'eu|œu|k|qu|gn|ph'),
        (13,r'g[eiéèêy]|c[eiéèê]|ç'),
        (16,r'[aeiouyéèêëîïôûùœ]s[aeiouyéèêëîïôûùœ]'),
        (17,r'ill|ail|eil|euil|ouil'),
        (18,r'aille|eille|euille|ouille'),
        (19,r'ay|oy|tion|w|x'),
        (20,r'(un|um|yn|ym)(?![aeiouyéèêëîïôûùœnm])'),
    ]
    for lot,pattern in checks:
        if n>=lot:continue
        if lot==20 and w in ('gym','gymnaste'):continue
        if re.search(pattern,w):found.append(f'lot {lot}')
    if n<16 and 'ss' in w and not (n==15 and 'esse' in w):found.append('ss avant lot 16')
    return found

def pseudo_long(n,v):
    originals = LOTS[n]['pseudo'][8:12]
    if v == 0: return originals
    result=[]
    for j,s in enumerate(originals):
        chunks=s.split('|')
        options=(['fa','mi','cho','lu'] if v==1 else ['so','fé','cha','mo'])
        done=False
        for ci in range(len(chunks)):
            for off in range(4):
                replacement=options[(j+off)%4]
                if replacement==chunks[ci]:continue
                candidate='|'.join(chunks[:ci]+[replacement]+chunks[ci+1:])
                if target_present(n,candidate) and pseudo_orthography(candidate) and not future_graphemes(n,candidate):
                    result.append(candidate); done=True;break
            if done:break
        assert done,(n,v,s)
    return result

def vowel_grid(kind,p,v):
    vowels=LOTS[1]['syllables']
    count=({1:10,2:15,3:20} if kind=='syllabes' else {1:8,2:16,3:20})[p]
    # Les voyelles sont séparées : ne jamais fusionner ai, oi ou au.
    seed=[[0,3,1,6,4,2,7,5],[4,6,2,0,5,7,3,1],[7,1,5,4,2,3,6,0]][v]
    result=[]
    for i in range(count):
        if kind=='syllabes':s=vowels[seed[i%8]]
        else:
            size=2 if p<3 else 3
            s=' · '.join(vowels[seed[(i+k*(3+v)+i//8)%8]] for k in range(size))
        result.append(dict(item=s, role='preparatoire'))
    return result

def syllable_grid(n,p,v):
    if n==1:return vowel_grid('syllabes',p,v)
    groups=defaultdict(list)
    for s in LOTS[n]['syllables']:
        cat=category(n,s)
        assert cat, (n,s)
        if s not in groups[cat]:groups[cat].append(s)
    for cat in CATEGORIES[n]:assert groups[cat], (n,cat)
    count={1:8,2:11,3:14}[p]
    ni=0 if p==1 or n not in INVERSE else min(2 if p==2 else 4,len(INVERSE[n].split()))
    current=[]
    for i in range(count-ni):
        cat=CATEGORIES[n][i%len(CATEGORIES[n])]
        bank=groups[cat]
        cycle=i//len(CATEGORIES[n])
        ix=(v*2+(p-1)+cycle)%len(bank)
        for off in range(len(bank)):
            s=bank[(ix+off)%len(bank)]
            if s not in current:break
        current.append(s)
    if ni:
        bank=INVERSE[n].split()
        for i in range(ni):
            s=bank[(v*ni+i)%len(bank)]
            if s in current:
                # Remplacer par une autre forme inverse, lorsque possible.
                s=next((z for z in bank if z not in current),s)
            current.append(s)
    if n==8:
        # Le tiret rend explicite le statut de terminaison et évite de
        # confondre le mot mer /mèr/ avec le fragment -mer d'aimer.
        current=[('-'+s if plain(s).endswith(('er','ez')) or s=='es' else s) for s in current]
    current=[dict(item=s,role='cible') for s in permutation(current,v)]
    nr={1:2,2:4,3:6}[p]
    bank=SYL_REVIEW[n].split()
    reviews=[dict(item=bank[(v*2+i)%6],role='revision') for i in range(nr)]
    if n>=9 and p>=2:
        old_inverse='ar al or ol ir il ur ul af of ac oc ap op'.split()
        for i in range(2):
            reviews[i]=dict(item=old_inverse[(n+v*2+p+i)%len(old_inverse)],role='revision')
    for i,r in enumerate(reviews):current.insert(min(1+i*3,len(current)),r)
    return current

def word_grid(n,p,v):
    if n==1:return vowel_grid('mots',p,v)
    d=LOTS[n]
    short=d['short'][v*4:v*4+4]
    middle=d['middle'][v*4:v*4+4]
    reviews=[d['review'][(v*2+i)%6] for i in range(2 if p==1 else 4)]
    def record(item,role):return dict(item=item,role=role)
    if p==1:
        reals=[record(short[0],'cible'),record(reviews[0],'revision'),
               record(short[1],'cible'),record(short[2],'cible'),
               record(reviews[1],'revision'),record(short[3],'cible')]
        pseudos=d['pseudo'][v*2:v*2+2]
    else:
        reals=[]
        for i in range(4):
            reals.extend([record(short[i],'cible'),record(middle[i],'cible'),record(reviews[i],'revision')])
        # Quatre pseudo-mots courts au palier 2 ; trois syllabes au palier 3.
        indices=[[0,2,4,6],[1,3,5,7],[0,3,4,7]][v]
        pseudos=[d['pseudo'][i] for i in indices] if p==2 else pseudo_long(n,v)
    reals=permutation(reals,v)
    if p==3:
        reals += [record(s,'long') for s in d['long'][v*4:v*4+4]]
    return reals+[record(s,'extraterrestre') for s in pseudos]

GRIDS=[]
for n in LOTS:
    for kind in ('syllabes','mots'):
        for p in (1,2,3):
            for v in range(3):
                items=(syllable_grid if kind=='syllabes' else word_grid)(n,p,v)
                GRIDS.append(dict(lot=n,type=kind,palier=p,variante='ABC'[v],items=items))
LOOKUP={(g['lot'],g['type'],g['palier'],g['variante']):g for g in GRIDS}

def getgrid(n,kind,p,v):return LOOKUP[n,kind,p,v]['items']

def alien(c,x,y,scale=1):
    c.saveState(); c.translate(x,y);c.scale(scale,scale)
    c.setStrokeColor(GREEN);c.setLineWidth(.65)
    c.line(-2,3,-3.2,6);c.line(2,3,3.2,6)
    c.setFillColor(colors.HexColor('#b5ab4d'));c.circle(-3.2,6,.7,fill=1,stroke=0);c.circle(3.2,6,.7,fill=1,stroke=0)
    c.setFillColor(GREEN);c.ellipse(-4,-5,4,4,fill=1,stroke=0)
    c.setFillColor(colors.white);c.ellipse(-2.5,0,-.5,2,fill=1,stroke=0);c.ellipse(.5,0,2.5,2,fill=1,stroke=0)
    c.setFillColor(NAVY);c.circle(-1.4,.7,.45,fill=1,stroke=0);c.circle(1.4,.7,.45,fill=1,stroke=0)
    c.setStrokeColor(NAVY);c.line(-1,-2,1,-2)
    c.restoreState()

def guide_line(c,x1,y1,x2,y2):
    c.saveState();c.setStrokeColor(colors.HexColor('#bac7d8'));c.setLineWidth(.65);c.setDash(3,3)
    c.line(x1,H-y1,x2,H-y2);c.restoreState()

def header(c,n,kind,p,v,x,y,w,large=False):
    # Coordonnées en points, y depuis le haut.
    box=39 if large else 28.5
    margin=28 if large else 17
    xx=x+margin;yy=y+margin
    c.setFillColor(BADGE);c.roundRect(xx,H-yy-box,box,box,4,fill=1,stroke=0)
    c.setFillColor(colors.white);c.setFont('ReadingB',7.5 if large else 6)
    c.drawCentredString(xx+box/2,H-yy-11 if large else H-yy-9,'LOT')
    c.setFont('ReadingB',21 if large else 15)
    c.drawCentredString(xx+box/2,H-yy-box+5,str(n))
    textx=xx+box+(9 if large else 8)
    label='VOYELLES' if n==1 else kind.upper()
    c.setFillColor(BLUE);c.setFont('ReadingB',9 if large else 6.8)
    c.drawString(textx,H-yy-(11 if large else 9),f'{label} · VARIANTE {v}')
    capw=114 if large else 74
    caph=25 if large else 19
    capx=x+w-margin-capw;capy=yy+(12 if large else 5)
    # Le mot PALIER et les trois ronds ont chacun une zone distincte.
    c.setFillColor(NAVY);c.roundRect(capx,H-capy-caph,capw,caph,caph/2,fill=1,stroke=0)
    c.setFillColor(colors.white);c.setFont('ReadingB',10 if large else 6.8)
    c.drawString(capx+9,H-capy-caph*.67,f'PALIER {p}')
    r=4.4 if large else 2.9
    for k in range(3):
        cx=capx+capw-(3-k)*(2*r+3)+r
        c.setStrokeColor(colors.white);c.setFillColor(colors.white)
        c.circle(cx,H-capy-caph/2,r,stroke=1,fill=int(k<p))
    graph=LOTS[n]['graph']
    size=18 if large else 12
    maxw=max(85,capx-textx-8)
    while pdfmetrics.stringWidth(graph,'ReadingB',size)>maxw and size>7:size-=.25
    c.setFont('ReadingB',size);c.setFillColor(BADGE)
    c.drawString(textx,H-yy-box+4,graph)

MULTI=[
    (2,'ch'),(5,'eau'),(5,'au'),(5,'ou'),
    (6,'on'),(6,'om'),(6,'oi'),(6,'an'),(6,'am'),
    (7,'en'),(7,'em'),(7,'ai'),(7,'ei'),(7,'et'),
    (8,'er'),(8,'ez'),(8,'es'),
    (11,'ain'),(11,'ein'),(11,'oin'),(11,'ien'),(11,'in'),(11,'im'),
    (12,'eu'),(12,'œu'),(12,'qu'),(12,'gn'),(12,'ph'),
    (15,'elle'),(15,'ette'),(15,'esse'),(15,'erre'),(15,'enne'),
    (16,'ss'),(17,'ill'),(17,'ail'),(17,'eil'),(17,'euil'),(17,'ouil'),
    (18,'aille'),(18,'eille'),(18,'euille'),(18,'ouille'),
    (19,'ay'),(19,'oy'),(19,'tion'),(20,'un'),(20,'um'),(20,'yn'),(20,'ym'),
]

DRAW_LOG=[]
def underline_spans(n,chars,kind):
    word=''.join(ch for ch,_,_ in chars).lower()
    candidates=[]
    for lot,g in MULTI:
        if lot>n:continue
        start=0
        while True:
            i=word.find(g,start)
            if i<0:break
            start=i+1;j=i+len(g)
            if any(s for _,_,s in chars[i:j]) and not (n>=15 and g.endswith('e')):continue
            if g in ('on','om','an','am','en','em','in','im','ain','ein','un','um','yn','ym'):
                if j<len(word) and word[j] in 'aeiouyéèêëîïôûùœnm':continue
            if g=='et' and j!=len(word):continue
            if g=='es' and not (word in ('les','des','mes','tes','ses') or n>=14):continue
            if g in ('ai','ei','eu','ou') and n>=17:
                # Les suites en /j/ sont traitées en entier par la priorité au plus long.
                pass
            candidates.append((i,j))
    chosen=[];occupied=set()
    for i,j in sorted(candidates,key=lambda z:(-(z[1]-z[0]),z[0])):
        if occupied.intersection(range(i,j)):continue
        chosen.append((i,j));occupied.update(range(i,j))
    return sorted(chosen)

def draw_item(c,s,x,y,maxw,size,mode,n,kind,alternate=0):
    chars=word_chars(s)
    word=''.join(z[0] for z in chars)
    actual=size
    while pdfmetrics.stringWidth(word,'ReadingB',actual)>maxw and actual>13:actual-=.25
    width=pdfmetrics.stringWidth(word,'ReadingB',actual)
    if width>maxw+.01:raise ValueError(('overflow',n,s,width,maxw))
    start=x-width/2
    positions=[start]
    for ch,_,_ in chars:positions.append(positions[-1]+pdfmetrics.stringWidth(ch,'ReadingB',actual))
    c.setFont('ReadingB',actual)
    for i,(ch,syll,silent) in enumerate(chars):
        if mode=='color':
            fill=GREY if silent else ([BLUE,ORANGE][(syll if kind=='mots' else syll+alternate)%2])
        else:fill=BLACK
        c.setFillColor(fill);c.drawString(positions[i],H-y,ch)
    if mode=='color' and n!=1:
        c.setStrokeColor(BLUE);c.setLineWidth(.85)
        for a,b in underline_spans(n,chars,kind):
            c.line(positions[a],H-y-4,positions[b],H-y-4)
    if mode=='arcs' and n!=1:
        c.setStrokeColor(ARC);c.setLineWidth(.9)
        for syll in sorted(set(z[1] for z in chars)):
            indices=[i for i,z in enumerate(chars) if z[1]==syll]
            a,b=positions[min(indices)],positions[max(indices)+1]
            c.bezier(a,H-y-4,a,H-y-13,b,H-y-13,b,H-y-4)
    DRAW_LOG.append(dict(lot=n,type=kind,mode=mode,item=word,font=actual,max_width=maxw,width=round(width,3)))

def one_grid(c,n,kind,p,v,mode,x,y,w,h):
    items=getgrid(n,kind,p,v)
    large=p==3
    header(c,n,kind,p,v,x,y,w,large)
    top=y+(83 if large else 61)
    bottom=y+h-16
    if p<3:
        rowh=(bottom-top)/len(items)
        textx=x+w*.54
        maxw=w-62
        base_size=26.5 if p==1 and kind=='mots' else 29 if kind=='mots' else 22 if p==1 else 23
        if n==1 and kind=='mots':base_size=25
        for i,r in enumerate(items):
            yy=top+i*rowh
            if r['role']=='extraterrestre':
                c.setFillColor(PALE);c.roundRect(x+36,H-yy-rowh+1,w-53,rowh-2,4,fill=1,stroke=0)
                alien(c,x+26,H-yy-rowh*.48,.95)
            else:
                c.setFont('Reading',6.5);c.setFillColor(GREY)
                c.drawCentredString(x+25,H-yy-rowh*.45,str(i+1))
                if i<len(items)-1:
                    c.setStrokeColor(LINE);c.setLineWidth(.4)
                    c.line(x+34,H-yy-rowh,x+w-17,H-yy-rowh)
            baseline=yy+rowh*.58
            draw_item(c,r['item'],textx,baseline,maxw,base_size,mode,n,kind,i)
    else:
        rows=4 if kind=='syllabes' else 5
        cols=5 if kind=='syllabes' else 4
        rowh=(bottom-top)/rows
        left=x+45;right=x+w-28;cw=(right-left)/cols
        for row in range(rows):
            yy=top+row*rowh
            if kind=='mots' and row==4 and n!=1:
                alien(c,x+34,H-yy-rowh*.46,1.25)
            else:
                c.setFont('Reading',8.5);c.setFillColor(GREY)
                c.drawCentredString(x+34,H-yy-rowh*.46,str(row+1))
            if row<rows-1:
                c.setStrokeColor(LINE);c.setLineWidth(.5)
                c.line(left,H-yy-rowh,right,H-yy-rowh)
            for col in range(cols):
                r=items[row*cols+col];xx=left+col*cw
                if r['role']=='extraterrestre':
                    c.setFillColor(PALE);c.roundRect(xx+2,H-yy-rowh+2,cw-4,rowh-5,4,fill=1,stroke=0)
                draw_item(c,r['item'],xx+cw/2,yy+rowh*.58,cw-8,28,mode,n,kind,row*cols+col)

def pages_for_lot(c,n,kind,mode,p):
    if p==1:
        guide_line(c,W/2,12,W/2,H-12);guide_line(c,12,H/2,W-12,H/2)
        for v,x,y in [('A',0,0),('B',W/2,0),('C',0,H/2)]:one_grid(c,n,kind,p,v,mode,x,y,W/2,H/2)
        c.showPage()
    else:
        for letters in ('AB','C'):
            guide_line(c,12,H/2,W-12,H/2) if p==3 else guide_line(c,W/2,12,W/2,H-12)
            for i,v in enumerate(letters):
                if p==2:one_grid(c,n,kind,p,v,mode,i*W/2,0,W/2,H)
                else:one_grid(c,n,kind,p,v,mode,0,i*H/2,W,H/2)
            c.showPage()

def cover(c,kind,title,mode):
    c.setFillColor(NAVY);c.setFont('ReadingB',22)
    c.drawString(42,H-62,'Lots 1 à 3 et 6 à 20')
    c.setFont('ReadingB',16);c.drawString(42,H-87,f'{kind.capitalize()} - {title}')
    c.setFont('Reading',10);c.setFillColor(BLACK)
    lines=[
        'Même progression et mêmes formats que les modèles des lots 4 et 5.',
        'A : entraînement ; B puis C : validation sans préparation de la grille.',
        'Palier 1 : 10 syllabes / 30 s ; 8 mots / 1 min.',
        'Palier 2 : 15 syllabes / 30 s ; 16 mots / 1 min.',
        'Palier 3 : 20 syllabes / 30 s ; 20 mots / 1 min.',
    ]
    if mode=='color':lines+=['Couleurs alternées, graphèmes complexes soulignés, lettres muettes en gris.']
    elif mode=='arcs':lines+=['Texte noir, arcs sous les syllabes.']
    else:lines+=['Texte noir, sans couleurs, sans soulignement et sans arcs.']
    lines+=['Lot 1 : étape préparatoire sur les voyelles ; voir les adaptations dans la notice.']
    for i,line in enumerate(lines):c.drawString(42,H-112-i*16,line)
    y=H-260
    c.setFillColor(NAVY);c.roundRect(42,y-21,W-84,23,4,fill=1,stroke=0)
    c.setFillColor(colors.white);c.setFont('ReadingB',9)
    for x,t in [(52,'Lot / graphèmes'),(330,'Palier 1'),(402,'Palier 2'),(476,'Palier 3')]:c.drawString(x,y-13,t)
    count=len(LOTS)
    for i,(n,d) in enumerate(LOTS.items()):
        yy=y-23-i*23
        if i%2==0:c.setFillColor(colors.HexColor('#f3f6fa'));c.rect(42,yy-22,W-84,23,fill=1,stroke=0)
        c.setFont('ReadingB',9);c.setFillColor(BADGE);c.drawString(52,yy-14,str(n))
        c.setFont('Reading',8.4);c.setFillColor(BLACK);c.drawString(75,yy-14,d['graph'])
        page1=2+i;page2=2+count+2*i;page3=2+3*count+2*i
        for x,txt in [(340,str(page1)),(412,f'{page2}-{page2+1}'),(486,f'{page3}-{page3+1}')]:c.drawString(x,yy-14,txt)
        for pageno,rect in [(page1,(326,yy-21,386,yy)),(page2,(396,yy-21,464,yy)),(page3,(470,yy-21,540,yy))]:
            c.linkRect('',f'page_{pageno}',rect,relative=0,thickness=0)
    c.setFillColor(NAVY);c.setFont('ReadingB',9)
    c.drawString(42,92,'Imprimer à taille réelle (100 %), recto simple. Découper sur les pointillés.')
    c.setFont('Reading',8.5);c.setFillColor(BLACK)
    c.drawString(42,76,'Palier 1 : 3 cartes et une case libre ; palier 2 : bandes ; palier 3 : grilles A5.')
    c.drawString(42,61,'Pour ne pas exposer B et C : donner uniquement A pendant l’entraînement.')
    c.setTitle(f'Supports de lecture - {kind} - {title} - Lots 1-3 et 6-20')
    c.setAuthor('Projet Paliers de lecture - supports complémentaires')
    c.showPage()

def make_collections():
    names=[]
    for key,kind,mode,title in VERSIONS:
        path=PDF/f'Lots_1-3_6-20_{key}.pdf'
        c=canvas.Canvas(str(path),pagesize=A4,pageCompression=1)
        cover(c,kind,title,mode)
        page=2
        for p in (1,2,3):
            for n in LOTS:
                # Signet au premier feuillet de chaque palier de lot.
                c.bookmarkPage(f'page_{page}')
                c.addOutlineEntry(f'Lot {n} - palier {p}',f'page_{page}',level=0)
                pages_for_lot(c,n,kind,mode,p)
                # Les liens ne visent que les premières pages des paliers.
                page += 1 if p==1 else 2
        c.save();names.append(path)
        for n in LOTS:
            folder=SINGLE/f'Lot_{n:02d}';folder.mkdir(exist_ok=True)
            c=canvas.Canvas(str(folder/f'Lot_{n:02d}_{key}.pdf'),pagesize=A4,pageCompression=1)
            c.setTitle(f'Lot {n} - {kind} - {title}')
            for p in (1,2,3):pages_for_lot(c,n,kind,mode,p)
            c.save()
    return names

def select_dictation(n,which):
    if n==1:
        return (['a','i','o','u','é'],['a · i','é · o','u · è']) if which==0 else (['y','e','è','é','u'],['i · u','è · a','o · é'])
    # Répartir les graphèmes entre les deux séries plutôt qu'un simple début de banque.
    g=syllable_grid(n,1,which)
    current=[r['item'] for r in g if r['role']=='cible']
    units=current[:5] if which==0 else current[-5:]
    d=LOTS[n]
    words=([d['short'][0],d['middle'][0],d['long'][0]] if which==0 else [d['short'][8],d['middle'][8],d['long'][8]])
    return units,words

def make_notice():
    path=PDF/'Notice_progression_revisions_et_dictees_Lots_1-3_6-20.pdf'
    styles=getSampleStyleSheet()
    styles.add(ParagraphStyle(name='MainTitle',fontName='ReadingB',fontSize=24,leading=28,textColor=NAVY,spaceAfter=16))
    styles.add(ParagraphStyle(name='Sub',fontName='ReadingB',fontSize=14,leading=18,textColor=BLUE,spaceBefore=10,spaceAfter=8))
    styles.add(ParagraphStyle(name='BodyR',fontName='Reading',fontSize=10.2,leading=14.5,textColor=BLACK,spaceAfter=8))
    styles.add(ParagraphStyle(name='SmallR',fontName='Reading',fontSize=8.7,leading=12,textColor=BLACK,spaceAfter=5))
    styles.add(ParagraphStyle(name='Cell',fontName='Reading',fontSize=9.2,leading=13,textColor=BLACK))
    story=[]
    def para(s,style='BodyR'):return Paragraph(s,styles[style])
    def sub(s):story.append(para(s,'Sub'))
    def text(s):story.append(para(s))
    story.append(para('Supports de lecture<br/>Lots 1 à 3 et 6 à 20','MainTitle'))
    text('Complément aux lots 4 et 5 du projet. Les cinq collections reprennent leurs formats, '
         'leurs trois paliers, les variantes A/B/C et la progression des aides. Les PDF sources restent inchangés.')
    sub('Choisir la version')
    text('<b>Syllabes :</b> imprégnation syllabique, puis aucune aide.<br/>'
         '<b>Mots :</b> imprégnation syllabique, puis arcs, puis aucune aide.<br/>'
         'Les lettres muettes sont grises uniquement dans la version en couleurs. '
         'Les soulignements regroupent les graphèmes complexes ; ils ne demandent pas une syllabe supplémentaire.')
    sub('Effectifs, temps et validation')
    rows=[['Palier','Syllabes, 30 secondes','Mots, 1 minute'],['1','10 items','6 mots + 2 extraterrestres'],
          ['2','15 items','12 mots + 4 extraterrestres'],['3','20 items','16 mots + 4 extraterrestres']]
    t=Table(rows,colWidths=[50,181,260]);t.setStyle(TableStyle([
        ('FONTNAME',(0,0),(-1,-1),'Reading'),('FONTNAME',(0,0),(-1,0),'ReadingB'),
        ('BACKGROUND',(0,0),(-1,0),NAVY),('TEXTCOLOR',(0,0),(-1,0),colors.white),
        ('FONTSIZE',(0,0),(-1,-1),9.5),('TOPPADDING',(0,0),(-1,-1),8),('BOTTOMPADDING',(0,0),(-1,-1),8),
        ('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.HexColor('#f1f5fa'),colors.white]),
    ]));story += [t,Spacer(1,12)]
    text('A sert à s’entraîner. Réserver B puis C à deux lectures sans préparation de la grille. '
         'Valider la grille entière dans le temps, avec au plus une erreur, deux fois de suite, puis la dictée. '
         'Valider les syllabes avant les mots. Suivre les règles du passeport existant pour les défis et le passage de palier.')
    sub('Révisions intégrées')
    text('Syllabes : <b>2 items anciens au palier 1, 4 au palier 2, 6 au palier 3</b>, '
         'intercalés parmi les cibles. Mots : <b>2 mots de révision au palier 1, 4 aux paliers 2 et 3</b>. '
         'Le palier 3 ajoute quatre mots plus longs ; certains réactivent aussi des lots anciens. '
         'Les révisions mélangent des acquis récents et plus anciens. Le lot 1 n’a pas de révision antérieure ; '
         'au lot 2, elle porte sur les voyelles, isolées ou reprises dans les mots. '
         'À partir du lot 9, deux révisions des paliers 2 et 3 sont des syllabes inverses.')
    text('Les mots des variantes peuvent se recouper, surtout aux premiers lots, comme dans les modèles. '
         'L’ordre et les extraterrestres changent. Les trois paliers d’une même variante sont progressifs : '
         'pour un défi après exposition à B ou C, utiliser une grille encore jamais lue ou une permutation préparée à part.')
    story.append(PageBreak())
    sub('Adaptations nécessaires, explicites')
    text('<b>Lot 1 :</b> pas de mots possibles avec les seules voyelles du lot. Les cartes « mots » sont '
         'remplacées par des suites de voyelles séparées par des points : a · i se lit successivement /a/, /i/, '
         'sans fusion en ai. Palier 1 : 8 suites de deux voyelles ; palier 2 : 16 suites de deux ; '
         'palier 3 : 20 suites de trois. Ce sont des exercices préparatoires, pas une mesure de fluence de mots. '
         'Les voyelles se répètent nécessairement dans les grilles de 10, 15 ou 20 items.')
    text('<b>Lot 2 :</b> faute de mots réguliers de trois syllabes avec ces seules lettres, '
         'les mots réels restent courts ; les quatre extraterrestres du palier 3 font trois syllabes. '
         'Quelques prénoms familiers élargissent le vocabulaire déchiffrable. '
         'Les mots en e muet sont introduits aux paliers 2 et 3.')
    text('<b>Lots complexes :</b> les structures du graphème sont conservées au palier 1 '
         '(fra, fla, elle, aille…). Les raccourcir en consonne + voyelle supprimerait la cible. '
         'Certains sons se lisent dans un court fragment de deux syllabes, notamment s entre deux voyelles '
         'et y dans ay/oy. Les grilles gardent les effectifs du modèle, mais ces fragments demandent plus '
         'qu’une syllabe simple : en tenir compte pour comparer les temps entre lots.')
    text('<b>Terminaisons du lot 8 :</b> le tiret dans -mer ou -tez indique un fragment de terminaison verbale. '
         'Lire er/ez /é/, et es /é/ dans les déterminants. Le mot mer et les fragments er /èr/ '
         'seront abordés au lot 14. Ne pas faire passer le même fragment ambigu pour deux mesures équivalentes.')
    text('<b>Découpage :</b> couleurs et arcs suivent les syllabes orales retenues ; '
         'un e final gris ne forme pas une syllabe supplémentaire. Le e caduc peut varier selon la prononciation '
         '(par exemple portefeuille). Dans les suites ay, oy, ill ou x, un groupe de lettres peut contribuer '
         'aux deux syllabes voisines ; le soulignement garde le groupe visible.')
    sub('Dictées de validation')
    text('Utiliser <b>la série A après la lecture de B, la série B après la lecture de C</b>. '
         'Dire deux fois ; l’élève répète, compte les sons et écrit. '
         '<b>Palier 1 :</b> les 3 premières unités et le premier mot ; '
         '<b>palier 2 :</b> les 5 unités et les 2 premiers mots ; '
         '<b>palier 3 :</b> les 5 unités et les 3 mots. Au lot 1, dicter des voyelles puis une suite, sans demander de mot.')
    text('Donner les lettres muettes indiquées entre crochets dans la banque source, et préciser la graphie '
         'quand plusieurs écritures donnent le même son : au/eau, on/om, an/am/en/em, ai/ei/ê/et, '
         'er/ez, in/im/ain/ein, eu/œu, c/ç/ss, ail/aille, etc. '
         'Ces précisions évitent de transformer une validation du code en dictée lexicale non préparée. '
         'Le projet retient au plus une erreur dans les syllabes et des mots justes ; appliquer ce critère '
         'aux quantités ajustées de chaque palier.')
    text('Avant la mesure, rendre les mots rares compréhensibles oralement, sans montrer la grille B ou C. '
         'Les seuils de temps viennent du projet ; ces nouvelles listes n’ont pas été étalonnées auprès d’élèves.')
    story.append(PageBreak())
    # Trois lots par page : notice de progression et révisions repérables.
    entries=list(LOTS.items())
    for start in range(0,len(entries),3):
        sub('Progression et révisions')
        for n,d in entries[start:start+3]:
            story.append(para(f'Lot {n} · {escape(d["graph"])}','Sub'))
            text(escape(d['note']))
            if n!=1:
                rs=SYL_REVIEW[n].split()
                text('<b>Révisions en syllabes, réparties entre A/B/C :</b> '+escape(' · '.join(plain(s) for s in rs))+'.')
                text('<b>Révisions en mots :</b> '+escape(' · '.join(plain(s) for s in d['review']))+'.')
        story.append(PageBreak())
    for start in range(0,len(entries),3):
        sub('Dictées - séries A et B')
        for n,d in entries[start:start+3]:
            story.append(para(f'Lot {n} · {escape(d["graph"])}','Sub'))
            for which,label in [(0,'A'),(1,'B')]:
                units,words=select_dictation(n,which)
                text(f'<b>Série {label}, unités :</b> '+escape(' · '.join(plain(z) for z in units)))
                text(f'<b>Série {label}, '+('suites' if n==1 else 'mots')+' :</b> '+escape(' · '.join(plain(z) for z in words)))
        if start+3<len(entries):story.append(PageBreak())
    def footer(c,doc):
        c.setFont('Reading',8);c.setFillColor(GREY)
        c.drawString(42,24,'Supports complémentaires - progression du projet Paliers de lecture')
        c.drawRightString(W-42,24,str(doc.page))
    SimpleDocTemplate(str(path),pagesize=A4,rightMargin=42,leftMargin=42,topMargin=40,bottomMargin=40,
                      title='Notice, progression, révisions et dictées - Lots 1-3 et 6-20',
                      author='Projet Paliers de lecture').build(story,onFirstPage=footer,onLaterPages=footer)
    return path

def export_sources():
    (SRC/'banque_grilles.json').write_text(json.dumps(GRIDS,ensure_ascii=False,indent=2),encoding='utf-8')
    (SRC/'progression.json').write_text(json.dumps(LOTS,ensure_ascii=False,indent=2),encoding='utf-8')
    with (SRC/'banque_grilles.csv').open('w',encoding='utf-8-sig',newline='') as f:
        writer=csv.writer(f,delimiter=';')
        writer.writerow(['lot','type','palier','variante','position','item','syllabes_et_muettes','role'])
        for g in GRIDS:
            for i,r in enumerate(g['items'],1):
                writer.writerow([g['lot'],g['type'],g['palier'],g['variante'],i,plain(r['item']),r['item'],r['role']])
    for src in ('supports_data.py','build_supports.py'):
        if ROOT/src != SRC/src:shutil.copy2(ROOT/src,SRC/src)

def verify(collections,notice):
    issues=[]
    for g in GRIDS:
        n,p,kind,v=g['lot'],g['palier'],g['type'],g['variante']
        items=g['items'];expected=({1:10,2:15,3:20} if kind=='syllabes' else {1:8,2:16,3:20})[p]
        if len(items)!=expected:issues.append(('effectif',n,p,kind,v))
        if n==1:continue
        nr=2 if p==1 else (4 if kind=='mots' or p==2 else 6)
        if sum(r['role']=='revision' for r in items)!=nr:issues.append(('revisions',n,p,kind,v))
        if kind=='mots':
            np=2 if p==1 else 4
            if sum(r['role']=='extraterrestre' for r in items)!=np:issues.append(('pseudo',n,p,v))
            texts=[plain(r['item']).lower() for r in items]
            if len(set(texts))!=len(texts):issues.append(('doublon',n,p,v,texts))
            if p==3 and not any(r['item'].count('|')>=2 for r in items):issues.append(('3syllabes',n,v))
        # Codage des lettres muettes équilibré et sans syllabe vide.
        for r in items:
            s=r['item']
            if s.count('[')!=s.count(']') or '||' in s:issues.append(('balisage',n,s))
            if r['role']=='extraterrestre' and not pseudo_orthography(s):issues.append(('orthographe pseudo',n,p,v,s))
            future=future_graphemes(n,s)
            if future:issues.append(('graphème futur',n,p,kind,v,s,future))
    for path in collections:
        if len(PdfReader(str(path)).pages)!=91:issues.append(('pages',path.name))
    for path in SINGLE.glob('*/*.pdf'):
        if len(PdfReader(str(path)).pages)!=5:issues.append(('pages lot',path.name))
    minimum={}
    for r in DRAW_LOG:
        key=f'{r["type"]}_{r["mode"]}'
        minimum[key]=min(minimum.get(key,999),r['font'])
    report=dict(grilles_logiques=len(GRIDS),items_logiques=sum(len(g['items']) for g in GRIDS),
                collections_pdf=len(collections),pages_par_collection=91,fichiers_par_lot=90,
                pages_notice=len(PdfReader(str(notice)).pages),tailles_minimales=minimum,issues=issues)
    (OUT/'verification.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    if issues:raise AssertionError(json.dumps(issues,ensure_ascii=False,indent=2))
    return report

def archive(collections,notice):
    readme=('SUPPORTS DE LECTURE - LOTS 1 A 3 ET 6 A 20\n\n'
            'Les 5 collections regroupent tous les lots. Le sommaire est cliquable.\n'
            'par_lot/ contient les mêmes grilles, séparées en 5 fichiers par lot.\n'
            'Lire la notice avant la première utilisation (adaptations des lots 1 et 2, fragments contextuels, dictées).\n'
            'Impression : A4, taille réelle 100 %, recto simple, puis découper sur les pointillés.\n'
            'Les lots 4 et 5 du projet ne sont pas modifiés.\n\n'
            'sources/banque_grilles.csv : liste éditable des items, des révisions et des extraterrestres.\n'
            'Notation des sources : | = limite de syllabe ; [lettres] = lettres muettes.\n'
            'sources/supports_data.py et build_supports.py : banques et génération des PDF.\n'
            'Dépendances : Python, reportlab, pypdf ; police Arial ou Liberation Sans.\n'
            'verification.json : contrôles structurels ; les temps restent à vérifier en classe.\n')
    (OUT/'LIRE_AVANT_UTILISATION.txt').write_text(readme,encoding='utf-8-sig')
    path=ROOT/'output'/'Supports_lecture_Lots_1-3_6-20.zip'
    with zipfile.ZipFile(path,'w',zipfile.ZIP_DEFLATED) as z:
        for p in collections+[notice]:z.write(p,'collections/'+p.name)
        for p in OUT.rglob('*'):
            if p.is_file():z.write(p,p.relative_to(OUT))
    return path

if __name__=='__main__':
    export_sources()
    collections=make_collections()
    notice=make_notice()
    report=verify(collections,notice)
    bundle=archive(collections,notice)
    print(json.dumps(report,ensure_ascii=False,indent=2))
    print('Archive :',bundle)
