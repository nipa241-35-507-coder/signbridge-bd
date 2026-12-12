const RENDER={},INIT={};
const IC={login:'🔐',dashboard:'📊',live:'🎥',tts:'🔊','text-to-sign':'🤟',assistant:'💬',education:'🎓',healthcare:'🏥',daily:'🛍️',learning:'📚',history:'🕘',profile:'⚙️'};
const B=(l,a,b)=>l==='bn'?a:b;
try{const s=localStorage.getItem('fs');if(s)document.documentElement.style.setProperty('--fs',s);if(localStorage.getItem('hc'))document.documentElement.dataset.hc=1}catch(e){}
const STATUS={
login:['ডেমো · ব্যাকএন্ড সংযুক্ত নয়','Demo · backend not connected',0],
dashboard:['ডেমো · ব্যাকএন্ড সংযুক্ত নয়','Demo · backend not connected',0],
live:['ক্যামেরা কাজ করে · অনুবাদ মডেল নেই','Camera works · no model yet',0],
tts:['কাজ করছে','Working',1],
'text-to-sign':['সাইন ভিডিও এখনো নেই','No sign videos yet',0],
assistant:['কাজ করছে · সংরক্ষণ হয় না','Working · not saved',1],
education:['কাজ করছে · সংরক্ষণ হয় না','Working · not saved',1],
healthcare:['কাজ করছে','Working',1],
daily:['কাজ করছে','Working',1],
learning:['ডেমো · সাইন ভিডিও নেই','Demo · no sign videos',0],
history:['ডেমো · ব্যাকএন্ড সংযুক্ত নয়','Demo · backend not connected',0],
profile:['আংশিক কাজ করছে','Partly working',1]};
function badge(k){const s=STATUS[k];return s?'<span class="badge'+(s[2]?' ok':'')+'">'+(lang==='bn'?s[0]:s[1])+'</span>':''}
function speak(x){const s=window.speechSynthesis;if(!s||!x.trim())return;s.cancel();const u=new SpeechSynthesisUtterance(x);u.lang='bn-BD';const v=s.getVoices().find(v=>v.lang.toLowerCase().startsWith('bn'));if(v)u.voice=v;s.speak(u)}
const F=(l,a,b,t)=>'<label>'+B(l,a,b)+'<input type="'+(t||'text')+'" required></label>';
const cards=(l,list)=>'<div class="grid">'+list.map(p=>{const s=STATUS[p[0]];return '<a class="card" href="'+p[0]+'.html"><span class="ic">'+(IC[p[0]]||'')+'</span><b>'+p[l==='bn'?1:2]+'</b>'+p[l==='bn'?3:4]+(s?'<small>'+(l==='bn'?s[0]:s[1])+'</small>':'')+'</a>'}).join('')+'</div>';

RENDER.index=l=>'<section class="hero"><h2>'+B(l,'ইশারা ও কথার মাঝে সেতু','A bridge between signing and speaking')+'</h2><p>'+B(l,'বাংলা ইশারা ভাষা ব্যবহারকারী ও অন্যদের দৈনন্দিন যোগাযোগ সহজ করার প্ল্যাটফর্ম। শুরুতে ছোট, সৎ ও কাজ-করা ফিচার দিয়ে।','A platform for everyday communication between Bangla Sign Language users and everyone else. Starting small, honest and working.')+'</p><div class="row"><a class="btn" href="live.html">'+B(l,'লাইভ অনুবাদ','Live translation')+'</a><a class="btn ghost" href="learning.html">'+B(l,'সাইন শিখুন','Learn signs')+'</a></div></section>'+cards(l,PAGES.slice(1));

