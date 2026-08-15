# Blockchain — 2026

Repositorio personal de la asignatura **Blockchain**. Contiene la resolución de los trabajos prácticos (`TP/`) y los ejemplos vistos en clase (`ejemplos/`).

En este README se resumen los temas tratados a lo largo de la materia, analizando cada trabajo práctico, para entender de un vistazo qué se cubrió y dónde está cada cosa.

---

## Temas de la materia (vista general)

El recorrido de la materia va **desde la criptografía hasta un sistema descentralizado completo con interfaz web**:

| Área | Temas |
|------|-------|
| Criptografía | SHA-256, colisiones de hash, prueba de trabajo (PoW), números pseudoaleatorios (Java PRNG), DSA y reutilización de `k` |
| Fundamentos de blockchain | Estructura de bloques, target, nonce, minado, red blockchain simulada |
| Ethereum (nodos) | `geth`, red de pruebas BFA, cuentas, keystore, transacciones, gas, nonce, `chainId`, claves privadas locales |
| Bibliotecas de cliente | `web3.py`, `ethers.js`, RPC JSON, firmado de transacciones |
| Smart contracts | Solidity, Hardhat, patrones *factory*, *modifiers*, eventos, *custom errors*, bibliotecas, pull payments |
| Estándares | ERC-20 (tokens fungibles), ERC-721 (tokens no fungibles), ENS (registry / registrar / resolver) |
| Firmas | Firma de transacciones, EIP-191 (`personal_sign`), EIP-712 (`typed data`), `ecrecover`, maleabilidad de ECDSA |
| Arquitectura híbrida | Almacenamiento *off-chain* + *on-chain*, escucha de eventos, *polling*, árboles de Merkle, RLP |
| Aplicaciones | API REST, apps web (Vue), MetaMask, roles de usuario |

---

## Análisis de los trabajos prácticos

### TP/1 — Criptografía: colisiones y prueba de trabajo
**Lenguaje:** JavaScript · **Temas:** hash, PoW

- **a) Colisión de hash:** encontrar dos mensajes con el mismo hash SHA-256 de 48 bits usando la técnica *birthday attack* (mapa hash → sufijo, 16 bytes de sufijo generados con un contador).
- **b) Prueba de trabajo:** publicar un bloque en una red blockchain simulada. Se decodifica el último bloque (96 bytes: número, timestamp, target, nonce, hash del bloque anterior y hash del mail del minero) y se mina incrementando el nonce hasta que el hash sea menor al target.

### TP/2 — Criptografía: números aleatorios y DSA
**Lenguaje:** JavaScript · **Temas:** PRNG, DSA, BigInt

- **a) Generador pseudoaleatorio de Java:** predecir el próximo número del PRNG de Java (`X_i = (25214903917·X_{i-1} + 11) mod 2^48`) probando las 2^16 combinaciones de bits faltantes entre dos números consecutivos.
- **b) DSA con reutilización de `k`:** recuperar la clave privada DSA a partir de dos mensajes firmados con el mismo `k`, usando inverso modular (Euclides extendido). Incluye el truco de regex para que los números grandes del server no pierdan precisión.

### TP/3 — Nodo Ethereum (geth) y scripts con web3.py
**Lenguaje:** Python · **Temas:** geth, cuentas, transacciones, BFA testnet

- Despliegue de un nodo de la red de prueba de la BFA con `geth` (conexión IPC/HTTP).
- Creación de una cuenta y realización de una transacción (enviar 1 wei).
- Completar scripts (`bfa_funds.py`, `show_transactions.py`) con `web3.py` para consultar saldos y transacciones.

### TP/4 — Sello de tiempo: API REST + webapp
**Lenguaje:** Node.js (Express + ethers) / Vue · **Temas:** contratos desplegados, ABI, llamadas vs transacciones

- Contrato `Stamper` desplegado en BFA que sella hashes con su firmante y bloque.
- API REST (`/stamped/:hash`, `/stamp`) que opera con la primera cuenta local del keystore de geth, descifrando la clave privada.
- Aplicación web (Vue + Tailwind) que calcula el hash SHA-256 de un archivo en el navegador y verifica/sella.
- Compara las dos formas de interactuar con un contrato: **llamadas** (sin gas) y **transacciones** (con gas), tanto con web3.py como con ethers.

