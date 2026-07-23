# Trabajo Práctico Final - Web

## Stack

- **Framework:** Vue 3 (Composition API + `<script setup>`)
- **Build tool:** Vite 4
- **Routing:** Vue Router 4
- **HTTP client:** Axios
- **Blockchain:** ethers.js v6
- **Styling:** Tailwind CSS 3 + Inter font
- **Estado:** Pinia stores

## Requisitos

- Node.js 18+
- Navegador con MetaMask instalado
- API REST corriendo en `http://localhost:5000`
- Nodo Hardhat corriendo en `http://localhost:8545` con el contrato `CFPFactory` desplegado

#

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


La aplicación se sirve en `http://localhost:5173` por defecto.

Las URLs de la API y del nodo RPC se configuran desde `index.html` mediante los atributos `data-api-url` y `data-hardhat-url`:

```html
<div id="app" data-api-url="http://localhost:5000" data-hardhat-url="http://localhost:8545"></div>
```

## Arquitectura

La interfaz web es cliente de dos sistemas:

1. **API REST** (`http://localhost:5000`): operaciones off-chain (consulta, persistencia, verificación de firmas, almacenamiento de archivos). La API también realiza **lecturas on-chain** en nombre del frontend.
2. **Blockchain** (`http://localhost:8545`): el frontend interactúa directamente con el contrato vía MetaMask para **escrituras** (`register()`, `create()`, `approve()`, `depositGuarantee()`, etc.).

El estado compartido se gestiona mediante **Pinia stores**:

| Store | Estado |
|-------|--------|
| `stores/blockchain.js` | `account`, `signer`, `chainId`, `isCorrectChain` |
| `stores/contract.js` | `factoryABI`, `factoryAddress`, `hardhatUrl`, `apiUrl`, `tokenAddress`, `tokenABI` |
| `stores/role.js` | `role` (`admin` / `creator` / `user`) |
| `stores/registration.js` | `isRegistered`, `status` |
| `stores/ens.js` | `registerCallENS()`, `configureCallENS()`, `reverseResolve()`, `txStep`, `txCurrent`, `txTotal` |
| `stores/token.js` | `price`, `balance`, `buy()`, `redeem()`, `approve()`, `allowance()` |

**Importante:** al desestructurar una store siempre debe usarse `storeToRefs()` para mantener la reactividad:
```js
const { account } = storeToRefs(useBlockchainStore())
```

### Composables

| Composable | Descripción |
|------------|-------------|
| `useEnsDisplay` | Cache global de resolución reversa ENS. Retorna `{ name, loading }` |

### Detección de red

| Estado | Descripción |
|--------|-------------|
| `isCorrectChain` | `true` si `chainId === 31337` (Hardhat) |
| `switchToHardhat()` | Solicita a MetaMask cambiar a la red Hardhat |

Si la red es incorrecta, se muestra una barra amarilla de advertencia en la parte superior con un botón "Cambiar red".

### Detección de roles

| Rol | Criterio |
|-----|----------|
| `admin` | `account === GET /admin/address` |
| `owner` | `account === GET /contract-owner` |
| `external` | cualquier otra cuenta |

## Pantallas y flujos

### 1. Inicio (`/`)

Página de bienvenida con las secciones "Blockchain 2026" y "Sistema de Llamados a Presentación de Propuestas". No requiere wallet.

### 2. Creadores (`/creators`)

Listado público de creadores autorizados en el contrato, enriquecido con nombre ENS desde la BD.

- **API (lectura):** `GET /creators` — devuelve `[{address, name, nonce, status, ensName}]`.
- Sin intervención de MetaMask.

### 3. Llamados públicos (`/calls`)

Listado público de todos los llamados creados, con badges de estado y acciones contextuales.

- **API (lectura):** `GET /calls` — devuelve llamados con `callId`, `title`, `description`, `status`, `creator`, `cfp`, `closingTime`, `guaranteeAmount`, `creatorEnsName`, `cfpEnsName`.
- **Badges de estado**: "Finalizado" (azul), "Pendiente de finalización" (ámbar), "Abierto" (verde), "Cerrado" (gris).
- **Acciones contextuales**:
  - "Presentar propuesta" (solo si el usuario no es el creador)
  - "Reclamar devolución" (solo en llamados con garantía cerrados)
  - "Descargar recibo" (si el usuario ya presentó propuesta con garantía)
  - "Ya presentaste propuesta" badge púrpura

### 4. Detalle de llamado (`/calls/:callId`)

Vista detallada de un llamado con propuestas, entregas y acciones.

