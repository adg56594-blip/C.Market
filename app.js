import {initializeApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,GoogleAuthProvider,signInWithPopup,signInWithRedirect,onAuthStateChanged,signOut} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {initializeFirestore,collection,collectionGroup,doc,getDoc,getDocs,setDoc,updateDoc,deleteDoc,query,where,orderBy,limit,serverTimestamp,Timestamp,writeBatch,runTransaction} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {getMessaging,getToken} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js";
import {firebaseConfig,databaseId,WHATSAPP,FirebaseVapidKey,NotificationWorkerUrl} from "./firebase-config.js";

/* ---------- utilitaires ---------- */
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const LS={get(k,d){try{const v=localStorage.getItem(k);return v===null?d:JSON.parse(v)}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
const R=655.957,FREE=50000/R,FEE=9,STORE_CATS={VETEMENTS:"Vêtements célestes",PARFUMS:"Parfums",ACCESSOIRES:"Accessoires",BOUGIES:"Bougies",PAGNES:"Pagnes & tissus",LIVRES:"Livres & objets de dévotion"},CATS={...STORE_CATS,VESTES:"Vêtements célestes",ROBES:"Robes",HAUTS:"Hauts",PANTALONS:"Pantalons"};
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
const DELIVERY_ZONES={COTONOU:"Cotonou",CALAVI:"Abomey-Calavi",PORTO_NOVO:"Porto-Novo",OTHER:"Autre ville / zone"};
const PAY={WHATSAPP_PAY:["Lien de paiement WhatsApp","Carte bancaire ou Apple/Google Pay via lien sécurisé"],MOBILE_MONEY:["Mobile Money (MTN / Moov / Wave)","Paiement instantané, numéro communiqué sur WhatsApp"],CASH_ON_DELIVERY:["Paiement à la livraison","Espèces ou Mobile Money à réception"]};
const ST={EN_ATTENTE_ADMIN:"En attente de validation",CONFIRMEE:"Commande validée",RECU_EMIS:"Reçu émis",EN_LIVRAISON:"En livraison",EXPEDIEE:"Expédiée",LIVREE:"Livrée"};

/* ---------- Firebase ---------- */
const configured=!JSON.stringify(firebaseConfig).includes("REMPLACER");
let auth=null,db=null;
if(configured){const app=initializeApp(firebaseConfig);auth=getAuth(app);db=initializeFirestore(app,{experimentalAutoDetectLongPolling:true},databaseId)}

/* ---------- catalogue ---------- */
const FALLBACK=[];
const imgOf=d=>d.imageData?"data:image/jpeg;base64,"+d.imageData:(d.imageUrl&&d.imageUrl.startsWith("https://")?d.imageUrl:"embleme-celeste.svg");
const fromDoc=(id,d)=>({id,name:d.name,subtitle:d.subtitle,category:d.category,priceEur:d.priceEur,originalPriceEur:d.originalPriceEur||null,badge:d.badge||"",fabric:d.fabric,description:d.description,careNote:d.careNote,sizes:d.sizes||[],cols:(d.colorNames||[]).map((n,i)=>[n,colHex(d.colorHexes[i])]),preset:d.presetImageKey,inStock:d.inStock!==false,manualOos:d.outOfStockSizes||[],oos:[...(d.outOfStockSizes||[]),...Object.keys(d.sizeStock||{}).filter(k=>d.sizeStock[k]===0)],active:d.active!==false,imageUrl:d.imageUrl||"",images:[...new Set([imgOf(d),...(Array.isArray(d.imageUrls)?d.imageUrls:[]),...(Array.isArray(d.extraImages)?d.extraImages.map(x=>String(x).startsWith("data:")?x:"data:image/jpeg;base64,"+x):[])])].slice(0,5),stockQuantity:Number.isInteger(d.stockQuantity)?d.stockQuantity:null,sizeStock:d.sizeStock&&typeof d.sizeStock==="object"?d.sizeStock:{},ratingAvg:Number(d.ratingAvg)||0,reviewCount:Number(d.reviewCount)||0,img:imgOf(d)});
let P=FALLBACK,live=false,catalogLoading=true;
async function loadCatalog(){
 if(!db){catalogLoading=false;if(view==="shop"||view==="fav")render();return}
 try{const s=await getDocs(query(collection(db,"products"),where("active","==",true)));
  if(!s.empty){P=s.docs.map(d=>fromDoc(d.id,d.data())).filter(p=>Object.prototype.hasOwnProperty.call(CATS,p.category));live=true}}catch(e){console.warn("Catalogue Firestore indisponible",e)}
 catalogLoading=false;
 if(view==="shop"||view==="fav")render()}
async function loadDeliverySettings(){if(!db)return;try{const snap=await getDoc(doc(db,"store_settings","delivery"));if(snap.exists()&&snap.data().zones){for(const key of Object.keys(DELIVERY_ZONES)){const z=snap.data().zones[key];if(z&&Number.isFinite(Number(z.feeFcfa))&&typeof z.eta==="string")deliverySettings[key]={feeFcfa:Math.max(0,Math.min(500000,Math.round(Number(z.feeFcfa)))),eta:z.eta.slice(0,100)}}}}catch(e){console.warn("Paramètres de livraison non chargés",e)}}
const prod=id=>P.find(p=>p.id===id);

/* ---------- état boutique ---------- */
let view="shop",cat="Tout",q="",sort="newest",cart=LS.get("cm_cart",[]),favs=LS.get("cm_favs",[]),promo=null,sel=null,step="cart",done=null,infoPage="faq",deliveryZone="COTONOU",deliverySettings={COTONOU:{feeFcfa:Math.round(FEE*R),eta:"À confirmer par WhatsApp"},CALAVI:{feeFcfa:Math.round(FEE*R),eta:"À confirmer par WhatsApp"},PORTO_NOVO:{feeFcfa:Math.round(FEE*R),eta:"À confirmer par WhatsApp"},OTHER:{feeFcfa:Math.round(FEE*R),eta:"À confirmer par WhatsApp"}};
const save=()=>{LS.set("cm_cart",cart);LS.set("cm_favs",favs)};
const totals=()=>{const sub=cart.reduce((a,l)=>{const p=prod(l.id);return a+(p?p.priceEur*l.q:0)},0),pc=promo?PROMOS[promo]:0,ds=sub*pc/100,zoneFee=(Number(deliverySettings[deliveryZone]?.feeFcfa)||0)/R,dl=sub===0||sub>=FREE?0:zoneFee;return{sub,pc,ds,dl,tot:sub-ds+dl}};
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
 else if(view==="info")$("#app").innerHTML=infoHTML();
 else adminView()}
let deferred=null;
const head=()=>`<header class="top"><div class="brand"><img class="brand-mark" src="embleme-celeste-officiel.webp" alt="Emblème officiel du Christianisme Céleste"><div><b>CÉLESTE MARKET</b><span>La boutique du Christianisme Céleste</span></div></div>${deferred?'<button class="btn alt sm" data-a="install">Installer l’application</button>':""}</header>`;
function shopHTML(){
 const fav=view==="fav";
 return head()+`<div class="wrap">${fav?"<h2>Mes favoris</h2>":`<section class="hero"><div><h1>La foi, la tradition et l’élégance réunies.</h1><p>Vêtements liturgiques, parfums, pagnes et accessoires — commandez simplement, sans compte.</p></div></section><div class="shop-trust"><span>🔒 Paiement sécurisé</span><span>📦 Suivi des commandes</span><span>💬 Support WhatsApp</span></div><p class="delivery-note">Livraison gratuite à partir de 50 000 FCFA. Les frais et délais sont précisés avant validation.</p>`}
 <div class="catalog-tools"><input class="srch" id="s" type="search" placeholder="Rechercher un article céleste…" aria-label="Rechercher" value="${esc(q)}">${fav?"":`<select id="catalogSort" aria-label="Trier les articles"><option value="newest" ${sort==="newest"?"selected":""}>Nouveautés</option><option value="asc" ${sort==="asc"?"selected":""}>Prix croissant</option><option value="desc" ${sort==="desc"?"selected":""}>Prix décroissant</option></select>`}</div>
 <p class="catalog-count" id="catalogCount"></p>
 ${fav?"":`<div class="chips" id="cat">${["Tout",...Object.values(STORE_CATS)].map(c=>`<button data-a="cat" data-v="${c}" aria-pressed="${c===cat}">${c}</button>`).join("")}</div>`}
 <div class="grid" id="grid"></div>
 ${fav?"":`<footer class="shop-footer"><h3>CÉLESTE MARKET</h3><p>La boutique dédiée aux articles du Christianisme Céleste.</p><p>Livraison : zone et délai confirmés avant expédition.</p><p>Assistance : <a href="https://wa.me/${WHATSAPP}" target="_blank" rel="noopener">Contacter notre équipe sur WhatsApp</a></p><p>Horaires : disponibilité communiquée directement sur WhatsApp.</p><div class="footer-links"><button data-a="page" data-v="faq">FAQ</button><button data-a="page" data-v="returns">Retours & échanges</button><button data-a="page" data-v="installments">Paiement par tranches</button><button data-a="page" data-v="contact">Contact</button></div></footer>`}</div>`}function infoHTML(){const pages={faq:["Questions fréquentes",`<h3>Faut-il créer un compte ?</h3><p>Non. Vous pouvez commander directement sans inscription.</p><h3>Comment suivre ma commande ?</h3><p>Utilisez le lien de suivi reçu dans le message WhatsApp après l’enregistrement de la commande.</p><h3>Comment connaître la disponibilité ?</h3><p>La boutique confirme la disponibilité lors de la validation.</p>`],returns:["Retours & échanges",`<p>Pour une demande de retour ou d’échange, contactez CÉLESTE MARKET sur WhatsApp en indiquant la référence de commande et le motif.</p><p>Les modalités, délais et conditions applicables sont confirmés par l’équipe avant tout retour. Ne renvoyez pas un article sans accord préalable de la boutique.</p>`],installments:["Paiement par tranches",`<p>Le paiement par tranches est proposé au moment de la commande. Le premier versement est indiqué lors de la commande.</p><p>Le gérant enregistre chaque versement après vérification de son identifiant de transaction. Le solde et l’historique sont consultables depuis le lien de suivi.</p><p>La remise ou l’expédition d’une commande non réglée reste soumise à la confirmation de la boutique.</p>`],contact:["Contacter CÉLESTE MARKET",`<p>Pour une question sur un article, une commande, un paiement ou une livraison, contactez notre équipe sur WhatsApp.</p><p><a class="btn" href="https://wa.me/${WHATSAPP}" target="_blank" rel="noopener">Ouvrir WhatsApp</a></p>`]};const p=pages[infoPage]||pages.faq;return head()+`<div class="wrap"><button class="btn alt sm" data-a="go" data-v="shop">← Retour à la boutique</button><h2 style="margin:20px 0">${p[0]}</h2><article class="ord">${p[1]}</article></div>`}function grid(){
 const t=q.toLowerCase(),fav=view==="fav";
 let L=P.filter(p=>(fav?favs.includes(p.id):cat==="Tout"||CATS[p.category]===cat)&&(!t||(p.name+p.subtitle+p.fabric).toLowerCase().includes(t)));
 if(sort==="asc")L.sort((x,y)=>Number(x.priceEur||0)-Number(y.priceEur||0));
 if(sort==="desc")L.sort((x,y)=>Number(y.priceEur||0)-Number(x.priceEur||0));
 const count=$("#catalogCount");if(count)count.textContent=catalogLoading?"Chargement de la boutique…":`${L.length} article${L.length>1?"s":""}`;
 $("#grid").innerHTML=catalogLoading?'<p class="empty">Chargement de la boutique…</p>':L.length?L.map(p=>{const out=!p.inStock||p.stockQuantity===0||(p.sizes.length>0&&!p.sizes.some(s=>!p.oos.includes(s))),discount=Number(p.originalPriceEur)>Number(p.priceEur)&&Number(p.originalPriceEur)>0?Math.round((1-Number(p.priceEur)/Number(p.originalPriceEur))*100):0;return `<article class="card" tabindex="0" data-a="open" data-id="${esc(p.id)}"><div class="ph"><img src="${esc(p.img)}" alt="${esc(p.name)}" loading="lazy">${p.badge?`<span class="bd">${esc(p.badge)}</span>`:""}<button class="hb ${favs.includes(p.id)?"on":""}" data-a="fav" data-id="${esc(p.id)}" aria-label="Ajouter aux favoris">♥</button>${discount?`<span class="sale">−${discount} %</span>`:""}${out?'<span class="sold">Épuisé</span>':""}</div><h3>${esc(p.name)}</h3><p class="sub">${esc(p.subtitle)}</p>${p.reviewCount?`<p class="rating">★ ${p.ratingAvg.toFixed(1)} · ${p.reviewCount} avis</p>`:""}<p class="pr">${F(p.priceEur)}${p.originalPriceEur?`<s>${F(p.originalPriceEur)}</s>`:""}</p><div class="card-actions"><button class="btn alt" data-a="open" data-id="${esc(p.id)}">Voir</button><button class="btn" data-a="open" data-id="${esc(p.id)}" ${out?"disabled":""}>+ Ajouter</button></div></article>`}).join(""):`<p class="empty">${fav?"Aucun coup de cœur. Touchez le cœur sur un article pour le retrouver ici.":"Aucun article ne correspond à votre recherche."}</p>`;
 const search=$("#s");if(search&&!search._b){search._b=1;search.addEventListener("input",e=>{q=e.target.value;grid()})}
 const sortEl=$("#catalogSort");if(sortEl&&!sortEl._b){sortEl._b=1;sortEl.addEventListener("change",e=>{sort=e.target.value;grid()})}
}
/* ---------- fiche produit ---------- */
function openProd(id){const p=prod(id);if(!p)return;sel={id,sz:null,col:p.cols[0]?.[0]||"",imageIndex:0};history.replaceState(null,"",location.pathname+"?produit="+encodeURIComponent(id));drawProd();$("#dp").showModal();loadProductReviews(id)}
function drawProd(){
 const p=prod(sel.id),out=!p.inStock||p.stockQuantity===0||(p.sizes.length>0&&!p.sizes.some(s=>!p.oos.includes(s)));
 const gallery=p.images?.length?p.images:[p.img],currentImage=gallery[Math.min(sel.imageIndex||0,gallery.length-1)],related=P.filter(x=>x.id!==p.id&&x.category===p.category&&x.active).slice(0,4);
 $("#dpb").innerHTML=`<button class="x" data-a="close" aria-label="Fermer">✕</button><img class="big product-zoom" data-a="zoom" src="${esc(currentImage)}" alt="${esc(p.name)}" title="Toucher pour agrandir">${gallery.length>1?`<div class="product-gallery">${gallery.map((src,i)=>`<button data-a="photo" data-i="${i}" aria-label="Photo ${i+1}" aria-pressed="${i===(sel.imageIndex||0)}"><img src="${esc(src)}" alt=""></button>`).join("")}</div>`:""}<h2>${esc(p.name)}</h2><p class="sub">${esc(p.subtitle)}</p>${p.reviewCount?`<p class="rating">★ ${p.ratingAvg.toFixed(1)} sur 5 · ${p.reviewCount} avis vérifiés</p>`:""}<p class="pr" style="font-size:20px">${F(p.priceEur)}${p.originalPriceEur?`<s>${F(p.originalPriceEur)}</s>`:""}</p><p>${esc(p.description)}</p>
 ${p.sizes.length?`<p class="lbl">Taille / modèle</p><div class="opts">${p.sizes.map(s=>`<button data-a="sz" data-v="${esc(s)}" aria-pressed="${sel.sz===s}" ${p.oos.includes(s)?"disabled":""}>${esc(s)}</button>`).join("")}</div>`:""}
 ${p.cols.length?`<p class="lbl">Coloris : ${esc(sel.col)}</p><div class="opts">${p.cols.map(c=>`<button data-a="col" data-v="${esc(c[0])}" aria-pressed="${sel.col===c[0]}"><span class="dot" style="background:${esc(c[1])}"></span>${esc(c[0])}</button>`).join("")}</div>`:""}
 <p class="lbl">Détails de l’article</p><p class="mut">${esc(p.fabric)}</p><p class="mut">${esc(p.careNote)}</p>${Number.isInteger(p.stockQuantity)?`<p class="mut">${p.stockQuantity>0?`${p.stockQuantity} article(s) disponible(s)`:"Stock épuisé"}</p>`:""}<p class="err" id="pe"></p>
 <div class="stack">${out?'<button class="btn" disabled>Épuisé</button>':'<button class="btn" data-a="add">Commander / Ajouter</button>'}<a class="btn alt" target="_blank" rel="noopener" href="https://wa.me/${WHATSAPP}?text=${encodeURIComponent("Bonjour CÉLESTE MARKET, je suis intéressé(e) par : "+p.name)}">Discuter sur WhatsApp</a><button class="btn alt" data-a="shareprod" data-id="${esc(p.id)}">Partager cet article</button></div>${related.length?`<section class="related-products"><h3>Articles similaires</h3><div class="related-grid">${related.map(x=>`<button data-a="open" data-id="${esc(x.id)}"><img src="${esc(x.img)}" alt=""><b>${esc(x.name)}</b><small>${F(x.priceEur)}</small></button>`).join("")}</div></section>`:""}<section class="product-reviews" id="reviewsArea"><h3>Avis clients ${p.reviewCount?`(${p.reviewCount})`:""}</h3><p class="mut">Chargement des avis…</p></section>`}

/* ---------- panier & commande ---------- */
function sums(t){return `<div class="row"><span>Sous-total</span><span>${F(t.sub)}</span></div>${t.pc?`<div class="row"><span>Remise ${esc(promo)} (−${t.pc} %)</span><span>−${F(t.ds)}</span></div>`:""}<div class="row"><span>Livraison</span><span>${t.dl?F(t.dl):"Offerte"}</span></div><div class="row tot"><span>Total à régler</span><span>${F(t.tot)}</span></div>`}
function cartHTML(){
 cart=cart.filter(l=>prod(l.id));
 if(!cart.length)return head()+`<div class="wrap"><h2>Votre panier est vide</h2><p class="mut">Parcourez les articles CÉLESTE MARKET et commandez directement, sans créer de compte.</p><button class="btn" data-a="go" data-v="shop">Explorer la boutique</button></div>`;
 const t=totals();
 return head()+`<div class="wrap"><h2>Votre panier</h2>${cart.map((l,i)=>{const p=prod(l.id);return `<div class="ln"><img src="${esc(p.img)}" alt=""><div><b>${esc(p.name)}</b><div class="mut" style="margin:0">${l.sz?"Option : "+esc(l.sz):""}${l.col?" · "+esc(l.col):""}</div><div>${F(p.priceEur*l.q)}</div><div class="q"><button data-a="qm" data-i="${i}" aria-label="Diminuer">−</button><b>${l.q}</b><button data-a="qp" data-i="${i}" aria-label="Augmenter">+</button><button class="rm" data-a="rm" data-i="${i}">Retirer</button></div></div></div>`}).join("")}
 <div class="promo"><input id="pc" placeholder="Code promo" aria-label="Code promo" value="${esc(promo||"")}"><button class="btn alt" data-a="promo">Appliquer</button></div><p class="err" id="pm"></p>${sums(t)}
 <div class="stack"><button class="btn" data-a="checkout">Commander</button><button class="btn alt" data-a="clear">Vider le panier</button></div></div>`}
function checkout(){
 const t=totals();
 $("#dcb").innerHTML=done?`<button class="x" data-a="close" aria-label="Fermer">✕</button><h2>Commande envoyée</h2><div class="ok">Votre récapitulatif <b>${esc(done)}</b> est prêt dans WhatsApp. Envoyez le message : CÉLESTE MARKET confirmera votre commande et vous enverra le reçu officiel.</div><button class="btn" data-a="close">Retour à la boutique</button>`:
 `<button class="x" data-a="close" aria-label="Fermer">✕</button><h2>Finaliser la commande</h2><p class="mut">Aucune inscription requise. CÉLESTE MARKET prépare votre reçu officiel et vous l’envoie sur WhatsApp.</p>
 <label class="fld">Nom *<input id="fn" autocomplete="family-name"></label><label class="fld">Prénom *<input id="fp" autocomplete="given-name"></label><label class="fld">Numéro WhatsApp * (ex : +229 98 18 47 59)<input id="fw" type="tel" autocomplete="tel"></label><label class="fld">Ville / zone de livraison<select id="deliveryZone">${Object.entries(DELIVERY_ZONES).map(([k,label])=>`<option value="${k}" ${deliveryZone===k?"selected":""}>${label}</option>`).join("")}</select></label><p class="mut" id="deliveryQuote">Frais : ${F(Math.max(0,Number(deliverySettings[deliveryZone]?.feeFcfa)||0)/R)} · Délai : ${esc(deliverySettings[deliveryZone]?.eta||"À confirmer")}</p><label class="fld">Localisation / adresse de livraison *<input id="fa" autocomplete="street-address"></label><label class="fld">Note pour la boutique (facultatif)<textarea id="fo" rows="2"></textarea></label>
 <p class="lbl">Comment souhaitez-vous payer ?</p>
 <label class="pay"><input type="radio" name="paymentPlan" value="FULL" checked><span><b>Payer en totalité</b><small>Régler toute la commande en une seule fois.</small></span></label>
 <label class="pay"><input type="radio" name="paymentPlan" value="INSTALLMENTS"><span><b>Payer par tranches</b><small>Choisissez le montant de votre premier versement. Vous pourrez régler le solde progressivement.</small></span></label>
 <label class="fld" id="installmentBox" style="display:none">Montant de votre premier versement (FCFA)<input id="firstPay" type="number" min="100" step="100" inputmode="numeric" placeholder="Ex. 10 000"></label>
 <p class="lbl">Moyen de règlement</p>${Object.keys(PAY).map((k,i)=>`<label class="pay"><input type="radio" name="pay" value="${k}" ${i===0?"checked":""}><span><b>${PAY[k][0]}</b><small>${PAY[k][1]}</small></span></label>`).join("")}
 <div id="checkoutSums">${sums(t)}</div><p class="err" id="fe"></p><div class="stack"><button class="btn" data-a="send">Confirmer ma commande</button></div>`;
 if(!$("#dc").open)$("#dc").showModal()}
async function send(){
 const v=id=>$(id).value.trim(),nom=v("#fn"),pre=v("#fp"),tel=v("#fw"),adr=v("#fa"),note=v("#fo"),zone=v("#deliveryZone"),eta=deliverySettings[zone]?.eta||"À confirmer par WhatsApp";deliveryZone=zone;
 if(!nom||!pre||tel.length<6||adr.length<4){$("#fe").textContent="Renseignez le nom, le prénom, un numéro WhatsApp valide et l’adresse de livraison.";return}
 if(!db){$("#fe").textContent="La connexion à la base de données est indisponible. Votre commande n’a pas été enregistrée. Réessayez plus tard.";return}
 const button=$('[data-a="send"]');if(button?.disabled)return;if(button)button.disabled=true;
 const t=totals(),ref="CM-"+(1000+Math.floor(Math.random()*9000)),pay=$("input[name=pay]:checked").value,paymentPlan=$("input[name=paymentPlan]:checked").value,client=(pre+" "+nom).slice(0,80);
 const requestedFcfa=paymentPlan==="FULL"?eurFcfa(t.tot):Math.round(Number($("#firstPay")?.value||0));
 if(paymentPlan==="INSTALLMENTS"&&(!Number.isFinite(requestedFcfa)||requestedFcfa<100||requestedFcfa>=eurFcfa(t.tot))){$("#fe").textContent="Pour payer par tranches, indiquez un premier versement d’au moins 100 FCFA et inférieur au total.";if(button)button.disabled=false;return}
 const requestedInitialPaymentEur=paymentPlan==="FULL"?t.tot:requestedFcfa/R;
 const lines=cart.map(l=>{const p=prod(l.id);return `${l.q}x ${p.name}${l.sz?" (Option "+l.sz+")":""}${l.col?" ("+l.col+")":""} — ${F(p.priceEur*l.q)}`});const trackingId=rid(32),trackingUrl=location.origin+location.pathname+"?suivi="+trackingId;
 const msg=["🛍️ *NOUVELLE COMMANDE — CÉLESTE MARKET* ✨","Réf : *"+ref+"*","Lien de suivi : "+trackingUrl,"","👕 *Articles commandés :*",...lines.map(l=>"• "+l),"","💶 *Récapitulatif :*","Sous-total : "+F(t.sub),...(t.pc?[`Code promo (${promo} -${t.pc}%) : -${F(t.ds)}`]:[]),"Livraison : "+(t.dl?F(t.dl):"Offerte"),"*TOTAL COMMANDE : "+F(t.tot)+"*","","💳 *Mode de paiement :* "+(paymentPlan==="FULL"?"Paiement intégral":"Paiement par tranches"),"Premier versement souhaité : "+F(requestedInitialPaymentEur),"Moyen de règlement : "+PAY[pay][0],"","📦 *Livraison & coordonnées :*","Client : "+client,"WhatsApp : "+tel,"Localisation : "+adr,"Zone : "+(DELIVERY_ZONES[zone]||zone),"Délai annoncé : "+eta,...(note?["Note : "+note]:[]),"","Merci de confirmer ma commande 🙏"].join("\n");
 const rec={ref,tracking:trackingId,id:rid(20),orderId:null,paymentPlan,requestedInitialPaymentEur,paidAmountEur:0,date:new Date().toLocaleString("fr-FR"),total:F(t.tot),items:lines.join(" ; ").slice(0,1000)};
 rec.orderId=rec.id;
 const waUrl=`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(msg)}`;
 const waWindow=window.open("about:blank","_blank");
 try{await saveOrder(rec,lines,t,client,tel,adr,note,pay,msg,promo,paymentPlan,requestedInitialPaymentEur,zone,eta);if(NotificationWorkerUrl&&!NotificationWorkerUrl.includes("REMPLACER"))fetch(NotificationWorkerUrl,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({orderId:rec.id})}).catch(e=>console.warn("Notification admin non envoyée",e))}
 catch(e){
  if(waWindow)waWindow.close();
  console.warn("Commande non enregistrée",e);
  $("#fe").textContent="Commande non enregistrée dans la base de données ("+(e.code||"erreur de connexion")+"). Vérifiez la connexion puis réessayez. Votre panier a été conservé.";
  if(button)button.disabled=false;
  return;
 }
 if(waWindow)waWindow.location.href=waUrl;else location.href=waUrl;
 const o=LS.get("cm_orders",[]);o.unshift(rec);LS.set("cm_orders",o.slice(0,50));
 cart=[];promo=null;done=ref;save();render();checkout()
}
async function saveOrder(rec,lines,t,client,tel,adr,note,pay,msg,promoCode,paymentPlan,requestedInitialPaymentEur,zone,eta){
 if(!db)throw new Error("firestore-unavailable");
 const now=serverTimestamp(),sig=await sha(JSON.stringify([rec.ref,rec.total,rec.items,Date.now()]));
 const total=Math.max(.01,t.tot),statusRef=doc(db,"order_statuses",rec.tracking);
 const statusData={orderRef:rec.ref,status:"EN_ATTENTE_ADMIN",paymentPlan,totalEur:total,paidAmountEur:0,balanceEur:total,paymentStatus:"UNPAID",paymentHistory:[],deliveryZone:zone,deliveryEta:eta,productIds:[...new Set(cart.map(line=>line.id))],createdAt:now,updatedAt:now};
 const d={orderRef:rec.ref,dateLabel:rec.date.slice(0,40),itemsSummary:rec.items,lineItems:lines.slice(0,50),itemCount:Math.min(200,cartCountOf(lines)),subtotalEur:Math.max(.01,t.sub),discountPercent:t.pc,discountAmountEur:t.ds,deliveryFeeEur:t.dl,totalEur:total,totalFormatted:rec.total,customerName:client,customerPhone:tel.slice(0,30),deliveryAddress:adr.slice(0,240),deliveryZone:zone,deliveryEta:eta,paymentMethod:pay,paymentPlan,requestedInitialPaymentEur,paidAmountEur:0,balanceEur:total,paymentStatus:"UNPAID",paymentHistory:[],status:"EN_ATTENTE_ADMIN",whatsappMessage:msg.slice(0,3000),merchantNumber:"+"+WHATSAPP,receiptSignature:sig,trackingId:rec.tracking,createdAt:now,updatedAt:now};
 if(note)d.orderNote=note.slice(0,240);if(promoCode)d.appliedPromoCode=promoCode;d.productLines=cart.map(l=>({productId:l.id,quantity:l.q,...(l.sz?{size:l.sz}:{}),...(l.col?{color:l.col}:{})}));
 const batch=writeBatch(db);batch.set(statusRef,statusData);batch.set(doc(db,"store_orders",rec.id),d);await batch.commit()
}
const cartCountOf=l=>l.reduce((a,s)=>a+(parseInt(s)||1),0);

