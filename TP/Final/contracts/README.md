# Contratos — CFP Blockchain

## Contratos

| Contrato           | Descripción                                                                                              |
| ------------------ | -------------------------------------------------------------------------------------------------------- |
| `CFPFactory`       | Factory que gestiona creadores, llamados y propuestas. Despliega contratos CFP individuales por llamado. |
| `CFP`              | Contrato individual por llamado. Registra propuestas, entregas, garantías y refund.                      |
| `CFPToken`         | Token ERC-20 (CFPT). Compra con ETH, canjeo por ETH, usado como garantía de oferta.                      |
| `ENSRegistry`      | Registro central del sistema de nombres ENS (EIP-137).                                                   |
| `FIFSRegistrar`    | Registrador First-In-First-Served para subdominios bajo un TLD.                                          |
| `PublicResolver`   | Resolutor de registros ENS: dirección, texto, nombre.                                                    |
| `ReverseRegistrar` | Resolución inversa: dirección → nombre ENS.                                                              |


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

## Tests

Ejecutar con `npx hardhat test`. Total: **146 tests**.

### testCFP.js — Call for Proposals (39 tests)

#### Pre-existentes (19 tests)

- Inicialización: callId, closingTime, creator, proposalCount (4 tests)
- Inicialización incorrecta: closingTime en el pasado (1 test)
- Registro de propuestas: cantidad, datos, eventos, duplicados, registerProposalFor (13 tests)
- Cierre de convocatoria: rechazo después del closingTime (1 test)

#### Nuevos — Inicialización con garantía (3 tests)

- `debe tener garantía si se pasa token y monto` — Constructor con token CFPToken + guaranteeAmount > 0
- `debe rechazar token address(0) con monto > 0` — Revierte "Se requiere direccion del token"
- `debe no tener garantía si token y monto son 0` — `hasGuarantee()` retorna false

#### Nuevos — Registro de entrega (delivery) (7 tests)

- `debe registrar entrega después del cierre` — `registerDelivery()` funciona tras closingTime, emite `DeliveryRegistered`
- `debe revertir si se intenta registrar entrega antes del cierre` — Revierte "Convocatoria aún abierta"
- `debe revertir si la propuesta no está registrada` — Revierte "Propuesta no registrada"
- `debe revertir si la entrega ya fue registrada` — Revierte "Entrega ya registrada"
- `debe incrementar deliveryCount` — Contador incrementa tras entrega
- `debe devolver la propuesta correcta en deliveries(index)` — Array de entregas correcto
- `debe devolver deliveryData correcto` — Sender, blockNumber, timestamp correctos

#### Nuevos — Garantía y refund (10 tests)

- `debe transferir tokens al depositar garantía` — `depositGuarantee()` transfiere tokens del oferente al CFP
- `debe permitir submitProposalWithGuarantee después de depositar` — Propuesta registrada on-chain
- `debe revertir submitProposalWithGuarantee si no hay garantía` — Revierte "Este llamado no requiere garantía"
- `debe emitir CallFinalized al finalizar` — `finalize()` emite evento con creator y callId
- `debe revertir finalize si no es el creador` — Revierte "Solo el creador puede finalizar"
- `debe revertir finalize si ya fue finalizado` — Revierte "Ya fue finalizado"
- `debe permitir claimRefund y transferir tokens` — `claimRefund()` transfiere tokens y emite `RefundClaimed`
- `debe revertir claimRefund si no está finalizado` — Revierte "El llamado no ha sido finalizado"
- `debe revertir claimRefund si no es refundable` — Revierte "No tienes derecho a devolución"
- `debe revertir claimRefund si ya fue reclamado` — Revierte "Ya reclamaste la devolución"

---

### testCFPFactory.js — CFP Factory (50 tests)

#### Pre-existentes (41 tests)

- Inicialización: owner, creatorsCount
- Gestión de creadores: registro, autorización, desautorización, pendientes
- Creación de llamados: create(), createFor(), eventos, duplicados
- Registro de propuestas via factory

#### Nuevos — El administrador no puede registrarse (1 test)

- `debe revertir cuando el administrador intenta registrarse` — Admin rechazado por modifier `accountNotAdmin`

#### Nuevos — Crear llamado con garantía (3 tests)

- `debe devolver el monto de garantía correcto` — `callGuaranteeAmount()` retorna valor correcto
- `debe devolver la dirección del token correcta` — `callToken()` retorna dirección del CFPToken
- `el contrato CFP debe tener garantía` — `hasGuarantee()` retorna true en el CFP desplegado

