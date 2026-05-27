"""Casos de prueba para el servidor de APIs."""
# pylint: disable=redefined-outer-name
import json
import os
from datetime import datetime
from os import urandom
from pathlib import Path
from random import randrange
from typing import Optional, Union

import requests
import pytest
from dateutil.parser import isoparse
from dateutil.relativedelta import relativedelta
from dateutil.tz import gettz
from eth_account import Account
from eth_account.messages import SignableMessage, encode_defunct
from jsonschema import validate
from web3 import Web3

import messages

Account.enable_unaudited_hdwallet_features()

calls_schema = {
    "type": "object",
    "properties": {
        "creator": {"type": "string"},
        "cfp": {"type": "string"},
    },
    "required": ["creator", "cfp"]
}

proposal_data_schema = {
    "type": "object",
    "properties": {
        "timestamp": {"type": "string"},
        "sender": {"type": "string"},
        "blockNumber": {
            "anyOf": [
                {"type": "number"},
                {"type": "string"}
            ]
        },
    },
    "required": ["sender", "blockNumber", "timestamp"]
}


def single_field_schema(field, field_type="string"):
    """Genera un esquema de validación de un solo campo."""
    return {
        "type": "object",
        "properties": {
            f"{field}": {"type": f"{field_type}"},
        },
        "required": [f"{field}"]
    }


message_schema = single_field_schema("message")
authorized_schema = single_field_schema("authorized", "boolean")
closing_time_schema = single_field_schema("closingTime")
address_schema = single_field_schema("address")

ART = gettz("GMT-3")
SERVER = "http://127.0.0.1:5000"
APPLICATION_JSON = "application/json"
RPC_URL = os.getenv("CFP_RPC_URL", "http://127.0.0.1:8545")
DEFAULT_MNEMONIC = "test test test test test test test test test test test junk"
REGISTERED_ACCOUNT_COUNT = 10
TP7_ARTIFACTS = Path(__file__).resolve().parent.parent / "7" / "artifacts" / "contracts"


def load_abi(relative_path: str):
    """Carga una ABI de TP 7 desde artifacts."""
    with open(TP7_ARTIFACTS / relative_path, "r", encoding="utf-8") as artifact_file:
        return json.load(artifact_file)["abi"]


CFP_FACTORY_ABI = load_abi("CFPFactory.sol/CFPFactory.json")
CFP_ABI = load_abi("CFP.sol/CFP.json")
w3 = Web3(Web3.HTTPProvider(RPC_URL))


@pytest.fixture(scope="session", autouse=True)
def validate_environment():
    """Falla rápido si la API y el nodo apuntan a despliegues distintos o inexistentes."""
    if not w3.is_connected():
        pytest.exit(f"No se puede conectar al nodo RPC en {RPC_URL}")

    try:
        contract_address = Web3.to_checksum_address(get_contract_address())
    except Exception as exc:  # pylint: disable=broad-exception-caught
        pytest.exit(f"No se pudo obtener la dirección del contrato desde la API: {exc}")

    if w3.eth.get_code(contract_address) in (b"", b"0x"):
        pytest.exit(
            "La API apunta a un CFPFactory que no existe en el nodo actual. "
            "Reinicia hardhat node, vuelve a desplegar el contrato y reinicia el servidor de api"
        )


def url(action: str, arg: Optional[str] = None) -> str:
    """Genera una URL para una acción y un argumento opcional."""
    return f"{SERVER}/{action}/{arg}" if arg else f"{SERVER}/{action}"


def random_hex(length: int) -> str:
    """Genera una string hexadecimal aleatoria de la longitud dada."""
    return f"0x{urandom(length).hex()}"


def random_hash() -> str:
    """Genera un hash aleatorio."""
    return random_hex(32)


def random_address() -> str:
    """Genera una dirección aleatoria."""
    return random_hex(20)