/* ---------- mes commandes ---------- */
async function publicTrackingView(trackingId){
 $("#app").innerHTML=head()+`<div class="wrap"><h2>Suivi de votre commande</h2><p class="mut">Chargement des informations de suivi…</p></div>`;
 if(!/^[a-z0-9]{32}$/.test(trackingId)||!db){$("#app").innerHTML=head()+`<div class="wrap"><h2>Suivi indisponible</h2><p class="mut">Le lien de suivi est invalide ou la connexion est indisponible.</p></div>`;return}
 try{const snap=await getDoc(doc(db,"order_statuses",trackingId));if(!snap.exists())throw new Error("not-found");const d=snap.data(),total=Number(d.totalEur)||0,paid=Number(d.paidAmountEur)||0,balance=Math.max(0,Number(d.balanceEur??total-paid)),pct=total?Math.min(100,paid/total*100):0;$("#app").innerHTML=head()+`<div class="wrap"><h2>Suivi de la commande ${esc(d.orderRef||"")}</h2><article class="ord"><p><b>État :</b> ${esc(ST[d.status]||d.status||"En attente")}</p><p><b>Livraison :</b> ${esc(DELIVERY_ZONES[d.deliveryZone]||d.deliveryZone||"À confirmer")} · ${esc(d.deliveryEta||"Délai à confirmer")}</p><p><b>Paiement :</b> ${d.paymentPlan==="INSTALLMENTS"?"Par tranches":"Intégral"}</p><p><b>Total :</b> ${F(total)} · <b>Payé :</b> ${F(paid)} · <b>Reste :</b> ${F(balance)}</p><div style="height:9px;background:var(--surf);border-radius:99px;overflow:hidden"><div style="height:9px;width:${pct}%;background:var(--go)"></div></div><p class="mut">${pct.toFixed(0)} % réglé</p>${(d.paymentHistory||[]).length?`<h3>Historique des versements</h3>${d.paymentHistory.map(p=>`<p class="mut">• ${esc(p.dateLabel||"Date non précisée")} — ${esc(p.amountFormatted||F(p.amountEur||0))} · ${esc(p.network||"")} · ID : ${esc(p.transactionId||"")}</p>`).join("")}`:""}</article><p class="mut">Ce lien permet de consulter uniquement le statut et les paiements, pas vos coordonnées personnelles.</p></div>`}catch{$("#app").innerHTML=head()+`<div class="wrap"><h2>Commande introuvable</h2><p class="mut">Vérifiez le lien reçu par WhatsApp ou contactez la boutique.</p></div>`}}
