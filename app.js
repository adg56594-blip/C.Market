import {initializeApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,GoogleAuthProvider,signInWithPopup,signInWithRedirect,onAuthStateChanged,signOut} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {initializeFirestore,collection,doc,getDoc,getDocs,setDoc,updateDoc,deleteDoc,query,where,orderBy,limit,serverTimestamp,Timestamp,writeBatch} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {firebaseConfig,databaseId,WHATSAPP} from "./firebase-config.js";

/* ---------- utilitaires ---------- */
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const LS={get(k,d){try{const v=localStorage.getItem(k);return v===null?d:JSON.parse(v)}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
const R=655.957,FREE=150,FEE=9,CATS={VESTES:"Vestes",ROBES:"Robes",HAUTS:"Hauts",PANTALONS:"Pantalons"};
const eurFcfa=e=>e>0?Math.round(e*R/100)*100:0;
const F=e=>eurFcfa(e).toLocaleString("fr-FR")+" FCFA";
let cur=LS.get("cm_cur","FCFA");
const M=e=>cur==="FCFA"?F(e):e.toLocaleString("fr-FR",{style:"currency",currency:"EUR"});
const rid=n=>{const a=new Uint8Array(n);crypto.getRandomValues(a);return [...a].map(b=>"abcdefghijklmnopqrstuvwxyz0123456789"[b%36]).join("")};
const b64=u=>btoa(String.fromCharCode(...u)),unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const hex=u=>[...u].map(b=>b.toString(16).padStart(2,"0")).join("");
const sha=async t=>hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t))));
const colHex=n=>"#"+(Number(n)&0xFFFFFF).toString(16).padStart(6,"0");
const PROMOS={CMARKET10:10,SOLENE10:10,BIENVENUE15:15,ATELIER20:20};
const PAY={WHATSAPP_PAY:["Lien de paiement WhatsApp","Carte bancaire ou Apple/Google Pay via lien sécurisé"],MOBILE_MONEY:["Mobile Money (MTN / Moov / Wave)","Paiement instantané, numéro communiqué sur WhatsApp"],CASH_ON_DELIVERY:["Paiement à la livraison","Espèces ou Mobile Money à réception"]};
const ST={EN_ATTENTE_ADMIN:"En attente",RECU_EMIS:"Reçu émis",EN_LIVRAISON:"En livraison",LIVREE:"Livrée",EXPEDIEE:"Expédiée"};

/* ---------- Firebase ---------- */
const configured=!JSON.stringify(firebaseConfig).includes("REMPLACER");
let auth=null,db=null;
if(configured){const app=initializeApp(firebaseConfig);auth=getAuth(app);db=initializeFirestore(app,{experimentalAutoDetectLongPolling:true},databaseId)}

/* ---------- catalogue ---------- */
const FALLBACK=[
["veste","Veste Croisée Riviera","Lin lavé double boutonnage","VESTES",165,195,"Pièce phare","100 % lin européen certifié (240 g/m²), doublure respirante","Taillée dans un lin souple et texturé, cette veste croisée offre une épaule structurée sans rigidité.","Nettoyage à sec doux ou lavage délicat à froid.",["XS","S","M","L","XL"],[["Sable doré","#D2BE9E"],["Bleu marine","#0D47A1"],["Écru naturel","#EDE6DA"]],"veste_lin"],
["robe","Robe Portefeuille Sienne","Lin froissé et ceinture nouée","ROBES",129,0,"Nouveau","100 % lin biologique prélavé","Une coupe midi fluide qui épouse la silhouette grâce à son lien contrastant à nouer à la taille.","Lavage machine 30 °C, séchage à l’air libre.",["XS","S","M","L"],[["Terracotta","#B85233"],["Vert émeraude","#16A34A"],["Noir encre","#231F1D"]],"robe_terracotta"],
["chemise","Chemise Popeline Céleste","Coton et soie, boutons de nacre","HAUTS",89,0,"Essentiel","72 % coton peigné bio, 28 % soie de mûrier","Un tombé fluide au toucher soyeux et lumineux, coupe légèrement ample.","Lavage à la main ou programme laine/soie 20 °C.",["XS","S","M","L","XL"],[["Blanc pur","#FFFFFF"],["Bleu ciel","#60A5FA"],["Sable clair","#D9C7B0"]],"chemise_ivoire"],
["pantalon","Pantalon Tailleur Palazzo","Jambe large à doubles pinces","PANTALONS",118,135,"Édition limitée","55 % laine vierge, 45 % lin tissé serré","Taille haute flatteuse, doubles pinces marquées et tombé fluide.","Repassage vapeur doux, nettoyage à sec recommandé.",["34","36","38","40","42"],[["Espresso","#3E312A"],["Bleu nuit","#0A2540"],["Greige","#A3988C"]],"pantalon_espresso"]
].map(a=>({id:a[0],name:a[1],subtitle:a[2],category:a[3],priceEur:a[4],originalPriceEur:a[5]||null,badge:a[6],fabric:a[7],description:a[8],careNote:a[9],sizes:a[10],cols:a[11],preset:a[12],inStock:true,oos:[],active:true,img:`img/${a[12]}.jpg`}));
const imgOf=d=>d.imageData?"data:image/jpeg;base64,"+d.imageData:(d.imageUrl&&d.imageUrl.startsWith("https://")?d.imageUrl:`img/${/^[a-z_]+$/.test(d.presetImageKey||"")?d.presetImageKey:"veste_lin"}.jpg`);
const fromDoc=(id,d)=>({id,name:d.name,subtitle:d.subtitle,category:d.category,priceEur:d.priceEur,originalPriceEur:d.originalPriceEur||null,badge:d.badge||"",fabric:d.fabric,description:d.description,careNote:d.careNote,sizes:d.sizes||[],cols:(d.colorNames||[]).map((n,i)=>[n,colHex(d.colorHexes[i])]),preset:d.presetImageKey,inStock:d.inStock!==false,oos:d.outOfStockSizes||[],active:d.active!==false,imageUrl:d.imageUrl||"",img:imgOf(d)});
let P=FALLBACK,live=false;
async function loadCatalog(){
 if(!db)return;
 try{const s=await getDocs(query(collection(db,"products"),where("active","==",true)));
  if(!s.empty){P=s.docs.map(d=>fromDoc(d.id,d.data()));live=true}}catch(e){console.warn("Catalogue Firestore indisponible",e)}
 if(view==="shop"||view==="fav")render()}