def random_signature() -> str:
    """Genera una firma aleatoria."""
    return random_hex(65)


def get_closing_time(past:bool=False) -> datetime:
    """Genera una fecha aleatoria en el futuro o pasado."""
    days:int = 1 + randrange(90)
    if past:
        days = -days
    hour:int = randrange(8, 18)
    return datetime.now(ART) + relativedelta(
        days=days,
        hour=hour,
        minute=0,
        second=0,
        microsecond=0)

def get_contract_address() -> str:
    """Obtiene la dirección del contrato."""
    response = requests.get(url("contract-address"), timeout=3)
    assert APPLICATION_JSON in response.headers['Content-type']
    assert response.status_code == 200
    validate(instance=response.json(), schema=address_schema)
    return response.json()["address"]

def get_contract_owner() -> str:
    """Obtiene la dirección del dueño del contrato."""
    response = requests.get(url("contract-owner"), timeout=3)
    assert APPLICATION_JSON in response.headers['Content-type']
    assert response.status_code == 200
    validate(instance=response.json(), schema=address_schema)
    return response.json()["address"]


def to_hex(value: bytes) -> str:
    """Convierte bytes a string hexadecimal con prefijo 0x."""
    h = value.hex()
    return h if h.startswith("0x") else "0x" + h


def to_bytes32(value: str) -> bytes:
    """Convierte un hash hex a bytes32."""
    return bytes.fromhex(value[2:])


def get_account(index: int):
    """Deriva una cuenta local desde la mnemónica configurada."""
    mnemonic = os.getenv("CFP_MNEMONIC", DEFAULT_MNEMONIC)
    return Account.from_mnemonic(mnemonic, account_path=f"m/44'/60'/0'/0/{index}")  # pylint: disable=no-value-for-parameter


def get_owner_account():
    """Deriva la cuenta propietaria usada para desplegar y administrar la factoría."""
    return get_account(0)


def get_factory_contract():
    """Instancia el contrato CFPFactory desplegado."""
    return w3.eth.contract(
        address=Web3.to_checksum_address(get_contract_address()),
        abi=CFP_FACTORY_ABI,
    )


def get_cfp_contract(address: str):
    """Instancia un contrato CFP específico."""
    return w3.eth.contract(address=Web3.to_checksum_address(address), abi=CFP_ABI)


def send_transaction(fn_call, account):
    """Firma y envía una transacción directamente al nodo RPC."""
    gas = fn_call.estimate_gas({"from": account.address})
    tx = fn_call.build_transaction({
        "from": account.address,
        "gas": gas,
        "gasPrice": w3.eth.gas_price,
        "nonce": w3.eth.get_transaction_count(account.address, "pending"),
        "chainId": w3.eth.chain_id,
    })
    signed = account.sign_transaction(tx)
    tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
    return w3.eth.wait_for_transaction_receipt(tx_hash)


def authorize_on_chain(address: str) -> None:
    """Autoriza una dirección directamente en blockchain, sin pasar por la API."""
    owner = get_owner_account()
    factory = get_factory_contract()
    send_transaction(factory.functions.authorize(Web3.to_checksum_address(address)), owner)


def create_call_on_chain(call_id: str, closing_time: datetime, creator: str):
    """Crea un llamado directamente en blockchain y devuelve sus datos on-chain."""
    owner = get_owner_account()
    factory = get_factory_contract()
    call_id_bytes = to_bytes32(call_id)
    send_transaction(
        factory.functions.createFor(
            call_id_bytes,
            int(closing_time.timestamp()),
            Web3.to_checksum_address(creator),
        ),
        owner,
    )
    created = factory.functions.calls(call_id_bytes).call()
    return {
        "creator": created[0],
        "cfp": created[1],
        "closingTime": closing_time,
    }


