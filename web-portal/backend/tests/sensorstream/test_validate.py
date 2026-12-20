"""
Sensorstream PR 4-3: กราฟ → JSON ของ FaaSr + กฎตรวจ
"""
import copy
import json
import uuid

import pytest

from app.models.sensorstream import SensorstreamRevision
from app.models.user import UserRole
from app.schemas.sensorstream_schema import Graph
from app.services import sensorstream_faasr as faasr
from tests.sensorstream.test_api import REPO, S, auth_settings, client, login  # noqa: F401  fixture

# stack ของน้องคาปิบาร่าแบบ Phase 3: fetch_data (OW) → summarize (Lambda) → report (Actions)
PHASE3 = {
    "nodes": [
        {"id": "n1", "kind": "device", "name": "home-cam", "props": {"detect": "teddy bear"}},
        {"id": "n2", "kind": "broker", "name": "mosquitto"},
        {"id": "n3", "kind": "bridge", "name": "bridge", "props": {"interval_seconds": "300"}},
        {"id": "n4", "kind": "openwhisk", "name": "fetch_data"},
        {"id": "n5", "kind": "lambda", "name": "summarize", "props": {"interval_seconds": "5"}},
        {"id": "n6", "kind": "github", "name": "report"},
        {"id": "n7", "kind": "datastore", "name": "sensor-data"},
    ],
    "edges": [
        {"id": "e1", "from": "n1", "to": "n2"}, {"id": "e2", "from": "n2", "to": "n3"},
        {"id": "e3", "from": "n3", "to": "n4"}, {"id": "e4", "from": "n4", "to": "n5"},
        {"id": "e5", "from": "n5", "to": "n6"}, {"id": "e6", "from": "n5", "to": "n7"},
    ],
}


def build(graph, slug="capy"):
    return faasr.build(slug, Graph.model_validate(graph))


def codes(graph, slug="capy"):
    return [i.code for i in build(graph, slug)[1]]


def edit(fn):
    g = copy.deepcopy(PHASE3)
    fn(g)
    return g


def node(g, nid):
    return next(n for n in g["nodes"] if n["id"] == nid)


class TestBuild:
    """Sensorstream FaaSr JSON"""

    def test_same_as_phase3(self):
        """Phase 3 graph builds the JSON that ran in production (only names / prefix / ref differ)"""
        payload, issues, interval = build(PHASE3, "capy")
        assert issues == [] and interval == 300
        real = json.loads((REPO / "sensorstream/workflows/teddy-bear-watch-edge.json").read_text())
        assert payload["WorkflowName"] == "sensorstream-capy"
        for action, spec in real["ActionList"].items():
            mine = payload["ActionList"][action]
            for key in ("FunctionName", "FaaSServer", "Type", "InvokeNext"):
                assert mine[key] == spec[key], (action, key)
            assert mine["Arguments"]["prefix"] == "stacks/capy"
            if "device" in spec.get("Arguments", {}):
                assert mine["Arguments"]["device"] == "capy-home-cam"
        assert payload["ActionList"]["summarize"]["Arguments"]["interval_seconds"] == 5
        for key in ("FunctionInvoke", "InvocationIDFromDate", "DefaultDataStore", "LoggingDataStore", "FaaSrLog",
                    "ComputeServers", "DataStores", "ActionContainers"):
            assert payload[key] == real[key], key
        assert set(payload["FunctionGitRepo"]) == set(real["FunctionGitRepo"])

    def test_no_secrets(self):
        """JSON never carries keys / tokens"""
        text = json.dumps(build(PHASE3)[0]).lower()
        for word in ("accesskey", "secretkey", "token", "apikey", "password"):
            assert word not in text

    def test_only_used_servers(self):
        """ComputeServers lists only platforms the stack uses"""
        g = edit(lambda g: (g["nodes"].__setitem__(4, {**node(g, "n5"), "kind": "openwhisk"}),
                            g["nodes"].__setitem__(5, {**node(g, "n6"), "kind": "openwhisk"})))
        payload, issues, _ = build(g)
        assert issues == [] and set(payload["ComputeServers"]) == {"OW"}

    def test_device_choice_with_two_devices(self):
        """Two devices: function must name one; it becomes <slug>-<device>"""
        def two(g):
            g["nodes"].append({"id": "n8", "kind": "device", "name": "office-cam"})
            g["edges"].append({"id": "e7", "from": "n8", "to": "n2"})
        g = edit(two)
        assert codes(g).count("missing_argument") == 2
        g = edit(lambda g: (two(g), node(g, "n4").setdefault("props", {}).update(device="office-cam"),
                            node(g, "n5")["props"].update(device="office-cam")))
        payload, issues, _ = build(g)
        assert issues == [] and payload["ActionList"]["fetch-data"]["Arguments"]["device"] == "capy-office-cam"


