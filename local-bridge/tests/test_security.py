from __future__ import annotations

from fastapi.testclient import TestClient

from bridge.app import create_app

BASE = "http://127.0.0.1:8765"
ORIGIN = "http://127.0.0.1:5173"
MUTATION_HEADERS = {"Origin": ORIGIN, "X-Sorrisu-Bridge": "1"}


def client_for(services, verified=True):
    return TestClient(create_app(services, vault_verified=verified), base_url=BASE)


def test_health_only_reports_ok_after_vault_canary_passed(bridge_services):
    with client_for(bridge_services) as client:
        response = client.get("/v1/health")
    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "version": "1.1.0",
        "keyringBackend": "FakeWinVaultKeyring",
        "windowsCredentialManagerVerified": True,
        "persistence": "LOCAL_MACHINE",
    }


def test_health_refuses_success_if_vault_canary_failed(bridge_services):
    with client_for(bridge_services, verified=False) as client:
        response = client.get("/v1/health")
    assert response.status_code == 503
    assert response.json()["status"] == "error"


def test_host_allowlist_blocks_external_host_and_rebinding(bridge_services):
    with client_for(bridge_services) as client:
        external = client.get("/v1/health", headers={"Host": "attacker.example:8765"})
        rebinding = client.get(
            "/v1/health",
            headers={"Host": "127.0.0.1:8765", "Origin": "http://attacker.example"},
        )
    assert external.status_code == 403
    assert external.json()["error"] == "invalid_host"
    assert rebinding.status_code == 403
    assert rebinding.json()["error"] == "origin_not_allowed"


def test_unapproved_origin_is_rejected(bridge_services):
    with client_for(bridge_services) as client:
        response = client.get("/v1/accounts", headers={"Origin": "https://untrusted.example"})
    assert response.status_code == 403


def test_post_requires_bridge_header_and_allowed_origin(bridge_services, account):
    with client_for(bridge_services) as client:
        missing_header = client.post(
            f"/v1/accounts/{account.account_key}/sync",
            json={"uid": "900000001"},
            headers={"Origin": ORIGIN},
        )
        missing_origin = client.post(
            f"/v1/accounts/{account.account_key}/sync",
            json={"uid": "900000001"},
            headers={"X-Sorrisu-Bridge": "1"},
        )
    assert missing_header.status_code == 403
    assert missing_header.json()["error"] == "bridge_header_required"
    assert missing_origin.status_code == 403
    assert missing_origin.json()["error"] == "origin_required"


def test_post_and_delete_require_application_json(bridge_services, account):
    with client_for(bridge_services) as client:
        response = client.post(
            f"/v1/accounts/{account.account_key}/sync",
            content='{"uid":"900000001"}',
            headers={**MUTATION_HEADERS, "Content-Type": "text/plain"},
        )
    assert response.status_code == 415
    assert response.json()["error"] == "json_content_type_required"


def test_invalid_json_is_rejected_without_echoing_request_body(bridge_services, account):
    with client_for(bridge_services) as client:
        response = client.post(
            f"/v1/accounts/{account.account_key}/sync",
            content="{invalid",
            headers={**MUTATION_HEADERS, "Content-Type": "application/json"},
        )
    assert response.status_code == 422
    assert response.json() == {"error": "invalid_request"}


def test_cors_has_exact_origin_and_never_enables_credentials(bridge_services):
    with client_for(bridge_services) as client:
        response = client.options(
            "/v1/accounts",
            headers={
                "Origin": ORIGIN,
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type,x-sorrisu-bridge",
            },
        )
    assert response.headers.get("access-control-allow-origin") == ORIGIN
    assert "*" not in response.headers.get("access-control-allow-origin", "")
    assert "access-control-allow-credentials" not in response.headers


def test_uid_mismatch_does_not_call_hoyolab(bridge_services, account):
    with client_for(bridge_services) as client:
        response = client.post(
            f"/v1/accounts/{account.account_key}/sync",
            json={"uid": "800000001"},
            headers=MUTATION_HEADERS,
        )
    assert response.status_code == 409
    assert response.json()["status"] == "account_mismatch"
    assert bridge_services.hoyolab.calls == []


def test_account_listing_exposes_metadata_but_never_credentials(bridge_services, account, credentials):
    with client_for(bridge_services) as client:
        response = client.get("/v1/accounts")
    assert response.status_code == 200
    body = response.text
    assert account.account_key in body
    assert "900000001" in body
    assert "credentialExists" in body
    assert "test-only-ltuid-cookie" not in body
    assert "test-only-ltoken-cookie" not in body


def test_delete_removes_metadata_and_local_credentials_only(bridge_services, account, credentials):
    with client_for(bridge_services) as client:
        response = client.delete(
            f"/v1/accounts/{account.account_key}",
            headers={**MUTATION_HEADERS, "Content-Type": "application/json"},
        )
    assert response.status_code == 200
    assert "remote HoYoLAB session was not terminated" in response.json()["message"]
    assert bridge_services.accounts.find(account.account_key) is None
    assert credentials.has_account_credentials(account.account_key) is False