def register_proposal_on_chain(cfp_address: str, proposal: str):
    """Registra una propuesta directamente en blockchain, sin pasar por la API."""
    sender = get_account(1)
    cfp = get_cfp_contract(cfp_address)
    send_transaction(cfp.functions.registerProposal(to_bytes32(proposal)), sender)
    return cfp.functions.proposalData(to_bytes32(proposal)).call()


@pytest.fixture(scope="session")
def registered_accounts():
    """Registra un conjunto fijo de cuentas para reutilizar en el suite."""
    contract_address = get_contract_address()
    created_accounts = []

    for _ in range(REGISTERED_ACCOUNT_COUNT):
        account = Account().create()
        signature = sign(contract_address, account)
        response = post_register(account.address, signature)
        assert response.status_code == 200
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"] == messages.OK
        created_accounts.append(account)

    return created_accounts


@pytest.fixture(scope="session")
def created_calls(registered_accounts):
    """Crea un llamado por cuenta registrada y devuelve su metadata esperada."""
    created = {}
    factory = get_factory_contract()

    for account in registered_accounts:
        call_id = random_hash()
        closing_time = get_closing_time()
        response = post_create(account, call_id, closing_time)
        assert APPLICATION_JSON in response.headers['Content-type']
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"] == messages.OK
        assert response.status_code == 201

        on_chain_call = factory.functions.calls(to_bytes32(call_id)).call()
        created[call_id] = {
            "creator": on_chain_call[0],
            "cfp": on_chain_call[1],
            "closingTime": closing_time,
        }

    return created


def sign(message: str, account: Account) -> str:
    """Firma un mensaje desde la cuenta especificada."""
    signable_message: SignableMessage = encode_defunct(hexstr=message)
    return to_hex(account.sign_message(signable_message).signature)

def make_create_message(contract_address: str, call_id: str, closing_time: datetime) -> bytes:
    """Construye el mensaje a firmar para /create (20 + 32 + 32 = 84 bytes)."""
    closing_time_unix = int(closing_time.timestamp())
    return (
        bytes.fromhex(contract_address[2:])
        + bytes.fromhex(call_id[2:])
        + closing_time_unix.to_bytes(32, 'big')
    )


def post_create(account: Account, call_id, closing_time: Union[datetime,str]):
    """Crea una llamada a propuestas."""
    contract_address = get_contract_address()
    try:
        ct = closing_time if isinstance(closing_time, datetime) else isoparse(closing_time)
        signature = sign(make_create_message(contract_address, call_id, ct).hex(), account)
    except (ValueError, TypeError):
        signature = random_signature()
    if isinstance(closing_time, datetime):
        closing_time = closing_time.isoformat()
    return requests.post(
        url("create"),
        json={
            "callId": call_id,
            "signature": signature,
            "closingTime": closing_time},
        timeout=10)

def post_register(address, signature):
    """Registra una dirección."""
    return requests.post(
        url("register"),
        json={
            "address": address,
            "signature": signature},
        timeout=10)

def post_register_proposal(call_id, proposal):
    """Registra una propuesta."""
    return requests.post(
        url("register-proposal"),
        json={
            "callId": call_id,
            "proposal": proposal},
        timeout=10)

def get_proposal_data(call_id, proposal):
    """Obtiene los datos de una propuesta."""
    return requests.get(
        url("proposal-data", f"{call_id}/{proposal}"),
        timeout=3)

def test_authorized_unknown_address() -> None:
    """Prueba que una dirección desconocida no esté autorizada."""
    for _ in range(10):
        response = requests.get(url("authorized", random_address()), timeout=3)
        assert APPLICATION_JSON in response.headers['Content-type']
        assert response.status_code == 200
        validate(instance=response.json(), schema=authorized_schema)
        assert response.json()["authorized"] is False


def test_authorized_invalid_address() -> None:
    """Prueba que una dirección inválida no esté autorizada."""
    addresses = ["x", "0", "0x", "0x0", random_address()[:-1], random_address()[:-2], random_hash()]
    for address in addresses:
        response = requests.get(url("authorized", address), timeout=3)
        assert APPLICATION_JSON in response.headers['Content-type']
        assert response.status_code == 400
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"].startswith(messages.INVALID_ADDRESS)


