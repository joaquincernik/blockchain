# Trabajo Práctico 10 - Tests de Python

## Stack

- **Test runner:** pytest 9
- **HTTP client:** requests
- **JSON schema validation:** jsonschema
- **Blockchain:** web3.py + eth-account + eth_account.messages (EIP-712)

## Archivos de test

| Archivo | Tests | Dependencias | Propósito |
|---------|-------|-------------|-----------|
| `test_apiserver.py` | ~80 tests | — | Suite principal. Prueba todos los endpoints de registro, autorización, update, llamados, propuestas y Merkle proofs. Define fixtures y helpers compartidos |
| `test_api_new_endpoints.py` | 10 tests | `test_apiserver` | Endpoints nuevos del TP10: `GET /contract-abi`, `GET /admin/address`, `GET /registrations` |
| `test_etapa_2.py` | 11 tests | `test_apiserver` | Endpoints públicos de Stage 2: `GET /calls`, `GET /creators`, `GET /admin/creators` |
| `test_onchain_state.py` | 2 tests | `test_apiserver` | Verifica que la API refleje cambios hechos directamente on-chain (sin pasar por la API) |

## Fixtures principales

Definidas en `test_apiserver.py` y disponibles en todos los archivos via `pytest_plugins = ["test_apiserver"]`:

| Fixture | Scope | Descripción |
|---------|-------|-------------|
| `settle_hardhat` | function (autouse) | Mina un bloque vacío después de cada test para evitar nonces stale en Hardhat |
| `authorized_accounts` | session | Crea 10 cuentas nuevas, las fondea, registra on-chain y vía API, y las autoriza (owner firma). Reutilizado por todos los tests |
| `created_calls` | session | Depende de `authorized_accounts`. Crea un llamado por cada cuenta autorizada (POST /create + send_create_tx) y espera confirmación on-chain |
| `verifier_contract` | session | Despliega el contrato MerkleVerifier (OpenZeppelin) una vez por sesión. Verifica SHA-256 del .sol contra el .json compilado |

## Helpers compartidos (en `test_apiserver.py`)

### Conexión

| Función | Descripción |
|---------|-------------|
| `get_w3()` | Instancia global de Web3 |
| `get_factory_contract()` | Retorna `(contract, owner_account)` para interactuar directo con el contrato |
| `get_funder_account()` | Cuenta índice 1 de `CFP_MNEMONIC` (para fondear) |
| `get_admin_account()` | Cuenta de `CFP_MNEMONIC_ADMIN` (índice 0) |
| `get_contract_address()` | `GET /contract-address` |
| `get_contract_owner()` | `GET /contract-owner` |
| `fund_account(address)` | Transfiere 0.01 ETH desde el funder |

### EIP-712

| Función | Descripción |
|---------|-------------|
| `make_domain(contract_address)` | Construye dominio EIP-712 |
| `sign_typed_data(domain, types, message, account)` | Firma datos tipeados |
| `make_register_message(contract, name)` | Mensaje para `POST /register` |
| `make_update_message(contract, nonce, name)` | Mensaje para `PATCH /registrations/:address` |
| `make_authorize_message(contract, nonce, target)` | Mensaje para `POST /authorize/:address` |
| `make_unauthorize_message(contract, nonce, target)` | Mensaje para `POST /unauthorize/:address` |
| `make_create_message(contract, call_id)` | Mensaje para `POST /create` |

### On-chain

| Función | Descripción |
|---------|-------------|
| `send_register_tx(account)` | Llama a `contract.register()` directamente |
| `send_create_tx(account, call_id, closing_time)` | Llama a `factory.create()` directamente |
| `make_call_id(title, description)` | Computa callId como `keccak256(rlp([title, description]))` |
| `get_closing_time(past=False)` | Genera fecha aleatoria futura/pasada |

### API requests

| Función | Endpoint |
|---------|----------|
| `url(action, arg=None)` | Construye URL `http://127.0.0.1:5000/{action}/{arg}` |
| `post_register(address, signature, name)` | `POST /register` |
| `post_authorize(address, signature)` | `POST /authorize/:address` |
| `post_unauthorize(address, signature)` | `POST /unauthorize/:address` |
| `post_create(account, title, description)` | `POST /create` (genera callId + firma) |
| `post_register_proposal(call_id, title, description, files)` | `POST /register-proposal` |
| `get_registration(address)` | `GET /registrations/:address` |
| `get_proposal_data(call_id, proposal)` | `GET /proposal-data/:call_id/:proposal` |
| `patch_registration(address, name, signature)` | `PATCH /registrations/:address` |
| `get_admin_nonce()` | `GET /admin/nonce` |

### Polling

| Función | Descripción |
|---------|-------------|
| `wait_for_registration_status(address, expected, timeout=15)` | Espera hasta que `GET /registrations/:address` tenga el estado esperado |
| `wait_for_call_status(call_id, expected, timeout=15)` | Espera hasta que `GET /calls/:call_id` tenga el estado esperado |

## Lo que prueba cada archivo

### `test_apiserver.py`

