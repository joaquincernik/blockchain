# pylint: disable=missing-function-docstring,invalid-name
"""
Casos de prueba para endpoints públicos:
- GET /calls  (llamados públicos)
- GET /creators  (creadores autorizados)
- GET /admin/creators  (panel de admin)
"""

import time
from datetime import datetime

import pytest
import requests
from jsonschema import validate
from web3.types import RPCEndpoint

from test_apiserver import (
    APPLICATION_JSON,
    fund_account,
    get_contract_address,
    get_w3,
    make_register_message,
    post_create,
    post_register,
    send_create_tx,
    send_register_tx,
    sign_typed_data,
    url,
    wait_for_call_status,
    wait_for_registration_status,
    get_closing_time,
    make_call_id,
)

import messages

pytest_plugins = ["test_apiserver"]

# ---------------------------------------------------------------------------
# JSON Schemas
# ---------------------------------------------------------------------------

calls_list_item_schema = {
    "type": "object",
    "properties": {
        "callId": {"type": "string"},
        "title": {"anyOf": [{"type": "string"}, {"type": "null"}]},
        "description": {"anyOf": [{"type": "string"}, {"type": "null"}]},
        "status": {"type": "string"},
        "creator": {"type": "string"},
        "cfp": {"type": "string"},
        "closingTime": {"anyOf": [{"type": "string"}, {"type": "null"}]},
    },
    "required": ["callId", "title", "description", "status", "creator", "cfp", "closingTime"],
}

calls_list_schema = {
    "type": "array",
    "items": calls_list_item_schema,
}

creator_item_schema = {
    "type": "object",
    "properties": {
        "address": {"type": "string"},
        "name": {"anyOf": [{"type": "string"}, {"type": "null"}]},
        "nonce": {"anyOf": [{"type": "integer"}, {"type": "null"}]},
        "status": {"type": "string"},
    },
    "required": ["address", "name", "nonce", "status"],
}

creator_list_schema = {
    "type": "array",
    "items": creator_item_schema,
}

admin_creator_item_schema = {
    "type": "object",
    "properties": {
        "address": {"type": "string"},
        "name": {"anyOf": [{"type": "string"}, {"type": "null"}]},
        "nonce": {"anyOf": [{"type": "integer"}, {"type": "null"}]},
    },
    "required": ["address", "name", "nonce"],
}

admin_creators_schema = {
    "type": "object",
    "properties": {
        "authorized": {"type": "array", "items": admin_creator_item_schema},
        "pending": {"type": "array", "items": admin_creator_item_schema},
    },
    "required": ["authorized", "pending"],
}


# ---------------------------------------------------------------------------
# Fixture: mine block after each test
# ---------------------------------------------------------------------------

@pytest.fixture(autouse=True)
def mine_after_test():
    yield
    get_w3().provider.make_request(RPCEndpoint("evm_mine"), [])


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def fund_and_register(contract_address: str, name: str):
    """Crea una cuenta, la fondea, la registra on-chain y vía API."""
    from eth_account import Account
    account = Account().create()
    fund_account(account.address)
    send_register_tx(account)
    signature = sign_typed_data(*make_register_message(contract_address, name), account)
    response = post_register(account.address, signature, name)
    assert response.status_code == 200
    return account


# ---------------------------------------------------------------------------
# GET /calls — Llamados públicos
# ---------------------------------------------------------------------------