async function ordersView(){
 const trackingId=new URLSearchParams(location.search).get("suivi");if(trackingId){await publicTrackingView(trackingId);return}
 const o=LS.get("cm_orders",[]);
 $("#app").innerHTML=head()+`<div class="wrap"><h2>Mes commandes et paiements</h2>${o.length?o.map(x=>`<div class="ord"><h3>${esc(x.ref)}</h3><p class="mut">${esc(x.date)}</p><p>${esc(x.items)}</p><b>${esc(x.total)}</b> <span class="pill" id="st-${esc(x.tracking)}">Chargement…</span><div id="payment-${esc(x.tracking)}" class="mut">Chargement du suivi de paiement…</div><div class="stack"><a class="btn alt sm" target="_blank" rel="noopener" href="https://wa.me/${WHATSAPP}?text=${encodeURIComponent("Bonjour CÉLESTE MARKET, concernant ma commande "+x.ref)}">Discuter avec CÉLESTE MARKET</a></div></div>`).join(""):`<p class="mut">Aucune commande enregistrée. Vos commandes apparaîtront ici.</p>`}</div>`;
 if(!db)return;
 for(const x of o){
  const box=document.getElementById("payment-"+x.tracking);
  try{
   const snap=await getDoc(doc(db,"order_statuses",x.tracking)),se=document.getElementById("st-"+x.tracking);
   if(!snap.exists()){if(se)se.textContent="Envoyée";if(box)box.textContent="Suivi de paiement indisponible pour cette ancienne commande.";continue}
   const d=snap.data();
   if(se)se.textContent=ST[d.status]||d.status||"Envoyée";
   if(!box)continue;
   if(typeof d.totalEur!=="number"){box.textContent="Le suivi détaillé des paiements est disponible pour les commandes créées après la mise à jour.";continue}
   const total=Number(d.totalEur)||0,paid=Number(d.paidAmountEur)||0,balance=Math.max(0,Number(d.balanceEur??(total-paid))),pct=total?Math.min(100,paid/total*100):0;
   box.innerHTML=`<p><b>Mode :</b> ${d.paymentPlan==="INSTALLMENTS"?"Paiement par tranches":"Paiement intégral"}</p><p><b>Déjà payé :</b> ${F(paid)} · <b>Reste :</b> ${F(balance)}</p><div style="height:9px;background:var(--surf);border-radius:99px;overflow:hidden"><div style="height:9px;width:${pct}%;background:var(--go)"></div></div><small>${pct.toFixed(0)} % réglé · ${d.paymentStatus==="PAID"?"Paiement terminé":d.paymentStatus==="PARTIAL"?"Paiement partiel":"En attente de confirmation des versements"}</small>${(d.paymentHistory||[]).length?`<p><b>Historique des versements</b></p>${d.paymentHistory.map(p=>`<p class="mut">• ${esc(p.dateLabel||"Date non précisée")} : ${esc(p.amountFormatted||F(p.amountEur||0))} · ${esc(p.network||"Réseau non précisé")} · ID : ${esc(p.transactionId||"Ancien versement")}</p>`).join("")}`:""}`;
  }catch{if(box)box.textContent="Impossible de charger le suivi. Réessayez plus tard."}
 }
}
/* ================== ESPACE ADMIN ================== */
const A={user:null,ready:false,isSuper:false,isAdmin:false,unlocked:false,tab:"dashboard",products:[],orders:[],invites:[],reviews:[],msg:"",edit:null,busy:false,link:"",confirmDel:null,pushEnabled:false};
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
 if(!configured){root.innerHTML=`<div class="center"><div class="logo"><img src="embleme-celeste.svg" alt="Emblème céleste"></div><h2>Configuration requise</h2><p class="mut">Ouvrez le fichier <b>firebase-config.js</b> et collez-y la configuration de votre application Web Firebase (voir LISEZMOI.txt).</p></div>`;return}
 if(!A.ready){root.innerHTML=`<div class="center"><div class="logo"><img src="embleme-celeste.svg" alt="Emblème céleste"></div><p class="mut">Vérification…</p></div>`;return}
 const msg=A.msg?`<p class="err">${esc(A.msg)}</p>`:"";
 if(!A.user){root.innerHTML=`<div class="center"><div class="logo"><img src="embleme-celeste.svg" alt="Emblème céleste"></div><h2>Espace administrateur</h2><p class="mut">Connectez-vous avec le compte Google autorisé pour gérer la boutique.</p>${sessionStorage.getItem("cm_invite")?'<p class="ok">Invitation détectée : connectez-vous pour l’accepter.</p>':""}${msg}<button class="btn" data-a="login">Connexion Admin Google</button></div>`;return}
 const who=`<div class="bar"><div class="av">${esc((A.user.email||"?")[0].toUpperCase())}</div><div class="who"><b>${esc(A.user.displayName||"Administrateur")}</b><small>${esc(A.user.email)}</small></div>`;
 if(!A.isAdmin){root.innerHTML=`<div class="center"><div class="logo"><img src="embleme-celeste.svg" alt="Emblème céleste"></div><h2>Accès réservé</h2><p class="mut">Le compte ${esc(A.user.email)} n’a pas les droits administrateur. Collez un lien d’invitation pour les obtenir.</p><label class="fld">Lien ou code d’invitation<input id="inv" value="${esc(sessionStorage.getItem("cm_invite")?location.origin+location.pathname+"?invite="+sessionStorage.getItem("cm_invite"):"")}"></label>${msg}<button class="btn" data-a="claim">Utiliser l’invitation</button><button class="btn alt" data-a="logout">Changer de compte Google</button></div>`;return}
 const v=LS.get(vk(),null);
 if(!A.unlocked){
  root.innerHTML=!v?`<div class="center"><div class="logo"><img src="embleme-celeste.svg" alt="Emblème céleste"></div><h2>Créer le coffre-fort</h2><p class="mut">Choisissez un code secret (6 caractères minimum). Il sera demandé à chaque ouverture de l’espace admin sur cet appareil.</p><label class="fld">Code secret administrateur<input id="c1" type="password" autocomplete="new-password"></label><label class="fld">Confirmer le code secret<input id="c2" type="password" autocomplete="new-password"></label>${msg}<button class="btn" data-a="vault">Activer le coffre-fort</button><button class="btn alt" data-a="logout">Se déconnecter</button></div>`
  :`<div class="center"><div class="logo"><img src="embleme-celeste.svg" alt="Emblème céleste"></div><h2>Espace verrouillé</h2><label class="fld">Code secret<input id="c1" type="password" autocomplete="current-password"></label><button class="btn" data-a="unlock">Déverrouiller</button><button class="btn alt" data-a="resetvault">Code oublié ? Réinitialiser</button><button class="btn alt" data-a="logout">Se déconnecter</button><p class="mut">Réservé au compte Google administrateur déjà autorisé.</p></div>`;return}
 const tb=[["dashboard","Tableau de bord"],["orders","Nouvelles commandes"],["follow","Suivi"],["history","Historique"],["prod","Produits"],["reviews","Avis clients"],["delivery","Livraison"],...(A.isSuper?[["inv","Invitations"]]:[])];
 root.innerHTML=who+`<button class="btn alt sm" data-a="notifications">${A.pushEnabled?"Notifications activées":"Activer les notifications"}</button><button class="btn alt sm" data-a="lock">Verrouiller</button><button class="btn alt sm" data-a="logout">Déconnexion</button></div><div class="wrap"><div class="chips">${tb.map(t=>`<button data-a="atab" data-v="${t[0]}" aria-pressed="${A.tab===t[0]}">${t[1]}</button>`).join("")}<button data-a="cur" aria-label="Changer de devise">Devise : ${cur==="FCFA"?"FCFA":"EUR"}</button></div>${msg}<div id="ab"></div></div>`;
 if(A.tab==="prod")prodTab();else if(A.tab==="reviews")reviewsTab();else if(A.tab==="delivery")deliveryTab();else if(["dashboard","orders","follow","history"].includes(A.tab))ordTab();else invTab()}
