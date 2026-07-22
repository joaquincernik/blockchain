# Stamper

Contratos Ethereum que permiten sellar documentos en la blockchain. Dada una función de hash criptográfica, cualquier documento puede representarse con un hash de 32 bytes. Los contratos asocian ese hash a la dirección del firmante y al número de bloque en que fue registrado, permitiendo certificar que el firmante tenía el documento en ese momento.

El proyecto incluye tres implementaciones:

- **Stamper**: verificación de firma manual con el precompilado `ecrecover`, todo inline en el contrato.
- **StamperLib**: igual que Stamper pero extrae la lógica de firma a una biblioteca Solidity externa (`SignatureLib`), invocada por DELEGATECALL.
- **StamperOZ**: verificación de firma con las bibliotecas de [OpenZeppelin](https://docs.openzeppelin.com/contracts/), que se incrustan inline por ser `internal`.

## Comparación

| Aspecto               | Stamper              | StamperLib           | StamperOZ              |
|-----------------------|----------------------|----------------------|------------------------|
| Verificación de firma | ecrecover manual     | ecrecover (lib ext.) | ECDSA.recover (OZ)     |
| Prefijo Ethereum      | abi.encodePacked     | abi.encodePacked     | MessageHashUtils       |
| Dispatch de biblioteca| —                    | DELEGATECALL         | inlined (internal)     |
| Maleabilidad de firma | no verificada        | no verificada        | rechazada              |
| Errores               | require con string   | require con string   | custom errors          |
| EVM target            | cualquiera           | cualquiera           | cancun (OZ 5.x)        |

`ECDSA.recover` de OpenZeppelin rechaza firmas con el valor `s` en el rango alto, lo que evita la maleabilidad de firma (ver [EIP-2](https://eips.ethereum.org/EIPS/eip-2)). Ver la sección [Maleabilidad de ECDSA](#maleabilidad-de-ecdsa).

## Contrato Stamper

### Funciones

#### `stamp(bytes32 hash)`

Sella el hash. La dirección registrada es `msg.sender`.

Revierte con `"The hash is already stamped"` si el hash ya fue sellado.

#### `stampSigned(bytes32 hash, bytes memory signature)`

Sella el hash con la dirección recuperada de `signature`. La transacción puede ser enviada por cualquier cuenta; la que queda registrada en el contrato es la del firmante. Útil para delegar el pago del gas a un tercero.

La firma debe seguir el estándar Ethereum de mensajes firmados: el hash es tratado como una secuencia de 32 bytes a la que se le agrega el prefijo `\x19Ethereum Signed Message:\n32` antes de firmar. Ver la sección [Firma de mensajes en Ethereum](#firma-de-mensajes-en-ethereum).

Revierte con `"The hash is already stamped"` si el hash ya fue sellado, y con `"Invalid signature"` si la firma no corresponde a ninguna dirección válida.

#### `stamped(bytes32 hash)` → `(address signer, uint blockNumber)`

Retorna el firmante y el número de bloque del sello. Si el hash no fue registrado, retorna `(address(0), 0)`.

### Eventos

```solidity
event Stamped(bytes32 indexed hash, address indexed signer, uint blockNumber);
```

Emitido por `stamp` y `stampSigned` al registrar un sello exitosamente.

## Contrato StamperLib

Misma interfaz y comportamiento que Stamper, pero la lógica de verificación de firma vive en la biblioteca `SignatureLib` en lugar de estar incrustada en el contrato.

`SignatureLib` tiene dos funciones:

- `splitSignature` (`internal pure`): desempaqueta los 65 bytes de la firma en `v`, `r`, `s`. Al ser `internal`, solo es accesible dentro del bytecode de la biblioteca.
- `recoverSigner` (`public pure`): aplica el prefijo EIP-191 y llama a `ecrecover`. Al ser `public`, la biblioteca debe desplegarse como contrato independiente y cada llamada desde `StamperLib` se realiza mediante `DELEGATECALL`.

`StamperLib` requiere vincular la dirección de `SignatureLib` en el momento del despliegue. El costo de despliegue de la biblioteca es un gasto único que puede amortizarse si múltiples contratos la comparten. El costo de `stampSigned()` en tiempo de ejecución es mayor que en Stamper por el overhead del `DELEGATECALL` (~4800 gas).

Las funciones `stamp`, `stampSigned` y `stamped`, así como el evento `Stamped`, tienen la misma firma y los mismos errores que [Stamper](#contrato-stamper).

## Contrato StamperOZ

### Funciones

#### `stamp(bytes32 hash)`

Sella el hash. La dirección registrada es `msg.sender`.

Revierte con `HashAlreadyStamped(bytes32 hash)` si el hash ya fue sellado.

#### `stampSigned(bytes32 hash, bytes memory signature)`

Sella el hash con la dirección recuperada de `signature` usando `ECDSA.recover`. La transacción puede ser enviada por cualquier cuenta; la que queda registrada en el contrato es la del firmante.

Revierte con `HashAlreadyStamped(bytes32 hash)` si el hash ya fue sellado. Si la firma es inválida, `ECDSA.recover` revierte con uno de los siguientes custom errors de OpenZeppelin:

- `ECDSAInvalidSignature()` — firma que no corresponde a ninguna dirección válida.
- `ECDSAInvalidSignatureLength(uint256 length)` — longitud distinta de 65 bytes.
- `ECDSAInvalidSignatureS(bytes32 s)` — valor `s` en el rango alto (maleabilidad).

#### `stamped(bytes32 hash)` → `(address signer, uint blockNumber)`

Retorna el firmante y el número de bloque del sello. Si el hash no fue registrado, retorna `(address(0), 0)`.

### Eventos

```solidity
event Stamped(bytes32 indexed hash, address indexed signer, uint blockNumber);
```

Emitido por `stamp` y `stampSigned` al registrar un sello exitosamente.

## Requisitos

- Node.js 18 o superior
- npm

## Instalación

```bash
npm install
```

## Tests

```bash
npm test
```

## Despliegue

Iniciar un nodo local en una terminal:

```bash
npx hardhat node
```

Compilar y desplegar en otra terminal:

```bash
npm run deploy
```

Para usar un nodo o frase mnemónica distintos:

```bash
STAMPER_MNEMONIC="frase mnemónica" node scripts/deploy.js http://rpc-url:8545
```

El script imprime la dirección de cada contrato desplegado.

## Comparación de gas

```bash
npm run compare
```

No requiere un nodo externo. Despliega los tres contratos en la red in-process de Hardhat y muestra una tabla comparativa del gas consumido en cada operación, incluyendo las que revierten. Para StamperLib se muestra el costo de la biblioteca y del contrato por separado.

## Custom errors

### Qué son

Los custom errors son una forma de señalizar errores en Solidity introducida en la versión 0.8.4. Se declaran con la palabra clave `error` y se activan con `revert`:

```solidity
error HashAlreadyStamped(bytes32 hash);

if (stamped[hash].blockNumber != 0) revert HashAlreadyStamped(hash);
```

La alternativa clásica es `require` con un string:

```solidity
require(stamped[hash].blockNumber == 0, "The hash is already stamped");
```

### Ventajas

**Menor bytecode de despliegue.** Con `require`, el string completo se almacena en el bytecode del contrato. Un custom error solo ocupa 4 bytes en el bytecode (su selector), calculados en compilación.

**Parámetros estructurados.** Un custom error puede llevar datos concretos, no solo texto. `HashAlreadyStamped(hash)` devuelve el hash exacto que causó el conflicto; `"The hash is already stamped"` no incluye ningún dato.

**Menor payload de revert.** El payload de `Error(string)` codifica el string en ABI, lo que para mensajes cortos ocupa alrededor de 100 bytes. Un custom error con un parámetro `bytes32` ocupa 36 bytes (4 de selector + 32 de datos). La diferencia en gas de ejecución es pequeña (decenas de unidades), pero se acumula en contratos con muchas condiciones de error.

### Cómo se codifica un custom error

Cuando una transacción revierte con un custom error, el campo `returnData` del revert contiene:

```text
returnData = selector(4 bytes) + abi.encode(parámetros)
```

El selector son los primeros 4 bytes del keccak256 de la firma del error, igual que para las funciones:

```text
selector = keccak256("HashAlreadyStamped(bytes32)")[0..3]  →  0x3bc071bd
```

### Interpretar custom errors desde JavaScript

Con `ethers`, la forma más directa es usar la interfaz del contrato para decodificar el error:

```javascript
import { ethers } from "ethers";

try {
  await contract.stamp(hash);
} catch (e) {
  // e.data contiene el returnData del revert
  const decoded = contract.interface.parseError(e.data);
  if (decoded) {
    console.log("error:", decoded.name);       // "HashAlreadyStamped"
    console.log("args:", decoded.args);        // [ "0xabc..." ]
  }
}
```

Si el error proviene de una biblioteca importada (como `ECDSA`), la interfaz del contrato principal igualmente lo reconoce porque el compilador incluye los errores de las bibliotecas en el ABI generado.

Para verificar el tipo de error:

```javascript
if (decoded?.name === "HashAlreadyStamped") {
  const conflictingHash = decoded.args[0];
}
```

### Interpretar custom errors desde Python

Con `web3.py`, el ABI generado por Hardhat incluye los custom errors. Si se construye el contrato con ese ABI completo, `web3.py` puede decodificarlos:

```python
from web3 import Web3

w3 = Web3(Web3.HTTPProvider("http://127.0.0.1:8545"))
contract = w3.eth.contract(address=address, abi=abi)  # abi del artefacto de Hardhat

try:
    tx_hash = contract.functions.stamp(hash_bytes).transact()
    w3.eth.wait_for_transaction_receipt(tx_hash)
except Exception as e:
    # ContractCustomError tiene name y args si el ABI incluye el error
    print(type(e).__name__)  # ContractCustomError
    print(e)                 # HashAlreadyStamped
```

`web3.py` reconoce los errores cuya definición está en el ABI. Los errores de OpenZeppelin (`ECDSAInvalidSignature`, etc.) también están incluidos en el ABI generado por Hardhat, porque son parte del contrato compilado.

## Bibliotecas en Solidity

### La palabra clave `library`

Una biblioteca (`library`) es un tipo especial de contrato que no puede tener estado propio (sin variables de storage, sin `receive`, sin `fallback`). Su propósito es agrupar funciones reutilizables que otros contratos pueden importar.

```solidity
library ECDSA {
    function recover(bytes32 hash, bytes memory signature)
        internal pure returns (address) { ... }
}
```

La diferencia clave entre una biblioteca y un contrato auxiliar es la visibilidad de sus funciones:

- **`internal`**: el compilador copia el código de la función directamente al contrato que la usa (_inlining_). No existe un contrato de biblioteca separado en la blockchain; el bytecode queda embebido en el contrato importador.
- **`public` / `external`**: la función sí vive en un contrato desplegado de forma independiente. El contrato importador la llama mediante `DELEGATECALL`, lo que requiere desplegar la biblioteca por separado y vincular su dirección al compilar.

OpenZeppelin declara todas sus funciones de utilidad como `internal`, de modo que el compilador selecciona solo las que el contrato usa e incorpora su código al bytecode final. Las funciones no utilizadas no aparecen en el binario.

### Formas de importar

Solidity soporta la misma sintaxis de `import` que los módulos ES de JavaScript:

```solidity
// Importa todos los símbolos del archivo al espacio de nombres global
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";

// Importa símbolos específicos (forma recomendada: evita colisiones de nombres)
import { ECDSA } from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";

// Importa todo bajo un alias (útil si hay colisiones de nombres)
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol" as OZ;
// Uso: OZ.ECDSA.recover(...)
```

La forma con `{ }` es la más habitual porque hace explícito qué se usa y evita que nombres del archivo importado contaminen el espacio de nombres local.

### Dónde busca el compilador

El compilador resuelve las rutas de los imports siguiendo este orden:

**Rutas relativas** (`./` o `../`): se resuelven desde el directorio del archivo que contiene el import. Son las únicas rutas que el compilador maneja sin configuración adicional.

```solidity
import "./interfaces/IStamper.sol";   // mismo directorio
import "../shared/Errors.sol";        // directorio padre
```

**Rutas de paquete** (sin `./`, como `@openzeppelin/...`): el compilador no las resuelve por sí solo. Hardhat le pasa un mapa de _remappings_ que traduce prefijos de rutas a rutas absolutas en el sistema de archivos. Para paquetes npm, Hardhat construye ese mapa automáticamente leyendo `node_modules/`. La entrada

```solidity
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
```

se resuelve a

```text
node_modules/@openzeppelin/contracts/utils/cryptography/ECDSA.sol
```

Sin el paquete instalado (`npm install`), el compilador no encuentra el archivo y falla.

**Remappings explícitos**: en proyectos que no usan npm, o donde los paquetes están en ubicaciones no estándar, se pueden definir remappings manualmente en `hardhat.config.js`:

```javascript
solidity: {
  version: "0.8.24",
  settings: {
    remappings: ["@openzeppelin/=lib/openzeppelin-contracts/"],
  },
},
```

Esto permite trabajar con gestores de dependencias alternativos como [Foundry](https://book.getfoundry.sh/) (que usa `forge install` y el directorio `lib/`) sin npm.

## Firma de mensajes en Ethereum

### Transacciones vs. mensajes

Cuando un usuario autoriza una transacción (una transferencia de ETH, una llamada a un contrato), firma esa transacción con su clave privada. Esa firma es lo que prueba al nodo que el usuario autorizó la operación, y el envío de la transacción cuesta gas.

Antes de firmarla, la transacción se serializa como una lista de sus campos mediante RLP (_Recursive Length Prefix_), la codificación binaria estándar de Ethereum. Una transacción legacy, por ejemplo, contiene los campos `[nonce, gasPrice, gasLimit, to, value, data, v, r, s]`. RLP codifica listas con un byte de cabecera en el rango `0xC0`–`0xFF` seguido de la longitud y los elementos; el primer byte de cualquier transacción legacy serializada es siempre ≥ `0xC0`. Las transacciones de tipo EIP-2930 y EIP-1559 no usan RLP directamente para el envoltorio externo, sino que comienzan con un byte de tipo (`0x01` y `0x02` respectivamente) seguido de los campos serializados en RLP.

La firma de mensajes es diferente: permite a una cuenta demostrar que controla una clave privada _sin_ enviar ninguna transacción ni pagar gas. En `stampSigned`, esto se aprovecha para separar al firmante del que paga el gas: el dueño del documento firma el hash fuera de la blockchain, y cualquier tercero puede enviar esa firma al contrato.

### El prefijo estándar (EIP-191)

Si fuera posible firmar cualquier secuencia de bytes arbitraria, un atacante podría construir un mensaje que, interpretado como una transacción serializada, ejecute algo diferente de lo que el usuario creía estar firmando. Para evitar esto, [EIP-191](https://eips.ethereum.org/EIPS/eip-191) establece que los mensajes firmados deben llevar un prefijo antes de ser hasheados y firmados:

```text
\x19Ethereum Signed Message:\n<longitud en decimal>
```

El byte inicial `\x19` no puede aparecer como primer byte de ninguna transacción Ethereum válida: las transacciones legacy usan codificación RLP cuyo primer byte es siempre ≥ `0xC0`, y las transacciones de tipo EIP-1559 y EIP-2930 empiezan con `0x02` y `0x01`, respectivamente. El prefijo garantiza que una firma de mensaje nunca pueda confundirse con la autorización de una transacción.

El flujo completo es:

```text
mensaje_prefijado = "\x19Ethereum Signed Message:\n" + str(len(mensaje)) + mensaje
hash_a_firmar    = keccak256(mensaje_prefijado)
firma            = ECDSA_sign(hash_a_firmar, clave_privada)
```

### Estructura de la firma: v, r, s

Una firma ECDSA sobre la curva secp256k1 produce dos enteros de 256 bits, **r** y **s**.

Para firmar, el algoritmo genera un número aleatorio **k** (el nonce) y calcula el punto de la curva `R = k·G`, donde G es el punto generador. El valor **r** es simplemente la coordenada x de ese punto, reducida módulo el orden de la curva. El valor **s** se calcula a partir de r, el hash del mensaje y la clave privada.

Para recuperar la clave pública a partir de (r, s), hay que reconstruir el punto R: se busca el punto de la curva cuya coordenada x sea igual a r. El problema es que la ecuación de la curva,

```text
y² = x³ + 7  (mod p)
```

tiene **dos soluciones** para y dada una x: si (x, y) está en la curva, también lo está (x, −y). Ambos puntos tienen la misma coordenada x y por tanto el mismo r, pero llevan a claves públicas distintas —y por tanto a direcciones Ethereum distintas.

**v** resuelve esta ambigüedad: indica cuál de las dos soluciones de y corresponde al punto R original. En el contexto de mensajes firmados vale 27 o 28 (heredado de la convención de Bitcoin; 27 = recid 0, 28 = recid 1). Con ese dato, `ecrecover` puede reconstruir el punto R correcto y derivar la dirección del firmante sin necesidad de conocer su clave pública de antemano.

La firma se empaqueta en 65 bytes:

```text
firma[0..31]  = r  (32 bytes)
firma[32..63] = s  (32 bytes)
firma[64]     = v  (1 byte, valor 27 o 28)
```

### Firmar un mensaje

El mensaje que recibe `stampSigned` es el hash del documento: 32 bytes en crudo, no su representación hexadecimal como string.

**En JavaScript** con `ethers`:

```javascript
import { ethers } from "ethers";

// hash: string hexadecimal 0x... de 32 bytes (por ejemplo, ethers.keccak256(data))
// wallet: instancia de ethers.Wallet u otro Signer

// ethers.getBytes convierte el string 0x... a Uint8Array de 32 bytes.
// signMessage agrega el prefijo EIP-191 automáticamente antes de firmar.
const signature = await wallet.signMessage(ethers.getBytes(hash));

// signature: string 0x... de 65 bytes (132 caracteres con el prefijo):
//   0x + r (64 hex) + s (64 hex) + v (2 hex)
```

**En Python** con `eth-account`:

```python
from eth_account import Account
from eth_account.messages import encode_defunct

# hash: string hexadecimal 0x... de 32 bytes, o bytes de 32 elementos

# encode_defunct construye el mensaje prefijado según EIP-191.
signable = encode_defunct(hexstr=hash)       # desde string 0x...
# signable = encode_defunct(primitive=data)  # desde bytes

signed = account.sign_message(signable)

# signed.signature: HexBytes de 65 bytes
# signed.r, signed.s, signed.v: componentes individuales
signature = signed.signature
```

### Recuperar la dirección del firmante

Dada la firma y el mensaje original (sin prefijo), se puede recuperar la dirección sin conocer la clave pública.

**En Solidity** con el precompilado `ecrecover`:

`ecrecover` recibe el keccak256 del mensaje _ya prefijado_ (no el mensaje original) y los tres componentes de la firma. Devuelve la dirección del firmante, o `address(0)` si la firma es inválida.

```solidity
function recoverSigner(bytes32 hash, bytes memory sig)
    internal pure returns (address)
{
    require(sig.length == 65, "Invalid signature length");

    // Desempaquetar r, s, v desde los 65 bytes
    bytes32 r;
    bytes32 s;
    uint8 v;
    assembly {
        r := mload(add(sig, 32))          // bytes  1-32
        s := mload(add(sig, 64))          // bytes 33-64
        v := byte(0, mload(add(sig, 96))) // byte  65
    }

    // Reconstruir el hash prefijado tal como lo construyó quien firmó
    bytes32 prefixedHash = keccak256(
        abi.encodePacked("\x19Ethereum Signed Message:\n32", hash)
    );

    return ecrecover(prefixedHash, v, r, s);
}
```

**En JavaScript**:

```javascript
// verifyMessage reconstruye el prefijo internamente
const signer = ethers.verifyMessage(ethers.getBytes(hash), signature);
```

**En Python**:

```python
recovered = Account.recover_message(signable, signature=signed.signature)
```

### Maleabilidad de ECDSA

Dada una firma válida (r, s) para un mensaje, siempre existe una segunda firma (r, n−s) igualmente válida para el mismo mensaje y el mismo firmante, donde n es el orden de la curva. Esta propiedad se llama **maleabilidad**.

La razón está relacionada con las dos soluciones de y que vimos antes: si (r, s) usa el punto nonce R, la firma (r, n−s) usa el punto −R. Ambos tienen la misma coordenada x y por tanto el mismo r; y aunque el punto nonce cambia, la ecuación de verificación produce la misma clave pública Q en ambos casos. El valor de v se invierte (27 ↔ 28) para reflejar el cambio de punto.

En consecuencia, cualquier tercero que observe una firma puede derivar mecánicamente una segunda firma válida para el mismo mensaje sin conocer la clave privada.

#### Impacto en Stamper

`stampSigned` no se ve afectado en su corrección funcional: ambas variantes de la firma recuperan la misma dirección, y la segunda llamada simplemente revertirá porque el hash ya estará sellado. Pero el problema aparece si algún sistema externo usa los bytes de la firma como identificador — por ejemplo, para registrar qué firmas ya se han procesado. En ese caso, la variante maleada pasaría el filtro como una firma distinta aunque pruebe exactamente lo mismo.

Más en general, aceptar firmas maleables es una mala práctica: amplía la superficie de ataque de cualquier protocolo que razone sobre firmas como objetos, no solo como pruebas de autoría.

#### La solución de OpenZeppelin

`ECDSA.recover` de OpenZeppelin impone que s ≤ n/2 (rango bajo). Como s y n−s siempre están en mitades opuestas, exactamente una de las dos variantes de cualquier firma tiene s en el rango bajo. Aceptar solo esa variante hace que cada par (mensaje, firmante) tenga una única firma válida, eliminando la maleabilidad. Si s está en el rango alto, la función revierte con el custom error `ECDSAInvalidSignatureS`.

Esta restricción es la única diferencia de comportamiento observable entre Stamper y StamperOZ: ambos contratos aceptan las mismas firmas legítimas, pero StamperOZ rechaza además las variantes maleadas.