- Muestra información on-chain: `finalized`, `guaranteeAmount`, `proposalCount`
- **Indicador de entregas**: barra de progreso "Archivos entregados: X de Y (Z%)"
- **Acciones del creador**: "Finalizar llamado" (solo si `closingTime` expiró y no está finalizado)
- **Enlace a entregas**: disponible después del `closingTime`, bloqueado después de finalización
- **Enlace a presentar propuesta**: disponible si el llamado no está finalizado

### 5. Registro de ENS (`/register-ens`)

Paso previo al registro como creador. Permite registrar un nombre en `usuarios.cfp`.

| Paso | Interactúa con | Detalle |
|------|---------------|---------|
| 1. Ingresar nombre | UI | Nombre sin espacios, se valida en tiempo real |
| 2. TX 1/5: register | MetaMask + FIFSRegistrar | Registra el subnodo en el registrador |
| 3. TX 2/5: setResolver | MetaMask + ENSRegistry | Configura el resolver del nombre |
| 4. TX 3/5: setAddr | MetaMask + PublicResolver | Asocia la dirección al nombre |
| 5. TX 4/5: setName | MetaMask + ReverseRegistrar | Configura la resolución reversa |
| 6. TX 5/5: confirmación | API | Verifica la resolución directa y reversa |

Se muestra progreso de cada transacción (paso X de 5). El nombre queda visible en el header de la aplicación.

### 6. Registro de creador (`/register`)

Flujo para que un nuevo creador se registre en el sistema.

| Paso | Interactúa con | Detalle |
|------|---------------|---------|
| 1. Transacción on-chain | MetaMask + contrato | `contract.register()` ejecutada desde la wallet del usuario |
| 2. Firma EIP-712 | MetaMask | `signRegisterRequest` firma un `RegisterRequest` con nonce `0` |
| 3. Registro en API | `POST /register` | Envía `address`, `signature` y `name` |

Se muestra el nombre ENS registrado (resuelto vía API) y el formulario se pre-llena con el nombre. La cuenta administradora no puede registrarse.

### 7. Dashboard de creador (`/dashboard`)

Panel donde el creador consulta su estado, sus llamados, y accede a creación/edición de perfil.

- Muestra llamados agrupados por estado: Creados, Cerrados, Finalizados
- **Acciones contextuales**: Crear llamado, Editar perfil, Ver entregas, Finalizar llamado

### 8. Crear llamado (`/dashboard/create-call`)

Página separada para crear un nuevo llamado.

| Paso | Interactúa con | Detalle |
|------|---------------|---------|
| 1. Llenar formulario | UI | Nombre ENS del llamado, título, descripción, fecha de cierre, garantía (toggle + monto) |
| 2. TX 1/5: registerCallENS | MetaMask + FIFSRegistrar | Registra nombre del llamado en `llamados.cfp` |
| 3. TX 2/5: setResolver | MetaMask + ENSRegistry | Configura resolver |
| 4. TX 3/5: setAddr | MetaMask + PublicResolver | Asocia dirección del CFP |
| 5. TX 4/5: factory.configureCallENS | MetaMask + factory | Configura ENS en la factoría |
| 6. TX 5/5: factory.create | MetaMask + factory | `create(callId, timestamp, token, guaranteeAmount)` |
| 7. Registrar en API | `POST /create` | Envía datos a la BD |

**Nota:** el `token` y `guaranteeAmount` se pasan como parámetros al factory. Si `guaranteeAmount === 0`, el llamado es sin garantía.

Si el usuario no tiene nombre ENS registrado, el formulario se oculta y se muestra un enlace a `/register-ens`.

### 9. Presentar propuesta (`/submit-proposal/:callId`)

Flujo diferente según el tipo de llamado:

#### Llamado sin garantía (anónimo)
| Paso | Interactúa con | Detalle |
|------|---------------|---------|
| 1. Adjuntar documentos | UI | Al menos 1 archivo requerido |
| 2. Registrar en API | `POST /register-proposal` | La API ejecuta `registerProposal()` on-chain |

#### Llamado con garantía (wallet)
| Paso | Interactúa con | Detalle |
|------|---------------|---------|
| 1. Adjuntar documentos | UI | Al menos 1 archivo requerido |
| 2. Construir Merkle | API | `POST /build-proposal` — genera `proposalId` y `proof` sin TX |
| 3. TX 1/3: approve | MetaMask + CFPToken | Autoriza al CFP a retirar la garantía |
| 4. TX 2/3: depositGuarantee | MetaMask + CFP | Transfiere tokens al contrato |
| 5. TX 3/3: submitProposalWithGuarantee | MetaMask + CFP | Registra la propuesta on-chain |
| 6. Sync + store-receipt | API | `POST /proposal-sync` + `POST /calls/:callId/store-receipt` |

