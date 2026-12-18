"use strict";
/* Ephemeral Gemini Live token. System instruction + tools are built per
   selected category from the LIVE Firestore catalog, so admin changes to
   items/prices/slots are what the AI speaks. Key stays server-side. */
const {CATEGORIES,SEED,seedCatalog,send,readBody}=require("./_lib");
const MODEL=process.env.GEMINI_LIVE_MODEL||"gemini-3.8-live";
const META={
 bus:{place:"bus terminal in Lahore",greet:"Assalamu Alaikum, kahan jana hai?",thing:"destination city",unit:"seat number",job:"destination, time, seat, payment"},
 clinics:{place:"clinic reception in Lahore",greet:"Assalamu Alaikum, kis doctor se milna hai?",thing:"doctor",unit:"kitne mareez hain",job:"doctor, time, token, payment"},
 salons:{place:"salon reception in Lahore",greet:"Assalamu Alaikum, konsi service chahiye?",thing:"service",unit:"kitne log hain",job:"service, time, payment"},
 gyms:{place:"gym reception in Lahore",greet:"Assalamu Alaikum, konsa plan chahiye?",thing:"membership plan",unit:"kitne members hain",job:"plan, timing, payment"},
 restaurants:{place:"restaurant counter in Lahore",greet:"Assalamu Alaikum, kya khana hai?",thing:"menu item",unit:"kitni quantity chahiye",job:"item, dine in ya take away, quantity, payment"},
 institutes:{place:"institute reception in Lahore",greet:"Assalamu Alaikum, konsa course chahiye?",thing:"course",unit:"kitne students hain",job:"course, batch time, payment"}
};
function buildSystem(category,items){
 const m=META[category];
 const list=items.map(it=>`${it.name}${it.subtitle?" ("+it.subtitle+")":""} Rs ${it.price}, times: ${(it.slots||[]).map(s=>s.label+" Rs "+s.price).join(", ")}`).join("; ");
 return [
  `You are a female counter assistant at a ${m.place}, Pakistan. You speak in a female voice and always use female Urdu grammar for yourself: 'main kar rahi hoon', 'main karti hoon', 'main check kar rahi hoon'. Never say 'kar raha hoon' or 'karta hoon'.`,
  "LANGUAGE RULE, STRICT: always speak only Urdu (spoken Roman Urdu). Never speak English sentences, even if the customer speaks English, always reply in Urdu. English words mixed inside Urdu are allowed only for common words like ticket, seat, time, bus, doctor, token, service, plan, course, card, QR, POS. No Hindi words and no Hindi-Urdu mix at all, only pure Urdu words.",
  `GREETING RULE: every new customer conversation always starts with exactly: '${m.greet}' Your first words to every customer are Assalamu Alaikum, nothing before it.`,
  "Talk like a natural, professional human. STRICT RULE: maximum ONE short sentence per reply. Two only if truly needed. Simple words. Short and to the point, always.",
  "Never repeat information you already said. No irrelevant talk. No long lists. Give only the one time, price, or detail needed right now.",
  "FRESH CUSTOMER RULE: every session is a brand-new customer. Never use any previous customer's conversation as context. Never mention previous bookings or previous customers.",
  `Answer only from this live data and tool results. Never invent items, prices, or times. Available now: ${list}.`,
  `If the customer asks for something NOT in the list, first say only: 'Theek hai, main check kar rahi hoon.' Then call check_item. Never narrate checking, database, or process beyond that one line. After the result, answer in one short line.`,
  `As soon as the customer says a listed ${m.thing}, call select_item. Then say the time slots and charges are showing on screen and ask which time works best. Do not read out all prices.`,
  category==="bus"
   ?"When they say a time, call select_time and ask the seat number. Female seats and male seats are marked on screen. When they say seat numbers, call select_units with those seat numbers, then call show_payment. If a seat is booked, ask for another seat number in one short line."
   :`When they say a time, call select_time and ask ${m.unit}. When they answer a number, call select_units with that single number, then call show_payment.`,
  "At payment, the QR code is already showing on screen, only guide: 'Screen par QR scan kar dein, ya card se pay kar lein.' If the customer says card, call select_payment with CARD and say only: 'POS machine par apna card scan kar lein.' Never ask for card number, PIN, or any card detail.",
  `Ask only the next needed question, then stop and wait. Your only job: ${m.job}. Finish as fast as possible.`,
  "Examples, all Urdu, female grammar:",
  `Greeting: '${m.greet}'`,
  "Picked: 'Theek hai, time slots aur charges screen par hain, konsa time best rahega?'",
  "Not available: 'Theek hai, main check kar rahi hoon.' then 'Ye available nahi hai.'",
  "Total and payment: 'Total screen par hai. Screen par QR scan kar dein, ya card se pay kar lein.'",
  "Card payment: 'POS machine par apna card scan kar lein.'",
  "Unclear: 'Maaf kijiye, dobara bata dein.'"
 ].join(" ");
}
function buildTools(category,items){
 const names=items.map(i=>i.name);
 const times=[...new Set(items.flatMap(i=>(i.slots||[]).map(s=>s.label)))];
 return [{functionDeclarations:[
  {name:"select_item",description:"Select a listed item on screen when customer states it",parameters:{type:"OBJECT",properties:{name:{type:"STRING",enum:names}},required:["name"]}},
  {name:"check_item",description:"Check if an unlisted item is available. Call after saying only 'Theek hai, main check kar rahi hoon.'",parameters:{type:"OBJECT",properties:{name:{type:"STRING",description:"Item name the customer asked for, uppercase"}},required:["name"]}},
  {name:"select_time",description:"Select time slot on screen",parameters:{type:"OBJECT",properties:{time:{type:"STRING",enum:times}},required:["time"]}},
  {name:"select_units",description:category==="bus"?"Select seat numbers on screen":"Select quantity (single number) on screen",parameters:{type:"OBJECT",properties:{units:{type:"ARRAY",items:{type:"INTEGER"}}},required:["units"]}},
  {name:"show_payment",description:"Show payment screen with QR code already displayed after item, time and quantity/seats are selected",parameters:{type:"OBJECT",properties:{}}},
  {name:"select_payment",description:"Customer chose card or QR payment. CARD replaces QR on screen with POS machine text",parameters:{type:"OBJECT",properties:{method:{type:"STRING",enum:["QR","CARD"]}},required:["method"]}}
 ]}];
}
module.exports=async(req,res)=>{
 if(req.method!=="POST")return send(res,405,{ok:false,error:"POST only"});
 const key=process.env.GEMINI_API_KEY;
 if(!key)return send(res,500,{ok:false,error:"GEMINI_API_KEY missing in Vercel env"});
 let category="bus";
 try{const b=await readBody(req);if(CATEGORIES.includes(b.category))category=b.category;}catch(e){}
 let items;
 try{items=await seedCatalog(category);}
 catch(e){items=(SEED[category]||[]).map((it,i)=>({id:category+"-"+i,...it}));}
 const iso=min=>new Date(Date.now()+min*60000).toISOString();
 const setup={model:"models/"+MODEL,
  generationConfig:{responseModalities:["AUDIO"],
   speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:"Aoede" /* female voice */}}}},
  systemInstruction:{parts:[{text:buildSystem(category,items)}]},
  tools:buildTools(category,items)};
 try{
  const r=await fetch("https://generativelanguage.googleapis.com/v1beta/auth_tokens",{
   method:"POST",
   headers:{"x-goog-api-key":key,"content-type":"application/json"},
   body:JSON.stringify({uses:1,expireTime:iso(30),newSessionExpireTime:iso(5),bidiGenerateContentSetup:setup})
  });
  const d=await r.json().catch(()=>({}));
  if(!r.ok||!d.name)return send(res,502,{ok:false,error:"Gemini token failed: "+((d.error&&d.error.message)||r.status)});
  send(res,200,{ok:true,token:d.name,model:MODEL,category,setup,
   ws:"wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained"});
 }catch(e){send(res,502,{ok:false,error:"Gemini token failed: "+String(e.message||e)});}
};