def test_register_again(registered_accounts) -> None:
    """Prueba que una dirección ya registrada no pueda registrarse de nuevo."""
    contract_address = get_contract_address()
    for account in registered_accounts:
        signature = sign(contract_address, account)
        response = post_register(account.address, signature)
        assert response.status_code == 403
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"].startswith(
            messages.ALREADY_AUTHORIZED)


def test_register_detects_existing_on_chain_authorization() -> None:
    """Prueba que /register rechace cuentas ya autorizadas directamente en blockchain."""
    account = Account().create()
    authorize_on_chain(account.address)

    contract_address = get_contract_address()
    signature = sign(contract_address, account)
    response = post_register(account.address, signature)
    assert APPLICATION_JSON in response.headers['Content-type']
    validate(instance=response.json(), schema=message_schema)
    assert response.status_code == 403
    assert response.json()["message"].startswith(messages.ALREADY_AUTHORIZED)


def test_register_invalid_address() -> None:
    """Prueba que una dirección inválida no pueda registrarse."""
    signature = random_signature()
    addresses = ["x", "0", "0x", "0x0", random_address()[:-1], random_address()[:-2], random_hash()]
    for address in addresses:
        response = post_register(address, signature)
        assert APPLICATION_JSON in response.headers['Content-type']
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"].startswith(messages.INVALID_ADDRESS)
        assert response.status_code == 400


def test_register_invalid_signature(registered_accounts) -> None:
    """Prueba que una dirección con una firma inválida no pueda registrarse."""
    contract_address = get_contract_address()
    for account in registered_accounts[1:]:
        signature = sign(contract_address, registered_accounts[0])
        response = post_register(account.address, signature)
        assert APPLICATION_JSON in response.headers['Content-type']
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"].startswith(
            messages.INVALID_SIGNATURE)
        assert response.status_code == 400
    account = Account().create()
    contract_address = get_contract_address()
    overlong_sig = sign(contract_address, account) + "ab"
    invalid = [random_hash(), random_address(), random_hex(32), random_hex(64), overlong_sig,
               "signature"]
    for signature in invalid:
        response = post_register(account.address, signature)
        assert APPLICATION_JSON in response.headers['Content-type']
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"].startswith(
            messages.INVALID_SIGNATURE)
        assert response.status_code == 400


def test_authorized(registered_accounts) -> None:
    """Prueba que una dirección registrada esté autorizada."""
    for account in registered_accounts:
        response = requests.get(url("authorized", account.address), timeout=3)
        assert APPLICATION_JSON in response.headers['Content-type']
        assert response.status_code == 200
        validate(instance=response.json(), schema=authorized_schema)
        assert response.json()["authorized"]


def test_authorized_reads_blockchain_state() -> None:
    """Prueba que /authorized refleje autorizaciones hechas directamente en blockchain."""
    account = Account().create()
    authorize_on_chain(account.address)

    response = requests.get(url("authorized", account.address), timeout=3)
    assert APPLICATION_JSON in response.headers['Content-type']
    assert response.status_code == 200
    validate(instance=response.json(), schema=authorized_schema)
    assert response.json()["authorized"] is True


def test_register_invalid_mimetype() -> None:
    """Prueba que el registro con un tipo de contenido inválido falle."""
    account = Account().create()
    signature = sign(account.address, account)
    response = requests.post(
        url("register"),
        data={
            "address": account.address,
            "signature": signature},
        timeout=10)
    assert APPLICATION_JSON in response.headers['Content-type']
    validate(instance=response.json(), schema=message_schema)
    assert response.status_code == 400
    assert response.json()["message"].startswith(messages.INVALID_MIMETYPE)