### TP/5 — Primer contrato: Ballot (votación)
**Lenguaje:** Solidity (Hardhat) · **Temas:** contratos, votación on-chain

- Contrato `Ballot` que modela una votación: dar/quitar derecho a voto, iniciar/finalizar, votar y calcular ganadores (soporta empates). Es el contrato del ejemplo clásico de Solidity, adaptado y testeado con Hardhat.

### TP/6 — Sistema de tareas: TaskBoard + Task (patrón factory)
**Lenguaje:** Solidity (Hardhat) · **Temas:** factory, modifiers, eventos, máquina de estados

- Contrato `Task` que modela el ciclo de vida de una tarea (`ToDo → InProgress → Done`) con restricciones de permisos vía *modifiers* y emisión de eventos.
- Contrato `TaskBoard` que funciona como *factory* creando instancias de `Task` e implementando la interface `ITaskRegistry` (`taskStarted`, `taskCompleted`) para mover tareas entre listas.

### TP/7 — Call For Proposals: CFP + CFPFactory
**Lenguaje:** Solidity (Hardhat) · **Temas:** factory, permisos, estados

- `CFP`: un llamado a presentación de propuestas donde se registra el hash de un documento (con `sender`, `blockNumber`, `timestamp`) antes del cierre.
- `CFPFactory`: registra/autoriza creadores, crea llamados (`CFPCreated`) y permite registrar propuestas en un llamado.

### TP/8 — API REST para CFP
**Lenguaje:** Node.js (Express) · **Temas:** API + contratos, EIP-191, BIP39

- API REST completa para los contratos del TP 7 (`/create`, `/register`, `/register-proposal`, `/authorized/:address`, `/calls/:call_id`, `/closing-time/:call_id`, `/proposal-data/:call_id/:proposal`, `/contract-address`, `/contract-owner`).
- Uso de cuentas derivadas de una **frase mnemónica BIP39** (`CFP_MNEMONIC`) y firma EIP-191 con prefijo `\x19Ethereum Signed Message:\n`.

### TP/9 — Arquitectura híbrida: off-chain, eventos, Merkle, RLP
**Lenguaje:** Solidity + Node.js · **Temas:** conceptos avanzados de diseño

Practico teórico-práctico que introduce los conceptos que dan forma al sistema final:

- **Almacenamiento off-chain:** en cadena solo se guardan hashes; los datos descriptivos viven en una base de datos local de la API (costo, escalabilidad, flexibilidad vs descentralización).
- **Escucha de eventos:** la API sincroniza la base de datos recién cuando el evento on-chain se confirma (*polling*), garantizando consistencia (con *reorgs*, punto de arranque e idempotencia).
- **Árboles de Merkle:** la propuesta se identifica por la raíz de un árbol construido con sus datos, permitiendo pruebas de pertenencia logarítmicas.
- **RLP:** serialización canónica de Ethereum, usada para derivar el `callId` de un llamado de forma no ambigua.

### TP/10 — Sistema completo (contratos + API + web)
**Lenguaje:** Solidity + Node.js + Vue · **Temas:** sistema end-to-end, EIP-712, roles, MetaMask, recibos

Sistema de gestión de llamados a presentación de propuestas en 3 componentes (entregado en 3 etapas con tags `tp10-etapaN`):

- **Contratos:** extensión de `CFP`/`CFPFactory` con más eventos y registro on-chain de entregas post-cierre.
- **API:** amplía la del TP 9, ahora con **firmas EIP-712** (structs tipados con dominio `CFP API`), nonces anti-replay, endpoint para el admin, y base de datos off-chain con esquema documentado.
- **Web (Vue):** interfaz con roles (público, oferente, creador, administrador), conexión MetaMask, paneles por rol, presentación de propuestas con **recibos verificables** (hashes + pruebas de Merkle) y verificación por recibo.

El diseño clave: **la blockchain es la fuente de verdad**; la API escucha eventos para mantener la base de datos sincronizada (y si la red se cae, borra la DB y se reinicia).

---

## Trabajo Práctico Final — `TP/Final`