async function deliveryTab(){const b=$("#ab");b.innerHTML=`<article class="ord"><h3>Tarifs et délais de livraison</h3><p class="mut">Définissez les frais en FCFA et le délai annoncé pour chaque zone. Ces valeurs seront affichées aux clients au moment de la commande.</p>${Object.entries(DELIVERY_ZONES).map(([key,label])=>`<h4>${label}</h4><label class="fld">Frais (FCFA)<input id="delivery-fee-${key}" type="number" min="0" max="500000" step="100" value="${Number(deliverySettings[key]?.feeFcfa)||0}"></label><label class="fld">Délai annoncé<input id="delivery-eta-${key}" maxlength="100" value="${esc(deliverySettings[key]?.eta||"À confirmer par WhatsApp")}"></label>`).join("")}<p class="err" id="deliveryError"></p><button class="btn" data-a="savedelivery">Enregistrer les tarifs et délais</button></article>`}
async function saveDeliverySettings(){const next={};for(const [key,label] of Object.entries(DELIVERY_ZONES)){const fee=Number($("#delivery-fee-"+key)?.value),eta=$("#delivery-eta-"+key)?.value.trim()||"";if(!Number.isInteger(fee)||fee<0||fee>500000||eta.length<2||eta.length>100){$("#deliveryError").textContent="Vérifiez les frais et le délai de chaque zone.";return}next[key]={feeFcfa:fee,eta}}try{await setDoc(doc(db,"store_settings","delivery"),{zones:next,updatedAt:serverTimestamp(),updatedBy:A.user.uid});deliverySettings=next;A.msg="Tarifs et délais de livraison enregistrés.";render()}catch(e){$("#deliveryError").textContent="Enregistrement refusé : "+(e.code||"vérifiez les règles Firestore")}}
async function prodTab(){
 const b=$("#ab");b.innerHTML=`<button class="btn" data-a="newp">+ Ajouter un article</button><p class="mut" id="pl">Chargement…</p>`;
 try{const s=A.isSuper?await getDocs(collection(db,"products")):await getDocs(query(collection(db,"products"),where("active","==",true)));A.products=s.docs.map(d=>fromDoc(d.id,d.data())).filter(p=>Object.prototype.hasOwnProperty.call(CATS,p.category))}catch(e){A.msg="Lecture des produits refusée.";A.products=[]}
 const L=A.products;$("#pl").outerHTML=L.length?L.map(p=>`<div class="panel"><img src="${esc(p.img)}" alt=""><div><h3>${esc(p.name)}</h3><span class="mut">${esc(CATS[p.category]||p.category)} · ${M(p.priceEur)} ${p.active?"":"· masqué"} ${p.inStock?"":"· épuisé"}</span></div><div class="acts"><button class="btn alt sm" data-a="editp" data-id="${esc(p.id)}">Modifier</button><button class="btn alt sm" data-a="stock" data-id="${esc(p.id)}">${p.inStock?"Marquer épuisé":"Remettre en stock"}</button><button class="btn alt sm" data-a="vis" data-id="${esc(p.id)}">${p.active?"Masquer":"Afficher"}</button>${A.confirmDel===p.id?`<button class="btn dng sm" data-a="delp" data-id="${esc(p.id)}">Confirmer la suppression</button>`:`<button class="btn dng sm" data-a="askdel" data-id="${esc(p.id)}">Supprimer</button>`}</div></div>`).join(""):`<p class="mut">Aucun article dans la boutique. Ajoutez votre premier article céleste.</p>`}
