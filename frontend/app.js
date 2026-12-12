import { buildSign, buildRecorded, paint, animate } from "./hand.js?v=16";
import { HandLandmarker, FilesetResolver } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs";

/* ============ settings ============ */
const T = 24, HAND = 65, FEAT = 130, WIN_MS = 1000;      // window = last 1 second of hand motion
const CFG = { CONFIRM: 2, COOLDOWN: 600, STEP: 250, MIN_FRAMES: 10, REPEAT_MS: 2500, PINCH: 0.38, FIST_HOLD: 1000 };
const NUM = { "এক": 1, "দুই": 2, "তিন": 3, "চার": 4, "পাঁচ": 5, "ছয়": 6, "সাত": 7, "আট": 8, "নয়": 9, "দশ": 10 };
const ESSENTIAL = ["এক","দুই","তিন","চার","পাঁচ","ছয়","সাত","আট","হ্যাঁ","না","অর্ডার","পাঠান","মুছুন","ফিরে যান","ঠিক আছে",
  "ধন্যবাদ","সাহায্য","আমি","দরকার","ডাক্তার","জ্বর","ব্যথা","শিক্ষক","বুঝিনি","আবার বলুন","বুঝেছি","খাবার","পানি","হাসপাতাল"];

/* ============ helpers ============ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const bn = (n) => String(n).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[d]);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let sayWarned = false;
function notice(msg) {
  let n = document.getElementById("notice");
  if (!n) { n = document.createElement("div"); n.id = "notice"; n.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#0F1F3D;color:#fff;padding:12px 18px;border-radius:14px;max-width:min(560px,92vw);z-index:99;font-size:16px;line-height:1.5"; document.body.appendChild(n); }
  n.textContent = msg; n.hidden = false; clearTimeout(n._t); n._t = setTimeout(() => (n.hidden = true), 9000);
}
const say = (t) => {
  try {
    if (!("speechSynthesis" in window)) { notice("এই ব্রাউজারে কথা বলার সুবিধা নেই। Microsoft Edge বা Chrome ব্যবহার করুন।"); return; }
    speechSynthesis.cancel(); speechSynthesis.resume();
    const u = new SpeechSynthesisUtterance(t), vs = speechSynthesis.getVoices();
    const v = vs.find((x) => /^bn/i.test(x.lang)) || vs.find((x) => /bangla|bengali|বাংলা/i.test(x.name));
    if (v) { u.voice = v; u.lang = v.lang; }
    else { u.lang = "bn-BD"; if (!sayWarned) { sayWarned = true; notice("এই কম্পিউটারে বাংলা ভয়েস পাওয়া যায়নি। Microsoft Edge-এ খুলে চেষ্টা করুন, অথবা Windows Settings → Time & language → Speech থেকে বাংলা ভয়েস যোগ করুন।"); } }
    u.onerror = (ev) => { if (ev.error && !["canceled", "interrupted"].includes(ev.error)) notice("পড়ে শোনানো যায়নি: " + ev.error); };
    speechSynthesis.speak(u);
  } catch (err) { notice("পড়ে শোনানো যায়নি।"); }
};
try { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices(); } catch {}
const beep = () => { try { const a = new AudioContext(), o = a.createOscillator(); o.frequency.value = 880; o.connect(a.destination); o.start(); setTimeout(() => { o.stop(); a.close(); }, 180); } catch {} };

const S = {
  token: localStorage.getItem("sb_token") || "", user: null, onWord: null, cleanup: null,
  mode: "sign", buf: [], rec: null, busy: false, cool: 0, pending: { label: "", n: 0 }, lastPred: 0,
  words: [], sentence: "", tray: false, cam: false, fistSince: 0, pinch: false, cx: 0, cy: 0, stats: {}, hasModel: false,
};

async function api(path, o = {}) {
  const r = await fetch("/api" + path, { method: o.method || "GET", headers: { "Content-Type": "application/json", "X-Token": S.token }, body: o.body ? JSON.stringify(o.body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && !o.noAuth) { logout(); throw new Error("লগইন করুন"); }
  if (!r.ok) throw new Error(j.detail || "কিছু একটা ভুল হয়েছে");
  return j;
}
function logout() { S.token = ""; S.user = null; localStorage.removeItem("sb_token"); location.hash = "#/login"; }

/* ============ features (same maths as the training windows) ============ */
function frameFeat(res) {
  const f = new Float32Array(FEAT);
  if (!res.landmarks.length) return { f, present: false };
  res.landmarks.forEach((lm, i) => {
    const slot = res.handedness[i][0].categoryName === "Left" ? 0 : 1, o = slot * HAND, w = lm[0];
    const s = Math.hypot(lm[9].x - w.x, lm[9].y - w.y, lm[9].z - w.z) || 1e-6;
    for (let k = 0; k < 21; k++) { f[o + k * 3] = (lm[k].x - w.x) / s; f[o + k * 3 + 1] = (lm[k].y - w.y) / s; f[o + k * 3 + 2] = (lm[k].z - w.z) / s; }
    f[o + 63] = w.x; f[o + 64] = w.y;
  });
  return { f, present: true };
}
function resample(frames, t = T) {
  const n = frames.length, out = [];
  for (let i = 0; i < t; i++) {
    const p = n === 1 ? 0 : i * (n - 1) / (t - 1), a = Math.floor(p), b = Math.min(a + 1, n - 1), w = p - a;
    for (let j = 0; j < FEAT; j++) out.push(Math.round((frames[a][j] * (1 - w) + frames[b][j] * w) * 1e4) / 1e4);
  }
  return out;                                              // flat: T*FEAT numbers
}
const present = (w) => w.filter((x) => x.present).length;