const prod=id=>P.find(p=>p.id===id);

/* ---------- état boutique ---------- */
let view="shop",cat="Tout",q="",cart=LS.get("cm_cart",[]),favs=LS.get("cm_favs",[]),promo=null,sel=null,step="cart",done=null;
const save=()=>{LS.set("cm_cart",cart);LS.set("cm_favs",favs)};
const totals=()=>{const sub=cart.reduce((a,l)=>{const p=prod(l.id);return a+(p?p.priceEur*l.q:0)},0),pc=promo?PROMOS[promo]:0,ds=sub*pc/100,dl=sub===0||sub>=FREE?0:FEE;return{sub,pc,ds,dl,tot:sub-ds+dl}};
const cartCount=()=>cart.reduce((a,l)=>a+l.q,0);

/* ---------- affichage principal ---------- */
function tabs(){
 const T=[["shop","🛍️","Boutique"],["fav","♥","Favoris"],["cart","🧺","Panier"+(cartCount()?" ("+cartCount()+")":"")],["orders","🧾","Commandes"]];
 if(view==="admin")T.splice(0,T.length,["shop","←","Quitter l’admin"]);
 $("#tabs").innerHTML=T.map(t=>`<button data-a="go" data-v="${t[0]}" ${view===t[0]?'aria-current="true"':""}><b>${t[1]}</b>${t[2]}</button>`).join("")}
function render(){
 document.body.classList.toggle("sp",view==="admin");
 tabs();
 const A=$("#app");
 if(view==="shop"||view==="fav")A.innerHTML=shopHTML(),grid();
 else if(view==="cart")A.innerHTML=cartHTML();
 else if(view==="orders")ordersView();
 else adminView()}
let deferred=null;
const head=()=>`<header class="top"><div class="brand"><b>C-market</b><span>Mode &amp; Prêt-à-Porter</span></div>${deferred?'<button class="btn alt sm" data-a="install">Installer l’application</button>':""}</header>`;
function shopHTML(){
 const fav=view==="fav";
 return head()+`<div class="wrap">${fav?"<h2>Mes favoris</h2>":`<section class="hero"><div><h1>Style moderne et commande directe</h1><p>Consultez la collection sans inscription, puis commandez en un clic sur WhatsApp au +229 98 18 47 59.</p><a class="btn" href="#cat">Découvrir la collection</a></div><img src="${esc(P[0]?.img||"")}" alt=""></section>`}
 <input class="srch" id="s" type="search" placeholder="Rechercher un vêtement, une matière…" aria-label="Rechercher" value="${esc(q)}">
 ${fav?"":`<div class="chips" id="cat">${["Tout",...Object.values(CATS)].map(c=>`<button data-a="cat" data-v="${c}" aria-pressed="${c===cat}">${c}</button>`).join("")}</div>`}
 <div class="grid" id="grid"></div></div>`}
function grid(){
 const t=q.toLowerCase(),fav=view==="fav";
 const L=P.filter(p=>(fav?favs.includes(p.id):cat==="Tout"||CATS[p.category]===cat)&&(!t||(p.name+p.subtitle+p.fabric).toLowerCase().includes(t)));
 $("#grid").innerHTML=L.length?L.map(p=>{const out=!p.inStock||!p.sizes.some(s=>!p.oos.includes(s));return `<article class="card" tabindex="0" data-a="open" data-id="${esc(p.id)}"><div class="ph"><img src="${esc(p.img)}" alt="${esc(p.name)}" loading="lazy">${p.badge?`<span class="bd">${esc(p.badge)}</span>`:""}<button class="hb ${favs.includes(p.id)?"on":""}" data-a="fav" data-id="${esc(p.id)}" aria-label="Ajouter aux favoris">♥</button>${out?'<span class="sold">Épuisé</span>':""}</div><h3>${esc(p.name)}</h3><p class="sub">${esc(p.subtitle)}</p><p class="pr">${F(p.priceEur)}${p.originalPriceEur?`<s>${F(p.originalPriceEur)}</s>`:""}</p></article>`}).join(""):`<p class="empty">${fav?"Aucun coup de cœur. Touchez le cœur sur un article pour le retrouver ici.":"Aucun article ne correspond à votre recherche."}</p>`;
 const s=$("#s");if(s&&!s._b){s._b=1;s.addEventListener("input",e=>{q=e.target.value;grid()})}}

/* ---------- fiche produit ---------- */
function openProd(id){const p=prod(id);if(!p)return;sel={id,sz:null,col:p.cols[0]?.[0]||""};drawProd();$("#dp").showModal()}
function drawProd(){
 const p=prod(sel.id),out=!p.inStock||!p.sizes.some(s=>!p.oos.includes(s));
 $("#dpb").innerHTML=`<button class="x" data-a="close" aria-label="Fermer">✕</button><img class="big" src="${esc(p.img)}" alt="${esc(p.name)}"><h2>${esc(p.name)}</h2><p class="sub">${esc(p.subtitle)}</p><p class="pr" style="font-size:20px">${F(p.priceEur)}${p.originalPriceEur?`<s>${F(p.originalPriceEur)}</s>`:""}</p><p>${esc(p.description)}</p>
 <p class="lbl">Taille</p><div class="opts">${p.sizes.map(s=>`<button data-a="sz" data-v="${esc(s)}" aria-pressed="${sel.sz===s}" ${p.oos.includes(s)?"disabled":""}>${esc(s)}</button>`).join("")}</div>
 <p class="lbl">Couleur : ${esc(sel.col)}</p><div class="opts">${p.cols.map(c=>`<button data-a="col" data-v="${esc(c[0])}" aria-pressed="${sel.col===c[0]}"><span class="dot" style="background:${esc(c[1])}"></span>${esc(c[0])}</button>`).join("")}</div>
 <p class="lbl">Matière et confection</p><p class="mut">${esc(p.fabric)}</p><p class="mut">${esc(p.careNote)}</p><p class="err" id="pe"></p>
 <div class="stack">${out?'<button class="btn" disabled>Épuisé</button>':'<button class="btn" data-a="add">Commander / Ajouter</button>'}<a class="btn alt" target="_blank" rel="noopener" href="https://wa.me/${WHATSAPP}?text=${encodeURIComponent("Bonjour C-market, je suis intéressé(e) par : "+p.name)}">Discuter sur WhatsApp</a></div>`}

