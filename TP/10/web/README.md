# Trabajo Práctico 10 - Web

## Stack

- **Framework:** Vue 3 (Composition API + `<script setup>`)
- **Build tool:** Vite 4
- **Routing:** Vue Router 4
- **HTTP client:** Axios
- **Blockchain:** ethers.js v6
- **Styling:** Tailwind CSS 3 + Inter font

## Requisitos

- Node.js 18+
- Navegador con MetaMask instalado
- API REST corriendo en `http://localhost:5000`
- Nodo Hardhat corriendo en `http://localhost:8545` con el contrato `CFPFactory` desplegado

## Instalación y ejecución

```bash
cd web
npm install
npm run dev
```

La aplicación se sirve en `http://localhost:5173` por defecto.

Las URLs de la API y del nodo RPC se configuran desde `index.html` mediante los atributos `data-api-url` y `data-hardhat-url`:

```html
<div id="app" data-api-url="http://localhost:5000" data-hardhat-url="http://localhost:8545"></div>
```


## Arquitectura

La interfaz web es cliente de dos sistemas:

1. **API REST** (`http://localhost:5000`): operaciones off-chain (consulta, persistencia, verificación de firmas). La API también realiza **lecturas on-chain** en nombre del frontend (ver `GET /calls`, `GET /creators`, `GET /admin/creators`), por lo que el frontend no necesita usar `JsonRpcProvider` directamente para consultar el contrato.
2. **Blockchain** (`http://localhost:8545`): el frontend solo interactúa directamente con el contrato vía MetaMask para **escrituras** (`register()`, `create()`).

El estado compartido se gestiona mediante **Pinia stores**:

| Store | Estado |
|-------|--------|
| `stores/blockchain.js` | `account`, `signer`, `chainId` |
| `stores/contract.js` | `factoryABI`, `factoryAddress`, `hardhatUrl`, `apiUrl` |
| `stores/role.js` | `role` (`admin` / `creator` / `user`) |
| `stores/registration.js` | `isRegistered`, `status` |

**Importante:** al desestructurar una store siempre debe usarse `storeToRefs()` para mantener la reactividad:
```js
const { account } = storeToRefs(useBlockchainStore())
```

### Detección de roles

El rol del usuario conectado se determina comparando su dirección con las obtenidas de la API:

| Rol | Criterio |
|-----|----------|
| `admin` | `account === GET /admin/address` |
| `owner` | `account === GET /contract-owner` |
| `external` | cualquier otra cuenta |

La API debe exponer `GET /admin/address` y `GET /contract-owner` para que la web pueda determinar el rol sin variables de entorno.

## Pantallas y flujos

### 1. Inicio (`/`)

Página estática de bienvenida con enlaces de navegación. No requiere wallet.

- **Solo HTML/CSS**, sin interacción con API ni blockchain.

### 2. Creadores (`/creators`)

Listado público de creadores autorizados en el contrato, enriquecido con nombre y nonce desde la BD.

- **API (lectura):** `GET /creators` — devuelve `[{address, name, nonce, status}]`. La API lee on-chain (`creatorsCount` + `creatorsList`) y enriquece con la BD.
- Sin intervención de MetaMask.

Se listan todos los creadores que han sido autorizados en el contrato, hayan o no creado llamados.


### 3. Llamados públicos (`/calls`)

Listado público de todos los llamados creados, agrupados por creador y separados en abiertos/cerrados según `closingTime`.

- **API (lectura):** `GET /calls` — devuelve `[{callId, title, description, status, creator, cfp, closingTime}]`. La API lee on-chain (recorre `creatorsList` → `createdBy` → `calls()` → `closingTime()`) y enriquece con título/descripción de la BD.
- **Abiertos**: `closingTime` en el futuro (o `null`). **Cerrados**: `closingTime` en el pasado.
- Sin intervención de MetaMask.

### 4. Registro de creador (`/register`)

Flujo para que un nuevo creador se registre en el sistema.

| Paso | Interactúa con | Detalle |
|------|---------------|---------|
| 1. Transacción on-chain | MetaMask + contrato | `contract.register()` ejecutada desde la wallet del usuario |
| 2. Firma EIP-712 | MetaMask | `signRegisterRequest` firma un `RegisterRequest` con nonce `0` |
| 3. Registro en API | `POST /register` | Envía `address`, `signature` y `name`. La API verifica la firma y almacena |

