# Transferencias hacia y desde contratos

## El contrato `Bank`

El contrato `Bank` modela un banco en el que es posible depositar, retirar y transferir fondos. Lo utilizaremos para ilustrar cómo se pueden realizar transferencias hacia y desde contratos, así como para introducir características de Solidity que no hemos utilizado hasta el momento.

### Representación del estado

```solidity
  struct Account {
      bool active;
      uint balance;
  }

  enum Status{Open, Closed}

  mapping (address => Account) public accounts;
  address public manager;
  Status public status;
```

La estructura `Account` modela una cuenta bancaria. Cada cuenta tiene un balance y un estado que indica si está activa o no. El estado inicial de una cuenta es `active = false` y `balance = 0`, y se activa al hacer el primer depósito. Las cuentas están almacenadas en el _mapping_ `accounts` que mapea direcciones a cuentas.

El contrato tiene un único administrador, que es el que crea el contrato.

El contrato tiene un estado que indica si está abierto o cerrado. El estado inicial es `Open`, y se cierra al invocar la función `close`. Representamos el estado mediante un `enum`.

### Eventos

```solidity
event ContractCreated(address manager);
event Deposit(address account, uint amount);
event Withdraw(address account, uint amount);
event Transfer(address from, address to, uint amount);
event ContractTerminated(address recipient, uint amount);
```

Un evento en Solidity es una abstracción sobre el mecanismo de logs de EVM. Un evento se declara con la palabra clave `event` y tiene un nombre y una lista de parámetros. Los eventos se utilizan para notificar a los clientes de los cambios en el estado del contrato. En este caso, los eventos se utilizan para notificar a los clientes de las operaciones bancarias que se realizan en el contrato.

### Errores

```solidity
error InsufficientFunds(uint requested, uint available);
```

Un _error_ permite asignar un nombre a un tipo de falla, y agregarle datos adicionales. En este caso, el error `InsufficientFunds` se utiliza para indicar que no hay fondos suficientes para realizar una operación bancaria. El error tiene dos parámetros: `requested` y `available`, que indican la cantidad de fondos solicitada y la cantidad de fondos disponibles, respectivamente.

### Modificadores de función

```solidity
modifier onlyManager() {
    require(msg.sender == manager, "only for managers");
    _;
}
```

Un _modificador de función_ es una función que se ejecuta para alterar el comportamiento de la función a la que se aplica. En este caso, el modificador `onlyManager` se utiliza para restringir el acceso a las funciones que solo pueden ser invocadas por el administrador del contrato.

Un modificador puede recibir argumentos. En el siguiente ejemplo, el modificador `enoughFunds` recibe un argumento `amount` que indica la cantidad de fondos que se requieren para realizar la operación bancaria.

```solidity
modifier enoughFunds(uint amount){
    if (amount > accounts[msg.sender].balance) {
        revert InsufficientFunds({
            requested: amount,
            available: accounts[msg.sender].balance
        });
    }
    _;
}
```

En este caso, si la cantidad de fondos disponibles es menor que la cantidad de fondos requerida, el modificador lanza el error `InsufficientFunds` y la ejecución de la función se interrumpe. Si la cantidad de fondos disponibles es mayor o igual que la cantidad de fondos requerida, el modificador no hace nada y la función se ejecuta en el lugar donde se encuentra la expresión `_`.

### Constructor

El constructor simplemente designa como administrador del contrato a la dirección que crea el contrato, y emite el evento `ContractCreated`.

```solidity
    constructor() {
        manager = msg.sender;
        emit ContractCreated(manager);
    }
```

### Depósito

La función `deposit` permite depositar fondos en una cuenta bancaria. Si la cuenta no está activa, la activa. Si la cuenta ya está activa, simplemente incrementa el balance de la cuenta. La función `deposit` es un ejemplo de una función que no tiene modificador de función, por lo que puede ser invocada por cualquier cliente.

Podemos ver que la función tiene el modificador `payable`. Esto se requiere para que la función pueda recibir fondos. Si la función no tiene el modificador `payable`, no se puede invocar con una transacción que incluya fondos.

Al finalizar la ejecución de la función, se emite el evento `Deposit`.

```solidity
function deposit() public payable {
    Account storage account = accounts[msg.sender];
    account.active = true;
    account.balance += msg.value;
    emit Deposit(msg.sender, msg.value);
}
```

### Retiro

La función `withdraw` permite retirar fondos de una cuenta bancaria. Tiene dos modificadores de función: `enoughFunds` y `nonZero`. El modificador `enoughFunds` se utiliza para verificar que la cuenta tenga fondos suficientes para realizar el retiro. El modificador `nonZero` se utiliza para verificar que la cantidad de fondos a retirar sea mayor que cero.

La primer línea de la función es un `assert` que verifica que el balance de la cuenta sea menor o igual que el balance del contrato. Esto no debería ocurrir nunca, y su ocurrencia indicaría un error de programación. El `assert` se utiliza para verificar exactamente eso. Si la condición del `assert` se cumple, la ejecución del contrato se interrumpe y se lanza un error.

La función actualiza el balance de la cuenta y realiza la transferencia de fondos. Al finalizar la ejecución de la función, se emite el evento `Withdraw`.

La transferencia se realiza mediante la función `call` del tipo `address`. A diferencia de la función `transfer`, que tiene un límite fijo de 2300 gas y ha sido declarada obsoleta, `call` no impone ese límite y es la práctica recomendada actualmente. Devuelve un valor booleano que indica si la transferencia fue exitosa, por lo que debemos verificarlo explícitamente con `require`. Para poder invocarla sobre una dirección, debemos convertirla a `address payable` mediante la función `payable`.

El orden de las operaciones respeta el patrón **Checks-Effects-Interactions (CEI)**: primero se verifican las condiciones (los modificadores), luego se actualiza el estado (`balance -= amount`), y finalmente se realiza la interacción externa (`call`). Esto previene ataques de re-entrada.

