"use strict";
const crypto=require("crypto");
const {TIMES,fareFor,fs,fields,seedRoutes,send,readBody,base}=require("./_lib");
module.exports=async(req,res)=>{
 if(req.method!=="POST")return send(res,405,{ok:false,error:"POST only"});
 try{
  const b=await readBody(req);
  const city=String(b.city||"").toUpperCase();
  const timeIdx=TIMES.findIndex(t=>t.label===b.time);
  const seats=[...new Set((b.seats||[]).map(Number))].filter(n=>Number.isInteger(n)&&n>=1&&n<=40).sort((a,c)=>a-c);
  if(!city||timeIdx<0||!seats.length)return send(res,400,{ok:false,error:"city, time and seats required"});
  const routes=await seedRoutes();
  const route=routes.find(r=>r.city===city);
  if(!route)return send(res,400,{ok:false,error:"Unknown route "+city});
  const fare=fareFor(route.fare,timeIdx),total=fare*seats.length;
  const ticket="TKT-"+crypto.randomBytes(3).toString("hex").toUpperCase();
  const now=new Date().toISOString();
  const docBase=base();
  const writes=seats.map(seat=>({
   update:{name:`${docBase}/seatLocks/${city}_${timeIdx}_${seat}`,
     fields:fields({city,time:TIMES[timeIdx].label,seat,ticket,at:now})},
   currentDocument:{exists:false}
  }));
  writes.push({update:{name:`${docBase}/bookings/${ticket}`,
   fields:fields({customer:String(b.customer||"CUSTOMER").slice(0,60),city,route:"LAHORE TO "+city,
     time:TIMES[timeIdx].label,seats,seatsText:seats.join(", "),fare:total,total,status:"PAID",
     payment:String(b.payment||"QR"),ticket,at:now})},
   currentDocument:{exists:false}});
  try{
   await fs(":commit",{method:"POST",body:JSON.stringify({writes})});
  }catch(e){
   if(e.code==="ALREADY_EXISTS"||/already exists|precondition/i.test(e.message))
    return send(res,409,{ok:false,error:"Seat already booked. Choose another seat."});
   throw e;
  }
  send(res,200,{ok:true,ticket,city,time:TIMES[timeIdx].label,seats,total,status:"PAID"});
 }catch(e){send(res,500,{ok:false,error:String(e.message||e)});}
};