def test_calls_list_structure() -> None:
    """Verifica que GET /calls devuelva un array con items del schema correcto."""
    response = requests.get(url("calls"), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    validate(instance=response.json(), schema=calls_list_schema)


def test_calls_list_includes_created_calls(created_calls) -> None:
    """Verifica que los llamados creados por el fixture aparezcan en GET /calls."""
    response = requests.get(url("calls"), timeout=3)
    assert response.status_code == 200
    validate(instance=response.json(), schema=calls_list_schema)

    items = response.json()
    for call_id, data in created_calls.items():
        matches = [c for c in items if c["callId"].lower() == call_id.lower()]
        assert len(matches) >= 1, f"El llamado {call_id} no aparece en GET /calls"
        match = matches[0]
        assert match["creator"].lower() == data["account"].address.lower()
        assert match["title"] == data["title"]
        assert match["description"] == data["description"]
        assert match["status"] == "created"
        assert match["closingTime"] is not None


def test_calls_list_closing_time_format() -> None:
    """Verifica que closingTime sea ISO 8601 o null."""
    response = requests.get(url("calls"), timeout=3)
    assert response.status_code == 200
    for item in response.json():
        ct = item["closingTime"]
        if ct is not None:
            # Intenta parsear ISO 8601
            datetime.fromisoformat(ct.replace("Z", "+00:00"))


def test_calls_list_title_enrichment(authorized_accounts) -> None:
    """Crea un llamado via POST /create → send_create_tx y verifica que GET /calls tenga title/description."""
    account = authorized_accounts[0]
    title = f"Enrichment Test {int(time.time())}"
    description = f"Description {int(time.time())}"
    call_id = make_call_id(title, description)
    closing_time = get_closing_time()

    response = post_create(account, title, description)
    assert response.status_code == 201

    send_create_tx(account, call_id, closing_time)
    assert wait_for_call_status(call_id, "created"), "El llamado no alcanzó estado 'created'"

    response = requests.get(url("calls"), timeout=3)
    assert response.status_code == 200
    matches = [c for c in response.json() if c["callId"].lower() == call_id.lower()]
    assert len(matches) >= 1
    match = matches[0]
    assert match["title"] == title
    assert match["description"] == description


# ---------------------------------------------------------------------------
# GET /creators — Creadores autorizados públicos
# ---------------------------------------------------------------------------


def test_creators_list_structure() -> None:
    """Verifica que GET /creators devuelva un array con items del schema correcto."""
    response = requests.get(url("creators"), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    validate(instance=response.json(), schema=creator_list_schema)


def test_creators_includes_authorized(authorized_accounts) -> None:
    """Verifica que las cuentas autorizadas aparezcan en GET /creators."""
    response = requests.get(url("creators"), timeout=3)
    assert response.status_code == 200
    validate(instance=response.json(), schema=creator_list_schema)

    # Al menos la primera cuenta autorizada debe estar en la lista
    target = authorized_accounts[0].address.lower()
    found = [c for c in response.json() if c["address"].lower() == target]
    assert len(found) >= 1
    assert found[0]["status"] == "authorized"


def test_creators_includes_name_and_nonce(authorized_accounts) -> None:
    """Verifica que los creadores tengan name y nonce enriquecidos desde la BD."""
    response = requests.get(url("creators"), timeout=3)
    assert response.status_code == 200

    for item in response.json():
        assert "name" in item
        assert "nonce" in item
        # name puede ser null o string, nonce puede ser null o int
        if item["name"] is not None:
            assert isinstance(item["name"], str)
        if item["nonce"] is not None:
            assert isinstance(item["nonce"], int)


# ---------------------------------------------------------------------------
# GET /admin/creators — Panel de admin
# ---------------------------------------------------------------------------


def test_admin_creators_structure() -> None:
    """Verifica que GET /admin/creators devuelva {authorized: [...], pending: [...]}."""
    response = requests.get(url("admin/creators"), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    validate(instance=response.json(), schema=admin_creators_schema)


def test_admin_creators_authorized_matches_authorized_accounts(authorized_accounts) -> None:
    """Verifica que las cuentas autorizadas aparezcan en el array authorized."""
    response = requests.get(url("admin/creators"), timeout=3)
    assert response.status_code == 200
    data = response.json()

    target = authorized_accounts[0].address.lower()
    found = [c for c in data["authorized"] if c["address"].lower() == target]
    assert len(found) >= 1


def test_admin_creators_pending() -> None:
    """Crea una cuenta registrada (sin autorizar) y verifica que aparezca en pending."""
    contract_address = get_contract_address()
    account = fund_and_register(contract_address, "Pending Test")
    assert wait_for_registration_status(account.address, "registered"), \
        "El estado no llegó a 'registered'"

    response = requests.get(url("admin/creators"), timeout=3)
    assert response.status_code == 200
    data = response.json()

    target = account.address.lower()
    found = [c for c in data["pending"] if c["address"].lower() == target]
    assert len(found) >= 1, f"La cuenta {target} debería estar en pending"


def test_admin_creators_enrichment(authorized_accounts) -> None:
    """Verifica que los items tengan name y nonce enriquecidos."""
    response = requests.get(url("admin/creators"), timeout=3)
    assert response.status_code == 200
    data = response.json()

    for section in ("authorized", "pending"):
        for item in data[section]:
            assert "name" in item
            assert "nonce" in item
            if item["name"] is not None:
                assert isinstance(item["name"], str)
            if item["nonce"] is not None:
                assert isinstance(item["nonce"], int)
