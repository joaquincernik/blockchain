/**
 * Despliega CFPFactory + CFPToken + stack ENS completo en un nodo local.
 *
 * Uso:
 *   node scripts/deploy.js [rpc_url]
 *
 * Por defecto conecta a http://127.0.0.1:8545 con la cuenta derivada de
 * CFP_MNEMONIC. La cuenta admin se deriva de CFP_MNEMONIC_ADMIN.
 *
 * Despliega:
 *   - CFPFactory
 *   - CFPToken (ERC-20, 0.1 ETH/token)
 *   - ENSRegistry
 *   - PublicResolver (resolutor ENS)
 *   - ReverseRegistrar (resolución inversa)
 *   - 2x FIFSRegistrar (usuarios.cfp, llamados.cfp)
 *
 * Configura el árbol ENS:
 *   0x000...000 (root) → owner: deployer
 *   ├── cfp → owner: deployer (owner del CFPFactory)
 *   │   ├── usuarios → owner: FIFSRegistrarUsuarios
 *   │   └── llamados → owner: FIFSRegistrarLlamados
 *   └── reverse → owner: deployer
 *       └── addr → owner: ReverseRegistrar
 */

import { ethers as ethersLib } from "ethers";
import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

const RPC_URL = process.argv[2] ?? "http://127.0.0.1:8545";
const MNEMONIC = process.env.CFP_MNEMONIC;
const MNEMONIC_ADMIN =
  process.env.CFP_MNEMONIC_ADMIN ??
  "vague sister random solution wagon style mom alter truly code wisdom winter";

function loadArtifact(name) {
  return JSON.parse(
    readFileSync(
      join(__dirname, `../artifacts/contracts/${name}.sol/${name}.json`),
      "utf8",
    ),
  );
}

function labelHash(label) {
  return ethersLib.keccak256(ethersLib.toUtf8Bytes(label));
}

const provider = new ethersLib.JsonRpcProvider(RPC_URL, undefined, {
  cacheTimeout: -1,
});
const deployer = ethersLib.HDNodeWallet.fromPhrase(MNEMONIC).connect(provider);

const walletApi =
  ethersLib.HDNodeWallet.fromPhrase(MNEMONIC_ADMIN).connect(provider);
const mnemonicApi = walletApi.mnemonic.phrase;
const adminAddress = walletApi.address;

console.log(
  `Deploying CFPFactory + ENS stack from ${deployer.address} on ${RPC_URL}...`,
);

// ── 1. Desplegar CFPFactory ────────────────────────────────────────────────

const factoryArtifact = loadArtifact("CFPFactory");
const factory = new ethersLib.ContractFactory(
  factoryArtifact.abi,
  factoryArtifact.bytecode,
  deployer,
);
const cfpFactory = await factory.deploy(adminAddress);
await cfpFactory.waitForDeployment();
const cfpFactoryAddress = await cfpFactory.getAddress();
console.log(`CFPFactory deployed at: ${cfpFactoryAddress}`);

// ── 2. Desplegar CFPToken ─────────────────────────────────────────────────

const tokenArtifact = loadArtifact("CFPToken");
const tokenFactory = new ethersLib.ContractFactory(
  tokenArtifact.abi,
  tokenArtifact.bytecode,
  deployer,
);
const cfptToken = await tokenFactory.deploy(
  "CFP Token",
  "CFPT",
  ethersLib.parseEther("0.1"),
);
await cfptToken.waitForDeployment();
const tokenAddress = await cfptToken.getAddress();
console.log(`CFPToken deployed at: ${tokenAddress}`);

// ── 3. Desplegar contratos ENS ─────────────────────────────────────────────

const ensRegistryArtifact = loadArtifact("ENSRegistry");
const publicResolverArtifact = loadArtifact("PublicResolver");
const reverseRegistrarArtifact = loadArtifact("ReverseRegistrar");
const fifsRegistrarArtifact = loadArtifact("FIFSRegistrar");

const ensRegistry = await new ethersLib.ContractFactory(
  ensRegistryArtifact.abi,
  ensRegistryArtifact.bytecode,
  deployer,
).deploy();
await ensRegistry.waitForDeployment();
const ensRegistryAddress = await ensRegistry.getAddress();
console.log(`ENSRegistry deployed at: ${ensRegistryAddress}`);

const publicResolver = await new ethersLib.ContractFactory(
  publicResolverArtifact.abi,
  publicResolverArtifact.bytecode,
  deployer,
).deploy(ensRegistryAddress);
await publicResolver.waitForDeployment();
const publicResolverAddress = await publicResolver.getAddress();
console.log(`PublicResolver deployed at: ${publicResolverAddress}`);

const reverseRegistrar = await new ethersLib.ContractFactory(
  reverseRegistrarArtifact.abi,
  reverseRegistrarArtifact.bytecode,
  deployer,
).deploy(ensRegistryAddress);
await reverseRegistrar.waitForDeployment();
const reverseRegistrarAddress = await reverseRegistrar.getAddress();
console.log(`ReverseRegistrar deployed at: ${reverseRegistrarAddress}`);

