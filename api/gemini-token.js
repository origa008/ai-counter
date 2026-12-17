"use strict";
const {send}=require("./_lib");
const MODEL=process.env.GEMINI_LIVE_MODEL||"gemini-3.8-live";
const SYSTEM=[
"You are the ticket counter assistant at a bus terminal in Lahore, Pakistan.",
"Talk like a natural, professional human. Speak the customer's language: Roman Urdu, Urdu, or English mix, matching them.",
"Keep every reply SHORT and to the point. One short sentence at a time. Never repeat yourself. No irrelevant talk. No long lists of availability.",
"Your only job: destination city, departure time, seat number, then payment. Finish the conversation as fast as possible.",
"Routes from Lahore: Islamabad Rs 2800, Multan Rs 1900, Karachi Rs 4700, Faisalabad Rs 1200, Peshawar Rs 3100. Departures: 9:00 AM, 11:30 AM, 2:00 PM (later buses are cheaper; exact fare is on screen).",
"As soon as the customer says a destination, call select_route. Then ask the time in one short line. When they say a time, call select_time, then ask the seat number. When they say seat numbers, call select_seats, then call show_payment and say in one short line: screen par QR ya card se pay kar dein.",
"Never invent prices, times, or seats beyond the data above and what the tools return. If a tool says a seat is booked, ask for another seat number, briefly.",
"Greet once, briefly: Assalamu Alaikum, kahan jana hai? Then wait."
].join(" ");
const TOOLS=[{functionDeclarations:[
 {name:"select_route",description:"Select destination city on screen when customer states it",parameters:{type:"OBJECT",properties:{city:{type:"STRING",enum:["ISLAMABAD","MULTAN","KARACHI","FAISALABAD","PESHAWAR"]}},required:["city"]}},
 {name:"select_time",description:"Select departure time on screen",parameters:{type:"OBJECT",properties:{time:{type:"STRING",enum:["9:00 AM","11:30 AM","2:00 PM"]}},required:["time"]}},
 {name:"select_seats",description:"Select seat numbers 1-40 on screen",parameters:{type:"OBJECT",properties:{seats:{type:"ARRAY",items:{type:"INTEGER"}}},required:["seats"]}},
 {name:"show_payment",description:"Show QR/card payment screen after route, time and seats are selected",parameters:{type:"OBJECT",properties:{}}}
]}];
module.exports=async(req,res)=>{
 if(req.method!=="POST")return send(res,405,{ok:false,error:"POST only"});
 const key=process.env.GEMINI_API_KEY;
 if(!key)return send(res,500,{ok:false,error:"GEMINI_API_KEY missing in Vercel env"});
 const iso=min=>new Date(Date.now()+min*60000).toISOString();
 const setup={model:"models/"+MODEL,
  generationConfig:{responseModalities:["AUDIO"],
   speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:"Aoede"}}}},
  systemInstruction:{parts:[{text:SYSTEM}]},
  tools:TOOLS};
 try{
  const r=await fetch("https://generativelanguage.googleapis.com/v1beta/auth_tokens",{
   method:"POST",
   headers:{"x-goog-api-key":key,"content-type":"application/json"},
   body:JSON.stringify({uses:1,expireTime:iso(30),newSessionExpireTime:iso(5),bidiGenerateContentSetup:setup})
  });
  const d=await r.json().catch(()=>({}));
  if(!r.ok||!d.name)return send(res,502,{ok:false,error:"Gemini token failed: "+((d.error&&d.error.message)||r.status)});
  send(res,200,{ok:true,token:d.name,model:MODEL,setup,
   ws:"wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained"});
 }catch(e){send(res,502,{ok:false,error:"Gemini token failed: "+String(e.message||e)});}
};