/* ---------- panier & commande ---------- */
function sums(t){return `<div class="row"><span>Sous-total</span><span>${F(t.sub)}</span></div>${t.pc?`<div class="row"><span>Remise ${esc(promo)} (−${t.pc} %)</span><span>−${F(t.ds)}</span></div>`:""}<div class="row"><span>Livraison</span><span>${t.dl?F(t.dl):"Offerte"}</span></div><div class="row tot"><span>Total à régler</span><span>${F(t.tot)}</span></div>`}
function cartHTML(){
 cart=cart.filter(l=>prod(l.id));
 if(!cart.length)return head()+`<div class="wrap"><h2>Votre panier est vide</h2><p class="mut">Parcourez les articles C-market et commandez directement, sans créer de compte.</p><button class="btn" data-a="go" data-v="shop">Explorer la boutique</button></div>`;
 const t=totals();
 return head()+`<div class="wrap"><h2>Votre panier</h2>${cart.map((l,i)=>{const p=prod(l.id);return `<div class="ln"><img src="${esc(p.img)}" alt=""><div><b>${esc(p.name)}</b><div class="mut" style="margin:0">Taille ${esc(l.sz)} · ${esc(l.col)}</div><div>${F(p.priceEur*l.q)}</div><div class="q"><button data-a="qm" data-i="${i}" aria-label="Diminuer">−</button><b>${l.q}</b><button data-a="qp" data-i="${i}" aria-label="Augmenter">+</button><button class="rm" data-a="rm" data-i="${i}">Retirer</button></div></div></div>`}).join("")}
 <div class="promo"><input id="pc" placeholder="Code promo (ex : CMARKET10)" aria-label="Code promo" value="${esc(promo||"")}"><button class="btn alt" data-a="promo">Appliquer</button></div><p class="err" id="pm"></p>${sums(t)}
 <div class="stack"><button class="btn" data-a="checkout">Commander</button><button class="btn alt" data-a="clear">Vider le panier</button></div></div>`}
function checkout(){
 const t=totals();
 $("#dcb").innerHTML=done?`<button class="x" data-a="close" aria-label="Fermer">✕</button><h2>Commande envoyée</h2><div class="ok">Votre récapitulatif <b>${esc(done)}</b> est prêt dans WhatsApp. Envoyez le message : C-market confirmera votre commande et vous enverra le reçu officiel.</div><button class="btn" data-a="close">Retour à la boutique</button>`:
 `<button class="x" data-a="close" aria-label="Fermer">✕</button><h2>Finaliser la commande</h2><p class="mut">Aucune inscription requise. C-market prépare votre reçu officiel et vous l’envoie sur WhatsApp.</p>
 <label class="fld">Nom *<input id="fn" autocomplete="family-name"></label><label class="fld">Prénom *<input id="fp" autocomplete="given-name"></label><label class="fld">Numéro WhatsApp * (ex : +229 98 18 47 59)<input id="fw" type="tel" autocomplete="tel"></label><label class="fld">Localisation / adresse de livraison *<input id="fa" autocomplete="street-address"></label><label class="fld">Note pour la boutique (facultatif)<textarea id="fo" rows="2"></textarea></label>
 <p class="lbl">Mode de règlement souhaité</p>${Object.keys(PAY).map((k,i)=>`<label class="pay"><input type="radio" name="pay" value="${k}" ${i===0?"checked":""}><span><b>${PAY[k][0]}</b><small>${PAY[k][1]}</small></span></label>`).join("")}
 ${sums(t)}<p class="err" id="fe"></p><div class="stack"><button class="btn" data-a="send">Confirmer ma commande</button></div>`;
 if(!$("#dc").open)$("#dc").showModal()}
async function send(){
 const v=id=>$(id).value.trim(),nom=v("#fn"),pre=v("#fp"),tel=v("#fw"),adr=v("#fa"),note=v("#fo");
 if(!nom||!pre||tel.length<6||adr.length<4){$("#fe").textContent="Renseignez le nom, le prénom, un numéro WhatsApp valide et l’adresse de livraison.";return}
 const t=totals(),ref="CM-"+(1000+Math.floor(Math.random()*9000)),pay=$("input[name=pay]:checked").value,client=(pre+" "+nom).slice(0,80);
 const lines=cart.map(l=>{const p=prod(l.id);return `${l.q}x ${p.name} (Taille ${l.sz} · ${l.col}) — ${F(p.priceEur*l.q)}`});
 const msg=["🛍️ *NOUVELLE COMMANDE — C-MARKET* ✨","Réf : *"+ref+"*","","👕 *Articles commandés :*",...lines.map(l=>"• "+l),"","💶 *Récapitulatif :*","Sous-total : "+F(t.sub),...(t.pc?[`Code promo (${promo} -${t.pc}%) : -${F(t.ds)}`]:[]),"Livraison : "+(t.dl?F(t.dl):"Offerte"),"*TOTAL À RÉGLER : "+F(t.tot)+"*","","💳 *Paiement souhaité :* "+PAY[pay][0],"","📦 *Livraison & coordonnées :*","Client : "+client,"WhatsApp : "+tel,"Localisation : "+adr,...(note?["Note : "+note]:[]),"","Merci de confirmer ma commande 🙏"].join("\n");
 const rec={ref,tracking:rid(32),id:rid(20),date:new Date().toLocaleString("fr-FR"),total:F(t.tot),items:lines.join(" ; ").slice(0,1000)};
 const saving=saveOrder(rec,lines,t,client,tel,adr,note,pay,msg,promo);
 window.open(`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(msg)}`,"_blank");
 const o=LS.get("cm_orders",[]);o.unshift(rec);LS.set("cm_orders",o.slice(0,50));
 cart=[];promo=null;done=ref;save();render();checkout();await saving}