- **Registro**: dirección inválida, firma inválida, name demasiado largo, name vacío, mimetype incorrecto, missing field
- **Autorización**: cuenta desconocida, dirección inválida, firma inválida, re-autorización después de desautorizar
- **Desautorización**: preserva nombre/nonce, estado pasa a `pending`
- **Update de perfil**: firma inválida, name demasiado largo, name vacío, address no registrada
- **Creación de llamado**: firma inválida, callId mismatch, mimetype incorrecto, llamado duplicado, creador no autorizado
- **Propuestas**: registro, archivos duplicados, callId inválido, proposalData
- **Merkle proofs**: verify-proof
- **Closing time**: formato ISO 8601, llamado pendiente sin closing time

### `test_api_new_endpoints.py`

| Test | Endpoint | Verifica |
|------|----------|---------|
| `test_contract_abi` | `GET /contract-abi` | ABI array no vacío |
| `test_contract_abi_has_expected_functions` | `GET /contract-abi` | Contiene `register`, `authorize`, `unauthorize`, `create`, `isAuthorized`, `isRegistered` |
| `test_admin_address` | `GET /admin/address` | Formato 0x + 40 hex |
| `test_admin_address_matches_known` | `GET /admin/address` | Coincide con `get_admin_account()` |
| `test_registrations_list_structure` | `GET /registrations` | Array con `{address, name, nonce, status}` |
| `test_registrations_list_with_data` | `GET /registrations` | Creador registrado aparece en el listado |

### `test_etapa_2.py`

| Test | Endpoint | Verifica |
|------|----------|---------|
| `test_calls_list_structure` | `GET /calls` | Array con schema `{callId, title, description, status, creator, cfp, closingTime}` |
| `test_calls_list_includes_created_calls` | `GET /calls` | Llamados del fixture `created_calls` aparecen con datos correctos |
| `test_calls_list_closing_time_format` | `GET /calls` | `closingTime` es ISO 8601 o null |
| `test_calls_list_title_enrichment` | `GET /calls` | Title/description desde BD |
| `test_creators_list_structure` | `GET /creators` | Array con schema `{address, name, nonce, status}` |
| `test_creators_includes_authorized` | `GET /creators` | Cuentas autorizadas aparecen |
| `test_creators_includes_name_and_nonce` | `GET /creators` | Enriquecimiento BD (name, nonce) |
| `test_admin_creators_structure` | `GET /admin/creators` | `{authorized: [...], pending: [...]}` |
| `test_admin_creators_authorized_matches_authorized_accounts` | `GET /admin/creators` | Cuentas autorizadas en array authorized |
| `test_admin_creators_pending` | `GET /admin/creators` | Cuenta registrada sin autorizar aparece en pending |
| `test_admin_creators_enrichment` | `GET /admin/creators` | Items tienen name y nonce |

### `test_onchain_state.py`

| Test | Verifica |
|------|----------|
| `test_api_reflects_direct_authorize` | Owner autoriza directamente en el contrato → `GET /registrations/:address` refleja estado `authorized` |
| `test_api_reflects_direct_unauthorize` | Owner desautoriza directamente en el contrato → `GET /registrations/:address` refleja estado `pending` |

## Ejecución

```bash
cd api/python_tests
pip install -r requirements.txt
pytest test_etapa_2.py -v        # Solo tests de Stage 2
pytest test_apiserver.py -v      # Suite principal
pytest test_api_new_endpoints.py -v
pytest test_onchain_state.py -v
pytest -v                        # Todos juntos
```

Requiere el nodo Hardhat corriendo, el contrato desplegado y las variables de entorno:

| Variable | Requerida | Descripción |
|----------|-----------|-------------|
| `CFP_FACTORY_ADDRESS` | Sí | Dirección del contrato `CFPFactory` desplegado |
| `CFP_MNEMONIC` | Sí | Mnemónico del owner del contrato |
| `CFP_MNEMONIC_ADMIN` | Sí | Mnemónico de la cuenta administradora |
| `CFP_WEB3_URI` | No | URL del nodo RPC (por defecto `http://localhost:8545`) |

Ejemplo:

```bash
export CFP_FACTORY_ADDRESS=0x2995f2f4d9A91f6AE71433Fb069Ae3196dDEa8ab
export CFP_MNEMONIC_ADMIN="vague sister random solution wagon style mom alter truly code wisdom winter"
export CFP_MNEMONIC="fury fall enforce tomorrow skull monitor light link evidence sudden game view"
pytest test_etapa_2.py -v
```

## Cambios respecto al TP9

### EIP-191 → EIP-712
Todas las firmas migraron de mensajes planos con prefijo a `encode_typed_data`. Ver `sign_typed_data()` y `make_*_message()`.

### Cuenta administradora separada
`get_admin_account()` ahora lee de `CFP_MNEMONIC_ADMIN` en vez de derivarse del mismo mnemónico que el owner.

### Eliminación del estado `archived`
Tres tests renombrados y actualizados porque `unauthorize()` ahora pasa a `pending` en vez de `archived`.

### Nuevos tests en Stage 2
- `test_etapa_2.py` — 11 tests para `GET /calls`, `GET /creators`, `GET /admin/creators`
- Tests de fondeo (`GET /fonder/:address`) eliminados (el endpoint ya no existe)