**Protección contra duplicados**: antes de ejecutar las TX de garantía, se verifica vía `GET /calls/:callId/check-proposal/:address` que el usuario no tenga ya una propuesta.

### 10. Finalizar llamado (`/finalize/:callId`)

El creador selecciona a qué oferentes se les devuelve la garantía.

- Muestra lista de oferentes con badge de entrega (verde "Entregó" / rojo "Sin entrega")
- Indicador de progreso de entregas
- **TX on-chain**: `factory.finalizeCall(callId, token, refundable[])` — `refundable` contiene las direcciones de los oferentes que NO fueron seleccionados (perdedores)

### 11. Reclamar devolución (`/refund/:callId`)

El oferente reclama su devolución de tokens.

- **TX on-chain**: `cfp.claimRefund()` — mecanismo pull
- Muestra el monto a reclamar y el estado

### 12. Comprar/Canjear tokens (`/tokens`)

Gestión de tokens ERC-20.

- Muestra precio del token y balance actual
- **Comprar tokens**: `tokenStore.buy()` → envía ETH, recibe CFPT
- **Canjear tokens**: `tokenStore.redeem()` → envía CFPT, recibe ETH
- Estimaciones en ETH para cada operación

### 13. Entregas de llamado (`/deliveries/:callId`)

Vista de las propuestas presentadas y su estado de entrega.

- Muestra ENS de cada proponente
- Disponible solo después del `closingTime`
- Verificación de integridad de archivos

### 14. Verificar propuesta (`/verify`)

Verificación off-chain de una propuesta.

- Sube un archivo → se calcula keccak256 → se busca en el Merkle proof
- Se verifica el proof vía `POST /verify-proof`
- Se compara con el recibo almacenado para detectar modificaciones

### 15. Entrega post-cierre (`/deliver/:callId`)

Upload de archivos después del cierre pero antes de la finalización.

- Sube recibo + documentos
- Verificación de integridad (Merkle tree reconstruido)
- Bloqueado después de la finalización del llamado

### 16. Panel de administración (`/admin`)

Panel exclusivo para la cuenta administradora.

- Muestra nombres ENS de los creadores (con toggle para ver direcciones)
- **Creadores Pendientes** — Dirección, Nombre ENS, Acción (Autorizar)
- **Creadores Autorizados** — Dirección, Nombre ENS, Acción (Desautorizar)

El link "ENS" en el header se oculta para el admin.

## Mapeo de endpoints consumidos

### API

| Endpoint | Método | Uso en web |
|----------|--------|------------|
| `GET /contract-owner` | Lectura | `App.vue`: detección de rol owner |
| `GET /contract-address` | Lectura | `App.vue`: dirección del contrato |
| `GET /contract-abi` | Lectura | `App.vue`: ABI del contrato |
| `GET /token/config` | Lectura | `ContractStore`: dirección y ABI del token |
| `GET /ens/config` | Lectura | `EnsStore`: direcciones de registry y resolver |
| `GET /ens/abis` | Lectura | `EnsStore`: ABIs de contratos ENS |
| `GET /ens/reverse/:address` | Lectura | `useEnsDisplay`: resolución reversa |
| `GET /ens/batch-reverse` | Lectura | `CallsPage`, `AdminPanel`, `CreatorsPage`, `FinalizeCall`: batch reverse |
| `GET /admin/address` | Lectura | Detección de rol admin |
| `GET /admin/nonce` | Lectura | Nonce para firmar acciones admin |
| `GET /admin/creators` | Lectura | `AdminPanel.vue`: listado enriquecido |
| `GET /calls` | Lectura | `CallsPage.vue`: listado público de llamados |
| `GET /calls/:callId` | Lectura | `CallDetail.vue`: detalle del llamado |
| `GET /calls/:callId/status` | Lectura | `CallDeliveries.vue`, `CallDetail.vue`: estado on-chain |
| `GET /closing-time/:callId` | Lectura | `CallDeliveries.vue`, `PostCloseDelivery.vue`: gate de entregas |
| `GET /my-calls/:address` | Lectura | `CreatorDashboard.vue`: llamados del creador |
| `GET /creators` | Lectura | `CreatorsPage.vue`: listado público |
| `GET /registrations/:address` | Lectura | `RegisterPage.vue`, `CreatorDashboard.vue`, `EditProfile.vue` |
| `GET /calls/:callId/check-proposal/:address` | Lectura | `SubmitProposal.vue`, `CallsPage.vue`: duplicados |
| `GET /calls/:callId/receipt/:address` | Lectura | `CallsPage.vue`: descarga recibo, `VerifyProposal.vue` |
| `GET /deliveries/:callId` | Lectura | `CallDeliveries.vue`: listado de entregas |
| `GET /deliveries/:callId/proposals` | Lectura | `CallDetail.vue`, `FinalizeCall.vue`: % de entregas |
| `GET /files/:callId/:proposalId` | Lectura | `FinalizeCall.vue`: vista previa de archivos |
| `POST /register` | Escritura | `RegisterPage.vue`: registro de creador |
| `POST /create` | Escritura | `CreateCall.vue`: registro de llamado en BD |
| `POST /register-proposal` | Escritura | `SubmitProposal.vue`: propuesta sin garantía |
| `POST /build-proposal` | Escritura | `SubmitProposal.vue`: construir Merkle |
| `POST /proposal-sync` | Escritura | `SubmitProposal.vue`: sincronizar propuesta |
| `POST /calls/:callId/store-receipt` | Escritura | `SubmitProposal.vue`: guardar recibo |
| `POST /deliver/:callId` | Escritura | `PostCloseDelivery.vue`: upload de entrega |
| `POST /register-temporal` | Escritura | Borrador de registro |
| `POST /call-temporal` | Escritura | Borrador de llamado |
| `PATCH /registrations/:address` | Escritura | `EditProfile.vue`: actualización de nombre |
| `POST /authorize/:address` | Escritura | `AdminPanel.vue`: autorización |
| `POST /unauthorize/:address` | Escritura | `AdminPanel.vue`: desautorización |

