"use strict";
const {list,send}=require("./_lib");
module.exports=async(req,res)=>{
 try{
  const bookings=(await list("bookings",300)).sort((a,b)=>String(b.at||"").localeCompare(String(a.at||"")));
  const paid=bookings.filter(b=>(b.status||"PAID")==="PAID");
  const totalSales=paid.reduce((a,b)=>a+(b.total||b.fare||0),0);
  const tickets=paid.reduce((a,b)=>a+((b.seats||[]).length||1),0);
  send(res,200,{ok:true,source:"firestore",totalSales,tickets,count:bookings.length,
   bookings:bookings.map(b=>({customer:b.customer||"CUSTOMER",route:b.route||("LAHORE TO "+b.city),
     time:b.time,seats:b.seatsText||(b.seats||[]).join(", "),fare:b.total||b.fare||0,
     status:b.status||"PAID",ticket:b.ticket||b.id,at:b.at}))});
 }catch(e){send(res,500,{ok:false,error:String(e.message||e)});}
};
