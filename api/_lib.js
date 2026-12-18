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

/* ---- Six categories: one generic catalog in Firestore (`catalog` docs).
   Admin edits these docs; customer screen + Gemini instruction read them
   live, so prices/slots/items are never hardcoded in the flow. ---- */
const CATEGORIES=["bus","clinics","salons","gyms","restaurants","institutes"];
const COLORS=["#c9a8c8","#c96f2e","#7d94c4","#173f3a","#b7c3ad","#d8c9a3"];
const slot=(label,price)=>({label,price});
const SEED={
 bus:ROUTES.map((r,i)=>({name:r.city,city:r.city,subtitle:"LAHORE SE",station:["THOKAR NIAZ BAIG","BAND ROAD","THOKAR NIAZ BAIG","BAND ROAD","BAND ROAD"][i],
  company:["DAEWOO EXPRESS","FAISAL MOVERS","SKYWAYS","BILAL TRAVELS","NIAZI EXPRESS"][i],
  busName:["GOLD CLASS","BUSINESS CLASS","EXECUTIVE PLUS","LUXURY","LUXURY"][i],
  busNumber:String(4521+i*137),price:r.fare,color:r.color,capacity:40,totalSeats:40,
  femaleSeats:[1,2,3,4,5,6,7,8,9,10],maleSeats:Array.from({length:30},(_,k)=>k+11),
  slots:TIMES.map((t,k)=>slot(t.label,fareFor(r.fare,k)))})),
 clinics:[
  {name:"DR AHMED RAZA",subtitle:"GENERAL PHYSICIAN",price:1500,capacity:30,slots:[slot("10:00 AM",1500),slot("12:00 PM",1500),slot("6:00 PM",1500),slot("8:00 PM",1500)]},
  {name:"DR FATIMA NOOR",subtitle:"GYNAECOLOGIST",price:2500,capacity:20,slots:[slot("11:00 AM",2500),slot("4:00 PM",2500),slot("7:00 PM",2500)]},
  {name:"DR USMAN ALI",subtitle:"CHILD SPECIALIST",price:2000,capacity:25,slots:[slot("10:30 AM",2000),slot("5:00 PM",2000),slot("8:30 PM",2000)]},
  {name:"DR AYESHA KHAN",subtitle:"DERMATOLOGIST",price:3000,capacity:15,slots:[slot("12:30 PM",3000),slot("6:30 PM",3000)]},
  {name:"DR BILAL HASSAN",subtitle:"DENTIST",price:2000,capacity:15,slots:[slot("11:30 AM",2000),slot("5:30 PM",2000),slot("9:00 PM",2000)]}],
 salons:[
  {name:"HAIR CUT",subtitle:"BARBER ALI",price:800,capacity:12,slots:[slot("11:00 AM",800),slot("1:00 PM",800),slot("4:00 PM",800),slot("7:00 PM",800)]},
  {name:"BEARD TRIM",subtitle:"BARBER ALI",price:500,capacity:16,slots:[slot("11:00 AM",500),slot("2:00 PM",500),slot("5:00 PM",500),slot("8:00 PM",500)]},
  {name:"HAIR COLOR",subtitle:"STYLIST SANA",price:4500,capacity:6,slots:[slot("12:00 PM",4500),slot("4:00 PM",4500),slot("7:00 PM",4500)]},
  {name:"FACIAL",subtitle:"STYLIST SANA",price:3000,capacity:8,slots:[slot("12:00 PM",3000),slot("3:00 PM",3000),slot("6:00 PM",3000)]},
  {name:"HAIR SPA",subtitle:"STYLIST MAHNOOR",price:3500,capacity:8,slots:[slot("1:00 PM",3500),slot("5:00 PM",3500),slot("8:00 PM",3500)]}],
 gyms:[
  {name:"MONTHLY PLAN",subtitle:"TRAINER HAMZA",price:5000,capacity:50,slots:[slot("6:00 AM",5000),slot("12:00 PM",5000),slot("6:00 PM",5000),slot("9:00 PM",5000)]},
  {name:"3 MONTH PLAN",subtitle:"TRAINER HAMZA",price:12000,capacity:50,slots:[slot("6:00 AM",12000),slot("12:00 PM",12000),slot("6:00 PM",12000),slot("9:00 PM",12000)]},
  {name:"YEARLY PLAN",subtitle:"TRAINER ZAINAB",price:40000,capacity:50,slots:[slot("7:00 AM",40000),slot("1:00 PM",40000),slot("5:00 PM",40000),slot("8:00 PM",40000)]},
  {name:"PERSONAL TRAINING",subtitle:"TRAINER ZAINAB",price:20000,capacity:10,slots:[slot("8:00 AM",20000),slot("4:00 PM",20000),slot("7:00 PM",20000)]},
  {name:"LADIES ONLY PLAN",subtitle:"TRAINER AREEBA",price:4500,capacity:30,slots:[slot("10:00 AM",4500),slot("3:00 PM",4500),slot("6:00 PM",4500)]}],
 restaurants:[
  {name:"CHICKEN BIRYANI",subtitle:"FULL PLATE",price:450,capacity:100,slots:[slot("DINE IN",450),slot("TAKE AWAY",450)]},
  {name:"CHICKEN KARAHI",subtitle:"HALF KG",price:1600,capacity:50,slots:[slot("DINE IN",1600),slot("TAKE AWAY",1600)]},
  {name:"ZINGER BURGER",subtitle:"WITH FRIES",price:650,capacity:100,slots:[slot("DINE IN",650),slot("TAKE AWAY",650)]},
  {name:"CHICKEN TIKKA",subtitle:"LEG PIECE",price:550,capacity:80,slots:[slot("DINE IN",550),slot("TAKE AWAY",550)]},
  {name:"DAAL FRY",subtitle:"WITH NAAN",price:400,capacity:80,slots:[slot("DINE IN",400),slot("TAKE AWAY",400)]}],
 institutes:[
  {name:"SPOKEN ENGLISH",subtitle:"3 MONTH COURSE",price:15000,capacity:30,slots:[slot("9:00 AM BATCH",15000),slot("4:00 PM BATCH",15000),slot("7:00 PM BATCH",15000)]},
  {name:"COMPUTER BASICS",subtitle:"2 MONTH COURSE",price:12000,capacity:25,slots:[slot("10:00 AM BATCH",12000),slot("5:00 PM BATCH",12000)]},
  {name:"WEB DEVELOPMENT",subtitle:"6 MONTH COURSE",price:60000,capacity:20,slots:[slot("11:00 AM BATCH",60000),slot("6:00 PM BATCH",60000)]},
  {name:"MATRIC SCIENCE",subtitle:"BOARD PREPARATION",price:8000,capacity:40,slots:[slot("3:00 PM BATCH",8000),slot("6:00 PM BATCH",8000)]},
  {name:"IELTS PREPARATION",subtitle:"2 MONTH COURSE",price:35000,capacity:20,slots:[slot("9:00 AM BATCH",35000),slot("7:00 PM BATCH",35000)]}]
};
const slugify=s=>String(s||"").toUpperCase().replace(/[^A-Z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,60);
async function seedCatalog(category){
 let items=(await list("catalog",500)).filter(x=>x.category===category);
 if(!items.length){
  let seed=SEED[category]||[];
  if(category==="bus"){ // keep existing route fares/colours, add bus info
   const routes=await seedRoutes().catch(()=>[]);
   seed=seed.map(it=>{const r=routes.find(x=>x.city===it.city);
    return r?{...it,price:r.fare,color:r.color||it.color,slots:TIMES.map((t,k)=>slot(t.label,fareFor(r.fare,k)))}:it;});
  }
  for(let i=0;i<seed.length;i++){
   const it={...seed[i],category,sort:i,active:true,color:seed[i].color||COLORS[i%COLORS.length]};
   await fs(`/catalog?documentId=${category}-${slugify(it.name)}`,{method:"POST",body:JSON.stringify({fields:fields(it)})}).catch(()=>{});
  }
  items=(await list("catalog",500)).filter(x=>x.category===category);
 }
 if(!items.length)items=(SEED[category]||[]).map((it,i)=>({id:category+"-"+slugify(it.name),...it,category,sort:i,active:true,color:it.color||COLORS[i%COLORS.length]}));
 return items.filter(x=>x.active!==false).sort((a,b)=>(a.sort||0)-(b.sort||0));
}

module.exports={ROUTES,TIMES,fareFor,fs,fields,list,seedRoutes,send,readBody,env,base,docName,CATEGORIES,SEED,slugify,seedCatalog};
