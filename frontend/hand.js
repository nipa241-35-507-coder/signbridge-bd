/* হাতের অবতার: উত্তরের শব্দ হাত দিয়ে দেখায়।
   ১) ওই শব্দ আপনি প্রশিক্ষণে রেকর্ড করে থাকলে — আপনার নিজের রেকর্ড করা হাতের নড়াচড়াই চলে (সবচেয়ে নির্ভরযোগ্য)।
   ২) রেকর্ড না থাকলে — ডেটাসেটের "ইশারার বর্ণনা" থেকে হাতের আকৃতি ও নড়াচড়া বানিয়ে আনুমানিক ইশারা দেখায়। এটা BdSL দিয়ে যাচাই করা নয়। */

const W = 180, H = 150;
const SKIN = "#F4CFAE", EDGE = "#B9794B";

/* ---------------- হাতের গঠন (২১ বিন্দু, MediaPipe-এর মতো) ---------------- */
// একক: কবজি→মধ্যমার গোড়া = ১। y ওপরের দিকে ঋণাত্মক।
const BASE = { index: [-0.32, -0.97], middle: [0, -1], ring: [0.3, -0.95], pinky: [0.58, -0.85] };
const LEN = { index: [0.45, 0.28, 0.22], middle: [0.5, 0.3, 0.23], ring: [0.45, 0.28, 0.22], pinky: [0.35, 0.2, 0.18] };
const SPR = { index: -8, middle: 0, ring: 7, pinky: 15 };
const THUMB_OPEN = [[-0.35, -0.25], [-0.6, -0.5], [-0.8, -0.75], [-0.95, -0.95]];
const THUMB_TUCK = [[-0.35, -0.25], [-0.3, -0.5], [-0.12, -0.55], [0.05, -0.55]];
const THUMB_UP = [[-0.35, -0.25], [-0.55, -0.45], [-0.6, -0.75], [-0.6, -1.25]];
const rad = (d) => (d * Math.PI) / 180;
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/* curl = [বুড়ো, তর্জনী, মধ্যমা, অনামিকা, কনিষ্ঠা], ০ = খোলা, ১ = মুঠো। thumb: "up" হলে বুড়ো আঙুল খাড়া। */
export function makeHand(curl, spread = 1, thumb = "auto") {
  const pts = new Array(21);
  pts[0] = [0, 0];
  const th = thumb === "up" ? THUMB_UP : THUMB_OPEN;
  for (let k = 0; k < 4; k++) pts[1 + k] = mix(th[k], THUMB_TUCK[k], thumb === "up" ? 0 : curl[0]);
  ["index", "middle", "ring", "pinky"].forEach((f, i) => {
    const c = curl[i + 1], o = 5 + i * 4;
    let [x, y] = BASE[f]; pts[o] = [x, y];
    const sp = rad(SPR[f] * spread);
    const ang = [c * 85, c * 85 + c * 100, c * 85 + c * 100 + c * 60];
    for (let j = 0; j < 3; j++) {
      const ph = rad(ang[j]);
      x += Math.sin(sp) * LEN[f][j] * Math.cos(ph); y -= Math.cos(ph) * LEN[f][j] * Math.cos(sp) * 1;
      pts[o + 1 + j] = [x, y];
    }
  });
  return pts;
}

/* ---------------- আঁকা ---------------- */
function drawHand(g, P, u) {            // P: ২১টি [x,y] ক্যানভাস পিক্সেলে, u: একক-দৈর্ঘ্য পিক্সেলে
  g.lineCap = g.lineJoin = "round";
  const palm = [0, 1, 5, 9, 13, 17].map((i) => P[i]);
  const fill = (w, col) => {
    g.strokeStyle = col; g.fillStyle = col; g.lineWidth = w;
    g.beginPath(); palm.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fill(); g.stroke();
    for (const s of [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]]) {
      g.beginPath(); s.forEach((i, k) => (k ? g.lineTo(P[i][0], P[i][1]) : g.moveTo(P[i][0], P[i][1]))); g.stroke();
    }
  };
  fill(u * 0.2 + 3, EDGE);      // বাইরের রেখা
  fill(u * 0.2, SKIN);          // ত্বকের রং
  g.strokeStyle = "rgba(185,121,75,.45)"; g.lineWidth = 1.2;       // কবজির দাগ
  g.beginPath(); g.moveTo(P[1][0], P[1][1]); g.lineTo(P[17][0], P[17][1]); g.stroke();
}
function drawBody(g) {
  g.fillStyle = "#E3EAF7"; g.beginPath(); g.ellipse(W * 0.5, H * 0.2, W * 0.1, H * 0.13, 0, 0, 7); g.fill();
  g.beginPath(); g.moveTo(W * 0.14, H); g.quadraticCurveTo(W * 0.14, H * 0.5, W * 0.5, H * 0.5); g.quadraticCurveTo(W * 0.86, H * 0.5, W * 0.86, H); g.fill();
}