/* ============ recognition loop ============ */
async function refreshStats() {
  try { S.stats = await api("/stats"); S.hasModel = Object.keys(S.stats).length > 1; } catch {}
  const h = $("#modeHint");
  h.textContent = S.hasModel ? "দুই হাত মুঠো করে ১ সেকেন্ড ধরলে ইশারা/পয়েন্টার মোড বদলায়।" : "এখনো কোনো ইশারা শেখানো হয়নি — ওপরের ‘প্রশিক্ষণ’ মেনুতে গিয়ে আগে শব্দ রেকর্ড করুন।";
}
function showSeen(word, top) {
  const w = $("#seenWord"); w.textContent = word; w.classList.remove("fresh"); void w.offsetWidth; w.classList.add("fresh");
  $("#seenTop").innerHTML = (top || []).map((t) => `<span>${esc(t.label)} ${bn(Math.round(t.score * 100))}%</span>`).join("");
}
/* ---- শব্দ জমিয়ে বাক্য: ইশারা করলে শব্দ পাশাপাশি যোগ হয়, ইশারা বা বোতাম দিয়ে মোছা যায় ---- */
const wlabel = (w) => String(w).split(" / ")[0].trim();
const joinWords = (ws) => ws.map(wlabel).join(", ");
let composeSeq = 0;
S.lines = [];
function renderLines() {
  const box = $("#tLines"); if (!box) return;
  box.innerHTML = S.lines.map((t, i) => `<div class="line"><b>${bn(i + 1)}.</b> <span>${esc(t)}</span><button class="lx gz" data-li="${i}" title="এই লাইন মুছুন">×</button></div>`).join("");
}
// দাড়ি: এখনকার শব্দগুলো একটা লাইন হয়ে জমা থাকে, তারপর নতুন শব্দ নতুন লাইনে
function endLine() {
  if (!S.words.length) return;
  let t = (S.sentence || joinWords(S.words)).trim();
  if (!/[।?!]$/.test(t)) t += "।";
  S.lines.push(t); S.words = []; renderWords(); renderLines();
}
function renderWords() {
  const chips = S.words.map((w, i) => `<button class="wc gz" data-wi="${i}" title="এই শব্দ মুছুন">${esc(w)} ×</button>`).join("");
  $$(".wchips").forEach((e) => (e.innerHTML = chips));
  if (!S.words.length) { S.sentence = ""; $$(".sentence").forEach((e) => (e.textContent = "ইশারা করুন…")); return; }
  S.sentence = joinWords(S.words); $$(".sentence").forEach((e) => (e.textContent = S.sentence));   // ইশারা করা সব শব্দ হুবহু
}
const addWord = (w) => { S.words.push(w); renderWords(); };
const undoWord = () => { if (!S.words.length && S.lines.length) { S.lines.pop(); renderLines(); return; } S.words.pop(); renderWords(); };
const removeWordAt = (i) => { S.words.splice(i, 1); renderWords(); };
const clearWords = () => { S.words = []; S.lines = []; renderWords(); renderLines(); };
const sayWords = () => { const all = [...S.lines, ...(S.words.length ? [S.sentence || joinWords(S.words)] : [])].join(" "); if (all) say(all); };
document.addEventListener("click", (e) => { const b = e.target.closest("[data-wi]"); if (b) removeWordAt(+b.dataset.wi); const l = e.target.closest("[data-li]"); if (l) { S.lines.splice(+l.dataset.li, 1); renderLines(); } });
$("#tDot").onclick = endLine; $("#tUndo").onclick = undoWord; $("#tClr").onclick = clearWords; $("#tSay").onclick = sayWords;

function accepted(word, top) {
  showSeen(word, top);
  if (word === "ফিরে যান" && location.hash !== "#/") { history.back(); return; }
  if (S.onWord?.(word) === true) return;          // পেজ নিজে কাজে লাগিয়েছে (যেমন নম্বর = সেবা খোলা)
  if (!S.tray) return;
  // বাকি সব শব্দ বাক্যে পাশাপাশি যোগ হবে
  if (word === "মুছুন") { if (S.words.length) undoWord(); }          // শেষ শব্দটি মুছবে
  else if (word === "না" && S.words.length) clearWords();             // "না" = সব মুছে নতুন করে
  else if (word === "পাঠান") { endLine(); sayWords(); }                              // হোমে "পাঠান" = পড়ে শোনাও
  else addWord(word);
}
function signStep(res, now) {
  const { f, present: p } = frameFeat(res);
  if (!p) S.gap = true;
  S.buf.push({ f, present: p, t: now }); while (S.buf.length && now - S.buf[0].t > WIN_MS + 200) S.buf.shift();
  if (S.rec) { S.rec.frames.push({ f, present: p, t: now }); return; }
  if (S.busy || now < S.cool || now - S.lastPred < CFG.STEP || !S.hasModel) return;
  const w = S.buf.filter((x) => now - x.t <= WIN_MS);
  if (present(w) < CFG.MIN_FRAMES) { S.pending = { label: "", n: 0 }; return; }
  S.lastPred = now; S.busy = true;
  api("/predict", { method: "POST", body: { vec: resample(w.map((x) => x.f)) } }).then((r) => {
    S.busy = false; if (S.mode !== "sign" || !r.label) return;
    if (!r.ok) { S.pending = { label: "", n: 0 }; return; }
    S.pending = S.pending.label === r.label ? { label: r.label, n: S.pending.n + 1 } : { label: r.label, n: 1 };
    if (S.pending.n >= CFG.CONFIRM) {
      S.pending = { label: "", n: 0 }; S.buf = []; const t = performance.now();
      // একই ইশারা হাত না নামিয়ে ধরে রাখলে বারবার যোগ হবে না; পরের শব্দের ইশারা সঙ্গে সঙ্গে ধরবে
      if (r.label === S.lastLabel && !S.gap && t - S.lastAt < CFG.REPEAT_MS) { S.cool = t + 400; }
      else { S.cool = t + CFG.COOLDOWN; S.lastLabel = r.label; S.lastAt = t; S.gap = false; accepted(r.label, r.top); }
    }
  }).catch(() => { S.busy = false; });
}

/* ============ camera ============ */
const video = $("#video"), cv = $("#overlay"), g = cv.getContext("2d");
let landmarker, lastT = -1;
async function startCam() {
  const msg = $("#stageMsg"), p = msg.querySelector("p");
  try {
    p.textContent = "মডেল লোড হচ্ছে…"; $("#startBtn").hidden = true;
    video.srcObject = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720, facingMode: "user" }, audio: false });
    await video.play(); cv.width = video.videoWidth; cv.height = video.videoHeight;
    const fs = await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
    const mk = (delegate) => HandLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task", delegate }, runningMode: "VIDEO", numHands: 2 });
    try { landmarker = await mk("GPU"); } catch { landmarker = await mk("CPU"); }
    S.cam = true; msg.hidden = true; loop();
  } catch (e) { p.textContent = "ক্যামেরা বা মডেল চালু হয়নি: " + (e.message || e) + " — ক্যামেরার অনুমতি ও ইন্টারনেট দেখুন।"; $("#startBtn").hidden = false; }
}
$("#startBtn").onclick = startCam;