async function saveOrder(rec,lines,t,client,tel,adr,note,pay,msg,promoCode){
 if(!db)return;
 try{
  const now=serverTimestamp(),sig=await sha(JSON.stringify([rec.ref,rec.total,rec.items,Date.now()]));
  await setDoc(doc(db,"order_statuses",rec.tracking),{orderRef:rec.ref,status:"EN_ATTENTE_ADMIN",createdAt:now,updatedAt:now});
  const d={orderRef:rec.ref,dateLabel:rec.date.slice(0,40),itemsSummary:rec.items,lineItems:lines.slice(0,50),itemCount:Math.min(200,cartCountOf(lines)),subtotalEur:Math.max(.01,t.sub),discountPercent:t.pc,discountAmountEur:t.ds,deliveryFeeEur:t.dl,totalEur:Math.max(.01,t.tot),totalFormatted:rec.total,customerName:client,customerPhone:tel.slice(0,30),deliveryAddress:adr.slice(0,240),paymentMethod:pay,status:"EN_ATTENTE_ADMIN",whatsappMessage:msg.slice(0,3000),merchantNumber:"+"+WHATSAPP,receiptSignature:sig,trackingId:rec.tracking,createdAt:now,updatedAt:now};
  if(note)d.orderNote=note.slice(0,240);if(promoCode)d.appliedPromoCode=promoCode;
  await setDoc(doc(db,"store_orders",rec.id),d)}catch(e){console.warn("Commande non enregistrée",e)}}
const cartCountOf=l=>l.reduce((a,s)=>a+(parseInt(s)||1),0);

/* ---------- mes commandes ---------- */
async function ordersView(){
 const o=LS.get("cm_orders",[]);
 $("#app").innerHTML=head()+`<div class="wrap"><h2>Mes commandes</h2>${o.length?o.map(x=>`<div class="ord"><h3>${esc(x.ref)}</h3><p class="mut">${esc(x.date)}</p><p>${esc(x.items)}</p><b>${esc(x.total)}</b> <span class="pill" id="st-${esc(x.tracking)}">…</span><div class="stack"><a class="btn alt sm" target="_blank" rel="noopener" href="https://wa.me/${WHATSAPP}?text=${encodeURIComponent("Bonjour C-market, concernant ma commande "+x.ref)}">Discuter avec C-market</a></div></div>`).join(""):`<p class="mut">Aucune commande enregistrée. Vos commandes envoyées à C-market apparaîtront ici.</p>`}</div>`;
 if(!db)return;
 for(const x of o){try{const s=await getDoc(doc(db,"order_statuses",x.tracking));const e=document.getElementById("st-"+x.tracking);if(e)e.textContent=s.exists()?(ST[s.data().status]||s.data().status):"Envoyée"}catch{const e=document.getElementById("st-"+x.tracking);if(e)e.textContent="Envoyée"}}}

/* ================== ESPACE ADMIN ================== */
const A={user:null,ready:false,isSuper:false,isAdmin:false,unlocked:false,tab:"prod",products:[],orders:[],invites:[],msg:"",edit:null,busy:false,link:"",confirmDel:null};
if(auth)onAuthStateChanged(auth,async u=>{A.user=u;A.ready=false;A.unlocked=false;if(view==="admin")render();if(u)await checkAdmin();A.ready=true;if(view==="admin")render()});
else A.ready=true;
async function checkAdmin(){
 A.isSuper=A.isAdmin=false;const u=A.user;
 try{await getDocs(query(collection(db,"admin_invites"),limit(1)));A.isSuper=A.isAdmin=true;return}catch{}
 try{const s=await getDoc(doc(db,"admins",u.uid));A.isAdmin=s.exists()}catch{}}
async function login(){
 const p=new GoogleAuthProvider();p.setCustomParameters({prompt:"select_account"});
 try{await signInWithPopup(auth,p)}catch(e){if(["auth/popup-blocked","auth/operation-not-supported-in-this-environment"].includes(e.code))await signInWithRedirect(auth,p);else{A.msg="Connexion impossible : "+(e.code||e.message);render()}}}
const vk=()=>"cm_vault_"+A.user.uid;
async function pbk(code,salt){const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(code),"PBKDF2",false,["deriveBits"]);return new Uint8Array(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt,iterations:120000},k,256))}
async function setVault(c1,c2){
 if(c1.length<6)return"Le code doit contenir au moins 6 caractères.";if(c1!==c2)return"Les deux codes ne correspondent pas.";
 const salt=crypto.getRandomValues(new Uint8Array(16));LS.set(vk(),{salt:b64(salt),hash:b64(await pbk(c1,salt)),fails:0,lock:0});A.unlocked=true;return""}
async function unlock(code){
 const v=LS.get(vk(),null);if(!v)return"Coffre-fort non configuré.";
 const now=Date.now();if(v.lock>now)return`Trop d’essais. Réessayez dans ${Math.ceil((v.lock-now)/1000)} s.`;
 const h=await pbk(code,unb64(v.salt));let ok=h.length===32;const r=unb64(v.hash);for(let i=0;i<32;i++)if(h[i]!==r[i])ok=false;
 if(ok){v.fails=0;v.lock=0;LS.set(vk(),v);A.unlocked=true;return""}
 v.fails++;if(v.fails>=5){v.lock=now+300000}else if(v.fails>=3){v.lock=now+30000}LS.set(vk(),v);
 return v.lock>now?"Trop d’essais. Coffre-fort verrouillé temporairement.":`Code incorrect. Il vous reste ${5-v.fails} essai(s).`}
