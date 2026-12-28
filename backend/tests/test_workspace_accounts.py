from fastapi.testclient import TestClient
from bachatcopilot.api import app


def test_private_workspace_follows_email_session(tmp_path, monkeypatch):
    monkeypatch.setenv("BACHAT_SHARING_DB", str(tmp_path/"accounts.sqlite"))
    root="/api/sharing/account"
    alice,bob,phone=[TestClient(app) for _ in range(3)]
    credentials={"email":"A@example.test","password":"example-workspace-passphrase"}
    registered=alice.post(root+"/register",json={**credentials,"name":"Asha"})
    assert registered.status_code==200
    uid=registered.json()["id"]
    assert registered.json()["email"]=="a@example.test"
    assert alice.get(root+"/me").json()["name"]=="Asha"
    path=f"{root}/{uid}/workspace"
    snapshot={"version":0,"data":{"state":{"entries":[{"merchant":"Private groceries"}]}}}
    assert alice.put(path,json=snapshot).json()["version"]==1
    assert alice.put(path,json=snapshot).status_code==409
    assert phone.get(path).status_code==401
    assert phone.post(root+"/login",json={**credentials,"password":"incorrect-password"}).status_code==401
    assert phone.post(root+"/login",json=credentials).status_code==200
    assert phone.get(path).json()["data"]==snapshot["data"]
    other=bob.post(root+"/register",json={**credentials,"email":"b@example.test","name":"B"}).json()["id"]
    assert bob.get(f"{root}/{other}/workspace").json()["data"] is None
    assert bob.get(path).status_code==403
    assert bob.put(path,json=snapshot).status_code==403
    phone.post("/api/sharing/logout")
    assert phone.get(path).status_code==401
