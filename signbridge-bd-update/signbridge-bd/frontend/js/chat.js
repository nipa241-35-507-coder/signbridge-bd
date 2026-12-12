// ইশারা-কথোপকথন: প্রতি বার্তায় ঠিক একটি উত্তর। ইমোজি কার্ডগুলো ডেমো, আসল বাংলা ইশারা ভাষা নয়।
const EM={'আমার':'👤','আপনার':'👉','জ্বর':'🤒','ব্যথা':'🤕','মাথা':'🙆','পেট':'🤰','কাশি':'😷','শ্বাসকষ্ট':'😮‍💨','ডাক্তার':'🩺','ওষুধ':'💊','হাসপাতাল':'🏥','জরুরি':'🚨','কত':'🔢','ডিগ্রি':'🌡️','দিন':'📅','হ্যাঁ':'👍','না':'👎','কী':'❓','কোন':'❓','দরকার':'☝️','দাম':'💰','টাকা':'💵','কিনতে চাই':'🛒','জামা':'👕','খাবার':'🍚','সাইজ':'📏','রং':'🎨','কয়টা':'🔢','ক্লাস':'🏫','পড়া':'📖','বুঝিনি':'🤷','প্রশ্ন':'🙋','পরীক্ষা':'📝','বিষয়':'📚','আবার':'🔁','সাহায্য':'🆘','যাব':'🚌','কোথায়':'📍','ব্যাংক':'🏦','ধন্যবাদ':'🙏','হ্যালো':'👋','বড়':'🔼','ছোট':'🔽','লাল':'🔴','নীল':'🔵','১':'1️⃣','২':'2️⃣','৩':'3️⃣','৯৯':'🔢','১০০':'💯','১০২':'🔢','১০৪':'🔢'};
const MODES={
hospital:['হাসপাতাল','Hospital','আমার জ্বর ব্যথা মাথা পেট কাশি শ্বাসকষ্ট ওষুধ ৯৯ ১০০ ১০২ ১০৪ ১ ২ ৩ দিন হ্যাঁ না'],
shop:['শপিং','Shopping','আমার কিনতে_চাই জামা খাবার দাম কত ছোট বড় লাল নীল ১ ২ ৩ হ্যাঁ না ধন্যবাদ'],
edu:['শিক্ষা প্রতিষ্ঠান','Education','আমার ক্লাস পড়া পরীক্ষা প্রশ্ন বুঝিনি আবার বিষয় দরকার হ্যাঁ না ধন্যবাদ'],
daily:['দৈনন্দিন','Daily life','হ্যালো আমার সাহায্য দরকার যাব কোথায় ব্যাংক টাকা হ্যাঁ না ধন্যবাদ']};
// [মোড, শুরুর শব্দ, পরপর প্রশ্ন]
const FLOWS=[
['hospital',/জ্বর/,['আপনার জ্বর কত ডিগ্রি?','কত দিন ধরে জ্বর?','কাশি বা শ্বাসকষ্ট আছে?','ডাক্তার দেখান। আর কোন সাহায্য দরকার?']],
['hospital',/ব্যথা/,['কোথায় ব্যথা?','কত দিন ধরে ব্যথা?','কোন ওষুধ খেয়েছেন?','ডাক্তার দেখান। আর কোন সাহায্য দরকার?']],
['hospital',/(?:)/,['আপনার কী সমস্যা?','কত দিন ধরে সমস্যা?','ডাক্তার দেখান। আর কোন সাহায্য দরকার?']],
['shop',/দাম/,['কোন জিনিসের দাম?','কয়টা দরকার?','কিনতে চাই? হ্যাঁ না?','ধন্যবাদ। আর কী দরকার?']],
['shop',/(?:)/,['আপনার কী কিনতে চাই?','কোন সাইজ? ছোট বড়?','কোন রং? লাল নীল?','কয়টা দরকার?','ধন্যবাদ। আর কী দরকার?']],
['edu',/বুঝিনি|পড়া/,['কোন বিষয় বুঝিনি?','আবার বোঝানো দরকার? হ্যাঁ না?','আর কোন প্রশ্ন?','ধন্যবাদ।']],
['edu',/পরীক্ষা/,['কোন বিষয় পরীক্ষা?','পরীক্ষা কোন দিন?','আর কোন প্রশ্ন?','ধন্যবাদ।']],
['edu',/(?:)/,['আপনার কী প্রশ্ন?','কোন বিষয়?','আর কোন সাহায্য দরকার?','ধন্যবাদ।']],
['daily',/যাব/,['আপনার কোথায় যাব?','টাকা কত দরকার?','আর কোন সাহায্য দরকার?','ধন্যবাদ।']],
['daily',/(?:)/,['আপনার কী সাহায্য দরকার?','কোথায় দরকার?','আর কোন সাহায্য দরকার?','ধন্যবাদ।']]];
const num=x=>Number((x.replace(/[০-৯]/g,d=>'০১২৩৪৫৬৭৮৯'.indexOf(d)).match(/\d+(\.\d+)?/)||[0])[0]);
// state = {flow, step}; একটি বার্তা → একটি উত্তর
function nextReply(state,mode,x){
if(mode==='hospital'&&/অ্যাম্বুলেন্স|বুকে|শ্বাস/.test(x)&&!/না|নেই/.test(x))return'জরুরি! এখনই ডাক্তার দরকার। ৯৯৯';
const own=FLOWS.filter(f=>f[0]===mode),hit=own.slice(0,-1).find(f=>f[1].test(x));
if(!state.flow||state.flow[0]!==mode||state.step>=state.flow[2].length||(hit&&hit!==state.flow&&state.flow===own[own.length-1])){state.flow=hit||own[own.length-1];state.step=0}
const q=state.flow[2][state.step++];
return state.step===2&&state.flow[1].source==='জ্বর'&&num(x)>=103&&num(x)<115?'জ্বর বেশি, এখনই ডাক্তার দেখান। কত দিন ধরে জ্বর?':q}
const card=w=>{const e=document.createElement('span');e.className='sg';const i=document.createElement('i');i.textContent=EM[w]||(w==='কিনতে'?'🛒':'🤟');const t=document.createElement('small');t.textContent=w;e.append(i,t);return e};
const words=x=>x.replace(/[।?!,.]/g,' ').split(/\s+/).filter(Boolean);
function signs(x){const d=document.createElement('div');d.className='sgs';words(x).forEach(w=>d.append(card(w)));return d}
function play(d){[...d.children].forEach((c,i)=>{setTimeout(()=>c.classList.add('on'),i*500);setTimeout(()=>c.classList.remove('on'),i*500+450)})}
const chatUI=(l,modes)=>'<div class="panel" id="chat"><div class="row">'+modes.map(m=>'<button data-m="'+m+'">'+B(l,MODES[m][0],MODES[m][1])+'</button>').join('')+'</div><div id="cl" aria-live="polite"></div><label for="ct">'+B(l,'আপনার ইশারা (কার্ডে চাপুন বা লিখুন)','Your signs (tap cards or type)')+'</label><input id="ct" lang="bn"><div id="cw" class="sgs"></div><div class="row"><button id="cg">'+B(l,'পাঠান','Send')+'</button><button id="cr">'+B(l,'নতুন কথোপকথন','New chat')+'</button></div><p><small>'+B(l,'ইমোজি কার্ডগুলো ডেমো ইশারা, আসল বাংলা ইশারা ভাষা নয়।','Emoji cards are demo signs, not real Bangla Sign Language.')+'</small></p></div>';
function chatInit(modes){
const g=id=>document.getElementById(id),L=g('cl'),t=g('ct'),state={};let mode=modes[0],busy=false,round=0;
const pick=m=>{mode=m;state.flow=null;document.querySelectorAll('[data-m]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m===m));
g('cw').replaceChildren(...MODES[m][2].split(' ').map(w=>{w=w.replace('_',' ');const b=document.createElement('button');b.className='sgb';b.append(card(w));b.onclick=()=>t.value=(t.value+' '+w).trim();return b}))};
document.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>pick(b.dataset.m));
g('cr').onclick=()=>{round++;busy=false;state.flow=null;L.replaceChildren();t.value=''};
const send=()=>{const x=t.value.trim();if(!x||busy)return;busy=true;t.value='';const r=round;
const me=document.createElement('div');me.className='msg b';const ok=document.createElement('button');ok.textContent=B(lang,'নিশ্চিত করুন','Confirm');me.append(signs(x),ok);L.append(me);
const saved=saveNote(x,'chat');ok.onclick=async()=>{ok.disabled=true;const id=await saved;if(id)try{await api('/messages/'+id+'/confirm','PUT')}catch(e){}ok.textContent='✓'};
const answer=nextReply(state,mode,x);
setTimeout(()=>{if(r!==round)return;const d=document.createElement('div');d.className='msg a';const s=signs(answer),again=document.createElement('button');again.textContent=B(lang,'▶ ইশারায় আবার দেখুন','▶ Replay signs');again.onclick=()=>play(s);
const det=document.createElement('details'),sm=document.createElement('summary'),p=document.createElement('p');sm.textContent=B(lang,'লেখা দেখুন','Show text');p.textContent=answer;det.append(sm,p);d.append(s,again,det);L.append(d);play(s);busy=false},500)};
g('cg').onclick=send;t.onkeydown=e=>{if(e.key==='Enter')send()};pick(mode)}

const eduR=RENDER.education,eduI=INIT.education;
RENDER.assistant=l=>chatUI(l,['hospital','shop','edu','daily']);INIT.assistant=()=>chatInit(['hospital','shop','edu','daily']);
RENDER.healthcare=l=>chatUI(l,['hospital']);INIT.healthcare=()=>chatInit(['hospital']);
RENDER.daily=l=>chatUI(l,['shop','daily']);INIT.daily=()=>chatInit(['shop','daily']);
RENDER.education=l=>eduR(l)+chatUI(l,['edu']);INIT.education=()=>{eduI();chatInit(['edu'])};
