# Levantar la red
Situados en la carpeta `TP/7`
```npx hardhat node --network hardhat```

Tienes que introducir la mnemonic phrase en un archivo `.env`
```.env
MNEMONIC_PHRASE="fun athlete curious wrestle abstract afraid boil fine rabbit learn annual few"
```

# Deploy del contrato en la red
Situados en la carpeta `TP/7`
``` npx hardhat run scripts/deploy.js --network localhost```

# Correr la api
Tienes que modificar el archivo `.env` ubicado en la carpeta 8
```.env
CONTRACT_ADDRESS="0x755DcE466Dd52632A484FfEDCB232Ca791c98928"
CONTRACT_ABI="../7/artifacts/contracts/CFPFactory.sol/CFPFactory.json"
CONTRACT_ABI_CFP="../7/artifacts/contracts/CFP.sol/CFP.json"
PORT=5000
NODE_RPC_URL="http://127.0.0.1:8545"
MNEMONIC_PHRASE="fun athlete curious wrestle abstract afraid boil fine rabbit learn annual few"
```

Situados en la carpeta `TP/8`
``` node api.js ``` 