function formP(p){
 const e=p||{name:"",category:"VETEMENTS",priceEur:0,description:""};
 const pv=x=>x?(cur==="FCFA"?eurFcfa(x):x.toFixed(2)):"";
 $("#dfb").innerHTML=`<button class="x" data-a="close" aria-label="Fermer">✕</button><h2>${p?"Modifier":"Ajouter"} un article</h2>
 <p class="mut">Seulement les informations essentielles sont demandées.</p>
 <label class="fld">Photos de l’article (5 maximum)<input id="f-file" type="file" accept="image/*" multiple><small class="mut">Ajoutez plusieurs angles ou détails. Chaque photo est optimisée avant l’enregistrement.</small></label><label class="fld">Quantité totale en stock<input id="f-stock" type="number" min="0" max="10000" step="1" value="${Number.isInteger(e.stockQuantity)?e.stockQuantity:(p?10000:1)}" inputmode="numeric"></label><label class="fld">Tailles / modèles (séparés par des virgules)<input id="f-sizes" maxlength="300" value="${esc((e.sizes||["Taille unique"]).join(", "))}" placeholder="Ex. S, M, L, XL"></label><label class="fld">Stock par taille (JSON facultatif)<input id="f-sizeStock" maxlength="500" value="${esc(JSON.stringify(e.sizeStock||{}))}" placeholder='{"S":3,"M":5,"L":2}'></label>
 <label class="fld">Nom de l’article *<input id="f-name" maxlength="80" value="${esc(e.name)}" placeholder="Ex. Soutane blanche"></label>
 <label class="fld">Catégorie<select id="f-cat">${Object.entries(STORE_CATS).map(([k,v])=>`<option value="${k}" ${e.category===k?"selected":""}>${v}</option>`).join("")}</select></label>
 <label class="fld">Prix (${cur==="FCFA"?"FCFA":"€"}) *<input id="f-price" inputmode="decimal" value="${pv(e.priceEur)}" placeholder="Ex. 5000"></label>
 <label class="fld">Description (facultatif)<textarea id="f-desc" rows="2" maxlength="1000" placeholder="Quelques informations sur l’article…">${esc(e.description||"")}</textarea></label>
 <p class="err" id="fe2"></p><button class="btn" style="width:100%" data-a="savep" data-id="${esc(p?.id||"")}">${p?"Enregistrer les modifications":"Ajouter le produit"}</button>`;
 $("#df").showModal()}
async function compress(file){
 const bmp=await createImageBitmap(file);let w=720,q=.8;
 for(let i=0;i<6;i++){const sc=Math.min(1,w/bmp.width),c=document.createElement("canvas");c.width=Math.round(bmp.width*sc);c.height=Math.round(bmp.height*sc);c.getContext("2d").drawImage(bmp,0,0,c.width,c.height);const o=c.toDataURL("image/jpeg",q).split(",")[1];if(o.length<140000)return o;w*=.8;q-=.08}return null}
async function saveP(id){
 const v=s=>$(s).value.trim(),err=m=>{$("#fe2").textContent=m},pe=x=>{const n=parseFloat(x.replace(/\s/g,"").replace(",","."));return n>0?(cur==="FCFA"?n/R:n):null};
 const name=v("#f-name"),price=pe(v("#f-price")),desc=v("#f-desc"),stock=Number(v("#f-stock")),sizes=v("#f-sizes").split(",").map(x=>x.trim()).filter(Boolean);let sizeStock={};try{sizeStock=v("#f-sizeStock")?JSON.parse(v("#f-sizeStock")):{}}catch{return err("Le stock par taille doit être un JSON valide.")}
 if(name.length<2)return err("Indiquez le nom de l’article.");
 if(!price||price>50000)return err("Indiquez un prix valide.");if(!Number.isInteger(stock)||stock<0||stock>10000)return err("La quantité doit être un nombre entier entre 0 et 10 000.");if(!sizes.length||sizes.length>10||sizes.some(x=>x.length>40))return err("Indiquez entre 1 et 10 tailles ou modèles (40 caractères maximum chacun).");if(!sizeStock||typeof sizeStock!=="object"||Array.isArray(sizeStock)||Object.entries(sizeStock).some(([k,n])=>!sizes.includes(k)||!Number.isInteger(n)||n<0||n>10000)||Object.values(sizeStock).reduce((sum,n)=>sum+n,0)>stock)return err("Le stock par taille doit contenir des quantités entières, sans dépasser le stock total.");
 const existing=id?A.products.find(p=>p.id===id):null;
 const category=v("#f-cat");
 if(!Object.prototype.hasOwnProperty.call(STORE_CATS,category))return err("Choisissez une catégorie autorisée.");
 const oldColors=existing?.cols||[];
 const d={name,subtitle:(existing?.subtitle||name).slice(0,120),category,priceEur:price,fabric:(existing?.fabric||"Non précisé").slice(0,240),description:(desc.length>=5?desc:(desc?desc+" — article céleste":"Article céleste." )).slice(0,1000),careNote:(existing?.careNote||"Non précisé").slice(0,240),sizes:sizes.slice(0,10),sizeStock,colorNames:(oldColors.length?oldColors.map(x=>x[0]):["Blanc"]).slice(0,8),colorHexes:(oldColors.length?oldColors.map(x=>0xFF000000+parseInt(x[1].replace("#",""),16)):[0xFFFFFFFF]).slice(0,8),outOfStockSizes:(existing?.manualOos||[]).slice(0,10),stockQuantity:stock,inStock:stock>0,updatedAt:serverTimestamp()};
 if(existing?.originalPriceEur)d.originalPriceEur=existing.originalPriceEur;
 if(existing?.badge)d.badge=existing.badge;
 if(existing?.imageUrl)d.imageUrl=existing.imageUrl;
 const files=[...$("#f-file").files].slice(0,5);if(files.length){try{const photos=[];for(const file of files){const o=await compress(file);if(!o)return err("Une photo est trop lourde : choisissez des images plus petites.");photos.push(o)}d.imageData=photos[0];if(photos.length>1)d.extraImages=photos.slice(1);else delete d.extraImages;delete d.imageUrl}catch{return err("Une photo est illisible.")}}else if(existing?.images?.length>1){d.extraImages=existing.images.slice(1).map(x=>x.replace(/^data:image\/jpeg;base64,/,""))}
 try{
  if(id){d.presetImageKey=(existing?.preset&&existing.preset.length>=2?existing.preset:"veste_lin");await updateDoc(doc(db,"products",id),d)}
  else{d.presetImageKey="veste_lin";d.inStock=stock>0;d.active=true;d.createdBy=A.user.uid;d.createdAt=serverTimestamp();await setDoc(doc(db,"products",rid(8)+"-"+name.toLowerCase().replace(/[^a-z0-9]+/g,"-").slice(0,40).replace(/^-+|-+$/g,"")),d)}
  $("#df").close();A.msg="";loadCatalog();prodTab()}catch(e){err("Enregistrement refusé : "+(e.code||e.message))}}
async function patchP(id,f){try{await updateDoc(doc(db,"products",id),{...f,updatedAt:serverTimestamp()});loadCatalog();prodTab()}catch(e){A.msg="Action refusée.";render()}}


