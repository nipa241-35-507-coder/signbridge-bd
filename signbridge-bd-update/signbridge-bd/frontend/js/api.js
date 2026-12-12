const tok=()=>{try{return localStorage.getItem('tok')}catch(e){return null}};
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
async function api(path,method,body){
const h={'Content-Type':'application/json'};if(tok())h.Authorization='Bearer '+tok();
let r;try{r=await fetch('/api'+path,{method:method||'GET',headers:h,body:body?JSON.stringify(body):undefined})}catch(e){throw new Error(B(lang,'সার্ভার চালু নেই। backend চালিয়ে http://127.0.0.1:8000 দিয়ে খুলুন।','Server is not running. Start the backend and open http://127.0.0.1:8000.'))}
const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.detail||r.status);return d}
['login','dashboard','history','profile'].forEach(k=>STATUS[k]=['কাজ করছে (সার্ভার লাগে)','Working (needs server)',1]);
STATUS.assistant=['কাজ করছে · অনুমতি দিলে সংরক্ষণ','Working · saved if you allow',1];
STATUS.education=STATUS.assistant;

INIT.login=()=>{const m=document.getElementById('fm');document.querySelectorAll('[data-f]').forEach((f,i)=>f.onsubmit=async e=>{e.preventDefault();const v=[...f.querySelectorAll('input')].map(x=>x.value);
try{const d=await api(i?'/register':'/login','POST',i?{name:v[0],email:v[1],password:v[2]}:{email:v[0],password:v[1]});localStorage.setItem('tok',d.token);location.href='dashboard.html'}catch(x){m.textContent=x.message}})};

const dashQuick=RENDER.dashboard;
RENDER.dashboard=l=>'<div id="ds"></div>'+dashQuick(l);
INIT.dashboard=async()=>{const d=document.getElementById('ds');
try{const u=await api('/me'),s=await api('/stats');d.innerHTML='<div class="panel"><h2>'+B(lang,'স্বাগতম, ','Welcome, ')+esc(u.name)+'</h2><p>'+B(lang,'যোগাযোগ নিশ্চিতকরণ হার','Communication confirmation rate')+'</p><p class="big">'+s.rate+'%</p><p>'+B(lang,'মোট কথোপকথন','Chat messages')+': '+s.total+' · '+B(lang,'নিশ্চিত','confirmed')+': '+s.confirmed+'</p></div>'}
catch(e){d.innerHTML='<p class="note">'+B(lang,'আপনার তথ্য দেখতে ','To see your data, ')+'<a href="login.html">'+B(lang,'লগইন করুন','log in')+'</a>. ('+esc(e.message)+')</p>'}};

const saveNote=(x,kind)=>tok()?api('/messages','POST',{kind,side:'a',text:x}).then(r=>r.id).catch(()=>null):Promise.resolve(null);
// প্রতিটি বার্তার নিজস্ব উত্তর। একই ধরনের বার্তা আবার এলে পরের উত্তরটি আসে।
// সাইন ভিডিও রাখুন: frontend/signs/<নাম>-<নম্বর>.mp4 (যেমন signs/problem-1.mp4)
const REPLIES=[
['help',/সাহায্য|অ্যাম্বুলেন্স|বিপদ|\b(help|ambulance)\b/i,['আপনার কী রকম সাহায্য দরকার? জরুরি হলে ৯৯৯ নম্বরে যোগাযোগ করুন।','আমি আছি। কী হয়েছে বলুন। বিপদ হলে এখনই আশেপাশের কাউকে দেখান।']],
['problem',/সমস্যা|অসুস্থ|ব্যথা|জ্বর|বমি|শ্বাস|\b(problem|sick|pain|fever)\b/i,['আপনার কী রকম সমস্যা হচ্ছে?','কখন থেকে এই সমস্যা হচ্ছে?','আপনি কি ডাক্তার দেখাতে চান?']],
['hello',/আসসালামু|সালাম|হ্যালো|হাই(?![\u0980-\u09FF])|\b(hi|hello|salam)\b/i,['হ্যালো! কীভাবে সাহায্য করতে পারি?','হ্যালো! বলুন, কী জানতে চান?']],
['how',/কেমন আছ|how are you/i,['আমি ভালো আছি। আপনি কেমন আছেন?','ভালো আছি, ধন্যবাদ। আপনার দিন কেমন যাচ্ছে?']],
['thanks',/ধন্যবাদ|\b(thanks|thank you)\b/i,['আপনাকে স্বাগতম।','সাহায্য করতে পেরে ভালো লাগল।']],
['price',/দাম|কত টাকা|ভাড়া|\b(price|fare)\b/i,['একটু অপেক্ষা করুন, দাম লিখে জানাচ্ছি।','আপনি কোনটার দাম জানতে চান?']],
['other',/(?:)/,['আপনার কী রকম সমস্যা হচ্ছে?','বুঝেছি। আরেকটু বিস্তারিত বলবেন?','আচ্ছা। আর কিছু বলতে চান?','আপনার কী ধরনের সাহায্য লাগবে?']]];