function inviteToken(s){s=(s||"").trim();if(/^[A-Za-z0-9_-]{32,128}$/.test(s))return s;try{const t=new URL(s).searchParams.get("invite")||new URL(s).searchParams.get("token");return t&&/^[A-Za-z0-9_-]{32,128}$/.test(t)?t:null}catch{return null}}
async function claim(raw){
 const tok=inviteToken(raw);if(!tok)return"Lien d’invitation invalide.";
 const h=await sha(tok),ir=doc(db,"admin_invites",h);
 try{const s=await getDoc(ir);if(!s.exists())return"Invitation introuvable.";const i=s.data();
  if(i.used||i.revoked||i.expiresAt.toMillis()<Date.now())return"Cette invitation est expirée, utilisée ou révoquée.";
  const b=writeBatch(db);b.update(ir,{used:true,usedByUid:A.user.uid,usedByEmail:A.user.email,usedAt:serverTimestamp()});
  b.set(doc(db,"admins",A.user.uid),{email:A.user.email,uid:A.user.uid,inviteHash:h,grantedBy:i.createdBy,createdAt:serverTimestamp()});
  await b.commit();sessionStorage.removeItem("cm_invite");await checkAdmin();return""}catch(e){return"Invitation refusée : vérifiez que ce compte correspond à l’invitation."}}

function adminView(){
 const root=$("#app");
 if(!configured){root.innerHTML=`<div class="center"><div class="logo">C</div><h2>Configuration requise</h2><p class="mut">Ouvrez le fichier <b>firebase-config.js</b> et collez-y la configuration de votre application Web Firebase (voir LISEZMOI.txt).</p></div>`;return}
 if(!A.ready){root.innerHTML=`<div class="center"><div class="logo">C</div><p class="mut">Vérification…</p></div>`;return}
 const msg=A.msg?`<p class="err">${esc(A.msg)}</p>`:"";
 if(!A.user){root.innerHTML=`<div class="center"><div class="logo">C</div><h2>Espace administrateur</h2><p class="mut">Connectez-vous avec le compte Google autorisé pour gérer la boutique.</p>${sessionStorage.getItem("cm_invite")?'<p class="ok">Invitation détectée : connectez-vous pour l’accepter.</p>':""}${msg}<button class="btn" data-a="login">Connexion Admin Google</button></div>`;return}
 const who=`<div class="bar"><div class="av">${esc((A.user.email||"?")[0].toUpperCase())}</div><div class="who"><b>${esc(A.user.displayName||"Administrateur")}</b><small>${esc(A.user.email)}</small></div>`;
 if(!A.isAdmin){root.innerHTML=`<div class="center"><div class="logo">🔒</div><h2>Accès réservé</h2><p class="mut">Le compte ${esc(A.user.email)} n’a pas les droits administrateur. Collez un lien d’invitation pour les obtenir.</p><label class="fld">Lien ou code d’invitation<input id="inv" value="${esc(sessionStorage.getItem("cm_invite")?location.origin+location.pathname+"?invite="+sessionStorage.getItem("cm_invite"):"")}"></label>${msg}<button class="btn" data-a="claim">Utiliser l’invitation</button><button class="btn alt" data-a="logout">Changer de compte Google</button></div>`;return}
 const v=LS.get(vk(),null);
 if(!A.unlocked){
  root.innerHTML=!v?`<div class="center"><div class="logo">🔐</div><h2>Créer le coffre-fort</h2><p class="mut">Choisissez un code secret (6 caractères minimum). Il sera demandé à chaque ouverture de l’espace admin sur cet appareil.</p><label class="fld">Code secret administrateur<input id="c1" type="password" autocomplete="new-password"></label><label class="fld">Confirmer le code secret<input id="c2" type="password" autocomplete="new-password"></label>${msg}<button class="btn" data-a="vault">Activer le coffre-fort</button><button class="btn alt" data-a="logout">Se déconnecter</button></div>`
  :`<div class="center"><div class="logo">🔐</div><h2>Espace verrouillé</h2><label class="fld">Code secret<input id="c1" type="password" autocomplete="current-password"></label>${msg}<button class="btn" data-a="unlock">Déverrouiller</button><button class="btn alt" data-a="logout">Se déconnecter</button></div>`;return}
 const tb=[["prod","Produits"],["orders","Commandes"],...(A.isSuper?[["inv","Invitations"]]:[])];
 root.innerHTML=who+`<button class="btn alt sm" data-a="lock">Verrouiller</button><button class="btn alt sm" data-a="logout">Déconnexion</button></div><div class="wrap"><div class="chips">${tb.map(t=>`<button data-a="atab" data-v="${t[0]}" aria-pressed="${A.tab===t[0]}">${t[1]}</button>`).join("")}<button data-a="cur" aria-label="Changer de devise">Devise : ${cur==="FCFA"?"FCFA":"EUR"}</button></div>${msg}<div id="ab"></div></div>`;
 if(A.tab==="prod")prodTab();else if(A.tab==="orders")ordTab();else invTab()}
async function prodTab(){
 const b=$("#ab");b.innerHTML=`<button class="btn" data-a="newp">+ Ajouter un vêtement</button><p class="mut" id="pl">Chargement…</p>`;
 try{const s=A.isSuper?await getDocs(collection(db,"products")):await getDocs(query(collection(db,"products"),where("active","==",true)));A.products=s.docs.map(d=>fromDoc(d.id,d.data()))}catch(e){A.msg="Lecture des produits refusée.";A.products=[]}
 const L=A.products;$("#pl").outerHTML=L.length?L.map(p=>`<div class="panel"><img src="${esc(p.img)}" alt=""><div><h3>${esc(p.name)}</h3><span class="mut">${esc(CATS[p.category]||p.category)} · ${M(p.priceEur)} ${p.active?"":"· masqué"} ${p.inStock?"":"· épuisé"}</span></div><div class="acts"><button class="btn alt sm" data-a="editp" data-id="${esc(p.id)}">Modifier</button><button class="btn alt sm" data-a="stock" data-id="${esc(p.id)}">${p.inStock?"Marquer épuisé":"Remettre en stock"}</button><button class="btn alt sm" data-a="vis" data-id="${esc(p.id)}">${p.active?"Masquer":"Afficher"}</button>${A.confirmDel===p.id?`<button class="btn dng sm" data-a="delp" data-id="${esc(p.id)}">Confirmer la suppression</button>`:`<button class="btn dng sm" data-a="askdel" data-id="${esc(p.id)}">Supprimer</button>`}</div></div>`).join(""):`<p class="mut">Aucun produit dans la base. Ajoutez votre premier vêtement.</p>`}
