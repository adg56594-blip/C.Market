/*
 * Cloudflare Worker — notifications CÉLESTE MARKET
 * Secrets requis : FIREBASE_SERVICE_ACCOUNT (JSON du compte de service Firebase).
 * Variables : FIREBASE_PROJECT_ID, FIRESTORE_DATABASE_ID, ALLOWED_ORIGIN.
 * Binding KV requis : NOTIFIED_ORDERS.
 */
const b64url = (value) => btoa(String.fromCharCode(...new Uint8Array(value)))
  .replace(/=/g,"").replace(/\\+/g,"-").replace(/\\//g,"_");
const enc = (value) => new TextEncoder().encode(value);
function pemBytes(pem) {
  return Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g,"").replace(/\\s/g,"")), c=>c.charCodeAt(0));
}
async function googleAccessToken(sa) {
  const now=Math.floor(Date.now()/1000);
  const header=b64url(enc(JSON.stringify({alg:"RS256",typ:"JWT"})));
  const claim=b64url(enc(JSON.stringify({iss:sa.client_email,scope:"https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging",aud:"https://oauth2.googleapis.com/token",iat:now,exp:now+3600})));
  const unsigned=header+"."+claim;
  const key=await crypto.subtle.importKey("pkcs8",pemBytes(sa.private_key),{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["sign"]);
  const signature=await crypto.subtle.sign("RSASSA-PKCS1-v1_5",key,enc(unsigned));
  const assertion=unsigned+"."+b64url(signature);
  const response=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion})});
  if(!response.ok)throw new Error("Google OAuth: "+response.status);
  return (await response.json()).access_token;
}
function field(doc,name){return doc?.fields?.[name]?.stringValue ?? doc?.fields?.[name]?.booleanValue ?? doc?.fields?.[name]?.timestampValue ?? null}
function cors(origin,env){return {"access-control-allow-origin":env.ALLOWED_ORIGIN||origin||"*","access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"content-type","vary":"Origin"}}
export default {
 async fetch(request,env) {
  const origin=request.headers.get("Origin")||"";
  const headers=cors(origin,env);
  if(request.method==="OPTIONS")return new Response(null,{headers});
  if(request.method!=="POST")return new Response("Method not allowed",{status:405,headers});
  if(env.ALLOWED_ORIGIN && origin!==env.ALLOWED_ORIGIN)return new Response("Origin refusée",{status:403,headers});
  try {
   const {orderId}=await request.json();
   if(typeof orderId!=="string"||!/^[a-z0-9]{20}$/.test(orderId))return new Response("Référence invalide",{status:400,headers});
   if(await env.NOTIFIED_ORDERS.get(orderId))return Response.json({ok:true,duplicate:true},{headers});
   const sa=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
   const project=env.FIREBASE_PROJECT_ID||sa.project_id;
   const database=env.FIRESTORE_DATABASE_ID;
   if(!project||!database)throw new Error("Configuration Firestore manquante");
   const access=await googleAccessToken(sa);
   const base="https://firestore.googleapis.com/v1/projects/"+project+"/databases/"+database+"/documents";
   const auth={authorization:"Bearer "+access};
   const orderRes=await fetch(base+"/store_orders/"+orderId,{headers:auth});
   if(!orderRes.ok)return new Response("Commande introuvable",{status:404,headers});
   const order=await orderRes.json();
   const created=Date.parse(field(order,"createdAt")||"");
   if(!created||Date.now()-created>10*60*1000||created>Date.now()+60000)return new Response("Commande trop ancienne",{status:410,headers});
   const listRes=await fetch(base+"/admin_push_tokens?pageSize=1000",{headers:auth});
   if(!listRes.ok)throw new Error("Lecture des appareils impossible: "+listRes.status);
   const list=await listRes.json();
   const tokens=(list.documents||[]).filter(d=>field(d,"enabled")===true&&typeof field(d,"token")==="string").map(d=>field(d,"token"));
   await env.NOTIFIED_ORDERS.put(orderId,"sent",{expirationTtl:86400});
   const title="Nouvelle commande reçue";
   const body="Commande "+(field(order,"orderRef")||"CÉLESTE MARKET")+" · "+(field(order,"customerName")||"Un client");
   const results=await Promise.all(tokens.map(async token=>{
    const r=await fetch("https://fcm.googleapis.com/v1/projects/"+project+"/messages:send",{method:"POST",headers:{...auth,"content-type":"application/json"},body:JSON.stringify({message:{token,notification:{title,body},data:{url:"/#admin",tag:"new-order-"+orderId},webpush:{notification:{title,body,icon:"/icon-192.png",vibrate:[250,120,250,120,350],tag:"new-order-"+orderId,renotify:true},fcmOptions:{link:"/#admin"}}}})});
    return r.ok;
   }));
   return Response.json({ok:true,sent:results.filter(Boolean).length,failed:results.filter(x=>!x).length},{headers});
  } catch(error) {
   return Response.json({ok:false,error:String(error.message||error)},{status:500,headers});
  }
 }
};