INIT.assistant=()=>{const L=document.getElementById('log'),t=document.getElementById('mt');let side='a';const used={};
const autoReply=x=>{const r=REPLIES.find(r=>r[1].test(x)),n=used[r[0]]||0,k=n%r[2].length;used[r[0]]=n+1;return{text:r[2][k],video:'signs/'+r[0]+'-'+(k+1)+'.mp4'}};
document.querySelector('.note').textContent=B(lang,'উত্তরগুলো সহজ নিয়মভিত্তিক স্বয়ংক্রিয় উত্তর। লগইন করে প্রোফাইলে অনুমতি দিলে আপনার বার্তা সংরক্ষণ হয় (স্বয়ংক্রিয় উত্তর নয়)।','Replies are simple rule-based auto replies. Your messages are saved only if you are logged in and allow saving in Profile (auto replies are not).');
document.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{side=b.dataset.s;document.querySelectorAll('[data-s]').forEach(x=>x.setAttribute('aria-pressed',x===b))});
document.getElementById('ms').onclick=()=>{const x=t.value.trim();if(!x)return;t.value='';
const pair=document.createElement('div'),d=document.createElement('div');d.className='msg '+side;
const p=document.createElement('p');p.textContent=x;const b=document.createElement('button');b.textContent=B(lang,'নিশ্চিত করুন','Confirm');
d.append(p,b);pair.append(d);L.append(pair);
const saved=saveNote(x,'chat');
b.onclick=async()=>{b.disabled=true;const id=await saved;if(id)try{await api('/messages/'+id+'/confirm','PUT')}catch(e){}b.textContent='✓'};
const other=side==='a'?'b':'a';
setTimeout(()=>{const r=document.createElement('div');r.className='msg '+other;const q=document.createElement('p');const a=autoReply(x);q.textContent=a.text;
const v=document.createElement('video');v.src=a.video;v.autoplay=v.loop=v.muted=v.playsInline=v.controls=true;v.style.maxWidth='260px';
v.onerror=()=>{const n=document.createElement('small');n.textContent=B(lang,'সাইন ভিডিও এখনো যোগ হয়নি: ','Sign video not added yet: ')+a.video;v.replaceWith(n)};const s=document.createElement('small');s.textContent=B(lang,'স্বয়ংক্রিয় উত্তর','Auto reply');r.append(v,q,s);pair.append(r)},600)}};

INIT.education=()=>{document.querySelector('.note').textContent=B(lang,'লগইন করে প্রোফাইলে অনুমতি দিলে নোট সংরক্ষণ হয়। ইশারা থেকে লেখা পেতে লাইভ সাইন অনুবাদ লাগবে, যা এখনো তৈরি হয়নি।','Notes are saved only if you are logged in and allowed saving. Sign-to-text in class needs Live Sign Translation, which is not built yet.');
document.getElementById('ea').onclick=async()=>{const t=document.getElementById('en'),x=t.value.trim();if(!x)return;await saveNote(x,'note');const li=document.createElement('li');li.textContent=x;document.getElementById('nl').append(li);t.value=''}};

RENDER.history=l=>'<label for="hq">'+B(l,'কথোপকথন খুঁজুন','Search conversations')+'</label><input id="hq" type="search"><div class="row"><button id="hx">'+B(l,'এক্সপোর্ট','Export')+'</button><button id="hd">'+B(l,'সব মুছুন','Delete all')+'</button></div><div id="hl"></div>';
INIT.history=()=>{const q=document.getElementById('hq'),L=document.getElementById('hl');
const load=async()=>{try{const r=await api('/messages?q='+encodeURIComponent(q.value));L.innerHTML=r.length?r.map(m=>'<div class="msg '+esc(m.side)+'"><p>'+esc(m.text)+'</p><small>'+esc(m.created)+' · '+(m.kind==='note'?B(lang,'নোট','Note'):B(lang,'কথোপকথন','Chat'))+' · '+(m.confirmed?'✓ '+B(lang,'নিশ্চিত','Confirmed'):B(lang,'অনিশ্চিত','Unconfirmed'))+'</small></div>').join(''):'<p class="note">'+B(lang,'কোনো সংরক্ষিত বার্তা নেই। প্রোফাইলে সংরক্ষণের অনুমতি দিলে এখানে দেখা যাবে।','Nothing saved yet. Allow saving in Profile and it will show here.')+'</p>'}catch(e){L.innerHTML='<p class="note">'+esc(e.message)+' <a href="login.html">'+B(lang,'লগইন','Log in')+'</a></p>'}};
q.oninput=load;
document.getElementById('hx').onclick=()=>api('/export').then(r=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(r,null,2)],{type:'application/json'}));a.download='signbridge-history.json';a.click()}).catch(e=>L.textContent=e.message);
document.getElementById('hd').onclick=()=>{if(window.confirm(B(lang,'সব সংরক্ষিত বার্তা মুছে যাবে। নিশ্চিত?','Delete all saved messages?')))api('/messages','DELETE').then(load).catch(e=>L.textContent=e.message)};
load()};

const profR=RENDER.profile,profI=INIT.profile;
RENDER.profile=l=>'<div id="acc"></div>'+profR(l);
INIT.profile=async()=>{profI();const a=document.getElementById('acc');
try{const u=await api('/me');a.innerHTML='<div class="panel"><h2>'+esc(u.name)+'</h2><p>'+esc(u.email)+'</p><label><input type="checkbox" id="sv"'+(u.save_history?' checked':'')+'>'+B(lang,'আমার কথোপকথন ও নোট সংরক্ষণের অনুমতি দিচ্ছি','I allow saving my conversations and notes')+'</label><button id="lo">'+B(lang,'লগআউট','Log out')+'</button></div>';
document.getElementById('sv').onchange=e=>api('/settings','PUT',{save_history:e.target.checked});
document.getElementById('lo').onclick=async()=>{try{await api('/logout','POST')}catch(x){}localStorage.removeItem('tok');location.href='login.html'}}
catch(e){a.innerHTML='<p class="note">'+B(lang,'অ্যাকাউন্ট দেখতে ','To see your account, ')+'<a href="login.html">'+B(lang,'লগইন করুন','log in')+'</a>. ('+esc(e.message)+')</p>'}};
