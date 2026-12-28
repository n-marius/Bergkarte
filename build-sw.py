# Erzeugt sw.js mit Dateiliste und Prüfsumme. Nach jeder Änderung an der App ausführen: python3 build-sw.py
import glob,hashlib,json,os
F=sorted(f for p in('index.html','app.css','manifest.webmanifest','js/*.js','vendor/*.js','vendor/*.css','fonts/*/*.pbf','icons/*.png','layers/*.json') for f in glob.glob(p))
v=hashlib.sha256(b''.join(f.encode()+open(f,'rb').read() for f in F)).hexdigest()[:12]
open('sw.js','w').write("""// Erzeugt durch build-sw.py, nicht von Hand ändern
const V='bk-%s',F=%s;
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(['./',...F].map(f=>new Request(f,{cache:'reload'}))))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('bk-')&&x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('message',e=>{if(e.data==='neu')self.skipWaiting()});
// App-Dateien kommen immer aus dem Gerätespeicher, auch wenn Netz da wäre. Fremde Server laufen nicht über den Service Worker.
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
e.respondWith(caches.open(V).then(async c=>(await c.match(e.request.mode==='navigate'?'./':e.request,{ignoreSearch:true}))||fetch(e.request)))});
"""%(v,json.dumps(F)))
print(v,len(F),'Dateien',sum(os.path.getsize(f) for f in F)//1024,'KB')
