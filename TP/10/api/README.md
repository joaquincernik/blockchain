# Trabajo Práctico 10 - API

## Stack

- **Runtime:** Node.js + Express
- **Blockchain:** ethers.js v6
- **Base de datos:** SQLite (mediante `better-sqlite3` asíncrono)
- **Lenguaje:** ES Modules (`import`/`export`)

## Arquitectura

La API se sienta entre el frontend web y la blockchain:

```mermaid
flowchart LR
    Web -- HTTP --> API
    API -- ethers.js --> Hardhat[Hardhat Node]
    API --> SQLite[(SQLite)]
    API -- Wallet propia --> Contract[CFPFactory]
```

- **Escrituras on-chain**: la API envía transacciones al contrato usando la wallet del owner (derivada de `CFP_MNEMONIC`). El frontend también escribe directamente vía MetaMask (`register()`, `create()`).
- **Persistencia**: SQLite almacena nombres, nonces, estados y datos de llamados/propuestas.
- **Polling de eventos**: la API escucha eventos del contrato (`CreatorRegistered`, `CreatorAuthorized`, `CreatorUnauthorized`, `CFPCreated`) y sincroniza la BD automáticamente cada 1s.

## Endpoints

### CFP (Call For Proposals)

| Método | Ruta | Controlador | Requiere firma | Interacción contrato |
|--------|------|-------------|----------------|---------------------|
| `POST` | `/create` | `cfpController.create` | EIP-712 | — (solo BD) |
| `GET` | `/calls` | `cfpController.callsGetAll` | No | Lectura: `creatorsCount`, `creatorsList`, `createdBy`, `calls`, `closingTime` |
| `GET` | `/calls/:call_id` | `cfpController.callId` | No | Lectura: `calls()` si status=created |
| `GET` | `/closing-time/:call_id` | `cfpController.closingTime` | No | Lectura: `closingTime()` del contrato CFP |
| `POST` | `/register-proposal` | `proposalController.registerProposal` | No | Escritura: `registerProposal()` |
| `GET` | `/proposal-data/:call_id/:proposal` | `cfpController.proposalData` | No | Lectura: `calls()`, `proposalData()` |
| `POST` | `/verify-proof` | `cfpController.verifyMerkel` | No | — (solo off-chain) |

### Registration (creadores)

| Método | Ruta | Controlador | Requiere firma | Interacción contrato |
|--------|------|-------------|----------------|---------------------|
| `POST` | `/register` | `registrationController.register` | EIP-712 | — (solo BD) |
| `GET` | `/authorized/:address` | `registrationController.authorizedAddress` | No | Lectura: `isAuthorized()` |
| `GET` | `/registrations` | `registrationController.registrationsGetAll` | No | — (solo BD) |
| `GET` | `/registrations/:address` | `registrationController.registrationsGet` | No | Lectura: `isRegistered()`, `isAuthorized()` |
| `PATCH` | `/registrations/:address` | `registrationController.registrationsPatch` | EIP-712 | — (solo BD) |

### Admin

| Método | Ruta | Controlador | Requiere firma | Interacción contrato |
|--------|------|-------------|----------------|---------------------|
| `GET` | `/admin/address` | `registrationController.getAdminAddress` | No | — (solo env) |
| `GET` | `/admin/nonce` | `registrationController.getAdminNonce` | No | — (solo BD) |
| `GET` | `/admin/pending-creators` | `registrationController.getPendingCreators` | No | Lectura: `getAllPending()` |
| `GET` | `/admin/creators` | `registrationController.adminCreators` | No | Lectura: `creatorsList`, `getAllPending` + BD |
| `POST` | `/authorize/:address` | `registrationController.authorize` | EIP-712 | Escritura: `authorize()` |
| `POST` | `/unauthorize/:address` | `registrationController.unauthorize` | EIP-712 | Escritura: `unauthorize()` |

### Públicos (enriquecidos blockchain → BD)

| Método | Ruta | Controlador | Interacción contrato |
|--------|------|-------------|---------------------|
| `GET` | `/calls` | `cfpController.callsGetAll` | Lee on-chain: itera `creatorsList` → `createdBy` → `calls()` → `closingTime()`, luego enriquece con BD |
| `GET` | `/creators` | `registrationController.creatorsGetAll` | Lee on-chain: `creatorsList`, luego enriquece con BD |
| `GET` | `/admin/creators` | `registrationController.adminCreators` | Lee on-chain: `creatorsList` + `getAllPending`, luego enriquece con BD |

### Información del contrato

| Método | Ruta | Controlador | Interacción contrato |
|--------|------|-------------|---------------------|
| `GET` | `/contract-address` | `cfpController.contractAddress` | — (solo env) |
| `GET` | `/contract-abi` | inline | — (solo archivo) |
| `GET` | `/contract-owner` | `cfpController.contractOwner` | Lectura: `owner()` |

## Base de datos

### Tabla `registrations`

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `address` | `TEXT PRIMARY KEY` | Dirección Ethereum |
| `name` | `TEXT` | Nombre del creador (puede ser `NULL`) |
| `nonce` | `INTEGER` | Contador anti-replay, comienza en 1 |
| `status` | `TEXT` | `pending`, `registered` o `authorized` |

