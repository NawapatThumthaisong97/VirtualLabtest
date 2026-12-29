"""SQLAdmin หลัง tailscale serve: ค่าที่ Ansible ตั้งให้เครื่อง production และด่าน Tailscale-User-Login"""
from pathlib import Path
from types import SimpleNamespace

import pytest
import yaml
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from jinja2 import Environment

from app.configs.settings import settings
from app.middlewares.admin_auth import AdminAuth
from app.middlewares.trusted_proxy import TrustedProxySchemeMiddleware

ROLE = Path(__file__).resolve().parents[4] / "ansible/roles/web-service"
SERVE_IP = "100.64.0.10"
OTHER_IP = "100.64.0.77"
ADMIN = "admin@dome.tu.ac.th"


def ansible_env() -> dict[str, str]:
    """ค่า ENVIRONMENT / TAILSCALE_* ที่ backend.env.j2 สร้างจาก default ของ role"""
    defaults = yaml.safe_load((ROLE / "defaults/main.yml").read_text(encoding="utf-8"))
    lines = [
        line for line in (ROLE / "templates/backend.env.j2").read_text(encoding="utf-8").splitlines()
        if line.startswith(("ENVIRONMENT=", "TAILSCALE_"))
    ]
    jinja = Environment(autoescape=True)
    values = {"webservice_bind_ip": SERVE_IP}
    for key in ("webservice_environment", "webservice_tailscale_trusted_proxy_cidrs"):
        values[key] = jinja.from_string(defaults[key]).render(values)
    return dict(jinja.from_string(line).render(values).split("=", 1) for line in lines)


@pytest.fixture
def production(monkeypatch):
    for key, value in ansible_env().items():
        monkeypatch.setattr(settings, key, value)


def allowed(client_ip: str, login: str | None) -> bool:
    headers = {"Tailscale-User-Login": login} if login else {}
    request = SimpleNamespace(client=SimpleNamespace(host=client_ip), headers=headers)
    return AdminAuth._check_tailscale_based_on_environment(request, ADMIN)


class TestAnsibleProduction:
    """Ansible deploys the backend as production"""

    def test_env(self):
        """Production, and only this machine's own IP is a trusted proxy"""
        assert ansible_env() == {
            "ENVIRONMENT": "production",
            "TAILSCALE_TRUSTED_PROXY_CIDRS_STR": f"{SERVE_IP}/32",
        }

    @pytest.mark.parametrize("client_ip, login, expected", [
        (SERVE_IP, ADMIN, True),
        (SERVE_IP, "someone@dome.tu.ac.th", False),
        (SERVE_IP, None, False),
        (OTHER_IP, ADMIN, False),
    ])
    def test_gate(self, production, client_ip, login, expected):
        """Only the matching user through tailscale serve passes, a forged header does not"""
        assert allowed(client_ip, login) is expected

    @pytest.mark.parametrize("cidrs", ["", "not-an-ip"])
    def test_closed_without_a_valid_proxy(self, production, monkeypatch, cidrs):
        """No valid proxy setting = SQLAdmin stays closed"""
        monkeypatch.setattr(settings, "TAILSCALE_TRUSTED_PROXY_CIDRS_STR", cidrs)
        assert allowed(SERVE_IP, ADMIN) is False


class TestScheme:
    """Links use https only behind the trusted proxy"""

    @pytest.mark.parametrize("client_ip, headers, scheme", [
        (SERVE_IP, {"X-Forwarded-Proto": "https"}, "https"),
        (SERVE_IP, {}, "http"),
        (OTHER_IP, {"X-Forwarded-Proto": "https"}, "http"),
    ])
    def test_scheme(self, production, client_ip, headers, scheme):
        """Scheme follows X-Forwarded-Proto from the proxy, the client IP is never changed"""
        app = FastAPI()
        app.add_middleware(TrustedProxySchemeMiddleware)

        @app.get("/")
        def show(request: Request):
            return [request.url.scheme, request.client.host]

        client = TestClient(app, client=(client_ip, 1234))
        assert client.get("/", headers={**headers, "X-Forwarded-For": "192.0.2.1"}).json() == [scheme, client_ip]