### Contrato (CFPFactory)

| Método | Tipo de interacción | Uso en web |
|--------|--------------------|------------|
| `register()` | Escritura (MetaMask) | `RegisterPage.vue`: registro on-chain |
| `create(callId, timestamp, token, guaranteeAmount)` | Escritura (MetaMask) | `CreateCall.vue`: creación on-chain del llamado |
| `finalizeCall(callId, token, refundable[])` | Escritura (MetaMask) | `FinalizeCall.vue`: finalización y devolución |
| `configureCallENS(callId, token, address, name)` | Escritura (MetaMask) | `CreateCall.vue`: configuración ENS del llamado |

### Contrato (CFP)

| Método | Tipo de interacción | Uso en web |
|--------|--------------------|------------|
| `submitProposalWithGuarantee(proposalId)` | Escritura (MetaMask) | `SubmitProposal.vue`: propuesta con garantía |
| `depositGuarantee(proposalId)` | Escritura (MetaMask) | `SubmitProposal.vue`: depósito de garantía |
| `claimRefund()` | Escritura (MetaMask) | `ClaimRefund.vue`: reclamo de devolución |

### Contrato (CFPToken)

| Método | Tipo de interacción | Uso en web |
|--------|--------------------|------------|
| `buy()` | Escritura (MetaMask, payable) | `TokenPage.vue`: compra de tokens |
| `redeem(amount)` | Escritura (MetaMask) | `TokenPage.vue`: canje de tokens |
| `approve(spender, amount)` | Escritura (MetaMask) | `SubmitProposal.vue`: autorización de transferencia |
| `allowance(owner, spender)` | Lectura | `SubmitProposal.vue`: verificación de allowance |
| `balanceOf(account)` | Lectura | `TokenPage.vue`: balance de tokens |
| `price()` | Lectura | `TokenPage.vue`: precio del token |

### Contratos ENS

| Método | Tipo de interacción | Uso en web |
|--------|--------------------|------------|
| `register(label, owner)` | Escritura (MetaMask) | `RegisterENSPage.vue`, `CreateCall.vue`: registro FIFS |
| `setSubnodeRecord(node, label, resolver, ttl, owner)` | Escritura (MetaMask) | `RegisterENSPage.vue`: configuración de subnodo |
| `setResolver(node, resolver)` | Escritura (MetaMask) | `RegisterENSPage.vue`: configuración de resolver |
| `setAddr(node, addr)` | Escritura (MetaMask) | `RegisterENSPage.vue`: asociación de dirección |
| `setName(name)` | Escritura (MetaMask) | `RegisterENSPage.vue`: resolución reversa |

## Manejo de errores