const isFist = (lm) => [[8, 6], [12, 10], [16, 14], [20, 18]].every(([t, p]) => Math.hypot(lm[t].x - lm[0].x, lm[t].y - lm[0].y) < Math.hypot(lm[p].x - lm[0].x, lm[p].y - lm[0].y));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function draw(res) {
  g.clearRect(0, 0, cv.width, cv.height); g.lineWidth = 3; g.strokeStyle = "rgba(95,211,154,.9)"; g.fillStyle = "#F2495A";
  for (const lm of res.landmarks) {
    for (const c of HandLandmarker.HAND_CONNECTIONS) { g.beginPath(); g.moveTo(lm[c.start].x * cv.width, lm[c.start].y * cv.height); g.lineTo(lm[c.end].x * cv.width, lm[c.end].y * cv.height); g.stroke(); }
    for (const p of lm) { g.beginPath(); g.arc(p.x * cv.width, p.y * cv.height, 4, 0, 7); g.fill(); }
  }
}
function pointer(res) {
  const cur = $("#cursor");
  if (!res.landmarks.length) { cur.hidden = true; S.pinch = false; return; }
  cur.hidden = false;
  const lm = res.landmarks[0], nx = Math.min(1, Math.max(0, (lm[8].x - 0.15) / 0.7)), ny = Math.min(1, Math.max(0, (lm[8].y - 0.1) / 0.7));
  S.cx += ((1 - nx) * innerWidth - S.cx) * 0.35; S.cy += (ny * innerHeight - S.cy) * 0.35;
  cur.style.left = S.cx + "px"; cur.style.top = S.cy + "px";
  const el = document.elementFromPoint(S.cx, S.cy)?.closest(".gz");
  $$(".gz.hover").forEach((x) => x !== el && x.classList.remove("hover")); el?.classList.add("hover");
  const pinch = dist(lm[4], lm[8]) / (dist(lm[0], lm[9]) || 1) < CFG.PINCH;
  cur.classList.toggle("pinch", pinch);
  if (pinch && !S.pinch && el) el.click();
  S.pinch = pinch;
}
function setMode(m) {
  S.mode = m; S.buf = []; const c = $("#chipMode");
  c.textContent = m === "sign" ? "ইশারা মোড" : "পয়েন্টার মোড"; c.className = "chip " + (m === "sign" ? "ok" : "ptr");
  $("#modeBtn").textContent = m === "sign" ? "পয়েন্টার মোডে যান" : "ইশারা মোডে ফিরুন";
  $("#cursor").hidden = m !== "pointer"; say(m === "sign" ? "ইশারা মোড" : "পয়েন্টার মোড");
}
$("#modeBtn").onclick = () => setMode(S.mode === "sign" ? "pointer" : "sign");
function loop() {
  requestAnimationFrame(loop);
  if (video.currentTime === lastT) return; lastT = video.currentTime;
  const now = performance.now(), res = landmarker.detectForVideo(video, now), n = res.landmarks.length;
  draw(res);
  $("#live").classList.toggle("on", n > 0); $("#liveText").textContent = n ? `${bn(n)}টি হাত দেখা যাচ্ছে` : "হাত দেখা যাচ্ছে না";
  if (n === 2 && res.landmarks.every(isFist)) { S.fistSince ||= now; if (now - S.fistSince > CFG.FIST_HOLD) { S.fistSince = 0; S.cool = now + 1500; setMode(S.mode === "sign" ? "pointer" : "sign"); } } else S.fistSince = 0;
  if (S.mode === "pointer") pointer(res); else signStep(res, now);
}

