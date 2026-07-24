"""Casos de prueba unificados para el servidor de APIs del CFP."""

# pylint: disable=invalid-name,too-many-lines,redefined-outer-name
import hashlib
import json
import os
import time
from datetime import datetime, timezone
from os import urandom
from random import randrange
from typing import Optional

import pytest
import requests
import rlp
from rlp.sedes import binary, List as RLPList
from dateutil.parser import isoparse
from dateutil.relativedelta import relativedelta
from eth_account import Account
from eth_account.messages import encode_typed_data
from eth_account.signers.local import LocalAccount
from jsonschema import validate
from web3 import Web3
from web3.middleware import ExtraDataToPOAMiddleware
from web3.types import RPCEndpoint

import messages

TEST_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "test")

MERKLE_VERIFIER_SHA256 = "e31728f2b86cc1a7f14f1ecefaf8eefba10a0191576b318605dd0dfbd9ef683d"

# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------

@pytest.fixture(autouse=True)
def settle_hardhat():
    yield
    get_w3().provider.make_request(RPCEndpoint("evm_mine"), [])


@pytest.fixture(scope="session")
def authorized_accounts():
    contract_address = get_contract_address()
    admin = get_admin_account()
    created_accounts = []

    for _ in range(10):
        account = Account().create()
        fund_account(account.address)
        send_register_tx(account)
        signature = sign_typed_data(*make_register_message(contract_address, "Test User"), account)
        response = post_register(account.address, signature, "Test User")
        assert response.status_code == 200
        validate(instance=response.json(), schema=registration_status_schema)
        assert response.json()["status"] == "registered"
        created_accounts.append(account)

    for account in created_accounts:
        nonce = get_admin_nonce()
        resp = post_authorize(account.address, sign_typed_data(*make_authorize_message(contract_address, nonce, account.address), admin))
        assert resp.status_code == 200

    for account in created_accounts:
        assert wait_for_registration_status(
            account.address, "authorized"
        ), f"La cuenta {account.address} no fue autorizada en el tiempo esperado"

    return created_accounts


@pytest.fixture(scope="module")
def created_calls(authorized_accounts):
    factory, _ = get_factory_contract()
    result = {}
    for i, account in enumerate(authorized_accounts[:3]):
        title = f"Created-{_run_id}-{i}"
        description = f"Created call {_run_id}-{i}"
        response = post_create(account, title, description)
        assert response.status_code == 201, f"Failed to create call: {response.json()}"
        call_id = make_call_id(title, description)
        closing_time = int(time.time()) + 86400
        _send_creator_tx(
            account,
            factory.functions.create(
                bytes.fromhex(call_id[2:]),
                closing_time,
                ZERO_ADDRESS,
                0,
            )
        )
        result[call_id] = {
            "account": account,
            "title": title,
            "description": description,
        }
    return result


@pytest.fixture(scope="session")
def verifier_contract():
    sol_path = os.path.join(TEST_DIR, "MerkleVerifier.sol")
    with open(sol_path, "rb") as f:
        actual_sha256 = hashlib.sha256(f.read()).hexdigest()
    assert actual_sha256 == MERKLE_VERIFIER_SHA256, (
        f"MerkleVerifier.sol ha cambiado (SHA-256: {actual_sha256}). "
        "Recompilá el contrato, actualizá test/MerkleVerifier.json y "
        "la constante MERKLE_VERIFIER_SHA256 en este archivo. "
        "Ver test/README.md para instrucciones."
    )
    with open(os.path.join(TEST_DIR, "MerkleVerifier.json"), encoding="utf-8") as f:
        artifact = json.load(f)
    funder = get_funder_account()
    deploy_tx = (
        w3.eth.contract(
            abi=artifact["abi"],
            bytecode=artifact["bytecode"],
        )
        .constructor()
        .build_transaction(
            {
                "from": funder.address,
                "nonce": w3.eth.get_transaction_count(funder.address),
                "gas": 500000,
                "gasPrice": w3.to_wei("1", "gwei"),
            }
        )
    )
    signed = funder.sign_transaction(deploy_tx)
    tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash)
    return w3.eth.contract(
        address=receipt["contractAddress"],
        abi=artifact["abi"],
    )


@pytest.fixture(scope="module", autouse=True)
def sync_owner_nonce_after_direct_writes():
    yield
    w3_local = get_w3()
    _, owner = get_factory_contract()
    current = w3_local.eth.get_transaction_count(owner.address)
    w3_local.provider.make_request(RPCEndpoint("hardhat_setNonce"), [owner.address, hex(current - 2)])


# ---------------------------------------------------------------------------
# JSON Schemas
# ---------------------------------------------------------------------------

calls_created_schema = {
    "type": "object",
    "properties": {
        "creator": {"type": "string"},
        "cfp": {"type": "string"},
        "title": {"type": "string"},
        "description": {"type": "string"},
        "status": {"type": "string"},
    },
    "required": ["creator", "cfp", "title", "description", "status"],
}

calls_pending_schema = {
    "type": "object",
    "properties": {
        "title": {"type": "string"},
        "description": {"type": "string"},
        "status": {"type": "string"},
    },
    "required": ["title", "description", "status"],
}

proposal_data_schema = {
    "type": "object",
    "properties": {
        "sender": {"type": "string"},
        "blockNumber": {"anyOf": [{"type": "number"}, {"type": "string"}]},
        "timestamp": {"type": "string"},
        "estado": {"type": "string", "enum": ["open", "closed"]},
        "title": {"type": "string"},
        "description": {"type": "string"},
        "proof": {
            "type": "object",
            "additionalProperties": {"type": "array", "items": {"type": "string"}},
        },
    },
    "required": ["sender", "blockNumber", "timestamp", "estado"],
}


def single_field_schema(field, field_type="string"):
    return {
        "type": "object",
        "properties": {
            f"{field}": {"type": f"{field_type}"},
        },
        "required": [f"{field}"],
    }


message_schema = single_field_schema("message")
authorized_schema = single_field_schema("authorized", "boolean")
closing_time_schema = single_field_schema("closingTime")

register_proposal_schema = {
    "type": "object",
    "properties": {
        "message": {"type": "string"},
        "proposalId": {"type": "string"},
        "proof": {
            "type": "object",
            "additionalProperties": {"type": "array", "items": {"type": "string"}},
        },
    },
    "required": ["message", "proposalId", "proof"],
}
address_schema = single_field_schema("address")

registration_schema = {
    "type": "object",
    "properties": {
        "name": {"type": "string"},
        "nonce": {"type": "integer"},
        "status": {"type": "string"},
    },
    "required": ["name", "nonce", "status"],
}

registration_status_schema = {
    "type": "object",
    "properties": {
        "status": {"type": "string"},
    },
    "required": ["status"],
}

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


# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

DOMAIN_TEMPLATE = {
    "name": "CFP API",
    "version": "1",
    "chainId": 31337,
}

REGISTER_TYPES = {
    "RegisterRequest": [
        {"name": "operation", "type": "string"},
        {"name": "contract", "type": "address"},
        {"name": "nonce", "type": "uint256"},
        {"name": "name", "type": "string"},
    ],
}

ADMIN_TYPES = {
    "AdminActionRequest": [
        {"name": "operation", "type": "string"},
        {"name": "contract", "type": "address"},
        {"name": "nonce", "type": "uint256"},
        {"name": "target", "type": "address"},
    ],
}

CREATE_TYPES = {
    "CreateRequest": [
        {"name": "operation", "type": "string"},
        {"name": "contract", "type": "address"},
        {"name": "callId", "type": "bytes32"},
    ],
}

FACTORY_MINIMAL_ABI = [
    {
        "type": "function",
        "name": "register",
        "inputs": [],
        "outputs": [],
        "stateMutability": "nonpayable",
    },
    {
        "type": "function",
        "name": "authorize",
        "inputs": [{"name": "creator", "type": "address"}],
        "outputs": [],
        "stateMutability": "nonpayable",
    },
    {
        "type": "function",
        "name": "unauthorize",
        "inputs": [{"name": "creator", "type": "address"}],
        "outputs": [],
        "stateMutability": "nonpayable",
    },
    {
        "type": "function",
        "name": "isAuthorized",
        "inputs": [{"name": "account", "type": "address"}],
        "outputs": [{"type": "bool"}],
        "stateMutability": "view",
    },
    {
        "type": "function",
        "name": "isRegistered",
        "inputs": [{"name": "account", "type": "address"}],
        "outputs": [{"type": "bool"}],
        "stateMutability": "view",
    },
    {
        "type": "function",
        "name": "create",
        "inputs": [
            {"name": "callId", "type": "bytes32"},
            {"name": "timestamp", "type": "uint256"},
            {"name": "token", "type": "address"},
            {"name": "guaranteeAmount", "type": "uint256"},
        ],
        "outputs": [{"name": "", "type": "address"}],
        "stateMutability": "nonpayable",
    },
    {
        "type": "function",
        "name": "registerProposal",
        "inputs": [
            {"name": "callId", "type": "bytes32"},
            {"name": "proposal", "type": "bytes32"},
        ],
        "outputs": [],
        "stateMutability": "nonpayable",
    },
]

SERVER = "http://127.0.0.1:5000"
APPLICATION_JSON = "application/json"
WEB3_URI = os.environ.get("CFP_WEB3_URI", "http://127.0.0.1:8545")
ZERO_ADDRESS = "0x0000000000000000000000000000000000000000"
_run_id = os.urandom(4).hex()

w3 = Web3(Web3.HTTPProvider(WEB3_URI))
w3.middleware_onion.inject(ExtraDataToPOAMiddleware, layer=0)
w3.eth.account.enable_unaudited_hdwallet_features()


