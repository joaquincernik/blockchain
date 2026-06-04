# Trabajo Práctico 10 - Tests de Python

## Cambios respecto al TP9

### 1. Esquema de firma: EIP-191 → EIP-712

Todas las firmas en los tests migraron de EIP-191 (mensaje plano con prefijo `\x19Ethereum Signed Message`) a EIP-712 (datos tipeados estructurados), para coincidir con la nueva implementación del servidor.

En TP9 se construían mensajes binarios planos del estilo:

```python
REGISTER_PREFIX = b"registerPOST"
msg = REGISTER_PREFIX + bytes.fromhex(contract_address[2:]) + (0).to_bytes(32, "big") + name.encode("utf-8")
signature = sign_bytes(msg, account)
```

En TP10 se usa `encode_typed_data` de `eth_account.messages`:

```python
domain = make_domain(contract_address)
types = REGISTER_TYPES
message = {"operation": "register", "contract": contract_address.lower(), "nonce": 0, "name": name}
signature = sign_typed_data(domain, types, message, account)
```

#### Funciones eliminadas

- `sign(message: str, account)` — firmaba con `encode_defunct(hexstr=...)`
- `sign_bytes(message: bytes, account)` — firmaba con `encode_defunct(primitive=...)`
- Las constantes `CREATE_PREFIX`, `REGISTER_PREFIX`, `UPDATE_PREFIX`, `AUTHORIZE_PREFIX`, `UNAUTHORIZE_PREFIX`

#### Funciones agregadas

- `make_domain(contract_address)` — construye el dominio EIP-712 con `{"name": "CFP API", "version": "1", "chainId": 31337, "verifyingContract": address}`
- `sign_typed_data(domain, types, message, account)` — firma usando `encode_typed_data` + `account.sign_message()`
- Las constantes `DOMAIN_TEMPLATE`, `REGISTER_TYPES`, `ADMIN_TYPES`, `CREATE_TYPES`

#### Funciones modificadas

Las funciones `make_*_message()` ahora retornan una tupla `(domain, types, message_dict)` en lugar de `bytes`:

| Función | Operación | Tipo EIP-712 |
|---------|-----------|-------------|
| `make_register_message` | `"register"` | `RegisterRequest` |
| `make_update_message` | `"register"` | `RegisterRequest` |
| `make_authorize_message` | `"authorize"` | `AdminActionRequest` |
| `make_unauthorize_message` | `"unauthorize"` | `AdminActionRequest` |
| `make_create_message` | `"create"` | `CreateRequest` |

#### Tipos EIP-712

**`CreateRequest`** — registro de llamado (`POST /create`):

| Campo | Tipo |
|-------|------|
| `operation` | `string` |
| `contract` | `address` |
| `callId` | `bytes32` |

**`RegisterRequest`** — registro y actualización de creador (`POST /register`, `PATCH /registrations/:address`):

| Campo | Tipo |
|-------|------|
| `operation` | `string` |
| `contract` | `address` |
| `nonce` | `uint256` |
| `name` | `string` |

**`AdminActionRequest`** — autorización y desautorización (`POST /authorize/:address`, `POST /unauthorize/:address`):

| Campo | Tipo |
|-------|------|
| `operation` | `string` |
| `contract` | `address` |
| `nonce` | `uint256` |
| `target` | `address` |

#### Import modificado

```python
# TP9
from eth_account.messages import SignableMessage, encode_defunct

# TP10
from eth_account.messages import encode_typed_data
```

### 2. Cuenta administradora: mnemónico separado

En TP9 la cuenta administradora se derivaba del mismo mnemónico que el owner (cuenta índice 1 o 2). En TP10 se utiliza un mnemónico independiente, leído de la variable de entorno `CFP_MNEMONIC_ADMIN`:

```python
def get_admin_account():
    mnemonic = os.environ.get("CFP_MNEMONIC_ADMIN", "")
    return w3.eth.account.from_mnemonic(mnemonic)
```

Esto separa las responsabilidades: el owner del contrato (índice 0 de `CFP_MNEMONIC`) despliega y administra on-chain, mientras que el admin firma operaciones administrativas desde la API.

Las cuentas derivadas del mnemónico principal `CFP_MNEMONIC` son:

| Cuenta | Índice BIP44 | Función de acceso |
|--------|-------------|-------------------|
| Owner del contrato | `0` | `get_factory_contract()` |
| Fondeador (faucet) | `1` | `get_funder_account()` |

### 3. Eliminación del estado `archived`

El estado `archived` fue eliminado del flujo de registración. Esto afectó a tres tests:

- **`test_api_unauthorize_archived`** renombrado a `test_api_unauthorize_with_calls`: después de desautorizar una cuenta con llamados, el estado es `"pending"` (no `"archived"`). El reintento de desautorización ahora retorna 200 (el contrato no revierte) en lugar de 404.

- **`test_api_authorize_archived`** renombrado a `test_api_authorize_after_unauthorize`: una cuenta desautorizada puede ser re-autorizada exitosamente (200), ya que no hay bloqueo por estado `archived`.

- **`test_archived_reregister`** renombrado a `test_reregister_after_unauthorize`: después de desautorizar, la cuenta vuelve a `"pending"`. Puede registrarse on-chain (`send_register_tx`) y el event listener la actualiza a `"registered"`. Luego puede ser re-autorizada. Ya no se prueba `POST /register` para re-registrar (el servidor retorna 403 si la cuenta ya existe en la BD).

- **`test_api_unauthorize`**: se actualizó la aserción: la cuenta desautorizada preserva su nombre y nonce en la BD (estado `"pending"`), en lugar de eliminarse.


### 4. Nuevo archivo de tests: `test_api_new_endpoints.py`

Se creó `test_api_new_endpoints.py` para cubrir los 4 endpoints agregados en TP10 que no existían en TP9:

| Endpoint | Método | Propósito |
|----------|--------|-----------|
| `GET /contract-abi` | Lectura | Devuelve el ABI completo del contrato `CFPFactory` |
| `GET /admin/address` | Lectura | Devuelve la dirección de la cuenta administradora |
| `GET /registrations` | Lectura | Lista todas las registraciones de la base de datos |
| `GET /fonder/:address` | Escritura | Transfiere 100 ETH desde el owner a la dirección indicada |

#### Tests incluidos

| Test | Endpoint | Lo que verifica |
|------|----------|-----------------|
| `test_contract_abi` | `GET /contract-abi` | Status 200, respuesta es objeto con `factoryABI` como array no vacío |
| `test_contract_abi_has_expected_functions` | `GET /contract-abi` | El ABI contiene las funciones esperadas (`register`, `authorize`, `unauthorize`, `create`, `isAuthorized`, `isRegistered`) |
| `test_admin_address` | `GET /admin/address` | Status 200, dirección con formato Ethereum válido (0x + 40 hex) |
| `test_admin_address_matches_known` | `GET /admin/address` | La dirección devuelta coincide con `get_admin_account()` |
| `test_registrations_list_structure` | `GET /registrations` | Status 200, array con items que tienen `address`, `name`, `nonce`, `status` |
| `test_registrations_list_with_data` | `GET /registrations` | Un creador registrado aparece en el listado con sus datos correctos |
| `test_fonder_valid_address` | `GET /fonder/:address` | Status 200, recibo con `status == 1` (tx exitosa) |
| `test_fonder_balance_increased` | `GET /fonder/:address` | El balance de la cuenta fondeada aumenta exactamente en 100 ETH |
| `test_fonder_unknown_address` | `GET /fonder/:address` | Funciona también para direcciones sin fondos previos |
| `test_fonder_invalid_address` | `GET /fonder/:address` | Dirección inválida retorna 400 con `INVALID_ADDRESS` |


## Ejecución

```bash
cd api/python_tests
python3 -m pytest test_apiserver.py -v
python3 -m pytest test_onchain_state.py -v
python3 -m pytest test_api_new_endpoints.py -v
# Todos juntos
python3 -m pytest -v
```
Requiere el nodo Hardhat corriendo, el contrato desplegado y las siguientes variables de entorno:

| Variable | Requerida | Descripción |
|----------|-----------|-------------|
| `CFP_WEB3_URI` | No | URL del nodo RPC (por defecto `http://localhost:8545`) |
| `CFP_MNEMONIC` | Sí | Mnemónico BIP39 del owner del contrato |
| `CFP_MNEMONIC_ADMIN` | Sí | Mnemónico BIP39 de la cuenta administradora |
| `CFP_FACTORY_ADDRESS` | Sí | Dirección del contrato `CFPFactory` desplegado |

*ejemplo*
```bash
export CFP_FACTORY_ADDRESS=0x2995f2f4d9A91f6AE71433Fb069Ae3196dDEa8ab
export CFP_MNEMONIC_ADMIN="vague sister random solution wagon style mom alter truly code wisdom winter"
export CFP_MNEMONIC="fury fall enforce tomorrow skull monitor light link evidence sudden game view"
pytest -v test_apiserver.py 
```