La cuenta administradora no puede registrarse (validado tanto en UI, API y contrato).

### 5. Dashboard de creador (`/dashboard`)

Panel donde el creador consulta su estado, sus llamados, y accede a creación/edición de perfil.

- **API (lectura):** `GET /registrations/:address` → estado actual, nonce, nombre
- **Tabla "Mis Llamados"**: muestra descripción y closingTime de los llamados del creador (cargados con `GET /calls` y filtrados por creator).
- **Tarjeta "Crear llamado"**: redirige a `/dashboard/create-call`
- **Tarjeta "Editar perfil"**: redirige a `/dashboard/edit-profile`

### 6. Editar perfil (`/dashboard/edit-profile`)

Página separada para actualizar el nombre del creador.

- **API (escritura con firma):** `PATCH /registrations/:address` → actualización de nombre. Requiere firma EIP-712 con el nonce actual (`signRegisterRequest`).
- Muestra el nombre actual y un formulario para cambiarlo.

### 7. Crear llamado (`/dashboard/create-call`)

Página separada para crear un nuevo llamado.

| Paso | Interactúa con | Detalle |
|------|---------------|---------|
| 1. Llenar formulario | UI | Título, descripción, fecha de cierre |
| 2. Transacción on-chain | MetaMask + contrato | `factory.create(callId, timestamp)` ejecutada desde la wallet del creador |
| 3. Registrar en API | `POST /create` | Envía `callId`, `title`, `description`, `signature`. La API verifica la firma y almacena en BD |

El `callId` se computa como `keccak256(rlp([title, description]))`. La firma es EIP-712 tipo `CreateRequest` con `signCreateRequest()`.

### 8. Panel de administración (`/admin`)

Panel exclusivo para la cuenta administradora. Muestra dos tablas con datos enriquecidos desde la BD:

**Creadores Pendientes** — Dirección, Nombre, Nonce, Acción (Autorizar / Desautorizar)
**Creadores Autorizados** — Dirección, Nombre, Nonce, Acción (Desautorizar)

- **API (lectura):** `GET /admin/creators` — devuelve `{authorized: [...], pending: [...]}` con `{address, name, nonce}` por item. La API lee on-chain (`creatorsList` + `getAllPending`) y enriquece con la BD.

| Acción | API | Blockchain | Firma |
|--------|-----|-----------|-------|
| Autorizar creador | `POST /authorize/:address` | `contract.authorize(address)` vía API | EIP-712 (`AdminActionRequest`, `operation: "authorize"`) |
| Desautorizar creador | `POST /unauthorize/:address` | `contract.unauthorize(address)` vía API | EIP-712 (`AdminActionRequest`, `operation: "unauthorize"`) |

El nonce para firmar se obtiene de `GET /admin/nonce` (no se genera como `Date.now()`).

## Mapeo de endpoints consumidos

### API

| Endpoint | Método | Uso en web |
|----------|--------|------------|
| `GET /contract-owner` | Lectura | `App.vue`: detección de rol owner |
| `GET /contract-address` | Lectura | `App.vue`: dirección del contrato |
| `GET /contract-abi` | Lectura | `App.vue`: ABI del contrato |
| `GET /admin/address` | Lectura | `AdminPanel.vue`: detección de rol admin |
| `GET /admin/nonce` | Lectura | `AdminPanel.vue`: nonce para firmar acciones |
| `GET /admin/creators` | Lectura | `AdminPanel.vue`: listado enriquecido (autorizados + pendientes) |
| `GET /calls` | Lectura | `CallsPage.vue`: listado público de llamados |
| `GET /creators` | Lectura | `CreatorsPage.vue`: listado público de creadores |
| `GET /registrations/:address` | Lectura | `RegisterPage.vue`, `CreatorDashboard.vue`, `EditProfile.vue`: estado individual |
| `POST /register` | Escritura | `RegisterPage.vue`: registro de creador |
| `PATCH /registrations/:address` | Escritura | `EditProfile.vue`: actualización de nombre |
| `POST /authorize/:address` | Escritura | `AdminPanel.vue`: autorización de creador |
| `POST /unauthorize/:address` | Escritura | `AdminPanel.vue`: desautorización de creador |
| `POST /create` | Escritura | `CreateCall.vue`: registro de llamado en BD |