/* ============ top bar + router ============ */
function renderTop() {
  const u = S.user, h = location.hash || "#/";
  const links = !u ? [] : u.role === "provider" ? [["#/inbox", "ইনবক্স"]] : [["#/", "হোম"], ["#/food", "খাবার"], ["#/edu", "শিক্ষা"], ["#/shop", "শপিং"], ["#/health", "স্বাস্থ্য"], ["#/live", "অনুবাদ"], ["#/train", "প্রশিক্ষণ"]];
  $("#top").innerHTML = `<a class="brand" href="#/"><span class="sun"></span><b>সাইনব্রিজ বিডি</b></a>
    <nav class="nav">${links.map(([href, t]) => `<a class="gz ${(href === "#/" ? h === "#/" : h.startsWith(href)) ? "on" : ""}" href="${href}">${t}</a>`).join("")}</nav>
    ${u ? `<div class="who"><span>${esc(u.name)}</span><button class="btn gz" id="logoutBtn">বের হন</button></div>` : ""}`;
  $("#logoutBtn")?.addEventListener("click", logout);
}
async function route() {
  MOTION = {}; MISS = new Set();
  S.cleanup?.(); S.cleanup = null; S.onWord = null; S.tray = false; S.words = []; renderWords(); renderLines(); $("#tray").hidden = true;
  const h = location.hash || "#/";
  if (!S.user && S.token) { try { S.user = await api("/me", { noAuth: true }); } catch { S.token = ""; localStorage.removeItem("sb_token"); } }
  if (!S.user && h !== "#/login") { location.hash = "#/login"; return; }
  if (S.user && h === "#/login") { location.hash = S.user.role === "provider" ? "#/inbox" : "#/"; return; }
  if (S.user?.role === "provider" && h !== "#/inbox") { location.hash = "#/inbox"; return; }
  document.body.dataset.site = (h.match(/^#\/(food|edu|health|shop)/) || [])[1] || "home";
  document.body.classList.toggle("nocam", !S.user || S.user.role === "provider");
  renderTop();
  const v = $("#view"); let m;
  v.onclick = v.onkeydown = v.oninput = null;
  try {
    if (h === "#/login") viewLogin(v);
    else if (h === "#/inbox") await viewInbox(v);
    else if (h === "#/live") viewLive(v);
    else if (h === "#/train") await viewTrain(v);
    else if ((m = h.match(/^#\/join\/(food|edu|health|shop)$/))) viewJoin(v, m[1]);
    else if ((m = h.match(/^#\/(food|edu|health|shop)$/))) await viewList(v, m[1]);
    else if ((m = h.match(/^#\/(food|shop)\/(\w+)$/))) await viewRestaurant(v, m[2], m[1]);
    else if ((m = h.match(/^#\/(edu|health)\/(\w+)$/))) await viewChat(v, m[1], m[2]);
    else viewHome(v);
  } catch (e) { v.innerHTML = `<h1>ত্রুটি</h1><p class="err">${esc(e.message)}</p>`; }
  if (S.user?.role === "user") refreshStats();
}
addEventListener("hashchange", route);

/* ============ login ============ */
function viewLogin(v) {
  let mode = "login";
  v.innerHTML = `<div class="login"><div class="hero"><div class="sunbig"></div><h1>ইশারায় বলুন,<br>বাংলায় পৌঁছান</h1>
    <p>খাবার অর্ডার, ক্লাসে শিক্ষকের সঙ্গে কথা, হাসপাতালে যোগাযোগ — সব ক্যামেরার সামনে হাতের ইশারায়।</p></div>
    <div class="card"><div class="tabs2"><button class="on" data-m="login">লগইন</button><button data-m="register">নতুন অ্যাকাউন্ট</button></div>
    <div class="field" id="fName" hidden><label>আপনার নাম</label><input class="inp" id="name" autocomplete="name"></div>
    <div class="field"><label>ইউজারনেম</label><input class="inp" id="un" autocomplete="username"></div>
    <div class="field"><label>পাসওয়ার্ড</label><div class="pwrow"><input class="inp pwmask" id="pw" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"><button type="button" id="eye">দেখান</button></div><div class="warn" id="pwWarn" hidden>বাংলা কিবোর্ড চালু আছে মনে হচ্ছে। ইংরেজি লেআউটে যেতে Alt+Shift চাপুন।</div></div>
    <button class="btn primary big" id="go" style="width:100%">লগইন করুন</button><div class="err" id="err"></div>
    <div class="demos"><button type="button" data-u="demo" data-p="demo123">ডেমো ব্যবহারকারী</button><button type="button" data-u="rest1" data-p="provider123">রেস্টুরেন্ট</button><button type="button" data-u="teach1" data-p="provider123">শিক্ষক</button><button type="button" data-u="hosp1" data-p="provider123">হাসপাতাল</button></div><p class="lock">🔒 পাসওয়ার্ড এনক্রিপ্ট করে রাখা হয়। এগুলো শুধু পরীক্ষার অ্যাকাউন্ট।</p></div></div>`;
  $$(".tabs2 button", v).forEach((b) => b.onclick = () => {
    mode = b.dataset.m; $$(".tabs2 button", v).forEach((x) => x.classList.toggle("on", x === b));
    $("#fName").hidden = mode === "login"; $("#go").textContent = mode === "login" ? "লগইন করুন" : "অ্যাকাউন্ট খুলুন"; $("#err").textContent = "";
  });
  const submit = async () => {
    try {
      const body = { username: $("#un").value, password: $("#pw").value };
      if (mode === "register") body.name = $("#name").value;
      const r = await api(mode === "login" ? "/login" : "/register", { method: "POST", body, noAuth: true });
      S.token = r.token; S.user = r.user; localStorage.setItem("sb_token", r.token);
      location.hash = r.user.role === "provider" ? "#/inbox" : "#/";
    } catch (e) { $("#err").textContent = e.message; }
  };
  $("#eye").onclick = () => { const p = $("#pw"), s = p.classList.contains("pwmask"); p.classList.toggle("pwmask", !s); $("#eye").textContent = s ? "লুকান" : "দেখান"; p.focus(); };
  $("#pw").oninput = () => { $("#pwWarn").hidden = !/[^\x00-\x7F]/.test($("#pw").value); };
  $$(".demos button", v).forEach((b) => b.onclick = () => { $("#un").value = b.dataset.u; $("#pw").value = b.dataset.p; $("#pwWarn").hidden = true; mode = "login"; submit(); });
  $("#go").onclick = submit; $("#pw").addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); });
}

/* ============ home + lists ============ */
function viewHome(v) {
  v.innerHTML = `<h1>আসসালামু আলাইকুম, ${esc(S.user.name)}</h1>
    <p class="sub">ক্যামেরা চালু করে ইশারা করুন। “এক”, “দুই”, “তিন” ইশারা করলে সেই সেবা খুলবে। হাতে ক্লিক করতে পয়েন্টার মোড ব্যবহার করুন।</p>
    <div class="svcs">
      <a class="svc gz" href="#/food"><span class="num">১</span><h3>খাবার অর্ডার</h3><p>রেস্টুরেন্ট বেছে ইশারায় অর্ডার পাঠান</p></a>
      <a class="svc gz" href="#/edu"><span class="num">২</span><h3>শিক্ষা</h3><p>শিক্ষকের সঙ্গে ইশারায় কথা বলুন</p></a>
      <a class="svc gz" href="#/health"><span class="num">৩</span><h3>স্বাস্থ্যসেবা</h3><p>হাসপাতাল বেছে বার্তা পাঠান</p></a>
    </div><h2>আরও</h2>
    <div class="svcs"><a class="svc small gz" href="#/shop"><h3>শপিং</h3></a><a class="svc small gz" href="#/live"><h3>লাইভ অনুবাদ</h3></a><a class="svc small gz" href="#/train"><h3>ইশারা প্রশিক্ষণ</h3></a>
      <a class="sos gz" href="tel:999"><b>৯৯৯</b><span>জরুরি সেবা</span></a></div>`;
  S.onWord = (w) => {
    const n = NUM[w];
    const d = n === 1 || w === "খাবার" ? "food" : n === 2 || ["শিক্ষক", "শিক্ষা", "ক্লাস", "পড়া"].includes(w) ? "edu" : n === 3 || ["ডাক্তার", "হাসপাতাল", "অসুস্থ"].includes(w) ? "health" : null;
    if (d) { location.hash = "#/" + d; return true; }
  };
  S.tray = true; $("#tray").hidden = false; renderWords();
}
const LISTS = {
  shop: { type: "shop", title: "দোকান বেছে নিন", sub: "ইশারায় নম্বর দেখান, দোকানের জিনিস কিনুন।" },
  food: { type: "restaurant", title: "রেস্টুরেন্ট বেছে নিন", sub: "ইশারায় নম্বর দেখান (যেমন “এক”) বা ক্লিক করুন।" },
  edu: { type: "teacher", title: "শিক্ষক বেছে নিন", sub: "যার সঙ্গে কথা বলতে চান তাঁর নম্বর ইশারা করুন।" },
  health: { type: "hospital", title: "হাসপাতাল বেছে নিন", sub: "নম্বর ইশারা করলে ওই হাসপাতালের সঙ্গে চ্যাট খুলবে। হাসপাতালের ফোন নম্বরও দেখানো আছে।" },
};
const LBL = { addr: "ঠিকানা", hours: "সময়", extra: "অতিরিক্ত", inst: "প্রতিষ্ঠান", edu: "শিক্ষাগত যোগ্যতা", exp: "অভিজ্ঞতা", sub: "বিষয়", time: "ক্লাসের সময়", dept: "বিভাগ", doc: "চিকিৎসক", beds: "শয্যা" };
const docList = (p) => (p.info.docs || []).length ? `<h2>চিকিৎসক (${bn(p.info.docs.length)} জন) — সিরিয়াল চাইতে ক্লিক করুন</h2><div class="docs">${p.info.docs.map((d) => `<button class="doc gz" data-t="${esc(d.name + " (" + d.spec + ") এর সিরিয়াল চাই।")}"><b>${esc(d.name)}</b><span>${esc(d.spec)}</span><small>${esc(d.days)} · ${esc(d.time)} · ফি ${bn(d.fee)} টাকা</small></button>`).join("")}</div>` : "";
const infoGrid = (i = {}) => `<div class="info">${Object.keys(LBL).filter((k) => typeof i[k] === "string" && i[k] && i[k] !== "—").map((k) => `<div><small>${LBL[k]}</small><b>${esc(i[k])}</b></div>`).join("")}</div>`;
const F = (k, l, ph = "", ta = false) => ({ k, l, ph, ta });
const JOIN = {
  health: { type: "hospital", btn: "আপনার হাসপাতাল/ক্লিনিক যুক্ত করুন", fields: [F("name", "হাসপাতালের নাম"), F("subtitle", "ধরন (যেমন: চক্ষু হাসপাতাল)"), F("phone", "ফোন নম্বর"), F("addr", "ঠিকানা"), F("hours", "খোলার সময়"), F("dept", "বিভাগসমূহ"), F("lines", "ডাক্তার (প্রতি লাইনে: নাম, বিভাগ, দিন, সময়, ফি)", "রফিক হোসেন, মেডিসিন, শনি–মঙ্গল, সকাল ১০টা – দুপুর ১টা, ৫০০", true)] },
  shop: { type: "shop", btn: "আপনার শোরুম/দোকান যুক্ত করুন", fields: [F("name", "দোকানের নাম"), F("subtitle", "ধরন (যেমন: পোশাক)"), F("phone", "ফোন নম্বর"), F("addr", "ঠিকানা"), F("hours", "খোলার সময়"), F("lines", "পণ্য (প্রতি লাইনে: নাম, দাম)", "শার্ট, 750", true)] },
  food: { type: "restaurant", btn: "আপনার রেস্টুরেন্ট যুক্ত করুন", fields: [F("name", "রেস্টুরেন্টের নাম"), F("subtitle", "ধরন (যেমন: বিরিয়ানি)"), F("phone", "ফোন নম্বর"), F("addr", "ঠিকানা"), F("hours", "খোলার সময়"), F("extra", "ডেলিভারি সময়"), F("lines", "মেনু (প্রতি লাইনে: নাম, দাম)", "কাচ্চি, 250", true)] },
  edu: { type: "teacher", btn: "শিক্ষক/প্রতিষ্ঠান হিসেবে যুক্ত হোন", fields: [F("name", "শিক্ষকের নাম"), F("inst", "প্রতিষ্ঠানের নাম"), F("sub", "বিষয়"), F("edu", "শিক্ষাগত যোগ্যতা"), F("exp", "অভিজ্ঞতা"), F("time", "ক্লাসের সময়"), F("phone", "ফোন নম্বর"), F("addr", "ঠিকানা")] },
};
function viewJoin(v, base) {
  const J = JOIN[base]; if (!J) { location.hash = "#/"; return; }
  v.innerHTML = `<a class="btn gz" href="#/${base}">← ফিরে যান</a><h1 style="margin-top:14px">${J.btn}</h1><p class="sub">তথ্য দিলে আপনি তালিকায় যুক্ত হবেন এবং নিজের ইউজারনেম-পাসওয়ার্ড দিয়ে ইনবক্সে বার্তা ও অর্ডার দেখতে পারবেন।</p>
  <div class="card joinf">${J.fields.map((f) => `<label>${f.l}${f.ta ? `<textarea class="inp" id="j_${f.k}" rows="5" placeholder="${esc(f.ph)}"></textarea>` : `<input class="inp" id="j_${f.k}" placeholder="${esc(f.ph)}">`}</label>`).join("")}
  <label>লগইন ইউজারনেম (ইংরেজি)<input class="inp" id="j_username" autocomplete="off"></label><label>পাসওয়ার্ড (৬+ অক্ষর)<input class="inp" id="j_password" type="password" autocomplete="new-password"></label>
  <p class="err" id="jerr"></p><button class="btn primary big" id="jgo">যুক্ত করুন</button></div>`;
  $("#jgo").onclick = async () => {
    const body = { type: J.type }; [...J.fields.map((f) => f.k), "username", "password"].forEach((k) => body[k] = $("#j_" + k).value);
    try { const r = await api("/join", { method: "POST", body }); say("যুক্ত হয়েছে"); alert("সফল! আপনার লগইন ইউজারনেম: " + body.username); location.hash = `#/${base}`; }
    catch (e) { $("#jerr").textContent = e.message; }
  };
}
async function viewList(v, base) {
  const c = LISTS[base], list = await api("/providers?type=" + c.type);
  v.innerHTML = `<h1>${c.title}</h1><p class="sub">${c.sub}</p><div class="plist">${list.map((p, i) => `<a class="prov gz" href="#/${base}/${p.id}"><span class="num">${bn(i + 1)}</span>
    <div><h3>${esc(p.name)}</h3><span class="muted">${esc(p.subtitle)}</span><span class="meta">${esc(p.info.inst || p.info.addr || "")}${p.info.docs ? " · চিকিৎসক " + bn(p.info.docs.length) + " জন" : ""}</span></div>${base !== "edu" ? `<span class="tel">${esc(p.phone)}</span>` : ""}</a>`).join("")}</div>
    <a class="btn gz addnew" href="#/join/${base}">＋ ${JOIN[base].btn}</a>
    ${base === "health" ? `<p class="hint" style="margin-top:14px">প্রদর্শিত হাসপাতালগুলো ডেমো। জাতীয় জরুরি সেবা ৯৯৯, স্বাস্থ্য বাতায়ন ১৬২৬৩।</p>` : ""}`;
  S.onWord = (w) => { const n = NUM[w]; if (n && list[n - 1]) location.hash = `#/${base}/${list[n - 1].id}`; };
}