#### Nuevos — Finalizar llamado (3 tests)

- `el creador debe poder finalizar el llamado` — `finalizeCall()` ejecuta `finalize()` en el CFP
- `un usuario que no es el creador no debe poder finalizar` — Revierte "No autorizado"
- `debe revertir con un llamado inexistente` — Revierte "No autorizado" (creator check primero)

#### Nuevos — Configurar ENS de llamado (2 tests)

- `un usuario que no es el creador no debe poder configurar ENS` — Revierte "No autorizado"
- `debe revertir con un llamado inexistente` — Revierte "No autorizado"

---

### testCFPToken.js — CFPToken (27 tests) _(reescrito con patrón loadFixture de ejemplos)_

- Inicialización (7): nombre, símbolo, decimales, supply, precio, owner, precio cero
- buy (6): mints proporcionales, evento TokensPurchased, ETH acumulado, incremento supply, rechazo sin ETH, compras múltiples
- redeem (6): quema + devolución ETH, evento TokensRedeemed, decremento supply, monto cero, saldo insuficiente, ETH insuficiente en contrato
- withdraw (3): transferencia al destinatario, rechazo sin fondos, rechazo si no es owner
- ERC20 estándar (4): transferencias, evento Transfer, approve + transferFrom, evento Approval
- receive fallback (1): ETH directo sin acunar tokens

---

### testENS.js — Integración ENS (30 tests) _(nuevo, patrón loadFixture de ejemplos)_

#### ENSRegistry (8 tests)

- `el nodo raíz pertenece al deployer` — Constructor asigna `records[bytes32(0)].owner = msg.sender`
- `setSubnodeOwner asigna la propiedad de un subdominio` — Crea subdominios y asigna propietarios
- `sólo el propietario puede modificar un nodo` — Revierte "ENS: no autorizado"
- `un operador aprobado puede modificar nodos del propietario` — setApprovalForAll funciona
- `setResolver configura el resolutor de un nodo` — Asocia resolutor a un nodo
- `setTTL configura el TTL de un nodo` — TTL se guarda correctamente
- `recordExists retorna false para nodos no registrados` — Nodos inexistentes retornan false
- `setSubnodeRecord crea un subnodo con owner, resolver y TTL` — Operación atómica

#### FIFSRegistrar (4 tests)

- `register asigna el subdominio al propietario indicado` — First-In-First-Served funciona
- `el primero en registrar obtiene el nombre (FIFS)` — Revierte "FIFSRegistrar: nombre ya registrado"
- `el propietario puede transferir su propio nombre volviendo a registrar` — Owner puede re-registrar
- `se pueden registrar múltiples nombres distintos` — Varios registros sin conflicto

#### PublicResolver (7 tests)

- `addr() retorna la dirección registrada` — setAddr/addr (EIP-137)
- `addr() retorna address(0) si no hay registro` — Nodos sin registro retornan zero
- `text() retorna el registro de texto` — setText/text (EIP-634)
- `text() retorna cadena vacía si la clave no existe` — Claves inexistentes retornan ""
- `sólo el propietario del nodo puede modificar registros` — Revierte "PublicResolver: no autorizado"
- `un operador aprobado puede modificar registros del propietario` — Delegación de operadores
- `setName() registra el nombre canónico` — setName/name (EIP-181)

#### ReverseRegistrar (6 tests)

- `el nodo addr.reverse pertenece al ReverseRegistrar` — Owner correcto
- `setName crea el nodo inverso para la dirección del llamante` — Resolución inversa para caller
- `el nombre inverso queda registrado en el resolutor` — Verificación en PublicResolver
- `setNameFor registra el nombre para una address arbitraria` — Permite configurar reverse de cualquier dirección
- `falla si no hay resolutor por defecto configurado` — Revierte "ReverseRegistrar: sin resolutor"
- `node() calcula el nodo inverso correctamente` — keccak256(ADDR_REVERSE_NODE ‖ keccak256(addr))

#### Flujo completo ENS (1 test)

- `debe resolver nombre hacia dirección y dirección hacia nombre` — Deploy completo: ENSRegistry → FIFSRegistrar → PublicResolver → ReverseRegistrar. Registra nombre, configura resolver, setea addr, verifica resolución directa e inversa.

#### namehash (4 tests)

- `el nodo raíz es ZeroHash` — Propiedad del algoritmo
- `nombres distintos producen nodos distintos` — Sin colisiones
- `namehash es determinístico` — Mismo input = mismo output
- `los subnombres no colisionan con el padre` — Jerarquía correcta

---
