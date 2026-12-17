"use strict";
/* Firestore via REST + service-account JWT. No dependencies, keys from env only. */
const crypto=require("crypto");
const ROUTES=[
 {city:"ISLAMABAD",fare:2800,color:"#c9a8c8"},
 {city:"MULTAN",fare:1900,color:"#c96f2e"},
 {city:"KARACHI",fare:4700,color:"#7d94c4"},
 {city:"FAISALABAD",fare:1200,color:"#173f3a"},
 {city:"PESHAWAR",fare:3100,color:"#b7c3ad"}
];
const TIMES=[{label:"9:00 AM",factor:1},{label:"11:30 AM",factor:0.786},{label:"2:00 PM",factor:0.571}];
const fareFor=(fare,t)=>Math.round(fare*TIMES[t].factor/100)*100;
const b64url=b=>Buffer.from(b).toString("base64").replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
let tokenCache=null;
function env(){
 const pick=(...names)=>{for(const n of names)if(process.env[n])return process.env[n];return "";};
 const p=pick("FIREBASE_PROJECT_ID","PROJECT_ID","project_id");
 const e=pick("FIREBASE_CLIENT_EMAIL","CLIENT_EMAIL","client_email");
 let k=pick("FIREBASE_PRIVATE_KEY","PRIVATE_KEY","private_key");
 k=k.replace(/^"|"$/g,"").replace(/\\n/g,"\n");
 if(!p||!e||!k) throw new Error("Firebase env vars missing in Vercel (FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY)");
 return{project:p,email:e,key:k};
}
async function accessToken(){
 if(tokenCache&&tokenCache.exp>Date.now()+60000)return tokenCache.tok;
 const{email,key}=env();const now=Math.floor(Date.now()/1000);
 const head=b64url(JSON.stringify({alg:"RS256",typ:"JWT"}));
 const claim=b64url(JSON.stringify({iss:email,scope:"https://www.googleapis.com/auth/datastore",aud:"https://oauth2.googleapis.com/token",iat:now,exp:now+3600}));
 const sig=crypto.createSign("RSA-SHA256").update(head+"."+claim).sign(key);
 const jwt=head+"."+claim+"."+b64url(sig);
 const r=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:jwt})});
 const d=await r.json().catch(()=>({}));
 if(!r.ok||!d.access_token)throw new Error("Firestore auth failed: "+(d.error_description||d.error||r.status));
 tokenCache={tok:d.access_token,exp:Date.now()+(d.expires_in||3600)*1000};
 return tokenCache.tok;
}
const base=()=>`https://firestore.googleapis.com/v1/projects/${env().project}/databases/(default)/documents`;
async function fs(path,opts={}){
 const tok=await accessToken();
 const r=await fetch(base()+path,{...opts,headers:{authorization:"Bearer "+tok,"content-type":"application/json",...(opts.headers||{})}});
 const d=await r.json().catch(()=>({}));
 if(!r.ok){const e=new Error((d.error&&d.error.message)||("Firestore "+r.status));e.status=r.status;e.code=d.error&&d.error.status;throw e;}
 return d;
}
const enc=v=>{
 if(typeof v==="string")return{stringValue:v};
 if(typeof v==="number")return Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v};
 if(typeof v==="boolean")return{booleanValue:v};
 if(Array.isArray(v))return{arrayValue:{values:v.map(enc)}};
 if(v&&typeof v==="object")return{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,enc(x)]))}};
 return{nullValue:null};
};
const fields=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,enc(v)]));
const dec=f=>{
 if(!f)return null;
 if("stringValue"in f)return f.stringValue;
 if("integerValue"in f)return +f.integerValue;
 if("doubleValue"in f)return f.doubleValue;
 if("booleanValue"in f)return f.booleanValue;
 if("timestampValue"in f)return f.timestampValue;
 if("arrayValue"in f)return (f.arrayValue.values||[]).map(dec);
 if("mapValue"in f)return Object.fromEntries(Object.entries(f.mapValue.fields||{}).map(([k,v])=>[k,dec(v)]));
 return null;
};
const docObj=d=>({id:(d.name||"").split("/").pop(),...Object.fromEntries(Object.entries(d.fields||{}).map(([k,v])=>[k,dec(v)]))});
async function list(coll,pageSize=300){
 const d=await fs(`/${coll}?pageSize=${pageSize}`);
 return (d.documents||[]).map(docObj);
}
async function seedRoutes(){
 let routes=await list("routes");
 if(!routes.length){
  for(const r of ROUTES){
   await fs(`/routes?documentId=${r.city}`,{method:"POST",body:JSON.stringify({fields:fields(r)})}).catch(()=>{});
  }
  routes=await list("routes");
 }
 if(!routes.length)routes=ROUTES.map(r=>({id:r.city,...r}));
 const order=ROUTES.map(r=>r.city);
 routes.sort((a,b)=>order.indexOf(a.city)-order.indexOf(b.city));
 return routes;
}
function send(res,code,obj){res.statusCode=code;res.setHeader("content-type","application/json");res.end(JSON.stringify(obj));}
function readBody(req){return new Promise((resolve,reject)=>{let s="";req.on("data",c=>s+=c);req.on("end",()=>{try{resolve(s?JSON.parse(s):{});}catch(e){reject(new Error("Invalid JSON"));}});req.on("error",reject);});}
const docName=(coll,id)=>`projects/${env().project}/databases/(default)/documents/${coll}/${id}`;
module.exports={ROUTES,TIMES,fareFor,fs,fields,list,seedRoutes,send,readBody,env,base,docName};
