// Service worker CÉLESTE MARKET : cache hors ligne + notifications push
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");
firebase.initializeApp({
 apiKey:"AIzaSyCr6YVWlqwm7HEi6nwMcgi9Lwa0yPWMlRA",
 authDomain:"gen-lang-client-0923372859.firebaseapp.com",
 projectId:"gen-lang-client-0923372859",
 storageBucket:"gen-lang-client-0923372859.firebasestorage.app",
 messagingSenderId:"638062121990",
 appId:"1:638062121990:web:c1a4beb5ed8b8e9d311f87"
});
const messaging=firebase.messaging();
messaging.onBackgroundMessage(payload=>{
 const title=payload.notification?.title||"CÉLESTE MARKET";
 return self.registration.showNotification(title,{
  body:payload.notification?.body||"Une nouvelle commande vient d’être reçue.",
  icon:"./icon-192.png",badge:"./icon-192.png",tag:payload.data?.tag||"celeste-new-order",
  renotify:true,vibrate:[250,120,250,120,350],data:{url:payload.data?.url||"./#admin"}
 });
});
self.addEventListener("notificationclick",event=>{
 event.notification.close();
 const target=new URL(event.notification.data?.url||"./#admin",self.location.origin).href;
 event.waitUntil((async()=>{
  const list=await clients.matchAll({type:"window",includeUncontrolled:true});
  for(const client of list){if(client.url.startsWith(self.location.origin)&&"focus" in client){await client.navigate(target);return client.focus()}}
  return clients.openWindow(target);
 })());
});
const C="celeste-market-v5";
const SHELL=["./","index.html","app.js","firebase-config.js","manifest.webmanifest","embleme-celeste.svg","embleme-celeste-officiel.webp","icon-192.png","icon-512.png","apple-touch-icon.png","veste_lin.jpg","robe_terracotta.jpg","chemise_ivoire.jpg","pantalon_espresso.jpg"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=="GET"||u.origin!==location.origin)return; // Firebase, WhatsApp, polices : jamais interceptés
 e.respondWith(fetch(r).then(res=>{const copy=res.clone();caches.open(C).then(c=>c.put(r,copy));return res}).catch(()=>caches.match(r).then(m=>m||caches.match("index.html"))))});