def test_register_missing_field() -> None:
    """Prueba que el registro falle si falta algún campo requerido."""
    account = Account().create()
    contract_address = get_contract_address()
    signature = sign(contract_address, account)
    cases = [
        {"address": account.address},
        {"signature": signature},
        {},
    ]
    for body in cases:
        response = requests.post(url("register"), json=body, timeout=10)
        assert APPLICATION_JSON in response.headers['Content-type']
        validate(instance=response.json(), schema=message_schema)
        assert response.status_code == 400
        assert response.json()["message"] == messages.MISSING_FIELD


def test_create_unauthorized() -> None:
    """Prueba que una dirección no registrada no pueda crear una llamada."""
    account = Account().create()
    call_id = random_hash()
    closing_time = get_closing_time()
    response = post_create(account, call_id, closing_time)
    assert APPLICATION_JSON in response.headers['Content-type']
    validate(instance=response.json(), schema=message_schema)
    assert response.json()["message"].startswith(messages.UNAUTHORIZED)
    assert response.status_code == 403

def test_create_invalid_signature() -> None:
    """Prueba que una dirección con una firma inválida no pueda crear una llamada."""
    closing_time = get_closing_time()
    contract_address = get_contract_address()
    overlong_sig = sign(contract_address, Account().create()) + "ab"
    invalid = [random_hash(), random_address(), random_hex(64), overlong_sig, "signature"]
    for signature in invalid:
        response = requests.post(
            url("create"),
            json={
                "callId": random_hash(),
                "signature": signature,
                "closingTime": closing_time.isoformat()},
            timeout=10)
        assert APPLICATION_JSON in response.headers['Content-type']
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"].startswith(messages.INVALID_SIGNATURE)
        assert response.status_code == 400

def test_create_invalid_mimetype() -> None:
    """Prueba que la creación de una propuesta con un tipo de contenido inválido falle."""
    account = Account().create()
    call_id = random_hash()
    closing_time = get_closing_time()
    contract_address = get_contract_address()
    signature = sign(make_create_message(contract_address, call_id, closing_time).hex(), account)
    response = requests.post(
        url("create"),
        data={
            "callId": call_id,
            "signature": signature,
            "closingTime": closing_time.isoformat()},
        timeout=10)
    assert APPLICATION_JSON in response.headers['Content-type']
    validate(instance=response.json(), schema=message_schema)
    assert response.status_code == 400
    assert response.json()["message"].startswith(messages.INVALID_MIMETYPE)

def test_create_missing_field() -> None:
    """Prueba que la creación falle si falta algún campo requerido."""
    call_id = random_hash()
    closing_time = get_closing_time().isoformat()
    signature = random_signature()
    cases = [
        {"closingTime": closing_time, "signature": signature},
        {"callId": call_id, "signature": signature},
        {"callId": call_id, "closingTime": closing_time},
        {},
    ]
    for body in cases:
        response = requests.post(url("create"), json=body, timeout=10)
        assert APPLICATION_JSON in response.headers['Content-type']
        validate(instance=response.json(), schema=message_schema)
        assert response.status_code == 400
        assert response.json()["message"] == messages.MISSING_FIELD


def test_create_uses_blockchain_authorization() -> None:
    """Prueba que /create acepte cuentas autorizadas directamente en blockchain."""
    account = Account().create()
    call_id = random_hash()
    closing_time = get_closing_time()

    authorize_on_chain(account.address)

    response = post_create(account, call_id, closing_time)
    assert APPLICATION_JSON in response.headers['Content-type']
    validate(instance=response.json(), schema=message_schema)
    assert response.status_code == 201
    assert response.json()["message"] == messages.OK

    created_response = requests.get(url("calls", call_id), timeout=3)
    assert APPLICATION_JSON in created_response.headers['Content-type']
    assert created_response.status_code == 200
    validate(instance=created_response.json(), schema=calls_schema)
    assert created_response.json()["creator"] == account.address