async function loadProductReviews(productId){const area=$("#reviewsArea");if(!area)return;try{const snap=await getDocs(query(collection(db,"products",productId,"reviews"),where("approved","==",true),limit(30)));const rows=snap.docs.map(d=>d.data());area.innerHTML=`<h3>Avis clients ${rows.length?`(${rows.length})`:""}</h3>${rows.length?rows.map(r=>`<article class="review"><b>${esc(r.authorName)}</b> <span>${"★".repeat(Number(r.rating)||0)}${"☆".repeat(5-(Number(r.rating)||0))}</span><p>${esc(r.comment)}</p>${r.photoData?`<img class="review-photo" src="data:image/jpeg;base64,${esc(r.photoData)}" alt="Photo envoyée avec l’avis">`:""}${r.adminReply?`<p class="mut"><b>Réponse de la boutique :</b> ${esc(r.adminReply)}</p>`:""}</article>`).join(""):'<p class="mut">Aucun avis publié pour le moment.</p>'}<details class="review-form"><summary>Donner mon avis (commande livrée)</summary><label class="fld">Votre nom<input id="reviewName" maxlength="80"></label><label class="fld">Code de suivi de votre commande<input id="reviewTracking" maxlength="32" placeholder="32 caractères"></label><label class="fld">Note<select id="reviewRating"><option value="5">5 étoiles</option><option value="4">4 étoiles</option><option value="3">3 étoiles</option><option value="2">2 étoiles</option><option value="1">1 étoile</option></select></label><label class="fld">Votre commentaire<textarea id="reviewComment" rows="3" maxlength="1000"></textarea></label><label class="fld">Photo (facultatif)<input id="reviewPhoto" type="file" accept="image/*"></label><p class="err" id="reviewError"></p><button class="btn" data-a="submitreview" data-id="${esc(productId)}">Envoyer mon avis</button><p class="mut">Seuls les achats dont la commande est marquée « Livrée » peuvent déposer un avis. L’avis sera publié après validation par l’équipe.</p></details>` }catch{area.innerHTML='<h3>Avis clients</h3><p class="mut">Les avis ne sont pas disponibles pour le moment.</p>'}}
async function submitProductReview(productId){const v=id=>$("#"+id)?.value.trim()||"",name=v("reviewName"),trackingId=v("reviewTracking"),comment=v("reviewComment"),rating=Number(v("reviewRating")),file=$("#reviewPhoto")?.files?.[0];const error=$("#reviewError");if(!name||name.length<2||!/^[a-z0-9]{32}$/.test(trackingId)||comment.length<3||rating<1||rating>5){if(error)error.textContent="Vérifiez votre nom, le code de suivi, la note et le commentaire.";return}try{const data={authorName:name,trackingId,rating,comment,approved:false,createdAt:serverTimestamp()};if(file){const photo=await compress(file);if(!photo||photo.length>180000){if(error)error.textContent="Photo trop volumineuse. Choisissez une image plus légère.";return}data.photoData=photo}const reviewId=await sha(trackingId+":"+productId);await setDoc(doc(db,"products",productId,"reviews",reviewId),data);if(error)error.textContent="Avis envoyé. Il sera visible après validation.";$("#reviewName").value="";$("#reviewTracking").value="";$("#reviewComment").value="";if($("#reviewPhoto"))$("#reviewPhoto").value=""}catch(e){if(error)error.textContent="Envoi impossible : vérifiez que la commande est livrée et que le code de suivi est exact."}}
async function reviewsTab(){const b=$("#ab");b.innerHTML='<p class="mut">Chargement des avis clients…</p>';try{const snap=await getDocs(query(collectionGroup(db,"reviews"),limit(100)));A.reviews=snap.docs.map(d=>({id:d.id,productId:d.ref.parent.parent.id,ref:d.ref,...d.data()}));b.innerHTML=A.reviews.length?A.reviews.map(r=>`<article class="ord"><b>${esc(r.authorName)}</b> · ${"★".repeat(Number(r.rating)||0)} <span class="pill">${r.approved?"Publié":"À valider"}</span><p>${esc(r.comment)}</p><small class="mut">Produit : ${esc(prod(r.productId)?.name||r.productId)} · Suivi : ${esc(r.trackingId)}</small>${r.photoData?`<p><img class="review-photo" src="data:image/jpeg;base64,${esc(r.photoData)}" alt="Photo jointe"></p>`:""}<div class="stack">${!r.approved?`<button class="btn sm" data-a="approvereview" data-id="${esc(r.productId)}" data-v="${esc(r.id)}">Approuver</button>`:""}<button class="btn dng sm" data-a="deletereview" data-id="${esc(r.productId)}" data-v="${esc(r.id)}">Supprimer</button></div></article>`).join(""):'<p class="mut">Aucun avis pour le moment.</p>'}catch{b.innerHTML='<p class="err">Impossible de charger les avis. Vérifiez les règles Firestore.</p>'}}
async function moderateReview(productId,reviewId,approve){try{const ref=doc(db,"products",productId,"reviews",reviewId);if(approve)await updateDoc(ref,{approved:true});else await deleteDoc(ref);const snap=await getDocs(query(collection(db,"products",productId,"reviews"),where("approved","==",true)));const ratings=snap.docs.map(d=>Number(d.data().rating)||0).filter(n=>n>=1&&n<=5);await updateDoc(doc(db,"products",productId),{ratingAvg:ratings.length?ratings.reduce((a,n)=>a+n,0)/ratings.length:0,reviewCount:ratings.length,updatedAt:serverTimestamp()});await reviewsTab();loadCatalog()}catch{A.msg="Modération de l’avis impossible.";render()}}
async function enableAdminNotifications(){
 if(!("Notification" in window)||!("serviceWorker" in navigator)||!("PushManager" in window)){A.msg="Les notifications ne sont pas prises en charge par ce navigateur.";render();return}
 if(!FirebaseVapidKey||FirebaseVapidKey.includes("REMPLACER")){A.msg="La clé VAPID publique doit d’abord être configurée dans firebase-config.js.";render();return}
 try{
  const permission=await Notification.requestPermission();if(permission!=="granted"){A.msg="Autorisez les notifications dans les paramètres du navigateur.";render();return}
  const reg=await navigator.serviceWorker.getRegistration()||await navigator.serviceWorker.register("./sw.js");
  const messaging=getMessaging();const token=await getToken(messaging,{vapidKey:FirebaseVapidKey,serviceWorkerRegistration:reg});
  if(!token)throw new Error("token-empty");
  const tokenId=await sha(token);
  await setDoc(doc(db,"admin_push_tokens",tokenId),{uid:A.user.uid,token,enabled:true,updatedAt:serverTimestamp(),userAgent:navigator.userAgent.slice(0,180)},{merge:true});
  A.pushEnabled=true;A.msg="";render();
 }catch(e){A.msg="Activation impossible : "+(e.code||e.message||"vérifiez la configuration Firebase et les règles Firestore.");render()}
}
async function loadAdminOrders(){
 try{const s=await getDocs(query(collection(db,"store_orders"),orderBy("createdAt","desc"),limit(500)));A.orders=s.docs.map(d=>({id:d.id,...d.data()}));return true}
 catch{A.orders=[];return false}
}
const PAID_EPS_EUR=0.02;
const orderBalance=o=>{
 const raw=Math.max(0,(Number(o.totalEur)||0)-(Number(o.paidAmountEur)||0));
 return raw<=PAID_EPS_EUR?0:raw;
};
const orderPercent=o=>{const total=Number(o.totalEur)||0;return total>0?Math.min(100,Math.round((Number(o.paidAmountEur)||0)/total*100)):0};
function orderCard(o,mode){
 const history=Array.isArray(o.paymentHistory)?o.paymentHistory:[];
 const timeline=history.length?history.map((p,i)=>`<div class="pay-step"><span class="pay-dot">${i+1}</span><div><b>Versement de ${esc(p.amountFormatted||F(Number(p.amountEur)||0))}</b><small>${esc(p.dateLabel||"Date non précisée")} · ${esc(p.network||"Réseau non précisé")} · ID : ${esc(p.transactionId||"Ancien versement")}</small></div></div>`).join(""):'<p class="mut">Aucun versement enregistré pour le moment.</p>';
 const balance=orderBalance(o),percent=orderPercent(o),status=o.status||"EN_ATTENTE_ADMIN";
 const paymentStatus=balance===0?"SOLDÉ":Number(o.paidAmountEur)>0?"PARTIEL":"NON PAYÉ";
 const canDeliver=balance===0||o.paymentMethod==="CASH_ON_DELIVERY";
 const deliveryAction=status==="CONFIRMEE"?'<button class="btn alt sm" data-a="receipt" data-id="'+esc(o.id)+'">Envoyer le reçu WhatsApp</button>':status==="RECU_EMIS"?'<button class="btn sm" data-a="statusnext" data-id="'+esc(o.id)+'" data-v="EN_LIVRAISON">Passer en livraison</button>':["EN_LIVRAISON","EXPEDIEE"].includes(status)?'<button class="btn sm" data-a="statusnext" data-id="'+esc(o.id)+'" data-v="LIVREE" '+(canDeliver?"":"disabled title=\"Soldez la commande avant la remise du colis\"")+'>Marquer livrée</button>':"";
 return `<article class="ord order-card" data-order-search="${esc((o.customerName+" "+o.customerPhone+" "+o.orderRef).toLowerCase())}">
  <div class="order-head"><div><span class="order-ref">${esc(o.orderRef)}</span><span class="order-date">${esc(o.dateLabel)}</span></div><div class="order-badges"><span class="order-status status-${esc(status.toLowerCase())}">${esc(ST[status]||status)}</span><span class="payment-status ${balance===0?"is-paid":Number(o.paidAmountEur)>0?"is-partial":"is-unpaid"}">${paymentStatus}</span></div></div>
  <h3>${esc(o.customerName)} <small>· ${esc(o.totalFormatted)}</small></h3>
  <p class="mut">${esc(o.customerPhone)}<br>${esc(o.deliveryAddress)}<br>Zone : ${esc(DELIVERY_ZONES[o.deliveryZone]||o.deliveryZone||"À confirmer")} · Délai : ${esc(o.deliveryEta||"À confirmer")}</p><p>${esc(o.itemsSummary)}</p>
  <div class="order-facts"><span>Mode : <b>${o.paymentPlan==="INSTALLMENTS"?"Paiement échelonné":"Paiement intégral"}</b></span><span>Premier versement demandé : <b>${F(Number(o.requestedInitialPaymentEur)||0)}</b></span></div>
  <div class="payment-summary"><div class="payment-numbers"><span>Déjà payé <b>${F(Number(o.paidAmountEur)||0)}</b></span><span>Reste à payer <b>${F(balance)}</b></span></div><div class="progress-track"><span style="width:${percent}%"></span></div><small>${percent}% réglé</small></div>
  <details class="payment-details"><summary>Voir l’échéancier et l’historique des versements (${history.length})</summary><div class="payment-timeline">${timeline}</div></details>
  ${balance>0?`${o.paymentPlan==="INSTALLMENTS"?`<a class="btn alt sm" target="_blank" rel="noopener" href="${waLink(o.customerPhone,`Bonjour ${o.customerName}, rappel CÉLESTE MARKET pour la commande ${o.orderRef} : il reste ${F(balance)} à régler. Merci de nous contacter pour votre prochain versement.`)}">Rappeler le solde sur WhatsApp</a>`:""}<label class="fld">Réseau de paiement<select id="payment-network-${esc(o.id)}"><option value="">Choisir le réseau</option><option value="MTN MoMo">MTN MoMo</option><option value="Moov Money">Moov Money</option><option value="Celtiis Cash">Celtiis Cash</option></select></label><label class="fld">ID de transaction<input id="payment-txid-${esc(o.id)}" type="text" maxlength="64" placeholder="ID reçu par le réseau"></label><label class="fld">Montant reçu (FCFA)<input id="payment-amount-${esc(o.id)}" type="number" min="100" step="1" inputmode="numeric" placeholder="Montant réellement reçu"></label><button class="btn alt sm" data-a="addpayment" data-id="${esc(o.id)}">Enregistrer un versement</button>`:'<p class="ok payment-paid">Paiement intégral terminé</p>'}
  <div class="stack">${mode==="pending"?`<button class="btn sm" data-a="validate" data-id="${esc(o.id)}">Valider la commande →</button>`:""}${deliveryAction}<button class="btn alt sm" data-a="print" data-id="${esc(o.id)}">Imprimer le reçu</button></div>
 </article>`
}
function exportOrdersCsv(){const rows=[["Référence","Date","Client","Téléphone","Adresse","Zone","Délai","Articles","Total EUR","Payé EUR","Solde EUR","Paiement","Statut"],...A.orders.map(o=>[o.orderRef,o.dateLabel,o.customerName,o.customerPhone,o.deliveryAddress,DELIVERY_ZONES[o.deliveryZone]||o.deliveryZone,o.deliveryEta,o.itemsSummary,o.totalEur,o.paidAmountEur,orderBalance(o),o.paymentPlan,o.status])];const csv="\uFEFF"+rows.map(r=>r.map(v=>`"${String(v??"").replace(/"/g,'""')}"`).join(";")).join("\r\n");const blob=new Blob([csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="celeste-market-commandes.csv";a.click();URL.revokeObjectURL(url)}
async function ordTab(){
 const b=$("#ab");b.innerHTML='<p class="mut">Chargement du tableau de bord…</p>';
 if(!await loadAdminOrders()){b.innerHTML='<p class="err">Impossible de charger les commandes. Vérifiez les règles Firestore.</p>';return}
 const all=A.orders,pending=all.filter(o=>(o.status||"EN_ATTENTE_ADMIN")==="EN_ATTENTE_ADMIN");
 const active=all.filter(o=>["CONFIRMEE","RECU_EMIS","EN_LIVRAISON","EXPEDIEE"].includes(o.status));
 const delivered=all.filter(o=>o.status==="LIVREE");
 const paid=all.reduce((n,o)=>n+(Number(o.paidAmountEur)||0),0),balance=all.reduce((n,o)=>n+orderBalance(o),0);
 const money=all.reduce((n,o)=>n+(Number(o.totalEur)||0),0);
 if(A.tab==="dashboard"){
  b.innerHTML=`<div class="section-heading"><h3>Exporter les données</h3><button class="btn alt sm" data-a="exportcsv">Exporter les commandes CSV</button></div><div class="dash-welcome"><div><span class="eyebrow">CENTRE DE PILOTAGE</span><h2>Bonjour, ${esc(A.user.displayName||"Administrateur")}</h2><p>Voici la situation de votre boutique en un coup d’œil.</p></div><span class="dash-date">${new Date().toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}</span></div>
  <div class="dash-grid"><button class="dash-stat stat-pending" data-a="atab" data-v="orders"><span>Nouvelles commandes</span><b>${pending.length}</b><small>À vérifier et valider</small></button><button class="dash-stat stat-active" data-a="atab" data-v="follow"><span>Commandes en cours</span><b>${active.length}</b><small>En préparation ou livraison</small></button><button class="dash-stat stat-delivered" data-a="atab" data-v="history"><span>Commandes livrées</span><b>${delivered.length}</b><small>Dans l’historique</small></button><div class="dash-stat"><span>Montant total des commandes</span><b>${F(money)}</b><small>Sur ${all.length} commande(s)</small></div><div class="dash-stat"><span>Somme encaissée</span><b>${F(paid)}</b><small>Paiements enregistrés</small></div><div class="dash-stat"><span>Reste à encaisser</span><b>${F(balance)}</b><small>Solde de toutes les commandes</small></div></div>
  <section class="dash-section"><div class="section-heading"><div><h3>Dernières commandes reçues</h3></div><button class="btn alt sm" data-a="atab" data-v="orders">Voir les nouvelles commandes</button></div>${all.length?all.slice(0,5).map(o=>`<div class="recent-order"><div><b>${esc(o.orderRef)} · ${esc(o.customerName)}</b><small>${esc(o.dateLabel)} · ${esc(ST[o.status]||ST.EN_ATTENTE_ADMIN)}</small></div><strong>${esc(o.totalFormatted)}</strong></div>`).join(""):'<p class="mut">Aucune commande reçue pour le moment.</p>'}</section>`;return;
 }
 const mode=A.tab==="orders"?"pending":A.tab==="follow"?"follow":"history";
 const title=mode==="pending"?"Nouvelles commandes à valider":mode==="follow"?"Suivi des commandes validées":"Historique des commandes livrées";
 const list=mode==="pending"?pending:mode==="follow"?active:delivered;
 b.innerHTML=`<div class="order-tabs" aria-label="Statut des commandes"><button data-a="atab" data-v="orders" ${mode==="pending"?'aria-current="true"':""}>À valider (${pending.length})</button><button data-a="atab" data-v="follow" ${mode==="follow"?'aria-current="true"':""}>En cours (${active.length})</button><button data-a="atab" data-v="history" ${mode==="history"?'aria-current="true"':""}>Livrées (${delivered.length})</button></div><label class="fld">Rechercher une commande<input id="orderFilter" placeholder="Référence, nom du client ou téléphone…"></label><div id="orderList">${list.length?list.map(o=>orderCard(o,mode)).join(""):'<div class="empty-orders"><b>Aucune commande dans cette section</b><p>Les commandes apparaîtront ici automatiquement selon leur statut.</p></div>'}</div>`;
 const filter=$("#orderFilter");if(filter)filter.addEventListener("input",()=>{const q=filter.value.toLowerCase().trim();$$("[data-order-search]").forEach(el=>el.hidden=!el.dataset.orderSearch.includes(q))});
}
async function recordPayment(id){
 const o=A.orders.find(x=>x.id===id),input=$("#payment-amount-"+id),network=$("#payment-network-"+id)?.value||"",transactionId=$("#payment-txid-"+id)?.value.trim()||"",fcfa=Math.round(Number(input?.value||0));
 if(!o){A.msg="Commande introuvable.";render();return}
 if(!["MTN MoMo","Moov Money","Celtiis Cash"].includes(network)){A.msg="Choisissez le réseau utilisé pour le versement.";render();return}
 if(!/^[A-Za-z0-9._-]{4,64}$/.test(transactionId)){A.msg="Saisissez un ID de transaction valide (4 à 64 caractères).";render();return}
 const duplicate=A.orders.some(order=>(order.paymentHistory||[]).some(p=>String(p.transactionId||"").toLowerCase()===transactionId.toLowerCase()));
 if(duplicate){A.msg="Cet ID de transaction existe déjà dans l’historique des commandes.";render();return}
 if(!Number.isFinite(fcfa)||fcfa<100){A.msg="Indiquez un versement reçu d’au moins 100 FCFA.";render();return}
 const total=Number(o.totalEur)||0,paid=Number(o.paidAmountEur)||0,balance=Math.max(0,total-paid),balanceFcfa=eurFcfa(balance);
 if(fcfa>balanceFcfa+50){A.msg=`Le versement dépasse le solde restant (${balanceFcfa.toLocaleString("fr-FR")} FCFA).`;render();return}
 const isFinalPayment=Math.abs(fcfa-balanceFcfa)<=50||fcfa/R>=balance-PAID_EPS_EUR;
 const amountEur=isFinalPayment?balance:Math.min(balance,fcfa/R);
 const nextPaid=isFinalPayment?total:paid+amountEur;
 const nextBalance=isFinalPayment?0:Math.max(0,total-nextPaid);
 const paymentStatus=isFinalPayment?"PAID":"PARTIAL";
 const entry={amountEur,dateLabel:new Date().toLocaleString("fr-FR"),recordedBy:A.user.uid,amountFormatted:F(amountEur),transactionId,network},history=[...(o.paymentHistory||[]),entry];
 try{
  const batch=writeBatch(db),now=serverTimestamp();
  batch.update(doc(db,"store_orders",id),{paidAmountEur:nextPaid,balanceEur:nextBalance,paymentStatus,paymentHistory:history,updatedAt:now});
  if(o.trackingId)batch.update(doc(db,"order_statuses",o.trackingId),{paidAmountEur:nextPaid,balanceEur:nextBalance,paymentStatus,paymentHistory:history.map(p=>({amountEur:p.amountEur,dateLabel:p.dateLabel,amountFormatted:p.amountFormatted,transactionId:p.transactionId||"",network:p.network||""})),updatedAt:now});
  await batch.commit();A.msg=isFinalPayment?"Dernier versement enregistré : commande SOLDÉE !":"Versement enregistré avec son ID de transaction.";await ordTab()
 }catch(e){console.error("Versement refusé",e);A.msg="Impossible d’enregistrer le versement. Vérifiez la connexion puis réessayez.";render()}
}
async function setStatus(id,status,issue){
 const now=serverTimestamp(),f={status,updatedAt:now};if(issue){f.issuedBy=A.user.uid;f.issuedAt=now}
 try{await runTransaction(db,async tx=>{const orderRef=doc(db,"store_orders",id),orderSnap=await tx.get(orderRef);if(!orderSnap.exists())throw new Error("order-missing");const current=orderSnap.data(),stockUpdates=[];if(status==="CONFIRMEE"&&current.status==="EN_ATTENTE_ADMIN"&&Array.isArray(current.productLines)){const grouped=new Map();for(const line of current.productLines){if(!line||typeof line.productId!=="string"||!/^[A-Za-z0-9_-]{1,128}$/.test(line.productId)||!Number.isInteger(line.quantity)||line.quantity<1||line.quantity>50)throw new Error("invalid-product-line");const group=grouped.get(line.productId)||[];group.push(line);grouped.set(line.productId,group)}const entries=[...grouped.entries()],refs=entries.map(([productId])=>doc(db,"products",productId)),snaps=await Promise.all(refs.map(ref=>tx.get(ref)));for(let n=0;n<snaps.length;n++){const snap=snaps[n],[productId,lines]=entries[n];if(!snap.exists())throw new Error("product-missing");const data=snap.data(),quantity=lines.reduce((sum,line)=>sum+line.quantity,0),sizeStock={...(data.sizeStock||{})};for(const line of lines){if(line.size&&Number.isInteger(sizeStock[line.size])){if(sizeStock[line.size]<line.quantity)throw new Error("stock-size-insufficient:"+data.name+":"+line.size);sizeStock[line.size]-=line.quantity}}if(Number.isInteger(data.stockQuantity)){if(data.stockQuantity<quantity)throw new Error("stock-insufficient:"+data.name);stockUpdates.push({ref:refs[n],quantity:data.stockQuantity-quantity,sizeStock,oos:[...(data.outOfStockSizes||[]).filter(k=>!Object.prototype.hasOwnProperty.call(sizeStock,k)),...Object.keys(sizeStock).filter(k=>sizeStock[k]===0)]})}else if(Object.keys(sizeStock).length)stockUpdates.push({ref:refs[n],quantity:null,sizeStock,oos:[...(data.outOfStockSizes||[]).filter(k=>!Object.prototype.hasOwnProperty.call(sizeStock,k)),...Object.keys(sizeStock).filter(k=>sizeStock[k]===0)]})}}for(const item of stockUpdates){const patch={sizeStock:item.sizeStock,updatedAt:now,outOfStockSizes:[...new Set(item.oos)]};if(item.quantity!==null){patch.stockQuantity=item.quantity;patch.inStock=item.quantity>0}tx.update(item.ref,patch)}tx.update(orderRef,f);if(current.trackingId)tx.update(doc(db,"order_statuses",current.trackingId),{status,updatedAt:now})})}catch(e){A.msg=e.message?.startsWith("stock-insufficient:")?"Stock insuffisant pour "+e.message.split(":")[1]+". Ajustez la commande avant de la valider.":e.message?.startsWith("stock-size-insufficient:")?"Stock insuffisant pour "+e.message.split(":")[1]+" ("+e.message.split(":")[2]+").":"Mise à jour refusée. Vérifiez le stock et les règles Firestore.";render();return false}
 return true}
const receiptText=o=>["🧾 *REÇU OFFICIEL — CÉLESTE MARKET* ✅","Référence : *"+o.orderRef+"*","Date : "+o.dateLabel,"","👤 *Client & livraison :*","Nom : "+o.customerName,"WhatsApp : "+o.customerPhone,"Localisation : "+o.deliveryAddress,"Zone : "+(DELIVERY_ZONES[o.deliveryZone]||o.deliveryZone||"À confirmer"),"Délai : "+(o.deliveryEta||"À confirmer"),"","👕 *Articles :*",...(o.lineItems||[]).map(l=>"• "+l),"","*TOTAL : "+o.totalFormatted+"*","Déjà payé : "+F(Number(o.paidAmountEur)||0),"Reste à payer : "+F(orderBalance(o)),"Paiement : "+(orderBalance(o)===0?"Soldé":Number(o.paidAmountEur)>0?"Partiel":"Non payé"),"Règlement : "+(PAY[o.paymentMethod]?.[0]||""),"Code de vérification : "+String(o.receiptSignature||"").slice(0,8).toUpperCase(),"","Merci de votre confiance ! — CÉLESTE MARKET"].join("\n");
function waLink(phone,text){return"https://wa.me/"+phone.replace(/[^0-9]/g,"")+"?text="+encodeURIComponent(text)}
function printReceipt(o){
 const w=window.open("","_blank");if(!w)return;
 w.document.write(`<!doctype html><meta charset="utf-8"><title>Reçu ${esc(o.orderRef)}</title><body style="font:15px/1.5 system-ui;max-width:460px;margin:24px auto;padding:0 16px"><h1 style="font-size:22px">Reçu officiel — CÉLESTE MARKET</h1><p>Référence <b>${esc(o.orderRef)}</b><br>${esc(o.dateLabel)}</p><p><b>${esc(o.customerName)}</b><br>${esc(o.customerPhone)}<br>${esc(o.deliveryAddress)}<br>Zone : ${esc(DELIVERY_ZONES[o.deliveryZone]||o.deliveryZone||"À confirmer")}<br>Délai : ${esc(o.deliveryEta||"À confirmer")}</p><ul>${(o.lineItems||[]).map(l=>`<li>${esc(l)}</li>`).join("")}</ul><p style="font-size:18px"><b>Total : ${esc(o.totalFormatted)}</b></p><p>Déjà payé : <b>${esc(F(Number(o.paidAmountEur)||0))}</b><br>Reste à payer : <b>${esc(F(orderBalance(o)))}</b></p><p>État du paiement : ${esc(orderBalance(o)===0?"Soldé":Number(o.paidAmountEur)>0?"Partiel":"Non payé")}</p><p>Règlement : ${esc(PAY[o.paymentMethod]?.[0]||"")}</p><p style="color:#666;font-size:12px">Code de vérification : ${esc(String(o.receiptSignature||"").slice(0,8).toUpperCase())}</p><script>onload=()=>print()<\/script>`);w.document.close()}

async function invTab(){
 const b=$("#ab");
 try{const s=await getDocs(query(collection(db,"admin_invites"),orderBy("createdAt","desc"),limit(50)));A.invites=s.docs.map(d=>({id:d.id,...d.data()}))}catch{A.invites=[]}
 b.innerHTML=`<div class="ord"><h3>Inviter un administrateur</h3><label class="fld">Nom de l’invitation *<input id="il" maxlength="60" placeholder="Ex : Assistante boutique"></label><label class="fld">Email Google autorisé (facultatif)<input id="ie" type="email" maxlength="120"></label><p class="mut">Valable 7 jours, utilisable une seule fois.</p><p class="err" id="ier"></p><button class="btn" data-a="mkinv">Créer le lien d’invitation</button>${A.link?`<div class="ok"><b>Lien à envoyer :</b><br><span style="word-break:break-all">${esc(A.link)}</span><div class="stack"><button class="btn alt sm" data-a="copy">Copier le lien</button><a class="btn alt sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent("Invitation administrateur CÉLESTE MARKET : "+A.link)}">Envoyer par WhatsApp</a></div><small>Ce lien ne s’affichera plus après fermeture de cette page.</small></div>`:""}</div>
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
 if(a==="go"){view=v;if(v==="admin"){sessionStorage.setItem("cm_admin_view","1");if(location.hash!=="#admin")history.replaceState(null,"",location.pathname+location.search+"#admin")}else{sessionStorage.removeItem("cm_admin_view");if(location.hash==="#admin")history.replaceState(null,"",location.pathname+location.search);A.msg=""}render();window.scrollTo(0,0)}
 else if(a==="page"){infoPage=v;view="info";render();window.scrollTo(0,0)}
 else if(a==="open")openProd(id);
 else if(a==="photo"){sel.imageIndex=i;drawProd();loadProductReviews(sel.id)}
 else if(a==="zoom"){const src=el.getAttribute("src"),w=window.open("","_blank");if(w){w.document.write(`<meta name="viewport" content="width=device-width,initial-scale=1"><title>Photo produit</title><img src="${src}" style="display:block;max-width:100%;max-height:100vh;margin:auto">`);w.document.close()}}
 else if(a==="shareprod"){const url=location.origin+location.pathname+"?produit="+encodeURIComponent(id);if(navigator.share)navigator.share({title:"CÉLESTE MARKET",text:"Découvrez cet article sur CÉLESTE MARKET",url}).catch(()=>{});else navigator.clipboard?.writeText(url).then(()=>{el.textContent="Lien copié"}).catch(()=>{el.textContent=url})}
 else if(a==="exportcsv")exportOrdersCsv();
 else if(a==="savedelivery")saveDeliverySettings();
 else if(a==="submitreview")submitProductReview(id);
 else if(a==="approvereview")moderateReview(id,v,true);
 else if(a==="deletereview")moderateReview(id,v,false);
 else if(a==="fav"){e.stopPropagation();favs=favs.includes(id)?favs.filter(x=>x!==id):[...favs,id];save();grid()}
 else if(a==="cat"){cat=v;render()}
 else if(a==="close"){["dp","dc","df"].forEach(d=>$("#"+d).open&&$("#"+d).close());done=null}
 else if(a==="sz"){sel.sz=v;drawProd();loadProductReviews(sel.id)}else if(a==="col"){sel.col=v;drawProd();loadProductReviews(sel.id)}
 else if(a==="add"){const p=prod(sel.id),l=cart.find(x=>x.id===sel.id&&x.sz===sel.sz&&x.col===sel.col),next=(l?.q||0)+1;if(p.sizes.length&&!sel.sz){$("#pe").textContent="Choisissez une taille ou un modèle.";return}if(next>50){$("#pe").textContent="La quantité maximale par ligne est de 50.";return}if(Number.isInteger(p.stockQuantity)&&cart.filter(x=>x.id===p.id).reduce((sum,x)=>sum+x.q,0)+1>p.stockQuantity){$("#pe").textContent="La quantité disponible en stock est insuffisante.";return}if(sel.sz&&Number.isInteger(p.sizeStock?.[sel.sz])&&cart.filter(x=>x.id===p.id&&x.sz===sel.sz).reduce((sum,x)=>sum+x.q,0)+1>p.sizeStock[sel.sz]){$("#pe").textContent="Stock insuffisant pour cette taille.";return}l?l.q++:cart.push({id:sel.id,sz:sel.sz,col:sel.col,q:1});save();$("#dp").close();view="cart";render()}
 else if(a==="qp"){const p=prod(cart[i].id);if(cart[i].q>=50){alert("La quantité maximale par ligne est de 50.");return}if(Number.isInteger(p?.stockQuantity)&&cart.filter(x=>x.id===p.id).reduce((sum,x)=>sum+x.q,0)>=p.stockQuantity){alert("Stock disponible insuffisant.");return}if(cart[i].sz&&Number.isInteger(p?.sizeStock?.[cart[i].sz])&&cart.filter(x=>x.id===p.id&&x.sz===cart[i].sz).reduce((sum,x)=>sum+x.q,0)>=p.sizeStock[cart[i].sz]){alert("Stock insuffisant pour cette taille.");return}cart[i].q++;save();render()}else if(a==="qm"){cart[i].q>1?cart[i].q--:cart.splice(i,1);save();render()}
 else if(a==="rm"){cart.splice(i,1);save();render()}else if(a==="clear"){cart=[];promo=null;save();render()}
 else if(a==="promo"){const c=$("#pc").value.trim().toUpperCase();if(PROMOS[c]||!c){promo=c||null;render()}else $("#pm").textContent="Ce code promo n’existe pas."}
 else if(a==="checkout"){done=null;checkout()}else if(a==="send")send();
 else if(a==="install"){if(deferred){deferred.prompt();await deferred.userChoice.catch(()=>{});deferred=null;render()}}
 else if(a==="login")login();
 else if(a==="notifications")await enableAdminNotifications();
 else if(a==="logout"){await signOut(auth);A.unlocked=false}
 else if(a==="lock"){A.unlocked=false;render()}
 else if(a==="vault"){A.msg=await setVault($("#c1").value,$("#c2").value);render()}
 else if(a==="unlock"){A.msg=await unlock($("#c1").value);render()}
 else if(a==="resetvault"){if(A.user&&A.isAdmin&&confirm("Réinitialiser le code secret sur cet appareil ? Vous devrez en créer un nouveau.")){localStorage.removeItem(vk());A.unlocked=false;A.msg="";render()}}
 else if(a==="claim"){A.msg=await claim($("#inv").value);render()}
 else if(a==="atab"){A.tab=v;A.msg="";render()}
 else if(a==="validate"){if(await setStatus(id,"CONFIRMEE",false)){A.msg="Commande validée et déplacée dans le suivi.";ordTab()}}
 else if(a==="statusnext"){const target=v,o=A.orders.find(x=>x.id===id);if(target==="LIVREE"&&orderBalance(o)>0&&o.paymentMethod!=="CASH_ON_DELIVERY"){A.msg="La commande doit être soldée avant la remise du colis.";render()}else if(await setStatus(id,target,false)){A.msg=target==="LIVREE"?"Commande marquée comme livrée.":"Commande passée en livraison.";ordTab()}}
 else if(a==="cur"){cur=cur==="FCFA"?"EUR":"FCFA";LS.set("cm_cur",cur);render()}
 else if(a==="newp")formP(null);else if(a==="editp")formP(A.products.find(p=>p.id===id));else if(a==="savep")saveP(id);
 else if(a==="stock"){const p=A.products.find(x=>x.id===id);patchP(id,{inStock:!p.inStock})}
 else if(a==="vis"){const p=A.products.find(x=>x.id===id);patchP(id,{active:!p.active})}
 else if(a==="askdel"){A.confirmDel=id;prodTab()}
 else if(a==="delp"){try{await deleteDoc(doc(db,"products",id));A.confirmDel=null;loadCatalog();prodTab()}catch{A.msg="Suppression refusée.";render()}}
 else if(a==="receipt"){const o=A.orders.find(x=>x.id===id);window.open(waLink(o.customerPhone,receiptText(o)),"_blank");if(await setStatus(id,"RECU_EMIS",true))ordTab()}
 else if(a==="addpayment")await recordPayment(id);
  else if(a==="print"){printReceipt(A.orders.find(x=>x.id===id))}
 else if(a==="delo"){try{const o=A.orders.find(x=>x.id===id),batch=writeBatch(db);batch.delete(doc(db,"store_orders",id));if(o?.trackingId)batch.delete(doc(db,"order_statuses",o.trackingId));await batch.commit();ordTab()}catch{A.msg="Suppression refusée.";render()}}
 else if(a==="mkinv")mkInv();
 else if(a==="revoke"){try{await updateDoc(doc(db,"admin_invites",id),{revoked:true});invTab()}catch{A.msg="Révocation refusée.";render()}}
 else if(a==="copy"){try{await navigator.clipboard.writeText(A.link);el.textContent="Lien copié"}catch{el.textContent="Copie impossible : sélectionnez le lien"}}});
document.addEventListener("change",async e=>{const el=e.target;if(el.dataset.a==="status"){if(await setStatus(el.dataset.id,el.value,el.value==="RECU_EMIS"))ordTab()}if(el.name==="paymentPlan"){const box=$("#installmentBox");if(box)box.style.display=el.value==="INSTALLMENTS"?"block":"none"}if(el.id==="deliveryZone"){deliveryZone=el.value;const t=totals(),quote=$("#deliveryQuote"),sum=$("#checkoutSums");if(quote)quote.textContent="Frais : "+(t.dl?F(t.dl):"Offerte")+" · Délai : "+(deliverySettings[deliveryZone]?.eta||"À confirmer");if(sum)sum.innerHTML=sums(t)}});
document.addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target.classList?.contains("card"))openProd(e.target.dataset.id)});
$$("dialog").forEach(d=>d.addEventListener("click",e=>{if(e.target===d){d.close();done=null}}));

/* ---------- démarrage ---------- */
const inv=new URLSearchParams(location.search).get("invite");
if(inv&&/^[A-Za-z0-9_-]{32,128}$/.test(inv)){sessionStorage.setItem("cm_invite",inv);view="admin";history.replaceState(null,"",location.pathname)}
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferred=e;if(view!=="admin")render()});
window.addEventListener("appinstalled",()=>{deferred=null;render()});
if("serviceWorker"in navigator&&location.protocol==="https:")navigator.serviceWorker.register("sw.js").catch(()=>{});
if(location.hash==="#admin"||sessionStorage.getItem("cm_admin_view")==="1")view="admin";else if(new URLSearchParams(location.search).has("suivi"))view="orders";
window.addEventListener("hashchange",()=>{if(location.hash==="#admin"){sessionStorage.setItem("cm_admin_view","1");view="admin";render()}else if(view==="admin"){sessionStorage.removeItem("cm_admin_view");view="shop";render()}});
render();loadCatalog().then(()=>{const shared=new URLSearchParams(location.search).get("produit");if(shared&&prod(shared))openProd(shared)});loadDeliverySettings();