# ---------------------------------------------------------------------------
# Connection helpers
# ---------------------------------------------------------------------------

def get_w3() -> Web3:
    return w3


def get_factory_contract():
    mnemonic = os.environ.get("CFP_MNEMONIC")
    factory_address = get_contract_address()
    owner_account = w3.eth.account.from_mnemonic(mnemonic)
    factory_contract = w3.eth.contract(
        address=w3.to_checksum_address(factory_address),
        abi=FACTORY_MINIMAL_ABI,
    )
    return factory_contract, owner_account


def get_funder_account():
    mnemonic = os.environ.get("CFP_MNEMONIC")
    return w3.eth.account.from_mnemonic(mnemonic, account_path="m/44'/60'/0'/0/1")


def get_admin_account():
    mnemonic = os.environ.get("CFP_MNEMONIC_ADMIN", "")
    return w3.eth.account.from_mnemonic(mnemonic)


def fund_account(address: str) -> None:
    w3_local = get_w3()
    funder = get_funder_account()
    tx = {
        "from": funder.address,
        "to": address,
        "value": w3_local.to_wei("0.01", "ether"),
        "gas": 21000,
        "gasPrice": w3_local.to_wei("1", "gwei"),
        "nonce": w3_local.eth.get_transaction_count(funder.address),
    }
    signed = funder.sign_transaction(tx)
    tx_hash = w3_local.eth.send_raw_transaction(signed.raw_transaction)
    w3_local.eth.wait_for_transaction_receipt(tx_hash)


def send_register_tx(account: LocalAccount) -> None:
    w3_local = get_w3()
    factory, _ = get_factory_contract()
    tx = factory.functions.register().build_transaction(
        {
            "from": account.address,
            "nonce": w3_local.eth.get_transaction_count(account.address),
            "gas": 200000,
            "gasPrice": w3_local.to_wei("1", "gwei"),
        }
    )
    signed = account.sign_transaction(tx)
    tx_hash = w3_local.eth.send_raw_transaction(signed.raw_transaction)
    w3_local.eth.wait_for_transaction_receipt(tx_hash)


def wait_for_registration_status(
    address: str, expected_status: str, timeout: int = 15
) -> bool:
    deadline = time.time() + timeout
    while time.time() < deadline:
        resp = get_registration(address)
        if resp.status_code == 200 and resp.json().get("status") == expected_status:
            get_w3().provider.make_request(RPCEndpoint("evm_mine"), [])
            return True
        time.sleep(0.5)
    return False



# ---------------------------------------------------------------------------
# URL / Random helpers
# ---------------------------------------------------------------------------

def url(*segments: str) -> str:
    return f"{SERVER}/" + "/".join(s.strip("/") for s in segments)


def random_hex(length: int) -> str:
    return f"0x{urandom(length).hex()}"


def random_hash() -> str:
    return random_hex(32)


def random_address() -> str:
    return random_hex(20)


def random_signature() -> str:
    return random_hex(65)


def get_closing_time(past: bool = False) -> datetime:
    days: int = 1 + randrange(90)
    if past:
        days = -days
    hour: int = randrange(8, 18)
    return datetime.now(timezone.utc) + relativedelta(
        days=days, hour=hour, minute=0, second=0, microsecond=0
    )