class TestRules:
    """Sensorstream validate rules"""

    @pytest.mark.parametrize("change,code", [
        (lambda g: g["edges"].append({"id": "x", "from": "n6", "to": "n4"}), "start_has_input"),
        (lambda g: g["edges"].append({"id": "x", "from": "n6", "to": "n5"}), "cycle"),
        (lambda g: node(g, "n4").update(name="train_model"), "unknown_function"),
        (lambda g: node(g, "n4").update(kind="lambda"), "platform_not_allowed"),
        (lambda g: node(g, "n6").update(kind="openwhisk") or g["edges"].append({"id": "x", "from": "n5", "to": "n6"}),
         "cloud_to_edge"),
        (lambda g: node(g, "n6").update(name="summarize"), "duplicate_function"),
        (lambda g: node(g, "n5")["props"].update(interval_seconds="five"), "bad_argument"),
        (lambda g: node(g, "n3")["props"].update(interval_seconds="60"), "bad_argument"),
        (lambda g: node(g, "n1").update(name="Home Cam"), "bad_name"),
        (lambda g: g["edges"].pop(0), "not_connected"),
        (lambda g: g["edges"].pop(3), "not_connected"),
        (lambda g: g["edges"].append({"id": "x", "from": "n1", "to": "n4"}), "edge_not_allowed"),
        (lambda g: g["edges"].append({"id": "x", "from": "n3", "to": "n5"}), "need_one_start"),
        (lambda g: g["nodes"].append({"id": "t", "kind": "trigger", "name": "Trigger"}), "not_supported"),
        (lambda g: g["nodes"].pop(1), "need_one"),
    ])
    def test_rule(self, change, code):
        """Each broken graph reports the expected issue"""
        g = copy.deepcopy(PHASE3)
        g["edges"] = [e for e in g["edges"] if any(n["id"] == e["to"] for n in g["nodes"])]
        change(g)
        g["edges"] = [e for e in g["edges"]
                      if {e["from"], e["to"]} <= {n["id"] for n in g["nodes"]}]
        payload, issues, _ = build(g)
        assert payload is None
        assert code in [i.code for i in issues], [i.message for i in issues]

    def test_issue_points_at_card(self):
        """Issue carries the card / edge id for the editor to highlight"""
        g = edit(lambda g: node(g, "n4").update(name="train_model"))
        issue = build(g)[1][0]
        assert issue.node_id == "n4"
        g = edit(lambda g: g["edges"].append({"id": "bad", "from": "n1", "to": "n4"}))
        assert build(g)[1][0].edge_id == "bad"

    def test_too_many_devices(self):
        """At most 2 devices"""
        def three(g):
            for i in range(2):
                g["nodes"].append({"id": f"d{i}", "kind": "device", "name": f"cam-{i}"})
                g["edges"].append({"id": f"de{i}", "from": f"d{i}", "to": "n2"})
        assert "too_many_devices" in codes(edit(three))

    def test_schema_errors_reported(self, monkeypatch):
        """Anything the FaaSr schema rejects is reported, not deployed"""
        monkeypatch.setattr(faasr, "workflow_name", lambda slug: "")
        assert "faasr_schema" in codes(PHASE3)


class TestApi:
    """Sensorstream validate API"""

    def test_validate_unsaved(self, db, client):
        """POST /validate returns valid + faasrJson"""
        _, h = login(db, UserRole.STUDENT)
        d = client.post(f"{S}/validate", headers=h, json={"graph": PHASE3, "slug": "capy"}).json()["data"]
        assert d["valid"] is True and d["issues"] == [] and d["intervalSeconds"] == 300
        assert d["faasrJson"]["ActionList"]["fetch-data"]["FaaSServer"] == "OW"

    def test_validate_reports_issues(self, db, client):
        """Invalid graph = 200 with issues (camelCase nodeId)"""
        _, h = login(db, UserRole.STUDENT)
        g = edit(lambda g: node(g, "n4").update(name="train_model"))
        d = client.post(f"{S}/validate", headers=h, json={"graph": g}).json()["data"]
        assert d["valid"] is False and d["faasrJson"] is None
        assert d["issues"][0]["nodeId"] == "n4" and d["issues"][0]["code"] == "unknown_function"

    def test_stack_validate_stores_json(self, db, client):
        """Stack validate stores JSON on the latest revision; faasr-json returns it"""
        _, h = login(db, UserRole.STUDENT)
        sid = client.post(f"{S}/stacks", headers=h, json={"name": "Capy", "slug": "capy", "graph": PHASE3}).json()["data"]["id"]
        assert client.post(f"{S}/stacks/{sid}/validate", headers=h).json()["data"]["valid"] is True
        rev = db.query(SensorstreamRevision).filter_by(stack_id=uuid.UUID(sid), revision=1).one()
        assert rev.faasr_json["WorkflowName"] == "sensorstream-capy"
        j = client.get(f"{S}/stacks/{sid}/faasr-json", headers=h).json()["data"]
        assert j == rev.faasr_json

    def test_faasr_json_invalid_400(self, db, client):
        """faasr-json on a broken stack = 400 stack_invalid"""
        _, h = login(db, UserRole.STUDENT)
        sid = client.post(f"{S}/stacks", headers=h, json={"name": "Empty"}).json()["data"]["id"]
        r = client.get(f"{S}/stacks/{sid}/faasr-json", headers=h)
        assert r.status_code == 400 and r.json()["error"]["code"] == "stack_invalid"

    def test_other_user_404(self, db, client):
        """Validate someone else's stack = 404"""
        _, owner = login(db, UserRole.STUDENT)
        _, other = login(db, UserRole.STUDENT)
        sid = client.post(f"{S}/stacks", headers=owner, json={"name": "Capy", "graph": PHASE3}).json()["data"]["id"]
        assert client.post(f"{S}/stacks/{sid}/validate", headers=other).status_code == 404
        assert client.get(f"{S}/stacks/{sid}/faasr-json", headers=other).status_code == 404