```solidity
function withdraw(uint amount) public enoughFunds(amount) nonZero(amount) {
    assert(accounts[msg.sender].balance <= address(this).balance);
    accounts[msg.sender].balance -= amount;
    (bool ok, ) = payable(msg.sender).call{value: amount}("");
    require(ok, "Transfer failed.");
    emit Withdraw(msg.sender, amount);
}
```

El contrato `BankDeprecated` es una versión anterior que usa `transfer` en lugar de `call`. Se mantiene como referencia para mostrar la evolución de las buenas prácticas.

### Transferencia

La función `transfer` permite transferir fondos de una cuenta bancaria a otra. Tiene tres modificadores de función: `enoughFunds`, `activeAccount` y `nonZero`. El modificador `enoughFunds` se utiliza para verificar que la cuenta tenga fondos suficientes para realizar la transferencia. El modificador `activeAccount` verifica que la cuenta de destino esté activa. El modificador `nonZero` se utiliza para verificar que la cantidad de fondos a transferir sea mayor que cero.

```solidity
function transfer(
    address dest, 
    uint amount
) 
    public 
    enoughFunds(amount) 
    activeAccount(dest) 
    nonZero(amount) 
{
    accounts[dest].balance += amount;
    accounts[msg.sender].balance -= amount;
    emit Transfer(msg.sender, dest, amount);
}
```

La función simplemente decrementa el balance de la cuenta de origen y incrementa el balance de la cuenta de destino. Al finalizar la ejecución de la función, se emite el evento `Transfer`.

### La función `balance`

La función `balance` permite consultar el balance de una cuenta bancaria. Tiene el modificador `view`, que indica que la función no modifica el estado del contrato.

```solidity
function balance(address addr) public view returns (uint) {
    return accounts[addr].balance;
}
```

### Terminación del contrato

La función `close` permite terminar el contrato. Tiene el modificador `onlyManager`, que indica que la función solo puede ser invocada por el administrador del contrato. Sólo puede invocarse si el banco todavía está abierto.

```solidity
function close() public bankIsOpen onlyManager {
    uint amount = address(this).balance;
    (bool ok, ) = payable(manager).call{value: amount}("");
    require(ok, "Transfer failed.");
    status = Status.Closed;
    emit ContractTerminated(manager, amount);
}
```

La función transfiere todos los fondos al administrador, luego cambia el estado a `Closed` y emite el evento `ContractTerminated`. El estado se actualiza después de la transferencia porque en caso de fallo el `require` revierte la transacción completa, lo que permitiría volver a intentar `close()`. Dado que solo puede invocarlo el administrador (`onlyManager`) y al ejecutarse el saldo queda en cero, no hay riesgo de re-entrada.

El contrato `BankDeprecated` usa `transfer` para esta operación y se mantiene como referencia de la práctica anterior.

## Interacción con el contrato `Bank`

Veamos un ejemplo de interacción con el contrato `Bank` desde la consola creada al invocar `hardhat console`.

Primero lanzamos un nodo:

```console
$ npx hardhat node
Started HTTP and WebSocket JSON-RPC server at http://127.0.0.1:8545/

Accounts
========

WARNING: These accounts, and their private keys, are publicly known.
Any funds sent to them on Mainnet or any other live network WILL BE LOST.

Account #0: 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 (10000 ETH)
Private Key: 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80

Account #1: 0x70997970C51812dc3A010C7d01b50e0d17dc79C8 (10000 ETH)
Private Key: 0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d

Account #2: 0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC (10000 ETH)
Private Key: 0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a

Account #3: 0x90F79bf6EB2c4f870365E785982E1f101E93b906 (10000 ETH)
Private Key: 0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6

Account #4: 0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65 (10000 ETH)
Private Key: 0x47e179ec197488593b187f80a00eb0da91f1b9d0b13f8733639f19c30a34926a

Account #5: 0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc (10000 ETH)
Private Key: 0x8b3a350cf5c34c9194ca85829a2df0ec3153be0318b5e2d3348e872092edffba

Account #6: 0x976EA74026E726554dB657fA54763abd0C3a0aa9 (10000 ETH)
Private Key: 0x92db14e403b83dfe3df233f83dfa3a0d7096f21ca9b0d6d6b8d88b2b4ec1564e

Account #7: 0x14dC79964da2C08b23698B3D3cc7Ca32193d9955 (10000 ETH)
Private Key: 0x4bbbf85ce3377467afe5d46f804f221813b2bb87f24d81f60f1fcdbf7cbf4356

Account #8: 0x23618e81E3f5cdF7f54C3d65f7FBc0aBf5B21E8f (10000 ETH)
Private Key: 0xdbda1821b80551c9d65939329250298aa3472ba22feea921c0cf5d620ea67b97

Account #9: 0xa0Ee7A142d267C1f36714E4a8F75612F20a79720 (10000 ETH)
Private Key: 0x2a871d0798f97d79848a013d4936a73bf4cc922c825d33c1cf7073dff6d409c6

Account #10: 0xBcd4042DE499D14e55001CcbB24a551F3b954096 (10000 ETH)
Private Key: 0xf214f2b2cd398c806f84e317254e0f0b801d0643303237d97a22a48e01628897

Account #11: 0x71bE63f3384f5fb98995898A86B02Fb2426c5788 (10000 ETH)
Private Key: 0x701b615bbdfb9de65240bc28bd21bbc0d996645a3dd57e7b12bc2bdf6f192c82

Account #12: 0xFABB0ac9d68B0B445fB7357272Ff202C5651694a (10000 ETH)
Private Key: 0xa267530f49f8280200edf313ee7af6b827f2a8bce2897751d06a843f644967b1

Account #13: 0x1CBd3b2770909D4e10f157cABC84C7264073C9Ec (10000 ETH)
Private Key: 0x47c99abed3324a2707c28affff1267e45918ec8c3f20b8aa892e8b065d2942dd

Account #14: 0xdF3e18d64BC6A983f673Ab319CCaE4f1a57C7097 (10000 ETH)
Private Key: 0xc526ee95bf44d8fc405a158bb884d9d1238d99f0612e9f33d006bb0789009aaa

Account #15: 0xcd3B766CCDd6AE721141F452C550Ca635964ce71 (10000 ETH)
Private Key: 0x8166f546bab6da521a8369cab06c5d2b9e46670292d85c875ee9ec20e84ffb61

Account #16: 0x2546BcD3c84621e976D8185a91A922aE77ECEc30 (10000 ETH)
Private Key: 0xea6c44ac03bff858b476bba40716402b03e41b8e97e276d1baec7c37d42484a0

Account #17: 0xbDA5747bFD65F08deb54cb465eB87D40e51B197E (10000 ETH)
Private Key: 0x689af8efa8c651a91ad287602527f3af2fe9f6501a7ac4b061667b5a93e037fd

Account #18: 0xdD2FD4581271e230360230F9337D5c0430Bf44C0 (10000 ETH)
Private Key: 0xde9be858da4a475276426320d5e9262ecfc3ba460bfac56360bfa6c4c28b4ee0

Account #19: 0x8626f6940E2eb28930eFb4CeF49B2d1F2C9C1199 (10000 ETH)
Private Key: 0xdf57089febbacf7ba0bc227dafbffa9fc08a93fdc68e1e42411a14efcf23656e

WARNING: These accounts, and their private keys, are publicly known.
Any funds sent to them on Mainnet or any other live network WILL BE LOST.
````

Luego desplegamos los contratos `Bank` y `Client`:

```console
$ npx hardhat ignition deploy ignition/modules/Bank.js --network localhost
Hardhat Ignition 🚀