RENDER.login=l=>'<div class="cols"><form class="panel" data-f><h2>'+B(l,'লগইন','Login')+'</h2>'+F(l,'ইমেইল','Email','email')+F(l,'পাসওয়ার্ড','Password','password')+'<button>'+B(l,'লগইন করুন','Sign in')+'</button></form><form class="panel" data-f><h2>'+B(l,'নতুন অ্যাকাউন্ট','Register')+'</h2>'+F(l,'নাম','Name')+F(l,'ইমেইল','Email','email')+F(l,'পাসওয়ার্ড','Password','password')+'<button>'+B(l,'অ্যাকাউন্ট খুলুন','Create account')+'</button></form></div><p id="fm" class="note" role="status"></p>';
INIT.login=()=>document.querySelectorAll('[data-f]').forEach(f=>f.onsubmit=e=>{e.preventDefault();document.getElementById('fm').textContent=B(lang,'ব্যাকএন্ড এখনো সংযুক্ত নয়, তাই কিছু সংরক্ষণ হয়নি।','Backend is not connected yet, so nothing was saved.')});

RENDER.dashboard=l=>'<h2>'+B(l,'দ্রুত শুরু','Quick start')+'</h2>'+cards(l,PAGES.filter(p=>['live','assistant','tts','learning'].includes(p[0])))+'<h2>'+B(l,'সাম্প্রতিক কার্যক্রম','Recent activity')+'</h2><p class="note">'+B(l,'এখনো কোনো কার্যক্রম নেই। ব্যাকএন্ড যুক্ত হলে এখানে দেখা যাবে।','No activity yet. It will appear here once the backend is connected.')+'</p>';

RENDER.live=l=>'<div class="cols"><div><video id="cam" autoplay playsinline muted></video><div class="row"><button id="cs">'+B(l,'ক্যামেরা চালু','Start camera')+'</button><button id="cx">'+B(l,'বন্ধ করুন','Stop')+'</button></div><p id="cm" role="status"></p></div><div class="panel"><h2>'+B(l,'চেনা শব্দ','Recognised sign')+'</h2><p class="big">—</p><p>'+B(l,'আত্মবিশ্বাস','Confidence')+': —</p><p class="note">'+B(l,'অনুবাদ মডেল এখনো যুক্ত হয়নি, তাই কোনো অনুমান দেখানো হচ্ছে না। অনিশ্চিত হলে সিস্টেম ব্যবহারকারীকে আবার করতে বা নিশ্চিত করতে বলবে।','The translation model is not connected yet, so no guesses are shown. When unsure, the system will ask you to repeat or confirm.')+'</p></div></div>';
INIT.live=()=>{let st;const v=document.getElementById('cam'),m=document.getElementById('cm');
document.getElementById('cs').onclick=async()=>{try{st=await navigator.mediaDevices.getUserMedia({video:true});v.srcObject=st;m.textContent=''}catch(e){m.textContent=B(lang,'ক্যামেরা চালু করা যায়নি। ব্রাউজারে অনুমতি দিন।','Could not start the camera. Allow camera access in the browser.')}};
document.getElementById('cx').onclick=()=>{st&&st.getTracks().forEach(t=>t.stop());v.srcObject=null}};

const VOCAB=[];
RENDER['text-to-sign']=l=>'<label for="ts">'+B(l,'বাংলা বাক্য লিখুন','Type a Bangla sentence')+'</label><textarea id="ts" lang="bn"></textarea><div class="row"><button id="tb">'+B(l,'সাইন খুঁজুন','Find signs')+'</button></div><div id="tr" role="status"></div><p class="note">'+B(l,'এখনো কোনো সাইন ভিডিও যোগ হয়নি, তাই সব শব্দ "সমর্থিত নয়" দেখাবে।','No sign videos are added yet, so every word shows as "not supported".')+'</p>';
INIT['text-to-sign']=()=>document.getElementById('tb').onclick=()=>{document.getElementById('tr').innerHTML=document.getElementById('ts').value.trim().split(/\s+/).filter(Boolean).map(w=>'<span class="chip'+(VOCAB.includes(w)?'':' no')+'">'+w+(VOCAB.includes(w)?'':' · '+B(lang,'সমর্থিত নয়','not supported'))+'</span>').join('')};

