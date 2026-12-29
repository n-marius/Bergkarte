# Schreibt touren/index.json, das Verzeichnis für die App. Nach jeder neuen oder geänderten Tour ausführen: python3 build-touren.py
import datetime,glob,hashlib,json,os,re,sys
import xml.etree.ElementTree as E
N={'g':'http://www.topografix.com/GPX/1/1','b':'https://github.com/n-marius/Bergkarte'}
types=set(re.findall(r"\bT\('(\w+)'",open('js/types.js',encoding='utf8').read()))
try: old={t['datei']:t for t in json.load(open('touren/index.json',encoding='utf8'))['touren']}
except FileNotFoundError: old={}
out=[];bad=[]
for f in sorted(glob.glob('touren/*.gpx')):
    d=os.path.basename(f);raw=open(f,'rb').read();r=E.fromstring(raw);name=r.findtext('g:metadata/g:name','',N).strip()
    trk=r.findall('g:trk',N);days=[t for t in trk if t.find('g:extensions/b:form',N) is None]
    if not name: bad.append(d+': Name der Tour fehlt')
    if not days: bad.append(d+': kein Tagesabschnitt')
    if x:={e.text for e in r.iter('{%s}typ'%N['b'])}-types: bad.append(d+': unbekannte Typen '+', '.join(map(str,x)))
    if any(p.find('g:ele',N) is None for t in days for p in t.iter('{%s}trkpt'%N['g'])): bad.append(d+': Höhen fehlen in einem Tagesabschnitt')
    h=hashlib.sha256(raw).hexdigest()[:16];o=old.get(d)
    out.append({'datei':d,'name':name,'pruef':h,'stand':o['stand'] if o and o['pruef']==h else datetime.date.today().isoformat()})
if bad: sys.exit('Nicht geschrieben:\n'+'\n'.join(bad))
json.dump({'touren':out},open('touren/index.json','w',encoding='utf8'),ensure_ascii=False,indent=1)
for t in out: print(t)