Deploying [ BankModule ]

Batch #1
  Executed BankModule#Bank

[ BankModule ] successfully deployed 🚀

Deployed Addresses

BankModule#Bank - 0x5FbDB2315678afecb367f032d93F642f64180aa3
$ npx hardhat ignition deploy ignition/modules/Client.js --network localhost
Hardhat Ignition 🚀

Resuming existing deployment from ./ignition/deployments/chain-31337

Deploying [ ClientModule ]

Warning - previously executed futures are not in the module:
 - BankModule#Bank

Batch #1
  Executed ClientModule#Client

[ ClientModule ] successfully deployed 🚀

Deployed Addresses

BankModule#Bank - 0x5FbDB2315678afecb367f032d93F642f64180aa3
ClientModule#Client - 0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512
```

A continuación conectamos una consola a la red donde están ambos contratos desplegados:

```console
$ npx hardhat console --network localhost
Welcome to Node.js v24.1.0.
Type ".help" for more information.
> 
```

Podemos utilizar las direcciones que se mostraron en pantalla al realizar el despliegue:

```javascript
> const bankAddress = "0x5FbDB2315678afecb367f032d93F642f64180aa3"
undefined
> const clientAddress = "0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512"
undefined
```

O podemos extraerlas de la información de despliegue producida por `ignition`:

```javascript
> let deployed_addresses = JSON.parse(fs.readFileSync("ignition/deployments/chain-31337/deployed_addresses.json"))
undefined
> const bankAddress = deployed_addresses["BankModule#Bank"]
undefined
> const clientAddress = deployed_addresses["ClientModule#Client"]
undefined
```

A partir de sus direcciones, podemos obtener instancias de ambos contratos:

```javascript
> let bank = await ethers.getContractAt("Bank", bankAddress)
undefined
> let client = await ethers.getContractAt("Client", clientAddress)
undefined
```

Vemos que el banco no tiene `ether`:

```javascript
> await ethers.provider.getBalance(bankAddress)
0n
```

Depositamos 100.000 wei desde `accounts[0]`:

```javascript
> tx = await bank.connect(accounts[0]).deposit({ value: 100_000n })
ContractTransactionResponse {
  provider: HardhatEthersProvider {
    _hardhatProvider: LazyInitializationProviderAdapter {
      _providerFactory: [AsyncFunction (anonymous)],
      _emitter: [EventEmitter],
      _initializingPromise: [Promise],
      provider: [BackwardsCompatibilityProviderAdapter]
    },
    _networkName: 'localhost',
    _blockListeners: [],
    _transactionHashListeners: Map(0) {},
    _eventListeners: []
  },
  blockNumber: 6,
  blockHash: '0xf862fbb37465999e88f9fe5f62a217ca3d3a9339f901e6c7f26140ff821976be',
  index: undefined,
  hash: '0x9a3a2479b988a6b506c9ab9bf48775677c5c0f57304a608d3e84f470a1d03d6b',
  type: 2,
  to: '0x5FbDB2315678afecb367f032d93F642f64180aa3',
  from: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
  nonce: 5,
  gasLimit: 30000000n,
  gasPrice: 1456064493n,
  maxPriorityFeePerGas: 1000000000n,
  maxFeePerGas: 1577206623n,
  maxFeePerBlobGas: null,
  data: '0xd0e30db0',
  value: 100000n,
  chainId: 31337n,
  signature: Signature { r: "0xe11c011b8afbc491e9425e23ee6969afc9369f9340d6f4ac434c935510dfe8ae", s: "0x2b07db5f1576b99ff6f4ed55155a76d41709a35f6d53f28169e5fb21e1c9db47", yParity: 1, networkV: null },
  accessList: [],
  blobVersionedHashes: null,
  authorizationList: null
}
```

Vemos que el balance de `bank` es 100.000 wei:

```javascript
> await ethers.provider.getBalance(bankAddress)
100000n
```

Vemos que para `bank`, el balance de `accounts[0]` es 100.000 wei:

```javascript
> await bank.balance(accounts[0])
100000n
```

Retiramos 50.000 wei desde `accounts[0]`:

```javascript
> tx = await bank.connect(accounts[0]).withdraw(50_000n)
ContractTransactionResponse {
  provider: HardhatEthersProvider {
    _hardhatProvider: LazyInitializationProviderAdapter {
      _providerFactory: [AsyncFunction (anonymous)],
      _emitter: [EventEmitter],
      _initializingPromise: [Promise],
      provider: [BackwardsCompatibilityProviderAdapter]
    },
    _networkName: 'localhost',
    _blockListeners: [],
    _transactionHashListeners: Map(0) {},
    _eventListeners: []
  },
  blockNumber: 7,
  blockHash: '0xaa13942567f721d57fb9aafa31d6a2844d75576a0ba93cea6fcdb63176528a33',
  index: undefined,
  hash: '0xb0c7754c57f828d03e85f32f0d1d50143cf699128af53520cf1674e487d373d2',
  type: 2,
  to: '0x5FbDB2315678afecb367f032d93F642f64180aa3',
  from: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
  nonce: 6,
  gasLimit: 30000000n,
  gasPrice: 1399245626n,
  maxPriorityFeePerGas: 1000000000n,
  maxFeePerGas: 1505295245n,
  maxFeePerBlobGas: null,
  data: '0x2e1a7d4d000000000000000000000000000000000000000000000000000000000000c350',
  value: 0n,
  chainId: 31337n,
  signature: Signature { r: "0x8d213e1a28d92cae2c38013b9d3faaff5ea049f140c6261d96abcaeb0c0500c3", s: "0x6d26cae4a27a73682db7bfb4ee4afe1bc2e922ab1817e985217ad3b95c417b7b", yParity: 0, networkV: null },
  accessList: [],
  blobVersionedHashes: null,
  authorizationList: null
}
```

Veamos el resultado de la transacción reflejado en los saldos:

```javascript
> await ethers.provider.getBalance(bankAddress)
50000n
> await bank.balance(accounts[0])
50000n
```

Veamos un ejemplo de transferencia de fondos entre dos cuentas:

```javascript
> await bank.connect(accounts[0]).transfer(accounts[1],50_000n)
Uncaught:
ProviderError: Error: VM Exception while processing transaction: reverted with reason string 'inactive account'
    at HttpProvider.request (/Users/miguel/repos/bitbucket.org/blockchain-iua/blockchain/ejemplos/Bank/node_modules/hardhat/src/internal/core/providers/http.ts:116:21)
    at processTicksAndRejections (node:internal/process/task_queues:105:5)
    at HardhatEthersSigner.sendTransaction (/Users/miguel/repos/bitbucket.org/blockchain-iua/blockchain/ejemplos/Bank/node_modules/@nomicfoundation/hardhat-ethers/src/signers.ts:181:18)
    at send (/Users/miguel/repos/bitbucket.org/blockchain-iua/blockchain/ejemplos/Bank/node_modules/ethers/src.ts/contract/contract.ts:313:20)
    at Proxy.transfer (/Users/miguel/repos/bitbucket.org/blockchain-iua/blockchain/ejemplos/Bank/node_modules/ethers/src.ts/contract/contract.ts:352:16)
    at REPL490:1:33
    at node:repl:644:29
