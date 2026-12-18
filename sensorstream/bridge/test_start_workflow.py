import json
import unittest
from datetime import datetime, timezone
from pathlib import Path

from start_workflow import action_name, overwritten, ow_actions, workflow_date

WORKFLOW = json.loads((Path(__file__).parent.parent / "workflows" / "teddy-bear-watch-edge.json").read_text())
ENV = {"OW_APIKEY": "u:k", "S3_ACCESS_KEY": "AK", "S3_SECRET_KEY": "SK"}


class StartWorkflow(unittest.TestCase):
    def test_date_rolls_back_five_minutes_in_thai_time(self):
        self.assertEqual(workflow_date(datetime(2026, 12, 17, 17, 2, tzinfo=timezone.utc)), "2026-12-17")
        self.assertEqual(workflow_date(datetime(2026, 12, 17, 17, 6, tzinfo=timezone.utc)), "2026-12-18")

    def test_registers_every_openwhisk_action(self):
        names = [n for n, _ in ow_actions(WORKFLOW, 512, 300000)]
        self.assertEqual(names, ["teddy-bear-watch-fetch-data", "teddy-bear-watch-summarize", "teddy-bear-watch-report"])
        self.assertEqual(action_name(WORKFLOW, WORKFLOW["FunctionInvoke"]), names[0])

    def test_secrets_only_in_overwritten(self):
        o = overwritten(WORKFLOW, ENV)
        self.assertEqual(o["ComputeServers"]["OW"]["APIkey"], "u:k")
        self.assertEqual(o["DataStores"]["S3"]["SecretKey"], "SK")
        self.assertNotIn("APIkey", WORKFLOW["ComputeServers"]["OW"])
        self.assertNotIn("SecretKey", WORKFLOW["DataStores"]["S3"])


if __name__ == "__main__":
    unittest.main()
