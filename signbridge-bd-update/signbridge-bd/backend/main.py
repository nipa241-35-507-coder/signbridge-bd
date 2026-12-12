import sqlite3, hashlib, secrets
from pathlib import Path
from fastapi import FastAPI, HTTPException, Header
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

BASE = Path(__file__).parent
DB = BASE / "signbridge.db"
app = FastAPI(title="SignBridge BD")

def db():
    c = sqlite3.connect(DB)
    c.row_factory = sqlite3.Row
    return c

with db() as c:
    c.executescript("""
    CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT, email TEXT UNIQUE, pw TEXT, salt TEXT, save_history INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER);
    CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY, user_id INTEGER, kind TEXT, side TEXT, text TEXT, confirmed INTEGER DEFAULT 0, created TEXT DEFAULT CURRENT_TIMESTAMP);
    """)

def hp(pw, salt):
    return hashlib.pbkdf2_hmac("sha256", pw.encode(), bytes.fromhex(salt), 200_000).hex()

def me(authorization):
    t = (authorization or "").replace("Bearer ", "")
    with db() as c:
        u = c.execute("SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token=?", (t,)).fetchone()
    if not u:
        raise HTTPException(401, "Please log in first")
    return u

def new_token(c, uid):
    t = secrets.token_urlsafe(32)
    c.execute("INSERT INTO sessions VALUES(?,?)", (t, uid))
    return t

class Reg(BaseModel):
    name: str
    email: str
    password: str

class Log(BaseModel):
    email: str
    password: str

class Msg(BaseModel):
    kind: str = "chat"
    side: str = "a"
    text: str

class Setting(BaseModel):
    save_history: bool

@app.post("/api/register")
def register(r: Reg):
    if "@" not in r.email or len(r.password) < 6 or not r.name.strip():
        raise HTTPException(400, "Name, valid email and a password of 6+ characters are required")
    salt = secrets.token_hex(16)
    try:
        with db() as c:
            uid = c.execute("INSERT INTO users(name,email,pw,salt) VALUES(?,?,?,?)",
                (r.name.strip(), r.email.lower().strip(), hp(r.password, salt), salt)).lastrowid
            return {"token": new_token(c, uid)}
    except sqlite3.IntegrityError:
        raise HTTPException(409, "This email is already registered")

@app.post("/api/login")
def login(r: Log):
    with db() as c:
        u = c.execute("SELECT * FROM users WHERE email=?", (r.email.lower().strip(),)).fetchone()
        if not u or not secrets.compare_digest(u["pw"], hp(r.password, u["salt"])):
            raise HTTPException(401, "Wrong email or password")
        return {"token": new_token(c, u["id"])}

@app.post("/api/logout")
def logout(authorization: str = Header(None)):
    with db() as c:
        c.execute("DELETE FROM sessions WHERE token=?", ((authorization or "").replace("Bearer ", ""),))
    return {"ok": True}

@app.get("/api/me")
def get_me(authorization: str = Header(None)):
    u = me(authorization)
    return {"name": u["name"], "email": u["email"], "save_history": bool(u["save_history"])}

@app.put("/api/settings")
def settings(s: Setting, authorization: str = Header(None)):
    u = me(authorization)
    with db() as c:
        c.execute("UPDATE users SET save_history=? WHERE id=?", (int(s.save_history), u["id"]))
    return {"ok": True}

@app.post("/api/messages")
def add_message(m: Msg, authorization: str = Header(None)):
    u = me(authorization)
    if not u["save_history"]:
        raise HTTPException(403, "Saving is off. Allow it in Profile first.")
    with db() as c:
        i = c.execute("INSERT INTO messages(user_id,kind,side,text) VALUES(?,?,?,?)",
            (u["id"], m.kind, m.side, m.text.strip())).lastrowid
    return {"id": i}

@app.put("/api/messages/{mid}/confirm")
def confirm(mid: int, authorization: str = Header(None)):
    u = me(authorization)
    with db() as c:
        c.execute("UPDATE messages SET confirmed=1 WHERE id=? AND user_id=?", (mid, u["id"]))
    return {"ok": True}

@app.get("/api/messages")
def list_messages(q: str = "", authorization: str = Header(None)):
    u = me(authorization)
    with db() as c:
        rows = c.execute("SELECT id,kind,side,text,confirmed,created FROM messages WHERE user_id=? AND text LIKE ? ORDER BY id DESC",
            (u["id"], "%" + q + "%")).fetchall()
    return [dict(r) for r in rows]

@app.delete("/api/messages")
def delete_messages(authorization: str = Header(None)):
    u = me(authorization)
    with db() as c:
        c.execute("DELETE FROM messages WHERE user_id=?", (u["id"],))
    return {"ok": True}

@app.get("/api/export")
def export(authorization: str = Header(None)):
    return list_messages("", authorization)

@app.get("/api/stats")
def stats(authorization: str = Header(None)):
    u = me(authorization)
    with db() as c:
        r = c.execute("SELECT COUNT(*) n, COALESCE(SUM(confirmed),0) k FROM messages WHERE user_id=? AND kind='chat'", (u["id"],)).fetchone()
    return {"total": r["n"], "confirmed": r["k"], "rate": round(100 * r["k"] / r["n"]) if r["n"] else 0}

app.mount("/", StaticFiles(directory=BASE.parent / "frontend", html=True), name="frontend")
