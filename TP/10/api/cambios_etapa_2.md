# Cambios Etapa 2 — api

## Nuevos endpoints

### `GET /calls` (cfpController.callsGetAll)
- Lista todos los llamados públicos
- Lee on-chain: itera `creatorsList` → `createdByCount` → `createdBy` → `calls()` → `closingTime()`
- Enriquece con DB: title, description desde `callsRepository.getAllCallsDb()`
- Devuelve `[{callId, title, description, status, creator, cfp, closingTime}]`

### `GET /admin/creators` (registrationController.adminCreators)
- Para el panel de admin
- Lee on-chain: `creatorsList()` (autorizados) + `getAllPending()` (pendientes)
- Enriquece con DB: name, nonce desde `registrationsRepository.getAllRegistrationsDb()`
- Devuelve `{authorized: [{address, name, nonce}], pending: [{address, name, nonce}]}`

### `GET /creators` (registrationController.creatorsGetAll)
- Para vista pública de creadores
- Lee on-chain: `creatorsList()`
- Enriquece con DB: name, nonce, status
- Devuelve `[{address, name, nonce, status}]`

## api.js
- Agregadas rutas: `GET /calls`, `GET /admin/creators`, `GET /creators`

## cfpController.js

### `callsGetAll()` (reescrito)
- Antes: solo leía de la base de datos
- Ahora: itera blockchain primero, enriquece con DB

### `create()`
- `insertCallsDb` reemplazado por `syncCallsDb()`
- Si el llamado ya existe sin title (insertado por event listener), hace UPDATE
- Si ya tiene title, devuelve `ALREADY_CREATED`

## registrationController.js

### `adminCreators()` (nuevo)
- Combina `creatorsList` + `getAllPending` + DB enrichment

### `creatorsGetAll()` (nuevo)
- Lista todos los creadores autorizados con datos enriquecidos

## callsRepository.js

### `syncCallsDb(callId, title, description)`
- Si el callId existe y no tiene title → hace UPDATE
- Si el callId existe y ya tiene title → lanza `ALREADY_CREATED`
- Si no existe → hace INSERT

### `getAllCallsDb()`
- Devuelve todos los registros de la tabla `calls`

## database.js
- Ajustes para el nuevo esquema de BD (sincronización con eventos)

## registrationsRepository.js
- `syncNameRegistrationsDb()` — UPDATE name sin incrementar nonce (usado en desautorizar)