```

Inicialmente intentamos de transferir desde `accounts[0]` a `accounts[1]` 50.000, pero la transferencia fallo porque `accounts[1]` no estaba activa (el contrato requiere que para recibir una transferencia una cuenta debe estar activa):

```javascript
> let status = await bank.accounts(accounts[1])
undefined
> status.active
false
```

Podemos activar `accounts[1]` haciendo un depósito (que incluso puede ser con un valor cero, porque eso no está prohibido).

```javascript
> await bank.connect(accounts[1]).deposit()
ContractTransactionResponse {
  provider: HardhatEthersProvider {
    _hardhatProvider: LazyInitializationProviderAdapter {
      _providerFactory: [AsyncFunction (anonymous)],
      _emitter: [EventEmitter],
      _initializingPromise: [Promise],
      provider: [BackwardsCompatibilityProviderAdapter]
    },
    _networkName: 'localhost',
    _blockListeners: [],
    _transactionHashListeners: Map(0) {},
    _eventListeners: []
  },
  blockNumber: 9,
  blockHash: '0x11c2e7fc09b845d0f46d45b133eeb0eae16762769c9207a124ea1981e96518c4',
  index: undefined,
  hash: '0x29938a5d572cf168e6e13a7089040e3390d1aa078f94697ba023df3bdb044cd5',
  type: 2,
  to: '0x5FbDB2315678afecb367f032d93F642f64180aa3',
  from: '0x70997970C51812dc3A010C7d01b50e0d17dc79C8',
  nonce: 0,
  gasLimit: 30000000n,
  gasPrice: 1305868822n,
  maxPriorityFeePerGas: 1000000000n,
  maxFeePerGas: 1387115227n,
  maxFeePerBlobGas: null,
  data: '0xd0e30db0',
  value: 0n,
  chainId: 31337n,
  signature: Signature { r: "0x9adcff748169719081ece92d99bbc31f7e5626c3c82b550ad470d71886b23375", s: "0x1ebb6a6ce3a306b98c7669c51160aa68644ec96b401b6eb6aae042cd12943ed7", yParity: 1, networkV: null },
  accessList: [],
  blobVersionedHashes: null,
  authorizationList: null
}
> status = await bank.accounts(accounts[1])
Result(2) [ true, 0n ]
> status.active
true
```

Ahora la transferencia debería funcionar:

```javascript
> await bank.connect(accounts[0]).transfer(accounts[1],50_000n)
ContractTransactionResponse {
  provider: HardhatEthersProvider {
    _hardhatProvider: LazyInitializationProviderAdapter {
      _providerFactory: [AsyncFunction (anonymous)],
      _emitter: [EventEmitter],
      _initializingPromise: [Promise],
      provider: [BackwardsCompatibilityProviderAdapter]
    },
    _networkName: 'localhost',
    _blockListeners: [],
    _transactionHashListeners: Map(0) {},
    _eventListeners: []
  },
  blockNumber: 10,
  blockHash: '0x055413ea9e6680c67a140092d6897d6dd7b07c390dff66c60521f5f0c2431569',
  index: undefined,
  hash: '0xb5b26ec90c8cc0db88f616c51a4d64785c3d5562791ea4ab5765e4ee31122eac',
  type: 2,
  to: '0x5FbDB2315678afecb367f032d93F642f64180aa3',
  from: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
  nonce: 8,
  gasLimit: 30000000n,
  gasPrice: 1267762107n,
  maxPriorityFeePerGas: 1000000000n,
  maxFeePerGas: 1338886416n,
  maxFeePerBlobGas: null,
  data: '0xa9059cbb00000000000000000000000070997970c51812dc3a010c7d01b50e0d17dc79c8000000000000000000000000000000000000000000000000000000000000c350',
  value: 0n,
  chainId: 31337n,
  signature: Signature { r: "0xf332706e6ef291f587d57e2d7c09392fc633c3a48da1916ea60d6ff50a32fd4b", s: "0x6aea2ff34959a39c016f4a51a465ca0e309c9cb73386a23231a36a7e78973041", yParity: 0, networkV: null },
  accessList: [],
  blobVersionedHashes: null,
  authorizationList: null
}
> await ethers.provider.getBalance(bankAddress)
50000n
> await bank.balance(accounts[0])
0n
> await bank.balance(accounts[1])
50000n
```

Ahora la transferencia fue exitosa, y podemos comprobar que `accounts[0]` tiene 0 y `accounts[1]` tiene 50.000.

## El contrato `Client`

El contrato `Client` modela un cliente del banco, que puede depositar, retirar y transferir fondos. Para poder interactuar con contrato `Bank` se incluye el contrato `Bank` en el archivo `Client.sol`.

```solidity
import "./Bank.sol";
```

Esto nos permite referenciar el contrato `Bank` en el contrato `Client`, siempre y cuando conozcamos la dirección en la que el primero está desplegado.

Las funciones `deposit`, `withdraw` y `transfer` reciben como primer argumento la dirección en la que está desplegado el contrato `Bank`, y luego invocan las funciones correspondientes de dicho contrato.

```solidity
function deposit(address addr) public payable {
    Bank(addr).deposit{value: msg.value}();
    emit ClientDeposit(addr, msg.value);
}

