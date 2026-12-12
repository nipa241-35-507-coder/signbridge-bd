"""SignBridge BD core logic (no web framework here, so it can be tested alone)."""
import csv, hashlib, json, secrets, sqlite3, time
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
DB = ROOT / "signbridge.db"
DATA = ROOT / "data"
DIM = 24 * 130          # one sign window = 24 frames x 130 numbers (two hands)


def db():
    c = sqlite3.connect(DB, timeout=10)
    c.row_factory = sqlite3.Row
    return c


def init():
    with db() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, username TEXT UNIQUE, name TEXT, salt BLOB, pw BLOB,
            role TEXT DEFAULT 'user', provider_id TEXT);
        CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER, created REAL);
        CREATE TABLE IF NOT EXISTS providers(id TEXT PRIMARY KEY, type TEXT, name TEXT, subtitle TEXT, phone TEXT, menu TEXT);
        CREATE TABLE IF NOT EXISTS windows(id INTEGER PRIMARY KEY, label TEXT, vec BLOB, user_id INTEGER);
        CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY, provider_id TEXT, user_id INTEGER, sender TEXT,
            kind TEXT, text TEXT, payload TEXT, status TEXT DEFAULT 'new', created REAL);
        CREATE INDEX IF NOT EXISTS ix_msg_p ON messages(provider_id, id);
        CREATE INDEX IF NOT EXISTS ix_msg_u ON messages(user_id, provider_id, id);""")
    seed()


# ---------------- accounts ----------------
def _hash(pw, salt):
    return hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, 120_000)


def create_user(username, name, password, role="user", provider_id=None):
    salt = secrets.token_bytes(16)
    with db() as c:
        cur = c.execute("INSERT INTO users(username,name,salt,pw,role,provider_id) VALUES(?,?,?,?,?,?)",
                        (username, name, salt, _hash(password, salt), role, provider_id))
        return cur.lastrowid


def login(username, password):
    with db() as c:
        u = c.execute("SELECT * FROM users WHERE username=?", (username.strip().lower(),)).fetchone()
        if not u or not secrets.compare_digest(_hash(password, u["salt"]), u["pw"]):
            return None
        tok = secrets.token_hex(24)
        c.execute("INSERT INTO sessions(token,user_id,created) VALUES(?,?,?)", (tok, u["id"], time.time()))
    return tok, public_user(u)


def public_user(u):
    return {"id": u["id"], "username": u["username"], "name": u["name"], "role": u["role"], "provider_id": u["provider_id"]}


def user_from_token(tok):
    if not tok:
        return None
    with db() as c:
        r = c.execute("SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=?", (tok,)).fetchone()
    return public_user(r) if r else None


def seed():
    prov = json.load(open(DATA / "providers.json", encoding="utf-8"))
    with db() as c:
        try: c.execute("ALTER TABLE providers ADD COLUMN info TEXT")
        except Exception: pass
        for p in prov:
            c.execute("INSERT OR REPLACE INTO providers(id,type,name,subtitle,phone,menu,info) VALUES(?,?,?,?,?,?,?)",
                      (p["id"], p["type"], p["name"], p.get("subtitle", ""), p.get("phone", ""),
                       json.dumps(p.get("menu", []), ensure_ascii=False),
                       json.dumps(p.get("info", {}), ensure_ascii=False)))
    with db() as c:
        have = {r[0] for r in c.execute("SELECT username FROM users")}
    for p in prov:                       # every provider gets a login: <id> / provider123
        if p["id"] not in have:
            create_user(p["id"], p["name"], "provider123", "provider", p["id"])
    if "demo" not in have:
        create_user("demo", "ডেমো ব্যবহারকারী", "demo123")


def providers(type_=None):
    with db() as c:
        q = "SELECT * FROM providers" + (" WHERE type=?" if type_ else "") + " ORDER BY id"
        rows = c.execute(q, (type_,) if type_ else ()).fetchall()
    return [{**dict(r), "menu": json.loads(r["menu"] or "[]"), "info": json.loads(r["info"] or "{}")} for r in rows]


def provider(pid):
    return next((p for p in providers() if p["id"] == pid), None)


# ---------------- dataset ----------------
def read_csv(name):
    with open(DATA / name, encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def words():
    return read_csv("signbridge_bd_words.csv")


PHR = read_csv("signbridge_bd_phrases.csv")
for _r in PHR:
    _r["seq"] = _r["Sign_Sequence"].split("+")


# ---------------- recognition (nearest-neighbour on hand-motion windows) ----------------
_m = {"n": -1, "X": None, "y": None}


def _load():
    with db() as c:
        n = c.execute("SELECT COUNT(*) FROM windows").fetchone()[0]
        if n != _m["n"]:
            rows = c.execute("SELECT label, vec FROM windows").fetchall()
            _m["n"] = n
            if rows:
                _m["X"] = np.stack([np.frombuffer(r["vec"], dtype=np.float16) for r in rows]).astype(np.float32)
                labs = sorted({r["label"] for r in rows})
                _m["labs"] = labs
                _m["y"] = np.array([labs.index(r["label"]) for r in rows])
            else:
                _m["X"] = None
    return _m["X"]


def add_samples(label, vecs, user_id=None):
    arr = [np.asarray(v, dtype=np.float16) for v in vecs if len(v) == DIM]
    with db() as c:
        c.executemany("INSERT INTO windows(label,vec,user_id) VALUES(?,?,?)", [(label, a.tobytes(), user_id) for a in arr])
    return len(arr)


def delete_samples(label):
    with db() as c:
        c.execute("DELETE FROM windows WHERE label=?", (label,))


def motions(labels):
    """প্রতিটি শব্দের জন্য আপনার রেকর্ড করা নমুনাগুলোর মধ্যে সবচেয়ে 'মাঝামাঝি' একটি (24 ফ্রেম x 130 সংখ্যা) ফেরত দেয়; হাতের অ্যানিমেশনে চালানো হয়।"""
    out = {}
    with db() as c:
        for lab in set(labels):
            rows = c.execute("SELECT vec FROM windows WHERE label=? ORDER BY id DESC LIMIT 40", (lab,)).fetchall()
            if not rows:
                continue
            A = np.stack([np.frombuffer(r["vec"], dtype=np.float16) for r in rows]).astype(np.float32)
            k = int(np.argmin(np.sqrt(((A[:, None] - A[None]) ** 2).mean(axis=2)).sum(axis=1))) if len(A) > 2 else 0
            out[lab] = np.round(A[k], 3).tolist()
    return out


def stats():
    with db() as c:
        return {r["label"]: r["n"] for r in c.execute("SELECT label, COUNT(*) n FROM windows GROUP BY label")}


def predict(vec):
    X = _load()
    none = {"label": None, "confidence": 0, "ok": False, "top": []}
    if X is None or len(vec) != X.shape[1]:
        return none
    q = np.asarray(vec, dtype=np.float32)
    d = np.sqrt(((X - q) ** 2).mean(axis=1))
    L = len(_m["labs"])
    best = np.full(L, np.inf, dtype=np.float32)
    np.minimum.at(best, _m["y"], d)
    order = np.argsort(best)
    ref = float(np.median(d)) or 1e-6
    d0 = float(best[order[0]])
    d1 = float(best[order[1]]) if L > 1 else float("inf")
    conf = max(0.0, 1 - d0 / ref)
    ok = L > 1 and conf >= 0.35 and d0 / d1 < 0.88
    top = [{"label": _m["labs"][i], "score": round(max(0.0, 1 - float(best[i]) / ref), 2)} for i in order[:3]]
    return {"label": _m["labs"][order[0]], "confidence": round(conf, 2), "ok": bool(ok), "top": top}


# ---------------- words -> sentence ----------------
def lcs(a, b):
    dp = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i in range(len(a)):
        for j in range(len(b)):
            dp[i+1][j+1] = dp[i][j] + 1 if a[i] == b[j] else max(dp[i][j+1], dp[i+1][j])
    return dp[-1][-1]


SYM = {"জ্বর": "জ্বর এসেছে", "মাথাব্যথা": "মাথাব্যথা করছে", "পেটব্যথা": "পেটে ব্যথা করছে",
       "কাশি": "কাশি হচ্ছে", "বমি": "বমি হচ্ছে", "রক্ত": "রক্ত পড়ছে", "ব্যথা": "ব্যথা করছে"}
EMG = {"বাঁচান": "আমাকে বাঁচান", "আগুন": "এখানে আগুন লেগেছে", "পুলিশ": "পুলিশ দরকার",
       "বিপদ": "আমি বিপদে আছি", "আমি হারিয়ে গেছি": "আমি হারিয়ে গেছি", "অ্যাম্বুলেন্স": "অ্যাম্বুলেন্স দরকার"}
EDU = {"বুঝিনি": "আমি বুঝতে পারিনি", "বুঝেছি": "আমি বুঝেছি", "আবার বলুন": "দয়া করে আবার বলুন",
       "সাহায্য": "আমার সাহায্য দরকার", "কেন?": "কেন এমন হয়?", "কী?": "এটা কী?"}
HOSP = {"ডাক্তার": "আমি ডাক্তার দেখাতে চাই", "অ্যাপয়েন্টমেন্ট": "আমি অ্যাপয়েন্টমেন্ট নিতে চাই",
        "ওষুধ": "আমার ওষুধ দরকার", "ইনজেকশন": "আমার ইনজেকশন দরকার", "নার্স": "আমার নার্সের সাহায্য দরকার",
        "রিপোর্ট / টেস্ট": "আমার রিপোর্ট বা টেস্ট দরকার", "হাসপাতাল": "আমি হাসপাতালে যেতে চাই"}
NUM = {"এক": 1, "দুই": 2, "তিন": 3, "চার": 4, "পাঁচ": 5, "ছয়": 6, "সাত": 7, "আট": 8, "নয়": 9, "দশ": 10}
ITEM = ["জামা", "জুতা", "ব্যাগ", "পানি", "ভাত", "চা", "খাবার", "রুটি"]
QUES = {"কী?", "কোথায়?", "কখন?", "কেন?", "কত দাম?", "আপনি কেমন আছেন?"}

def compose(words):
    ws = [x for i, x in enumerate(words) if i == 0 or x != words[i-1]]
    best, bs = None, 0
    for p in PHR:
        sc = 2 * lcs(ws, p["seq"]) / (len(ws) + len(p["seq"]))
        if sc > bs: best, bs = p, sc
    if best and bs >= 0.85:
        svc = best["Service"] or None
        sent = best["Bangla_Sentence"]
        if any(x in EMG for x in ws):
            svc = "emergency"
            if not sent.startswith("জরুরি"): sent = "জরুরি: " + sent
        return {"sentence": sent, "service": svc, "matched": True}
    emg = [EMG[x] for x in ws if x in EMG]
    if emg:
        return {"sentence": "জরুরি: " + ", ".join(emg) + "। দয়া করে এখনই সাহায্য করুন।", "service": "emergency"}
    sym = [SYM[x] for x in ws if x in SYM]
    hosp = [HOSP[x] for x in ws if x in HOSP]
    if sym or hosp:
        parts = []
        if sym: parts.append("আমার " + " এবং ".join(sym))
        parts += hosp
        return {"sentence": ", ".join(parts) + "।", "service": "hospital"}
    edu = [EDU[x] for x in ws if x in EDU]
    if edu or "শিক্ষক" in ws:
        return {"sentence": "স্যার/ম্যাডাম, " + ", ".join(edu) + "।" if edu else "স্যার/ম্যাডাম, আমি কথা বলতে চাই।", "service": "education"}
    n = next((NUM[x] for x in ws if x in NUM), None)
    items = [x for x in ws if x in ITEM]
    if "কত দাম?" in ws and items:
        return {"sentence": f"{items[0]} এর দাম কত?", "service": None}
    if items or "কিনতে চাই" in ws or "অর্ডার" in ws:
        it = " ও ".join(items) if items else "জিনিস"
        q = f"{n}টি " if n else ""
        return {"sentence": f"আমি {q}{it} " + ("অর্ডার করতে চাই।" if "অর্ডার" in ws else "কিনতে চাই।"), "service": None}
    s = " ".join(x.rstrip("?") for x in ws)
    return {"sentence": s + ("?" if any(x in QUES for x in ws) else "।"), "service": None}



# ---------------- messages ----------------
def add_message(provider_id, user_id, sender, kind, text, payload=None):
    with db() as c:
        cur = c.execute("INSERT INTO messages(provider_id,user_id,sender,kind,text,payload,created) VALUES(?,?,?,?,?,?,?)",
                        (provider_id, user_id, sender, kind, text, json.dumps(payload or {}, ensure_ascii=False), time.time()))
        return cur.lastrowid


def _msg(r):
    d = dict(r)
    d["payload"] = json.loads(d.get("payload") or "{}")
    return d


def thread(user_id, provider_id, after=0):
    with db() as c:
        rows = c.execute("SELECT * FROM messages WHERE user_id=? AND provider_id=? AND id>? ORDER BY id", (user_id, provider_id, after)).fetchall()
    return [_msg(r) for r in rows]


def inbox(provider_id, after=0):
    with db() as c:
        rows = c.execute("""SELECT m.*, u.name AS user_name FROM messages m JOIN users u ON u.id=m.user_id
                            WHERE m.provider_id=? AND m.id>? ORDER BY m.id""", (provider_id, after)).fetchall()
    return [_msg(r) for r in rows]


STATUS_TEXT = {"accepted": "আপনার অর্ডার গ্রহণ করা হয়েছে।", "ready": "আপনার অর্ডার তৈরি, নিতে আসুন বা ডেলিভারির অপেক্ষা করুন।",
               "rejected": "দুঃখিত, এই অর্ডারটি এখন দেওয়া সম্ভব নয়।"}


def set_order_status(provider_id, message_id, status):
    with db() as c:
        m = c.execute("SELECT * FROM messages WHERE id=? AND provider_id=? AND kind='order'", (message_id, provider_id)).fetchone()
        if not m or status not in STATUS_TEXT:
            return False
        c.execute("UPDATE messages SET status=? WHERE id=?", (status, message_id))
    add_message(provider_id, m["user_id"], "provider", "status", STATUS_TEXT[status], {"order_id": message_id, "status": status})
    return True


# ---------------- স্বয়ংক্রিয় উত্তর (ডেমো সেবাদাতা) ----------------
def _has(t, *ks): return any(k in t for k in ks)


def auto_text(p, kind, text, payload):
    i = p.get("info", {}) or {}
    ty, name = p["type"], p["name"]
    t = text or ""
    if kind == "order":
        tot = (payload or {}).get("total", 0)
        its = ", ".join(f"{x['name']} × {x['qty']}" for x in (payload or {}).get("items", [])[:6])
        return f"ধন্যবাদ! আপনার অর্ডার পেয়েছি ({its})। মোট {tot} টাকা। {i.get('extra', 'শীঘ্রই পাঠানো হবে')}। ঠিকানা: {i.get('addr', '')}"
    if ty == "hospital":
        docs = i.get("docs", [])
        for d in docs:
            if d["name"].replace("ডা. ", "") in t or d["name"] in t:
                return f"{d['name']} ({d['spec']}) বসেন {d['days']}, {d['time']}। ফি {d['fee']} টাকা। আপনার সিরিয়াল নোট করা হয়েছে, নির্ধারিত সময়ের ১৫ মিনিট আগে আসুন।"
        if _has(t, "অ্যাম্বুলেন্স", "বুকে ব্যথা", "বুক", "জরুরি", "বিপদ", "অজ্ঞান", "রক্ত পড়"):
            return f"জরুরি অবস্থা! এখনই ৯৯৯ এ কল করুন অথবা আমাদের ফোন {p['phone']}। আমাদের জরুরি দল প্রস্তুত থাকবে। {i.get('addr', '')}"
        if _has(t, "জ্বর", "ব্যথা", "কাশি", "সর্দি", "বমি", "অসুস্থ", "পেট"):
            d = next((x for x in docs if "মেডিসিন" in x["spec"] or "সাধারণ" in x["spec"]), docs[0] if docs else None)
            s = f" {d['name']} ({d['spec']}) বসেন {d['days']}, {d['time']}।" if d else ""
            return "আপনার সমস্যাটি পেয়েছি, দ্রুত সুস্থ হয়ে উঠুন।" + s + " তীব্র হলে সরাসরি চলে আসুন।"
        if _has(t, "অ্যাপয়েন্টমেন্ট", "সিরিয়াল", "সময়"):
            ls = "; ".join(f"{d['name']} ({d['spec']}) {d['days']} {d['time']}" for d in docs[:3])
            return f"অ্যাপয়েন্টমেন্ট নেওয়া যাবে। {ls}। কোন ডাক্তারের সিরিয়াল চান, তাঁর নাম লিখুন।"
        if _has(t, "বধির", "লিখে"):
            return "আমরা লিখেই উত্তর দিচ্ছি, কোনো অসুবিধা নেই। কী সমস্যা, বলুন।"
        return f"{name}-এ স্বাগতম। আমরা খোলা: {i.get('hours', '')}। বিভাগ: {i.get('dept', '')}। কী সাহায্য করতে পারি?"
    if ty == "teacher":
        if _has(t, "বুঝতে পারিনি", "আবার", "বুঝিনি"):
            return f"ঠিক আছে, {i.get('sub', 'বিষয়টি')} আরও সহজ করে, ধাপে ধাপে লিখে দিচ্ছি। কোন অংশটা কঠিন লাগছে বলুন।"
        if _has(t, "প্রশ্ন"):
            return "অবশ্যই, আপনার প্রশ্নটি ইশারা দিয়ে বা শব্দ জুড়ে পাঠান। আমি লিখে উত্তর দেব।"
        if _has(t, "ধন্যবাদ", "বুঝেছি"):
            return f"আপনাকেও ধন্যবাদ! পরের ক্লাস: {i.get('time', '')}, {i.get('inst', '')}।"
        return f"{name} বলছি। আমি {i.get('inst', '')}-এ {i.get('sub', '')} পড়াই। ক্লাসের সময়: {i.get('time', '')}। আপনার কী জানার আছে?"
    items = p.get("menu", [])
    if _has(t, "দাম", "মেন্যু", "মেনু", "কী আছে"):
        return "আমাদের কিছু আইটেম: " + ", ".join(f"{m['name']} {m['price']} টাকা" for m in items[:4]) + "। অর্ডার করতে নম্বর বেছে নিন।"
    return f"{name}-এ স্বাগতম। খোলা: {i.get('hours', '')}। ঠিকানা: {i.get('addr', '')}। কী নিতে চান?"



# ---------------- ইশারা-উত্তর: প্রতিটি উত্তরের জন্য ছোট, গোছানো ইশারা-বাক্য (শুধু ডিকশনারির শব্দ) ----------------
import re as _re
_DIG = ["শূন্য", "এক", "দুই", "তিন", "চার", "পাঁচ", "ছয়", "সাত", "আট", "নয়"]
_BN2EN = {c: str(i) for i, c in enumerate("০১২৩৪৫৬৭৮৯")}


def _num(v):
    t = "".join(_BN2EN.get(ch, ch) for ch in str(v))
    d = _re.sub(r"\D", "", t)
    return [_DIG[int(ch)] for ch in d[:5]]


def _fix_words(ws):
    ok = {r["Bangla_Word"] for r in words()}
    return [w for w in ws if w in ok]


def sign_reply(p, kind, text, payload):
    i = p.get("info", {}) or {}
    ty = p["type"]; t = text or ""
    if kind == "order":
        pl = payload or {}
        g = ["ধন্যবাদ", "অর্ডার", "ঠিক আছে"]
        for it in (pl.get("items") or [])[:3]:
            g += [it.get("name", "")] + _num(it.get("qty", 1))
        g += ["টাকা"] + _num(pl.get("total", 0))
        m = _re.search(r"([০-৯0-9]+)\s*মিনিট", i.get("extra", "") or "")
        g += ["ডেলিভারি"] + (_num(m.group(1)) + ["মিনিট"] if m else ["আছে"])
        return _fix_words(g)
    if ty == "hospital":
        for d in i.get("docs", []):
            if d["name"].replace("ডা. ", "") in t or d["name"] in t:
                return _fix_words(["ডাক্তার", "সিরিয়াল", "ঠিক আছে", "ফি"] + _num(d.get("fee", "")) + ["টাকা"])
        if _has(t, "অ্যাম্বুলেন্স", "বুকে ব্যথা", "বুক", "জরুরি", "বিপদ", "অজ্ঞান", "রক্ত পড়"):
            return _fix_words(["বিপদ", "ফোন করুন", "নয়", "নয়", "নয়", "অ্যাম্বুলেন্স", "হাসপাতাল", "আসা"])
        if _has(t, "জ্বর", "ব্যথা", "কাশি", "সর্দি", "বমি", "অসুস্থ", "পেট"):
            return _fix_words(["বুঝেছি", "ডাক্তার", "আছে", "আসা"])
        if _has(t, "অ্যাপয়েন্টমেন্ট", "সিরিয়াল", "সময়"):
            return _fix_words(["ঠিক আছে", "অ্যাপয়েন্টমেন্ট", "ডাক্তার", "কোনটা"])
        if _has(t, "বধির", "লিখে"):
            return _fix_words(["কোনো সমস্যা নেই", "কী?", "কষ্ট"])
        return _fix_words(["স্বাগতম", "হাসপাতাল", "কী?", "দরকার"])
    if ty == "teacher":
        if _has(t, "বুঝতে পারিনি", "আবার", "বুঝিনি"):
            return _fix_words(["ঠিক আছে", "আবার দেখান", "কোনটা", "কষ্ট"])
        if _has(t, "প্রশ্ন"):
            return _fix_words(["ঠিক আছে", "প্রশ্ন", "লিখুন", "আমি", "উত্তর"])
        if _has(t, "ধন্যবাদ", "বুঝেছি"):
            return _fix_words(["ধন্যবাদ", "পরে", "ক্লাস", "আসা"])
        sub = [w for w in ["বাংলা", "গণিত", "ইংরেজি", "বিজ্ঞান", "ইতিহাস", "ভূগোল", "কম্পিউটার", "ধর্ম"] if w in (i.get("sub", "") or "")]
        return _fix_words(["আমি", "শিক্ষক"] + sub[:1] + ["পড়া", "ক্লাস", "প্রশ্ন", "কী?"])
    if _has(t, "দাম", "মেন্যু", "মেনু", "কী আছে"):
        return _fix_words(["দাম", "দেখান", "অর্ডার", "পাঠান"])
    return _fix_words(["স্বাগতম", "খাবার" if ty == "restaurant" else "দোকান", "কী?", "দরকার"])


def auto_reply(provider_id, user_id, kind, text, payload):
    p = provider(provider_id)
    if p:
        add_message(provider_id, user_id, "provider", "chat", auto_text(p, kind, text, payload), {"auto": True, "signs": sign_reply(p, kind, text, payload)})


PREFIX = {"hospital": "hosp", "restaurant": "rest", "shop": "shop", "teacher": "teach"}


def join_provider(d):
    ty = d["type"]
    if ty not in PREFIX: raise ValueError("ধরন ঠিক নয়")
    with db() as c:
        n = c.execute("SELECT COUNT(*) FROM providers WHERE type=?", (ty,)).fetchone()[0] + 1
        while c.execute("SELECT 1 FROM providers WHERE id=?", (f"{PREFIX[ty]}{n}",)).fetchone(): n += 1
        pid = f"{PREFIX[ty]}{n}"
        info = {k: d.get(k, "").strip()[:200] for k in ("addr", "hours", "extra", "inst", "edu", "exp", "sub", "time", "dept") if d.get(k)}
        menu, docs = [], []
        for ln in (d.get("lines", "") or "").split("\n")[:40]:
            parts = [x.strip() for x in ln.replace("،", ",").split(",")]
            if not parts[0]: continue
            if ty == "hospital":
                docs.append({"name": ("ডা. " + parts[0]) if not parts[0].startswith("ডা") else parts[0], "spec": parts[1] if len(parts) > 1 else "সাধারণ",
                             "days": parts[2] if len(parts) > 2 else "প্রতিদিন", "time": parts[3] if len(parts) > 3 else "সকাল ১০টা – দুপুর ১টা", "fee": parts[4] if len(parts) > 4 else "৫০০"})
            elif ty in ("restaurant", "shop"):
                try: price = int(parts[1].translate(str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")))
                except Exception: price = 0
                menu.append({"n": len(menu) + 1, "name": parts[0], "price": price})
        if docs: info["docs"] = docs
        c.execute("INSERT INTO providers(id,type,name,subtitle,phone,menu,info) VALUES(?,?,?,?,?,?,?)",
                  (pid, ty, d["name"].strip()[:80], d.get("subtitle", "").strip()[:80], d.get("phone", "").strip()[:30],
                   json.dumps(menu, ensure_ascii=False), json.dumps(info, ensure_ascii=False)))
    create_user(d["username"], d["name"].strip()[:80], d["password"], "provider", pid)
    return pid