### Contrato (CFPFactory)

| Método | Tipo de interacción | Uso en web |
|--------|--------------------|------------|
| `register()` | Escritura (MetaMask) | `RegisterPage.vue`: registro on-chain del creador |
| `create(callId, timestamp)` | Escritura (MetaMask) | `CreateCall.vue`: creación on-chain del llamado |

**Nota:** las lecturas on-chain (`creatorsCount`, `creatorsList`, `getAllPending`, `createdByCount`, `createdBy`, `calls`, `closingTime`) las realiza el servidor API, no el frontend. El frontend solo interactúa con el contrato vía MetaMask para escribir (`register`, `create`).

## Manejo de errores

| Error | Captura | Comportamiento |
|-------|---------|----------------|
| MetaMask no instalado | `!window.ethereum` | Se ocultan acciones que requieren wallet |
| Conexión denegada | `err.code === 4001` | Mensaje: "El usuario denegó la conexión de MetaMask" |
| Firma rechazada | `err.code === "ACTION_REJECTED"` o `err.code === 4001` | Mensaje: "Firma rechazada en MetaMask", se vuelve al estado anterior |
| Red incorrecta | `chainChanged` | `location.reload()` para refrescar todo el estado |
| API caída o error | `err.response` con código HTTP | Se muestra `err.response.data.message` o mensaje genérico |
| Red sin fondos | Error de transacción | Atrapado por MetaMask, revertido |


## Estados de registración

| Estado | Significado |
|--------|-------------|
| `pending` | Solicitante desautorizado (estaba authorized y fue revertido) |
| `registered` | Registrado on-chain, pendiente de autorización |
| `authorized` | Autorizado por el administrador para crear llamados |

## Firma EIP-712

Todas las firmas de la web usan EIP-712 (`eth_signTypedData_v4`). El dominio compartido es:

```json
{
  "name": "CFP API",
  "version": "1",
  "chainId": 31337,
  "verifyingContract": "<CFPFactory address>"
}
```

El `chainId` está hardcodeado en `31337` (Hardhat local). MetaMask debe estar conectado a la red Hardhat, de lo contrario la firma falla con un error de chainId.

### Tipos

**RegisterRequest** — usado en `POST /register` y `PATCH /registrations/:address`:
- `operation` (string): `"register"` o `"update"`
- `contract` (address)
- `nonce` (uint256)
- `name` (string)

**AdminActionRequest** — usado en `POST /authorize/:address` y `POST /unauthorize/:address`:
- `operation` (string): `"authorize"` o `"unauthorize"`
- `contract` (address)
- `nonce` (uint256)
- `target` (address)

**CreateRequest** — usado en `POST /create`:
- `operation` (string): `"create"`
- `contract` (address)
- `callId` (bytes32)

## Estructura del proyecto

```
web/
├── index.html                 # Punto de entrada, URLs de API/RPC
├── package.json
├── vite.config.js
├── tailwind.config.js
├── postcss.config.js
├── README.md
└── src/
    ├── main.js                # Bootstrap de Vue + Router + Pinia
    ├── App.vue                # Componente raíz (wallet)
    ├── assets/
    │   └── main.css           # Directivas Tailwind
    ├── stores/                # Pinia stores (estado compartido)
    │   ├── blockchain.js      # account, signer, chainId
    │   ├── contract.js        # factoryABI, factoryAddress, urls
    │   ├── role.js            # rol del usuario conectado
    │   └── registration.js    # estado de registración
    ├── components/
    │   ├── Header.vue         # Barra de navegación
    │   ├── WalletStatus.vue   # Conectar/desconectar MetaMask
    │   └── RegistrationStatus.vue  # Badge de estado
    ├── utils/
    │   └── signatures.js      # Helpers EIP-712 (register, create, admin)
    ├── router/
    │   └── index.js           # Definición de rutas
    └── views/
        ├── HomePage.vue
        ├── CreatorsPage.vue
        ├── CallsPage.vue
        ├── RegisterPage.vue
        ├── CreatorDashboard.vue
        ├── EditProfile.vue
        ├── CreateCall.vue
        └── AdminPanel.vue
```
