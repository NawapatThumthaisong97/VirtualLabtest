"""
Sensorstream PR 4-2b: สร้าง / ดู / บันทึก stack
"""
import uuid

import pytest

from app.configs.settings import settings
from app.models.sensorstream import SensorstreamRevision, SensorstreamStack
from app.models.user import UserRole
from tests.sensorstream.test_api import S, auth_settings, client, login  # noqa: F401  fixture

GRAPH = {
    "nodes": [
        {"id": "n1", "kind": "device", "x": 20, "y": 30, "name": "home-cam", "props": {"detect": "teddy bear"}},
        {"id": "n2", "kind": "openwhisk", "x": 260, "y": 30, "name": "fetch_data"},
        {"id": "n3", "kind": "lambda", "x": 500, "y": 30, "name": "summarize"},
    ],
    "edges": [{"id": "e1", "from": "n1", "to": "n2"}, {"id": "e2", "from": "n2", "to": "n3"}],
}


def create(client, h, **body):
    return client.post(f"{S}/stacks", headers=h, json={"name": "Capybara watch", "graph": GRAPH, **body})


class TestCreate:
    """Sensorstream create stack"""

    def test_create_draft(self, db, client):
        """Create = draft + revision 1, slug from name, graph round-trips with from/to"""
        _, h = login(db, UserRole.STUDENT)
        r = create(client, h)
        assert r.status_code == 201, r.text
        d = r.json()["data"]
        assert d["status"] == "draft" and d["latestRevision"] == 1 and d["deployedRevision"] is None
        assert d["slug"] == "capybara-watch"
        assert d["graph"]["edges"][0] == {"id": "e1", "from": "n1", "to": "n2"}
        assert d["graph"]["nodes"][0]["props"] == {"detect": "teddy bear"}
        assert db.query(SensorstreamRevision).filter_by(stack_id=d["id"]).count() == 1

    def test_slug_rules(self, db, client):
        """Own slug kept; taken / reserved slug = 409; Thai name gets a fallback slug"""
        _, h = login(db, UserRole.STUDENT)
        assert create(client, h, slug="capy").json()["data"]["slug"] == "capy"
        r = create(client, h, slug="capy")
        assert r.status_code == 409 and r.json()["error"]["code"] == "slug_taken"
        assert create(client, h, slug="bear").status_code == 409
        assert client.post(f"{S}/stacks", headers=h, json={"name": "เฝ้าน้อง"}).json()["data"]["slug"] == "stack"

    def test_same_name_gets_new_slug(self, db, client):
        """Second stack with the same name gets a suffixed slug"""
        _, a = login(db, UserRole.STUDENT)
        _, b = login(db, UserRole.STUDENT)
        first = create(client, a).json()["data"]["slug"]
        second = create(client, b).json()["data"]["slug"]
        assert first == "capybara-watch" and second.startswith("capybara-watch-") and len(second) <= 20

    @pytest.mark.parametrize("slug", ["Capy", "capy_1", "-x", "a" * 21])
    def test_bad_slug(self, db, client, slug):
        """Slug outside a-z0-9- (max 20) = 422"""
        _, h = login(db, UserRole.STUDENT)
        assert create(client, h, slug=slug).status_code == 422

    def test_limit(self, db, client, monkeypatch):
        """Max stacks per user (admin not limited)"""
        monkeypatch.setattr(settings, "SENSORSTREAM_MAX_STACKS", 2)
        _, h = login(db, UserRole.STUDENT)
        assert create(client, h).status_code == 201
        assert create(client, h).status_code == 201
        r = create(client, h)
        assert r.status_code == 409 and r.json()["error"]["code"] == "stack_limit"
        _, admin = login(db, UserRole.ADMIN)
        for _ in range(3):
            assert create(client, admin).status_code == 201


class TestGraphShape:
    """Sensorstream graph shape"""

    @pytest.mark.parametrize("graph,why", [
        ({"nodes": GRAPH["nodes"] + [GRAPH["nodes"][0]], "edges": []}, "Duplicate node id"),
        ({"nodes": GRAPH["nodes"], "edges": [{"id": "e1", "from": "n1", "to": "n9"}]}, "missing node"),
        ({"nodes": GRAPH["nodes"], "edges": [{"id": "e1", "from": "n1", "to": "n1"}]}, "itself"),
        ({"nodes": GRAPH["nodes"], "edges": [{"id": "e1", "from": "n1", "to": "n2"},
                                             {"id": "e2", "from": "n1", "to": "n2"}]}, "duplicates"),
        ({"nodes": GRAPH["nodes"], "edges": [{"id": "e1", "from": "n1", "to": "n2"},
                                             {"id": "e1", "from": "n2", "to": "n3"}]}, "Duplicate edge id"),
    ])
    def test_rejected_400(self, db, client, graph, why):
        """Broken graph = 400 invalid_graph"""
        _, h = login(db, UserRole.STUDENT)
        r = client.post(f"{S}/stacks", headers=h, json={"name": "x", "graph": graph})
        assert r.status_code == 400 and r.json()["error"]["code"] == "invalid_graph"
        assert why in r.json()["message"]

    def test_unknown_kind_and_too_big_422(self, db, client):
        """Unknown card kind / more than 50 cards = 422"""
        _, h = login(db, UserRole.STUDENT)
        bad = {"nodes": [{"id": "n1", "kind": "kafka"}], "edges": []}
        assert client.post(f"{S}/stacks", headers=h, json={"name": "x", "graph": bad}).status_code == 422
        big = {"nodes": [{"id": f"n{i}", "kind": "lambda"} for i in range(51)], "edges": []}
        assert client.post(f"{S}/stacks", headers=h, json={"name": "x", "graph": big}).status_code == 422


