# Trabajo Práctico Final - API



## Ejecucion
### Terminal 1 (contracts/)

```bash
# Iniciar nodo local
CFP_MNEMONIC="fury fall enforce tomorrow skull monitor light link evidence sudden game view"  npx hardhat node
```

### Terminal 2 (contracts/)

```bash
# Fondear admin primero
CFP_MNEMONIC="fury fall enforce tomorrow skull monitor light link evidence sudden game view" CFP_MNEMONIC_ADMIN="vague sister random solution wagon style mom alter truly code wisdom winter" node scripts/fondear-admin.js

# Desplegar contratos
CFP_MNEMONIC="fury fall enforce tomorrow skull monitor light link evidence sudden game view" npm run deploy


```

### Terminal 3 (api/)

```bash
# Copiar los exports de terminal 2:
#ejkemplo salida
 export CFP_FACTORY_ADDRESS=0x2995f2f4d9A91f6AE71433Fb069Ae3196dDEa8ab
  export CFP_MNEMONIC_ADMIN="vague sister random solution wagon style mom alter truly code wisdom winter"
  export CFP_ADMIN_ADDRESS=0xD8e7ba4D3d379C4dfF15F321AC8e1C13a80EdEB5
  export CFP_MNEMONIC="fury fall enforce tomorrow skull monitor light link evidence sudden game view"
  export CFP_ENS_REGISTRY=0x798657984421B70004508916c92c73f2ff1b0cD9
  export CFP_ENS_RESOLVER=0xf6Cdb3D61Eb85040c706C5E536a4c07dCCF8faaa
  export CFP_ENS_REVERSE_REGISTRAR=0xf124Bc47fb8AC94C2b828836D57948fA274f414d
  export CFP_ENS_USUARIOS_REGISTRAR=0xCc9FAd2B3B5f93E66C7674bE873339F5a08548D3
  export CFP_ENS_LLAMADOS_REGISTRAR=0x85b298A4DCb4CD18Ab2FE2AA361980B4e12C4039
  export CFP_TOKEN_ADDRESS=0x1e242AE98bC98390a8aC745461504A54882BEA93
node api.js
```

### Terminal 4 (web/)

```bash
npm run dev
```

## Stack

- **Runtime:** Node.js + Express
- **Blockchain:** ethers.js v6
- **Base de datos:** SQLite (mediante `sqlite` asíncrono)
- **Lenguaje:** ES Modules (`import`/`export`)
- **Archivos:** multer (upload de propuestas y entregas)

## Arquitectura

La API se sienta entre el frontend web y la blockchain:

```mermaid
flowchart LR
    Web -- HTTP --> API
    API -- ethers.js --> Hardhat[Hardhat Node]
    API --> SQLite[(SQLite)]
    API -- Wallet propia --> Contract[CFPFactory]
    API -- wallet del usuario --> ENS[FIFSRegistrar ENS]
```

- **Escrituras on-chain**: la API envía transacciones al contrato usando la wallet del owner (derivada de `CFP_MNEMONIC`). El frontend también escribe directamente vía MetaMask (`register()`, `create()`, `approve()`, `depositGuarantee()`, etc.).
- **Persistencia**: SQLite almacena nombres, nonces, estados, datos de llamados/propuestas, borradores temporales y archivos entregados.
- **Polling de eventos**: la API escucha eventos del contrato (`CreatorRegistered`, `CreatorAuthorized`, `CreatorUnauthorized`, `CFPCreated`, `CFPTransferred`, `ProposalRegistered`, `CallFinalized`) y sincroniza la BD automáticamente.
- **Resolución ENS**: utilidad `utils/ens.js` resuelve nombres ENS con verificación anti-spoofing (resolución directa + reversa).
- **Almacenamiento de archivos**: propuestas y entregas se guardan en `uploads/<ensCall>/<ensProposer>/documentos/` y `recibo.json`.

## Endpoints

### CFP (Call For Proposals)

