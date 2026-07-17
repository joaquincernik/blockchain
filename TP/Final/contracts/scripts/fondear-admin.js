import { ethers } from "ethers";

const RPC_URL = process.argv[2] ?? "http://127.0.0.1:8545";
const MNEMONIC_OWNER = process.env.CFP_MNEMONIC;
const MNEMONIC_ADMIN = process.env.CFP_MNEMONIC_ADMIN;
const COUNT = 10;

if (!MNEMONIC_OWNER) {
  console.error("ERROR: Falta la variable de entorno CFP_MNEMONIC");
  process.exit(1);
}
if (!MNEMONIC_ADMIN) {
  console.error("ERROR: Falta la variable de entorno CFP_MNEMONIC_ADMIN");
  process.exit(1);
}

const provider = new ethers.JsonRpcProvider(RPC_URL, undefined, {
  cacheTimeout: -1,
});

const funder = ethers.HDNodeWallet //elegi que la cuenta funder sea la segunda derivada del mmnemoinc que nace owner
  .fromPhrase(MNEMONIC_OWNER, undefined, "m/44'/60'/0'/0/1")
  .connect(provider);

const balance = await provider.getBalance(funder.address);
const needed = ethers.parseEther(String(1000 * (COUNT + 1)));
if (balance < needed) {
  console.error(
    `ERROR: El funder ${funder.address} tiene ${ethers.formatEther(balance)} ETH, ` +
    `necesita al menos ${ethers.formatEther(needed)} ETH`
  );
  process.exit(1);
}

console.log(`Fundando ${COUNT + 1} cuentas derivadas de CFP_MNEMONIC_ADMIN...`);
console.log(`Funder: ${funder.address} (${ethers.formatEther(balance)} ETH)\n`);

for (let i = 0; i <= COUNT; i++) {
  const path = `m/44'/60'/0'/0/${i}`;
  const target = ethers.HDNodeWallet
    .fromPhrase(MNEMONIC_ADMIN, undefined, path)
    .connect(provider);

  const tx = await funder.sendTransaction({
    to: target.address,
    value: ethers.parseEther("1000.0"),
  });
  const receipt = await tx.wait();

  console.log(
    `  [${i}] ${target.address}` +
    `  →  tx: ${receipt.hash}` +
    `  (block ${receipt.blockNumber})`
  );
}

console.log(`\n¡Fondeo completado! Se transfirieron ${1000 * (COUNT + 1)} ETH en total.`);
