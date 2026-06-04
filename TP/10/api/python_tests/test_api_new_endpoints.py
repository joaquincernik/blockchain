# pylint: disable=missing-function-docstring,invalid-name
"""
Casos de prueba para los endpoints nuevos del TP10.
"""

import time

import pytest
import requests
from jsonschema import validate
from web3 import Web3
from web3.types import RPCEndpoint

from test_apiserver import (
    APPLICATION_JSON,
    fund_account,
    get_admin_account,
    get_contract_address,
    get_funder_account,
    get_w3,
    make_register_message,
    post_register,
    random_address,
    random_hash,
    send_register_tx,
    sign_typed_data,
    url,
    wait_for_registration_status,
)

import messages

contract_abi_schema = {
    "type": "object",
    "properties": {
        "factoryABI": {"type": "array"},
    },
    "required": ["factoryABI"],
}

registrations_list_item_schema = {
    "type": "object",
    "properties": {
        "address": {"type": "string"},
        "name": {"anyOf": [{"type": "string"}, {"type": "null"}]},
        "nonce": {"type": "integer"},
        "status": {"type": "string"},
    },
    "required": ["address", "name", "nonce", "status"],
}

registrations_list_schema = {
    "type": "array",
    "items": registrations_list_item_schema,
}

fonder_schema = {
    "type": "object",
    "properties": {
        "recibo": {"type": "object"},
    },
    "required": ["recibo"],
}

address_schema = {
    "type": "object",
    "properties": {
        "address": {"type": "string"},
    },
    "required": ["address"],
}

message_schema = {
    "type": "object",
    "properties": {
        "message": {"type": "string"},
    },
    "required": ["message"],
}


@pytest.fixture(autouse=True)
def mine_after_test():
    yield
    get_w3().provider.make_request(RPCEndpoint("evm_mine"), [])


# ---------------------------------------------------------------------------
# GET /contract-abi
# ---------------------------------------------------------------------------


def test_contract_abi() -> None:
    """Prueba que /contract-abi devuelva el ABI del contrato."""
    response = requests.get(url("contract-abi"), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    validate(instance=response.json(), schema=contract_abi_schema)
    assert len(response.json()["factoryABI"]) > 0


def test_contract_abi_has_expected_functions() -> None:
    """Prueba que el ABI contenga las funciones esperadas del contrato."""
    response = requests.get(url("contract-abi"), timeout=3)
    abi = response.json()["factoryABI"]
    functions = {
        entry["name"]
        for entry in abi
        if entry.get("type") == "function" and "name" in entry
    }
    expected = {"register", "authorize", "unauthorize", "create", "isAuthorized", "isRegistered"}
    assert expected.issubset(functions), (
        f"Faltan funciones en el ABI: {expected - functions}"
    )


# ---------------------------------------------------------------------------
# GET /admin/address
# ---------------------------------------------------------------------------


def test_admin_address() -> None:
    """Prueba que /admin/address devuelva la dirección del admin."""
    response = requests.get(url("admin", "address"), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    validate(instance=response.json(), schema=address_schema)
    addr = response.json()["address"]
    assert addr.startswith("0x") and len(addr) == 42


def test_admin_address_matches_known() -> None:
    """Prueba que la dirección del admin coincida con get_admin_account()."""
    admin = get_admin_account()
    response = requests.get(url("admin", "address"), timeout=3)
    assert response.json()["address"].lower() == admin.address.lower()


# ---------------------------------------------------------------------------
# GET /registrations
# ---------------------------------------------------------------------------


def test_registrations_list_structure() -> None:
    """Prueba que /registrations devuelva un array con items con la estructura correcta."""
    response = requests.get(url("registrations"), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    validate(instance=response.json(), schema=registrations_list_schema)


def test_registrations_list_with_data() -> None:
    """Prueba que /registrations incluya los creadores registrados."""
    contract_address = get_contract_address()
    account = fund_and_register(contract_address, "List Test User")
    assert wait_for_registration_status(account.address, "registered"), \
        "El estado no llegó a 'registered'"

    response = requests.get(url("registrations"), timeout=3)
    assert response.status_code == 200
    validate(instance=response.json(), schema=registrations_list_schema)
    found = [r for r in response.json() if r["address"].lower() == account.address.lower()]
    assert len(found) == 1, "La cuenta registrada no aparece en el listado"
    entry = found[0]
    assert entry["name"] == "List Test User"
    assert entry["nonce"] >= 1
    assert entry["status"] in ("pending", "registered")


# ---------------------------------------------------------------------------
# GET /fonder/:address
# ---------------------------------------------------------------------------


def test_fonder_valid_address() -> None:
    """Prueba que /fonder/:address fondee una cuenta nueva."""
    account = Web3().eth.account.create()
    balance_before = get_balance(account.address)
    assert balance_before == 0

    response = requests.get(url("fonder", account.address), timeout=15)
    assert response.status_code == 200
    validate(instance=response.json(), schema=fonder_schema)
    recibo = response.json()["recibo"]
    assert recibo["status"] == 1, "La transacción de fondeo no fue exitosa"


def test_fonder_balance_increased() -> None:
    """Prueba que el balance aumente exactamente en 100 ETH."""
    account = Web3().eth.account.create()
    response = requests.get(url("fonder", account.address), timeout=15)
    assert response.status_code == 200

    balance_after = get_balance(account.address)
    assert balance_after == Web3.to_wei(100, "ether"), \
        f"Balance esperado: 100 ETH, obtenido: {Web3.from_wei(balance_after, 'ether')} ETH"


def test_fonder_unknown_address() -> None:
    """Prueba que /fonder/:address funcione también para direcciones sin fondos."""
    account = Web3().eth.account.create()
    response = requests.get(url("fonder", account.address), timeout=15)
    assert response.status_code == 200
    assert response.json()["recibo"]["status"] == 1


def test_fonder_invalid_address() -> None:
    """Prueba que /fonder/:address rechace direcciones inválidas."""
    addresses = [
        "x",
        "0",
        "0x",
        "0x0",
        random_address()[:-1],
        random_address()[:-2],
        random_hash(),
    ]
    for address in addresses:
        response = requests.get(url("fonder", address), timeout=3)
        assert APPLICATION_JSON in response.headers["Content-type"]
        assert response.status_code == 400
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"].startswith(messages.INVALID_ADDRESS)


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


def get_balance(address: str) -> int:
    """Retorna el balance en wei de una dirección."""
    w3 = get_w3()
    return w3.eth.get_balance(Web3.to_checksum_address(address))
