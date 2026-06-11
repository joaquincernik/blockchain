# Trabajo Práctico 10 - Smart contracts

## Stack

- **Lenguaje:** Solidity ^0.8.19
- **Framework:** Hardhat
- **Red local:** Hardhat Network (chainId 31337)

## Contratos

### `CFPFactory.sol`

Fábrica que gestiona creadores y llamados a propuestas.

#### AccountStatus

```solidity
enum AccountStatus { None, Pending, Registered, Authorized }
```

Ciclo de vida de una cuenta:

`None` (no registrada) → `Registered` (registrada on-chain, pendiente de autorización) → `Authorized` (autorizada para crear llamados)


#### AccountInfo

```solidity
struct AccountInfo {
    AccountStatus status;
    uint index; // posición en pendingList o creatorsList
}
```

`index` almacena la posición del address en el array `pendingList` (si está `Registered`) o `creatorsList` (si está `Authorized`). Permite eliminar eficientemente del array sin recorrerlo.

#### Variables de estado

| Variable | Tipo | Visibilidad | Descripción |
|----------|------|-------------|-------------|
| `cfpMapping` | `bytes32 → CallForProposals` | `public` | callId → { creator, cfp contract } |
| `accountMapping` | `address → AccountInfo` | `public` | address → { status, index } |
| `createdByMapping` | `address → bytes32[]` | `public` | creator → lista de callIds creados |
| `creatorsList` | `address[]` | `public` | lista de creadores autorizados |
| `pendingList` | `address[]` | `public` | lista de registraciones pendientes |
| `admin` | `address` | `public` | cuenta administradora (no puede registrarse) |
| `owner_` | `address` | `private` | dueño del contrato (solo él puede autorizar/desautorizar) |

#### Constructor

```solidity
constructor(address adminAddress)
```

- `msg.sender` → owner (dueño del contrato)
- `adminAddress` → admin (cuenta que firma operaciones administrativas desde la API)

#### Modifiers

| Modifier | Descripción |
|----------|-------------|
| `callNotCreated(bytes32 callId)` | Revierte si el callId ya existe |
| `accountAuthorized(address sender)` | Revierte si el sender no está `Authorized` |
| `accountNotRegistered(address sender)` | Revierte si el sender ya se registró (status != `None`) |
| `accountNotAdmin(address sender)` | Revierte si el sender es el admin |
| `onlyFactoryCreator()` | Revierte si `msg.sender != owner` |

#### Funciones — escritura

| Función | Modifiers | Descripción |
|---------|-----------|-------------|
| `register()` | `accountNotRegistered`, `accountNotAdmin` | Registra al sender como creador. Lo agrega a `pendingList` con status `Registered` |
| `authorize(address creator)` | `onlyFactoryCreator` | Autoriza al creator. Lo mueve de `pendingList` a `creatorsList`, status → `Authorized` |
| `unauthorize(address creator)` | `onlyFactoryCreator` | Desautoriza al creator. Lo saca del array correspondiente, status → `None` |
| `create(bytes32 callId, uint256 timestamp)` | `accountAuthorized`, `callNotCreated` | Crea un nuevo llamado. Despliega un contrato `CFP` y lo asigna al sender |
| `createFor(bytes32 callId, uint timestamp, address creator)` | `onlyFactoryCreator`, `accountAuthorized(creator)`, `callNotCreated` | Crea un llamado en nombre de otro creator (solo owner) |
| `registerProposal(bytes32 callId, bytes32 proposal)` | — | Registra una propuesta en el llamado indicado |

#### Funciones — lectura

| Función | Modifiers | Descripción |
|---------|-----------|-------------|
| `owner()` | — | Devuelve la dirección del owner |
| `calls(bytes32 callId)` | — | Devuelve `{creator, cfp}` para un callId |
| `creators(uint index)` | — | Devuelve la dirección del creador en la posición `index` de `creatorsList` |
| `creatorsCount()` | — | Cantidad de creadores autorizados (`creatorsList.length`) |
| `createdBy(address creator, uint index)` | — | Devuelve el callId en la posición `index` de los llamados creados por `creator` |
| `createdByCount(address creator)` | — | Cantidad de llamados creados por `creator` |
| `getAllPending()` | `onlyFactoryCreator` | Devuelve todo el array `pendingList` |
| `getPending(uint index)` | `onlyFactoryCreator` | Devuelve el address en la posición `index` de `pendingList` |
| `pendingCount()` | `onlyFactoryCreator` | Cantidad de registraciones pendientes |
| `isRegistered(address account)` | — | True si la cuenta tiene status distinto de `None` |
| `isAuthorized(address account)` | — | True si la cuenta tiene status `Authorized` |

### `CFP.sol`

Contrato individual por cada llamado. Sin cambios respecto al TP9.

## Cambios respecto al TP9

### AccountStatus — nuevo estado `Registered`

Se agregó `Registered` entre `Pending` y `Authorized`. El `register()` ahora setea `Registered` en vez de `Pending`.

### AccountInfo — `pendingIndex` renombrado a `index`

`index` ahora es genérico: apunta a `pendingList` cuando está `Registered` y a `creatorsList` cuando está `Authorized`. Permite eliminar del array correcto según el estado.

### create() y createFor() — ya no agregan a creatorsList

Antes del TP10, crear un llamado automáticamente agregaba al creator a `creatorsList`. Ahora eso no ocurre: el creator debe ser autorizado explícitamente vía `authorize()` para aparecer en `creatorsList`, independientemente de si crea llamados.

### Nuevas view functions

Se agregaron para que la API pueda consultar datos on-chain sin necesidad de eventos:

- `creatorsCount()` y `creators(uint)` — iterar creadores autorizados
- `createdByCount(address)` y `createdBy(address, uint)` — iterar llamados por creator
- `getAllPending()` — listar todos los pendientes (solo owner)
- `pendingCount()` — cantidad de pendientes (solo owner)

### admin — sin cambios respecto al TP9

El admin sigue siendo una dirección separada del owner, inyectada en el constructor. No puede registrarse como creador (modifier `accountNotAdmin`).

## Scripts

| Script | Descripción |
|--------|-------------|
| `scripts/deploy.js` | Despliega `CFPFactory` usando el mnemonic owner y le pasa la cuenta admin derivada de `CFP_MNEMONIC_ADMIN` |
| `scripts/fondear-admin.js` | Transfiere ETH desde el owner a la cuenta admin |
| `scripts/generar-mnemonic-random.js` | Genera mnemonics aleatorios para usar como owner y admin |

## Tests de Hardhat

`testCFPFactory.js` — actualizados para pasar `adminAddress` al constructor y para usar `accounts[0]` en vez de `accounts[1]` para registrarse (accounts[1] ahora es el admin y tiene bloqueado el registro).

## Interacción API ↔ Contrato

El frontend nunca llama al contrato directamente para lecturas. La API lo hace por él:

- `GET /calls` → API llama a `creatorsCount()`, `creatorsList(i)`, `createdByCount()`, `createdBy()`, `calls()`, `closingTime()`
- `GET /creators` → API llama a `creatorsCount()`, `creatorsList(i)`
- `GET /admin/creators` → API llama a `creatorsCount()`, `creatorsList(i)`, `getAllPending()`

El frontend solo escribe al contrato vía MetaMask:

- `register()` → registro del creador
- `create(callId, timestamp)` → creación de llamado