function formP(p){
 const e=p||{name:"",subtitle:"",category:"VESTES",priceEur:0,fabric:"",careNote:"",description:"",sizes:[],oos:[],cols:[],badge:"",originalPriceEur:null,imageUrl:""};
 const pv=x=>x?(cur==="FCFA"?eurFcfa(x):x.toFixed(2)):"";
 $("#dfb").innerHTML=`<button class="x" data-a="close" aria-label="Fermer">✕</button><h2>${p?"Modifier":"Nouveau"} vêtement</h2>
 <label class="fld">Photo<input id="f-file" type="file" accept="image/*"></label><label class="fld">Ou URL photo HTTPS (facultatif)<input id="f-url" value="${esc(e.imageUrl)}"></label>
 <label class="fld">Nom du vêtement *<input id="f-name" maxlength="80" value="${esc(e.name)}"></label><label class="fld">Sous-titre / coupe *<input id="f-sub" maxlength="120" value="${esc(e.subtitle)}"></label>
 <label class="fld">Catégorie<select id="f-cat">${Object.entries(CATS).map(([k,v])=>`<option value="${k}" ${e.category===k?"selected":""}>${v}</option>`).join("")}</select></label>
 <label class="fld">Prix (${cur==="FCFA"?"FCFA":"€"}) *<input id="f-price" inputmode="decimal" value="${pv(e.priceEur)}"></label><label class="fld">Ancien prix (${cur==="FCFA"?"FCFA":"€"})<input id="f-old" inputmode="decimal" value="${pv(e.originalPriceEur)}"></label>
 <label class="fld">Badge (ex : Nouveau)<input id="f-badge" maxlength="30" value="${esc(e.badge)}"></label><label class="fld">Matière et composition *<input id="f-fab" maxlength="240" value="${esc(e.fabric)}"></label>
 <label class="fld">Conseil d’entretien *<input id="f-care" maxlength="240" value="${esc(e.careNote)}"></label><label class="fld">Description détaillée *<textarea id="f-desc" rows="3" maxlength="1000">${esc(e.description)}</textarea></label>
 <label class="fld">Tailles disponibles (séparées par des virgules) *<input id="f-sizes" value="${esc(e.sizes.join(", "))}"></label><label class="fld">Tailles épuisées<input id="f-oos" value="${esc(e.oos.join(", "))}"></label>
 <label class="fld">Coloris, un par ligne : Nom #RRGGBB *<textarea id="f-cols" rows="3">${esc(e.cols.map(c=>c[0]+" "+c[1]).join("\n"))}</textarea></label>
 <p class="err" id="fe2"></p><button class="btn" style="width:100%" data-a="savep" data-id="${esc(p?.id||"")}">${p?"Enregistrer":"Publier dans la boutique"}</button>`;
 $("#df").showModal()}
async function compress(file){
 const bmp=await createImageBitmap(file);let w=720,q=.8;
 for(let i=0;i<6;i++){const sc=Math.min(1,w/bmp.width),c=document.createElement("canvas");c.width=Math.round(bmp.width*sc);c.height=Math.round(bmp.height*sc);c.getContext("2d").drawImage(bmp,0,0,c.width,c.height);const o=c.toDataURL("image/jpeg",q).split(",")[1];if(o.length<240000)return o;w*=.8;q-=.08}return null}