/* ---------------- বর্ণনা → আকৃতি, জায়গা, নড়াচড়া ---------------- */
const NUMSHAPE = {
  "এক": [[1, 0, 1, 1, 1]], "দুই": [[1, 0, 0, 1, 1]], "তিন": [[1, 0, 0, 0, 1]], "চার": [[1, 0, 0, 0, 0]], "পাঁচ": [[0, 0, 0, 0, 0]],
  "ছয়": [[0, 1, 1, 1, 1], "up"], "সাত": [[0.5, 0, 0, 1, 1]], "আট": [[0, 0, 0, 0, 0], "", 1.5], "নয়": [[1, 0.65, 1, 1, 1]], "দশ": [[0, 1, 1, 1, 1], "up", 1, "shake"],
};
const has = (t, ...k) => k.some((x) => t.includes(x));
function shapeFrom(word, t) {
  if (NUMSHAPE[word] && !/\?/.test(word)) { const n = NUMSHAPE[word]; return { curl: n[0], thumb: n[1] || "auto", spread: n[2] || 1, motion: n[3] || "idle" }; }
  let curl = [0, 0, 0, 0, 0], thumb = "auto", spread = 1;
  if (has(t, "বুড়ো আঙুল ওপরে") && has(t, "মুঠো")) { curl = [0, 1, 1, 1, 1]; thumb = "up"; }
  else if (has(t, "তর্জনী") && has(t, "মধ্যমা")) curl = [1, 0, 0, 1, 1];
  else if (has(t, "তর্জনী")) curl = [1, 0, 1, 1, 1];
  else if (has(t, "মুঠো")) curl = [1, 1, 1, 1, 1];
  else if (has(t, "পাঁচ আঙুল", "খোলা", "তালু")) { curl = [0, 0, 0, 0, 0]; }
  else if (has(t, "আঙুল")) curl = [0.3, 0, 0, 0.1, 0.1];
  else curl = [0.2, 0.05, 0.05, 0.1, 0.1];
  return { curl, thumb, spread, motion: null };
}
function anchorFrom(t) {
  if (has(t, "কপাল")) return [0.66, 0.64];
  if (has(t, "থুতনি", "মুখ")) return [0.66, 0.76];
  if (has(t, "গাল")) return [0.7, 0.74];
  if (has(t, "কাঁধ")) return [0.8, 0.92];
  if (has(t, "বুক", "নিজের")) return [0.5, 0.97];
  return [0.66, 0.95];
}
function motionFrom(t, curl) {
  if (has(t, "ঘোরান", "গোল")) return "circle";
  if (has(t, "টোকা", "ঘষ")) return "tap";
  if (has(t, "ওপরে তুল", "তুলুন", "তুলে")) return "up";
  if (has(t, "নামান", "নিচে")) return "down";
  if (has(t, "টেনে", "নিজের দিকে", "আনুন")) return "pull";
  if (has(t, "সামনে", "ঠেলুন", "খুলুন", "নির্দেশ")) return "push";
  if (has(t, "ডানে-বামে", "নাড়ান", "ঝাঁকান")) return curl.every((c) => c > 0.8) ? "shake" : "wave";
  return "idle";
}
function offset(m, t) {            // t ০..১ → {dx, dy (ক্যানভাসের ভগ্নাংশ), rot (রেডিয়ান), sc}
  const s = Math.sin, c = Math.cos, P = Math.PI * 2;
  switch (m) {
    case "circle": return { dx: c(P * t) * 0.07, dy: s(P * t) * 0.07, rot: 0, sc: 1 };
    case "wave": return { dx: 0, dy: 0, rot: s(P * 2 * t) * 0.35, sc: 1 };
    case "shake": return { dx: s(P * 2 * t) * 0.06, dy: 0, rot: 0, sc: 1 };
    case "tap": return { dx: 0, dy: Math.abs(s(P * 2 * t)) * 0.05, rot: 0, sc: 1 };
    case "up": return { dx: 0, dy: -0.12 * s(Math.PI * t), rot: 0, sc: 1 };
    case "down": return { dx: 0, dy: 0.12 * s(Math.PI * t), rot: 0, sc: 1 };
    case "push": return { dx: 0, dy: 0, rot: 0, sc: 1 + 0.18 * s(Math.PI * t) };
    case "pull": return { dx: 0, dy: 0, rot: 0, sc: 1.18 - 0.18 * s(Math.PI * t) };
    default: return { dx: 0, dy: -0.015 * s(P * t), rot: 0, sc: 1 };
  }
}

/* বর্ণনা থেকে একটি "সিগন" অবজেক্ট */
export function buildSign(word, desc) {
  const generic = !desc || /BdSL|নিশ্চিত হয়ে/.test(desc);
  const t = generic ? "" : desc;
  const sh = shapeFrom(word, t);
  const two = has(t, "দুই হাত", "দুই হাতের", "দুটো");
  const motion = sh.motion || (generic ? "wave" : motionFrom(t, sh.curl));
  return { kind: "proc", generic, hand: makeHand(sh.curl, sh.spread, sh.thumb), anchor: anchorFrom(t), motion, two, dur: 1600 };
}