| Método | Ruta | Controlador | Requiere firma | Interacción contrato |
|--------|------|-------------|----------------|---------------------|
| `POST` | `/create` | `cfpController.create` | EIP-712 | — (solo BD) |
| `GET` | `/calls` | `cfpController.callsGetAll` | No | Lectura: `creatorsCount`, `creatorsList`, `createdBy`, `calls`, `closingTime`, `finalized`, `guaranteeAmount` |
| `GET` | `/calls/:call_id` | `cfpController.callId` | No | Lectura: `calls()` si status=created |
| `GET` | `/my-calls/:address` | `cfpController.getMyCalls` | No | Lectura: `createdByCount`, `createdBy`, `calls()` |
| `GET` | `/calls/:callId/status` | `cfpController.callStatus` | No | Lectura: `finalized`, `guaranteeAmount` |
| `GET` | `/closing-time/:call_id` | `cfpController.closingTime` | No | Lectura: `closingTime()` del contrato CFP |
| `POST` | `/call-temporal` | `cfpController.saveCallTemporal` | No | — (solo BD) |
| `GET` | `/calls-temporal/:address` | `cfpController.getCallsTemporal` | No | — (solo BD) |
| `POST` | `/verify-proof` | `cfpController.verifyMerkel` | No | — (solo off-chain) |
| `GET` | `/proposal-data/:call_id/:proposal` | `cfpController.proposalData` | No | Lectura: `calls()`, `proposalData()` |

### Propuestas

| Método | Ruta | Controlador | Requiere firma | Interacción contrato |
|--------|------|-------------|----------------|---------------------|
| `POST` | `/register-proposal` | `proposalController.registerProposal` | No | Escritura: `registerProposal()` |
| `POST` | `/build-proposal` | `proposalController.buildProposal` | No | — (solo Merkle off-chain) |
| `POST` | `/proposal-sync` | `proposalController.syncProposal` | No | Lectura: `proposalData()` |
| `GET` | `/calls/:callId/check-proposal/:address` | `proposalController.checkUserProposal` | No | Lectura: `proposalData()` iterando |
| `GET` | `/calls/:callId/receipt/:address` | `proposalController.getReceipt` | No | — (lee disco + BD) |
| `POST` | `/calls/:callId/store-receipt` | `proposalController.storeReceipt` | No | Lectura: `proposalData()` |

### Entregas (Deliveries)

| Método | Ruta | Controlador | Requiere firma | Interacción contrato |
|--------|------|-------------|----------------|---------------------|
| `POST` | `/deliver/:callId` | `cfpController.deliverPostClose` | No | Lectura: `finalized`, `proposalData()` |
| `GET` | `/deliveries/:callId` | `cfpController.getCallDeliveries` | No | — (solo BD) |
| `GET` | `/deliveries/:callId/proposals` | `cfpController.getCallProposalsForDelivery` | No | Lectura: `deliveryData()` |
| `GET` | `/files/:callId/:proposalId` | `cfpController.getProposalFiles` | No | — (solo disco) |
| `GET` | `/files/:callId/:proposalId/:filename` | `cfpController.getFile` | No | — (solo disco) |

### Registration (creadores)

| Método | Ruta | Controlador | Requiere firma | Interacción contrato |
|--------|------|-------------|----------------|---------------------|
| `POST` | `/register` | `registrationController.register` | EIP-712 | — (solo BD) |
| `GET` | `/authorized/:address` | `registrationController.authorizedAddress` | No | Lectura: `isAuthorized()` |
| `GET` | `/registrations` | `registrationController.registrationsGetAll` | No | — (solo BD) |
| `GET` | `/registrations/:address` | `registrationController.registrationsGet` | No | Lectura: `isRegistered()`, `isAuthorized()` |
| `PATCH` | `/registrations/:address` | `registrationController.registrationsPatch` | EIP-712 | — (solo BD) |
| `POST` | `/register-temporal` | `registrationController.registerTemporal` | No | — (solo BD) |
| `GET` | `/register-temporal/:address` | `registrationController.getTemporal` | No | — (solo BD) |

