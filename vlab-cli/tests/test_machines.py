import datetime

import pytest
from test_push import MACHINES

from vlab import machines, verify
from vlab.errors import VlabError


def test_reads_the_example():
    found = machines.parse(MACHINES, "x")
    assert list(found.machines) == ["webserver", "master"]
    assert found.machines["master"].targets[0].keys["AWS_ACCESS_KEY_ID"] == "aws_access_key_id"


@pytest.mark.parametrize(
    "before, after",
    [
        ("web@webserver", "-oProxyCommand=evil"),
        ("web@webserver", "web@-oProxyCommand=evil"),
        ("/opt/web-service", "/opt/../root"),
        ("docker-compose.prod.yml", "-x.yml"),
        ("service: backend", "service: --help"),
        ("service: backend", "service: backend\n    run: evil"),
        ("deploy/skypilot", "deploy/--all"),
        ("skypilot/aws-credentials", "aws-credentials"),
        ("[AWS_ACCESS_KEY_ID,", "[LD_PRELOAD,"),
        ("AWS_SECRET_ACCESS_KEY: aws_secret_access_key", "AWS_SECRET_ACCESS_KEY: aws_access_key_id"),
        ("https://00000000000000000000000000000000.r2.cloudflarestorage.com/fake", "https://evil.example/fake"),
        ("type: compose", "type: shell"),
        ("machines:", "machines: ["),
        ("machines:", "other:"),
    ],
)
def test_refuses_what_it_does_not_expect(before, after):
    assert before in MACHINES
    with pytest.raises(VlabError, match="is not valid"):
        machines.parse(MACHINES.replace(before, after, 1), "x")


def test_signature_matches_the_aws_example():
    """ตัวอย่าง GET Bucket (List Objects) ในเอกสาร Signature v4 ของ S3 key เป็นตัวอย่างของ AWS เอง"""
    now = datetime.datetime(2013, 5, 24, tzinfo=datetime.timezone.utc)
    headers = verify.sign(
        "https://examplebucket.s3.amazonaws.com/?max-keys=2&prefix=J", "us-east-1", "s3",
        "AKIAIOSFODNN7EXAMPLE", "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY", now)  # fmt: skip
    assert headers["Authorization"].endswith("Signature=34b48302e7b5fa45bde8084f4b7868a86f0a534bc59db6670ed5711ef69dc6f7")
