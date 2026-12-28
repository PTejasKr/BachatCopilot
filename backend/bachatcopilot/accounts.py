"""Email accounts and versioned, owner-only personal workspaces."""
import hmac
import json
import secrets
import sqlite3

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, SecretStr

from .sharing import account, begin_write, database, limit_auth, password_hash, session

router = APIRouter(prefix="/api/sharing/account")

class Login(BaseModel):
    email: str = Field(max_length=254, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
    password: SecretStr = Field(min_length=12, max_length=128)

class Signup(Login):
    name: str = Field(min_length=1, max_length=60)

class Snapshot(BaseModel):
    version: int = Field(ge=0)
    data: dict

@router.post("/register")
def register(body: Signup, request: Request, response: Response):
    email = body.email.strip().lower()
    name = body.name.strip()
    if not name:
        raise HTTPException(422,"Enter your name.")
    limit_auth(request,email,registering=True)
    salt=secrets.token_bytes(16)
    digest=password_hash(body.password,salt)
    try:
        with database() as db:
            uid=db.execute("INSERT INTO users(username,salt,digest) VALUES(?,?,?) RETURNING id",
                           (name+" · "+secrets.token_hex(3),salt,digest)).fetchone()["id"]
            db.execute("INSERT INTO profiles(uid,email,name) VALUES(?,?,?)",(uid,email,name))
            session(db,uid,request,response)
    except sqlite3.IntegrityError:
        raise HTTPException(409,"An account already uses this email address.")
    return {"id":uid,"name":name,"email":email}

@router.post("/login")
def login(body: Login,request: Request,response: Response):
    email=body.email.strip().lower()
    limit_auth(request,email)
    with database() as db:
        row=db.execute("SELECT u.*,p.name,p.email FROM profiles p JOIN users u ON u.id=p.uid WHERE email=?",(email,)).fetchone()
        digest=password_hash(body.password,row["salt"] if row else bytes(16))
        if not row or not hmac.compare_digest(row["digest"],digest):
            raise HTTPException(401,"Check your email and password.")
        session(db,row["id"],request,response)
        return {key:row[key] for key in ("id","name","email")}

@router.get("/me")
def profile(user=Depends(account)):
    with database() as db:
        row=db.execute("SELECT uid AS id,name,email FROM profiles WHERE uid=?",(user["id"],)).fetchone()
    if not row:
        raise HTTPException(401,"Sign in with your workspace email.")
    return dict(row)

def check_owner(uid,user):
    if uid!=user["id"]:
        raise HTTPException(403,"Account changed. Sign in again.")

@router.get("/{uid}/workspace")
def read_workspace(uid:int,user=Depends(profile)):
    check_owner(uid,user)
    with database() as db:
        row=db.execute("SELECT version,data FROM personal_workspaces WHERE uid=?",(uid,)).fetchone()
    return {"version":row["version"],"data":json.loads(row["data"])} if row else {"version":0,"data":None}

@router.put("/{uid}/workspace")
def write_workspace(uid:int,body:Snapshot,user=Depends(profile)):
    check_owner(uid,user)
    payload=json.dumps(body.data,ensure_ascii=False,separators=(",",":"))
    if len(payload.encode())>8*1024*1024:
        raise HTTPException(413,"This workspace exceeds the 8 MB storage limit.")
    with database() as db:
        begin_write(db)
        row=db.execute("SELECT version FROM personal_workspaces WHERE uid=?",(uid,)).fetchone()
        if (row["version"] if row else 0)!=body.version:
            raise HTTPException(409,"This workspace changed on another device. Reopen it and retry.")
        version=body.version+1
        db.execute("INSERT INTO personal_workspaces VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET version=excluded.version,data=excluded.data",(uid,version,payload))
    return {"version":version}