| Error | Captura | Comportamiento |
|-------|---------|----------------|
| MetaMask no instalado | `!window.ethereum` | Se ocultan acciones que requieren wallet |
| Conexión denegada | `err.code === 4001` | Mensaje: "El usuario denegó la conexión de MetaMask" |
| Firma rechazada | `err.code === "ACTION_REJECTED"` o `err.code === 4001` | Mensaje: "Firma rechazada en MetaMask" |
| Red incorrecta | `isCorrectChain === false` | Barra amarilla con botón "Cambiar red" |
| API caída o error | `err.response` con código HTTP | Se muestra `err.response.data.message` o mensaje genérico |
| Nombre ENS con espacios | Validación en `RegisterENSPage` | Mensaje: "El nombre no puede contener espacios" |
| Nombre ENS ya registrado | TX revertida | Mensaje: "Nombre no disponible, elegí otro" |
| Propuesta duplicada | `check-proposal` endpoint | Banner púrpura "Ya presentaste propuesta" |
| Llamado finalizado | `deliverPostClose` backend | Mensaje: "Ya fue finalizado" |
| Receipt modificado | Comparación con recibo almacenado | Error con campos específicos modificados |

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
└── src/
    ├── main.js                # Bootstrap de Vue + Router + Pinia
    ├── App.vue                # Componente raíz (wallet, barra de red incorrecta)
    ├── assets/
    │   └── main.css           # Directivas Tailwind
    ├── stores/                # Pinia stores (estado compartido)
    │   ├── blockchain.js      # account, signer, chainId, isCorrectChain
    │   ├── contract.js        # factoryABI, factoryAddress, tokenAddress, tokenABI, urls
    │   ├── role.js            # rol del usuario conectado
    │   ├── registration.js    # estado de registración
    │   ├── ens.js             # registerCallENS, configureCallENS, reverseResolve
    │   └── token.js           # price, balance, buy, redeem, approve, allowance
    ├── composables/
    │   └── useEnsDisplay.js   # Cache global de resolución reversa ENS
    ├── components/
    │   ├── Header.vue         # Barra de navegación (Tokens, ENS links)
    │   ├── WalletStatus.vue   # Conectar/desconectar MetaMask + nombre ENS
    │   └── RegistrationStatus.vue  # Badge de estado
    ├── router/
    │   └── index.js           # Definición de 17 rutas
    └── views/
        ├── HomePage.vue           # Página de inicio con 2 secciones
        ├── CreatorsPage.vue       # Listado de creadores con ENS + toggle
        ├── CallsPage.vue          # Listado de llamados con badges y acciones contextuales
        ├── CallDetail.vue         # Detalle de llamado con % entregas
        ├── RegisterENSPage.vue    # Registro de nombre ENS (5 TX)
        ├── RegisterPage.vue       # Registro de creador
        ├── CreatorDashboard.vue   # Panel del creador (4 estados)
        ├── EditProfile.vue        # Edición de perfil
        ├── CreateCall.vue         # Crear llamado (garantía + ENS)
        ├── AdminPanel.vue         # Panel admin con ENS
        ├── SubmitProposal.vue     # Presentar propuesta (anónima o con wallet)
        ├── VerifyProposal.vue     # Verificar propuesta Merkle
        ├── PostCloseDelivery.vue  # Upload post-cierre
        ├── CallDeliveries.vue     # Ver entregas de un llamado
        ├── TokenPage.vue          # Comprar/canjear tokens
        ├── FinalizeCall.vue       # Finalizar llamado + seleccionar devoluciones
        └── ClaimRefund.vue        # Reclamar devolución de tokens
```

## Cambios respecto al TP10

### ENS (Ethereum Name Service)
- Registro de nombres de usuarios en `usuarios.cfp` (previo al registro como creador)
- Registro de nombres de llamados en `llamados.cfp` (durante la creación)
- Resolución reversa con verificación anti-spoofing
- Todos los nombres de usuario y llamado se muestran como ENS en toda la UI
- Composable `useEnsDisplay` con cache global para evitar llamadas duplicadas

### Tokens ERC-20 y Garantías
- Página `/tokens` para compra y canje de tokens
- Toggle de garantía en creación de llamado con monto configurable
- Flujo de 3 TX para propuestas con garantía (approve → deposit → submit)
- Mecanismo pull para devolución de garantías

### Finalización de llamados
- Página `/finalize/:callId` para seleccionar destinatarios de devolución
- Badges de entrega por oferente (verde/rojo)
- Indicador de progreso de entregas

### Sistema de entregas
- Entregas disponibles después del `closingTime` (no después de finalización)
- Bloqueo de upload después de finalización
- Verificación de integridad Merkle + conteo de archivos
- Vista previa de archivos entregados

### Borradores temporales
- Guardado de borradores de registro y llamado antes del envío on-chain

### Detección de red
- Barra de advertencia amarilla con botón "Cambiar red" cuando no se está en Hardhat

### Protección contra duplicados
- Verificación en tiempo real de propuestas existentes
- Banner púrpura "Ya presentaste propuesta" con opción de descargar recibo
