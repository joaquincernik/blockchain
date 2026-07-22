# Ethereum Name Service (ENS)

## Motivación

Las direcciones Ethereum son hashes de 40 caracteres hexadecimales, difíciles de recordar y propensas a errores. **ENS** (_Ethereum Name Service_, EIP-137, 2016) es el equivalente de DNS en Ethereum: un sistema de nombres descentralizado que permite asociar nombres legibles como `alice.iua` a direcciones, claves públicas, hashes de contenido, y otros metadatos.

A diferencia de DNS, ENS vive íntegramente en la blockchain: no hay servidores centrales, la propiedad de un nombre es un activo on-chain, y cualquier contrato puede consultar directamente el registro sin intermediarios.

## Arquitectura

ENS se compone de tres piezas independientes:

```text
ENSRegistry ←── FIFSRegistrar    (gestiona quién posee alice.iua, bob.iua...)
     ↑
     └── PublicResolver          (almacena addr, text, contenthash de cada nombre)
     └── ReverseRegistrar        (asocia una dirección a un nombre: lookup inverso)
```

### `ENSRegistry`

Contrato central. Mantiene un único mapping `node → {owner, resolver, ttl}` donde `node` es el `namehash` del nombre. El propietario de un nodo puede:

- Transferirlo a otra dirección (`setOwner`)
- Crear subnodos (`setSubnodeOwner`) — así es como se registran `alice.iua`, `sub.alice.iua`, etc.
- Asignarle un resolutor (`setResolver`)

### `namehash`

Los nombres no se almacenan como strings sino como hashes de 32 bytes calculados con el algoritmo **namehash** (EIP-137):

```text
namehash("")          = 0x000...000   (nodo raíz)
namehash("iua")      = keccak256(namehash("") ‖ keccak256("iua"))
namehash("alice.iua")= keccak256(namehash("iua") ‖ keccak256("alice"))
```

En ethers.js v6: `import { namehash } from "ethers"; namehash("alice.iua")`.

### `FIFSRegistrar`

_First In First Served_: el primer usuario en registrar un nombre bajo un TLD determinado se lo adjudica. Ideal para entornos de desarrollo y demos. En mainnet, el registrador de `.eth` usa un mecanismo de subastas y períodos de gracia.

### `PublicResolver`

Implementa múltiples interfaces de resolución:

| Interfaz | Función | Descripción |
| --- | --- | --- |
| `IAddrResolver` | `addr(bytes32 node)` | Dirección Ethereum asociada |
| `ITextResolver` | `text(bytes32 node, string key)` | Registros de texto arbitrarios (`url`, `avatar`, `twitter`, ...) |
| `IContentHashResolver` | `contenthash(bytes32 node)` | Hash de contenido (IPFS, Swarm) |
| `INameResolver` | `name(bytes32 node)` | Nombre asociado (usado en resolución inversa) |

Solo el propietario del nodo (o un operador aprobado con `setApprovalForAll`) puede modificar registros.

### `ReverseRegistrar`

Permite la **resolución inversa**: dado una dirección Ethereum, obtener su nombre primario. Opera sobre el dominio especial `addr.reverse`:

```text
alice llama a reverseRegistrar.setName("alice.iua")
→ crea el nodo namehash("<alice_addr>.addr.reverse")
→ registra "alice.iua" en ese nodo
```

Para que `setName()` funcione, el `ReverseRegistrar` necesita tener configurado un `defaultResolver` (`setDefaultResolver(resolver.target)`).

## El contrato `ENSDemo`

`ENSDemo` ilustra cómo un contrato Solidity puede consumir el registro ENS:

```solidity
contract ENSDemo {
    ENS public immutable registry;

    function resolve(bytes32 node) external view returns (address) {
        address resolverAddr = registry.resolver(node);
        if (resolverAddr == address(0)) return address(0);
        return IAddrResolver(resolverAddr).addr(node);
    }

    function ownerOf(bytes32 node) external view returns (address) {
        return registry.owner(node);
    }
}
```

El patrón es siempre el mismo: consultar el registro para obtener el resolutor, luego consultar el resolutor para obtener el dato.

## Uso

Para ejecutar los casos de prueba:

```shell
npx hardhat test
```

Para desplegar en una red local:

```shell
# Terminal 1
npx hardhat node

# Terminal 2
npx hardhat run scripts/deploy.js --network localhost
```

Para interactuar desde la consola una vez desplegado:

```shell
npx hardhat console --network localhost
```

```javascript
> const { namehash } = await import("ethers")
> const registry = await ethers.getContractAt("ENSRegistry", "<dirección ENSRegistry>")
> const resolver = await ethers.getContractAt("PublicResolver", "<dirección PublicResolver>")

// Consultar el propietario de un nombre
> await registry.owner(namehash("alice.iua"))
'0x70997970C51812dc3A010C7d01b50e0d17dc79C8'   // accounts[1]

// Resolver un nombre a una dirección
> await resolver.addr(namehash("alice.iua"))
'0x70997970C51812dc3A010C7d01b50e0d17dc79C8'

// Leer un registro de texto
> await resolver.text(namehash("alice.iua"), "url")
'https://alice.example.com'

// Consultar la resolución inversa
> const accounts = await ethers.getSigners()
> const reverseNode = namehash(accounts[1].address.slice(2).toLowerCase() + ".addr.reverse")
> await resolver.name(reverseNode)
'alice.iua'
```