def test_create_invalid_call_id(registered_accounts) -> None:
    """Prueba que una llamada con un identificador inválido falle."""
    invalid = ["00ab", "0xab", "0x00", random_hash()[:-2], random_address(), random_hash() + "ab"]
    for call_id in invalid:
        closing_time = get_closing_time()
        response = post_create(registered_accounts[0], call_id, closing_time)
        assert APPLICATION_JSON in response.headers['Content-type']
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"].startswith(
            messages.INVALID_CALLID)
        assert response.status_code == 400

def test_create_invalid_time_format(registered_accounts) -> None:
    """Prueba que una llamada con un formato de tiempo inválido falle."""
    invalid = ["x", "0", "0x", "2030-13-13", random_address(), random_hash(),
               1234567890, [2030, 1, 1]]
    for closing_time in invalid:
        call_id = random_hash()
        response = post_create(registered_accounts[0], call_id, closing_time)
        assert APPLICATION_JSON in response.headers['Content-type']
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"].startswith(
            messages.INVALID_TIME_FORMAT)
        assert response.status_code == 400

def test_create_invalid_closing_time(registered_accounts) -> None:
    """Prueba que una llamada con un tiempo de cierre inválido falle."""
    for account in registered_accounts:
        call_id = random_hash()
        closing_time = get_closing_time(True)
        response = post_create(account, call_id, closing_time)
        assert APPLICATION_JSON in response.headers['Content-type']
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"].startswith(messages.INVALID_CLOSING_TIME)
        assert response.status_code == 400

def test_already_created(created_calls, registered_accounts) -> None:
    """Prueba que una llamada ya creada no pueda crearse de nuevo."""
    for call_id in created_calls:
        closing_time = get_closing_time()
        response = post_create(registered_accounts[0], call_id, closing_time)
        assert APPLICATION_JSON in response.headers['Content-type']
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"].startswith(messages.ALREADY_CREATED)
        assert response.status_code == 403


def test_calls(created_calls) -> None:
    """Prueba que los datos de una llamada creada sean correctos."""
    for call_id, data in created_calls.items():
        response = requests.get(url("calls", call_id), timeout=3)
        assert APPLICATION_JSON in response.headers['Content-type']
        assert response.status_code == 200
        validate(instance=response.json(), schema=calls_schema)
        assert response.json()["creator"] == data["creator"]
        assert response.json()["cfp"] == data["cfp"]
    response = requests.get(url("calls", random_hash()), timeout=3)
    assert APPLICATION_JSON in response.headers['Content-type']
    assert response.status_code == 404
    validate(instance=response.json(), schema=message_schema)
    assert response.json()["message"].startswith(messages.CALLID_NOT_FOUND)
    invalid = ["00ab", "0xab", "0x00", random_hash()[:-2], random_address(), random_hash() + "ab"]
    for call_id in invalid:
        response = requests.get(url("calls", call_id), timeout=3)
        assert APPLICATION_JSON in response.headers['Content-type']
        assert response.status_code == 400
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"].startswith(messages.INVALID_CALLID)


def test_calls_and_closing_time_read_blockchain_state() -> None:
    """Prueba que /calls y /closing-time reflejen llamados creados fuera de la API."""
    creator = Account().create()
    call_id = random_hash()
    closing_time = get_closing_time()

    authorize_on_chain(creator.address)
    created = create_call_on_chain(call_id, closing_time, creator.address)

    response = requests.get(url("calls", call_id), timeout=3)
    assert APPLICATION_JSON in response.headers['Content-type']
    assert response.status_code == 200
    validate(instance=response.json(), schema=calls_schema)
    assert response.json()["creator"] == created["creator"]
    assert response.json()["cfp"] == created["cfp"]

    response = requests.get(url("closing-time", call_id), timeout=3)
    assert APPLICATION_JSON in response.headers['Content-type']
    assert response.status_code == 200
    validate(instance=response.json(), schema=closing_time_schema)
    assert isoparse(response.json()["closingTime"]) == created["closingTime"]


