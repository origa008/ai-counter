"use strict";
const {list,send}=require("./_lib");
// Real Firestore data only — no dummy/seed stats. "Today" and daily buckets
// use Asia/Karachi dates.
const pktDay=iso=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Karachi",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(iso));
module.exports=async(req,res)=>{
 try{
  const bookings=(await list("bookings",300)).sort((a,b)=>String(b.at||"").localeCompare(String(a.at||"")));
  const paid=bookings.filter(b=>(b.status||"PAID")==="PAID");
  const seatsOf=b=>(b.seats||[]).length||1;
  const totalSales=paid.reduce((a,b)=>a+(b.total||b.fare||0),0);
  const tickets=paid.reduce((a,b)=>a+seatsOf(b),0);
  const today=pktDay(new Date().toISOString());
  const todayPaid=paid.filter(b=>b.at&&pktDay(b.at)===today);
  const cityOf=b=>String(b.city||String(b.route||"").replace(/^LAHORE TO /i,"")||"OTHER").toUpperCase();
  const routeTotals={};
  paid.forEach(b=>{routeTotals[cityOf(b)]=(routeTotals[cityOf(b)]||0)+(b.total||b.fare||0);});
  const chartRoutes=Object.keys(routeTotals).sort((a,b)=>routeTotals[b]-routeTotals[a]);
  const daily=[];
  for(let i=20;i>=0;i--){
   const day=pktDay(new Date(Date.now()-i*86400000).toISOString());
   const rows=paid.filter(b=>b.at&&pktDay(b.at)===day);
   const byRoute={};
   chartRoutes.forEach(c=>byRoute[c]=0);
   rows.forEach(b=>{byRoute[cityOf(b)]=(byRoute[cityOf(b)]||0)+(b.total||b.fare||0);});
   daily.push({date:day,sales:rows.reduce((a,b)=>a+(b.total||b.fare||0),0),
    tickets:rows.reduce((a,b)=>a+seatsOf(b),0),bookings:rows.length,byRoute});
  }
  send(res,200,{ok:true,source:"firestore",live:true,generatedAt:new Date().toISOString(),
   totalSales,tickets,count:bookings.length,
   todaySales:todayPaid.reduce((a,b)=>a+(b.total||b.fare||0),0),
   todayTickets:todayPaid.reduce((a,b)=>a+seatsOf(b),0),
   todayBookings:bookings.filter(b=>b.at&&pktDay(b.at)===today).length,
   daily,chartRoutes,
   bookings:bookings.map(b=>({customer:b.customer||"CUSTOMER",route:b.route||("LAHORE TO "+b.city),
     time:b.time,seats:b.seatsText||(b.seats||[]).join(", "),fare:b.total||b.fare||0,
     status:b.status||"PAID",ticket:b.ticket||b.id,at:b.at}))});
 }catch(e){send(res,500,{ok:false,error:String(e.message||e)});}
};
