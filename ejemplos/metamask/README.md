# Ejemplo de uso de Metamask

Este ejemplo implementa un sistema de sello de tiempo (*timestamping*) sobre Ethereum, compuesto por tres componentes independientes que se comunican entre sí:

* **Contrato inteligente** (`contracts/`): contrato Solidity `Stamper` desplegado con Hardhat 3.
* **API REST** (`api/`): servidor Python/Flask que actúa como intermediario entre los clientes web y el contrato.
* **Aplicaciones web** (`ui-ethers/` y `ui-web3/`): interfaces Vue 3 que permiten sellar y verificar archivos, tanto a través de la API como interactuando directamente con el contrato vía MetaMask.

Las aplicaciones `ui-ethers` y `ui-web3` son funcionalmente equivalentes; la primera usa la librería `ethers.js` y la segunda usa `web3.js`.

---

## Contrato inteligente: `Stamper.sol`

El contrato almacena un registro inmutable de hashes de archivos junto con la dirección del firmante y el número de bloque en que se registraron.

**Estructura de datos:**

```solidity
mapping(bytes32 => Stamped) public stamped;

struct Stamped {
    address signer;
    uint blockNumber;
}
```

**Funciones:**

| Función | Descripción |
| --- | --- |
| `stamp(bytes32 hash)` | Registra el hash con `msg.sender` como firmante. Falla si ya está sellado. |
| `stampFor(address signer, bytes32 hash)` | Registra el hash con una dirección arbitraria como firmante. Solo puede llamarla el propietario del contrato (`owner`). |
| `stamped(bytes32 hash)` | Devuelve `(signer, blockNumber)`. Si `blockNumber == 0`, el hash no está sellado. |

`stampFor` permite que el servidor de la API registre sellos en nombre de usuarios que firman fuera de la cadena (*off-chain*), sin necesidad de que el usuario pague gas.

---

## API REST: `apiserver.py`

Servidor Flask que se conecta con el contrato desplegado usando una cuenta propia (la del *deployer*). Actúa como intermediario para clientes que no tienen *wallet* o no quieren pagar gas directamente.

### Endpoints

#### `GET /stamped/<hash>`

Verifica si un hash está sellado en el contrato.

| Código | Cuerpo | Descripción |
| --- | --- | --- |
| 200 | `{"signer": "0x...", "blockNumber": N}` | Hash sellado |
| 404 | `{"message": "..."}` | Hash no sellado |
| 400 | `{"message": "..."}` | Formato de hash inválido |

#### `POST /stamp`

Sella un hash en el contrato. Soporta cuatro modos según los campos del cuerpo JSON:

| Campos | Modo | Firmante registrado |
| --- | --- | --- |
| `{"hash"}` | Anónimo | Cuenta del servidor |
| `{"hash", "signature"}` | EIP-191 | Dirección recuperada de la firma |
| `{"hash", "signature", "type": "EIP-191"}` | EIP-191 explícito | Dirección recuperada de la firma |
| `{"hash", "signature", "type": "EIP-712"}` | EIP-712 | Dirección recuperada de la firma |

| Código | Descripción |
| --- | --- |
| 201 | `{"transaction": "0x...", "blockNumber": N}` — sellado exitoso |
| 400 | Formato inválido (hash, firma, o combinación de campos) |
| 403 | `{"message": "...", "signer": "0x...", "blockNumber": N}` — hash ya sellado |

#### `GET /contract`

Devuelve la dirección del contrato y el `chainId` de la red.

```json
{"address": "0x...", "chainId": 31337}
```

### Modos de firma *off-chain*

Cuando se envía una `signature`, el servidor recupera la dirección del firmante y llama a `stampFor` en el contrato, registrando esa dirección como firmante sin que el usuario pague gas.

Incluir la dirección del contrato en el mensaje evita ataques de *replay* entre distintos despliegues del mismo contrato.

---

#### EIP-191 (`personal_sign`)

Se firma el mensaje binario `hash (32 bytes) || contractAddress (20 bytes)` = 52 bytes. La *wallet* agrega automáticamente el prefijo `\x19Ethereum Signed Message:\n52` antes de hashear y firmar.

**Python (`eth_account`)**