### Admin

| Método | Ruta | Controlador | Requiere firma | Interacción contrato |
|--------|------|-------------|----------------|---------------------|
| `GET` | `/admin/address` | `registrationController.getAdminAddress` | No | — (solo env) |
| `GET` | `/admin/nonce` | `registrationController.getAdminNonce` | No | — (solo BD) |
| `GET` | `/admin/pending-creators` | `registrationController.getPendingCreators` | No | Lectura: `getAllPending()` |
| `GET` | `/admin/creators` | `registrationController.adminCreators` | No | Lectura: `creatorsList`, `getAllPending` + BD + batch reverse ENS |
| `POST` | `/authorize/:address` | `registrationController.authorize` | EIP-712 | Escritura: `authorize()` |
| `POST` | `/unauthorize/:address` | `registrationController.unauthorize` | EIP-712 | Escritura: `unauthorize()` |

### Públicos (enriquecidos blockchain → BD)

| Método | Ruta | Controlador | Interacción contrato |
|--------|------|-------------|---------------------|
| `GET` | `/calls` | `cfpController.callsGetAll` | Lee on-chain: itera `creatorsList` → `createdBy` → `calls()` → `closingTime()`, enriquece con BD + batch reverse ENS |
| `GET` | `/creators` | `registrationController.creatorsGetAll` | Lee on-chain: `creatorsList`, enriquece con BD + batch reverse ENS |

### ENS

| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/ens/config` | Retorna direcciones del registry y resolver |
| `GET` | `/ens/abis` | Retorna ABIs de registry, resolver, FIFSRegistrar y ReverseRegistrar |
| `GET` | `/ens/resolve/:name` | Resuelve nombre ENS a dirección |
| `GET` | `/ens/reverse/:address` | Resolución reversa: dirección a nombre ENS (con verificación anti-spoofing) |
| `GET` | `/ens/check/:name` | Verifica si un nombre está registrado |
| `GET` | `/ens/batch-reverse` | Resolución reversa en lote (`?addresses=0x...,0x...`) |

### Token ERC-20

| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/token/config` | Retorna dirección y ABI del contrato CFPToken |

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
| `status` | `TEXT` | `pending`, `created`, `closed` o `finished` |
| `cfp` | `TEXT` | Dirección del contrato CFP del llamado |
| `closingTime` | `INTEGER` | Timestamp de cierre (unix seconds) |

### Tabla `registrations_temporal`

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `address` | `TEXT PRIMARY KEY` | Dirección Ethereum |
| `name` | `TEXT` | Nombre registrado temporalmente |

### Tabla `calls_temporal`

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `callId` | `TEXT PRIMARY KEY` | Identificador del llamado |
| `creator` | `TEXT` | Dirección del creador |
| `title` | `TEXT` | Título del borrador |
| `description` | `TEXT` | Descripción del borrador |
| `closingTimestamp` | `INTEGER` | Timestamp de cierre |

### Tabla `proposals`

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `proposalId` | `TEXT PRIMARY KEY` | Raíz del Merkle tree |
| `callId` | `TEXT NOT NULL` | Referencia al llamado |
| `title` | `TEXT` | Título de la propuesta |
| `description` | `TEXT` | Descripción de la propuesta |
| `proof` | `TEXT` | JSON con los proofs Merkle |
| `status` | `TEXT` | `open`, `closed` o `finished` |

### Tabla `delivered_files`

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | ID autoincremental |
| `callId` | `TEXT NOT NULL` | Referencia al llamado |
| `proposalId` | `TEXT NOT NULL` | Referencia a la propuesta |
| `filename` | `TEXT NOT NULL` | Nombre del archivo |
| `fileHash` | `TEXT NOT NULL` | Hash keccak256 del archivo |
| `filePath` | `TEXT NOT NULL` | Ruta relativa en disco |
| `fileSize` | `INTEGER NOT NULL` | Tamaño en bytes |
| `deliveredAt` | `TEXT` | Timestamp de entrega |