def test_created_closing_time(created_calls) -> None:
    """Prueba que el tiempo de cierre de una llamada creada sea correcto."""
    for call_id, data in created_calls.items():
        response = requests.get(url("closing-time", call_id), timeout=3)
        assert APPLICATION_JSON in response.headers['Content-type']
        assert response.status_code == 200
        validate(instance=response.json(), schema=closing_time_schema)
        closing_time = isoparse(response.json()["closingTime"])
        assert closing_time == data["closingTime"]
    response = requests.get(url("closing-time", random_hash()), timeout=3)
    assert APPLICATION_JSON in response.headers['Content-type']
    assert response.status_code == 404
    validate(instance=response.json(), schema=message_schema)
    assert response.json()["message"].startswith(messages.CALLID_NOT_FOUND)
    invalid = ["00ab", "0xab", "0x00", random_hash()[:-2], random_address(), random_hash() + "ab"]
    for call_id in invalid:
        response = requests.get(url("closing-time", call_id), timeout=3)
        assert APPLICATION_JSON in response.headers['Content-type']
        assert response.status_code == 400
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"].startswith(messages.INVALID_CALLID)




def test_register_proposal(created_calls) -> None:
    """Prueba que una dirección registrada pueda registrar una propuesta una sola vez."""
    block_number = 0
    timestamp = 0
    for call_id in created_calls:
        proposal = random_hash()
        response = post_register_proposal(call_id, proposal)
        assert APPLICATION_JSON in response.headers['Content-type']
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"] == messages.OK
        assert response.status_code == 201
        response = get_proposal_data(call_id, proposal)
        assert APPLICATION_JSON in response.headers['Content-type']
        validate(instance=response.json(), schema=proposal_data_schema)
        assert response.status_code == 200
        assert response.json()["sender"] == get_contract_owner()
        new_block_number = response.json()["blockNumber"]
        assert isinstance(new_block_number, int)
        assert new_block_number > 0 and new_block_number > block_number
        block_number = new_block_number
        new_timestamp = isoparse(response.json()["timestamp"]).timestamp()
        assert new_timestamp > 0 and new_timestamp >= timestamp
        timestamp = new_timestamp
        response = post_register_proposal(call_id, proposal)
        assert APPLICATION_JSON in response.headers['Content-type']
        validate(instance=response.json(), schema=message_schema)
        assert response.status_code == 403
        assert response.json()["message"].startswith(messages.ALREADY_REGISTERED)


def test_register_proposal_detects_existing_on_chain_data() -> None:
    """Prueba que /register-proposal detecte propuestas registradas directamente en blockchain."""
    creator = Account().create()
    call_id = random_hash()
    proposal = random_hash()
    closing_time = get_closing_time()

    authorize_on_chain(creator.address)
    created = create_call_on_chain(call_id, closing_time, creator.address)
    on_chain_proposal = register_proposal_on_chain(created["cfp"], proposal)

    duplicate_response = post_register_proposal(call_id, proposal)
    assert APPLICATION_JSON in duplicate_response.headers['Content-type']
    validate(instance=duplicate_response.json(), schema=message_schema)
    assert duplicate_response.status_code == 403
    assert duplicate_response.json()["message"].startswith(messages.ALREADY_REGISTERED)

    response = get_proposal_data(call_id, proposal)
    assert APPLICATION_JSON in response.headers['Content-type']
    assert response.status_code == 200
    validate(instance=response.json(), schema=proposal_data_schema)
    assert response.json()["sender"] == on_chain_proposal[0]
    assert int(response.json()["blockNumber"]) == on_chain_proposal[1]

