"use strict";
const {TIMES,fareFor,list,seedRoutes,send}=require("./_lib");
module.exports=async(req,res)=>{
 try{
  const routes=await seedRoutes();
  const locks=await list("seatLocks",1000).catch(()=>[]);
  const booked={};
  for(const l of locks){const k=l.city+"|"+l.time;(booked[k]=booked[k]||[]).push(l.seat);}
  send(res,200,{ok:true,source:"firestore",routes:routes.map(r=>({
   city:r.city,fare:r.fare,color:r.color,
   departures:TIMES.map((t,i)=>({label:t.label,fare:fareFor(r.fare,i),bookedSeats:(booked[r.city+"|"+t.label]||[]).sort((a,b)=>a-b)}))
  }))});
 }catch(e){send(res,500,{ok:false,error:String(e.message||e)});}
};
