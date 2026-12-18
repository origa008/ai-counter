"use strict";
/* Generic booking for all six categories. Prices/slots come from the live
   Firestore catalog, never from the client. Booking starts
   PENDING_PAYMENT; ticket/token confirms only on payment signal. */
const crypto=require("crypto");
const {CATEGORIES,TIMES,fs,fields,list,seedCatalog,send,readBody,docName}=require("./_lib");
const PREFIX={bus:"TKT",clinics:"CLN",salons:"SLN",gyms:"GYM",restaurants:"RST",institutes:"INS"};
module.exports=async(req,res)=>{
 if(req.method!=="POST")return send(res,405,{ok:false,error:"POST only"});
 try{
  const b=await readBody(req);
  const category=CATEGORIES.includes(b.category)?b.category:"bus";
  const items=await seedCatalog(category);
  const item=items.find(x=>x.id===b.itemId)||
   items.find(x=>(x.city||x.name)===String(b.city||b.item||"").toUpperCase());
  if(!item)return send(res,400,{ok:false,error:"Unknown item"});
  const slot=(item.slots||[]).find(s=>s.label===b.time)||(item.slots||[])[0];
  if(!slot)return send(res,400,{ok:false,error:"No time slot"});
  const price=Number(slot.price!=null?slot.price:item.price)||0;
  const now=new Date().toISOString();
  const ticket=PREFIX[category]+"-"+crypto.randomBytes(3).toString("hex").toUpperCase();
  const base={category,itemId:item.id,itemName:item.name,subtitle:item.subtitle||"",
   label:category==="bus"?"LAHORE TO "+(item.city||item.name):item.name,
   route:category==="bus"?"LAHORE TO "+(item.city||item.name):item.name,
   time:slot.label,status:"PENDING_PAYMENT",payment:String(b.payment||"QR"),
   ticket,at:now,customer:String(b.customer||"CUSTOMER").slice(0,60)};
  if(category==="bus"){
   const totalSeats=item.totalSeats||40;
   const seats=[...new Set((b.seats||b.units||[]).map(Number))]
    .filter(n=>Number.isInteger(n)&&n>=1&&n<=totalSeats).sort((a,c)=>a-c);
   if(!seats.length)return send(res,400,{ok:false,error:"seats required"});
   const city=item.city||item.name,total=price*seats.length;
   const timeIdx=TIMES.findIndex(t=>t.label===slot.label);
   const lockId=seat=>timeIdx>=0?`${city}_${timeIdx}_${seat}`
    :`${city}_${slot.label}_${seat}`.replace(/[^A-Za-z0-9_-]/g,"_");
   const writes=seats.map(seat=>({update:{name:docName("seatLocks",lockId(seat)),
     fields:fields({city,time:slot.label,seat,ticket,at:now})},currentDocument:{exists:false}}));
   writes.push({update:{name:docName("bookings",ticket),fields:fields({...base,city,
     station:item.station||"",company:item.company||"",busName:item.busName||"",busNumber:item.busNumber||"",
     seats,seatsText:seats.join(", "),quantity:seats.length,fare:total,total})},currentDocument:{exists:false}});
   try{await fs(":commit",{method:"POST",body:JSON.stringify({writes})});}
   catch(e){
    if(e.code==="ALREADY_EXISTS"||/already exists|precondition/i.test(e.message))
     return send(res,409,{ok:false,error:"Seat already booked. Choose another seat."});
    throw e;
   }
   return send(res,200,{ok:true,ticket,category,item:item.name,time:slot.label,seats,total,
    company:item.company||"",busName:item.busName||"",busNumber:item.busNumber||"",station:item.station||"",status:"PENDING_PAYMENT"});
  }
  const quantity=Math.max(1,Math.min(10,Math.round(Number(b.quantity||(b.units&&b.units[0])||1))||1));
  const total=price*quantity;
  for(let attempt=0;attempt<4;attempt++){
   const bookings=await list("bookings",500).catch(()=>[]);
   const used=bookings.filter(x=>x.category===category&&x.itemId===item.id&&x.time===slot.label)
    .reduce((a,x)=>a+(x.quantity||1),0);
   if(used+quantity>(item.capacity||100))
    return send(res,409,{ok:false,error:"Slot full. Choose another time."});
   const token=used+1;
   const writes=[];
   for(let k=0;k<quantity;k++)writes.push({update:{
     name:docName("slotLocks",`${category}_${item.id}_${slot.label}_${token+k}`.replace(/[^A-Za-z0-9_-]/g,"_")),
     fields:fields({category,itemId:item.id,time:slot.label,token:token+k,ticket,at:now})},
    currentDocument:{exists:false}});
   writes.push({update:{name:docName("bookings",ticket),fields:fields({...base,quantity,token,
     seats:[],seatsText:String(quantity),detail:"TOKEN "+token,fare:total,total})},currentDocument:{exists:false}});
   try{
    await fs(":commit",{method:"POST",body:JSON.stringify({writes})});
    return send(res,200,{ok:true,ticket,category,item:item.name,time:slot.label,quantity,token,total,status:"PENDING_PAYMENT"});
   }catch(e){
    if(!(e.code==="ALREADY_EXISTS"||/already exists|precondition/i.test(e.message)))throw e;
   }
  }
  send(res,409,{ok:false,error:"Slot busy. Try again."});
 }catch(e){send(res,500,{ok:false,error:String(e.message||e)});}
};
