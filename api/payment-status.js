"use strict";
/* Payment confirmation for POS / bank webhook.
   GET  /api/payment-status?ticket=TKT-XXXXXX  -> booking payment status (screen polls this)
   POST /api/payment-status {ticket,status:"PAID",method,reference}
        Real POS/bank call: requires header x-payment-secret == env PAYMENT_WEBHOOK_SECRET.
        If that env is not set, real (non-demo) confirmations are refused.
   POST {ticket,demo:true} -> clearly-labelled DEMO confirm for testing only,
        until a real POS terminal + bank merchant account is connected.
        Disable with env DEMO_PAYMENT=off. Card details are NEVER accepted here. */
const crypto=require("crypto");
const {fs,fields,send,readBody}=require("./_lib");
const safeEq=(a,b)=>{const x=Buffer.from(String(a||"")),y=Buffer.from(String(b||""));return x.length===y.length&&crypto.timingSafeEqual(x,y);};
async function getBooking(ticket){
 const d=await fs("/bookings/"+encodeURIComponent(ticket));
 const f=d.fields||{};
 const v=k=>f[k]?(f[k].stringValue??f[k].integerValue??null):null;
 return{ticket,status:v("status"),payment:v("payment"),total:v("total")};
}
module.exports=async(req,res)=>{
 try{
  if(req.method==="GET"){
   const ticket=new URL(req.url,"http://x").searchParams.get("ticket")||"";
   if(!ticket)return send(res,400,{ok:false,error:"ticket required"});
   try{const b=await getBooking(ticket);return send(res,200,{ok:true,...b});}
   catch(e){if(e.status===404)return send(res,404,{ok:false,error:"booking not found"});throw e;}
  }
  if(req.method!=="POST")return send(res,405,{ok:false,error:"GET or POST only"});
  const b=await readBody(req);
  const ticket=String(b.ticket||"");
  if(!ticket)return send(res,400,{ok:false,error:"ticket required"});
  if(b.cardNumber||b.pin||b.cvv)return send(res,400,{ok:false,error:"Card details are never accepted. Use the POS machine."});
  let source;
  if(b.demo===true){
   if(process.env.DEMO_PAYMENT==="off")return send(res,403,{ok:false,error:"Demo payment disabled"});
   source="DEMO";
  }else{
   const secret=process.env.PAYMENT_WEBHOOK_SECRET;
   if(!secret)return send(res,503,{ok:false,error:"PAYMENT_WEBHOOK_SECRET not set in Vercel env — real POS/bank confirmation not connected yet"});
   if(!safeEq(req.headers["x-payment-secret"],secret))return send(res,401,{ok:false,error:"Invalid payment secret"});
   source="POS";
  }
  const status=String(b.status||"PAID").toUpperCase();
  if(!["PAID","FAILED"].includes(status))return send(res,400,{ok:false,error:"status must be PAID or FAILED"});
  const cur=await getBooking(ticket).catch(e=>{if(e.status===404)return null;throw e;});
  if(!cur)return send(res,404,{ok:false,error:"booking not found"});
  if(cur.status==="PAID")return send(res,200,{ok:true,ticket,status:"PAID",already:true});
  const upd={status,paymentSource:source,paidAt:new Date().toISOString(),
   paymentMethod:String(b.method||cur.payment||"CARD").slice(0,20),
   paymentRef:String(b.reference||"").slice(0,80)};
  const mask=Object.keys(upd).map(k=>"updateMask.fieldPaths="+k).join("&");
  await fs("/bookings/"+encodeURIComponent(ticket)+"?"+mask,
   {method:"PATCH",body:JSON.stringify({fields:fields(upd)})});
  send(res,200,{ok:true,ticket,status,source});
 }catch(e){send(res,500,{ok:false,error:String(e.message||e)});}
};