### Repositorios

| Archivo | Métodos clave |
|---------|--------------|
| `callsRepository.js` | `syncCallsDb()`, `getAllCallsDb()`, `updateCallsStatusWithClosingTimeDb()`, `updateCallStatusDb()`, `getOpenCallsPastClosingTimeDb()`, `getClosedCallsByCreatorDb()` |
| `registrationsRepository.js` | `getAllRegistrationsDb()`, `syncNameRegistrationsDb()`, `incrementNonceRegistrationsDb()`, `getTemporalDb()`, `insertTemporalDb()` |
| `proposalRepository.js` | `insertProposalsDb()`, `getProposalsByCallIdDb()`, `updateProposalsStatusByCallIdDb()` |

## Almacenamiento de archivos

```
uploads/
├── tmp/                          # Directorio temporal para uploads en progreso
└── <ensCall>/                    # Nombre ENS del llamado (dots → _)
    └── <ensProposer>/            # Nombre ENS del proponente
        ├── documentos/           # Archivos de la propuesta
        │   ├── archivo1.pdf
        │   └── ...
        └── recibo.json           # Recibo de la propuesta (garantía)
```

Los nombres ENS con puntos se reemplazan por `_` para seguridad del filesystem.

## Manejo de eventos y polling

### Eventos escuchados

| Evento | Acción en BD |
|--------|-------------|
| `CreatorRegistered` | Inserta/upsert en `registrations` con status `registered` |
| `CreatorAuthorized` | Actualiza status a `authorized` |
| `CreatorUnauthorized` | Actualiza status a `pending`, limpia nombre |
| `CFPCreated` | Inserta llamado en `calls` con status `created`, guarda `closingTime` |
| `CFPTransferred` | Actualiza propietario del llamado |
| `ProposalRegistered` | Inserta propuesta en `proposals` con status `open` |
| `CallFinalized` | Actualiza llamado y propuestas a `finished` |

### Polling

La API ejecuta un polling periódico (~10s) que:
1. Detecta llamados cuyo `closingTime` ha expirado → actualiza a `closed`
2. Actualiza propuestas relacionadas a `closed`
3. En caso de error de red, borra la BD y los uploads (`deleteUploads()`) y re-sincroniza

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
| `CFP_ENS_REGISTRY` | Sí | Dirección del contrato ENSRegistry |
| `CFP_ENS_RESOLVER` | Sí | Dirección del contrato PublicResolver |
| `CFP_ENS_REGISTRY_ABI` | Sí | Ruta al archivo JSON del ABI del ENSRegistry |
| `CFP_ENS_RESOLVER_ABI` | Sí | Ruta al archivo JSON del ABI del PublicResolver |
| `CFP_TOKEN_ADDRESS` | No | Dirección del contrato CFPToken ERC-20 |
| `CFP_DB_PATH` | No | Ruta del archivo SQLite (por defecto `./database/cfp.db`) |
| `CFP_WEB3_URI` | No | URL del nodo RPC (por defecto `http://127.0.0.1:8545`) |

## Estados de registración

| Estado | Significado |
|--------|-------------|
| `pending` | Desautorizado (estaba `authorized` y se revirtió) |
| `registered` | Registrado on-chain, pendiente de autorización |
| `authorized` | Autorizado por el admin para crear llamados |

## Estados de llamados

| Estado | Significado |
|--------|-------------|
| `pending` | Creado vía API pero aún no registrado on-chain |
| `created` | Registrado on-chain y en la BD |
| `closed` | `closingTime` expirado (detectado por polling) |
| `finished` | Creador ejecutó `finalizeCall()` |

## Estados de propuestas

| Estado | Significado |
|--------|-------------|
| `open` | Propuesta registrada, llamado aún abierto |
| `closed` | `closingTime` del llamado expiró |
| `finished` | Llamado finalizado por el creador |

