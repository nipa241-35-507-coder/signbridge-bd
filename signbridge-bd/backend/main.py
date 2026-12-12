"""SignBridge BD server.  Run from the project folder:  uvicorn backend.main:app --reload"""
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from . import core

app = FastAPI(title="SignBridge BD")
core.init()


def me(x_token: str = Header(default="")):
    u = core.user_from_token(x_token)
    if not u:
        raise HTTPException(401, "লগইন করুন")
    return u


def provider_me(u=Depends(me)):
    if u["role"] != "provider":
        raise HTTPException(403, "শুধু সেবাদাতার জন্য")
    return u


class Cred(BaseModel): username: str; password: str
class Reg(Cred): name: str
class Vec(BaseModel): vec: list[float]
class Samples(BaseModel): label: str; vecs: list[list[float]]
class Words(BaseModel): words: list[str]
class Msg(BaseModel): provider_id: str; kind: str = "chat"; text: str; payload: dict = {}
class Reply(BaseModel): user_id: int; text: str
class Status(BaseModel): message_id: int; status: str


# ---- accounts ----
@app.post("/api/register")
def register(r: Reg):
    un = r.username.strip().lower()
    if len(un) < 3 or len(r.password) < 4 or not r.name.strip():
        raise HTTPException(400, "নাম, ইউজারনেম (৩+ অক্ষর) ও পাসওয়ার্ড (৪+ অক্ষর) দিন")
    try:
        core.create_user(un, r.name.strip(), r.password)
    except Exception:
        raise HTTPException(409, "এই ইউজারনেম আগে থেকেই আছে")
    tok, u = core.login(un, r.password)
    return {"token": tok, "user": u}


@app.post("/api/login")
def login(c: Cred):
    r = core.login(c.username, c.password)
    if not r:
        raise HTTPException(401, "ইউজারনেম বা পাসওয়ার্ড ভুল")
    return {"token": r[0], "user": r[1]}


@app.get("/api/me")
def whoami(u=Depends(me)): return u


# ---- dataset ----
@app.get("/api/signs")
def signs(u=Depends(me)): return core.words()


@app.get("/api/phrases")
def phrases(u=Depends(me)): return core.PHR


@app.get("/api/stats")
def stats(u=Depends(me)): return core.stats()


@app.post("/api/samples")
def add_samples(s: Samples, u=Depends(me)): return {"saved": core.add_samples(s.label, s.vecs, u["id"])}


@app.delete("/api/samples/{label}")
def del_samples(label: str, u=Depends(me)):
    core.delete_samples(label); return {"ok": True}


@app.post("/api/sign_motions")
def sign_motions(w: Words, u=Depends(me)): return core.motions(w.words[:40])


@app.post("/api/predict")
def predict(v: Vec, u=Depends(me)): return core.predict(v.vec)


@app.post("/api/compose")
def compose(w: Words, u=Depends(me)): return core.compose(w.words)


# ---- services ----
@app.get("/api/providers")
def providers(type: str | None = None, u=Depends(me)): return core.providers(type)


@app.get("/api/providers/{pid}")
def provider(pid: str, u=Depends(me)):
    p = core.provider(pid)
    if not p:
        raise HTTPException(404, "পাওয়া যায়নি")
    return p


@app.post("/api/messages")
def send(m: Msg, u=Depends(me)):
    if u["role"] != "user" or not core.provider(m.provider_id):
        raise HTTPException(400, "বার্তা পাঠানো যায়নি")
    mid = core.add_message(m.provider_id, u["id"], "user", m.kind, m.text, m.payload)
    core.auto_reply(m.provider_id, u["id"], m.kind, m.text, m.payload)
    return {"id": mid}


@app.get("/api/thread/{pid}")
def thread(pid: str, after: int = 0, u=Depends(me)): return core.thread(u["id"], pid, after)


# ---- provider dashboard ----
@app.get("/api/inbox")
def inbox(after: int = 0, u=Depends(provider_me)): return core.inbox(u["provider_id"], after)


@app.post("/api/reply")
def reply(r: Reply, u=Depends(provider_me)):
    return {"id": core.add_message(u["provider_id"], r.user_id, "provider", "chat", r.text)}


@app.post("/api/order_status")
def order_status(s: Status, u=Depends(provider_me)):
    if not core.set_order_status(u["provider_id"], s.message_id, s.status):
        raise HTTPException(400, "অর্ডার পাওয়া যায়নি")
    return {"ok": True}



class Join(BaseModel):
    type: str; name: str; username: str; password: str
    subtitle: str = ""; phone: str = ""; addr: str = ""; hours: str = ""; extra: str = ""
    inst: str = ""; edu: str = ""; exp: str = ""; sub: str = ""; time: str = ""; dept: str = ""; lines: str = ""


@app.post("/api/join")
def join(j: Join, u=Depends(me)):
    un = j.username.strip().lower()
    if len(un) < 3 or len(j.password) < 6 or len(j.name.strip()) < 2:
        raise HTTPException(400, "নাম, ইউজারনেম (৩+ অক্ষর) ও পাসওয়ার্ড (৬+ অক্ষর) দিন")
    d = j.model_dump(); d["username"] = un
    try:
        pid = core.join_provider(d)
    except ValueError as e:
        raise HTTPException(400, str(e))
    except Exception:
        raise HTTPException(409, "এই ইউজারনেম আগে থেকেই আছে")
    return {"id": pid}


app.mount("/", StaticFiles(directory=core.ROOT / "frontend", html=True), name="web")