class TestReadSave:
    """Sensorstream read and save stack"""

    def test_list_and_get(self, db, client):
        """List shows only my stacks (not deleted); get returns latest graph"""
        _, h = login(db, UserRole.STUDENT)
        _, other = login(db, UserRole.STUDENT)
        mine = create(client, h, slug="mine").json()["data"]
        create(client, other, slug="theirs")
        gone = create(client, h, slug="gone").json()["data"]
        db.get(SensorstreamStack, uuid.UUID(gone["id"])).status = "deleted"
        db.flush()
        assert [s["slug"] for s in client.get(f"{S}/stacks", headers=h).json()["data"]] == ["mine"]
        d = client.get(f"{S}/stacks/{mine['id']}", headers=h).json()["data"]
        assert d["graph"]["nodes"][2]["name"] == "summarize"
        assert client.get(f"{S}/stacks/{gone['id']}", headers=h).status_code == 404

    def test_other_users_get_404(self, db, client):
        """Someone else's stack = 404 (no leak); admin can read but not save"""
        _, owner = login(db, UserRole.STUDENT)
        _, other = login(db, UserRole.STUDENT)
        _, admin = login(db, UserRole.ADMIN)
        sid = create(client, owner).json()["data"]["id"]
        assert client.get(f"{S}/stacks/{sid}", headers=other).status_code == 404
        assert client.put(f"{S}/stacks/{sid}", headers=other, json={"graph": GRAPH}).status_code == 404
        assert client.get(f"{S}/stacks/{sid}", headers=admin).status_code == 200
        assert client.put(f"{S}/stacks/{sid}", headers=admin, json={"graph": GRAPH}).status_code == 404
        assert client.get(f"{S}/stacks/{uuid.uuid4()}", headers=owner).status_code == 404

    def test_save_new_revision(self, db, client):
        """Save = new revision, rename optional, deployed revision unchanged"""
        _, h = login(db, UserRole.STUDENT)
        sid = create(client, h).json()["data"]["id"]
        stack = db.get(SensorstreamStack, uuid.UUID(sid))
        stack.status, stack.deployed_revision = "running", 1
        db.flush()
        g = {"nodes": GRAPH["nodes"][:2], "edges": GRAPH["edges"][:1]}
        r = client.put(f"{S}/stacks/{sid}", headers=h, json={"name": "Capy v2", "graph": g, "baseRevision": 1})
        d = r.json()["data"]
        assert r.status_code == 200 and d["latestRevision"] == 2 and d["deployedRevision"] == 1
        assert d["name"] == "Capy v2" and d["slug"] == "capybara-watch" and len(d["graph"]["nodes"]) == 2
        assert db.query(SensorstreamRevision).filter_by(stack_id=sid).count() == 2

    def test_stale_revision_409(self, db, client):
        """Saving on top of an old revision = 409 revision_conflict"""
        _, h = login(db, UserRole.STUDENT)
        sid = create(client, h).json()["data"]["id"]
        client.put(f"{S}/stacks/{sid}", headers=h, json={"graph": GRAPH, "baseRevision": 1})
        r = client.put(f"{S}/stacks/{sid}", headers=h, json={"graph": GRAPH, "baseRevision": 1})
        assert r.status_code == 409 and r.json()["error"]["code"] == "revision_conflict"

    @pytest.mark.parametrize("status", ["deploying", "deleting"])
    def test_locked_while_busy(self, db, client, status):
        """Cannot save while deploying / deleting"""
        _, h = login(db, UserRole.STUDENT)
        sid = create(client, h).json()["data"]["id"]
        db.get(SensorstreamStack, uuid.UUID(sid)).status = status
        db.flush()
        r = client.put(f"{S}/stacks/{sid}", headers=h, json={"graph": GRAPH})
        assert r.status_code == 409 and r.json()["error"]["code"] == "stack_locked"
