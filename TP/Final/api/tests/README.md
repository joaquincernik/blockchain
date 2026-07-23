# Tests de la API — CFP Blockchain

Suite unificada de tests para la API REST del sistema CFP (Call for Proposals).

## Estructura

| Archivo | Descripción |
|---------|-------------|
| `test_api.py` | Suite unificada de tests (~100+ tests) |
| `messages.py` | Constantes de mensajes de error compartidas |
| `requirements.txt` | Dependencias Python (pytest, web3, requests, etc.) |
| `test/MerkleVerifier.sol` | Contrato Solidity helper para verificar Merkle on-chain |
| `test/MerkleVerifier.json` | ABI + bytecode compilado del Verifier |

## Configuración

### Requisitos
- Hardhat node corriendo en `http://127.0.0.1:8545`
- API corriendo en `http://127.0.0.1:5000`
- Cuentas de test fondeadas en Hardhat

### Variables de entorno requeridas
```bash
export CFP_MNEMONIC="..."          # Mnemonic del deployer (índice 0 = owner, 1 = funder)
export CFP_MNEMONIC_ADMIN="..."    # Mnemonic del admin/api_manager
export CFP_FACTORY_ADDRESS="0x..."  # Dirección del factory desplegado
```

### Ejecución
```bash
cd api/tests
pip install -r requirements.txt
pytest test_api.py -v
```

### Comandos útiles
```bash
# Ejecutar todos los tests
pytest test_api.py -v

# Ejecutar una sección específica
pytest test_api.py -v -k "test_register"

# Ejecutar con menos output
pytest test_api.py -v --tb=short

# Ejecutar un test específico
pytest test_api.py -v -k "test_build_proposal_success"
```

## Fixtures

| Fixture | Scope | Descripción |
|---------|-------|-------------|
| `settle_hardhat` | function | Minea un bloque después de cada test (autouse) |
| `authorized_accounts` | session | 10 cuentas: crea, fondea, registra on-chain + API, autoriza |
| `created_calls` | session | Un llamado por cada cuenta autorizada |
| `verifier_contract` | session | Despliega MerkleVerifier.sol (OpenZeppelin) |
| `sync_owner_nonce_after_direct_writes` | module | Compensa nonces del owner tras TXs directas on-chain |

## Categorías de tests

### 1. Registración (~18 tests)
CRUD de creadores: registro vía API, transición on-chain → API, validación de firmas, nombres (vacíos, espacios, límite 512 bytes), MIME types, campos requeridos.

### 2. Autorización / Desautorización (~8 tests)
Flujo admin: authorize, unauthorize, re-autorizar, re-registrar, firmas inválidas, nonces, cuentas no registradas.

### 3. Llamados (~14 tests)
Creación con firma EIP-712, validación de callId (RLP), límites de título (512 bytes) y descripción (4096 bytes), whitespace, duplicados, estado pending, closing time.

### 4. Propuestas (~8 tests)
Registro on-chain + API, Merkle proofs verificados localmente, límites (125 archivos, 512/4096 bytes), archivos duplicados, propuesta directa on-chain (sin API).

### 5. Verificación Merkle (~5 tests)
Pruebas de Merkle tree, verificación on-chain con MerkleVerifier (OpenZeppelin), proof vacío, proof inválido, prueba > 7 elementos.

### 6. Públicos — Listados (~11 tests)
GET /calls, /creators, /admin/creators: estructura JSON, enriquecimiento con DB, formato ISO 8601, cuentas pending.

### 7. Config / Contrato (~6 tests)
ABI del factory, admin address, listado de registros.

### 8. Estado on-chain (1 test)
Reflejo de cambios on-chain (authorize/unauthorize directo) en GET /authorized.

### 9. Temporal — Drafts (8 tests) — NUEVO
`POST /register-temporal`, `GET /register-temporal/:addr`, `POST /call-temporal`, `GET /calls-temporal/:addr`. Borradores de registro y llamado antes de enviar TX a blockchain.

### 10. My Calls / Call Status (4 tests) — NUEVO
`GET /my-calls/:addr`, `GET /calls/:callId/status`. Consulta de llamados por creador y estado on-chain.

### 11. Build Proposal (3 tests) — NUEVO
`POST /build-proposal`. Construcción de Merkle tree sin transacción on-chain.

### 12. Check Proposal / Receipt (5 tests) — NUEVO
`GET /calls/:callId/check-proposal/:addr`, `GET /calls/:callId/receipt/:addr`. Verificación de propuesta y descarga de recibo.

### 13. Token Config (1 test) — NUEVO
`GET /token/config`. Retorna dirección y ABI del CFPToken.

### 14. ENS Endpoints (7 tests) — NUEVO
`GET /ens/config`, `/ens/abis`, `/ens/resolve/:name`, `/ens/reverse/:addr`, `/ens/check/:name`, `/ens/batch-reverse`. Resolución ENS y configuración.

### 15. Proposal Sync (2 tests) — NUEVO
`POST /proposal-sync`. Sincronización de propuestas existentes on-chain a la DB.

### 16. Deliveries (4 tests) — NUEVO
`GET /deliveries/:callId`, `/deliveries/:callId/proposals`, `/files/:callId/:proposalId`, `/files/:callId/:proposalId/:filename`. Consultas de entregas y archivos.

## Total

**~100+ tests** cubriendo registración, autorización, llamados, propuestas, Merkle, ENS, token, entregas, temporales y más.
