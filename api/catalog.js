"use strict";
/* GET  /api/catalog?category=bus|clinics|salons|gyms|restaurants|institutes
   POST /api/catalog {category,item:{...}}  admin add/update (Firestore upsert)
   POST /api/catalog {category,deleteId}    admin delete
   Customer screen, admin manage form and Gemini instruction all read this
   same live catalog. No sign-up / owner login yet (separate admin URL). */
const {CATEGORIES,fs,fields,list,seedCatalog,slugify,send,readBody}=require("./_lib");
const clean=(v,n)=>String(v||"").trim().toUpperCase().slice(0,n||80);
const num=(v,d)=>{const n=Math.round(Number(v));return Number.isFinite(n)&&n>=0?n:d;};
const seatList=v=>[...new Set((Array.isArray(v)?v:String(v||"").split(/[,\s]+/)).map(Number))]
 .filter(n=>Number.isInteger(n)&&n>=1&&n<=60).sort((a,b)=>a-b);
function sanitize(category,raw){
 const name=clean(raw.name,60);
 if(!name)throw new Error("name required");
 const price=num(raw.price,0);
 let slots=(Array.isArray(raw.slots)?raw.slots:[]).slice(0,12).map(s=>({
  label:clean(typeof s==="string"?s:s.label,30),price:num(typeof s==="string"?price:s.price,price)
 })).filter(s=>s.label);
 if(!slots.length)slots=[{label:"9:00 AM",price}];
 const item={category,name,subtitle:clean(raw.subtitle,60),price,
  color:/^#[0-9a-f]{6}$/i.test(raw.color||"")?raw.color:"#b7c3ad",
  capacity:Math.max(1,num(raw.capacity,40)),sort:num(raw.sort,99),active:raw.active!==false,slots};
 if(category==="bus"){
  item.city=clean(raw.city||name,40);item.station=clean(raw.station,60);
  item.company=clean(raw.company,60);item.busName=clean(raw.busName,60);
  item.busNumber=String(raw.busNumber||"").replace(/\D/g,"").slice(0,7);
  if(item.busNumber&&!/^\d{4,7}$/.test(item.busNumber))throw new Error("bus number 4-7 digits");
  item.totalSeats=Math.max(1,num(raw.totalSeats,item.capacity));item.capacity=item.totalSeats;
  item.femaleSeats=seatList(raw.femaleSeats);item.maleSeats=seatList(raw.maleSeats);
 }
 return item;
}
module.exports=async(req,res)=>{
 try{
  if(req.method==="GET"){
   const category=new URL(req.url,"http://x").searchParams.get("category")||"bus";
   if(!CATEGORIES.includes(category))return send(res,400,{ok:false,error:"unknown category"});
   const items=await seedCatalog(category);
   let booked={};
   if(category==="bus"){
    const locks=await list("seatLocks",1000).catch(()=>[]);
    for(const l of locks){const k=l.city+"|"+l.time;(booked[k]=booked[k]||[]).push(l.seat);}
   }
   return send(res,200,{ok:true,source:"firestore",category,items:items.map(it=>({...it,
    slots:(it.slots||[]).map(s=>({...s,bookedSeats:category==="bus"?(booked[(it.city||it.name)+"|"+s.label]||[]).sort((a,b)=>a-b):[]}))}))});
  }
  if(req.method!=="POST")return send(res,405,{ok:false,error:"GET or POST only"});
  const b=await readBody(req);
  const category=String(b.category||"");
  if(!CATEGORIES.includes(category))return send(res,400,{ok:false,error:"unknown category"});
  if(b.deleteId){
   await fs("/catalog/"+encodeURIComponent(String(b.deleteId)),{method:"DELETE"});
   return send(res,200,{ok:true,deleted:String(b.deleteId)});
  }
  const item=sanitize(category,b.item||{});
  const id=String((b.item&&b.item.id)||(category+"-"+slugify(item.name))).replace(/[^A-Za-z0-9-]/g,"").slice(0,80);
  await fs("/catalog/"+encodeURIComponent(id),{method:"PATCH",body:JSON.stringify({fields:fields(item)})});
  send(res,200,{ok:true,id,item:{id,...item}});
 }catch(e){send(res,400,{ok:false,error:String(e.message||e)});}
};
