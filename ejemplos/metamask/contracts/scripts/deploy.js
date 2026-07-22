/**
 * Despliega Stamper en un nodo local (hardhat node u otro nodo compatible).
 *
 * Uso:
 *   node scripts/deploy.js [rpc_url]
 *
 * Por defecto conecta a http://127.0.0.1:8545 con la cuenta 0 derivada de la
 * frase mnemónica estándar de hardhat node. Para usar otra cuenta o nodo,
 * pasar la URL como primer argumento y definir STAMPER_MNEMONIC en el entorno.
 *
 * Genera deployments/Stamper.json con la ABI y la dirección del contrato.
 */

import { ethers } from "ethers";
import { readFileSync, mkdirSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

const RPC_URL = process.argv[2] ?? "http://127.0.0.1:8545";
const MNEMONIC =
  process.env.STAMPER_MNEMONIC ??
  "test test test test test test test test test test test junk";

const { abi, bytecode } = JSON.parse(
  readFileSync(
    join(__dirname, "../artifacts/contracts/Stamper.sol/Stamper.json"),
    "utf8"
  )
);

const provider = new ethers.JsonRpcProvider(RPC_URL);
const deployer = ethers.HDNodeWallet.fromPhrase(MNEMONIC).connect(provider);
const network = await provider.getNetwork();
const chainId = network.chainId.toString();

console.log(`Deploying Stamper from ${deployer.address} to ${RPC_URL} (chainId ${chainId})...`);

const factory = new ethers.ContractFactory(abi, bytecode, deployer);
const contract = await factory.deploy();
const deployTx = contract.deploymentTransaction();
await contract.waitForDeployment();
const address = await contract.getAddress();

console.log(`Stamper deployed at ${address}`);

const deploymentsDir = join(__dirname, "../deployments");
mkdirSync(deploymentsDir, { recursive: true });

writeFileSync(
  join(deploymentsDir, "Stamper.json"),
  JSON.stringify(
    { abi, networks: { [chainId]: { address, transactionHash: deployTx.hash } } },
    null,
    2
  )
);

console.log(`Deployment info written to deployments/Stamper.json`);
console.log(`\nFor the API:`);
console.log(`  python apiserver.py --uri ${RPC_URL} --network-id ${chainId}`);
