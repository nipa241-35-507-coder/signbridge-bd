// [ফাইল, বাংলা নাম, English name, বাংলা বর্ণনা, English description]
const PAGES=[
['index','হোম','Home','SignBridge BD-তে স্বাগতম। নিচের যেকোনো অংশে যান।','Welcome to SignBridge BD. Pick a section below.'],
['login','লগইন ও নিবন্ধন','Login & Register','অ্যাকাউন্ট খুলুন বা লগইন করুন।','Create an account or sign in.'],
['dashboard','ড্যাশবোর্ড','Dashboard','আপনার সব কাজ এক জায়গায়।','All your activity in one place.'],
['live','লাইভ সাইন অনুবাদ','Live Sign Translation','ক্যামেরায় ইশারা দেখান, বাংলা লেখা পান।','Sign to the camera and get Bangla text.'],
['tts','টেক্সট-টু-স্পিচ','Text to Speech','বাংলা লেখা টাইপ করুন, কণ্ঠে শুনুন।','Type Bangla text and hear it spoken.'],
['text-to-sign','টেক্সট-টু-সাইন','Text to Sign','বাংলা বাক্য লিখে সাইনের ভিডিও দেখুন।','Type a sentence and see matching signs.'],
['assistant','যোগাযোগ সহকারী','Communication Assistant','বধির ও শ্রবণসক্ষম ব্যবহারকারীর সঙ্গে একসাথে কথোপকথন।','One conversation for signers and non-signers.'],
['education','শিক্ষা মোড','Education Mode','ক্লাসের যোগাযোগ ও নোট।','Classroom communication and notes.'],
['healthcare','স্বাস্থ্যসেবা মোড','Healthcare Mode','হাসপাতালের জরুরি ও সাধারণ বাক্য।','Common hospital phrases.'],
['daily','দৈনন্দিন সহায়তা','Daily Life Assistance','কেনাকাটা, ব্যাংক, যাতায়াত, জরুরি সাহায্য ও আরও।','Shopping, banking, transport, emergency and more.'],
['learning','সাইন শেখা','Sign Language Learning','ক্যাটাগরি ধরে বাংলা সাইন শিখুন ও অনুশীলন করুন।','Learn and practise Bangla signs by category.'],
['history','কথোপকথনের ইতিহাস','Conversation History','সংরক্ষিত কথোপকথন খুঁজুন, মুছুন বা এক্সপোর্ট করুন।','Search, delete or export saved conversations.'],
['profile','প্রোফাইল ও সেটিংস','Profile & Settings','ভাষা, গোপনীয়তা ও অ্যাকাউন্ট।','Language, privacy and account.']
];
const WORKING=['index','tts'];
const T={
bn:{planned:'এখনো তৈরি হয়নি',working:'কাজ করছে',skip:'মূল অংশে যান',menu:'মেনু',lang:'English',
soon:'এই পেজটি এখন শুধু কাঠামো। আসল ফিচার পরের ধাপে যোগ হবে।',
foot:'SignBridge BD · কোনো ভুয়া অনুবাদ নেই। যা এখনো কাজ করে না, তা স্পষ্ট লেখা থাকবে।'},
en:{planned:'Not built yet',working:'Working',skip:'Skip to content',menu:'Menu',lang:'বাংলা',
soon:'This page is only a layout for now. Its real feature comes in a later step.',
foot:'SignBridge BD · No fake translation. Anything not working yet is clearly labelled.'}
};
let lang='bn';
try{lang=localStorage.getItem('lang')||'bn'}catch(e){}
const key=document.body.dataset.page;
function render(){
const t=T[lang],i=lang==='bn'?1:2,d=i+2,cur=PAGES.find(p=>p[0]===key),ok=WORKING.includes(key);
document.documentElement.lang=lang;
document.title=cur[i]+' | SignBridge BD';
document.getElementById('site-header').innerHTML='<a class="skip" href="#main">'+t.skip+'</a><div class="bar"><a class="brand" href="index.html"><span class="logo">🤟</span>SignBridge BD</a><button id="menu" aria-expanded="false" aria-controls="nav">'+t.menu+'</button><button id="lang">'+t.lang+'</button></div><nav id="nav" aria-label="Main">'+PAGES.map(p=>'<a href="'+p[0]+'.html"'+(p[0]===key?' aria-current="page"':'')+'>'+p[i]+'</a>').join('')+'</nav>';
document.getElementById('head').innerHTML='<h1>'+cur[i]+'</h1><p class="lead">'+cur[d]+'</p>'+badge(key);
const c=document.getElementById('content');
if(RENDER[key]){c.innerHTML=RENDER[key](lang);INIT[key]&&INIT[key]()}else if(!ok)c.innerHTML='<p class="note">'+t.soon+'</p>';
document.getElementById('site-footer').textContent=t.foot;
document.querySelectorAll('[data-bn]').forEach(e=>{e.textContent=e.dataset[lang]});
}
document.addEventListener('click',e=>{
if(e.target.id==='lang'){lang=lang==='bn'?'en':'bn';try{localStorage.setItem('lang',lang)}catch(x){}render()}
if(e.target.id==='menu'){const o=document.getElementById('nav').classList.toggle('open');e.target.setAttribute('aria-expanded',o)}
});
render();
