from uuid import uuid4
from fastapi.testclient import TestClient
from bachatcopilot.api import app

ROOT = "/api/sharing"

def test_two_accounts_and_private_group_boundary(tmp_path, monkeypatch):
    monkeypatch.setenv("BACHAT_SHARING_DB", str(tmp_path/"groups.db"))
    alice, bob, outsider = [TestClient(app) for _ in range(3)]
    def signup(client, username):
        response=client.post(ROOT+"/register",json={"username":username,"password":"example-test-passphrase"})
        assert response.status_code==200, response.text
        return response.json()["id"]
    a=signup(alice,"alice")
    b=signup(bob,"bob")
    signup(outsider,"charlie")
    gid=alice.post(ROOT+"/groups",json={"name":"Trip"}).json()["id"]
    path=ROOT+"/groups/"+gid
    assert bob.get(path).status_code==404
    assert bob.get(ROOT+"/groups").json()["groups"]==[]
    invite=alice.get(path).json()["invite"]
    assert bob.post(ROOT+"/join",json={"code":invite}).json()["id"]==gid
    assert "invite" not in bob.get(path).json()
    payload={"id":str(uuid4()),"label":"Dinner","amount":10001,"day":"2026-01-01","members":[a,b]}
    for _ in range(2):
        assert alice.post(path+"/bills",json=payload).status_code==200
    billpath=path+"/bills/"+payload["id"]+"/shares/"+str(b)
    assert outsider.post(billpath,json={"settled":True}).status_code==404
    assert outsider.post(path+"/bills",json={**payload,"members":[3]}).status_code==404
    assert bob.get(path).json()["balances"]=={str(a):5000,str(b):-5000}
    assert len(bob.get(path).json()["bills"])==1
    assert bob.post(billpath,json={"settled":True}).status_code==200
    assert alice.get(path).json()["balances"]=={str(a):0,str(b):0}
    assert alice.post(billpath,json={"settled":False}).status_code==200
    assert bob.get(path).json()["balances"][str(b)]==-5000
    bob.post(ROOT+"/logout")
    assert bob.get(path).status_code==401
    second_phone=TestClient(app)
    assert second_phone.post(ROOT+"/login",json={"username":"bob","password":"example-test-passphrase"}).status_code==200
    assert second_phone.get(path).json()["bills"]==alice.get(path).json()["bills"]
