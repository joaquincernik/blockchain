# Trabajo Práctico 10 - API

## Cambios respecto al TP9

### 1. Esquema de firma: EIP-191 → EIP-712

Todas las firmas migraron de EIP-191 (mensaje plano con prefijo `\x19Ethereum Signed Message`) a EIP-712 (datos tipeados estructurados). Los endpoints afectados son:

| Endpoint | Tipo EIP-712 | Campos |
|----------|-------------|--------|
| `POST /create` | `CreateRequest` | `operation`, `contract`, `callId` |
| `POST /register` | `RegisterRequest` | `operation`, `contract`, `nonce`, `name` |
| `PATCH /registrations/:address` | `RegisterRequest` | `operation`, `contract`, `nonce`, `name` |
| `POST /authorize/:address` | `AdminActionRequest` | `operation`, `contract`, `nonce`, `target` |
| `POST /unauthorize/:address` | `AdminActionRequest` | `operation`, `contract`, `nonce`, `target` |

#### Dominio compartido

```json
{
  "name": "CFP API",
  "version": "1",
  "chainId": 31337,
  "verifyingContract": "<CFPFactory address>"
}
```

#### Tipos

**`CreateRequest`** — registro de llamado:

| Campo | Tipo |
|-------|------|
| `operation` | `string` |
| `contract` | `address` |
| `callId` | `bytes32` |

**`RegisterRequest`** — registro y actualización de creador:

| Campo | Tipo |
|-------|------|
| `operation` | `string` |
| `contract` | `address` |
| `nonce` | `uint256` |
| `name` | `string` |

**`AdminActionRequest`** — autorización y desautorización:

| Campo | Tipo |
|-------|------|
| `operation` | `string` |
| `contract` | `address` |
| `nonce` | `uint256` |
| `target` | `address` |

La verificación se realiza con `ethers.verifyTypedData(domain, types, message, signature)`, que devuelve la dirección firmante.

### 2. Nuevos endpoints

| Endpoint | Método | Propósito |
|----------|--------|-----------|
| `GET /contract-abi` | Lectura | Devuelve el ABI completo del contrato `CFPFactory` |
| `GET /registrations` | Lectura | Lista todas las registraciones (para el panel de administración) |
| `GET /admin/address` | Lectura | Devuelve la dirección de la cuenta administradora |
| `GET /fonder/:address` | Escritura | Transfiere 100 ETH desde el owner a la dirección indicada (faucet) |

Considere relevante incluir estos endpoints especificamente para que sea mas simple el funcionamiento de la interfaz web. Ya que cuando quiera interactuar con el contrato, en lugar de pasarle como variable de entorno, consumimos de la api.

#### `/fonder/:address` (faucet)

`GET /fonder/:address` transfiere 100 ETH desde la cuenta del owner (índice 0 del mnemónico) a la dirección indicada. No requiere firma. La interfaz web lo usa automáticamente para fondear cuentas nuevas que se conectan con balance 0.

| Campo | Detalle |
|-------|---------|
| Método | `GET` |
| Parámetro | `:address` — dirección a fondear |
| Retorno 200 | `{ recibo }` — recibo de la transacción on-chain |
| Retorno 500 | `{ id: "INTERNAL ERROR" }` |
| Monto | 100 ETH |

### 3. Bloqueo de registro del admin

La cuenta administradora no puede registrarse como creadora. `POST /register` devuelve `UNAUTHORIZED` si la dirección coincide con `CFP_ADMIN_ADDRESS`.

### 4. Eliminación del estado `archived`

El estado `archived` fue eliminado. Al desautorizar un creador (`POST /unauthorize/:address`):

- El registro en la base de datos se mantiene
- Su estado pasa a `pending`
- La cuenta queda como no registrada en el contrato (`AccountStatus.None`)

Estados posibles en la base de datos: `pending`, `registered`, `authorized`.

Esto fue debido a las dificultades que generaba el estado de archived planteadas en la clase pasada.

## Endpoints completos

| Método | Ruta | Controlador | Requiere firma |
|--------|------|-------------|----------------|
| POST | `/create` | `cfpController.create` | EIP-712 |
| GET | `/calls/:call_id` | `cfpController.callId` | No |
| POST | `/verify-proof` | `cfpController.verifyMerkel` | No |
| GET | `/closing-time/:call_id` | `cfpController.closingTime` | No |
| GET | `/contract-address` | `cfpController.contractAddress` | No |
| GET | `/contract-abi` | inline | No |
| GET | `/contract-owner` | `cfpController.contractOwner` | No |
| GET | `/fonder/:address` | inline | No |
| POST | `/register` | `registrationController.register` | EIP-712 |
| GET | `/authorized/:address` | `registrationController.authorizedAddress` | No |
| GET | `/registrations/:address` | `registrationController.registrationsGet` | No |
| GET | `/registrations` | `registrationController.registrationsGetAll` | No |
| PATCH | `/registrations/:address` | `registrationController.registrationsPatch` | EIP-712 |
| GET | `/admin/nonce` | `registrationController.getAdminNonce` | No |
| GET | `/admin/address` | `registrationController.getAdminAddress` | No |
| POST | `/authorize/:address` | `registrationController.authorize` | EIP-712 |
| POST | `/unauthorize/:address` | `registrationController.unauthorize` | EIP-712 |
| POST | `/register-proposal` | `proposalController.registerProposal` | No |
| GET | `/proposal-data/:call_id/:proposal` | `cfpController.proposalData` | No |

## Base de datos

Esquema de la tabla `registrations`:

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `address` | `TEXT PRIMARY KEY` | Dirección Ethereum |
| `name` | `TEXT` | Nombre del creador |
| `nonce` | `INTEGER` | Contador anti-replay, comienza en 1 |
| `status` | `TEXT` | `pending`, `registered` o `authorized` |

La tabla `calls` almacena los llamados creados vía `POST /create`.

## Variables de entorno

| Variable | Requerida | Descripción |
|----------|-----------|-------------|
| `CFP_MNEMONIC` | Sí | Mnemónico BIP39 del que se deriva la cuenta owner (índice 0) |
| `CFP_FACTORY_ADDRESS` | Sí | Dirección del contrato `CFPFactory` desplegado |
| `CFP_ADMIN_ADDRESS` | Sí | Dirección de la cuenta administradora |
| `CFP_DB_PATH` | No | Ruta del archivo SQLite (por defecto `cfp.db`) |
| `CFP_WEB3_URI` | No | URL del nodo RPC (por defecto `http://localhost:8545`) |

## Ejecución

```bash
node api.js
```

Requiere el nodo Hardhat corriendo y el contrato desplegado.
