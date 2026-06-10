/**
 * Despliega CFPFactory en un nodo local (hardhat node u otro nodo compatible).
 *
 * Uso:
 *   node scripts/deploy.js [rpc_url]
 *
 * Por defecto conecta a http://127.0.0.1:8545 con la cuenta 0 derivada de la
 * frase mnemónica estándar de hardhat node. Para usar otra cuenta o nodo,
 * pasar la URL como primer argumento y definir CFP_MNEMONIC en el entorno.
 */

import { ethers } from "ethers";
import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

const RPC_URL = process.argv[2] ?? "http://127.0.0.1:8545";
const MNEMONIC = process.env.CFP_MNEMONIC;
const MNEMONIC_ADMIN = process.env.CFP_MNEMONIC_ADMIN ?? "vague sister random solution wagon style mom alter truly code wisdom winter";

const { abi, bytecode } = JSON.parse(
  readFileSync(
    join(__dirname, "../artifacts/contracts/CFPFactory.sol/CFPFactory.json"),
    "utf8",
  ),
);

const provider = new ethers.JsonRpcProvider(RPC_URL, undefined, {
  cacheTimeout: -1,
});
const deployer = ethers.HDNodeWallet.fromPhrase(MNEMONIC).connect(provider);
const funder = ethers.HDNodeWallet.fromPhrase(
  MNEMONIC,
  undefined,
  "m/44'/60'/0'/0/1",
).connect(provider);

//const walletApi = ethers.Wallet.createRandom();
const walletApi =ethers.HDNodeWallet.fromPhrase(MNEMONIC_ADMIN).connect(provider);

const mnemonicApi = walletApi.mnemonic.phrase; // Las 12 palabras
const adminAddress = walletApi.address; // Cuenta #0 (Administrador)


console.log(`Deploying CFPFactory from ${deployer.address} on ${RPC_URL}...`);

const factory = new ethers.ContractFactory(abi, bytecode, deployer);
const contract = await factory.deploy(adminAddress);
await contract.waitForDeployment();
const address = await contract.getAddress();

/*
console.log(`\n[2] Transfiriendo 8000 ETH desde el nodo local hacia el Administrador...`);
const fundTx = await funder.sendTransaction({
  to: adminAddress,
  value: ethers.parseEther("8000.0"), 
});
await fundTx.wait(); // Esperamos a que el bloque confirme la transferencia
console.log(`    ¡Fondeo completado con éxito!`);
*/

console.log(`CFPFactory deployed at: ${address}`);
console.log(`\nExport para el TP:`);
console.log(`  export CFP_FACTORY_ADDRESS=${address}`);
console.log(`  export CFP_MNEMONIC_ADMIN="${mnemonicApi}"`);
console.log(`  export CFP_ADMIN_ADDRESS=${adminAddress}`);
console.log(`  export CFP_MNEMONIC="${MNEMONIC}"`);