def test_register_proposal_invalid_mimetype(created_calls) -> None:
    """Prueba que el registro de propuesta falle con un mimetype inválido."""
    for call_id in created_calls:
        proposal = random_hash()
        response = requests.post(
            url("register-proposal"),
            data={
                "callId": call_id,
                "proposal": proposal},
            timeout=10)
        assert APPLICATION_JSON in response.headers['Content-type']
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"].startswith(messages.INVALID_MIMETYPE)
        assert response.status_code == 400


def test_register_proposal_missing_field() -> None:
    """Prueba que el registro de propuesta falle si falta algún campo requerido."""
    call_id = random_hash()
    proposal = random_hash()
    cases = [
        {"callId": call_id},
        {"proposal": proposal},
        {},
    ]
    for body in cases:
        response = requests.post(url("register-proposal"), json=body, timeout=10)
        assert APPLICATION_JSON in response.headers['Content-type']
        validate(instance=response.json(), schema=message_schema)
        assert response.status_code == 400
        assert response.json()["message"] == messages.MISSING_FIELD


def test_register_proposal_invalid_call() -> None:
    """Prueba que el registro de propuesta falle con un callId inexistente o inválido."""
    proposal = random_hash()
    call_id = random_hash()
    response = post_register_proposal(call_id, proposal)
    assert APPLICATION_JSON in response.headers['Content-type']
    validate(instance=response.json(), schema=message_schema)
    assert response.json()["message"].startswith(messages.CALLID_NOT_FOUND)
    assert response.status_code == 404
    invalid = ["x", "0x", "0x0", random_hash()[:-2], random_address(), random_hash() + "ab"]
    for call_id in invalid:
        proposal = random_hash()
        response = post_register_proposal(call_id, proposal)
        assert APPLICATION_JSON in response.headers['Content-type']
        validate(instance=response.json(), schema=message_schema)
        assert response.status_code == 400
        assert response.json()["message"].startswith(messages.INVALID_CALLID)

def test_register_proposal_invalid_proposal(created_calls) -> None:
    """Prueba que una dirección registrada no pueda registrar una propuesta inválida."""
    for call_id in created_calls:
        invalid = ["x", "0x", "0x0", random_hash()[:-2], random_address(), random_hash() + "ab"]
        for proposal in invalid:
            response = post_register_proposal(call_id, proposal)
            assert APPLICATION_JSON in response.headers['Content-type']
            validate(instance=response.json(), schema=message_schema)
            assert response.status_code == 400
            assert response.json()["message"].startswith(messages.INVALID_PROPOSAL)

def test_proposal_data_invalid_input(created_calls) -> None:
    """Prueba que no se pueda obtener la información de una propuesta con un input inválido."""
    for call_id in created_calls:
        proposal = random_hash()
        response = get_proposal_data(call_id, proposal)
        assert APPLICATION_JSON in response.headers['Content-type']
        validate(instance=response.json(), schema=message_schema)
        assert response.json()["message"] == messages.PROPOSAL_NOT_FOUND
        assert response.status_code == 404
        invalid = ["x", "0x", "0x0", random_hash()[:-2], random_address(), random_hash() + "ab"]
        for invalid_hash in invalid:
            response = get_proposal_data(call_id, invalid_hash)
            assert APPLICATION_JSON in response.headers['Content-type']
            validate(instance=response.json(), schema=message_schema)
            assert response.status_code == 400
            assert response.json()["message"].startswith(messages.INVALID_PROPOSAL)
            response = get_proposal_data(invalid_hash, random_hash())
            assert APPLICATION_JSON in response.headers['Content-type']
            validate(instance=response.json(), schema=message_schema)
            assert response.status_code == 400
            assert response.json()["message"].startswith(messages.INVALID_CALLID)
    response = get_proposal_data(random_hash(), random_hash())
    assert APPLICATION_JSON in response.headers['Content-type']
    validate(instance=response.json(), schema=message_schema)
    assert response.status_code == 404
    assert response.json()["message"].startswith(messages.CALLID_NOT_FOUND)