RENDER.assistant=l=>'<div class="panel"><div id="log" aria-live="polite"></div><label for="mt">'+B(l,'বার্তা','Message')+'</label><textarea id="mt" lang="bn"></textarea><div class="row"><button data-s="a" aria-pressed="true">'+B(l,'ইশারা ব্যবহারকারী','Sign user')+'</button><button data-s="b" aria-pressed="false">'+B(l,'অন্যজন','Other person')+'</button><button id="ms">'+B(l,'পাঠান','Send')+'</button></div></div><p class="note">'+B(l,'বার্তা শুধু এই পেজে থাকে; পেজ বন্ধ করলে মুছে যায়।','Messages stay on this page only and are cleared when you leave.')+'</p>';
INIT.assistant=()=>{const L=document.getElementById('log'),t=document.getElementById('mt');let side='a';
document.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{side=b.dataset.s;document.querySelectorAll('[data-s]').forEach(x=>x.setAttribute('aria-pressed',x===b))});
document.getElementById('ms').onclick=()=>{const x=t.value.trim();if(!x)return;const d=document.createElement('div');d.className='msg '+side;const p=document.createElement('p');p.textContent=x;const b=document.createElement('button');b.textContent=B(lang,'নিশ্চিত করুন','Confirm');b.onclick=()=>{b.textContent='✓';b.disabled=true};d.append(p,b);L.append(d);t.value=''}};

const phrasePage=(l,cats,note)=>'<p class="note">'+note+'</p><div id="show" class="show" aria-live="polite"></div>'+cats.map(c=>'<h2>'+B(l,c[0],c[1])+'</h2><div class="row">'+c[2].map(p=>'<button class="ph" data-p="'+p+'">'+p+'</button>').join('')+'</div>').join('');
const phraseInit=()=>{const sh=document.getElementById('show');document.querySelectorAll('.ph').forEach(b=>b.onclick=()=>{const p=b.dataset.p;sh.innerHTML='<p class="bigtxt">'+p+'</p><div class="row"><button id="hs">'+B(lang,'শুনুন','Hear')+'</button><button id="hc">'+B(lang,'নিশ্চিত করুন','Confirm')+'</button></div><p id="hm"></p>';document.getElementById('hs').onclick=()=>speak(p);document.getElementById('hc').onclick=()=>{document.getElementById('hm').textContent=B(lang,'✓ নিশ্চিত করা হয়েছে।','✓ Confirmed.')}})};
RENDER.healthcare=l=>phrasePage(l,[
['লক্ষণ','Symptoms',['আমার জ্বর আছে।','আমার মাথা ব্যথা করছে।','আমার পেটে ব্যথা।','আমার শ্বাস নিতে কষ্ট হচ্ছে।','আমার বমি বমি লাগছে।']],
['অ্যাপয়েন্টমেন্ট','Appointments',['আমি ডাক্তার দেখাতে চাই।','আমার অ্যাপয়েন্টমেন্ট কখন?','আমি রিপোর্ট নিতে এসেছি।']],
['সাধারণ অনুরোধ','General requests',['দয়া করে লিখে দিন।','আবার বলুন, আমি বুঝতে পারিনি।','আমার একজন সাইন দোভাষী দরকার।','আমি ওষুধ কীভাবে খাব?']]],
B(l,'বাক্য বেছে নিন, দুই পক্ষ বড় লেখায় দেখে নিশ্চিত করুন। এটি যাচাইকৃত চিকিৎসা তথ্য নয়; গুরুত্বপূর্ণ বিষয় সবসময় চিকিৎসকের সাথে নিশ্চিত করুন।','Pick a phrase and let both sides confirm it on screen. This is not verified medical information; always confirm important matters with a clinician.'));
INIT.healthcare=phraseInit;
RENDER.daily=l=>phrasePage(l,[
['কেনাকাটা','Shopping',['এটার দাম কত?','আমি এটা নিতে চাই।','আরেকটু কম দামে হবে?']],
['ব্যাংক','Banking',['আমি টাকা জমা দিতে চাই।','আমি অ্যাকাউন্ট ব্যালেন্স জানতে চাই।']],
['যাতায়াত','Transportation',['এই বাসটি কোথায় যাবে?','ভাড়া কত?','আমি এখানে নামব।']],
['জরুরি সাহায্য','Emergency help',['আমার সাহায্য দরকার!','দয়া করে অ্যাম্বুলেন্স ডাকুন।','আমি শুনতে পাই না।']],
['কর্মক্ষেত্র','Workplace',['দয়া করে লিখে দিন।','আমার একটি প্রশ্ন আছে।']],
['পরিবার ও সামাজিক','Family & social',['আপনি কেমন আছেন?','ধন্যবাদ।','আমি পরে কথা বলব।']],
['সরকারি সেবা','Public services',['আমি একটি ফর্ম জমা দিতে এসেছি।','আমি কোন লাইনে দাঁড়াব?']]],
B(l,'বাক্য বেছে নিন, বড় লেখায় দেখান বা কণ্ঠে শোনান।','Pick a phrase, show it in large text or play it aloud.'));
INIT.daily=phraseInit;