```python
from eth_account import Account
from eth_account.messages import encode_defunct

private_key = "0x..."
hash_value  = "0x" + "ab" * 32        # bytes32 como hex
contract    = "0x" + "cd" * 20        # dirección del contrato

# Firmar
msg_bytes = bytes.fromhex(hash_value[2:]) + bytes.fromhex(contract[2:])
message   = encode_defunct(primitive=msg_bytes)
signed    = Account.sign_message(message, private_key=private_key)
signature = "0x" + bytes(signed.signature).hex()

# Verificar (recuperar firmante)
recovered = Account.recover_message(message, signature=signed.signature)
assert recovered.lower() == Account.from_key(private_key).address.lower()
```

**JavaScript (`ethers` v6)**

```js
import { ethers } from "ethers"

const wallet   = new ethers.Wallet("0x...")   // o provider.getSigner()
const hashHex  = "0x" + "ab".repeat(32)
const contract = "0x" + "cd".repeat(20)

// Firmar — signMessage acepta Uint8Array y agrega el prefijo EIP-191
const msgBytes = ethers.getBytes(ethers.concat([hashHex, contract]))
const signature = await wallet.signMessage(msgBytes)

// Verificar (recuperar firmante)
const recovered = ethers.verifyMessage(msgBytes, signature)
console.assert(recovered.toLowerCase() === wallet.address.toLowerCase())
```

---

#### EIP-712 (`eth_signTypedData_v4`)

Se firma un struct tipado `Stamp { bytes32 hash }` dentro de un dominio que identifica el contrato. MetaMask muestra los campos de forma legible antes de que el usuario confirme.

El dominio usado en este ejemplo es:

```json
{
  "name": "Stamper",
  "version": "1",
  "chainId": 31337,
  "verifyingContract": "0x..."
}
```

**Python (`eth_account`)**

```python
from eth_account import Account
from eth_account.messages import encode_typed_data

private_key  = "0x..."
hash_value   = "0x" + "ab" * 32
contract     = "0x" + "cd" * 20
chain_id     = 31337

# Firmar
message = encode_typed_data(full_message={
    "domain": {
        "name": "Stamper",
        "version": "1",
        "chainId": chain_id,
        "verifyingContract": contract,
    },
    "types": {
        "EIP712Domain": [
            {"name": "name",             "type": "string"},
            {"name": "version",          "type": "string"},
            {"name": "chainId",          "type": "uint256"},
            {"name": "verifyingContract","type": "address"},
        ],
        "Stamp": [
            {"name": "hash", "type": "bytes32"},
        ],
    },
    "primaryType": "Stamp",
    "message": {"hash": bytes.fromhex(hash_value[2:])},
})
signed    = Account.sign_message(message, private_key=private_key)
signature = "0x" + bytes(signed.signature).hex()

# Verificar (recuperar firmante)
recovered = Account.recover_message(message, signature=signed.signature)
assert recovered.lower() == Account.from_key(private_key).address.lower()
```

**JavaScript (`ethers` v6)**

```js
import { ethers } from "ethers"

const wallet   = new ethers.Wallet("0x...")
const hashHex  = "0x" + "ab".repeat(32)
const contract = "0x" + "cd".repeat(20)
const chainId  = 31337n

const domain = {
    name: "Stamper",
    version: "1",
    chainId,
    verifyingContract: contract,
}
const types = {
    Stamp: [{ name: "hash", type: "bytes32" }],
}
const value = { hash: hashHex }

// Firmar
const signature = await wallet.signTypedData(domain, types, value)

// Verificar (recuperar firmante)
const recovered = ethers.verifyTypedData(domain, types, value, signature)
console.assert(recovered.toLowerCase() === wallet.address.toLowerCase())
```

---

## Aplicaciones web: `App.vue` + `Stamper.vue`

Ambas apps (`ui-ethers` y `ui-web3`) tienen la misma estructura:

### `App.vue` — gestión de conexión y estado global

* Al iniciar, consulta `GET /contract` para obtener la dirección del contrato desplegado.
* Detecta si MetaMask está instalado (`window.ethereum`). Si no está, el ícono de MetaMask no se muestra.
* Compara la dirección del contrato en la red activa de MetaMask con la que devuelve la API. Solo activa el contrato (`stamper`) si coinciden, evitando que el usuario opere en la red equivocada.
* El botón **Habilitar Ethereum** solicita acceso a las cuentas MetaMask (`eth_requestAccounts`).
* El ícono de MetaMask aparece en gris si no hay cuenta conectada.
* Escucha los eventos `accountsChanged` y `chainChanged` de MetaMask para actualizar el estado en tiempo real.

### `Stamper.vue` — sellado y verificación de archivos

Gestiona la selección de archivos, el cálculo de hashes SHA-256 y la interacción con el contrato/API.

