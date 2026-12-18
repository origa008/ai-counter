"use strict";
/* Legacy bus endpoint, now backed by the live bus catalog. */
const {list,seedCatalog,send}=require("./_lib");
module.exports=async(req,res)=>{
 try{
  const items=await seedCatalog("bus");
  const locks=await list("seatLocks",1000).catch(()=>[]);
  const booked={};
  for(const l of locks){const k=l.city+"|"+l.time;(booked[k]=booked[k]||[]).push(l.seat);}
  send(res,200,{ok:true,source:"firestore",routes:items.map(r=>({
   city:r.city||r.name,fare:r.price,color:r.color,station:r.station||"",
   company:r.company||"",busName:r.busName||"",busNumber:r.busNumber||"",
   femaleSeats:r.femaleSeats||[],maleSeats:r.maleSeats||[],totalSeats:r.totalSeats||40,
   departures:(r.slots||[]).map(s=>({label:s.label,fare:s.price,
    bookedSeats:(booked[(r.city||r.name)+"|"+s.label]||[]).sort((a,b)=>a-b)}))
  }))});
 }catch(e){send(res,500,{ok:false,error:String(e.message||e)});}
};