### Tabla `calls`

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `callId` | `TEXT PRIMARY KEY` | Identificador del llamado (bytes32 hex) |
| `title` | `TEXT` | Título (puede ser `NULL` si el evento aún no se sincronizó) |
| `description` | `TEXT` | Descripción (puede ser `NULL`) |
| `status` | `TEXT` | `pending` o `created` |

### Repositorios

| Archivo | Métodos clave |
|---------|--------------|
| `callsRepository.js` | `syncCallsDb()`, `getAllCallsDb()` — si callId existe sin title, hace UPDATE; si existe con title, lanza `ALREADY_CREATED`; si no existe, INSERT |
| `registrationsRepository.js` | `getAllRegistrationsDb()`, `syncNameRegistrationsDb()` (UPDATE name sin incrementar nonce), `incrementNonceRegistrationsDb()`, etc. |

## Esquema de firma EIP-712

### Dominio compartido

```json
{
  "name": "CFP API",
  "version": "1",
  "chainId": 31337,
  "verifyingContract": "<CFPFactory address>"
}
```

### Tipos

**`CreateRequest`** — `POST /create`:
| Campo | Tipo |
|-------|------|
| `operation` | `string` |
| `contract` | `address` |
| `callId` | `bytes32` |

**`RegisterRequest`** — `POST /register` y `PATCH /registrations/:address`:
| Campo | Tipo |
|-------|------|
| `operation` | `string` |
| `contract` | `address` |
| `nonce` | `uint256` |
| `name` | `string` |

**`AdminActionRequest`** — `POST /authorize/:address` y `POST /unauthorize/:address`:
| Campo | Tipo |
|-------|------|
| `operation` | `string` |
| `contract` | `address` |
| `nonce` | `uint256` |
| `target` | `address` |

## Variables de entorno

| Variable | Requerida | Descripción |
|----------|-----------|-------------|
| `CFP_MNEMONIC` | Sí | Mnemónico del owner (índice 0). Se usa para transacciones on-chain y como funder |
| `CFP_MNEMONIC_ADMIN` | Sí | Mnemónico del admin (índice 0). Cuenta que firma acciones administrativas |
| `CFP_FACTORY_ADDRESS` | Sí | Dirección del contrato `CFPFactory` desplegado |
| `CFP_ADMIN_ADDRESS` | Sí | Dirección de la cuenta administradora (derivada de `CFP_MNEMONIC_ADMIN`) |
| `CFP_DB_PATH` | No | Ruta del archivo SQLite (por defecto `./database/cfp.db`) |
| `CFP_WEB3_URI` | No | URL del nodo RPC (por defecto `http://127.0.0.1:8545`) |

## Estados de registración

| Estado | Significado |
|--------|-------------|
| `pending` | Desautorizado (estaba `authorized` y se revirtió) |
| `registered` | Registrado on-chain, pendiente de autorización |
| `authorized` | Autorizado por el admin para crear llamados |

El estado `archived` fue eliminado. Al desautorizar, el estado pasa a `pending` y la cuenta queda como `None` en el contrato.

## Ejecución

```bash
node api.js
```

Requiere el nodo Hardhat corriendo y el contrato desplegado. La API sincroniza eventos del contrato cada 1s (polling).

## Tests

Los tests están en `python_tests/` y usan `pytest` + `requests` + `jsonschema`.

| Archivo | Descripción |
|---------|-------------|
| `test_apiserver.py` | Suite principal (~2400 líneas). Prueba todos los endpoints de registro, autorización, llamados, propuestas y pruebas de Merkle. Define fixtures `authorized_accounts`, `created_calls` y helpers compartidos |
| `test_api_new_endpoints.py` | Tests para endpoints nuevos del TP10: `GET /contract-abi`, `GET /admin/address`, `GET /registrations` |
| `test_etapa_2.py` | Tests para endpoints públicos: `GET /calls`, `GET /creators`, `GET /admin/creators` (11 tests) |
| `test_onchain_state.py` | Tests de estado on-chain con transacciones directas del owner |

Ejecución:
```bash
cd python_tests
pip install -r requirements.txt
pytest test_etapa_2.py -v
```

**Nota:** los tests requieren el servidor corriendo y el nodo Hardhat con el contrato desplegado. Las fixtures `authorized_accounts` y `created_calls` tienen scope `session` (se ejecutan una vez y se reusan).

## Cambios respecto al TP9

### EIP-191 → EIP-712
Todas las firmas migraron a EIP-712 con datos tipeados. Ver sección de esquema de firma arriba.

### Bloqueo de registro del admin
`POST /register` devuelve `UNAUTHORIZED` si la dirección es el admin.

### Sincronización de eventos (polling)
La API escucha eventos del contrato cada 1s y sincroniza la BD automáticamente. No requiere intervención manual.

### Nuevos endpoints en Stage 2
- `GET /calls` — lista pública de llamados (blockchain + BD)
- `GET /creators` — lista pública de creadores autorizados (blockchain + BD)
- `GET /admin/creators` — panel de admin (autorizados + pendientes, blockchain + BD)
- `GET /admin/pending-creators` — lista de pendientes (blockchain)