/* ============ restaurant: order by number ============ */
/* ---- উত্তরে ইশারা: উত্তরের শব্দ ডিকশনারির সঙ্গে মিলিয়ে হাতের অ্যানিমেশন, নিচে বাংলা শব্দ ----
   আপনার রেকর্ড করা নমুনা থাকলে সেটাই চলে; না থাকলে বর্ণনা থেকে আনুমানিক ইশারা। */
let SIGNDICT = null, MOTION = {}, MISS = new Set();
const normT = (t) => String(t).replace(/[।,.?!:;()\"'“”\/\-–—×]/g, " ").replace(/\s+/g, " ").trim();
const NUMW = ["", "এক", "দুই", "তিন", "চার", "পাঁচ", "ছয়", "সাত", "আট", "নয়", "দশ"];
const numTok = (t) => { const n = parseInt(String(t).replace(/[০-৯]/g, (d) => "০১২৩৪৫৬৭৮৯".indexOf(d)), 10); return /^[0-9০-৯]+$/.test(t) && n >= 1 && n <= 10 ? NUMW[n] : t; };
async function ensureSignDict() {
  if (SIGNDICT) return;
  try { const s = await api("/signs"); SIGNDICT = s.map((x) => ({ id: x.ID, w: x.Bangla_Word, desc: x.Gesture_Description_Bn, toks: normT(x.Bangla_Word).split(" ") })).sort((a, b) => b.toks.length - a.toks.length); }
  catch { SIGNDICT = []; }
}
function signsFor(text) {
  const ts = normT(text).split(" ").map(numTok), out = [];
  for (let i = 0; i < ts.length;) {
    const hit = (SIGNDICT || []).find((d) => i + d.toks.length <= ts.length && d.toks.every((t, k) => ts[i + k] === t));
    if (hit) { out.push(hit); i += hit.toks.length; } else i++;
  }
  return out.slice(0, 40);                      // খুব লম্বা উত্তরে প্রথম ১৪টি শব্দ
}
const wordsOf = (m) => (m.payload?.signs?.length ? m.payload.signs : signsFor(m.text).map((d) => d.w).filter((w, i, a) => w !== a[i - 1]));
async function ensureMotions(msgs) {
  const need = [...new Set(msgs.flatMap(wordsOf))].filter((w) => !(w in MOTION) && !MISS.has(w));
  if (!need.length) return;
  try { const m = await api("/sign_motions", { method: "POST", body: { words: need } }); need.forEach((w) => (m[w] ? (MOTION[w] = m[w]) : MISS.add(w))); } catch {}
}
function signStrip(ws) {
  const items = ws.map((w) => ({ w })); if (!items.length) return "";
  return `<div class=\"signrow\"><div class=\"signcards\">${items.map((d) => `<figure class=\"sg\" data-w=\"${esc(d.w)}\"><div class=\"sgm\"><canvas class=\"sgc\"></canvas></div><figcaption>${esc(d.w)}</figcaption><small class=\"sgt\"></small></figure>`).join("")}</div><button class=\"btn gz signplay\" type=\"button\">▶ ইশারায় আবার দেখুন</button></div>`;
}
const SIGNOBJ = new WeakMap();
function hydrateSigns(root) {
  for (const f of root.querySelectorAll(".sg:not([data-ok])")) {
    f.dataset.ok = 1; const w = f.dataset.w, d = (SIGNDICT || []).find((x) => x.w === w), cv = f.querySelector("canvas");
    const sign = MOTION[w] ? buildRecorded(MOTION[w]) : buildSign(w, d?.desc);
    SIGNOBJ.set(f, sign); paint(cv, sign, 0.35);
    f.querySelector(".sgt").textContent = MOTION[w] ? "আপনার রেকর্ড" : sign.generic ? "নমুনা — প্রশিক্ষণে রেকর্ড করুন" : "আনুমানিক ইশারা";
  }
}
async function playSigns(row) {
  if (!row || row.dataset.busy) return; row.dataset.busy = "1";
  for (const f of row.querySelectorAll(".sg")) {
    const sign = SIGNOBJ.get(f); if (!sign) continue;
    f.classList.add("on"); f.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
    const stop = animate(f.querySelector("canvas"), sign, 2200); await sleep(2300); stop(); f.classList.remove("on");
  }
  delete row.dataset.busy;
}
document.addEventListener("click", (e) => { const b = e.target.closest(".signplay"); if (b) playSigns(b.closest(".signrow")); const f = e.target.closest(".sg"); if (f && SIGNOBJ.get(f)) { f.classList.add("on"); const st = animate(f.querySelector("canvas"), SIGNOBJ.get(f), 2200); setTimeout(() => { st(); f.classList.remove("on"); }, 2300); } });
function bubble(m) {
  const mine = m.sender === "user", strip = mine ? "" : signStrip(wordsOf(m));
  const body = mine || !strip ? esc(m.text) : strip + `<details class="wtxt"><summary>লেখা দেখুন</summary>${esc(m.text)}</details>`;
  return `<div class="bub ${mine ? "me" : "them"}">${body}<small>${mine ? "আপনি" : m.payload?.auto ? "সেবাদাতা (স্বয়ংক্রিয়)" : "সেবাদাতা"}</small></div>`;
}
function startPolling(id, chat, onNew) {
  let last = 0;
  const poll = async () => {
    try {
      await ensureSignDict();
      const ms = await api(`/thread/${id}?after=${last}`);
      await ensureMotions(ms.filter((m) => m.sender === "provider"));
      for (const m of ms) { last = m.id; chat.insertAdjacentHTML("beforeend", bubble(m)); hydrateSigns(chat); if (m.sender === "provider") { say(m.text); onNew?.(m); } }
      if (ms.length) { chat.scrollTop = chat.scrollHeight; if (ms[ms.length - 1].sender === "provider") playSigns([...chat.querySelectorAll(".signrow")].pop()); }   // নতুন উত্তরের ইশারা নিজে চলবে
    } catch {}
  };
  poll(); const iv = setInterval(poll, 2000); S.cleanup = () => clearInterval(iv); return poll;
}
async function viewRestaurant(v, id, base = "food") {
  const p = await api("/providers/" + id), cart = {};
  v.innerHTML = `<a class="btn gz" href="#/${base}">← ফিরে যান</a><h1 style="margin-top:14px">${esc(p.name)}</h1>
    <p class="sub">${esc(p.subtitle)} · ফোন ${esc(p.phone)}। খাবারের নম্বর ইশারা করুন (একই নম্বর আবার করলে সংখ্যা বাড়বে), শেষে “অর্ডার” ইশারা করুন।</p>
    <div class="menu" id="menu"></div><h2>আপনার অর্ডার</h2><div class="cartbox" id="cart"></div>
    <div class="row"><button class="btn primary big gz" id="send">অর্ডার পাঠান</button><button class="btn gz" id="clr">মুছুন</button></div>
    <h2>রেস্টুরেন্টের উত্তর</h2><div class="chat" id="chat"></div>`;
  const total = () => p.menu.reduce((a, m) => a + (cart[m.n] || 0) * m.price, 0);
  const draw = () => {
    $("#menu").innerHTML = p.menu.map((m) => `<button class="dish gz ${cart[m.n] ? "in" : ""}" data-n="${m.n}"><span class="num">${bn(m.n)}</span>${cart[m.n] ? `<span class="qty">×${bn(cart[m.n])}</span>` : ""}<b>${esc(m.name)}</b><span class="price">৳${bn(m.price)}</span></button>`).join("");
    const lines = p.menu.filter((m) => cart[m.n]);
    $("#cart").innerHTML = lines.length ? lines.map((m) => `<div class="ln"><span>${bn(m.n)}. ${esc(m.name)} × ${bn(cart[m.n])}</span><span>৳${bn(cart[m.n] * m.price)} <button class="gz" data-n="${m.n}" data-d="-1">−</button> <button class="gz" data-n="${m.n}" data-d="1">+</button></span></div>`).join("") + `<div class="ln"><b>মোট</b><b>৳${bn(total())}</b></div>` : `<span class="muted">এখনো কিছু বাছা হয়নি।</span>`;
  };
  const add = (n, d = 1) => { if (!p.menu.some((m) => m.n === n)) return; cart[n] = Math.max(0, (cart[n] || 0) + d); if (!cart[n]) delete cart[n]; if (d > 0) say(p.menu.find((m) => m.n === n).name); draw(); };
  const clear = () => { for (const k in cart) delete cart[k]; draw(); };
  const poll = startPolling(id, $("#chat"));
  const send = async () => {
    const lines = p.menu.filter((m) => cart[m.n]);
    if (!lines.length) { say("আগে খাবার বেছে নিন"); return; }
    const text = "অর্ডার: " + lines.map((m) => `${m.name} ×${bn(cart[m.n])}`).join(", ") + ` — মোট ৳${bn(total())}`;
    await api("/messages", { method: "POST", body: { provider_id: id, kind: "order", text, payload: { items: lines.map((m) => ({ n: m.n, name: m.name, price: m.price, qty: cart[m.n] })), total: total() } } });
    clear(); say("অর্ডার পাঠানো হয়েছে"); poll();
  };
  v.onclick = (e) => { const b = e.target.closest("[data-n]"); if (!b) return; add(+b.dataset.n, b.dataset.d ? +b.dataset.d : 1); };
  $("#send").onclick = send; $("#clr").onclick = clear; draw();
  S.onWord = (w) => { if (NUM[w]) add(NUM[w]); else if (["অর্ডার", "পাঠান", "হ্যাঁ", "ঠিক আছে"].includes(w)) send(); else if (["না", "মুছুন"].includes(w)) clear(); return true; };
}

/* ============ chat with teacher / hospital, and free translation ============ */
function draftBox({ onSend, sendLabel }) {
  const box = $("#draft");
  box.innerHTML = `<div class="wchips"></div><div class="sentence">ইশারা করুন…</div>
    <div class="row"><button class="btn primary gz" id="dSend">${sendLabel}</button><button class="btn gz" id="dUndo">শেষ শব্দ মুছুন</button><button class="btn gz" id="dClr">সব মুছুন</button></div>`;
  S.tray = true; renderWords();
  const api2 = { push: addWord, clear: clearWords, undo: undoWord, get words() { return S.words; }, get text() { return S.sentence || joinWords(S.words); } };
  $("#dSend").onclick = () => onSend(api2); $("#dUndo").onclick = undoWord; $("#dClr").onclick = clearWords;
  return api2;
}
const QUICK = {
  health: ["আমার জ্বর হয়েছে।", "আমি অ্যাপয়েন্টমেন্ট নিতে চাই।", "অ্যাম্বুলেন্স দরকার।", "আমার বুকে ব্যথা করছে।", "আমি বধির, লিখে উত্তর দিন।"],
  edu: ["আমি বুঝতে পারিনি।", "দয়া করে আবার বলুন।", "আমি একটি প্রশ্ন করতে চাই।", "আমি বুঝেছি, ধন্যবাদ।", "আমি বধির, লিখে উত্তর দিন।"],
};
async function viewChat(v, base, id) {
  const p = await api("/providers/" + id), hosp = base === "health";
  v.innerHTML = `<a class="btn gz" href="#/${base}">← ফিরে যান</a><h1 style="margin-top:14px">${esc(p.name)}</h1>
    <p class="sub">${esc(p.subtitle)}${hosp ? ` · ফোন <b>${esc(p.phone)}</b>` : ""}। ইশারায় শব্দ দিন, বাক্য তৈরি হবে; “পাঠান” ইশারা করলে ${hosp ? "হাসপাতালে" : "শিক্ষকের কাছে"} পৌঁছাবে।</p>
    ${infoGrid(p.info)}${docList(p)}<div class="chat" id="chat"></div><div class="draft" id="draft"></div><h2>দ্রুত বার্তা</h2>
    <div class="quick">${QUICK[base].map((t) => `<button class="btn gz" data-t="${esc(t)}">${esc(t)}</button>`).join("")}</div>`;
  const poll = startPolling(id, $("#chat"));
  const post = async (text, words = []) => { await api("/messages", { method: "POST", body: { provider_id: id, kind: "chat", text, payload: { words } } }); poll(); };
  const d = draftBox({ sendLabel: "পাঠান", onSend: async (x) => { if (!x.words.length) return; const t = x.text, w = [...x.words]; x.clear(); await post(t, w); } });
  v.onclick = (e) => { const b = e.target.closest("[data-t]"); if (b) post(b.dataset.t); };
  S.onWord = (w) => {
    if (["পাঠান", "ঠিক আছে"].includes(w) || (w === "হ্যাঁ" && d.words.length)) $("#dSend").click();
    else if (w === "মুছুন") d.undo();                                  // শেষ শব্দ মুছবে
    else if (w === "না" && d.words.length) d.clear();                  // সব মুছবে
    else if (["হ্যাঁ", "না"].includes(w) && !d.words.length) post(w + "।", [w]);
    else d.push(w);
    return true;
  };
}
function viewLive(v) {
  v.innerHTML = `<h1>লাইভ অনুবাদ</h1><p class="sub">ইশারা করলে শব্দগুলো মিলে বাংলা বাক্য হবে। কাউকে শোনাতে “পড়ে শোনান” চাপুন।</p><div class="draft" id="draft"></div>`;
  const d = draftBox({ sendLabel: "পড়ে শোনান", onSend: (x) => x.words.length && say(x.text) });
  S.onWord = (w) => { if (w === "মুছুন") d.undo(); else if (w === "না" && d.words.length) d.clear(); else if (w === "পাঠান") $("#dSend").click(); else d.push(w); return true; };
}

/* ============ training ============ */
function windowsFrom(fr) {
  const out = [];
  if (fr.length < 2) return out;
  const t0 = fr[0].t, t1 = fr.at(-1).t;
  for (let s = t0; s + WIN_MS <= t1 + 1; s += 250) {
    const w = fr.filter((x) => x.t >= s && x.t < s + WIN_MS);
    if (present(w) >= CFG.MIN_FRAMES) out.push(resample(w.map((x) => x.f)));
  }
  return out;
}
async function viewTrain(v) {
  const signs = await api("/signs"); await refreshStats();
  let sel = null, stop = false, running = false;
  v.innerHTML = `<h1>ইশারা প্রশিক্ষণ</h1>
    <p class="sub">ক্যামেরা আপনার ইশারা মনে রাখে। প্রতিটি শব্দ ৩ বার রেকর্ড হয় (৩, ২, ১ গোনার পর ২ সেকেন্ড)। একই ভঙ্গিতে করুন, দুই হাত ও মুখ ক্যামেরায় রাখুন।
    শব্দ বেছে বাংলা ইশারা আপনার জানা ভঙ্গিতে করুন; বর্ণনা কলামটি এখনো BdSL দিয়ে যাচাই করা নয়।</p>
    <div class="row"><button class="btn primary big gz" id="quick">দ্রুত শুরু (${bn(ESSENTIAL.length)}টি জরুরি শব্দ)</button><button class="btn gz" id="stopBtn">থামান</button></div>
    <div class="rec" id="rec"><span class="muted">একটি শব্দ বেছে নিন বা “দ্রুত শুরু” চাপুন।</span></div>
    <div class="bar"><i id="barFill"></i></div><div id="grid" style="margin-top:20px"></div>`;
  const done = (l) => (S.stats[l] || 0) >= 10;
  const grid = () => {
    const cats = {}; signs.forEach((s) => (cats[s.Category] ||= []).push(s));
    $("#grid").innerHTML = `<p class="muted">শেখানো হয়েছে: ${bn(signs.filter((s) => done(s.Bangla_Word)).length)} / ${bn(signs.length)}</p>` +
      Object.entries(cats).map(([c, a]) => `<h2>${esc(c)}</h2><div class="wgrid">${a.map((s) => `<button class="w gz ${done(s.Bangla_Word) ? "done" : ""} ${sel?.Bangla_Word === s.Bangla_Word ? "sel" : ""}" data-w="${esc(s.Bangla_Word)}">${done(s.Bangla_Word) ? "✓ " : ""}${esc(s.Bangla_Word)}</button>`).join("")}</div>`).join("");
  };
  const show = (word, msg, go, extra = "") => { $("#rec").className = "rec" + (go ? " go" : ""); $("#rec").innerHTML = `<div class="big">${esc(word)}</div><div>${msg}</div>${extra}`; };
  async function recordWord(sign) {
    const w = sign.Bangla_Word; let takes = 0;
    while (takes < 3 && !stop) {
      for (let c = 3; c > 0 && !stop; c--) { show(w, `প্রস্তুত হন… ${bn(c)} <span class="muted">(${bn(takes + 1)}/৩)</span>`, false, `<p class="muted">${esc(sign.Gesture_Description_Bn)}</p>`); await sleep(1000); }
      if (stop) return false;
      show(w, "এখন ইশারা করুন!", true);
      S.rec = { frames: [] }; await sleep(2000); const fr = S.rec.frames; S.rec = null;
      const vecs = windowsFrom(fr);
      if (!vecs.length) { show(w, "হাত ঠিকমতো দেখা যায়নি। আলো ঠিক করে আবার করুন।", false); await sleep(1500); continue; }
      await api("/samples", { method: "POST", body: { label: w, vecs } }); takes++;
    }
    await refreshStats(); grid(); return !stop;
  }
  const guard = () => { if (!S.cam) { show("—", "আগে বাঁ দিকের ক্যামেরা চালু করুন।", false); return false; } if (S.mode !== "sign") setMode("sign"); return true; };
  $("#quick").onclick = async () => {
    if (running || !guard()) return; running = true; stop = false;
    const q = ESSENTIAL.map((w) => signs.find((s) => s.Bangla_Word === w)).filter((s) => s && !done(s.Bangla_Word));
    for (let i = 0; i < q.length && !stop; i++) { $("#barFill").style.width = (i / q.length * 100) + "%"; await recordWord(q[i]); }
    $("#barFill").style.width = stop ? "0" : "100%"; if (!stop) show("✓", "জরুরি শব্দগুলো শেখানো হয়েছে। এখন হোম থেকে ইশারা চালিয়ে দেখুন।", false);
    running = false;
  };
  $("#stopBtn").onclick = () => { stop = true; running = false; $("#barFill").style.width = "0"; };
  $("#grid").onclick = async (e) => {
    const b = e.target.closest("[data-w]"); if (!b) return;
    // রেকর্ডিং বক্স ওপরে থাকে; ক্লিক করলে সেখানে নিয়ে যাও যেন চোখে পড়ে
    const goRec = () => $("#rec").scrollIntoView({ behavior: "smooth", block: "center" });
    if (!guard()) { goRec(); return; }
    // আগের রেকর্ডিং চলতে থাকলে সেটা থামিয়ে নতুন শব্দ শুরু (আর আটকে থাকবে না)
    if (running) { stop = true; while (running) await sleep(100); }
    sel = signs.find((s) => s.Bangla_Word === b.dataset.w); grid(); goRec(); running = true; stop = false; await recordWord(sel);
    if (!stop) show(sel.Bangla_Word, "শেখানো হয়েছে ✓", false, `<div class="row"><button class="btn danger gz" id="delW">এই শব্দের নমুনা মুছুন</button></div>`);
    $("#delW")?.addEventListener("click", async () => { await api("/samples/" + encodeURIComponent(sel.Bangla_Word), { method: "DELETE" }); await refreshStats(); grid(); show(sel.Bangla_Word, "নমুনা মুছে ফেলা হয়েছে।", false); });
    running = false;
  };
  grid();
  S.cleanup = () => { stop = true; S.rec = null; };
}

/* ============ provider inbox ============ */
const ST = { new: "নতুন", accepted: "গ্রহণ করা হয়েছে", ready: "তৈরি", rejected: "বাতিল" };
async function viewInbox(v) {
  let msgs = [], last = 0, sel = null, first = true, reply = ""; const seen = {};
  v.innerHTML = `<h1>${esc(S.user.name)} — ইনবক্স</h1><p class="sub">নতুন বার্তা ও অর্ডার এখানে সঙ্গে সঙ্গে আসে।</p>
    <div class="inbox"><div id="convs"></div><div id="convbox"><p class="muted">বাঁ দিক থেকে একটি কথোপকথন বেছে নিন।</p></div></div>`;
  const draw = () => {
    const by = new Map();
    msgs.forEach((m) => { if (!by.has(m.user_id)) by.set(m.user_id, { id: m.user_id, name: m.user_name, ms: [] }); by.get(m.user_id).ms.push(m); });
    const cs = [...by.values()].sort((a, b) => b.ms.at(-1).id - a.ms.at(-1).id);
    $("#convs").innerHTML = cs.length ? cs.map((c) => { const n = c.ms.filter((m) => m.sender === "user" && m.id > (seen[c.id] || 0)).length;
      return `<button class="conv ${sel === c.id ? "on" : ""}" data-u="${c.id}">${n ? `<span class="badge">${bn(n)}</span>` : ""}<b>${esc(c.name)}</b><small>${esc(c.ms.at(-1).text)}</small></button>`; }).join("") : `<p class="muted">এখনো কোনো বার্তা আসেনি।</p>`;
    const c = by.get(sel); if (!c) return;
    seen[c.id] = c.ms.at(-1).id;
    const keep = $("#reply")?.value ?? reply;
    $("#convbox").innerHTML = `<h2 style="margin-top:0">${esc(c.name)}</h2><div class="chat" id="ichat" style="max-height:420px">${c.ms.map((m) => {
      if (m.kind === "order") return `<div class="ordercard"><b>অর্ডার #${bn(m.id)}</b><br>${(m.payload.items || []).map((i) => `${esc(i.name)} × ${bn(i.qty)}`).join("<br>")}<br><b>মোট ৳${bn(m.payload.total || 0)}</b><br><span class="st">${ST[m.status] || m.status}</span>
        <div class="row">${["accepted", "ready", "rejected"].map((s, i) => `<button class="btn" data-o="${m.id}" data-s="${s}">${["গ্রহণ", "তৈরি", "বাতিল"][i]}</button>`).join("")}</div></div>`;
      return `<div class="bub ${m.sender === "provider" ? "me" : "them"}">${esc(m.text)}<small>${m.sender === "provider" ? "আপনি" : esc(c.name)}</small></div>`; }).join("")}</div>
      <div class="row"><input class="inp" id="reply" placeholder="উত্তর লিখুন…" style="flex:1" value="${esc(keep)}"><button class="btn primary" id="rsend">পাঠান</button></div>
      <div class="quick">${["ঠিক আছে।", "দয়া করে অপেক্ষা করুন।", "আবার লিখে জানান।", "ধন্যবাদ।"].map((t) => `<button class="btn" data-q="${t}">${t}</button>`).join("")}</div>`;
    const ch = $("#ichat"); ch.scrollTop = ch.scrollHeight;
  };
  const poll = async () => {
    try {
      const ms = await api("/inbox?after=" + last);
      if (ms.length) { ms.forEach((m) => last = m.id); msgs.push(...ms); if (!first && ms.some((m) => m.sender === "user")) beep(); }
      if (ms.length || first) draw();
      first = false;
    } catch {}
  };
  const sendReply = async (t) => { if (!t.trim() || !sel) return; reply = ""; await api("/reply", { method: "POST", body: { user_id: sel, text: t.trim() } }); poll(); };
  v.onclick = async (e) => {
    const u = e.target.closest("[data-u]"), o = e.target.closest("[data-o]"), q = e.target.closest("[data-q]");
    if (u) { sel = +u.dataset.u; draw(); }
    else if (o) { await api("/order_status", { method: "POST", body: { message_id: +o.dataset.o, status: o.dataset.s } }); msgs.forEach((m) => { if (m.id === +o.dataset.o) m.status = o.dataset.s; }); draw(); poll(); }
    else if (q) sendReply(q.dataset.q);
    else if (e.target.id === "rsend") sendReply($("#reply").value);
  };
  v.onkeydown = (e) => { if (e.target.id === "reply") { reply = e.target.value; if (e.key === "Enter") sendReply(e.target.value); } };
  v.oninput = (e) => { if (e.target.id === "reply") reply = e.target.value; };
  await poll(); const iv = setInterval(poll, 2000); S.cleanup = () => clearInterval(iv);
}

route();
