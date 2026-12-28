"""Account-scoped group ledger. Group queries only read shared bills and membership records."""
import hashlib
import hmac
import os
import secrets
import sqlite3
import time
from contextlib import contextmanager
from datetime import date
from pathlib import Path
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, SecretStr

router = APIRouter(prefix="/api/sharing")
COOKIE = "bachat_group_session"
LIFETIME = 30 * 86400
SCHEMA = """
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, username TEXT UNIQUE, salt BLOB, digest BLOB);
CREATE TABLE IF NOT EXISTS profiles(uid INTEGER PRIMARY KEY,email TEXT UNIQUE NOT NULL,name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS personal_workspaces(uid INTEGER PRIMARY KEY,version INTEGER NOT NULL,data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS auth_attempts(bucket BLOB PRIMARY KEY, period INTEGER, count INTEGER);
CREATE TABLE IF NOT EXISTS sessions(token BLOB PRIMARY KEY, uid INTEGER, expires INTEGER);
CREATE TABLE IF NOT EXISTS groups_(id TEXT PRIMARY KEY, name TEXT, owner INTEGER, invite TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS members(gid TEXT, uid INTEGER, PRIMARY KEY(gid,uid));
CREATE TABLE IF NOT EXISTS bills(id TEXT PRIMARY KEY, gid TEXT, payer INTEGER, label TEXT, amount INTEGER, day TEXT);
CREATE TABLE IF NOT EXISTS shares(bid TEXT, uid INTEGER, amount INTEGER, settled INTEGER DEFAULT 0, PRIMARY KEY(bid,uid));
"""

@contextmanager
def database():
    configured = os.getenv("BACHAT_SHARING_DB")
    if os.getenv("RENDER") and not configured:
        raise HTTPException(503, "Configure persistent shared-ledger storage on this server.")
    path = Path(configured) if configured else Path.home()/".bachatcopilot"/"sharing.sqlite3"
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path, timeout=10)
    db.row_factory = sqlite3.Row
    try:
        db.executescript(SCHEMA)
        with db:
            yield db
    finally:
        db.close()

class Credentials(BaseModel):
    username: str = Field(min_length=3, max_length=40, pattern=r"^[a-zA-Z0-9_.-]+$")
    password: SecretStr = Field(min_length=12, max_length=128)

class GroupName(BaseModel):
    name: str = Field(min_length=1,max_length=80)

class Code(BaseModel):
    code: str = Field(min_length=12,max_length=80)

class Bill(BaseModel):
    id: UUID
    label: str = Field(min_length=1,max_length=100)
    amount: int = Field(strict=True,gt=0,le=10**12)
    day: date
    members: list[int] = Field(min_length=1,max_length=100)

class Settlement(BaseModel):
    settled: bool

def token_hash(value):
    return hashlib.sha256(value.encode()).digest()

def account(request: Request):
    with database() as db:
        row = db.execute("SELECT u.id,u.username FROM users u JOIN sessions s ON u.id=s.uid WHERE s.token=? AND s.expires>?",(token_hash(request.cookies.get(COOKIE,"")),time.time())).fetchone()
    if row is None:
        raise HTTPException(401,"Sign in to your sharing account.")
    return dict(row)

def limit_auth(request, name, registering=False):
    # Record the attempt before expensive password work. One bucket per login name,
    # one per registration source, each with a fixed expiry.
    period=int(time.time())//600
    peer=request.client.host if request.client else "unknown"
    key=token_hash(("registration:"+peer) if registering else ("login:"+name))
    with database() as db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("DELETE FROM auth_attempts WHERE period<?",(period,))
        db.execute("INSERT INTO auth_attempts VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET count=count+1",(key,period))
        count=db.execute("SELECT count FROM auth_attempts WHERE bucket=?",(key,)).fetchone()[0]
    if count>30:
        raise HTTPException(429,"Too many attempts. Try again later.")

def password_hash(password,salt):
    return hashlib.scrypt(password.get_secret_value().encode(),salt=salt,n=2**15,r=8,p=1,maxmem=64*1024*1024)

def session(db,uid,request,response):
    token = secrets.token_urlsafe(32)
    db.execute("DELETE FROM sessions WHERE expires<=? OR token=?",(time.time(),token_hash(request.cookies.get(COOKIE,""))))
    db.execute("INSERT INTO sessions VALUES(?,?,?)",(token_hash(token),uid,int(time.time())+LIFETIME))
    response.set_cookie(COOKIE,token,max_age=LIFETIME,httponly=True,secure=bool(os.getenv("RENDER")) or request.url.scheme=="https" or request.headers.get("x-forwarded-proto")=="https",samesite="strict",path="/api/sharing")

@router.post("/register")
def register(body: Credentials,request: Request,response: Response):
    name=body.username.lower()
    limit_auth(request,name,registering=True)
    salt=secrets.token_bytes(16)
    digest=password_hash(body.password,salt)
    with database() as db:
        try:
            uid=db.execute("INSERT INTO users(username,salt,digest) VALUES(?,?,?)",(name,salt,digest)).lastrowid
        except sqlite3.IntegrityError:
            raise HTTPException(409,"Choose another username.")
        session(db,uid,request,response)
    return {"id":uid,"username":name}

@router.post("/login")
def login(body: Credentials,request: Request,response: Response):
    limit_auth(request,body.username.lower())
    with database() as db:
        row=db.execute("SELECT * FROM users WHERE username=?",(body.username.lower(),)).fetchone()
        digest=password_hash(body.password,row["salt"] if row else bytes(16))
        if not row or not hmac.compare_digest(row["digest"],digest):
            raise HTTPException(401,"Check your username and password.")
        session(db,row["id"],request,response)
        return {"id":row["id"],"username":row["username"]}

