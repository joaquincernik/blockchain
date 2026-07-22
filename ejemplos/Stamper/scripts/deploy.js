/**
 * Despliega Stamper y StamperOZ en un nodo local.
 *
 * Uso:
 *   node scripts/deploy.js [rpc_url]
 *
 * Por defecto conecta a http://127.0.0.1:8545 con la cuenta 0 derivada de la
 * frase mnemónica estándar de hardhat node. Para usar otro nodo o cuenta,
 * pasar la URL como primer argumento y definir STAMPER_MNEMONIC en el entorno.
 */

import { ethers } from "ethers";
import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

const RPC_URL = process.argv[2] ?? "http://127.0.0.1:8545";
const MNEMONIC =
  process.env.STAMPER_MNEMONIC ??
  "test test test test test test test test test test test junk";

function loadArtifact(name) {
  return JSON.parse(
    readFileSync(
      join(__dirname, `../artifacts/contracts/${name}.sol/${name}.json`),
      "utf8"
    )
  );
}

const provider = new ethers.JsonRpcProvider(RPC_URL);
const deployer = ethers.HDNodeWallet.fromPhrase(MNEMONIC).connect(provider);

console.log(`Deploying from ${deployer.address} on ${RPC_URL}...`);

async function deploy(name, libraries) {
  const artifact = loadArtifact(name);
  let bytecode = artifact.bytecode;
  if (libraries) {
    // Vincula las direcciones de bibliotecas externas en el bytecode.
    for (const [libName, libAddress] of Object.entries(libraries)) {
      const { linkReferences } = artifact;
      for (const [file, refs] of Object.entries(linkReferences)) {
        if (refs[libName]) {
          const placeholder = `__$${ethers.id(`${file}:${libName}`).slice(2, 36)}$__`;
          bytecode = bytecode.replaceAll(placeholder, libAddress.slice(2).toLowerCase());
        }
      }
    }
  }
  const factory = new ethers.ContractFactory(artifact.abi, bytecode, deployer);
  const contract = await factory.deploy();
  await contract.waitForDeployment();
  console.log(`${name} deployed at: ${await contract.getAddress()}`);
  return contract;
}

await deploy("Stamper");
const sigLib = await deploy("SignatureLib");
await deploy("StamperLib", { SignatureLib: await sigLib.getAddress() });
await deploy("StamperOZ");
