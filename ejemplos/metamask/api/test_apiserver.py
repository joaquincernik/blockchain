"""Casos de prueba para el servidor de API de Stamper.sol"""
from os import urandom

import requests
from eth_account import Account
from eth_account.messages import encode_defunct, encode_typed_data
from jsonschema import validate

stamped_200_schema = {
    "type": "object",
    "properties": {
        "signer": {"type": "string"},
        "blockNumber": {
            "anyOf": [
                {"type": "number"},
                {"type": "string"}
            ]
        },
    },
    "required": ["signer", "blockNumber"]
}

stamp_201_schema = {
    "type": "object",
    "properties": {
        "transaction": {"type": "string"},
        "blockNumber": {
            "anyOf": [
                {"type": "number"},
                {"type": "string"}
            ]
        },
    },
    "required": ["transaction", "blockNumber"]
}

stamp_403_schema = {
    "type": "object",
    "properties": {
        "message": {"type": "string"},
        "signer": {"type": "string"},
        "blockNumber": {
            "anyOf": [
                {"type": "number"},
                {"type": "string"}
            ]
        },
    },
    "required": ["signer", "blockNumber", "message"]
}

error_4XX_schema = {
    "type": "object",
    "properties": {
        "message": {"type": "string"},
    },
    "required": ["message"]
}


SERVER = "http://127.0.0.1:5000"
APPLICATION_JSON = "application/json"


def stamped_url(hsh):
    """ Devuelve la URL para obtener el sello de tiempo de un hash"""
    return f"{SERVER}/stamped/{hsh}"


STAMP_URL = f"{SERVER}/stamp"


def random_hash():
    """ Devuelve un hash aleatorio"""
    return f"0x{urandom(32).hex()}"


def get_contract_info():
    """Obtiene la dirección y chainId del contrato desde el servidor"""
    response = requests.get(f"{SERVER}/contract", timeout=3)
    data = response.json()
    return data["address"], data.get("chainId", 31337)


def sign_eip191(hash_value, contract_address, private_key):
    """Firma hash + contract_address con EIP-191 (personal_sign)"""
    msg_bytes = bytes.fromhex(hash_value[2:]) + bytes.fromhex(contract_address[2:])
    message = encode_defunct(primitive=msg_bytes)
    signed = Account.sign_message(message, private_key=private_key)
    return "0x" + bytes(signed.signature).hex()


def sign_eip712(hash_value, contract_address, chain_id, private_key):
    """Firma un struct Stamp con EIP-712"""
    message = encode_typed_data(full_message={
        "domain": {
            "name": "Stamper",
            "version": "1",
            "chainId": chain_id,
            "verifyingContract": contract_address,
        },
        "types": {
            "EIP712Domain": [
                {"name": "name", "type": "string"},
                {"name": "version", "type": "string"},
                {"name": "chainId", "type": "uint256"},
                {"name": "verifyingContract", "type": "address"},
            ],
            "Stamp": [
                {"name": "hash", "type": "bytes32"},
            ],
        },
        "primaryType": "Stamp",
        "message": {"hash": bytes.fromhex(hash_value[2:])},
    })
    signed = Account.sign_message(message, private_key=private_key)
    return "0x" + bytes(signed.signature).hex()


def test_invalid_mimetype():
    """Prueba que el servidor responda correctamente a un mensaje con un mimetype inválido"""
    response = requests.post(STAMP_URL, data={"hash": random_hash()}, timeout=10)
    assert response.status_code == 400


def test_stamped_invalid_hash():
    """Prueba que el servidor responda correctamente a un mensaje con un hash inválido"""
    response = requests.get(stamped_url(1234), timeout=3)
    assert APPLICATION_JSON in response.headers['Content-type']
    assert response.status_code == 400
    validate(instance=response.json(), schema=error_4XX_schema)
    response = requests.get(stamped_url("aaaaa"), timeout=3)
    assert APPLICATION_JSON in response.headers['Content-type']
    assert response.status_code == 400
    validate(instance=response.json(), schema=error_4XX_schema)
    response = requests.get(stamped_url("0x01"), timeout=3)
    assert APPLICATION_JSON in response.headers['Content-type']
    assert response.status_code == 400
    validate(instance=response.json(), schema=error_4XX_schema)


def test_stamped_unstamped_hash():
    """Prueba que el servidor responda correctamente a un mensaje con un hash no sellado"""
    for _ in range(10):
        response = requests.get(stamped_url(random_hash()), timeout=3)
        assert APPLICATION_JSON in response.headers['Content-type']
        assert response.status_code == 404
        validate(instance=response.json(), schema=error_4XX_schema)