**Flujo de datos:**

1. El usuario selecciona uno o más archivos.
2. Se calcula el hash SHA-256 de cada archivo en el navegador (`js-sha256`).
3. Los botones se habilitan para operar sobre los archivos.

**Botones disponibles (siempre):**

| Botón | Descripción |
| --- | --- |
| **Verificar** | Consulta `GET /stamped/<hash>` para cada archivo. Muestra ✓ (azul si propio, verde si ajeno) o ✗ rojo. |
| **Sellar** | Envía `POST /stamp` con el hash. El servidor registra el sello con su propia cuenta. |

**Botones adicionales (requieren MetaMask conectado):**

| Botón | Descripción |
| --- | --- |
| **Sellar con mi cuenta** | Llama directamente a `stamp(hash)` en el contrato. El usuario paga el gas y queda como firmante. |
| **Sellar con firma EIP-191** | Firma el mensaje `hash + contractAddress` con MetaMask (sin gas). Envía la firma al servidor, que llama `stampFor` registrando la dirección del usuario. |
| **Sellar con firma EIP-712** | Igual que EIP-191 pero usando datos tipados EIP-712. Proporciona una mejor experiencia en MetaMask (muestra los campos firmados de forma legible). |

**Indicadores visuales en la tabla:**

* `👍` azul: archivo sellado por la cuenta conectada.
* `👍` verde: archivo sellado por otra cuenta.
* `👎` rojo: archivo verificado pero no sellado.
* Sin ícono: estado desconocido (no verificado aún).

---

## Despliegue y ejecución

Los distintos componentes asumen la siguiente configuración por defecto:

| Componente | Puerto/URL |
| --- | --- |
| Nodo Hardhat | `http://localhost:8545` (chainId `31337`) |
| API Flask | `http://localhost:5000` |
| App web (ui-ethers) | `http://localhost:8080` |
| App web (ui-web3) | `http://localhost:8080` |

> Si se ejecutan ambas aplicaciones web simultáneamente, cambiar el puerto de una de ellas en `vite.config.js`.

### 1. Despliegue del contrato

```bash
cd contracts && npm install
```

En una terminal separada, lanzar un nodo local:

```bash
npx hardhat node
```

Compilar y desplegar el contrato (desde el directorio `contracts`):

```bash
npm run deploy
```

Esto genera `contracts/deployments/Stamper.json` con la ABI y la dirección del contrato desplegado.

### 2. Despliegue de la API

Desde el directorio `api/`:

```bash
pip install -r requirements.txt
python3 apiserver.py --mnemonic-file mnemonic
```

El archivo `mnemonic` contiene la frase semilla estándar de Hardhat:
`test test test test test test test test test test test junk`

Para usar otra frase semilla:

```bash
python3 apiserver.py  # pide la frase por consola
```

### 3. Despliegue de la aplicación web

Desde el directorio `ui-ethers/` o `ui-web3/`:

```bash
npm install
npm run dev
```

### 4. Conexión con MetaMask

1. Abrir MetaMask → *Agregar red manualmente*:
   * **URL RPC**: `http://localhost:8545`
   * **Chain ID**: `31337`
   * **Símbolo**: `ETH`
2. Importar una cuenta usando la frase semilla:
   `test test test test test test test test test test test junk`

---

## Pruebas de la API

Los tests cubren todos los endpoints y modos de firma. Requieren que la API esté corriendo:

```bash
cd api
pytest test_apiserver.py -v
```

**Tests incluidos:**

| Test | Descripción |
| --- | --- |
| `test_invalid_mimetype` | `POST /stamp` sin `Content-Type: application/json` → 400 |
| `test_stamped_invalid_hash` | `GET /stamped/<hash>` con hash malformado → 400 |
| `test_stamped_unstamped_hash` | `GET /stamped/<hash>` con hash no sellado → 404 |
| `test_stamp` | Sella un hash, verifica, intenta sellar de nuevo → 201 + 200 + 403 |
| `test_stamp_eip191` | Sella con firma EIP-191; verifica que el signer sea el firmante |
| `test_stamp_eip191_explicit_type` | Igual con `type: "EIP-191"` explícito |
| `test_stamp_eip712` | Sella con firma EIP-712; verifica que el signer sea el firmante |
| `test_stamp_type_without_signature` | `type` sin `signature` → 400 |
| `test_stamp_invalid_type` | `type` con valor inválido → 400 |
| `test_stamp_invalid_signature_format` | Firma con longitud incorrecta → 400 |
