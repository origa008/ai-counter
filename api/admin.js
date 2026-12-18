"use strict";
const {CATEGORIES,list,send}=require("./_lib");
// Real Firestore data only, per category. Legacy bus bookings have no
// category field and count as bus. "Today"/daily buckets: Asia/Karachi.
const pktDay=iso=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Karachi",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(iso));
module.exports=async(req,res)=>{
 try{
  const category=new URL(req.url,"http://x").searchParams.get("category")||"bus";
  if(!CATEGORIES.includes(category))return send(res,400,{ok:false,error:"unknown category"});
  const all=(await list("bookings",500)).sort((a,b)=>String(b.at||"").localeCompare(String(a.at||"")));
  const bookings=all.filter(b=>(b.category||"bus")===category);
  const paid=bookings.filter(b=>(b.status||"PAID")==="PAID");
  const unitsOf=b=>b.quantity||(b.seats||[]).length||1;
  const totalSales=paid.reduce((a,b)=>a+(b.total||b.fare||0),0);
  const tickets=paid.reduce((a,b)=>a+unitsOf(b),0);
  const today=pktDay(new Date().toISOString());
  const todayPaid=paid.filter(b=>b.at&&pktDay(b.at)===today);
  const keyOf=b=>String(b.itemName||b.city||String(b.route||"").replace(/^LAHORE TO /i,"")||"OTHER").toUpperCase();
  const totals={};
  paid.forEach(b=>{totals[keyOf(b)]=(totals[keyOf(b)]||0)+(b.total||b.fare||0);});
  const chartRoutes=Object.keys(totals).sort((a,b)=>totals[b]-totals[a]);
  const daily=[];
  for(let i=20;i>=0;i--){
   const day=pktDay(new Date(Date.now()-i*86400000).toISOString());
   const rows=paid.filter(b=>b.at&&pktDay(b.at)===day);
   const byRoute={};
   chartRoutes.forEach(c=>byRoute[c]=0);
   rows.forEach(b=>{byRoute[keyOf(b)]=(byRoute[keyOf(b)]||0)+(b.total||b.fare||0);});
   daily.push({date:day,sales:rows.reduce((a,b)=>a+(b.total||b.fare||0),0),
    tickets:rows.reduce((a,b)=>a+unitsOf(b),0),bookings:rows.length,byRoute});
  }
  send(res,200,{ok:true,source:"firestore",live:true,category,generatedAt:new Date().toISOString(),
   totalSales,tickets,count:bookings.length,
   todaySales:todayPaid.reduce((a,b)=>a+(b.total||b.fare||0),0),
   todayTickets:todayPaid.reduce((a,b)=>a+unitsOf(b),0),
   todayBookings:bookings.filter(b=>b.at&&pktDay(b.at)===today).length,
   daily,chartRoutes,
   bookings:bookings.map(b=>({category:b.category||"bus",item:b.itemName||b.city||"",
     route:b.route||b.label||("LAHORE TO "+b.city),subtitle:b.subtitle||"",
     company:b.company||"",busName:b.busName||"",busNumber:b.busNumber||"",station:b.station||"",
     time:b.time,seats:b.seatsText||(b.seats||[]).join(", "),quantity:unitsOf(b),token:b.token||null,
     fare:b.total||b.fare||0,status:b.status||"PAID",ticket:b.ticket||b.id,at:b.at}))});
 }catch(e){send(res,500,{ok:false,error:String(e.message||e)});}
};
