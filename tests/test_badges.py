"""稱號與成就：用範例資料算徽章、掛稱號、排行榜顯示稱號。"""
import os
import tempfile

os.environ.setdefault("DATA_DIR", tempfile.mkdtemp())
os.environ["SYNC_HOURS"] = ""
os.environ["POLL_MINUTES"] = "0"
os.environ["INVITE_CODE"] = "friends"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402


@pytest.fixture(scope="module")
def client():
    from app.main import app

    with TestClient(app) as c:
        yield c


def test_badges_and_title(client, monkeypatch):
    from app import badges
    monkeypatch.setattr(badges, "rain_hours", lambda dates, lat, lon: {})   # 測試不連網
    r = client.post("/api/register", json={"username": "badge_user", "password": "secret12", "invite": "friends"})
    h = {"Authorization": f"Bearer {r.json()['token']}"}
    client.post("/api/garmin/demo", headers=h)
    client.post("/api/sync", headers=h)
    client.put("/api/character", json={"species": "orc"}, headers=h)

    b = client.get("/api/badges", headers=h).json()
    assert b["total"] == len(badges.BADGES) and b["unlocked"] >= 1
    by = {x["id"]: x for x in b["badges"]}
    assert by["km100"]["unlocked"] and by["km100"]["date"]
    for x in b["badges"]:
        assert 0 <= x["progress"] <= x["target"]
        assert x["unlocked"] == (x["date"] is not None)

    locked = next(x["id"] for x in b["badges"] if not x["unlocked"])
    assert client.put("/api/title", json={"id": locked}, headers=h).status_code == 400   # 還沒解鎖不能掛
    assert client.put("/api/title", json={"id": "km100"}, headers=h).json()["title_name"] == "百里跑者"
    assert client.get("/api/game", headers=h).json()["title"]["name"] == "百里跑者"
    board = client.get("/api/leaderboard", headers=h).json()
    assert any(p.get("title") == "百里跑者" for p in board)
    client.put("/api/title", json={"id": None}, headers=h)
    assert client.get("/api/game", headers=h).json()["title"] is None


def test_hundred_badges_and_hidden_ones_stay_secret(client, monkeypatch):
    from app import badges
    monkeypatch.setattr(badges, "rain_hours", lambda dates, lat, lon: {})
    assert len(badges.BADGES) == 100 and len({b[0] for b in badges.BADGES}) == 100
    assert 10 <= len(badges.HIDDEN) <= 20
    r = client.post("/api/register", json={"username": "badge_user2", "password": "secret12", "invite": "friends"})
    h = {"Authorization": f"Bearer {r.json()['token']}"}
    b = client.get("/api/badges", headers=h).json()          # 沒有任何紀錄
    assert b["unlocked"] == 0 and b["total"] == 100
    for x in b["badges"]:
        if x["hidden"]:
            assert x["name"] == "？？？" and x["id"] not in ("",) and x["progress"] == 0   # 不洩漏名稱和條件


def test_rain_lookup_is_throttled(monkeypatch, tmp_path):
    """天氣網站查不到時，30 分鐘內不再重試；查得到時，最近兩天的資料 3 小時內不重查。"""
    from datetime import date, timedelta
    from app import badges
    monkeypatch.setattr(badges, "_cache_path", lambda: str(tmp_path / "w.json"))
    monkeypatch.setattr(badges, "_RAIN_TRY", {}); monkeypatch.setattr(badges, "_RAIN_OK", {})
    calls = []

    def down(url, timeout):
        calls.append(url); raise OSError("offline")
    monkeypatch.setattr(badges.urllib.request, "urlopen", down)
    today = date.today().isoformat()
    for _ in range(3):
        assert badges.rain_hours({today}, 25.03, 121.56) == {}
    assert len(calls) == 1

    class Resp:
        def __init__(self, d): self.d = d
        def __enter__(self): return self
        def __exit__(self, *a): pass
        def read(self):
            import json
            return json.dumps({"hourly": {"time": [f"{self.d}T{h:02d}:00" for h in range(24)], "precipitation": [1.0] * 24}}).encode()
    monkeypatch.setattr(badges, "_RAIN_TRY", {}); monkeypatch.setattr(badges, "_RAIN_OK", {}); calls.clear()
    monkeypatch.setattr(badges.urllib.request, "urlopen", lambda url, timeout: (calls.append(url), Resp(today))[1])
    for _ in range(3):
        assert badges.rain_hours({today}, 25.03, 121.56)[today][0] == 1.0
    assert len(calls) == 1
    old = (date.today() - timedelta(days=40)).isoformat()      # 新的舊日期還是會馬上去查
    badges.rain_hours({today, old}, 25.03, 121.56)
    assert len(calls) == 2
