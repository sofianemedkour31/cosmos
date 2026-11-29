"""Convertit les voix françaises locales en IMA ADPCM intégré au jeu."""
from pathlib import Path
import array
import audioop
import base64
import json
import math
import statistics
import wave

ROOT=Path(__file__).resolve().parents[1]
STEPS=[7,8,9,10,11,12,13,14,16,17,19,21,23,25,28,31,34,37,41,45,50,55,60,66,73,80,88,97,107,118,130,143,157,173,190,209,230,253,279,307,337,371,408,449,494,544,598,658,724,796,876,963,1060,1166,1282,1411,1552,1707,1878,2066,2272,2499,2749,3024,3327,3660,4026,4428,4871,5358,5894,6484,7132,7845,8630,9493,10442,11487,12635,13899,15289,16818,18500,20350,22385,24623,27086,29794,32767]
INC=[-1,-1,-1,-1,2,4,6,8]


def encode(samples):
    pred=0; index=0; result=bytearray(); first=None
    for sample in samples:
        step=STEPS[index]; delta=sample-pred
        code=8 if delta<0 else 0; delta=abs(delta); change=step>>3
        if delta>=step:code|=4;delta-=step;change+=step
        if delta>=step>>1:code|=2;delta-=step>>1;change+=step>>1
        if delta>=step>>2:code|=1;change+=step>>2
        pred=max(-32768,min(32767,pred+(-change if code&8 else change)))
        index=max(0,min(88,index+INC[code&7]))
        if first is None:first=code
        else:result.append((first<<4)|code);first=None
    if first is not None:result.append(first<<4)
    return bytes(result)


def load_sound(path):
    with wave.open(str(path),'rb') as w:
        width=w.getsampwidth(); rate=w.getframerate(); channels=w.getnchannels();raw=w.readframes(w.getnframes())
    if width!=2:raw=audioop.lin2lin(raw,width,2)
    if channels==2:raw=audioop.tomono(raw,2,.5,.5)
    raw,_=audioop.ratecv(raw,2,1,rate,16000,None)
    samples=array.array('h',raw)
    active=[i for i,s in enumerate(samples) if abs(s)>30]
    if not active:raise ValueError(('Enregistrement silencieux',path))
    start=max(0,active[0]-640);end=min(len(samples),active[-1]+1280)
    samples=samples[start:end]
    peak=max(abs(s) for s in samples)
    gain=min(3,27000/peak)
    samples=array.array('h',(int(s*gain) for s in samples))
    duration=len(samples)/16000
    assert .1<duration<12,(path,duration)
    return encode(samples),duration


def main():
    specs=json.loads((ROOT/'content/pronunciations.json').read_text(encoding='utf-8'))
    data=json.loads((ROOT/'content/reading-data.json').read_text(encoding='utf-8'))
    cache={};durations=[]
    for i,(word,sp) in enumerate(specs.items(),1):
        audio_id=sp['audio_id']
        if audio_id not in cache:
            pcm,duration=load_sound(ROOT/'tmp/parcours/audio'/f'{audio_id}.wav')
            cache[audio_id]={'pcm':base64.b64encode(pcm).decode('ascii'),'rate':16000,'duration':round(duration,3)}
            durations.append(duration)
        data['clips'][word]={**cache[audio_id],'ipa':sp['ipa']}
    for tiers in data['bank'].values():
        for variants in tiers.values():
            for kinds in variants.values():
                for values in kinds.values():
                    for word in values:assert word in data['clips'],word
    data['edition']={'lots':20,'sectors':7,'grids':360,'audioItems':len(specs),'voice':'Microsoft Hortense fr-FR',
        'counts':data['counts'],'sources':['banque_grilles.json','Lots_4-5_Mots_3_aucune_aide.pdf','Lots_4-5_Syllabes_2_aucune_aide.pdf']}
    target=ROOT/'content/game-data.json'
    target.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    print(f'{len(specs)} sons disponibles ; {len(cache)} enregistrements ; {target.stat().st_size} octets.')
    print(f'Durees : {min(durations):.2f} a {max(durations):.2f} s, mediane {statistics.median(durations):.2f} s.')


if __name__=='__main__':main()