RENDER.education=l=>'<div class="panel"><label for="en">'+B(l,'ক্লাসের নোট','Class note')+'</label><textarea id="en" lang="bn"></textarea><div class="row"><button id="ea">'+B(l,'নোট যোগ করুন','Add note')+'</button></div><ul id="nl"></ul></div><p class="note">'+B(l,'নোট শুধু এই পেজে থাকে; সংরক্ষণ ব্যাকএন্ড যুক্ত হলে আসবে। ইশারা থেকে লেখা পেতে লাইভ সাইন অনুবাদ লাগবে, যা এখনো তৈরি হয়নি।','Notes stay on this page only; saving comes with the backend. Sign-to-text in class needs Live Sign Translation, which is not built yet.')+'</p>';
INIT.education=()=>document.getElementById('ea').onclick=()=>{const t=document.getElementById('en'),x=t.value.trim();if(!x)return;const li=document.createElement('li');li.textContent=x;document.getElementById('nl').append(li);t.value=''};

RENDER.learning=l=>'<div class="grid">'+[['শুভেচ্ছা','Greetings'],['পরিবার','Family'],['সংখ্যা','Numbers'],['খাবার','Food'],['স্বাস্থ্য','Health'],['যাতায়াত','Transport']].map(c=>'<div class="card"><b>'+B(l,c[0],c[1])+'</b><small>'+B(l,'সাইন ভিডিও এখনো যোগ হয়নি','Sign videos not added yet')+'</small></div>').join('')+'</div><p class="note">'+B(l,'ভিডিও ও ওয়েবক্যামে অনুশীলন পরের ধাপে আসবে।','Videos and webcam practice come in a later step.')+'</p>';

RENDER.history=l=>'<label for="hq">'+B(l,'কথোপকথন খুঁজুন','Search conversations')+'</label><input id="hq" type="search" disabled><div class="row"><button disabled>'+B(l,'এক্সপোর্ট','Export')+'</button><button disabled>'+B(l,'সব মুছুন','Delete all')+'</button></div><p class="note">'+B(l,'এখনো কোনো সংরক্ষিত কথোপকথন নেই। আপনার অনুমতি ছাড়া কিছু সংরক্ষণ হবে না।','No saved conversations yet. Nothing will be saved without your permission.')+'</p>';

RENDER.profile=l=>'<div class="panel"><h2>'+B(l,'লেখার আকার','Text size')+'</h2><div class="row"><button data-fs="18px">'+B(l,'সাধারণ','Normal')+'</button><button data-fs="22px">'+B(l,'বড়','Large')+'</button><button data-fs="26px">'+B(l,'অনেক বড়','Extra large')+'</button></div><label><input type="checkbox" id="hc">'+B(l,'উচ্চ কনট্রাস্ট','High contrast')+'</label></div><p class="note">'+B(l,'নাম, ইমেইল ও গোপনীয়তার সেটিংস ব্যাকএন্ড যুক্ত হলে আসবে।','Name, email and privacy settings come with the backend.')+'</p>';
INIT.profile=()=>{document.querySelectorAll('[data-fs]').forEach(b=>b.onclick=()=>{document.documentElement.style.setProperty('--fs',b.dataset.fs);try{localStorage.setItem('fs',b.dataset.fs)}catch(e){}});
const h=document.getElementById('hc');h.checked=!!document.documentElement.dataset.hc;h.onchange=()=>{if(h.checked)document.documentElement.dataset.hc=1;else delete document.documentElement.dataset.hc;try{h.checked?localStorage.setItem('hc','1'):localStorage.removeItem('hc')}catch(e){}}};