@router.post("/logout")
def logout(request: Request,response: Response):
    with database() as db:
        db.execute("DELETE FROM sessions WHERE token=?",(token_hash(request.cookies.get(COOKIE,"")),))
    response.delete_cookie(COOKIE,path="/api/sharing")
    return {"ok":True}

def membership(db,gid,uid):
    if not db.execute("SELECT 1 FROM members WHERE gid=? AND uid=?",(gid,uid)).fetchone():
        raise HTTPException(404,"Group unavailable.")

@router.get("/groups")
def groups(user=Depends(account)):
    with database() as db:
        rows=db.execute("SELECT g.id,g.name FROM groups_ g JOIN members m ON m.gid=g.id WHERE m.uid=? ORDER BY g.rowid",(user["id"],))
        return {"user":user,"groups":[dict(row) for row in rows]}

@router.post("/groups")
def create(body: GroupName,user=Depends(account)):
    name=body.name.strip()
    if not name:
        raise HTTPException(422,"Enter a group name.")
    gid=secrets.token_hex(16)
    with database() as db:
        db.execute("INSERT INTO groups_ VALUES(?,?,?,?)",(gid,name,user["id"],secrets.token_urlsafe(18)))
        db.execute("INSERT INTO members VALUES(?,?)",(gid,user["id"]))
    return {"id":gid}

@router.post("/join")
def join(body: Code,user=Depends(account)):
    with database() as db:
        db.execute("BEGIN IMMEDIATE")
        row=db.execute("SELECT id FROM groups_ WHERE invite=?",(body.code.strip(),)).fetchone()
        if not row:
            raise HTTPException(404,"Invite code unavailable.")
        db.execute("INSERT OR IGNORE INTO members VALUES(?,?)",(row["id"],user["id"]))
        return {"id":row["id"]}

@router.get("/groups/{gid}")
def detail(gid: str,user=Depends(account)):
    with database() as db:
        db.execute("BEGIN")
        membership(db,gid,user["id"])
        group=dict(db.execute("SELECT * FROM groups_ WHERE id=?",(gid,)).fetchone())
        if group["owner"]!=user["id"]:
            group.pop("invite")
        group["members"]=[dict(r) for r in db.execute("SELECT u.id,u.username FROM users u JOIN members m ON m.uid=u.id WHERE m.gid=? ORDER BY u.id",(gid,))]
        bills=[dict(r) for r in db.execute("SELECT id,label,amount,day,payer FROM bills WHERE gid=? ORDER BY day DESC,rowid DESC",(gid,))]
        indexed={bill["id"]:bill for bill in bills}
        balances={m["id"]:0 for m in group["members"]}
        for bill in bills:
            bill["shares"]=[]
        for r in db.execute("SELECT s.* FROM shares s JOIN bills b ON b.id=s.bid WHERE b.gid=? ORDER BY s.uid",(gid,)):
            bill=indexed[r["bid"]]
            bill["shares"].append({"uid":r["uid"],"amount":r["amount"],"settled":bool(r["settled"])})
            if not r["settled"]:
                balances[r["uid"]]-=r["amount"]
                balances[bill["payer"]]+=r["amount"]
        return {**group,"bills":bills,"balances":balances}

@router.post("/groups/{gid}/bills")
def post_bill(gid: str,body: Bill,user=Depends(account)):
    uid=user["id"]
    participants=sorted(set(body.members))
    label=body.label.strip()
    if not label or len(participants)!=len(body.members) or uid not in participants:
        raise HTTPException(422,"Provide a bill name and distinct participants including yourself.")
    bid=str(body.id)
    with database() as db:
        db.execute("BEGIN IMMEDIATE")
        membership(db,gid,uid)
        existing=db.execute("SELECT * FROM bills WHERE id=?",(bid,)).fetchone()
        if existing:
            original=[r[0] for r in db.execute("SELECT uid FROM shares WHERE bid=? ORDER BY uid",(bid,))]
            if (existing["gid"],existing["payer"],existing["label"],existing["amount"],existing["day"],original)!=(gid,uid,label,body.amount,body.day.isoformat(),participants):
                raise HTTPException(409,"Bill request changed. Refresh and review.")
            return {"id":bid}
        allowed={r[0] for r in db.execute("SELECT uid FROM members WHERE gid=?",(gid,))}
        if not allowed.issuperset(participants):
            raise HTTPException(422,"Choose current group members.")
        db.execute("INSERT INTO bills VALUES(?,?,?,?,?,?)",(bid,gid,uid,label,body.amount,body.day.isoformat()))
        amount,remainder=divmod(body.amount,len(participants))
        for i,member in enumerate(participants):
            share=amount+int(i<remainder)
            db.execute("INSERT INTO shares VALUES(?,?,?,?)",(bid,member,share,int(member==uid or share==0)))
    return {"id":bid}

@router.post("/groups/{gid}/bills/{bid}/shares/{member}")
def settle(gid: str,bid: str,member: int,body: Settlement,user=Depends(account)):
    with database() as db:
        db.execute("BEGIN IMMEDIATE")
        membership(db,gid,user["id"])
        row=db.execute("SELECT payer,s.amount FROM bills b JOIN shares s ON s.bid=b.id WHERE b.gid=? AND b.id=? AND s.uid=?",(gid,bid,member)).fetchone()
        if not row:
            raise HTTPException(404,"Share unavailable.")
        if user["id"] not in (row["payer"],member) or row["payer"]==member or row["amount"]==0:
            raise HTTPException(403,"Only the payer or debtor can update this share.")
        db.execute("UPDATE shares SET settled=? WHERE bid=? AND uid=?",(int(body.settled),bid,member))
    return {"ok":True}
