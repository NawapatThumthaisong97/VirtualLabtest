"""
Sigma engine: rule parsing and compilation to LogsQL (attacks against a live stack: test_owasp_e2e.py)
"""
import re
from pathlib import Path

import pytest
import yaml

RULES_FILE = Path(__file__).resolve().parents[4] / "k8s/siem/layer5-detection/02-sigma-rules-cronjob.yaml"
DATA = next(yaml.safe_load_all(RULES_FILE.read_text(encoding="utf-8")))["data"]
RULES = {name: text for name, text in DATA.items() if name.endswith(".yml")}
ENGINE: dict = {"__name__": "sigma_engine"}
exec(DATA["sigma_logsql_engine.py"], ENGINE)


class TestRules:
    """Rule files"""

    @pytest.mark.parametrize("name", RULES)
    def test_parser_matches_real_yaml(self, name):
        """The dependency-free parser reads every rule exactly like PyYAML, and it compiles"""
        rule = ENGINE["parse_simple_sigma_yaml"](RULES[name])
        assert rule == yaml.safe_load(RULES[name])
        # CronJob รันทุก 2 นาที หน้าต่างของ rule เว็บต้องซ้อนกัน ไม่งั้นเหตุที่คาบเกี่ยวสองรอบหลุด
        web = rule["logsource"]["product"] == "web_portal"
        window = "4m" if "correlation" in rule else "150s" if web else "2m"
        assert ENGINE["compile_sigma_to_logsql"](rule).startswith(f"_time:{window} AND ")

    def test_every_owasp_2025_category_has_a_rule(self):
        """OWASP Top 10:2025, A01 to A10"""
        tags = {t for text in RULES.values() for t in yaml.safe_load(text)["tags"] if t.startswith("owasp.")}
        assert tags == {f"owasp.a{n:02d}" for n in range(1, 11)}

    def test_ids_are_unique(self):
        """Two rules never share an ID"""
        ids = [yaml.safe_load(text)["id"] for text in RULES.values()]
        assert len(ids) == len(set(ids))


class TestCompile:
    """Sigma to LogsQL"""

    def test_cluster_rule_keeps_its_meaning(self):
        """The original cluster rules still match category AND any keyword"""
        rule = yaml.safe_load(RULES["sigma_rule_01_container_shadow_access.yml"])
        assert ENGINE["compile_sigma_to_logsql"](rule) == (
            '_time:2m AND (("category":="SECURITY_VIOLATION" AND ("/etc/shadow" OR "/etc/sudoers")))'
        )

    def test_filter_and_threshold(self):
        """'and not filter' and a per-client threshold"""
        rule = {
            "detection": {
                "selection": {"status|gte": 500}, "filter": {"path|contains": "a.b"},
                "condition": "selection and not filter",
            },
            "correlation": {"type": "event_count", "group-by": "ip", "gte": 5},
        }
        assert ENGINE["compile_sigma_to_logsql"](rule) == (
            '_time:4m AND (("status":>=500) AND NOT ("path":~"a\\\\.b")) AND "ip":*'
            ' | stats by ("ip") count() as hits | filter hits:>=5'
        )

    @pytest.mark.parametrize("detection", [
        {"selection": {"x|endswith": "y"}, "condition": "selection"},
        {"selection": {"x": "y"}, "condition": "selection and missing"},
    ])
    def test_unsupported_rule_is_an_error(self, detection):
        """An unsupported modifier or name fails instead of silently matching nothing"""
        with pytest.raises((ValueError, KeyError)):
            ENGINE["compile_sigma_to_logsql"]({"detection": detection})

    def test_regexes_are_valid(self):
        """Every |re pattern compiles"""
        for text in RULES.values():
            for key, value in yaml.safe_load(text)["detection"]["selection"].items():
                if key.endswith("|re"):
                    re.compile(value)