function withdraw(address addr, uint amount) public onlyClient {
    Bank(addr).withdraw(amount);
    emit ClientWithdraw(addr, amount);
}

function transfer(address addr, address to, uint amount) public onlyClient{
    Bank(addr).transfer(to,amount);
    emit ClientTransfer(addr, address(this), to, amount);
}
```

Cuando se invoca la función `deposit` del contrato `Client`, se invoca la función `deposit` del contrato `Bank` que está desplegado en la dirección `addr`. La función `deposit` del contrato `Client` no tiene modificador de función, por lo que puede ser invocada por cualquier cliente. El depósito en el banco quedará registrado con la dirección del contrato `Client` como la dirección del cliente. La sintaxis `{value: msg.value}` es una forma de pasar el valor de la transacción a la función `deposit` del contrato `Bank`.

En el caso de la función `withdraw`, se invoca la función `withdraw` del contrato `Bank` que está desplegado en la dirección `addr`. La función `withdraw` del contrato `Client` tiene el modificador `onlyClient`, por lo que solo puede ser invocada por el cliente que desplegó el contrato `Client`. El retiro del banco quedará registrado con la dirección del contrato `Client` como la dirección del cliente.

Ahora bien, esto implica que `Bank(addr)` realizará una transferencia a la dirección del contrato `Client`. Para que esto sea posible, el contrato `Client` debe tener una función `receive` que acepte la transferencia. Si no se define una función `receive`, la transferencia será rechazada. Obsérvese que `receive` no es una función de Solidity, sino que es una función especial que se invoca cuando se realiza una transferencia a un contrato.

```solidity
receive() external payable {
    emit ClientTransferReceived(msg.sender, msg.value);
}
```

`receive` podría estar vacía, pero en este caso se incluye un evento para registrar la transferencia.

La función `returnFunds` del contrato `Client` es una función auxiliar que permite recuperar los fondos que se hayan transferido al contrato `Client`. La función `returnFunds` es invocada por el cliente que desplegó el contrato `Client`.

```solidity
function returnFunds() public onlyClient {
    uint amount = address(this).balance;
    (bool ok, ) = payable(msg.sender).call{value: amount}("");
    require(ok, "Transfer failed.");
    emit ClientFundsReturned(msg.sender, amount);
}
```

### Interacción con el contrato `Client`

Veamos la interacción entre el cliente y el banco.

```javascript
> tx = await client.connect(accounts[0]).deposit(bankAddress, { value: 100_000n })
ContractTransactionResponse {
  provider: HardhatEthersProvider {
    _hardhatProvider: LazyInitializationProviderAdapter {
      _providerFactory: [AsyncFunction (anonymous)],
      _emitter: [EventEmitter],
      _initializingPromise: [Promise],
      provider: [BackwardsCompatibilityProviderAdapter]
    },
    _networkName: 'localhost',
    _blockListeners: [],
    _transactionHashListeners: Map(0) {},
    _eventListeners: []
  },
  blockNumber: 16,
  blockHash: '0x60355635bd676d14de7284dc14dbed156626009f3fa49ad5aa51c7866542e0b7',
  index: undefined,
  hash: '0xe3cac35ba4d1f77643260d0adba9b4318abaca6b15493399229e7987601d1747',
  type: 2,
  to: '0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512',
  from: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
  nonce: 14,
  gasLimit: 30000000n,
  gasPrice: 1120530125n,
  maxPriorityFeePerGas: 1000000000n,
  maxFeePerGas: 1152545939n,
  maxFeePerBlobGas: null,
  data: '0xf340fa010000000000000000000000005fbdb2315678afecb367f032d93f642f64180aa3',
  value: 100000n,
  chainId: 31337n,
  signature: Signature { r: "0xd6252997922d6aa6f1540fa5edea83bea9a19be15e594e35e8863d8f0c5ab690", s: "0x1dd428b00ce02986641d0cbad12307103005c257a2127f4f0fc7a31095c0a113", yParity: 1, networkV: null },
  accessList: [],
  blobVersionedHashes: null,
  authorizationList: null
}
> receipt = await tx.wait()
ContractTransactionReceipt {
  provider: HardhatEthersProvider {
    _hardhatProvider: LazyInitializationProviderAdapter {
      _providerFactory: [AsyncFunction (anonymous)],
      _emitter: [EventEmitter],
      _initializingPromise: [Promise],
      provider: [BackwardsCompatibilityProviderAdapter]
    },
    _networkName: 'localhost',
    _blockListeners: [],
    _transactionHashListeners: Map(0) {},
    _eventListeners: []
  },
  to: '0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512',
  from: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
  contractAddress: null,
  hash: '0xe3cac35ba4d1f77643260d0adba9b4318abaca6b15493399229e7987601d1747',
  index: 0,
  blockHash: '0x60355635bd676d14de7284dc14dbed156626009f3fa49ad5aa51c7866542e0b7',
  blockNumber: 16,
  logsBloom: '0x00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000010000000000400000000000000000000000000000000000000800000000000000000000000000000000000008000000000000040000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000001000000000000000200000000000000000000000000000000000400000000000000000000000000000000000000000040000000000000000000001000000000000000000000000000000000000000000000000000000000000000000000000000000000c00000000000000000',
  gasUsed: 61759n,
  blobGasUsed: undefined,
  cumulativeGasUsed: 61759n,
  gasPrice: 1120530125n,
  blobGasPrice: undefined,
  type: 2,
  status: 1,
  root: undefined
}
> receipt.logs
[
  Log {
    provider: HardhatEthersProvider {
      _hardhatProvider: [LazyInitializationProviderAdapter],
      _networkName: 'localhost',
      _blockListeners: [],
      _transactionHashListeners: Map(0) {},
      _eventListeners: []
    },
    transactionHash: '0xe3cac35ba4d1f77643260d0adba9b4318abaca6b15493399229e7987601d1747',
    blockHash: '0x60355635bd676d14de7284dc14dbed156626009f3fa49ad5aa51c7866542e0b7',
    blockNumber: 16,
    removed: undefined,
    address: '0x5FbDB2315678afecb367f032d93F642f64180aa3',
    data: '0x000000000000000000000000e7f1725e7734ce288f8367e1bb143e90bb3f051200000000000000000000000000000000000000000000000000000000000186a0',
    topics: [
      '0xe1fffcc4923d04b559f4d29a8bfc6cda04eb5b0d3c460751c2402c5c5cc9109c'
    ],
    index: 0,
    transactionIndex: 0
  },
  EventLog {
    provider: HardhatEthersProvider {
      _hardhatProvider: [LazyInitializationProviderAdapter],
      _networkName: 'localhost',
      _blockListeners: [],
      _transactionHashListeners: Map(0) {},
      _eventListeners: []
    },
    transactionHash: '0xe3cac35ba4d1f77643260d0adba9b4318abaca6b15493399229e7987601d1747',
    blockHash: '0x60355635bd676d14de7284dc14dbed156626009f3fa49ad5aa51c7866542e0b7',
    blockNumber: 16,
    removed: undefined,
    address: '0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512',
    data: '0x0000000000000000000000005fbdb2315678afecb367f032d93f642f64180aa300000000000000000000000000000000000000000000000000000000000186a0',
    topics: [
      '0xc2bc3e9562cd84b0c9f8c283c8db183e323714312dea2ae1cfb7df78f1a09856'
    ],
    index: 1,
    transactionIndex: 0,
    interface: Interface {
      fragments: [Array],
      deploy: [ConstructorFragment],
      fallback: null,
      receive: true
    },
    fragment: EventFragment {
      type: 'event',
      inputs: [Array],
      name: 'ClientDeposit',
      anonymous: false
    },
    args: Result(2) [ '0x5FbDB2315678afecb367f032d93F642f64180aa3', 100000n ]
  }
]
```

Vemos en los _logs_ que figuran en el recibo que se ha emitido el evento `ClientDeposit`, con la dirección del banco en el que se depositó y el monto.

Veamos los saldos:

```javascript
> await ethers.provider.getBalance(bankAddress)
150000n
> await bank.balance(clientAddress)
100000n
```

Como se puede observar, el cliente depositó 100.000 wei en el banco. El banco registró el depósito con la dirección del contrato `Client` como la dirección del cliente. El monto también se ve registrado en el balance del banco en la red Ethereum.

Ahora, vamos a intentar retirar los fondos del banco.

```javascript
> tx = await client.connect(accounts[0]).withdraw(bankAddress, 40_000n)
ContractTransactionResponse {
  provider: HardhatEthersProvider {
    _hardhatProvider: LazyInitializationProviderAdapter {
      _providerFactory: [AsyncFunction (anonymous)],
      _emitter: [EventEmitter],
      _initializingPromise: [Promise],
      provider: [BackwardsCompatibilityProviderAdapter]
    },
    _networkName: 'localhost',
    _blockListeners: [],
    _transactionHashListeners: Map(0) {},
    _eventListeners: []
  },
  blockNumber: 20,
  blockHash: '0xa5ae832886c4a0984db3fcdf42a421ea02e874dd76e1060d448b0c9418b010d3',
  index: undefined,
  hash: '0x0e36638a34088c056bcd7488f0483787c7e7093545d7f3d67cee50562315ec0a',
  type: 2,
  to: '0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512',
  from: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
  nonce: 18,
  gasLimit: 30000000n,
  gasPrice: 1070777757n,
  maxPriorityFeePerGas: 1000000000n,
  maxFeePerGas: 1089578098n,
  maxFeePerBlobGas: null,
  data: '0xf3fef3a30000000000000000000000005fbdb2315678afecb367f032d93f642f64180aa30000000000000000000000000000000000000000000000000000000000009c40',
  value: 0n,
  chainId: 31337n,
  signature: Signature { r: "0xf490bc66a9b34eac1f5ad74e665a0ca1b6afa140a085a1830eca7dbad622f05f", s: "0x1f8313e4afe10c0b8302643c47cd502fbc5dd0d1237a095a0cf03eab31dfd9c2", yParity: 0, networkV: null },
  accessList: [],
  blobVersionedHashes: null,
  authorizationList: null
}
> receipt = await tx.wait()
ContractTransactionReceipt {
  provider: HardhatEthersProvider {
    _hardhatProvider: LazyInitializationProviderAdapter {
      _providerFactory: [AsyncFunction (anonymous)],
      _emitter: [EventEmitter],
      _initializingPromise: [Promise],
      provider: [BackwardsCompatibilityProviderAdapter]
    },
    _networkName: 'localhost',
    _blockListeners: [],
    _transactionHashListeners: Map(0) {},
    _eventListeners: []
  },
  to: '0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512',
  from: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
  contractAddress: null,
  hash: '0x0e36638a34088c056bcd7488f0483787c7e7093545d7f3d67cee50562315ec0a',
  index: 0,
  blockHash: '0xa5ae832886c4a0984db3fcdf42a421ea02e874dd76e1060d448b0c9418b010d3',
  blockNumber: 20,
  logsBloom: '0x00000000000000000000000000000000000000000000000000100000000000000000000000800000000000000000000010000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000040000000000000000000000000000000000000000000000040080004001000000000000000000000000000200000000000000000000000000200000000000000000000000000000000000000000000000000000000000000000000000000000040000000000000000000001000000000000000000000000000000000000000001000000000000000000000000000000000000002800000000000000000',
  gasUsed: 47659n,
  blobGasUsed: undefined,
  cumulativeGasUsed: 47659n,
  gasPrice: 1070777757n,
  blobGasPrice: undefined,
  type: 2,
  status: 1,
  root: undefined
}
> receipt.logs
[
  EventLog {
    provider: HardhatEthersProvider {
      _hardhatProvider: [LazyInitializationProviderAdapter],
      _networkName: 'localhost',
      _blockListeners: [],
      _transactionHashListeners: Map(0) {},
      _eventListeners: []
    },
    transactionHash: '0x0e36638a34088c056bcd7488f0483787c7e7093545d7f3d67cee50562315ec0a',
    blockHash: '0xa5ae832886c4a0984db3fcdf42a421ea02e874dd76e1060d448b0c9418b010d3',
    blockNumber: 20,
    removed: undefined,
    address: '0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512',
    data: '0x0000000000000000000000005fbdb2315678afecb367f032d93f642f64180aa30000000000000000000000000000000000000000000000000000000000009c40',
    topics: [
      '0x8b473f5bcfa8b6d7be0929e2d52d14956d157dfd65fc1870b0db59a72ca40092'
    ],
    index: 0,
    transactionIndex: 0,
    interface: Interface {
      fragments: [Array],
      deploy: [ConstructorFragment],
      fallback: null,
      receive: true
    },
    fragment: EventFragment {
      type: 'event',
      inputs: [Array],
      name: 'ClientTransferReceived',
      anonymous: false
    },
    args: Result(2) [ '0x5FbDB2315678afecb367f032d93F642f64180aa3', 40000n ]
  },
  Log {
    provider: HardhatEthersProvider {
      _hardhatProvider: [LazyInitializationProviderAdapter],
      _networkName: 'localhost',
      _blockListeners: [],
      _transactionHashListeners: Map(0) {},
      _eventListeners: []
    },
    transactionHash: '0x0e36638a34088c056bcd7488f0483787c7e7093545d7f3d67cee50562315ec0a',
    blockHash: '0xa5ae832886c4a0984db3fcdf42a421ea02e874dd76e1060d448b0c9418b010d3',
    blockNumber: 20,
    removed: undefined,
    address: '0x5FbDB2315678afecb367f032d93F642f64180aa3',
    data: '0x000000000000000000000000e7f1725e7734ce288f8367e1bb143e90bb3f05120000000000000000000000000000000000000000000000000000000000009c40',
    topics: [
      '0x884edad9ce6fa2440d8a54cc123490eb96d2768479d49ff9c7366125a9424364'
    ],
    index: 1,
    transactionIndex: 0
  },
  EventLog {
    provider: HardhatEthersProvider {
      _hardhatProvider: [LazyInitializationProviderAdapter],
      _networkName: 'localhost',
      _blockListeners: [],
      _transactionHashListeners: Map(0) {},
      _eventListeners: []
    },
    transactionHash: '0x0e36638a34088c056bcd7488f0483787c7e7093545d7f3d67cee50562315ec0a',
    blockHash: '0xa5ae832886c4a0984db3fcdf42a421ea02e874dd76e1060d448b0c9418b010d3',
    blockNumber: 20,
    removed: undefined,
    address: '0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512',
    data: '0x0000000000000000000000005fbdb2315678afecb367f032d93f642f64180aa30000000000000000000000000000000000000000000000000000000000009c40',
    topics: [
      '0x640b104539d8d667d0fc38e47a122d99e56c86d9340e622664a89b5b5f92a20f'
    ],
    index: 2,
    transactionIndex: 0,
    interface: Interface {
      fragments: [Array],
      deploy: [ConstructorFragment],
      fallback: null,
      receive: true
    },
    fragment: EventFragment {
      type: 'event',
      inputs: [Array],
      name: 'ClientWithdraw',
      anonymous: false
    },
    args: Result(2) [ '0x5FbDB2315678afecb367f032d93F642f64180aa3', 40000n ]
  }
]
> await bank.balance(clientAddress)
60000n
> await ethers.provider.getBalance(clientAddress)
40000n
```

Como se puede observar, el cliente retiró 40.000 wei del banco. El banco registró el retiro con la dirección del contrato `Client` como la dirección del cliente. El monto también se ve registrado en el balance del cliente en la red Ethereum.

De la misma forma podríamos realizar una transferencia desde la cuenta del cliente a otra cuenta en el banco.

Y podemos retirar los fondos que están en el contrato `Client` con la función `returnFunds`.

```javascript
> tx = await client.connect(accounts[0]).returnFunds()
ContractTransactionResponse {
  provider: HardhatEthersProvider {
    _hardhatProvider: LazyInitializationProviderAdapter {
      _providerFactory: [AsyncFunction (anonymous)],
      _emitter: [EventEmitter],
      _initializingPromise: [Promise],
      provider: [BackwardsCompatibilityProviderAdapter]
    },
    _networkName: 'localhost',
    _blockListeners: [],
    _transactionHashListeners: Map(0) {},
    _eventListeners: []
  },
  blockNumber: 21,
  blockHash: '0xf3444d41c7505db3df1391c1b1ee709b7ae823fd578c16eb8343e48f52722cbc',
  index: undefined,
  hash: '0xc9620cd13698aa83ac54339a1698176cb0ab1cd8c5feb1375ec361dd668458c2',
  type: 2,
  to: '0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512',
  from: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
  nonce: 19,
  gasLimit: 30000000n,
  gasPrice: 1061958648n,
  maxPriorityFeePerGas: 1000000000n,
  maxFeePerGas: 1078416413n,
  maxFeePerBlobGas: null,
  data: '0x1eb5ea2e',
  value: 0n,
  chainId: 31337n,
  signature: Signature { r: "0x20cef8bef9d1f47a4768c805d7c06a79c97e6bb957bce7c5b26fccfa62614481", s: "0x6c5e59e75b130e0dae2b67b3485d776d878d4aac295bf148a24edc276218be27", yParity: 1, networkV: null },
  accessList: [],
  blobVersionedHashes: null,
  authorizationList: null
}
> receipt = await tx.wait()
ContractTransactionReceipt {
  provider: HardhatEthersProvider {
    _hardhatProvider: LazyInitializationProviderAdapter {
      _providerFactory: [AsyncFunction (anonymous)],
      _emitter: [EventEmitter],
      _initializingPromise: [Promise],
      provider: [BackwardsCompatibilityProviderAdapter]
    },
    _networkName: 'localhost',
    _blockListeners: [],
    _transactionHashListeners: Map(0) {},
    _eventListeners: []
  },
  to: '0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512',
  from: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
  contractAddress: null,
  hash: '0xc9620cd13698aa83ac54339a1698176cb0ab1cd8c5feb1375ec361dd668458c2',
  index: 0,
  blockHash: '0xf3444d41c7505db3df1391c1b1ee709b7ae823fd578c16eb8343e48f52722cbc',
  blockNumber: 21,
  logsBloom: '0x00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000010000000000000000000000000000000000000000000000000000400000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000800000000000000000000000000000000000000000000000000000000000000000000000000000000001000000000000000000000000000000000000000000000000000000000000000000000008000000000800000000000000000',
  gasUsed: 31880n,
  blobGasUsed: undefined,
  cumulativeGasUsed: 31880n,
  gasPrice: 1061958648n,
  blobGasPrice: undefined,
  type: 2,
  status: 1,
  root: undefined
}
> receipt.logs
[
  EventLog {
    provider: HardhatEthersProvider {
      _hardhatProvider: [LazyInitializationProviderAdapter],
      _networkName: 'localhost',
      _blockListeners: [],
      _transactionHashListeners: Map(0) {},
      _eventListeners: []
    },
    transactionHash: '0xc9620cd13698aa83ac54339a1698176cb0ab1cd8c5feb1375ec361dd668458c2',
    blockHash: '0xf3444d41c7505db3df1391c1b1ee709b7ae823fd578c16eb8343e48f52722cbc',
    blockNumber: 21,
    removed: undefined,
    address: '0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512',
    data: '0x000000000000000000000000f39fd6e51aad88f6f4ce6ab8827279cfffb922660000000000000000000000000000000000000000000000000000000000013880',
    topics: [
      '0xb4c0f1cab007f3f918b9fbd852739a17ae54e408d0be25c15115a2dbffc01604'
    ],
    index: 0,
    transactionIndex: 0,
    interface: Interface {
      fragments: [Array],
      deploy: [ConstructorFragment],
      fallback: null,
      receive: true
    },
    fragment: EventFragment {
      type: 'event',
      inputs: [Array],
      name: 'ClientFundsReturned',
      anonymous: false
    },
    args: Result(2) [ '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266', 40000n ]
  }
]
> await ethers.provider.getBalance(clientAddress)
0n
```
