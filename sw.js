// Service worker C-market : réseau d'abord, copie hors ligne en secours
const C="cmarket-v1";
const SHELL=["./","index.html","app.js","firebase-config.js","manifest.webmanifest","icons/icon-192.png","icons/icon-512.png","img/veste_lin.jpg","img/robe_terracotta.jpg","img/chemise_ivoire.jpg","img/pantalon_espresso.jpg"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=="GET"||u.origin!==location.origin)return; // Firebase, WhatsApp, polices : jamais interceptés
 e.respondWith(fetch(r).then(res=>{const copy=res.clone();caches.open(C).then(c=>c.put(r,copy));return res}).catch(()=>caches.match(r).then(m=>m||caches.match("index.html"))))});
