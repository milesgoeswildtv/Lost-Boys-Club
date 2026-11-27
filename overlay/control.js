(function(){
"use strict";
var $=function(id){return document.getElementById(id)};
var DEFAULT_RELAY="https://afterdark-overlay-relay.afterdarklabs.workers.dev";
var activity=[];
var latestHealth=null;
var healthBusy=false;
var noticeTimer=null;
function credentials(){return {relay:($("relay")&&$("relay").value.trim().replace(/\/$/,""))||localStorage.getItem("afterdark.relay")||DEFAULT_RELAY,token:($("token")&&$("token").value.trim())||localStorage.getItem("afterdark.eventToken")||""};}
function toast(message){var el=$("notice");if(!el)return;el.textContent=message;el.classList.add("show");clearTimeout(noticeTimer);noticeTimer=setTimeout(function(){el.classList.remove("show")},3200);}
function setText(id,value){var el=$(id);if(el)el.textContent=value;}
function timeLabel(value){if(!value)return "—";var d=new Date(value);if(Number.isNaN(d.getTime()))return "—";return d.toLocaleTimeString([], {hour:"numeric",minute:"2-digit",second:"2-digit"});}
function relativeTime(value){if(!value)return "NEVER";var age=Math.max(0,Date.now()-new Date(value).getTime());if(age<60000)return Math.max(1,Math.round(age/1000))+"s ago";if(age<3600000)return Math.floor(age/60000)+"m ago";return Math.floor(age/3600000)+"h ago";}
function safeState(feed){var state=String(feed&&feed.state||"unknown").toLowerCase();if(feed&&feed.lastSuccessAt&&Number(feed.consecutiveFailures||0)===0&&(state==="polling"||state==="connected"))return "healthy";return state;}
function renderHealth(data){
 latestHealth=data||null;
 var feed=data&&data.eventFeed||{};
 var feedState=safeState(feed);
 var clients=Number(feed.connectedClients||0);
 var failures=Number(feed.consecutiveFailures||0);
 var goodFeed=feedState==="healthy";
 var overlay=!!data&&!!data.overlayConfigured&&clients>0;
 var operator=!!data&&!!data.operatorControlConfigured;
 var cb=!!data&&!!data.chaturbateEventsConfigured;
 var all=!!data&&data.ok&&goodFeed&&overlay&&operator&&cb;
 setText("topStatus",all?"SYSTEM READY":goodFeed?"FEED ONLINE":"CHECK CONNECTION");
 var dot=$("topDot");if(dot)dot.className="dot "+(goodFeed&&operator&&cb?"good":"bad");
 setText("navHealth",goodFeed?"LIVE":"CHECK");
 setText("statFeed",goodFeed?"ONLINE":String(feed.state||"UNKNOWN").replace(/_/g," ").toUpperCase());
 setText("statFeedNote",cb?"Last success "+relativeTime(feed.lastSuccessAt):"Chaturbate feed not configured");
 setText("statClients",String(clients));
 setText("statLast",feed.lastSuccessAt?relativeTime(feed.lastSuccessAt):"—");
 setText("statLastNote",feed.lastSuccessAt?timeLabel(feed.lastSuccessAt):"No successful poll recorded");
 setText("statFailures",String(failures));
 setText("statFailureNote",feed.lastError?"Latest error: "+String(feed.lastError):"No current upstream errors");
 var tag=$("readinessTag");if(tag){tag.textContent=all?"ALL SYSTEMS READY":goodFeed?"FEED CONNECTED":"ATTENTION REQUIRED";tag.className="tag "+(all?"live":"");}
 var rows=[
  ["Overlay credentials",!!(data&&data.overlayConfigured),data&&data.overlayConfigured?"Configured":"Missing"],
  ["Chaturbate event feed",cb&&goodFeed,cb?(goodFeed?"Successful polling":"Feed: "+String(feed.state||"unknown").replace(/_/g," ")):"Not configured"],
  ["Operator publishing",operator,operator?"Configured":"Missing"],
  ["Stream overlay session",overlay,clients+" connected client"+(clients===1?"":"s")]
 ];
 var target=$("readinessList");if(target)target.innerHTML=rows.map(function(row){return '<div class="status-row"><span class="status-name"><i class="mini-dot '+(row[1]?"good":"bad")+'"></i>'+row[0]+'</span><span class="status-detail">'+row[2]+'</span></div>'}).join("");
 setText("connectionTag",operator?"OPERATOR CONFIGURED":"OPERATOR NOT CONFIGURED");
 setText("diagTag",data&&data.ok?"HEALTH RECEIVED":"NO DATA");
 var diag=$("diagList");if(diag)diag.innerHTML=[
  ["Service",data&&data.service||"Unavailable"],
  ["Event feed",String(feed.state||"unknown").replace(/_/g," ").toUpperCase()],
  ["Last success",feed.lastSuccessAt?timeLabel(feed.lastSuccessAt):"Never"],
  ["Last attempt",feed.lastAttemptAt?timeLabel(feed.lastAttemptAt):"—"],
  ["Connected overlays",String(clients)],
  ["Consecutive failures",String(failures)],
  ["Last error",feed.lastError||"None"]
 ].map(function(row){return '<div class="status-row"><span class="status-name">'+row[0]+'</span><span class="status-detail">'+row[1]+'</span></div>'}).join("");
}
async function checkHealth(showToast){
 if(healthBusy)return latestHealth;
 var c=credentials();if(!c.relay){if(showToast)toast("Add the Worker URL in Connections first.");return null}
 healthBusy=true;
 try{
  var controller=new AbortController();var timer=setTimeout(function(){controller.abort()},9000);
  var response=await fetch(c.relay+"/health",{method:"GET",cache:"no-store",signal:controller.signal});clearTimeout(timer);
  if(!response.ok)throw new Error("HTTP "+response.status);
  var data=await response.json();if(!data||!data.ok)throw new Error("Health response was not valid");
  renderHealth(data);if(showToast)toast("Relay health refreshed.");return data;
 }catch(error){
  setText("topStatus","RELAY UNREACHABLE");var dot=$("topDot");if(dot)dot.className="dot bad";
  setText("statFeed","OFFLINE");setText("statFeedNote","Could not reach Worker health endpoint");
  if(showToast)toast("Health check failed. Check the Worker URL and connection.");
  return null;
 }finally{healthBusy=false}
}
function logAction(type,title,detail){
 activity.unshift({time:new Date(),type:type,title:title,detail:detail||""});activity=activity.slice(0,8);
 var target=$("activityLog");if(!target)return;
 target.innerHTML=activity.map(function(item){return '<div class="log-item"><div class="log-time">'+item.time.toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})+'</div><div><div class="log-title">'+escapeHtml(item.title)+'</div><div class="log-desc">'+escapeHtml(item.detail)+'</div></div><div class="log-type">'+escapeHtml(item.type)+'</div></div>'}).join("");
}
function escapeHtml(value){return String(value==null?"":value).replace(/[&<>"']/g,function(ch){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]})}
async function send(type,data,label){
 var c=credentials();if(!c.relay||!c.token){toast("Connect the operator token in Connections first.");navigate("connection");return false}
 var buttons=document.querySelectorAll("button");buttons.forEach(function(b){b.disabled=true});
 try{
  var controller=new AbortController();var timer=setTimeout(function(){controller.abort()},10000);
  var response=await fetch(c.relay+"/event",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+c.token},body:JSON.stringify({type:type,data:data}),signal:controller.signal});clearTimeout(timer);
  if(!response.ok){if(response.status===401)throw new Error("Operator token was rejected (401).");if(response.status===403)throw new Error("This page origin is not allowed by the relay (403).");throw new Error("Relay rejected the event (HTTP "+response.status+").")}
  var result={};try{result=await response.json()}catch(_){}
  var delivered=Number(result.deliveredTo||0);
  logAction(type,label||type.replace(/_/g," ").toUpperCase(),delivered+" overlay client"+(delivered===1?"":"s")+" received the publish request");
  if(delivered===0)toast("Published to relay, but no overlay client is connected.");
  else toast("Transmission sent to "+delivered+" overlay client"+(delivered===1?"":"s")+".");
  return true;
 }catch(error){toast(error&&error.name==="AbortError"?"Publish timed out. Check relay health.":error.message||"Publish failed.");return false}
 finally{buttons.forEach(function(b){b.disabled=false})}
}
function gameData(){
 var seconds=Math.max(0,Math.min(3600,Number($("seconds").value)||0));
 return {title:$("game").value.toUpperCase(),subtitle:"AFTERDARK BROTHERHOOD",prompt:$("prompt").value.trim(),instructions:$("instructions").value.trim(),meta:$("detail").value.trim(),remainingSeconds:seconds,round:$("round").value.trim()||"ROUND 01",footer:"PLAY ALONG IN CHAT"};
}
function navigate(name){
 document.querySelectorAll(".nav [data-view]").forEach(function(b){b.classList.toggle("active",b.getAttribute("data-view")===name)});
 document.querySelectorAll(".view").forEach(function(v){v.classList.toggle("active",v.id==="view-"+name)});
 var active=document.querySelector('.nav [data-view="'+name+'"]');setText("crumbCurrent",active?active.textContent.trim().toUpperCase():name.toUpperCase());
 if(name==="connection")checkHealth(false);
 window.scrollTo({top:0,behavior:"smooth"});
}
document.querySelectorAll(".nav [data-view]").forEach(function(button){button.addEventListener("click",function(){navigate(button.getAttribute("data-view"))})});
document.querySelectorAll("[data-go]").forEach(function(button){button.addEventListener("click",function(){navigate(button.getAttribute("data-go"))})});
document.querySelectorAll("[data-action]").forEach(function(button){button.addEventListener("click",function(){
 var action=button.getAttribute("data-action");var data=gameData();
 if(action==="close"){send("game_end",{title:$("game").value.toUpperCase(),subtitle:"WINDOW CLOSED",prompt:"",footer:"THANK YOU FOR PLAYING",displayMs:2500},"CLOSED GAME CARD");return}
 if(action==="game_results"){data.statusLabel="ROUND RESULTS";data.remainingSeconds=null;data.results=[{name:"RESULTS",detail:$("detail").value.trim()||"Awaiting verified placements"}]}
 var label=action==="game_start"?"OPENED "+data.title:action==="game_update"?"UPDATED "+data.title:action==="game_results"?"PUBLISHED "+data.title+" RESULTS":"ENDED "+data.title;
 send(action,data,label);
})});
$("sendAlert").addEventListener("click",function(){
 var title=$("alertTitle").value.trim(),message=$("message").value.trim(),eyebrow=$("eyebrow").value.trim();
 if(!title){toast("Add a headline before sending.");return}
 send("notification",{eyebrow:eyebrow||"AFTERDARK TRANSMISSION",title:title,message:message,duration:Number($("duration").value)||6500},"BROADCAST ALERT: "+title);
});
$("clearAlert").addEventListener("click",function(){$("eyebrow").value="AFTERDARK TRANSMISSION";$("alertTitle").value="";$("message").value="";toast("Alert composer cleared.")});
document.querySelectorAll("[data-alert]").forEach(function(button){button.addEventListener("click",function(){
 var templates={
  welcome:["NEW ARRIVALS","WELCOME TO AFTERDARK","New faces, same questionable decisions."],
  game:["GAME TIME","THE ROUND IS OPEN","Get your guesses in while the window is live."],
  break:["BRB","QUICK BREAK","Stepping away for a minute. Don't burn the place down."],
  back:["TRANSMISSION RESUMED","WE'RE BACK","The night continues. Find your way back in."]
 };var t=templates[button.getAttribute("data-alert")];$("eyebrow").value=t[0];$("alertTitle").value=t[1];$("message").value=t[2];navigate("alerts");
})});
document.querySelectorAll("[data-template]").forEach(function(button){button.addEventListener("click",function(){
 var templates={
  code:{game:"Codebreaker",seconds:75,round:"ROUND 01",prompt:"Crack the hidden code before the timer runs out.",instructions:"Type !code followed by your four-digit guess.",detail:"One guess per round."},
  trivia:{game:"Couple Trivia",seconds:60,round:"QUESTION 01",prompt:"Drop the question here.",instructions:"Type !answer followed by your answer.",detail:"Keep it clean. First correct answer takes it."},
  caption:{game:"Caption Clash",seconds:90,round:"ENTRY OPEN",prompt:"Caption the moment. Make it count.",instructions:"Type !caption followed by your entry.",detail:"Keep entries short."},
  custom:{game:"Custom",seconds:75,round:"ROUND 01",prompt:"",instructions:"",detail:""}
 };var t=templates[button.getAttribute("data-template")];$("game").value=t.game;$("seconds").value=t.seconds;$("round").value=t.round;$("prompt").value=t.prompt;$("instructions").value=t.instructions;$("detail").value=t.detail;navigate("games");toast("Template loaded. Review before publishing.");
})});
document.querySelectorAll("[data-copy]").forEach(function(button){button.addEventListener("click",async function(){
 var value=button.getAttribute("data-copy");try{await navigator.clipboard.writeText(value);toast("Copied "+value)}catch(_){toast("Clipboard unavailable. Select the command text manually.")}
})});
$("testOverlay").addEventListener("click",function(){send("notification",{eyebrow:"SYSTEM CHECK",title:"AFTERDARK IS CONNECTED",message:"Control Room test transmission received.",duration:5000},"TEST TRANSMISSION")});
$("refreshHealth").addEventListener("click",function(){checkHealth(true)});
$("refreshDiag").addEventListener("click",function(){checkHealth(true)});
$("test").addEventListener("click",function(){checkHealth(true)});
$("save").addEventListener("click",function(){
 var relay=$("relay").value.trim().replace(/\/$/,""),token=$("token").value.trim();
 if(!/^https:\/\//i.test(relay)||!token){toast("Enter a valid HTTPS Worker URL and operator token.");return}
 localStorage.setItem("afterdark.relay",relay);localStorage.setItem("afterdark.eventToken",token);$("relay").value=relay;toast("Operator access saved on this device.");checkHealth(false);
});
$("forget").addEventListener("click",function(){localStorage.removeItem("afterdark.relay");localStorage.removeItem("afterdark.eventToken");$("token").value="";$("relay").value=DEFAULT_RELAY;toast("Saved operator access cleared from this browser.");});
$("relay").value=localStorage.getItem("afterdark.relay")||DEFAULT_RELAY;
$("token").value=localStorage.getItem("afterdark.eventToken")||"";

var previewTimer=null;
function previewEffect(name){
 var stage=$("effect-preview-stage");if(!stage)return;
 stage.className="effect-stage effect-preview fx-"+name;stage.hidden=false;stage.replaceChildren();
 var labels={glitch_out:"SIGNAL CORRUPTED",red_alert:"ROOM ALERT",static_hit:"SIGNAL INTERFERENCE",blackout:"",system_breach:"SYSTEM BREACH",smoke_bomb:"",coin_rain:"",confetti_chaos:"",spotlight:"",earthquake:"",degen_detected:"DEGEN DETECTED",applause:"MAKE SOME NOISE"};
 if(labels[name]){var node=document.createElement("div");node.className="fx-message";node.textContent=labels[name];stage.appendChild(node);}
 var intensity=Math.max(1,Math.min(3,Number($("effectIntensity").value)||2));
 if(name==="coin_rain"||name==="confetti_chaos"){
  var colors=["#f05ac8","#b8f45b","#f5e9ef","#e0bd64","#f16c78"];
  for(var i=0;i<intensity*8;i++){var p=document.createElement("span");p.className="fx-particle";p.style.left=(Math.random()*96)+"%";p.style.setProperty("--fx-x",(Math.random()*96)+"%");p.style.setProperty("--fx-delay",(Math.random()*.5)+"s");p.style.setProperty("--fx-rot",Math.floor(Math.random()*360)+"deg");p.style.setProperty("--fx-color",colors[i%colors.length]);p.style.setProperty("--fx-time","2s");p.textContent=name==="coin_rain"?"✦":"";stage.appendChild(p);}
 }
 clearTimeout(previewTimer);previewTimer=setTimeout(function(){stage.className="effect-stage effect-preview";stage.replaceChildren();},Math.max(1800,Number($("effectDuration").value)||3200));
}
document.querySelectorAll("[data-effect-preview]").forEach(function(button){button.addEventListener("click",function(){previewEffect(button.getAttribute("data-effect-preview"));});});
document.querySelectorAll("[data-effect]").forEach(function(button){button.addEventListener("click",function(){
 var name=button.getAttribute("data-effect");
 send("effect",{name:name,duration:Number($("effectDuration").value)||3200,intensity:Number($("effectIntensity").value)||2},"EFFECT: "+name.replace(/_/g," ").toUpperCase());
});});
$("clearEffectPreview").addEventListener("click",function(){clearTimeout(previewTimer);var stage=$("effect-preview-stage");stage.className="effect-stage effect-preview";stage.replaceChildren();toast("Local preview cleared.");});


var DEFAULT_POPUP_SETTINGS={events:{tip:{enabled:true,minTokens:1,duration:5500,style:"tiered"},viewer:{enabled:true,duration:6000},follow:{enabled:true,duration:5000},fanclub:{enabled:true},media:{enabled:true},other:{enabled:true}},intensity:2};
function popupSettingsFromForm(){
 return {events:{
  tip:{enabled:$("popupTipEnabled").value==="true",minTokens:Math.max(1,Math.min(100000,Number($("popupTipMin").value)||1)),duration:Number($("popupTipDuration").value)||5500,style:$("popupTipStyle").value},
  viewer:{enabled:$("popupViewerEnabled").value==="true",duration:Number($("popupViewerDuration").value)||6000},
  follow:{enabled:$("popupFollowEnabled").value==="true",duration:Number($("popupFollowDuration").value)||5000},
  fanclub:{enabled:$("popupFanclubEnabled").value==="true"},
  media:{enabled:$("popupMediaEnabled").value==="true"},
  other:{enabled:$("popupOtherEnabled").value==="true"}
 },intensity:Number($("popupIntensity").value)||2};
}
function fillPopupSettings(settings){
 settings=settings&&settings.events?settings:DEFAULT_POPUP_SETTINGS;
 var e=settings.events||{},tip=e.tip||{},viewer=e.viewer||{},follow=e.follow||{};
 $("popupTipEnabled").value=String(tip.enabled!==false);$("popupTipMin").value=tip.minTokens||1;$("popupTipDuration").value=String(tip.duration||5500);$("popupTipStyle").value=tip.style||"tiered";
 $("popupViewerEnabled").value=String(viewer.enabled!==false);$("popupViewerDuration").value=String(viewer.duration||6000);
 $("popupFollowEnabled").value=String(follow.enabled!==false);$("popupFollowDuration").value=String(follow.duration||5000);
 $("popupFanclubEnabled").value=String(!e.fanclub||e.fanclub.enabled!==false);$("popupMediaEnabled").value=String(!e.media||e.media.enabled!==false);$("popupOtherEnabled").value=String(!e.other||e.other.enabled!==false);
 $("popupIntensity").value=String(settings.intensity||2);
}
function previewPopup(){
 var style=$("popupTipStyle").value,box=$("popupPreview");box.className="popup-preview style-"+style;
 $("popupPreviewEyebrow").textContent="AFTERDARK / "+style.toUpperCase()+" REACTION";
 $("popupPreviewTitle").textContent=style==="minimal"?"SUPPORT RECEIVED":style==="spotlight"?"THE ROOM FEELS THAT.":"✦ A LEGENDARY TIP LANDED ✦";
 $("popupPreviewCopy").textContent="1,000 TOKENS · PREVIEW ONLY";
}
$("savePopupSettings").addEventListener("click",function(){var settings=popupSettingsFromForm();send("overlay_settings",settings,"SAVED AUTOMATIC POPUP SETTINGS").then(function(ok){if(ok)setText("designerStatus","SYNC REQUEST SENT");});});
$("resetPopupSettings").addEventListener("click",function(){fillPopupSettings(DEFAULT_POPUP_SETTINGS);previewPopup();toast("Default popup settings loaded. Save to sync them.");});
$("previewPopupSettings").addEventListener("click",previewPopup);
fillPopupSettings(DEFAULT_POPUP_SETTINGS);previewPopup();

function tick(){setText("clock",new Date().toLocaleTimeString([], {hour:"2-digit",minute:"2-digit",second:"2-digit"}))}
tick();setInterval(tick,1000);checkHealth(false);setInterval(function(){if(!document.hidden)checkHealth(false)},20000);
document.addEventListener("visibilitychange",function(){if(!document.hidden)checkHealth(false)});
})();