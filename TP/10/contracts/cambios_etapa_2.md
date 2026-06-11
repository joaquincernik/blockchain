# Cambios Etapa 2 — contracts

## CFPFactory.sol

### AccountStatus enum
- Agregado nuevo estado `Registered` entre `Pending` y `Authorized`
  - `None` → `Pending` → `Registered` → `Authorized`

### AccountInfo struct
- `pendingIndex` renombrado a `index` (sirve tanto para arrays pending como para creators)
- Almacena la posición en el array correspondiente para poder eliminar eficientemente

### Función `create()` y `createCall()`
- Se eliminó la lógica que agregaba automáticamente a `creatorsList` al crear un llamado
- `creatorsList.push(msg.sender)` ya no se hace al crear un CFP
- Ahora solo se agrega a `createdByMapping[msg.sender]`

### Función `register()`
- Estado cambia a `AccountStatus.Registered` (antes `AccountStatus.Pending`)
- `index = pendingList.length - 1` en vez de `pendingIndex = pendingList.length`

### Función `authorize()`
- Condición cambia de `AccountStatus.Pending` a `AccountStatus.Registered`
- Usa `accountMapping[creator].index` en vez de `.pendingIndex`

## hardhat.config.js
- Se agregó configuración para dos mnemonics distintos (owner y admin)

## scripts/deploy.js
- Se desacopló la cuenta admin de la cuenta owner
- El admin se configura desde `CFP_MNEMONIC_ADMIN` (variable de entorno)

## scripts nuevos
- `fondear-admin.js`: transfiere ETH a la cuenta admin
- `generar-mnemonic-random.js`: genera mnemonics aleatorios para configurar
