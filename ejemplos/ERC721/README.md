# Tokens ERC721

## Motivación

El estándar ERC20 modela tokens _fungibles_: todas las unidades son idénticas e intercambiables. Sin embargo, hay casos en los que cada token debe ser único e irrepetible: una obra de arte digital, un título de propiedad, una entrada numerada para un evento. Para esto existe el estándar **ERC721** (_Non-Fungible Token_, propuesto en 2018), que define una interfaz común para tokens no fungibles donde cada unidad tiene un identificador único (`tokenId`) y puede tener atributos propios.

## La interfaz ERC721

### Estado

Un contrato ERC721 mantiene internamente:

- **`owners`**: un mapping de `tokenId → address` que registra el propietario de cada token.
- **`balances`**: un mapping de `address → uint256` que registra cuántos tokens posee cada cuenta.
- **`tokenApprovals`**: un mapping de `tokenId → address` que registra quién tiene aprobación para transferir un token específico.
- **`operatorApprovals`**: un mapping de `address → address → bool` que registra qué operadores pueden gestionar todos los tokens de una cuenta.

### Métodos

| Función | Descripción |
| --- | --- |
| `balanceOf(address owner)` | Retorna cuántos tokens posee `owner` |
| `ownerOf(uint256 tokenId)` | Retorna el propietario del token `tokenId` |
| `transferFrom(address from, address to, uint256 tokenId)` | Transfiere el token `tokenId` de `from` a `to` |
| `safeTransferFrom(address from, address to, uint256 tokenId)` | Igual que `transferFrom`, pero verifica que `to` pueda recibir ERC721 si es un contrato |
| `approve(address to, uint256 tokenId)` | Aprueba a `to` para transferir el token `tokenId` |
| `getApproved(uint256 tokenId)` | Retorna quién está aprobado para el token `tokenId` |
| `setApprovalForAll(address operator, bool approved)` | Aprueba o revoca a `operator` para gestionar todos los tokens del llamante |
| `isApprovedForAll(address owner, address operator)` | Indica si `operator` puede gestionar todos los tokens de `owner` |

### Eventos

| Evento | Cuándo se emite |
| --- | --- |
| `Transfer(address from, address to, uint256 tokenId)` | En cada transferencia, incluyendo la acuñación (`from = address(0)`) y la quema (`to = address(0)`) |
| `Approval(address owner, address approved, uint256 tokenId)` | Cuando se aprueba una dirección para un token específico |
| `ApprovalForAll(address owner, address operator, bool approved)` | Cuando se aprueba o revoca un operador para todos los tokens |

### `safeTransferFrom` y la interfaz `IERC721Receiver`

A diferencia de ERC20, ERC721 incluye un mecanismo para evitar que los tokens queden bloqueados en contratos que no saben manejarlos. `safeTransferFrom` verifica, si el destinatario es un contrato, que implemente la interfaz `IERC721Receiver` — específicamente la función `onERC721Received`. Si el contrato no la implementa, la transferencia revierte. Esto obliga a los contratos receptores a declarar explícitamente que saben manejar tokens ERC721.

## Diferencias clave con ERC20

| | ERC20 | ERC721 |
| --- | --- | --- |
| Tipo de token | Fungible | No fungible |
| Identificación | Por cantidad | Por `tokenId` único |
| Transferencia segura | No existe | `safeTransferFrom` |
| Metadata | No estándar | `tokenURI(tokenId)` (ERC721Metadata) |

## El ejemplo: `EventTicket`

`EventTicket` modela un sistema de venta de entradas para un evento. Cada entrada es un NFT con un número de asiento único. El pago se realiza en tokens ERC20 (en este caso `IUAToken`), lo que ilustra cómo dos estándares de tokens pueden interactuar entre sí.

### Contrato `IUAToken`

Es el mismo token ERC20 del ejemplo anterior, con una función adicional `buy()` que permite adquirir tokens enviando ETH a una tasa de 1000 IUA por ETH. Así cualquier cuenta puede obtener tokens sin depender del deployer.

### Contrato `EventTicket`

```solidity
contract EventTicket is ERC721, Ownable {
    IERC20 public paymentToken;  // token usado para pagar
    uint256 public ticketPrice;  // precio por entrada en unidades del token
    uint256 public maxTickets;   // cantidad máxima de entradas
    uint256 public totalMinted;  // entradas vendidas hasta el momento
}
```

Hereda de `ERC721` (OpenZeppelin) para la lógica de NFT y de `Ownable` para restringir funciones administrativas al dueño del contrato.

#### `buyTicket()`

El flujo de compra usa el patrón `approve` + `transferFrom` de ERC20:

1. El comprador llama a `IUAToken.approve(eventTicketAddress, ticketPrice)` para autorizar al contrato a cobrarle.
2. El comprador llama a `EventTicket.buyTicket()`.
3. El contrato llama a `paymentToken.transferFrom(msg.sender, address(this), ticketPrice)` para cobrar.
4. El contrato acuña un nuevo NFT con `_safeMint(msg.sender, tokenId)`.

```solidity
function buyTicket() external {
    require(totalMinted < maxTickets, "Entradas agotadas");
    require(
        paymentToken.transferFrom(msg.sender, address(this), ticketPrice),
        "Pago fallido"
    );
    uint256 tokenId = totalMinted + 1;
    _safeMint(msg.sender, tokenId);
    totalMinted++;
    emit TicketPurchased(msg.sender, tokenId);
}
```

#### `setTicketPrice(uint256 newPrice)`

Permite al owner cambiar el precio de las entradas. Emite `TicketPriceUpdated`.

#### `withdraw(address to)`

Transfiere todos los tokens ERC20 acumulados por ventas a la dirección indicada. Solo puede ser invocado por el owner.

#### `ticketsRemaining()`

Retorna la cantidad de entradas disponibles (`maxTickets - totalMinted`).

## Uso

Para ejecutar los casos de prueba:

```shell
npx hardhat test
```

Para lanzar un nodo en el que desplegar los contratos:

```shell
npx hardhat node
```

Para desplegar:

```shell
npx hardhat ignition deploy ./ignition/modules/EventTicketModule.js --network localhost
```

Para interactuar desde la consola:

```shell
npx hardhat console --network localhost
```

```javascript
> const deployed = JSON.parse(fs.readFileSync("ignition/deployments/chain-31337/deployed_addresses.json"))
> const token = await ethers.getContractAt("IUAToken", deployed["EventTicketModule#IUAToken"])
> const ticket = await ethers.getContractAt("EventTicket", deployed["EventTicketModule#EventTicket"])
> const accounts = await ethers.getSigners()

// Comprar IUA enviando ETH (1 ETH = 1000 IUA)
> const price = await ticket.ticketPrice()
> await token.connect(accounts[1]).buy({ value: price / 1000n })

// Aprobar al contrato para cobrar el precio de la entrada
> await token.connect(accounts[1]).approve(ticket.target, price)

// Comprar la entrada
> await ticket.connect(accounts[1]).buyTicket()

// Verificar la entrada
> await ticket.ownerOf(1)
'0x70997970C51812dc3A010C7d01b50e0d17dc79C8'  // address de accounts[1]
> await ticket.ticketsRemaining()
499n

// Retirar los fondos recaudados
> await ticket.withdraw(accounts[0].address)
```