## Utilidades

| Archivo | Funciones |
|---------|-----------|
| `utils/ens.js` | `initENS()`, `resolveName()`, `reverseResolve()`, `batchReverseResolve()`, `isNameRegistered()`, `getRegistryAddress()`, `getResolverAddress()` — resolución con verificación anti-spoofing |
| `utils/merkel.js` | `createMerkleTreeManual()`, `verifyMerkleProofManual()` — construcción y verificación de Merkle trees |
| `utils/errors.js` | `ERROR_REGISTRY` — mensajes de error centralizados |

## Middlewares

| Middleware | Descripción |
|-----------|-------------|
| `validateHeader` | Verifica `Content-Type: application/json` (POST/PUT/PATCH) |
| `validateAddress` | Verifica `body.address` sea dirección válida |
| `validateAddressParam` | Verifica `params.address` sea dirección válida |
| `validateCallId` | Verifica `callId` sea bytes32 hex válido |
| `validateBytesName` | Verifica nombre no vacío, sin espacios, ≤512 bytes |
| `validateBytesLengthTitle` | Verifica título ≤512 bytes |
| `validateBytesLengthDescription` | Verifica descripción ≤4096 bytes |
| `validatePresenceRegister` | Verifica campos requeridos: `address`, `name`, `signature` |
| `validatePresenceCreate` | Verifica campos requeridos: `callId`, `title`, `signature`, `description` |
| `validatePresenceRegisterProposal` | Verifica campos requeridos para propuestas |
| `validatePresenceRegistrationPatch` | Verifica campos para actualización de registro |
| `validateFiles` | Verifica archivos en multipart upload |
| `validateProposalFormat` | Verifica formato de verificación de propuesta |

## Ejecución

```bash
cd api
npm install
node api.js
```

Requiere el nodo Hardhat corriendo y el contrato desplegado. La API sincroniza eventos del contrato mediante polling.

## Tests

Los tests están en `tests/` y usan `pytest` + `requests` + `jsonschema`.

| Archivo | Descripción |
|---------|-------------|
| `tests/test_api.py` | Suite unificada (~84 tests). Registros, autorización, llamados, propuestas, Merkle, ENS, token, entregas, temporales |
| `tests/messages.py` | Constantes de mensajes de error |
| `tests/test/MerkleVerifier.sol` | Contrato Solidity helper para verificación Merkle on-chain |
| `tests/test/MerkleVerifier.json` | ABI + bytecode compilado del Verifier |

Ejecución:
```bash
cd tests
pip install -r requirements.txt
pytest test_api.py -v
```

**Nota:** los tests requieren el servidor corriendo y el nodo Hardhat con el contrato desplegado.

## Cambios respecto al TP10

### ENS (Ethereum Name Service)
- Resolución de nombres para todos los contratos y usuarios
- Dominio `cfp` con subdominios `usuarios.cfp` y `llamados.cfp`
- Resolución reversa con verificación anti-spoofing
- Batch reverse resolve para listados públicos

### Tokens ERC-20 y Garantías
- Contrato `CFPToken` con compra/redención de tokens
- Llamados con y sin garantía (`guaranteeAmount > 0` o `= 0`)
- Patrón `approve`/`transferFrom` para depósito de garantía
- Mecanismo pull para devolución de garantías (`claimRefund`)

### Finalización de llamados
- `finalizeCall()` del creador selecciona oferentes para devolución
- Estados de llamado: `created` → `closed` → `finished`
- Estados de propuestas: `open` → `closed` → `finished`

### Sistema de entregas
- Upload de archivos post-cierre de propuesta
- Verificación de integridad (Merkle tree reconstruido + conteo de archivos)
- Almacenamiento organizado por nombre ENS

### Borradores temporales
- `POST /register-temporal` y `POST /call-temporal` para guardado previo al envío on-chain
