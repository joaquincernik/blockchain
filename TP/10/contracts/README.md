# Trabajo Práctico 10 - Smart contracts

## Cambios respecto al TP9

El contrato `CFPFactory` incorpora un único cambio significativo: la distinción entre el **owner** (dueño on-chain que despliega y administra el contrato) y el **admin** (cuenta que firma operaciones administrativas desde la API).

Si bien ya en la web y en la api se valida de que el usuario administrador no se pueda registrar, considere relevante y util almacenar en el contrato su direccion tambien. Ya que se puede dar el caso de que el administrador quiera registrarse directamente en el contrato.

### 1. Variable de estado `admin`

```solidity
address public admin;
```

Almacena la dirección de la cuenta administradora, distinta del owner.

### 2. Constructor

El constructor ahora recibe la dirección del admin como parámetro:

```solidity
constructor(address adminAddress) {
    owner_ = msg.sender;
    admin = adminAddress;
}
```

`msg.sender` (quien despliega) sigue siendo el owner. `adminAddress` es una cuenta generada con una frase mnemónica independiente, la cual se genera en el script de deploy del contrato.

### 3. Modifier `accountNotAdmin`

```solidity
modifier accountNotAdmin(address sender) {
    require(
        sender != admin,
        "El administrador no se puede registrar"
    );
    _;
}
```

Impide que la cuenta administradora se registre como creadora.

### 4. `register()` — nuevo modificador

```solidity
function register()
    public
    accountNotRegistered(msg.sender)
    accountNotAdmin(msg.sender)
```

Se agregó `accountNotAdmin(msg.sender)` para evitar que el admin pueda registrarse en el contrato.

### Contrato `CFP`

Sin cambios respecto al TP9.

## Cambios en los tests de Hardhat

### `testCFPFactory.js` — adaptación al nuevo constructor

El constructor de `CFPFactory` ahora recibe `adminAddress` como parámetro. Se actualizaron las 8 llamadas a `Factory.deploy()` para pasarle `accounts[1].address` como dirección del admin.

Además, el test `debe emitir el evento CreatorRegistered al registrarse` usaba `accounts[1]` para registrarse, pero esa cuenta ahora es el admin y tiene bloqueado el registro vía el modifier `accountNotAdmin`. Se cambió a `accounts[0]`. 

El resto de los tests no requirieron modificaciones porque el admin nunca intenta registrarse como creador.