// Dos FIFSRegistrars: uno para usuarios.cfp y otro para llamados.cfp
const usuariosRegistrar = await new ethersLib.ContractFactory(
  fifsRegistrarArtifact.abi,
  fifsRegistrarArtifact.bytecode,
  deployer,
).deploy(ensRegistryAddress, ethersLib.namehash("usuarios.cfp"));
await usuariosRegistrar.waitForDeployment();
const usuariosRegistrarAddress = await usuariosRegistrar.getAddress();
console.log(
  `FIFSRegistrar (usuarios.cfp) deployed at: ${usuariosRegistrarAddress}`,
);

const llamadosRegistrar = await new ethersLib.ContractFactory(
  fifsRegistrarArtifact.abi,
  fifsRegistrarArtifact.bytecode,
  deployer,
).deploy(ensRegistryAddress, ethersLib.namehash("llamados.cfp"));
await llamadosRegistrar.waitForDeployment();
const llamadosRegistrarAddress = await llamadosRegistrar.getAddress();
console.log(
  `FIFSRegistrar (llamados.cfp) deployed at: ${llamadosRegistrarAddress}`,
);

// ── 3. Configurar árbol de nodos ENS ───────────────────────────────────────

const ZERO_HASH = ethersLib.ZeroHash;

// Root → "cfp" (TLD) → owner: deployer (mismo que CFPFactory owner)
const cfpNode = await ensRegistry.setSubnodeOwner(
  ZERO_HASH,
  labelHash("cfp"),
  deployer.address,
);
console.log("\nÁrbol ENS configurado:");

// "cfp" → "usuarios" → owner: FIFSRegistrar de usuarios
const usuariosNode = await ensRegistry.setSubnodeOwner(
  ethersLib.namehash("cfp"),
  labelHash("usuarios"),
  usuariosRegistrarAddress,
);

// "cfp" → "llamados" → owner: FIFSRegistrar de llamados
const llamadosNode = await ensRegistry.setSubnodeOwner(
  ethersLib.namehash("cfp"),
  labelHash("llamados"),
  llamadosRegistrarAddress,
);

// root → "reverse" → owner: deployer
await ensRegistry.setSubnodeOwner(
  ZERO_HASH,
  labelHash("reverse"),
  deployer.address,
);

// "reverse" → "addr" → owner: ReverseRegistrar
await ensRegistry.setSubnodeOwner(
  ethersLib.namehash("reverse"),
  labelHash("addr"),
  reverseRegistrarAddress,
);

// Configurar resolutor por defecto del ReverseRegistrar
await reverseRegistrar.setDefaultResolver(publicResolverAddress);

console.log("  cfp (TLD) → owner: deployer");
console.log("  usuarios.cfp → owner: FIFSRegistrarUsuarios");
console.log("  llamados.cfp → owner: FIFSRegistrarLlamados");
console.log("  addr.reverse → owner: ReverseRegistrar");

// ── 5. Registrar ENS del admin como usuario ──────────────────────────────

const adminFullEns = "admin.usuarios.cfp";

// Registrar "admin" bajo usuarios.cfp usando el FIFSRegistrar existente
const fifsRegistrar = new ethersLib.Contract(
  usuariosRegistrarAddress,
  fifsRegistrarArtifact.abi,
  deployer,
);
const tx1 = await fifsRegistrar.register(labelHash("admin"), adminAddress);
await tx1.wait();
console.log(`\nadmin → registrado en usuarios.cfp`);

// Configurar resolutor y addr usando la wallet del admin (es el owner del subnode)
const adminUsrNode = ethersLib.namehash("admin.usuarios.cfp");
const ensAsAdmin = ensRegistry.connect(walletApi);
const tx2 = await ensAsAdmin.setResolver(adminUsrNode, publicResolverAddress);
await tx2.wait();
const resolverAsAdmin = new ethersLib.Contract(
  publicResolverAddress,
  publicResolverArtifact.abi,
  walletApi,
);
const tx3 = await resolverAsAdmin.setAddr(adminUsrNode, adminAddress);
await tx3.wait();
console.log(`${adminAddress} → ${adminFullEns} (resolución directa)`);

// Configurar resolución inversa (puede ser desde cualquier wallet)
const reverseRegistrarAsDeployer = new ethersLib.Contract(
  reverseRegistrarAddress,
  reverseRegistrarArtifact.abi,
  deployer,
);
const tx4 = await reverseRegistrarAsDeployer.setNameFor(
  adminAddress,
  adminFullEns,
);
await tx4.wait();
console.log(`${adminAddress} → ${adminFullEns} (resolución inversa)`);

// ── 6. Variables de entorno ────────────────────────────────────────────────

console.log(`\nExport para el TP:`);
console.log(`  export CFP_FACTORY_ADDRESS=${cfpFactoryAddress}`);
console.log(`  export CFP_MNEMONIC_ADMIN="${mnemonicApi}"`);
console.log(`  export CFP_ADMIN_ADDRESS=${adminAddress}`);
console.log(`  export CFP_MNEMONIC="${MNEMONIC}"`);
console.log(`  export CFP_ENS_REGISTRY=${ensRegistryAddress}`);
console.log(`  export CFP_ENS_RESOLVER=${publicResolverAddress}`);
console.log(`  export CFP_ENS_REVERSE_REGISTRAR=${reverseRegistrarAddress}`);
console.log(`  export CFP_ENS_USUARIOS_REGISTRAR=${usuariosRegistrarAddress}`);
console.log(`  export CFP_ENS_LLAMADOS_REGISTRAR=${llamadosRegistrarAddress}`);
console.log(`  export CFP_TOKEN_ADDRESS=${tokenAddress}`);
