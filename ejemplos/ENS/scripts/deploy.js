/**
 * Despliega y configura el stack ENS completo en una red local.
 *
 * Uso:
 *   npx hardhat node                                     (terminal 1)
 *   npx hardhat run scripts/deploy.js --network localhost
 */

import hre from "hardhat";
import { namehash, keccak256, toUtf8Bytes, ZeroHash } from "ethers";

function labelHash(label) {
  return keccak256(toUtf8Bytes(label));
}

async function main() {
  const connection = await hre.network.connect();
  const ethers = connection.ethers;

  const [owner, alice, bob] = await ethers.getSigners();

  // ── 1. Desplegar contratos ────────────────────────────────────────────────

  const registry         = await (await ethers.getContractFactory("ENSRegistry")).deploy();
  const registrar        = await (await ethers.getContractFactory("FIFSRegistrar")).deploy(registry.target, namehash("iua"));
  const reverseRegistrar = await (await ethers.getContractFactory("ReverseRegistrar")).deploy(registry.target);
  const resolver         = await (await ethers.getContractFactory("PublicResolver")).deploy(registry.target);
  const demo             = await (await ethers.getContractFactory("ENSDemo")).deploy(registry.target);

  console.log("ENSRegistry:     ", registry.target);
  console.log("FIFSRegistrar:   ", registrar.target);
  console.log("ReverseRegistrar:", reverseRegistrar.target);
  console.log("PublicResolver:  ", resolver.target);
  console.log("ENSDemo:         ", demo.target);

  // ── 2. Configurar árbol de nodos ──────────────────────────────────────────

  await registry.setSubnodeOwner(ZeroHash, labelHash("iua"), registrar.target);
  await registry.setSubnodeOwner(ZeroHash, labelHash("reverse"), owner.address);
  await registry.setSubnodeOwner(namehash("reverse"), labelHash("addr"), reverseRegistrar.target);
  await reverseRegistrar.setDefaultResolver(resolver.target);

  console.log("\nÁrbol de nodos configurado");

  // ── 3. Registrar nombres ──────────────────────────────────────────────────

  await registrar.register(labelHash("alice"), alice.address);
  const aliceNode = namehash("alice.iua");
  await registry.connect(alice).setResolver(aliceNode, resolver.target);
  await resolver.connect(alice).setAddr(aliceNode, alice.address);
  await resolver.connect(alice).setText(aliceNode, "url", "https://alice.example.com");
  await resolver.connect(alice).setText(aliceNode, "avatar", "https://alice.example.com/avatar.png");
  await reverseRegistrar.connect(alice).setName("alice.iua");
  console.log("- alice.iua ->", alice.address);

  await registrar.register(labelHash("bob"), bob.address);
  const bobNode = namehash("bob.iua");
  await registry.connect(bob).setResolver(bobNode, resolver.target);
  await resolver.connect(bob).setAddr(bobNode, bob.address);
  console.log("- bob.iua   ->", bob.address);

  // ── 4. Verificación ───────────────────────────────────────────────────────

  console.log("\nVerificación:");
  console.log("  addr(alice.iua)       =", await resolver.addr(aliceNode));
  console.log("  addr(bob.iua)         =", await resolver.addr(bobNode));
  console.log("  text(alice.iua, url)  =", await resolver.text(aliceNode, "url"));
  const reverseNode = namehash(alice.address.slice(2).toLowerCase() + ".addr.reverse");
  console.log("  name(<alice>.addr.rev) =", await resolver.name(reverseNode));
  console.log("  ENSDemo.resolve(alice) =", await demo.resolve(aliceNode));
}

main().catch((err) => { console.error(err); process.exit(1); });
