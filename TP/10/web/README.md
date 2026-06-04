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

1. **API REST** (`http://localhost:5000`): operaciones off-chain (consulta, persistencia, verificación de firmas).
2. **Blockchain** (`http://localhost:8545`): operaciones on-chain ejecutadas vía MetaMask o mediante `JsonRpcProvider` para lecturas.

El estado compartido (cuenta conectada, rol, dirección y ABI del contrato) se centraliza en `App.vue` y se propaga a todas las vistas mediante props del `RouterView`. No se utiliza un store global.

### Fondeo automático de cuentas nuevas (`GET /fonder/:address`)

Cuando una cuenta se conecta por primera vez (o cambia de cuenta), `App.vue` verifica su balance en `accountsChanged()`. Si el balance es `0`, llama automáticamente a `GET /fonder/:address` para transferir 100 ETH desde el owner del contrato. Esto permite que cuentas generadas con la frase mnemónica random tengan fondos para operar sin intervención manual.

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

Listado público de creadores registrados en el contrato.

- **Blockchain (lectura):** `JsonRpcProvider` → `creatorsCount()` + `creatorsList(i)`
- Sin intervención de API ni de MetaMask.

Se considera como *creadores* a aquellos que han sido autorizados y luego `han creado llamados`.
Por lo tanto para esta entrega la lista estara vacia a no ser que el contrato ya tenga creaciones de llamados anteriormente.


### 3. Registro de creador (`/register`)

Flujo para que un nuevo creador se registre en el sistema.

| Paso | Interactúa con | Detalle |
|------|---------------|---------|
| 1. Firma EIP-712 | MetaMask | `signRegisterRequest` firma un `RegisterRequest` con nonce `0` |
| 2. Registro en API | `POST /register` | Envía `address`, `signature` y `name`. La API verifica la firma y almacena |
| 3. Transacción on-chain | MetaMask + contrato | `contract.register()` ejecutada desde la wallet del usuario |
| 4. Polling de estado | `GET /registrations/:address` | Cada 2s hasta que el estado sea `registered` o `authorized` (máx. 30 intentos) |

La cuenta administradora no puede registrarse (validado tanto en UI como en API).

### 4. Dashboard de creador (`/dashboard`)

Panel donde el creador consulta su estado y actualiza su nombre.

- **API (lectura):** `GET /registrations/:address` → estado actual, nonce, nombre
- **API (escritura con firma):** `PATCH /registrations/:address` → actualización de nombre. Requiere firma EIP-712 con el nonce actual (`signRegisterRequest`).

### 5. Panel de administración (`/admin`)

Panel exclusivo para la cuenta administradora.

| Acción | API | Blockchain | Firma |
|--------|-----|-----------|-------|
| Listar solicitudes | `GET /registrations` | — | No |
| Autorizar creador | `POST /authorize/:address` | `contract.authorize(address)` vía API | EIP-712 (`AdminActionRequest`, `operation: "authorize"`) |
| Desautorizar creador | `POST /unauthorize/:address` | `contract.unauthorize(address)` vía API | EIP-712 (`AdminActionRequest`, `operation: "unauthorize"`) |

Todas las acciones administrativas requieren confirmación explícita mediante un modal antes de enviarse.

## Mapeo de endpoints consumidos

### API

| Endpoint | Método | Uso en web |
|----------|--------|------------|
| `GET /fonder/:address` | Escritura | `App.vue`: fondea automáticamente cuentas sin ETH |
| `GET /contract-owner` | Lectura | `App.vue`: detección de rol owner |
| `GET /contract-address` | Lectura | `App.vue`: dirección del contrato |
| `GET /contract-abi` | Lectura | `App.vue`: ABI del contrato |
| `GET /admin/address` | Lectura | `App.vue`: detección de rol admin |
| `GET /admin/nonce` | Lectura | `AdminPanel.vue`: nonce para firmar |
| `GET /registrations` | Lectura | `AdminPanel.vue`: listado de solicitudes |
| `GET /registrations/:address` | Lectura | `RegisterPage.vue`, `CreatorDashboard.vue`: estado individual |
| `POST /register` | Escritura | `RegisterPage.vue`: registro de creador |
| `PATCH /registrations/:address` | Escritura | `CreatorDashboard.vue`: actualización de perfil |
| `POST /authorize/:address` | Escritura | `AdminPanel.vue`: autorización |
| `POST /unauthorize/:address` | Escritura | `AdminPanel.vue`: desautorización |

### Contrato (CFPFactory)

| Método | Tipo de interacción | Uso en web |
|--------|--------------------|------------|
| `creatorsCount()` | Lectura (`JsonRpcProvider`) | `CreatorsPage.vue`: total de creadores |
| `creatorsList(uint)` | Lectura (`JsonRpcProvider`) | `CreatorsPage.vue`: dirección de cada creador |
| `register()` | Escritura (MetaMask) | `RegisterPage.vue`: registro on-chain |
| `isRegistered(address)` | Lectura (API) | API server: verifica estado |
| `isAuthorized(address)` | Lectura (API) | API server: verifica autorización |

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
| `pending` | Solicitante registrado en API pero no en contrato, o desautorizado |
| `registered` | Registrado en ambos, pendiente de autorización |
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
    ├── main.js                # Bootstrap de Vue + Router
    ├── App.vue                # Componente raíz (wallet, rol, ABI)
    ├── assets/
    │   └── main.css           # Directivas Tailwind 
    ├── components/
    │   ├── Header.vue         # Barra de navegación
    │   ├── WalletStatus.vue   # Conectar/desconectar MetaMask
    │   └── RegistrationStatus.vue  # Badge de estado
    ├── utils/
    │   └── signatures.js      # Helpers EIP-712
    ├── router/
    │   └── index.js           # Definición de rutas
    └── views/
        ├── HomePage.vue
        ├── CreatorsPage.vue
        ├── CallsPage.vue
        ├── RegisterPage.vue
        ├── CreatorDashboard.vue
        └── AdminPanel.vue
```