async function saveP(id){
 const v=s=>$(s).value.trim(),err=m=>{$("#fe2").textContent=m},pe=x=>{const n=parseFloat(x.replace(/\s/g,"").replace(",","."));return n>0?(cur==="FCFA"?n/R:n):null};
 const name=v("#f-name"),sub=v("#f-sub"),fab=v("#f-fab"),care=v("#f-care"),desc=v("#f-desc"),price=pe(v("#f-price")),old=v("#f-old")?pe(v("#f-old")):null;
 const sizes=v("#f-sizes").split(",").map(s=>s.trim()).filter(Boolean).slice(0,10),oos=v("#f-oos").split(",").map(s=>s.trim()).filter(s=>sizes.includes(s));
 const cols=v("#f-cols").split("\n").map(l=>l.trim().match(/^(.+?)\s+#?([0-9a-fA-F]{6})$/)).filter(Boolean).slice(0,8);
 if(name.length<2||sub.length<2||fab.length<2||care.length<2||desc.length<5)return err("Remplissez tous les champs obligatoires (*).");
 if(!price||price>50000)return err("Prix invalide.");if(!sizes.length)return err("Indiquez au moins une taille.");if(!cols.length)return err("Indiquez au moins un coloris, ex : Noir #000000");
 const url=v("#f-url");if(url&&!/^https:\/\/.{1,490}$/.test(url))return err("L’URL de la photo doit commencer par https://");
 const d={name,subtitle:sub,category:v("#f-cat"),priceEur:price,fabric:fab,description:desc,careNote:care,sizes,colorNames:cols.map(c=>c[1]),colorHexes:cols.map(c=>0xFF000000+parseInt(c[2],16)),outOfStockSizes:oos,updatedAt:serverTimestamp()};
 if(old)d.originalPriceEur=old;if(v("#f-badge"))d.badge=v("#f-badge").slice(0,30);if(url)d.imageUrl=url;
 const f=$("#f-file").files[0];if(f){try{const o=await compress(f);if(!o)return err("Photo trop lourde : choisissez-en une plus petite.");d.imageData=o}catch{return err("Photo illisible.")}}
 try{
  if(id){const cur0=A.products.find(p=>p.id===id);d.presetImageKey=cur0?.preset||"veste_lin";await updateDoc(doc(db,"products",id),d)}
  else{d.presetImageKey="veste_lin";d.inStock=true;d.active=true;d.createdBy=A.user.uid;d.createdAt=serverTimestamp();await setDoc(doc(db,"products",rid(8)+"-"+name.toLowerCase().replace(/[^a-z0-9]+/g,"-").slice(0,40).replace(/^-+|-+$/g,"")),d)}
  $("#df").close();A.msg="";loadCatalog();prodTab()}catch(e){err("Enregistrement refusé : "+(e.code||e.message))}}
async function patchP(id,f){try{await updateDoc(doc(db,"products",id),{...f,updatedAt:serverTimestamp()});loadCatalog();prodTab()}catch(e){A.msg="Action refusée.";render()}}

async function ordTab(){
 const b=$("#ab");b.innerHTML=`<p class="mut">Chargement des commandes…</p>`;
 try{const s=await getDocs(query(collection(db,"store_orders"),orderBy("createdAt","desc"),limit(100)));A.orders=s.docs.map(d=>({id:d.id,...d.data()}))}catch{A.orders=[];b.innerHTML=`<p class="err">Lecture des commandes refusée.</p>`;return}
 b.innerHTML=A.orders.length?A.orders.map(o=>`<div class="ord"><h3>${esc(o.orderRef)} · ${esc(o.totalFormatted)}</h3><p class="mut">${esc(o.dateLabel)} · ${esc(o.customerName)} · ${esc(o.customerPhone)}</p><p>${esc(o.itemsSummary)}</p><p class="mut">Livraison : ${esc(o.deliveryAddress)}${o.orderNote?" · Note : "+esc(o.orderNote):""}<br>Règlement : ${esc(PAY[o.paymentMethod]?.[0]||o.paymentMethod)}</p>
 <label class="fld">Statut<select data-a="status" data-id="${esc(o.id)}">${Object.entries(ST).map(([k,t])=>`<option value="${k}" ${o.status===k?"selected":""}>${t}</option>`).join("")}</select></label>
 <div class="stack"><button class="btn sm" data-a="receipt" data-id="${esc(o.id)}">Envoyer le reçu sur WhatsApp</button><button class="btn alt sm" data-a="print" data-id="${esc(o.id)}">Imprimer le reçu</button><button class="btn dng sm" data-a="delo" data-id="${esc(o.id)}">Supprimer</button></div></div>`).join(""):`<p class="mut">Aucune commande pour l’instant.</p>`}
async function setStatus(id,status,issue){
 const o=A.orders.find(x=>x.id===id);const f={status,updatedAt:serverTimestamp()};if(issue){f.issuedBy=A.user.uid;f.issuedAt=serverTimestamp()}
 try{await updateDoc(doc(db,"store_orders",id),f);if(o?.trackingId)try{await updateDoc(doc(db,"order_statuses",o.trackingId),{status,updatedAt:serverTimestamp()})}catch{}}catch{A.msg="Mise à jour refusée.";render();return false}
 return true}
const receiptText=o=>["🧾 *REÇU OFFICIEL — C-MARKET* ✅","Référence : *"+o.orderRef+"*","Date : "+o.dateLabel,"","👤 *Client & livraison :*","Nom : "+o.customerName,"WhatsApp : "+o.customerPhone,"Localisation : "+o.deliveryAddress,"","👕 *Articles :*",...(o.lineItems||[]).map(l=>"• "+l),"","*TOTAL : "+o.totalFormatted+"*","Règlement : "+(PAY[o.paymentMethod]?.[0]||""),"Signature : "+String(o.receiptSignature).slice(0,16),"","Merci de votre confiance ! — C-market"].join("\n");
function waLink(phone,text){return"https://wa.me/"+phone.replace(/[^0-9]/g,"")+"?text="+encodeURIComponent(text)}
function printReceipt(o){
 const w=window.open("","_blank");if(!w)return;
 w.document.write(`<!doctype html><meta charset="utf-8"><title>Reçu ${esc(o.orderRef)}</title><body style="font:15px/1.5 system-ui;max-width:460px;margin:24px auto;padding:0 16px"><h1 style="font-size:22px">Reçu officiel — C-market</h1><p>Référence <b>${esc(o.orderRef)}</b><br>${esc(o.dateLabel)}</p><p><b>${esc(o.customerName)}</b><br>${esc(o.customerPhone)}<br>${esc(o.deliveryAddress)}</p><ul>${(o.lineItems||[]).map(l=>`<li>${esc(l)}</li>`).join("")}</ul><p style="font-size:18px"><b>Total : ${esc(o.totalFormatted)}</b></p><p>Règlement : ${esc(PAY[o.paymentMethod]?.[0]||"")}</p><p style="color:#666;font-size:12px">Signature ${esc(o.receiptSignature)}</p><script>onload=()=>print()<\/script>`);w.document.close()}

async function invTab(){
 const b=$("#ab");
 try{const s=await getDocs(query(collection(db,"admin_invites"),orderBy("createdAt","desc"),limit(50)));A.invites=s.docs.map(d=>({id:d.id,...d.data()}))}catch{A.invites=[]}
 b.innerHTML=`<div class="ord"><h3>Inviter un administrateur</h3><label class="fld">Nom de l’invitation *<input id="il" maxlength="60" placeholder="Ex : Assistante boutique"></label><label class="fld">Email Google autorisé (facultatif)<input id="ie" type="email" maxlength="120"></label><p class="mut">Valable 7 jours, utilisable une seule fois.</p><p class="err" id="ier"></p><button class="btn" data-a="mkinv">Créer le lien d’invitation</button>${A.link?`<div class="ok"><b>Lien à envoyer :</b><br><span style="word-break:break-all">${esc(A.link)}</span><div class="stack"><button class="btn alt sm" data-a="copy">Copier le lien</button><a class="btn alt sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent("Invitation administrateur C-market : "+A.link)}">Envoyer par WhatsApp</a></div><small>Ce lien ne s’affichera plus après fermeture de cette page.</small></div>`:""}</div>
 ${A.invites.map(i=>{const st=i.revoked?"Révoquée":i.used?"Utilisée par "+esc(i.usedByEmail||""):i.expiresAt.toMillis()<Date.now()?"Expirée":"Active";return `<div class="ord"><b>${esc(i.label)}</b> <span class="pill">${st}</span><p class="mut">${i.targetEmail?esc(i.targetEmail)+" · ":""}expire le ${i.expiresAt.toDate().toLocaleDateString("fr-FR")}</p>${!i.used&&!i.revoked?`<button class="btn dng sm" data-a="revoke" data-id="${esc(i.id)}">Révoquer</button>`:""}</div>`}).join("")}`}
async function mkInv(){
 const l=$("#il").value.trim(),e=$("#ie").value.trim();if(l.length<2){$("#ier").textContent="Donnez un nom à l’invitation.";return}
 const tok=b64(crypto.getRandomValues(new Uint8Array(32))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""),h=await sha(tok);
 const d={label:l,createdBy:A.user.uid,createdAt:serverTimestamp(),expiresAt:Timestamp.fromMillis(Date.now()+7*864e5),used:false,revoked:false};if(e)d.targetEmail=e;
 try{await setDoc(doc(db,"admin_invites",h),d);A.link=location.origin+location.pathname+"?invite="+tok;invTab()}catch{$("#ier").textContent="Création refusée."}}

/* ---------- actions ---------- */
document.addEventListener("click",async e=>{
 const el=e.target.closest("[data-a]");if(!el||el.tagName==="SELECT")return;
 const a=el.dataset.a,id=el.dataset.id,i=+el.dataset.i,v=el.dataset.v;
 if(a==="go"){view=v;if(v!=="admin"&&location.hash==="#admin")history.replaceState(null,"",location.pathname+location.search);if(v!=="admin")A.msg="";render();window.scrollTo(0,0)}
 else if(a==="open")openProd(id);
 else if(a==="fav"){e.stopPropagation();favs=favs.includes(id)?favs.filter(x=>x!==id):[...favs,id];save();grid()}
 else if(a==="cat"){cat=v;render()}
 else if(a==="close"){["dp","dc","df"].forEach(d=>$("#"+d).open&&$("#"+d).close());done=null}
 else if(a==="sz"){sel.sz=v;drawProd()}else if(a==="col"){sel.col=v;drawProd()}
 else if(a==="add"){if(!sel.sz){$("#pe").textContent="Choisissez une taille.";return}const l=cart.find(x=>x.id===sel.id&&x.sz===sel.sz&&x.col===sel.col);l?l.q++:cart.push({id:sel.id,sz:sel.sz,col:sel.col,q:1});save();$("#dp").close();view="cart";render()}
 else if(a==="qp"){cart[i].q++;save();render()}else if(a==="qm"){cart[i].q>1?cart[i].q--:cart.splice(i,1);save();render()}
 else if(a==="rm"){cart.splice(i,1);save();render()}else if(a==="clear"){cart=[];promo=null;save();render()}
 else if(a==="promo"){const c=$("#pc").value.trim().toUpperCase();if(PROMOS[c]||!c){promo=c||null;render()}else $("#pm").textContent="Ce code promo n’existe pas."}
 else if(a==="checkout"){done=null;checkout()}else if(a==="send")send();
 else if(a==="install"){if(deferred){deferred.prompt();await deferred.userChoice.catch(()=>{});deferred=null;render()}}
 else if(a==="login")login();
 else if(a==="logout"){await signOut(auth);A.unlocked=false}
 else if(a==="lock"){A.unlocked=false;render()}
 else if(a==="vault"){A.msg=await setVault($("#c1").value,$("#c2").value);render()}
 else if(a==="unlock"){A.msg=await unlock($("#c1").value);render()}
 else if(a==="claim"){A.msg=await claim($("#inv").value);render()}
 else if(a==="atab"){A.tab=v;A.msg="";render()}
 else if(a==="cur"){cur=cur==="FCFA"?"EUR":"FCFA";LS.set("cm_cur",cur);render()}
 else if(a==="newp")formP(null);else if(a==="editp")formP(A.products.find(p=>p.id===id));else if(a==="savep")saveP(id);
 else if(a==="stock"){const p=A.products.find(x=>x.id===id);patchP(id,{inStock:!p.inStock})}
 else if(a==="vis"){const p=A.products.find(x=>x.id===id);patchP(id,{active:!p.active})}
 else if(a==="askdel"){A.confirmDel=id;prodTab()}
 else if(a==="delp"){try{await deleteDoc(doc(db,"products",id));A.confirmDel=null;loadCatalog();prodTab()}catch{A.msg="Suppression refusée.";render()}}
 else if(a==="receipt"){const o=A.orders.find(x=>x.id===id);window.open(waLink(o.customerPhone,receiptText(o)),"_blank");if(await setStatus(id,"RECU_EMIS",true))ordTab()}
 else if(a==="print"){printReceipt(A.orders.find(x=>x.id===id))}
 else if(a==="delo"){try{await deleteDoc(doc(db,"store_orders",id));ordTab()}catch{A.msg="Suppression refusée.";render()}}
 else if(a==="mkinv")mkInv();
 else if(a==="revoke"){try{await updateDoc(doc(db,"admin_invites",id),{revoked:true});invTab()}catch{A.msg="Révocation refusée.";render()}}
 else if(a==="copy"){try{await navigator.clipboard.writeText(A.link);el.textContent="Lien copié"}catch{el.textContent="Copie impossible : sélectionnez le lien"}}});
document.addEventListener("change",async e=>{const el=e.target;if(el.dataset.a==="status"){if(await setStatus(el.dataset.id,el.value,el.value==="RECU_EMIS"))ordTab()}});
document.addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target.classList?.contains("card"))openProd(e.target.dataset.id)});
$$("dialog").forEach(d=>d.addEventListener("click",e=>{if(e.target===d){d.close();done=null}}));

/* ---------- démarrage ---------- */
const inv=new URLSearchParams(location.search).get("invite");
if(inv&&/^[A-Za-z0-9_-]{32,128}$/.test(inv)){sessionStorage.setItem("cm_invite",inv);view="admin";history.replaceState(null,"",location.pathname)}
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferred=e;if(view!=="admin")render()});
window.addEventListener("appinstalled",()=>{deferred=null;render()});
if("serviceWorker"in navigator&&location.protocol==="https:")navigator.serviceWorker.register("sw.js").catch(()=>{});
if(location.hash==="#admin")view="admin";
window.addEventListener("hashchange",()=>{if(location.hash==="#admin"){view="admin";render()}});
render();loadCatalog();