def test_stamp():
    """Prueba que el servidor responda correctamente a un mensaje de sellado"""
    hash_value = random_hash()
    response = requests.post(STAMP_URL, json={"hash": hash_value}, timeout=10)
    assert APPLICATION_JSON in response.headers['Content-type']
    assert response.status_code == 201
    response_dict = response.json()
    validate(instance=response_dict, schema=stamp_201_schema)
    block_number = response_dict["blockNumber"]
    response = requests.get(stamped_url(hash_value), timeout=3)
    assert APPLICATION_JSON in response.headers['Content-type']
    assert response.status_code == 200
    response_dict = response.json()
    validate(instance=response_dict, schema=stamped_200_schema)
    assert response_dict["blockNumber"] == block_number
    signer = response_dict["signer"]
    response = requests.post(STAMP_URL, json={"hash": hash_value}, timeout=10)
    assert APPLICATION_JSON in response.headers['Content-type']
    assert response.status_code == 403
    response_dict = response.json()
    validate(instance=response_dict, schema=stamp_403_schema)
    assert response_dict["blockNumber"] == block_number
    assert response_dict["signer"] == signer


def test_stamp_eip191():
    """Sella con firma EIP-191; verifica que el signer registrado sea el firmante"""
    contract_address, _ = get_contract_info()
    account = Account.create()
    hash_value = random_hash()
    signature = sign_eip191(hash_value, contract_address, account.key)
    response = requests.post(STAMP_URL, json={"hash": hash_value, "signature": signature}, timeout=10)
    assert APPLICATION_JSON in response.headers['Content-type']
    assert response.status_code == 201
    validate(instance=response.json(), schema=stamp_201_schema)
    response = requests.get(stamped_url(hash_value), timeout=3)
    assert response.status_code == 200
    assert response.json()["signer"].lower() == account.address.lower()


def test_stamp_eip191_explicit_type():
    """Sella con firma EIP-191 especificando type='EIP-191' explícitamente"""
    contract_address, _ = get_contract_info()
    account = Account.create()
    hash_value = random_hash()
    signature = sign_eip191(hash_value, contract_address, account.key)
    response = requests.post(STAMP_URL, json={"hash": hash_value, "signature": signature, "type": "EIP-191"}, timeout=10)
    assert response.status_code == 201
    response = requests.get(stamped_url(hash_value), timeout=3)
    assert response.json()["signer"].lower() == account.address.lower()


def test_stamp_eip712():
    """Sella con firma EIP-712; verifica que el signer registrado sea el firmante"""
    contract_address, chain_id = get_contract_info()
    account = Account.create()
    hash_value = random_hash()
    signature = sign_eip712(hash_value, contract_address, chain_id, account.key)
    response = requests.post(STAMP_URL, json={"hash": hash_value, "signature": signature, "type": "EIP-712"}, timeout=10)
    assert APPLICATION_JSON in response.headers['Content-type']
    assert response.status_code == 201
    validate(instance=response.json(), schema=stamp_201_schema)
    response = requests.get(stamped_url(hash_value), timeout=3)
    assert response.status_code == 200
    assert response.json()["signer"].lower() == account.address.lower()


def test_stamp_type_without_signature():
    """Especificar type sin signature es un error 400"""
    response = requests.post(STAMP_URL, json={"hash": random_hash(), "type": "EIP-191"}, timeout=10)
    assert APPLICATION_JSON in response.headers['Content-type']
    assert response.status_code == 400
    validate(instance=response.json(), schema=error_4XX_schema)


def test_stamp_invalid_type():
    """Un valor de type inválido devuelve 400"""
    valid_sig = "0x" + "aa" * 65
    response = requests.post(STAMP_URL, json={"hash": random_hash(), "signature": valid_sig, "type": "EIP-999"}, timeout=10)
    assert APPLICATION_JSON in response.headers['Content-type']
    assert response.status_code == 400
    validate(instance=response.json(), schema=error_4XX_schema)


def test_stamp_invalid_signature_format():
    """Una firma con formato inválido (longitud incorrecta) devuelve 400"""
    for bad_sig in ["not-a-signature", "0x1234", "0x" + "aa" * 64, "0x" + "aa" * 66]:
        response = requests.post(STAMP_URL, json={"hash": random_hash(), "signature": bad_sig}, timeout=10)
        assert APPLICATION_JSON in response.headers['Content-type']
        assert response.status_code == 400, f"Esperado 400 para firma '{bad_sig}'"
        validate(instance=response.json(), schema=error_4XX_schema)
