import json
import unittest
from datetime import datetime, timezone
from pathlib import Path

from start_workflow import action_name, load_workflow, overwritten, ow_actions, raw_key, workflow_date

WORKFLOW = json.loads((Path(__file__).parent.parent / "workflows" / "teddy-bear-watch-edge.json").read_text())
ENV = {"OW_APIKEY": "u:k", "S3_ACCESS_KEY": "AK", "S3_SECRET_KEY": "SK", "GH_ACTIONS_TOKEN": "GT"}


class StartWorkflow(unittest.TestCase):
    def test_date_rolls_back_five_minutes_in_thai_time(self):
        self.assertEqual(workflow_date(datetime(2026, 12, 17, 17, 2, tzinfo=timezone.utc)), "2026-12-17")
        self.assertEqual(workflow_date(datetime(2026, 12, 17, 17, 6, tzinfo=timezone.utc)), "2026-12-18")

    def test_registers_only_openwhisk_actions(self):
        names = [n for n, _ in ow_actions(WORKFLOW, 512, 300000)]
        self.assertEqual(names, ["sensorstream-bear-fetch-data"])
        self.assertEqual(action_name(WORKFLOW, WORKFLOW["FunctionInvoke"]), names[0])

    def test_lambda_names_match_terraform_prefix(self):
        lambdas = [action_name(WORKFLOW, a) for a, spec in WORKFLOW["ActionList"].items()
                   if WORKFLOW["ComputeServers"][spec["FaaSServer"]]["FaaSType"] == "Lambda"]
        self.assertEqual(lambdas, ["sensorstream-bear-summarize"])

    def test_github_actions_reads_keys_from_its_own_secrets(self):
        # repo ของ Actions เป็น public: FaaSr ตัด key ออกจาก OVERWRITTEN ก่อนสั่งเฉพาะเมื่อ UseSecretStore เป็น true
        gh = WORKFLOW["ComputeServers"][WORKFLOW["ActionList"]["report"]["FaaSServer"]]
        self.assertEqual(gh["FaaSType"], "GitHubActions")
        self.assertIs(gh["UseSecretStore"], True)
        yml = (Path(__file__).parent.parent / "actions" / f"{action_name(WORKFLOW, 'report')}.yml").read_text()
        self.assertIn("secrets.S3_AccessKey", yml)

    def test_secrets_only_in_overwritten(self):
        o = overwritten(WORKFLOW, ENV)
        self.assertEqual(o["ComputeServers"]["OW"]["APIkey"], "u:k")
        self.assertEqual(o["DataStores"]["S3"]["SecretKey"], "SK")
        self.assertEqual((o["ComputeServers"]["AWS"]["AccessKey"], o["ComputeServers"]["AWS"]["SecretKey"]), ("AK", "SK"))
        self.assertNotIn("APIkey", WORKFLOW["ComputeServers"]["OW"])
        self.assertNotIn("SecretKey", WORKFLOW["ComputeServers"]["AWS"])
        self.assertEqual(o["ComputeServers"]["GH"]["Token"], "GT")
        self.assertNotIn("Token", WORKFLOW["ComputeServers"]["GH"])
        self.assertNotIn("SecretKey", WORKFLOW["DataStores"]["S3"])


    def test_raw_key_with_and_without_prefix(self):
        self.assertEqual(raw_key({}, "2026-12-20.csv"), "raw/2026-12-20.csv")
        self.assertEqual(raw_key({"S3_PREFIX": "stacks/capy/"}, "2026-12-20.csv"), "stacks/capy/raw/2026-12-20.csv")

    def test_workflow_from_env_wins_over_file(self):
        env = {"WORKFLOW_JSON": json.dumps({**WORKFLOW, "WorkflowName": "sensorstream-capy"}),
               "WORKFLOW_FILE": "/does/not/exist"}
        self.assertEqual(load_workflow(env)["WorkflowName"], "sensorstream-capy")
        path = Path(__file__).parent.parent / "workflows" / "teddy-bear-watch-edge.json"
        self.assertEqual(load_workflow({"WORKFLOW_FILE": str(path)}), WORKFLOW)


if __name__ == "__main__":
    unittest.main()
