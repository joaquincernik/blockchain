# Tokens ERC20

## Motivación

En Ethereum, cualquier contrato puede definir su propio token, pero sin una interfaz común dos contratos no pueden interactuar entre sí de forma genérica: un exchange no sabría cómo transferir tokens de un contrato que no conoce, y una billetera no sabría cómo consultar saldos.

El estándar **ERC20** (_Ethereum Request for Comments 20_, propuesto en 2015) resuelve este problema definiendo una interfaz común que todo token fungible debe implementar. "Fungible" significa que todas las unidades son intercambiables entre sí: un token vale lo mismo que otro del mismo tipo, igual que los billetes de banco.

Gracias al estándar, cualquier aplicación que conozca la interfaz ERC20 puede interactuar con cualquier token que la implemente, sin importar cómo funcione internamente.

## La interfaz ERC20

### Estado

Un contrato ERC20 mantiene internamente:

- **`balances`**: un mapping de `address → uint256` que registra cuántos tokens tiene cada cuenta.
- **`allowances`**: un mapping de `address → address → uint256` que registra cuántos tokens ha autorizado una cuenta (`owner`) para que otra (`spender`) gaste en su nombre.

### Métodos

| Función | Descripción |
| --- | --- |
| `totalSupply()` | Retorna el total de tokens en circulación |
| `balanceOf(address)` | Retorna el balance de una cuenta |
| `transfer(address to, uint amount)` | Transfiere `amount` tokens desde `msg.sender` a `to` |
| `approve(address spender, uint amount)` | Autoriza a `spender` a gastar hasta `amount` tokens del llamante |
| `allowance(address owner, address spender)` | Retorna la cantidad que `spender` puede gastar en nombre de `owner` |
| `transferFrom(address from, address to, uint amount)` | Transfiere `amount` tokens de `from` a `to`, usando la autorización previa |

### Eventos

| Evento | Cuándo se emite |
| --- | --- |
| `Transfer(address from, address to, uint amount)` | En cada transferencia, incluida la acuñación inicial |
| `Approval(address owner, address spender, uint amount)` | Cuando se llama a `approve` |

El evento `Transfer` también se emite al acuñar tokens, con `from = address(0)`, y al quemarlos, con `to = address(0)`.

## Problemas conocidos del estándar

### El problema de la doble ejecución en `approve`

El flujo de `approve` + `transferFrom` tiene una condición de carrera. Si `owner` aprueba 100 tokens a `spender` y luego quiere cambiar la aprobación a 50, `spender` puede observar la transacción pendiente y ejecutar `transferFrom` dos veces: una vez con los 100 originales (antes de que se confirme el cambio) y otra con los 50 nuevos. En total retira 150 tokens en lugar de 50.

La mitigación habitual es reducir la aprobación a 0 antes de establecer el nuevo valor, aunque esto no elimina completamente la ventana de ataque. OpenZeppelin proveyó durante un tiempo `increaseAllowance` y `decreaseAllowance` como alternativas, pero las eliminó en la versión 5.0 por dos razones: no forman parte del estándar EIP-20 (son extensiones no estándar que cada contrato debería decidir incluir o no), y ampliaron la superficie de ataque de _phishing_, ya que un atacante puede engañar a un usuario para que firme un payload malicioso de `increaseAllowance`.

### Tokens enviados directamente al contrato

`transfer` envía tokens a una dirección. Si esa dirección es un contrato que no sabe cómo manejar tokens ERC20, los tokens quedan bloqueados para siempre — no hay mecanismo de recuperación en el estándar. El estándar ERC223 y luego ERC777 intentaron resolver esto con funciones de callback, pero ninguno tuvo adopción masiva. El estándar ERC1363 (_Payable Token_) es la propuesta más reciente al respecto.

### Sin notificación al receptor

A diferencia de las transferencias de ETH, una transferencia ERC20 no notifica al contrato receptor. Si el receptor espera hacer algo al recibir tokens (como en un contrato de pagos), debe ser invocado explícitamente en un segundo paso. El patrón habitual es `approve` + llamada al contrato receptor, que internamente llama a `transferFrom`.

## El contrato `IUAToken`

`IUAToken` es una implementación del estándar ERC20 usando la biblioteca de OpenZeppelin:

```solidity
import { ERC20 } from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import { Ownable } from "@openzeppelin/contracts/access/Ownable.sol";

contract IUAToken is ERC20, Ownable {
    uint256 constant initialSupply = 1000000 * (10**18);
    uint256 public constant TOKENS_PER_ETH = 1000;

    constructor() ERC20("IUAToken", "IUA") Ownable(msg.sender) {
        _mint(msg.sender, initialSupply);
    }

    function buy() external payable { ... }
    function withdraw(address payable to) external onlyOwner { ... }
}
```

Al desplegarse, acuña 1.000.000 de tokens IUA y los asigna al deployer. El factor `10**18` corresponde a los 18 decimales estándar: internamente los balances se representan en la unidad mínima (similar a los wei en ETH), de modo que 1 IUA = `1 * 10^18` unidades internas.

Además de la lógica estándar de ERC20, el contrato agrega dos funciones:

- **`buy()`**: cualquier cuenta puede enviar ETH y recibir IUA a una tasa fija de 1000 IUA por ETH. Esto permite que los compradores de entradas obtengan tokens sin necesidad de que el deployer se los transfiera manualmente.
- **`withdraw(address to)`**: el owner puede retirar el ETH acumulado por ventas hacia la dirección indicada.

## Uso

Para ejecutar los casos de prueba:

```shell
npx hardhat test
```

Para lanzar un nodo en el que desplegar el contrato:

```shell
npx hardhat node
```

Para desplegar el contrato:

```shell
$ npx hardhat ignition deploy ./ignition/modules/IUAToken.js --network localhost
Hardhat Ignition 🚀

Deploying [ IUATokenModule ]

Batch #1
  Executed IUATokenModule#IUAToken

[ IUATokenModule ] successfully deployed 🚀

Deployed Addresses

IUATokenModule#IUAToken - 0x5FbDB2315678afecb367f032d93F642f64180aa3
```

Para lanzar una consola e interactuar con el contrato:

```shell
npx hardhat console --network localhost
Welcome to Node.js v24.1.0.
Type ".help" for more information.
> const contractAddress = "0x5FbDB2315678afecb367f032d93F642f64180aa3"
undefined
> const contract = await ethers.getContractAt("IUAToken", contractAddress)
undefined
> await contract.totalSupply()
1000000000000000000000000n
> await contract.name()
'IUAToken'
> await contract.symbol()
'IUA'
> await contract.decimals()
18n
> const accounts = await ethers.getSigners()
undefined
> await contract.balanceOf(accounts[0])
1000000000000000000000000n
> await contract.transfer(accounts[1], 1000n)
ContractTransactionResponse { ... }
> await contract.balanceOf(accounts[1])
1000n

// Comprar tokens enviando ETH (1 ETH = 1000 IUA)
> await contract.connect(accounts[2]).buy({ value: ethers.parseEther("1") })
ContractTransactionResponse { ... }
> await contract.balanceOf(accounts[2])
1000000000000000000000n   // 1000 IUA (con 18 decimales)

// Retirar el ETH acumulado por ventas
> await contract.withdraw(accounts[0].address)
ContractTransactionResponse { ... }
```