def get_contract_address() -> str:
    response = requests.get(url("contract-address"), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    validate(instance=response.json(), schema=address_schema)
    return response.json()["address"]


def get_contract_owner() -> str:
    response = requests.get(url("contract-owner"), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    validate(instance=response.json(), schema=address_schema)
    return response.json()["address"]


def to_hex(value: bytes) -> str:
    h = value.hex()
    return h if h.startswith("0x") else "0x" + h


# ---------------------------------------------------------------------------
# EIP-712 helpers
# ---------------------------------------------------------------------------

def make_domain(contract_address: str) -> dict:
    return {**DOMAIN_TEMPLATE, "verifyingContract": contract_address.lower()}


def sign_typed_data(
    domain: dict, types: dict, message: dict, account: LocalAccount
) -> str:
    signable = encode_typed_data(domain, types, message)
    return to_hex(account.sign_message(signable).signature)


def make_register_message(contract_address: str, name: str):
    domain = make_domain(contract_address)
    message = {
        "operation": "register",
        "contract": contract_address.lower(),
        "nonce": 0,
        "name": name,
    }
    return domain, REGISTER_TYPES, message


def make_update_message(contract_address: str, nonce: int, name: str):
    domain = make_domain(contract_address)
    message = {
        "operation": "register",
        "contract": contract_address.lower(),
        "nonce": nonce,
        "name": name,
    }
    return domain, REGISTER_TYPES, message


def get_admin_nonce() -> int:
    response = requests.get(url("admin/nonce"), timeout=3)
    assert response.status_code == 200
    return response.json()["nonce"]


def make_authorize_message(
    contract_address: str, nonce: int, target_address: str
):
    domain = make_domain(contract_address)
    message = {
        "operation": "authorize",
        "contract": contract_address.lower(),
        "nonce": nonce,
        "target": target_address.lower(),
    }
    return domain, ADMIN_TYPES, message


def make_unauthorize_message(
    contract_address: str, nonce: int, target_address: str
):
    domain = make_domain(contract_address)
    message = {
        "operation": "unauthorize",
        "contract": contract_address.lower(),
        "nonce": nonce,
        "target": target_address.lower(),
    }
    return domain, ADMIN_TYPES, message


def make_create_message(contract_address: str, call_id: str):
    domain = make_domain(contract_address)
    message = {
        "operation": "create",
        "contract": contract_address.lower(),
        "callId": call_id.lower(),
    }
    return domain, CREATE_TYPES, message


# ---------------------------------------------------------------------------
# Merkle helpers
# ---------------------------------------------------------------------------

def make_call_id(title: str, description: str) -> str:
    sedes = RLPList([binary, binary])
    encoded = rlp.encode([title.encode("utf-8"), description.encode("utf-8")], sedes)
    return "0x" + Web3.keccak(encoded).hex()


def _hash_pair(a: bytes, b: bytes) -> bytes:
    if a <= b:
        return bytes(Web3.keccak(a + b))
    return bytes(Web3.keccak(b + a))


def _compute_merkle_root(leaves: list) -> bytes:
    n = len(leaves)
    if n == 1:
        return leaves[0]
    tree: list[bytes | None] = [None] * (2 * n - 1)
    for i in range(n):
        tree[2 * n - 2 - i] = leaves[i]
    for i in range(n - 2, -1, -1):
        left, right = tree[2 * i + 1], tree[2 * i + 2]
        assert left is not None and right is not None
        tree[i] = _hash_pair(left, right)
    assert tree[0] is not None
    return tree[0]


def compute_proposal_id(
    call_id: str, title: str, description: str, file_hashes: list
) -> str:
    call_leaf = bytes.fromhex(call_id[2:])
    title_leaf = bytes(Web3.keccak(text=title))
    desc_leaf = bytes(Web3.keccak(text=description))
    file_leaves = [bytes.fromhex(h[2:]) for h in file_hashes]
    leaves = sorted([call_leaf, title_leaf, desc_leaf] + file_leaves)
    return "0x" + _compute_merkle_root(leaves).hex()


def _merkle_proof_for(sorted_leaves: list, tree: list, leaf: bytes) -> list:
    n = len(sorted_leaves)
    pos = 2 * n - 2 - sorted_leaves.index(leaf)
    proof = []
    p = pos
    while p > 0:
        sibling = p + 1 if p % 2 == 1 else p - 1
        proof.append("0x" + tree[sibling].hex())
        p = (p - 1) // 2
    return proof


def compute_proposal_proofs(
    call_id: str, title: str, description: str, file_hashes: list
) -> dict:
    call_leaf = bytes.fromhex(call_id[2:])
    title_leaf = bytes(Web3.keccak(text=title))
    desc_leaf = bytes(Web3.keccak(text=description))
    file_leaves = [bytes.fromhex(h[2:]) for h in file_hashes]
    all_leaves = [call_leaf, title_leaf, desc_leaf] + file_leaves
    sorted_leaves = sorted(all_leaves)
    tree: list[bytes | None] = [None] * (2 * len(sorted_leaves) - 1)
    n = len(sorted_leaves)
    for i in range(n):
        tree[2 * n - 2 - i] = sorted_leaves[i]
    for i in range(n - 2, -1, -1):
        left, right = tree[2 * i + 1], tree[2 * i + 2]
        assert left is not None and right is not None
        tree[i] = _hash_pair(left, right)
    return {
        "0x" + leaf.hex(): _merkle_proof_for(sorted_leaves, tree, leaf)
        for leaf in all_leaves
    }


def verify_merkle_proof(proof: list, root: str, leaf_hex: str) -> bool:
    current = bytes.fromhex(leaf_hex[2:])
    for sibling in proof:
        current = _hash_pair(current, bytes.fromhex(sibling[2:]))
    return "0x" + current.hex() == root


# ---------------------------------------------------------------------------
# API request helpers
# ---------------------------------------------------------------------------

def post_authorize(address: str, signature: str):
    return requests.post(
        url("authorize", address), json={"signature": signature}, timeout=15
    )


def post_unauthorize(address: str, signature: str):
    return requests.post(
        url("unauthorize", address), json={"signature": signature}, timeout=15
    )


def get_registration(address: str):
    return requests.get(url("registrations", address), timeout=3)


def patch_registration(address: str, name: str, signature: str):
    return requests.patch(
        url("registrations", address),
        json={"name": name, "signature": signature},
        timeout=10,
    )


def post_register(address, signature, name="Test User"):
    return requests.post(
        url("register"),
        json={"address": address, "signature": signature, "name": name},
        timeout=30,
    )


def post_register_proposal(call_id, title, description, files=None):
    return requests.post(
        url("register-proposal"),
        json={
            "callId": call_id,
            "title": title,
            "description": description,
            "files": files if files is not None else [],
        },
        timeout=10,
    )


def get_proposal_data(call_id, proposal):
    return requests.get(url("proposal-data", f"{call_id}/{proposal}"), timeout=3)


def post_verify_proof(proposal_id, leaf, proof):
    return requests.post(
        url("verify-proof"),
        json={"proposalId": proposal_id, "leaf": leaf, "proof": proof},
        timeout=10,
    )


def post_create(account: LocalAccount, title: str, description: str):
    call_id = make_call_id(title, description)
    factory, _ = get_factory_contract()
    signature = sign_typed_data(*make_create_message(factory.address, call_id), account)
    return requests.post(
        url("create"),
        json={
            "callId": call_id,
            "title": title,
            "description": description,
            "signature": signature,
        },
        timeout=10,
    )


def fund_and_register(contract_address: str, name: str):
    account = Account().create()
    fund_account(account.address)
    send_register_tx(account)
    signature = sign_typed_data(*make_register_message(contract_address, name), account)
    response = post_register(account.address, signature, name)
    assert response.status_code == 200
    return account


# ---------------------------------------------------------------------------
# On-chain state test helpers
# ---------------------------------------------------------------------------

def _send_owner_tx(fn) -> None:
    w3_local = get_w3()
    _, owner = get_factory_contract()
    estimated_gas = fn.estimate_gas({"from": owner.address})
    tx = fn.build_transaction(
        {
            "from": owner.address,
            "nonce": w3_local.eth.get_transaction_count(owner.address),
            "gas": int(estimated_gas * 1.3),
            "gasPrice": w3_local.to_wei("1", "gwei"),
        }
    )
    signed = owner.sign_transaction(tx)
    tx_hash = w3_local.eth.send_raw_transaction(signed.raw_transaction)
    w3_local.eth.wait_for_transaction_receipt(tx_hash)


def _send_creator_tx(account: LocalAccount, fn) -> None:
    w3_local = get_w3()
    estimated_gas = fn.estimate_gas({"from": account.address})
    tx = fn.build_transaction(
        {
            "from": account.address,
            "nonce": w3_local.eth.get_transaction_count(account.address),
            "gas": int(estimated_gas * 1.3),
            "gasPrice": w3_local.to_wei("1", "gwei"),
        }
    )
    signed = account.sign_transaction(tx)
    tx_hash = w3_local.eth.send_raw_transaction(signed.raw_transaction)
    w3_local.eth.wait_for_transaction_receipt(tx_hash)


def send_authorize_tx(address: str) -> None:
    factory, _ = get_factory_contract()
    _send_owner_tx(factory.functions.authorize(address))


def send_unauthorize_tx(address: str) -> None:
    factory, _ = get_factory_contract()
    _send_owner_tx(factory.functions.unauthorize(address))


def get_balance(address: str) -> int:
    w3_local = get_w3()
    return w3_local.eth.get_balance(Web3.to_checksum_address(address))


# ===================================================================
# SECCIÓN 1: Registración
# ===================================================================

def test_authorized_unknown_address() -> None:
    for _ in range(10):
        response = requests.get(url("authorized", random_address()), timeout=3)
        assert APPLICATION_JSON in response.headers["Content-type"]
        assert response.status_code == 200
        validate(instance=response.json(), schema=authorized_schema)
        assert response.json()["authorized"] is False


def test_authorized_invalid_address() -> None:
    addresses = [
        "x", "0", "0x", "0x0",
        random_address()[:-1], random_address()[:-2], random_hash(),
    ]
    for address in addresses:
        response = requests.get(url("authorized", address), timeout=3)
        assert APPLICATION_JSON in response.headers["Content-type"]
        assert response.status_code == 400
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"].startswith(messages.INVALID_ADDRESS)


def test_register_again(authorized_accounts) -> None:
    contract_address = get_contract_address()
    for account in authorized_accounts:
        msg = make_register_message(contract_address, "Test User")
        signature = sign_typed_data(*msg, account)
        response = post_register(account.address, signature, "Test User")
        assert response.status_code == 403
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"].startswith(messages.ALREADY_IN_SYSTEM)


def test_register_invalid_address() -> None:
    signature = random_signature()
    addresses = [
        "x", "0", "0x", "0x0",
        random_address()[:-1], random_address()[:-2], random_hash(),
    ]
    for address in addresses:
        response = post_register(address, signature)
        assert APPLICATION_JSON in response.headers["Content-type"]
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"].startswith(messages.INVALID_ADDRESS)
        assert response.status_code == 400


def test_register_invalid_signature() -> None:
    contract_address = get_contract_address()
    account = Account().create()
    msg = make_register_message(contract_address, "Test User")
    overlong_sig = sign_typed_data(*msg, account) + "ab"
    invalid = [
        random_hash(), random_address(), random_hex(32), overlong_sig, "signature",
    ]
    for signature in invalid:
        response = post_register(account.address, signature)
        assert APPLICATION_JSON in response.headers["Content-type"]
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"].startswith(messages.INVALID_SIGNATURE)
        assert response.status_code == 400


def test_register_transition() -> None:
    contract_address = get_contract_address()
    account = Account().create()
    fund_account(account.address)
    send_register_tx(account)
    msg = make_register_message(contract_address, "Transition User")
    response = post_register(
        account.address, sign_typed_data(*msg, account), "Transition User"
    )
    assert response.status_code == 200
    assert response.json()["status"] == "registered"
    assert wait_for_registration_status(
        account.address, "registered"
    ), "El estado no se actualizó a 'registered' en el tiempo esperado"


def test_register_invalid_mimetype() -> None:
    account = Account().create()
    signature = random_signature()
    response = requests.post(
        url("register"),
        data={"address": account.address, "signature": signature},
        timeout=10,
    )
    assert APPLICATION_JSON in response.headers["Content-type"]
    validate(instance=response.json(), schema=message_schema)
    assert response.status_code == 400
    assert response.json()["message"].startswith(messages.INVALID_MIMETYPE)


def test_register_missing_field() -> None:
    account = Account().create()
    signature = random_signature()
    cases = [
        {"address": account.address, "signature": signature},
        {"address": account.address, "name": "Test"},
        {"signature": signature, "name": "Test"},
        {},
    ]
    for body in cases:
        response = requests.post(url("register"), json=body, timeout=10)
        assert APPLICATION_JSON in response.headers["Content-type"]
        validate(instance=response.json(), schema=message_schema)
        assert response.status_code == 400
        assert response.json()["message"] == messages.MISSING_FIELD


def test_register_empty_name() -> None:
    contract_address = get_contract_address()
    account = Account().create()
    msg = make_register_message(contract_address, "")
    signature = sign_typed_data(*msg, account)
    response = post_register(account.address, signature, "")
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 400
    validate(instance=response.json(), schema=message_schema)
    assert response.json()["message"] == messages.INVALID_NAME


def test_authorized(authorized_accounts) -> None:
    for account in authorized_accounts:
        response = requests.get(url("authorized", account.address), timeout=3)
        assert APPLICATION_JSON in response.headers["Content-type"]
        assert response.status_code == 200
        validate(instance=response.json(), schema=authorized_schema)
        assert response.json()["authorized"]


def test_get_registration(authorized_accounts) -> None:
    for account in authorized_accounts:
        response = get_registration(account.address)
        assert APPLICATION_JSON in response.headers["Content-type"]
        assert response.status_code == 200
        validate(instance=response.json(), schema=registration_schema)
        assert response.json()["name"] == "Test User"
        assert response.json()["nonce"] == 1
        assert response.json()["status"] == "authorized"


def test_admin_nonce() -> None:
    nonce = get_admin_nonce()
    assert isinstance(nonce, int) and nonce >= 1


def test_get_registration_unknown_address() -> None:
    for _ in range(5):
        response = get_registration(random_address())
        assert APPLICATION_JSON in response.headers["Content-type"]
        assert response.status_code == 200
        validate(instance=response.json(), schema=registration_status_schema)
        assert response.json()["status"] == "pending"


def test_get_registration_invalid_address() -> None:
    addresses = [
        "x", "0", "0x", "0x0",
        random_address()[:-1], random_address()[:-2], random_hash(),
    ]
    for address in addresses:
        response = get_registration(address)
        assert APPLICATION_JSON in response.headers["Content-type"]
        assert response.status_code == 400
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"].startswith(messages.INVALID_ADDRESS)


def test_update_registration(authorized_accounts) -> None:
    contract_address = get_contract_address()
    for account in authorized_accounts:
        for new_name in ["Nombre Actualizado", "Nombre Actualizado 2"]:
            reg = get_registration(account.address)
            nonce = reg.json()["nonce"]
            msg = make_update_message(contract_address, nonce, new_name)
            signature = sign_typed_data(*msg, account)
            response = patch_registration(account.address, new_name, signature)
            assert APPLICATION_JSON in response.headers["Content-type"]
            assert response.status_code == 200
            validate(instance=response.json(), schema=message_schema)
            assert response.json()["message"] == messages.OK
            reg = get_registration(account.address)
            assert reg.json()["name"] == new_name
            assert reg.json()["nonce"] == nonce + 1


def test_update_registration_invalid_mimetype(authorized_accounts) -> None:
    account = authorized_accounts[0]
    response = requests.patch(
        url("registrations", account.address),
        data={"name": "Test", "signature": random_signature()},
        timeout=10,
    )
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 400
    validate(instance=response.json(), schema=message_schema)
    assert response.json()["message"].startswith(messages.INVALID_MIMETYPE)


def test_update_registration_missing_field(authorized_accounts) -> None:
    address = authorized_accounts[0].address
    cases = [
        {"name": "Test"},
        {"signature": random_signature()},
        {},
    ]
    for body in cases:
        response = requests.patch(url("registrations", address), json=body, timeout=10)
        assert APPLICATION_JSON in response.headers["Content-type"]
        validate(instance=response.json(), schema=message_schema)
        assert response.status_code == 400
        assert response.json()["message"] == messages.MISSING_FIELD


def test_update_registration_name_too_long(authorized_accounts) -> None:
    account = authorized_accounts[0]
    contract_address = get_contract_address()
    nonce = get_registration(account.address).json()["nonce"]
    name_long = "a" * 513
    msg = make_update_message(contract_address, nonce, name_long)
    response = patch_registration(account.address, name_long, sign_typed_data(*msg, account))
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 400
    validate(instance=response.json(), schema=message_schema)
    assert response.json()["message"] == messages.NAME_TOO_LONG
    name_multibyte_long = "é" * 257
    msg = make_update_message(contract_address, nonce, name_multibyte_long)
    response = patch_registration(
        account.address, name_multibyte_long, sign_typed_data(*msg, account)
    )
    assert response.status_code == 400
    assert response.json()["message"] == messages.NAME_TOO_LONG
    assert get_registration(account.address).json()["nonce"] == nonce


def test_update_registration_empty_name(authorized_accounts) -> None:
    account = authorized_accounts[0]
    contract_address = get_contract_address()
    nonce = get_registration(account.address).json()["nonce"]
    msg = make_update_message(contract_address, nonce, "")
    response = patch_registration(account.address, "", sign_typed_data(*msg, account))
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 400
    validate(instance=response.json(), schema=message_schema)
    assert response.json()["message"] == messages.INVALID_NAME
    assert get_registration(account.address).json()["nonce"] == nonce


def test_update_registration_whitespace_name(authorized_accounts) -> None:
    account = authorized_accounts[0]
    contract_address = get_contract_address()
    nonce = get_registration(account.address).json()["nonce"]
    msg = make_update_message(contract_address, nonce, "")
    response = patch_registration(account.address, "   ", sign_typed_data(*msg, account))
    assert response.status_code == 400
    assert response.json()["message"] == messages.INVALID_NAME
    assert get_registration(account.address).json()["nonce"] == nonce
    raw_name = f"WS-patch-{_run_id}   "
    stripped_name = raw_name.rstrip()
    msg = make_update_message(contract_address, nonce, stripped_name)
    response = patch_registration(account.address, raw_name, sign_typed_data(*msg, account))
    assert response.status_code == 200
    reg = get_registration(account.address)
    assert reg.json()["name"] == stripped_name
    assert reg.json()["nonce"] == nonce + 1


def test_update_registration_not_found() -> None:
    account = Account().create()
    msg = make_update_message(get_contract_address(), 1, "Test")
    signature = sign_typed_data(*msg, account)
    response = patch_registration(account.address, "Test", signature)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 404
    validate(instance=response.json(), schema=message_schema)
    assert response.json()["message"] == messages.NOT_REGISTERED


def test_update_registration_invalid_address() -> None:
    addresses = [
        "x", "0", "0x", "0x0",
        random_address()[:-1], random_address()[:-2], random_hash(),
    ]
    for address in addresses:
        response = requests.patch(
            url("registrations", address),
            json={"name": "Test", "signature": random_signature()},
            timeout=10,
        )
        assert APPLICATION_JSON in response.headers["Content-type"]
        assert response.status_code == 400
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"].startswith(messages.INVALID_ADDRESS)


def test_update_registration_invalid_signature(authorized_accounts) -> None:
    contract_address = get_contract_address()
    for account in authorized_accounts[1:]:
        reg = get_registration(account.address)
        nonce = reg.json()["nonce"]
        msg = make_update_message(contract_address, nonce, "Test")
        signature = sign_typed_data(*msg, authorized_accounts[0])
        response = patch_registration(account.address, "Test", signature)
        assert APPLICATION_JSON in response.headers["Content-type"]
        assert response.status_code == 400
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"].startswith(messages.INVALID_SIGNATURE)
    account = authorized_accounts[0]
    reg = get_registration(account.address)
    nonce = reg.json()["nonce"]
    msg_register = make_register_message(contract_address, "Test")
    response = patch_registration(
        account.address, "Test", sign_typed_data(*msg_register, account)
    )
    assert response.status_code == 400
    assert response.json()["message"].startswith(messages.INVALID_SIGNATURE)
    msg_stale = make_update_message(contract_address, nonce - 1, "Test")
    response = patch_registration(
        account.address, "Test", sign_typed_data(*msg_stale, account)
    )
    assert response.status_code == 400
    assert response.json()["message"].startswith(messages.INVALID_SIGNATURE)
    msg_future = make_update_message(contract_address, nonce + 1, "Test")
    response = patch_registration(
        account.address, "Test", sign_typed_data(*msg_future, account)
    )
    assert response.status_code == 400
    assert response.json()["message"].startswith(messages.INVALID_SIGNATURE)
    msg_wrong_name = make_update_message(contract_address, nonce, "Nombre Correcto")
    response = patch_registration(
        account.address, "Nombre Incorrecto", sign_typed_data(*msg_wrong_name, account)
    )
    assert response.status_code == 400
    assert response.json()["message"].startswith(messages.INVALID_SIGNATURE)
    fresh = Account().create()
    overlong_sig = (
        sign_typed_data(*make_update_message(contract_address, 1, "Test"), fresh) + "ab"
    )
    for signature in [
        random_hash(), random_address(), random_hex(64), overlong_sig, "signature",
    ]:
        response = patch_registration(account.address, "Test", signature)
        assert APPLICATION_JSON in response.headers["Content-type"]
        assert response.status_code == 400
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"].startswith(messages.INVALID_SIGNATURE)


def test_update_registration_name_limit(authorized_accounts) -> None:
    account = authorized_accounts[0]
    contract_address = get_contract_address()
    nonce = get_registration(account.address).json()["nonce"]
    name_512 = "a" * 512
    msg = make_update_message(contract_address, nonce, name_512)
    response = patch_registration(account.address, name_512, sign_typed_data(*msg, account))
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    assert response.json()["message"] == messages.OK
    nonce = get_registration(account.address).json()["nonce"]
    name_512_multibyte = "é" * 256
    msg = make_update_message(contract_address, nonce, name_512_multibyte)
    response = patch_registration(
        account.address, name_512_multibyte, sign_typed_data(*msg, account)
    )
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    assert response.json()["message"] == messages.OK


# ===================================================================
# SECCIÓN 2: Autorización / Desautorización
# ===================================================================

def test_api_authorize() -> None:
    contract_address = get_contract_address()
    admin = get_admin_account()
    account = Account().create()
    fund_account(account.address)
    send_register_tx(account)
    msg = make_register_message(contract_address, "API Auth User")
    post_register(account.address, sign_typed_data(*msg, account), "API Auth User")
    assert wait_for_registration_status(
        account.address, "registered"
    ), "El estado no llegó a 'registered'"
    nonce = get_admin_nonce()
    auth_msg = make_authorize_message(contract_address, nonce, account.address)
    response = post_authorize(account.address, sign_typed_data(*auth_msg, admin))
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    validate(instance=response.json(), schema=message_schema)
    assert response.json()["message"] == messages.OK
    reg = get_registration(account.address)
    assert reg.status_code == 200
    assert reg.json()["status"] == "authorized"
    assert get_admin_nonce() == nonce + 1


def test_api_unauthorize() -> None:
    contract_address = get_contract_address()
    admin = get_admin_account()
    account = Account().create()
    fund_account(account.address)
    send_register_tx(account)
    msg = make_register_message(contract_address, "API Unauth User")
    post_register(account.address, sign_typed_data(*msg, account), "API Unauth User")
    assert wait_for_registration_status(
        account.address, "registered"
    ), "El estado no llegó a 'registered'"
    auth_nonce = get_admin_nonce()
    auth_msg = make_authorize_message(contract_address, auth_nonce, account.address)
    auth_resp = post_authorize(account.address, sign_typed_data(*auth_msg, admin))
    assert auth_resp.status_code == 200
    assert wait_for_registration_status(
        account.address, "authorized"
    ), "El estado no llegó a 'authorized'"
    nonce = get_admin_nonce()
    unauth_msg = make_unauthorize_message(contract_address, nonce, account.address)
    response = post_unauthorize(account.address, sign_typed_data(*unauth_msg, admin))
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    validate(instance=response.json(), schema=message_schema)
    assert response.json()["message"] == messages.OK
    assert wait_for_registration_status(
        account.address, "pending"
    ), "El estado no llegó a 'pending'"
    reg = get_registration(account.address)
    assert reg.status_code == 200
    assert reg.json()["status"] == "pending"
    assert reg.json()["name"] is None
    assert "nonce" in reg.json()
    assert get_admin_nonce() == nonce + 1


def test_api_authorize_not_registered() -> None:
    contract_address = get_contract_address()
    admin = get_admin_account()
    nonce = get_admin_nonce()
    account = Account().create()
    msg = make_authorize_message(contract_address, nonce, account.address)
    response = post_authorize(account.address, sign_typed_data(*msg, admin))
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 404
    validate(instance=response.json(), schema=message_schema)
    assert response.json()["message"] == messages.NOT_REGISTERED
    assert get_admin_nonce() == nonce


def test_api_authorize_invalid_signature() -> None:
    contract_address = get_contract_address()
    admin = get_admin_account()
    target = Account().create()
    nonce = get_admin_nonce()
    impostor = Account().create()
    wrong_signer_sig = sign_typed_data(*
        make_authorize_message(contract_address, nonce, target.address), impostor
    )
    response = post_authorize(target.address, wrong_signer_sig)
    assert response.status_code == 400
    assert response.json()["message"].startswith(messages.INVALID_SIGNATURE)
    wrong_nonce_sig = sign_typed_data(*
        make_authorize_message(contract_address, nonce + 1, target.address), admin
    )
    response = post_authorize(target.address, wrong_nonce_sig)
    assert response.status_code == 400
    assert response.json()["message"].startswith(messages.INVALID_SIGNATURE)
    other = Account().create()
    wrong_target_sig = sign_typed_data(*
        make_authorize_message(contract_address, nonce, other.address), admin
    )
    response = post_authorize(target.address, wrong_target_sig)
    assert response.status_code == 400
    assert response.json()["message"].startswith(messages.INVALID_SIGNATURE)
    overlong = (
        sign_typed_data(*
            make_authorize_message(contract_address, nonce, target.address), admin
        )
        + "ab"
    )
    for sig in [random_hash(), random_address(), random_hex(64), overlong, "signature"]:
        response = post_authorize(target.address, sig)
        assert response.status_code == 400
        assert response.json()["message"].startswith(messages.INVALID_SIGNATURE)
    assert get_admin_nonce() == nonce


def test_api_authorize_invalid_address() -> None:
    admin = get_admin_account()
    contract_address = get_contract_address()
    nonce = get_admin_nonce()
    addresses = ["x", "0", "0x", "0x0", random_address()[:-1], random_hash()]
    for address in addresses:
        valid_target = Account().create()
        sig = sign_typed_data(*
            make_authorize_message(contract_address, nonce, valid_target.address), admin
        )
        response = post_authorize(address, sig)
        assert response.status_code == 400
        assert response.json()["message"].startswith(messages.INVALID_ADDRESS)
        response = post_unauthorize(address, sig)
        assert response.status_code == 400
        assert response.json()["message"].startswith(messages.INVALID_ADDRESS)


def test_api_unauthorize_not_registered() -> None:
    contract_address = get_contract_address()
    admin = get_admin_account()
    nonce = get_admin_nonce()
    account = Account().create()
    msg = make_unauthorize_message(contract_address, nonce, account.address)
    response = post_unauthorize(account.address, sign_typed_data(*msg, admin))
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 404
    validate(instance=response.json(), schema=message_schema)
    assert response.json()["message"] == messages.NOT_REGISTERED
    assert get_admin_nonce() == nonce


# ===================================================================
# SECCIÓN 3: Llamados
# ===================================================================

def test_create_unauthorized() -> None:
    account = Account().create()
    title = "Llamado sin autorización"
    description = "Descripción de prueba"
    response = post_create(account, title, description)
    assert APPLICATION_JSON in response.headers["Content-type"]
    validate(instance=response.json(), schema=message_schema)
    assert response.json()["message"].startswith(messages.UNAUTHORIZED)
    assert response.status_code == 403


def test_create_invalid_signature() -> None:
    title = "Llamado de prueba"
    description = "Descripción de prueba"
    call_id = make_call_id(title, description)
    factory, _ = get_factory_contract()
    overlong_sig = (
        sign_typed_data(*make_create_message(factory.address, call_id), Account().create())
        + "ab"
    )
    invalid = [
        random_hash(), random_address(), random_hex(64), overlong_sig, "signature",
    ]
    for signature in invalid:
        response = requests.post(
            url("create"),
            json={
                "callId": call_id,
                "title": title,
                "description": description,
                "signature": signature,
            },
            timeout=10,
        )
        assert APPLICATION_JSON in response.headers["Content-type"]
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"].startswith(messages.INVALID_SIGNATURE)
        assert response.status_code == 400


def test_create_invalid_mimetype() -> None:
    account = Account().create()
    title = "Llamado de prueba"
    description = "Descripción de prueba"
    call_id = make_call_id(title, description)
    factory, _ = get_factory_contract()
    signature = sign_typed_data(*make_create_message(factory.address, call_id), account)
    response = requests.post(
        url("create"),
        data={
            "callId": call_id,
            "title": title,
            "description": description,
            "signature": signature,
        },
        timeout=10,
    )
    assert APPLICATION_JSON in response.headers["Content-type"]
    validate(instance=response.json(), schema=message_schema)
    assert response.status_code == 400
    assert response.json()["message"].startswith(messages.INVALID_MIMETYPE)


def test_create_missing_field() -> None:
    title = "Llamado de prueba"
    description = "Descripción de prueba"
    call_id = make_call_id(title, description)
    signature = random_signature()
    cases = [
        {"title": title, "description": description, "signature": signature},
        {"callId": call_id, "description": description, "signature": signature},
        {"callId": call_id, "title": title, "signature": signature},
        {"callId": call_id, "title": title, "description": description},
        {},
    ]
    for body in cases:
        response = requests.post(url("create"), json=body, timeout=10)
        assert APPLICATION_JSON in response.headers["Content-type"]
        validate(instance=response.json(), schema=message_schema)
        assert response.status_code == 400
        assert response.json()["message"] == messages.MISSING_FIELD


def test_create_invalid_call_id() -> None:
    title = "Título de prueba"
    description = "Descripción de prueba"
    invalid = [
        "00ab", "0xab", "0x00",
        random_hash()[:-2], random_address(), random_hash() + "ab",
    ]
    for call_id in invalid:
        response = requests.post(
            url("create"),
            json={
                "callId": call_id,
                "title": title,
                "description": description,
                "signature": random_signature(),
            },
            timeout=10,
        )
        assert APPLICATION_JSON in response.headers["Content-type"]
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"].startswith(messages.INVALID_CALLID)
        assert response.status_code == 400


def test_create_pending_status(authorized_accounts) -> None:
    title = f"Pendiente {_run_id}"
    description = f"Sin blockchain {_run_id}"
    response = post_create(authorized_accounts[0], title, description)
    assert response.status_code == 201
    call_id = make_call_id(title, description)
    resp = requests.get(url("calls", call_id), timeout=3)
    assert resp.status_code == 200
    validate(instance=resp.json(), schema=calls_pending_schema)
    assert resp.json()["status"] == "pending"
    assert resp.json()["title"] == title
    assert resp.json()["description"] == description


def test_create_call_id_mismatch() -> None:
    title = "Título"
    description = "Descripción"
    correct_call_id = make_call_id(title, description)
    wrong_call_id = random_hash()
    while wrong_call_id == correct_call_id:
        wrong_call_id = random_hash()
    response = requests.post(
        url("create"),
        json={
            "callId": wrong_call_id,
            "title": title,
            "description": description,
            "signature": random_signature(),
        },
        timeout=10,
    )
    assert APPLICATION_JSON in response.headers["Content-type"]
    validate(instance=response.json(), schema=message_schema)
    assert response.json()["message"].startswith(messages.INVALID_CALLID)
    assert response.status_code == 400


def test_closing_time_pending_call(authorized_accounts) -> None:
    title = f"Pendiente-CT-{_run_id}"
    description = f"Sin blockchain CT {_run_id}"
    response = post_create(authorized_accounts[0], title, description)
    assert response.status_code == 201
    call_id = make_call_id(title, description)
    resp = requests.get(url("calls", call_id), timeout=3)
    assert resp.status_code == 200
    assert resp.json()["status"] == "pending"
    response = requests.get(url("closing-time", call_id), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 404
    validate(instance=response.json(), schema=message_schema)
    assert response.json()["message"].startswith(messages.CALLID_NOT_FOUND)


def test_create_title_and_description_limits(authorized_accounts) -> None:
    account = authorized_accounts[0]
    title_512 = "a" * 504 + _run_id
    description = "d"
    response = post_create(account, title_512, description)
    assert response.status_code == 201, f"512-byte title rejected: {response.json()}"
    title_513 = "a" * 513
    call_id_bad = make_call_id(title_513, description)
    factory, _ = get_factory_contract()
    sig = sign_typed_data(*make_create_message(factory.address, call_id_bad), account)
    response = requests.post(
        url("create"),
        json={
            "callId": call_id_bad,
            "title": title_513,
            "description": description,
            "signature": sig,
        },
        timeout=10,
    )
    assert response.status_code == 400
    assert response.json()["message"] == messages.TITLE_TOO_LONG
    title_512_mb = "é" * 252 + _run_id
    response = post_create(account, title_512_mb, description)
    assert (
        response.status_code == 201
    ), f"512-byte multibyte title rejected: {response.json()}"
    title = f"t-{_run_id}"
    desc_4096 = "d" * 4096
    response = post_create(account, title, desc_4096)
    assert (
        response.status_code == 201
    ), f"4096-byte description rejected: {response.json()}"
    desc_4097 = "d" * 4097
    call_id_bad = make_call_id(title, desc_4097)
    sig = sign_typed_data(*make_create_message(factory.address, call_id_bad), account)
    response = requests.post(
        url("create"),
        json={
            "callId": call_id_bad,
            "title": title,
            "description": desc_4097,
            "signature": sig,
        },
        timeout=10,
    )
    assert response.status_code == 400
    assert response.json()["message"] == messages.DESCRIPTION_TOO_LONG


def test_create_whitespace_title_description(authorized_accounts) -> None:
    account = authorized_accounts[0]
    factory, _ = get_factory_contract()
    call_id = make_call_id("", "desc")
    sig = sign_typed_data(*make_create_message(factory.address, call_id), account)
    response = requests.post(
        url("create"),
        json={
            "callId": call_id,
            "title": "   ",
            "description": "desc",
            "signature": sig,
        },
        timeout=10,
    )
    assert response.status_code == 400
    assert response.json()["message"] == messages.INVALID_TITLE
    raw_title = f"WS-create-{_run_id}   "
    stripped_title = raw_title.rstrip()
    call_id = make_call_id(stripped_title, "desc")
    sig = sign_typed_data(*make_create_message(factory.address, call_id), account)
    response = requests.post(
        url("create"),
        json={
            "callId": call_id,
            "title": raw_title,
            "description": "desc",
            "signature": sig,
        },
        timeout=10,
    )
    assert response.status_code == 201
    title = f"WS-desc-{_run_id}"
    call_id = make_call_id(title, "")
    sig = sign_typed_data(*make_create_message(factory.address, call_id), account)
    response = requests.post(
        url("create"),
        json={
            "callId": call_id,
            "title": title,
            "description": "   ",
            "signature": sig,
        },
        timeout=10,
    )
    assert response.status_code == 201


# ===================================================================
# SECCIÓN 5: Verificación de Merkle
# ===================================================================

def test_verify_proof_too_long() -> None:
    call_id = random_hash()
    cases = [
        {"title": "t", "description": "d", "files": []},
        {"callId": call_id, "description": "d", "files": []},
        {"callId": call_id, "title": "t", "files": []},
        {"callId": call_id, "title": "t", "description": "d"},
        {},
    ]
    for body in cases:
        response = requests.post(url("register-proposal"), json=body, timeout=10)
        assert APPLICATION_JSON in response.headers["Content-type"]
        validate(instance=response.json(), schema=message_schema)
        assert response.status_code == 400
        assert response.json()["message"] == messages.MISSING_FIELD


def test_register_proposal_invalid_call() -> None:
    title, description = "t", "d"
    call_id = random_hash()
    response = post_register_proposal(call_id, title, description)
    assert APPLICATION_JSON in response.headers["Content-type"]
    validate(instance=response.json(), schema=message_schema)
    assert response.json()["message"].startswith(messages.CALLID_NOT_FOUND)
    assert response.status_code == 404
    invalid = [
        "x", "0x", "0x0",
        random_hash()[:-2], random_address(), random_hash() + "ab",
    ]
    for call_id in invalid:
        response = post_register_proposal(call_id, title, description)
        assert APPLICATION_JSON in response.headers["Content-type"]
        validate(instance=response.json(), schema=message_schema)
        assert response.status_code == 400
        assert response.json()["message"].startswith(messages.INVALID_CALLID)


def test_register_proposal_invalid_proposal(created_calls) -> None:
    title, description = "t", "d"
    invalid_files_cases = [
        "not-a-list", 42, {"key": random_hash()},
        ["x", random_hash()], ["0x", random_hash()],
        [random_hash()[:-2], random_hash()], [random_hash() + "ab"],
    ]
    for call_id in created_calls:
        for bad_files in invalid_files_cases:
            response = requests.post(
                url("register-proposal"),
                json={
                    "callId": call_id,
                    "title": title,
                    "description": description,
                    "files": bad_files,
                },
                timeout=10,
            )
            assert APPLICATION_JSON in response.headers["Content-type"]
            validate(instance=response.json(), schema=message_schema)
            assert response.status_code == 400
            assert response.json()["message"].startswith(messages.INVALID_PROPOSAL)


def test_register_proposal_duplicate_files(created_calls) -> None:
    call_id = next(iter(created_calls))
    dup = random_hash()
    response = post_register_proposal(call_id, "t", "d", [dup, dup])
    assert APPLICATION_JSON in response.headers["Content-type"]
    validate(instance=response.json(), schema=message_schema)
    assert response.status_code == 400
    assert response.json()["message"].startswith(messages.INVALID_PROPOSAL)
    h1, h2 = random_hash(), random_hash()
    response = post_register_proposal(call_id, "t", "d", [h1, h2, h1])
    assert response.status_code == 400
    assert response.json()["message"].startswith(messages.INVALID_PROPOSAL)
    h = random_hash()
    response = post_register_proposal(call_id, "t", "d", [h, h, h])
    assert response.status_code == 400
    assert response.json()["message"].startswith(messages.INVALID_PROPOSAL)
    h1, h2, h3 = random_hash(), random_hash(), random_hash()
    response = post_register_proposal(
        call_id, f"Sin-dup-{_run_id}", f"Sin duplicados {_run_id}", [h1, h2, h3]
    )
    assert response.status_code == 201


def test_proposal_data_invalid_input(created_calls) -> None:
    for call_id in created_calls:
        proposal = random_hash()
        response = get_proposal_data(call_id, proposal)
        assert APPLICATION_JSON in response.headers["Content-type"]
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"] == messages.PROPOSAL_NOT_FOUND
        assert response.status_code == 404
        invalid = [
            "x", "0x", "0x0",
            random_hash()[:-2], random_address(), random_hash() + "ab",
        ]
        for invalid_hash in invalid:
            response = get_proposal_data(call_id, invalid_hash)
            assert APPLICATION_JSON in response.headers["Content-type"]
            validate(instance=response.json(), schema=message_schema)
            assert response.status_code == 400
            assert response.json()["message"].startswith(messages.INVALID_PROPOSAL)
            response = get_proposal_data(invalid_hash, random_hash())
            assert APPLICATION_JSON in response.headers["Content-type"]
            validate(instance=response.json(), schema=message_schema)
            assert response.status_code == 400
            assert response.json()["message"].startswith(messages.INVALID_CALLID)
    response = get_proposal_data(random_hash(), random_hash())
    assert APPLICATION_JSON in response.headers["Content-type"]
    validate(instance=response.json(), schema=message_schema)
    assert response.status_code == 404
    assert response.json()["message"].startswith(messages.CALLID_NOT_FOUND)


def test_register_proposal_limits(created_calls) -> None:
    call_id = next(iter(created_calls))
    response = post_register_proposal(call_id, "a" * 513, "d", [])
    assert response.status_code == 400
    assert response.json()["message"] == messages.TITLE_TOO_LONG
    response = post_register_proposal(call_id, "t", "d" * 4097, [])
    assert response.status_code == 400
    assert response.json()["message"] == messages.DESCRIPTION_TOO_LONG
    too_many = [random_hash() for _ in range(126)]
    response = post_register_proposal(call_id, "t", "d", too_many)
    assert response.status_code == 400
    assert response.json()["message"] == messages.TOO_MANY_FILES
    title = f"Max-files-{_run_id}"
    description = f"125 archivos {_run_id}"
    max_files = [random_hash() for _ in range(125)]
    response = post_register_proposal(call_id, title, description, max_files)
    assert response.status_code == 201, f"125 files rejected: {response.json()}"
    proof = response.json()["proof"]
    assert len(proof) == 128
    for leaf_hex, siblings in proof.items():
        assert (
            len(siblings) <= 7
        ), f"Prueba de hoja {leaf_hex} tiene {len(siblings)} elementos (máximo 7)"


def test_register_proposal_whitespace(created_calls) -> None:
    call_id = next(iter(created_calls))
    response = post_register_proposal(call_id, "   ", "desc", [])
    assert response.status_code == 400
    assert response.json()["message"] == messages.INVALID_TITLE
    raw_title = f"WS-prop-{_run_id}   "
    stripped_title = raw_title.rstrip()
    response = post_register_proposal(call_id, raw_title, "desc", [])
    assert response.status_code == 201
    expected_id = compute_proposal_id(call_id, stripped_title, "desc", [])
    assert response.json()["proposalId"] == expected_id
    title = f"WS-prop-desc-{_run_id}"
    response = post_register_proposal(call_id, title, "   ", [])
    assert response.status_code == 201
    expected_id = compute_proposal_id(call_id, title, "", [])
    assert response.json()["proposalId"] == expected_id


def test_register_proposal_no_files(created_calls) -> None:
    call_id = next(iter(created_calls))
    title = f"Sin-archivos-{_run_id}"
    description = f"Sin archivos adjuntos {_run_id}"
    files = []
    proposal_id = compute_proposal_id(call_id, title, description, files)
    response = post_register_proposal(call_id, title, description, files)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 201
    validate(instance=response.json(), schema=register_proposal_schema)
    assert response.json()["message"] == messages.OK
    assert response.json()["proposalId"] == proposal_id
    proof = response.json()["proof"]
    expected_proofs = compute_proposal_proofs(call_id, title, description, files)
    assert proof == expected_proofs
    title_key = "0x" + bytes(Web3.keccak(text=title)).hex()
    desc_key = "0x" + bytes(Web3.keccak(text=description)).hex()
    assert set(proof.keys()) == {call_id.lower(), title_key, desc_key}
    for leaf_hex, siblings in proof.items():
        assert verify_merkle_proof(siblings, proposal_id, leaf_hex)


def test_proposal_data_direct_registration(created_calls) -> None:
    w3_local = get_w3()
    factory, _ = get_factory_contract()
    funder = get_funder_account()
    call_id = next(iter(created_calls))
    call_id_bytes = bytes.fromhex(call_id[2:])
    proposal = random_hash()
    proposal_bytes = bytes.fromhex(proposal[2:])
    tx = factory.functions.registerProposal(
        call_id_bytes, proposal_bytes
    ).build_transaction(
        {
            "from": funder.address,
            "nonce": w3_local.eth.get_transaction_count(funder.address),
            "gas": 200000,
            "gasPrice": w3_local.to_wei("1", "gwei"),
        }
    )
    signed = funder.sign_transaction(tx)
    tx_hash = w3_local.eth.send_raw_transaction(signed.raw_transaction)
    w3_local.eth.wait_for_transaction_receipt(tx_hash)
    response = get_proposal_data(call_id, proposal)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    validate(instance=response.json(), schema=proposal_data_schema)
    pd = response.json()
    assert "sender" in pd
    assert "blockNumber" in pd
    assert "timestamp" in pd
    assert "estado" in pd
    assert "title" not in pd
    assert "description" not in pd
    assert "proof" not in pd


# ===================================================================
# SECCIÓN 5: Verificación de Merkle
# ===================================================================

def test_verify_proof_too_long() -> None:
    response = post_verify_proof(
        random_hash(), random_hash(), [random_hash() for _ in range(8)]
    )
    assert response.status_code == 400
    assert response.json()["message"] == messages.PROOF_TOO_LONG
    response = post_verify_proof(
        random_hash(), random_hash(), [random_hash() for _ in range(7)]
    )
    assert response.status_code == 200
    assert response.json()["valid"] is False


def test_verify_proof_invalid_input() -> None:
    valid_hash = random_hash()
    valid_proof = [random_hash()]
    response = requests.post(
        url("verify-proof"),
        data={"proposalId": valid_hash, "leaf": valid_hash, "proof": []},
        timeout=10,
    )
    assert response.status_code == 400
    assert response.json()["message"].startswith(messages.INVALID_MIMETYPE)
    for body in [
        {"leaf": valid_hash, "proof": valid_proof},
        {"proposalId": valid_hash, "proof": valid_proof},
        {"proposalId": valid_hash, "leaf": valid_hash},
        {},
    ]:
        response = requests.post(url("verify-proof"), json=body, timeout=10)
        assert response.status_code == 400
        assert response.json()["message"] == messages.MISSING_FIELD
    for bad in ["x", "0x", "0x0", random_hash()[:-2], random_hash() + "ab"]:
        response = post_verify_proof(bad, valid_hash, valid_proof)
        assert response.status_code == 400
        assert response.json()["message"].startswith(messages.INVALID_PROPOSAL)
    for bad in ["x", "0x", "0x0", random_hash()[:-2], random_hash() + "ab"]:
        response = post_verify_proof(valid_hash, bad, valid_proof)
        assert response.status_code == 400
        assert response.json()["message"].startswith(messages.INVALID_PROPOSAL)
    for bad_proof in [
        "not-a-list", 42,
        [random_hash()[:-2]], [random_hash() + "ab"],
    ]:
        response = post_verify_proof(valid_hash, valid_hash, bad_proof)
        assert response.status_code == 400
        assert response.json()["message"].startswith(messages.INVALID_PROPOSAL)


def test_verify_proof_via_api(created_calls) -> None:
    call_id = next(iter(created_calls))
    title = f"Verify-API-{_run_id}"
    description = f"Verificación vía API {_run_id}"
    files = [random_hash(), random_hash(), random_hash()]
    proposal_id = compute_proposal_id(call_id, title, description, files)
    reg_response = post_register_proposal(call_id, title, description, files)
    assert reg_response.status_code == 201
    assert reg_response.json()["proposalId"] == proposal_id
    proof = reg_response.json()["proof"]
    assert len(proof) == 6
    for leaf_hex, siblings in proof.items():
        response = post_verify_proof(proposal_id, leaf_hex, siblings)
        assert response.status_code == 200
        assert (
            response.json()["valid"] is True
        ), f"/verify-proof devolvió False para hoja {leaf_hex}"
    first_siblings = next(iter(proof.values()))
    response = post_verify_proof(proposal_id, random_hash(), first_siblings)
    assert response.status_code == 200
    assert response.json()["valid"] is False
    first_leaf = next(iter(proof))
    response = post_verify_proof(proposal_id, first_leaf, [random_hash()])
    assert response.status_code == 200
    assert response.json()["valid"] is False


def test_verify_proof_empty_proof() -> None:
    h = random_hash()
    response = post_verify_proof(h, h, [])
    assert response.status_code == 200
    assert response.json()["valid"] is True
    response = post_verify_proof(h, random_hash(), [])
    assert response.status_code == 200
    assert response.json()["valid"] is False


def test_verify_proposal_proofs_onchain(created_calls, verifier_contract) -> None:
    verifier = verifier_contract
    call_id = next(iter(created_calls))
    title = f"Merkle-OZ-{_run_id}"
    description = f"Verificación on-chain {_run_id}"
    files = [random_hash(), random_hash()]
    proposal_id = compute_proposal_id(call_id, title, description, files)
    response = post_register_proposal(call_id, title, description, files)
    assert response.status_code == 201
    assert response.json()["proposalId"] == proposal_id
    proof = response.json()["proof"]
    root = bytes.fromhex(proposal_id[2:])
    for leaf_hex, siblings in proof.items():
        leaf = bytes.fromhex(leaf_hex[2:])
        proof_bytes32 = [bytes.fromhex(s[2:]) for s in siblings]
        assert verifier.functions.verify(
            proof_bytes32, root, leaf
        ).call(), f"OZ verify falló para hoja {leaf_hex}"
    wrong_leaf = bytes.fromhex(random_hash()[2:])
    first_siblings = next(iter(proof.values()))
    wrong_proof_bytes32 = [bytes.fromhex(s[2:]) for s in first_siblings]
    assert not verifier.functions.verify(
        wrong_proof_bytes32, root, wrong_leaf
    ).call(), "OZ verify no debe pasar con una hoja incorrecta"


# ===================================================================
# SECCIÓN 6: Públicos — Listados
# ===================================================================

def test_calls_list_structure() -> None:
    response = requests.get(url("calls"), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    validate(instance=response.json(), schema=calls_list_schema)


def test_calls_list_includes_created_calls(created_calls) -> None:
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
    response = requests.get(url("calls"), timeout=3)
    assert response.status_code == 200
    for item in response.json():
        ct = item["closingTime"]
        if ct is not None:
            datetime.fromisoformat(ct.replace("Z", "+00:00"))


def test_creators_list_structure() -> None:
    response = requests.get(url("creators"), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    validate(instance=response.json(), schema=creator_list_schema)


def test_creators_includes_authorized(authorized_accounts) -> None:
    response = requests.get(url("creators"), timeout=3)
    assert response.status_code == 200
    validate(instance=response.json(), schema=creator_list_schema)
    target = authorized_accounts[0].address.lower()
    found = [c for c in response.json() if c["address"].lower() == target]
    assert len(found) >= 1
    assert found[0]["status"] == "authorized"


def test_creators_includes_name_and_nonce(authorized_accounts) -> None:
    response = requests.get(url("creators"), timeout=3)
    assert response.status_code == 200
    for item in response.json():
        assert "name" in item
        assert "nonce" in item
        if item["name"] is not None:
            assert isinstance(item["name"], str)
        if item["nonce"] is not None:
            assert isinstance(item["nonce"], int)


def test_admin_creators_structure() -> None:
    response = requests.get(url("admin/creators"), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    validate(instance=response.json(), schema=admin_creators_schema)


def test_admin_creators_authorized_matches_authorized_accounts(authorized_accounts) -> None:
    response = requests.get(url("admin/creators"), timeout=3)
    assert response.status_code == 200
    data = response.json()
    target = authorized_accounts[0].address.lower()
    found = [c for c in data["authorized"] if c["address"].lower() == target]
    assert len(found) >= 1


def test_admin_creators_pending() -> None:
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


# ===================================================================
# SECCIÓN 7: Config / Contrato
# ===================================================================

def test_contract_abi() -> None:
    response = requests.get(url("contract-abi"), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    validate(instance=response.json(), schema=contract_abi_schema)
    assert len(response.json()["factoryABI"]) > 0


def test_contract_abi_has_expected_functions() -> None:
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


def test_admin_address() -> None:
    response = requests.get(url("admin", "address"), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    validate(instance=response.json(), schema=address_schema)
    addr = response.json()["address"]
    assert addr.startswith("0x") and len(addr) == 42


def test_admin_address_matches_known() -> None:
    admin = get_admin_account()
    response = requests.get(url("admin", "address"), timeout=3)
    assert response.json()["address"].lower() == admin.address.lower()


def test_registrations_list_structure() -> None:
    response = requests.get(url("registrations"), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    validate(instance=response.json(), schema=registrations_list_schema)


def test_registrations_list_with_data() -> None:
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


# ===================================================================
# SECCIÓN 8: Estado on-chain
# ===================================================================

def test_authorized_reflects_onchain_unauthorization() -> None:
    contract_address = get_contract_address()
    account = Account().create()
    fund_account(account.address)
    send_register_tx(account)
    response = post_register(account.address, sign_typed_data(*make_register_message(contract_address, "Onchain Unauth Test"), account), "Onchain Unauth Test")
    assert response.status_code == 200
    assert wait_for_registration_status(account.address, "registered"), \
        "La cuenta no llegó a estado 'registered'"
    send_authorize_tx(account.address)
    assert wait_for_registration_status(account.address, "authorized"), \
        "La cuenta no llegó a estado 'authorized'"
    send_unauthorize_tx(account.address)
    deadline = time.time() + 15
    while time.time() < deadline:
        get_w3().provider.make_request(RPCEndpoint("evm_mine"), [])
        response = requests.get(url("authorized", account.address), timeout=3)
        if response.status_code == 200 and response.json().get("authorized") is False:
            break
        time.sleep(0.5)
    else:
        pytest.fail("/authorized no detectó la desautorización on-chain directa")
    validate(instance=response.json(), schema=authorized_schema)
    assert response.json()["authorized"] is False, \
        "/authorized no detectó la desautorización realizada directamente on-chain"


# ===================================================================
# SECCIÓN 9: NUEVOS — Temporal (Drafts)
# ===================================================================

def test_register_temporal_success() -> None:
    account = Account().create()
    response = requests.post(
        url("register-temporal"),
        json={"address": account.address, "name": "Temporal User"},
        timeout=10,
    )
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    validate(instance=response.json(), schema=single_field_schema("id"))


def test_register_temporal_missing_field() -> None:
    account = Account().create()
    cases = [
        {"address": account.address},
        {"name": "Test"},
        {},
    ]
    for body in cases:
        response = requests.post(url("register-temporal"), json=body, timeout=10)
        assert response.status_code == 400


def test_register_temporal_invalid_address() -> None:
    response = requests.post(
        url("register-temporal"),
        json={"address": "not-an-address", "name": "Test"},
        timeout=10,
    )
    assert response.status_code == 400


def test_get_temporal_returns_data() -> None:
    account = Account().create()
    requests.post(
        url("register-temporal"),
        json={"address": account.address, "name": "Get Temporal"},
        timeout=10,
    )
    response = requests.get(url("register-temporal", account.address), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    assert response.json()["name"] == "Get Temporal"


def test_get_temporal_unknown_address() -> None:
    response = requests.get(url("register-temporal", random_address()), timeout=3)
    assert response.status_code == 200
    assert response.json() == {} or "name" not in response.json()


def test_call_temporal_success() -> None:
    account = Account().create()
    call_id = random_hash()
    response = requests.post(
        url("call-temporal"),
        json={
            "callId": call_id,
            "creator": account.address,
            "title": "Call Temporal",
            "description": "Desc",
            "closingTimestamp": int(time.time()) + 86400,
        },
        timeout=10,
    )
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200


def test_call_temporal_missing_field() -> None:
    response = requests.post(
        url("call-temporal"),
        json={"callId": random_hash()},
        timeout=10,
    )
    assert response.status_code == 400


def test_get_calls_temporal_returns_data() -> None:
    account = Account().create()
    call_id = random_hash()
    requests.post(
        url("call-temporal"),
        json={
            "callId": call_id,
            "creator": account.address,
            "title": "My Temporal",
            "description": "Desc",
            "closingTimestamp": int(time.time()) + 86400,
        },
        timeout=10,
    )
    response = requests.get(url("calls-temporal", account.address), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    found = [c for c in response.json() if c["callId"] == call_id]
    assert len(found) >= 1


# ===================================================================
# SECCIÓN 10: NUEVOS — My Calls / Call Status
# ===================================================================

def test_get_my_calls_empty() -> None:
    account = Account().create()
    response = requests.get(url("my-calls", account.address), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    assert isinstance(response.json(), list)


def test_get_my_calls_with_created(created_calls) -> None:
    call_id = next(iter(created_calls))
    data = created_calls[call_id]
    account = data["account"]
    response = requests.get(url("my-calls", account.address), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    found = [c for c in response.json() if c["callId"].lower() == call_id.lower()]
    assert len(found) >= 1


def test_call_status_created(created_calls) -> None:
    call_id = next(iter(created_calls))
    response = requests.get(url("calls", call_id, "status"), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    data = response.json()
    assert "finalized" in data
    assert "hasGuarantee" in data


def test_call_status_not_found() -> None:
    response = requests.get(url("calls", random_hash(), "status"), timeout=3)
    assert response.status_code == 404


# ===================================================================
# SECCIÓN 11: NUEVOS — Build Proposal
# ===================================================================

def test_build_proposal_success(created_calls) -> None:
    call_id = next(iter(created_calls))
    title = f"Build-{_run_id}"
    description = f"Build test {_run_id}"
    files = [random_hash(), random_hash()]
    response = requests.post(
        url("build-proposal"),
        json={"callId": call_id, "title": title, "description": description, "files": files},
        timeout=10,
    )
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    data = response.json()
    assert "proposalId" in data
    assert "proof" in data
    assert isinstance(data["proof"], dict)


def test_build_proposal_missing_field() -> None:
    cases = [
        {"title": "t", "description": "d", "files": []},
        {"callId": random_hash(), "description": "d", "files": []},
        {"callId": random_hash(), "title": "t", "files": []},
        {"callId": random_hash(), "title": "t", "description": "d"},
        {},
    ]
    for body in cases:
        response = requests.post(url("build-proposal"), json=body, timeout=10)
        assert response.status_code == 400


def test_build_proposal_invalid_files() -> None:
    call_id = random_hash()
    response = requests.post(
        url("build-proposal"),
        json={"callId": call_id, "title": "t", "description": "d", "files": "not-a-list"},
        timeout=10,
    )
    assert response.status_code == 400


# ===================================================================
# SECCIÓN 12: NUEVOS — Check Proposal / Receipt
# ===================================================================

def test_check_proposal_no_proposal(created_calls) -> None:
    call_id = next(iter(created_calls))
    account = Account().create()
    response = requests.get(
        url("calls", call_id, "check-proposal", account.address),
        timeout=3,
    )
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    assert response.json()["hasProposal"] is False


def test_check_proposal_with_proposal(created_calls) -> None:
    call_id = next(iter(created_calls))
    title = f"Check-{_run_id}"
    description = f"Check test {_run_id}"
    files = [random_hash()]
    post_register_proposal(call_id, title, description, files)
    contract_owner = get_contract_owner()
    response = requests.get(
        url("calls", call_id, "check-proposal", contract_owner),
        timeout=3,
    )
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    assert response.json()["hasProposal"] is True
    assert "proposalId" in response.json()


def test_check_proposal_invalid_address() -> None:
    call_id = random_hash()
    response = requests.get(
        url("calls", call_id, "check-proposal", "not-an-address"),
        timeout=3,
    )
    assert response.status_code == 400


def test_get_receipt_no_proposal(created_calls) -> None:
    call_id = next(iter(created_calls))
    account = Account().create()
    response = requests.get(
        url("calls", call_id, "receipt", account.address),
        timeout=3,
    )
    assert response.status_code == 404


def test_get_receipt_with_proposal(created_calls) -> None:
    call_id = next(iter(created_calls))
    title = f"Receipt-{_run_id}"
    description = f"Receipt test {_run_id}"
    files = [random_hash()]
    post_register_proposal(call_id, title, description, files)
    contract_owner = get_contract_owner()
    response = requests.get(
        url("calls", call_id, "receipt", contract_owner),
        timeout=3,
    )
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    data = response.json()
    assert "version" in data
    assert "callId" in data
    assert "proposalId" in data
    assert "proof" in data


# ===================================================================
# SECCIÓN 13: NUEVOS — Token Config
# ===================================================================

def test_token_config_returns_address_and_abi() -> None:
    response = requests.get(url("token", "config"), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    data = response.json()
    assert "address" in data
    assert "abi" in data


# ===================================================================
# SECCIÓN 14: NUEVOS — ENS Endpoints
# ===================================================================

def test_ens_config_returns_addresses() -> None:
    response = requests.get(url("ens", "config"), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    data = response.json()
    assert "registry" in data
    assert "resolver" in data


def test_ens_abis_returns_abi_arrays() -> None:
    response = requests.get(url("ens", "abis"), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    data = response.json()
    assert "registry" in data
    assert "resolver" in data
    assert isinstance(data["registry"], list)
    assert isinstance(data["resolver"], list)


def test_ens_resolve_name() -> None:
    response = requests.get(url("ens", "resolve", "test.eth"), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    data = response.json()
    assert "name" in data
    assert "address" in data


def test_ens_reverse_address() -> None:
    response = requests.get(url("ens", "reverse", random_address()), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    data = response.json()
    assert "address" in data
    assert "name" in data


def test_ens_check_name() -> None:
    response = requests.get(url("ens", "check", "test.eth"), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    data = response.json()
    assert "name" in data
    assert "registered" in data
    assert isinstance(data["registered"], bool)


def test_ens_batch_reverse() -> None:
    addr1 = random_address()
    addr2 = random_address()
    response = requests.get(
        url("ens", "batch-reverse") + f"?addresses={addr1},{addr2}",
        timeout=3,
    )
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    assert isinstance(response.json(), dict)


def test_ens_batch_reverse_empty() -> None:
    response = requests.get(url("ens", "batch-reverse"), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    assert response.json() == {}


# ===================================================================
# SECCIÓN 15: NUEVOS — Proposal Sync
# ===================================================================

def test_proposal_sync_missing_field() -> None:
    response = requests.post(
        url("proposal-sync"),
        json={"callId": random_hash()},
        timeout=10,
    )
    assert response.status_code == 400


def test_proposal_sync_invalid_call_id() -> None:
    response = requests.post(
        url("proposal-sync"),
        json={"callId": "invalid", "proposalId": random_hash()},
        timeout=10,
    )
    assert response.status_code == 400


# ===================================================================
# SECCIÓN 16: NUEVOS — Deliveries (consultas sin archivos)
# ===================================================================

def test_get_call_deliveries_empty(created_calls) -> None:
    call_id = next(iter(created_calls))
    response = requests.get(url("deliveries", call_id), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    assert isinstance(response.json(), list)


def test_get_proposals_for_delivery(created_calls) -> None:
    call_id = next(iter(created_calls))
    response = requests.get(url("deliveries", call_id, "proposals"), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    assert isinstance(response.json(), list)


def test_get_proposal_files_empty(created_calls) -> None:
    call_id = next(iter(created_calls))
    proposal_id = random_hash()
    response = requests.get(url("files", call_id, proposal_id), timeout=3)
    assert APPLICATION_JSON in response.headers["Content-type"]
    assert response.status_code == 200
    assert isinstance(response.json(), list)


def test_get_file_not_found(created_calls) -> None:
    call_id = next(iter(created_calls))
    proposal_id = random_hash()
    response = requests.get(url("files", call_id, proposal_id, "nonexistent.txt"), timeout=3)
    assert response.status_code == 404
