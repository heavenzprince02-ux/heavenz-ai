const messages=document.getElementById("messages");
const promptBox=document.getElementById("prompt");
const sendButton=document.getElementById("send");
function bubble(text,role){const el=document.createElement("div");el.className="bubble "+role;el.textContent=text;messages.appendChild(el);messages.scrollTop=messages.scrollHeight;return el}
async function send(text=promptBox.value){
  const q=(text||"").trim(); if(!q)return;
  bubble(q,"user");promptBox.value="";sendButton.disabled=true;
  const waiting=bubble("Thinking…","ai");
  try{
    const api=window.HEAVENZ_CONFIG?.API_URL;
    if(!api||api.includes("REPLACE-WITH"))throw new Error("The API URL has not been configured yet.");
    const response=await fetch(api.replace(/\/$/,"")+"/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:q})});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"The AI service could not complete the request.");
    waiting.textContent=data.reply||"The AI returned an empty response.";
  }catch(err){waiting.textContent="Connection note: "+err.message+"\n\nThe live AI service must be deployed and configured before this app can answer."}
  finally{sendButton.disabled=false;promptBox.focus()}
}
sendButton.addEventListener("click",()=>send());
promptBox.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();send()}});
document.querySelectorAll("[data-prompt]").forEach(b=>b.addEventListener("click",()=>send(b.dataset.prompt)));
if("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("./sw.js").catch(()=>{});