/* ---------------- আপনার রেকর্ড করা নড়াচড়া (২৪ ফ্রেম x ১৩০) ---------------- */
export function buildRecorded(flat) {
  const T = 24, F = 130, HAND = 65, frames = [];
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  for (let k = 0; k < T; k++) {
    const hands = [];
    for (let slot = 0; slot < 2; slot++) {
      const o = k * F + slot * HAND, wx = flat[o + 63], wy = flat[o + 64];
      let any = false; for (let j = 0; j < 63; j++) if (flat[o + j]) { any = true; break; }
      if (!any) continue;
      const pts = [];
      for (let i = 0; i < 21; i++) { const x = wx + flat[o + i * 3] * 0.11, y = wy + flat[o + i * 3 + 1] * 0.11; pts.push([x, y]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      hands.push(pts);
    }
    frames.push(hands);
  }
  return { kind: "rec", frames, box: [x0, y0, x1, y1], dur: 1500 };
}

/* ---------------- একটি ক্যানভাসে সিগন আঁকা ---------------- */
export function paint(cv, sign, t = 0) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
  const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  if (sign.kind === "rec") {
    const [x0, y0, x1, y1] = sign.box, bw = Math.max(0.12, x1 - x0), bh = Math.max(0.12, y1 - y0);
    const k = Math.min((W * 0.86) / bw, (H * 0.86) / bh), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const fr = sign.frames[Math.max(0, Math.min(sign.frames.length - 1, Math.floor(t * sign.frames.length)))] || [];
    const u = Math.min(60, 0.11 * k * 0.9);
    for (const h of fr) drawHand(g, h.map(([x, y]) => [W / 2 + (x - cx) * k, H / 2 + (y - cy) * k]), u);
    return;
  }
  drawBody(g);
  const u = H * 0.25, o = offset(sign.motion, t);
  const place = (mirror) => {
    const [ax, ay] = sign.anchor, X = (mirror ? 1 - ax : ax) + o.dx * (mirror ? -1 : 1), Y = ay + o.dy;
    const cs = Math.cos(o.rot * (mirror ? -1 : 1)), sn = Math.sin(o.rot * (mirror ? -1 : 1));
    drawHand(g, sign.hand.map(([px, py]) => {
      const rx = (px * cs - py * sn) * o.sc * (mirror ? -1 : 1), ry = (px * sn + py * cs) * o.sc;
      return [X * W + rx * u, Y * H + ry * u];
    }), u);
  };
  place(false); if (sign.two) place(true);
}

/* ক্যানভাসে লুপে চালানো; থামাতে ফেরত ফাংশন কল করুন */
export function animate(cv, sign, ms = 3000) {
  let raf, t0 = performance.now(), stop = false;
  const step = (now) => {
    if (stop) return;
    const e = Math.max(0, now - t0); paint(cv, sign, ((e % sign.dur) / sign.dur));
    if (e < ms) raf = requestAnimationFrame(step); else paint(cv, sign, 0.35);
  };
  raf = requestAnimationFrame(step);
  return () => { stop = true; cancelAnimationFrame(raf); paint(cv, sign, 0.35); };
}


/* ---------------- ইমোজি-আঙুলের ইশারা (কার্ডে দেখানো হয়) ---------------- */
const EMO_NUM = { "শূন্য": "✊", "এক": "☝️", "দুই": "✌️", "তিন": "🤟", "চার": "🖖", "পাঁচ": "🖐️", "ছয়": "🤙", "সাত": "🤏", "আট": "✋", "নয়": "👆", "দশ": "👍" };
const EMO_WORD = { "ধন্যবাদ": "🙏", "ঠিক আছে": "👌", "ফোন করুন": "🤙", "হ্যাঁ": "👍", "নমস্কার": "🙏", "স্বাগতম": "🤲", "বিদায়": "👋", "হ্যালো / হাই": "👋" };
export function emojiSign(word, desc) {
  const t = !desc || /BdSL|নিশ্চিত হয়ে/.test(desc) ? "" : desc;
  const motion = t ? motionFrom(t, [0, 0, 0, 0, 0]) : "wave";
  const e = EMO_NUM[word] || EMO_WORD[word] || (() => {
    const two = has(t, "দুই হাত", "দুই হাতের", "দুটো");
    if (has(t, "বুড়ো আঙুল ওপরে")) return "👍";
    if (has(t, "জোড়")) return "🙏";
    if (has(t, "তর্জনী") && has(t, "মধ্যমা")) return "✌️";
    if (has(t, "তর্জনী") && has(t, "নির্দেশ", "সামনে")) return "👉";
    if (has(t, "তর্জনী")) return two ? "☝️☝️" : "☝️";
    if (has(t, "মুঠো")) return two ? "🤜🤛" : "✊";
    if (has(t, "ঘষ", "টোকা")) return "🤏";
    if (has(t, "খোলা", "তালু", "পাঁচ আঙুল")) return two ? "🤲" : (motion === "wave" ? "👋" : "🖐️");
    return t ? "🤚" : "✋";
  })();
  return { e, motion };
}
