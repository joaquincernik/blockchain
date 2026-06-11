# Cambios Etapa 2 — web

## Pinia stores (nuevo — `src/stores/`)

Reemplazan el prop-drilling desde App.vue hacia todos los componentes:

- **`blockchain.js`** — `account`, `signer`, `chainId`
- **`contract.js`** — `factoryABI`, `factoryAddress`, `hardhatUrl`, `apiUrl`
- **`role.js`** — `role` (admin/creator/user)
- **`registration.js`** — `isRegistered`, `status`

## Router (`src/router/index.js`)
- Nuevas rutas:
  - `/dashboard/edit-profile` → `EditProfile.vue`
  - `/dashboard/create-call` → `CreateCall.vue`

## Componentes

## Nuevas vistas

### CallsPage.vue
- Fetch a `GET /calls`
- Agrupa llamados por creador
- Separa en "Llamados Abiertos" / "Llamados Cerrados" según `closingTime`

### CreateCall.vue
- Página separada para crear llamado
- Flujo: on-chain `factory.create()` con MetaMask → `POST /create`
- Formulario con título, descripción, fecha de cierre

### EditProfile.vue
- Página separada para editar nombre de perfil
- Usa `PATCH /registrations/:address` con firma EIP-712

## Vistas modificadas

### AdminPanel.vue
- Eliminadas llamadas directas a ethers desde el frontend
- Ahora usa `GET /admin/creators` (la API hace el merge blockchain + DB)
- Dos tablas: "Creadores Pendientes" y "Creadores Autorizados"
- Columnas: Dirección, Nombre, Nonce, Acción
- Migrado a Pinia + storeToRefs

### CreatorDashboard.vue
- Tarjetas de redirección a `/dashboard/create-call` y `/dashboard/edit-profile`
- Tabla "Mis Llamados" con columnas: descripción y closingTime

### CreatorsPage.vue
- Ahora usa `GET /creators` (la API hace el merge blockchain + DB)
- Tabla única con columnas: #, Dirección, Nombre, Nonce, Estado

## Utilidades

### signatures.js
- Agregada `signCreateRequest()` para firmar creación de llamados
