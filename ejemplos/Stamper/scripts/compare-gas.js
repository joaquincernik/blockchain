/**
 * Despliega Stamper, StamperLib y StamperOZ en la red in-process de Hardhat
 * y compara el costo de gas de cada operación.
 *
 * Uso:
 *   npm run compare
 *
 * No requiere un nodo externo.
 */

import hre from "hardhat";

const { ethers } = await hre.network.getOrCreate();
const [deployer, signerAccount] = await ethers.getSigners();

// Para llamadas que revierten: Hardhat mina la transacción pero lanza
// SolidityError con el hash en e.transactionHash antes de devolver.
async function gasUsedForRevert(fn, ...args) {
  try {
    const tx = await fn(...args, { gasLimit: 100_000n });
    await tx.wait();
    return null;
  } catch (e) {
    if (e.transactionHash) {
      const receipt = await ethers.provider.getTransactionReceipt(e.transactionHash);
      if (receipt) return receipt.gasUsed;
    }
    if (e.receipt) return e.receipt.gasUsed;
    throw e;
  }
}

function malleateSignature(sig) {
  const n = BigInt("0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141");
  const bytes = ethers.getBytes(sig);
  const s = BigInt(ethers.hexlify(bytes.slice(32, 64)));
  const result = new Uint8Array(65);
  result.set(bytes.slice(0, 32));
  result.set(ethers.getBytes(ethers.zeroPadValue(ethers.toBeHex(n - s), 32)), 32);
  result[64] = bytes[64] === 27 ? 28 : 27;
  return result;
}

async function measure(contractName, libraries) {
  const factory = await ethers.getContractFactory(contractName, libraries ? { libraries } : undefined);
  const contract = await factory.deploy();
  const deployReceipt = await contract.deploymentTransaction().wait();

  const hashFresh     = ethers.hexlify(ethers.randomBytes(32));
  const hashSealed    = ethers.hexlify(ethers.randomBytes(32));
  const hashForSigned = ethers.hexlify(ethers.randomBytes(32));
  const hashMalleable = ethers.hexlify(ethers.randomBytes(32));
  const sig           = await signerAccount.signMessage(ethers.getBytes(hashForSigned));
  const sigMal        = malleateSignature(sig);
  const c             = contract.connect(signerAccount);

  await (await contract.stamp(hashSealed)).wait();

  const acceptsMalleable = contractName !== "StamperOZ";

  return {
    deployGas:        deployReceipt.gasUsed,
    stampOk:          (await (await contract.stamp(hashFresh)).wait()).gasUsed,
    stampRevert:      await gasUsedForRevert(contract.stamp.bind(contract), hashSealed),
    stampSignedOk:    (await (await c.stampSigned(hashForSigned, sig)).wait()).gasUsed,
    stampSignedRev:   await gasUsedForRevert(contract.stampSigned.bind(contract), hashSealed, sig),
    stampSignedBad:   await gasUsedForRevert(contract.stampSigned.bind(contract), hashFresh, ethers.randomBytes(64)),
    stampSignedInv:   await gasUsedForRevert(contract.stampSigned.bind(contract), hashFresh, new Uint8Array(65)),
    stampSignedMal:   acceptsMalleable
      ? (await (await c.stampSigned(hashMalleable, sigMal)).wait()).gasUsed
      : await gasUsedForRevert(contract.stampSigned.bind(contract), hashMalleable, sigMal),
    acceptsMalleable,
  };
}

// StamperLib requiere desplegar SignatureLib primero y vincularla.
const sigLibFactory = await ethers.getContractFactory("SignatureLib");
const sigLib = await sigLibFactory.deploy();
const sigLibReceipt = await sigLib.deploymentTransaction().wait();
const sigLibDeployGas = sigLibReceipt.gasUsed;
const sigLibAddress = await sigLib.getAddress();

const [r1, r2, r3] = await Promise.all([
  measure("Stamper"),
  measure("StamperLib", { SignatureLib: sigLibAddress }),
  measure("StamperOZ"),
]);

// ── Tabla ──────────────────────────────────────────────────────────────────
//
// Columnas: etiqueta | Stamper | StamperLib (Δ vs Stamper) | StamperOZ (Δ vs Stamper)
// El número en cada columna de variante se alinea con el de Stamper.

const L  = 28;  // ancho etiqueta
const NW =  8;  // ancho del número dentro de cada columna
const DW = 12;  // ancho del campo de diferencia "(+nnnnnn)"
const SEP = "  ";

// "    75254" — número right-aligned a NW chars, o "       —"
function num(n) {
  return (n == null ? "—" : n.toString()).padStart(NW);
}

// "    75254 (+4793)  " — número + diff, total NW+DW chars
function numDiff(val, ref) {
  const v = num(val);
  if (val == null || ref == null) return v + " ".repeat(DW);
  const delta = val - ref;
  const d = (delta > 0n ? `+${delta}` : `${delta}`);
  return v + ` (${d})`.padEnd(DW);
}

function row(label, v1, v2, v3) {
  console.log(label.padEnd(L) + SEP + num(v1) + SEP + numDiff(v2, v1) + SEP + numDiff(v3, v1));
}

function rowK(label, k) { row(label, r1[k], r2[k], r3[k]); }

const colW = NW + DW;
const totalW = L + SEP.length + NW + SEP.length + colW + SEP.length + colW;
const sep = "─".repeat(totalW);

const hdr =
  "Operación".padEnd(L) + SEP +
  "Stamper".padStart(NW) + SEP +
  "StamperLib (vs Stamper)".padEnd(colW) + SEP +
  "StamperOZ (vs Stamper)".padEnd(colW);

console.log();
console.log(hdr);
console.log(sep);

// Despliegue: para StamperLib se muestran biblioteca y contrato por separado.
row("Despliegue — biblioteca",
  null, sigLibDeployGas, null);
rowK("Despliegue — contrato", "deployGas");
row("Despliegue — total",
  r1.deployGas, r2.deployGas + sigLibDeployGas, r3.deployGas);

console.log(sep);
rowK("stamp() — éxito",      "stampOk");
rowK("stamp() — ya sellado", "stampRevert");

console.log(sep);
rowK("stampSigned() — éxito",       "stampSignedOk");
rowK("stampSigned() — ya sellado",  "stampSignedRev");
rowK("stampSigned() — firma corta", "stampSignedBad");
rowK("stampSigned() — v inválido",  "stampSignedInv");

console.log(sep);

// Firma maleada: Stamper y StamperLib la aceptan; StamperOZ la rechaza.
rowK("stampSigned() — maleada", "stampSignedMal");
const malNote = (r) => r.acceptsMalleable ? "aceptada" : "rechazada";
console.log(
  "".padEnd(L) + SEP +
  malNote(r1).padStart(NW) + SEP +
  malNote(r2).padEnd(colW) + SEP +
  malNote(r3).padEnd(colW)
);

console.log();
console.log("StamperLib: recoverSigner se invoca vía DELEGATECALL a SignatureLib.");
console.log("StamperOZ:  ECDSA.recover de OpenZeppelin es internal (inlined).");
console.log();