El **proyecto final** es una extensión del TP 10: el mismo sistema de llamados a presentación de propuestas, pero con **nombres legibles (ENS)** y **garantías de oferta en tokens ERC-20**.

**Stack:** Solidity (Hardhat) · API Node.js (Express + SQLite) · Frontend Vue 3 + MetaMask.

### Estructura
- `TP/Final/contracts/` — smart contracts (proyecto Hardhat).
- `TP/Final/api/` — API REST con rutas organizadas por funcionalidad (`routes/`), controllers, middlewares y base de datos SQLite.
- `TP/Final/web/` — interfaz web Vue con vistas por rol y flujo.

### Contratos del proyecto
- **`CFPFactory` / `CFP`** — sistema de llamados (base del TP 10), extendido con garantías y ENS.
- **ENS** — `ENSRegistry`, `FIFSRegistrar` (first-in-first-served), `PublicResolver` y `ReverseRegistrar`. Se usa el dominio `cfp` con subdominios `usuarios.cfp` y `llamados.cfp`.
- **`CFPToken`** — token ERC-20 con precio fijo en ETH, que permite **comprar y redimir** tokens contra ETH.

### Funcionalidades agregadas
1. **ENS en toda la interfaz:** en lugar de direcciones, todo se muestra por nombre (`<nombre>.usuarios.cfp` para usuarios, `<nombre>.llamados.cfp` para llamados). Cada usuario registra su nombre con MetaMask antes de registrarse como creador, configurando resolución directa (`addr()`) y reversa (`name()` en `addr.reverse`), con chequeo anti-spoofing en ambos sentidos. Los contratos implementan EIP-137, EIP-165 y EIP-181.
2. **Llamados con y sin garantía de oferta:** el creador decide el monto de tokens exigido. Los llamados **sin garantía** mantienen la presentación anónima vía API; los **con garantía** requieren MetaMask, registro ENS previo y el depósito del monto vía patrón `approve`/`transferFrom`.
3. **Finalización y devolución de garantías:** el creador da por finalizado el proceso y determina a quiénes se devuelve la garantía, mediante un mecanismo **pull** (el contrato autoriza y el oferente retira sus tokens).
4. **Recibos verificables:** recibo de presentación (datos + hashes + pruebas de Merkle + tx on-chain) y recibo de recepción post-cierre, ambos descargables y verificables.

### Decisiones de diseño (resumidas en `CONSIDERACIONES.md`)
- La **blockchain siempre es la fuente de verdad**; la API combina datos on-chain con su base de datos y se sincroniza escuchando eventos.
- Si el usuario cancela una transacción a mitad de un flujo (ej. confirma on-chain pero rechaza la firma de datos), la API deja el registro en la base de datos y el flujo queda en un estado intermedio desde el cual se puede continuar.

### Correcciones y mejoras posteriores
En `FIXES-POST-ENTREGA.md` y en la rama `features-ens-pane` se documentan fixes (tests, estados transitorios, `supportsInterface`, chequeo anti-spoofing en el reverse registrar, registro público sin MetaMask, ENS en minúsculas) y features adicionales (panel ENS avanzado con avatar/mail, devolución de tokens si no se presentó propuesta).

---

## Ejemplos de clase (`ejemplos/`)

Ejemplos provistos/desarrollados en clase que complementan los temas:

| Ejemplo | Tema |
|---------|------|
| `get_blocknumber` | Interacción con un nodo Ethereum vía RPC y web3 |
| `sign_transaction` | Claves privadas locales y firma de transacciones (web3.py y ethers) |
| `Ballot` / `BallotTS` | Compilación y despliegue de contratos (manual y con Hardhat, JS y TS) |
| `BallotFactory` | Patrón factory con interface `Registry` |
| `Bank` / `BuggyBank` | Transferencias hacia/desde contratos; contrato con vulnerabilidades |
| `Stamper` | Verificación de firmas (ecrecover, bibliotecas, OpenZeppelin), custom errors, EIP-191 |
| `ENS` | Sistema de nombres (registry, registrar, resolver) |
| `ERC20` / `ERC721` | Tokens fungibles y no fungibles |
| `metamask` | Sistema de sellado con API + web + MetaMask, firmas EIP-191 y EIP-712 |
