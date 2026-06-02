import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { MerkleTree } from "merkletreejs";
import { ethers, keccak256 } from "ethers";
import { getDb, insertProposalsDb } from "../database.js";
import { ERROR_REGISTRY } from "../errors.js";
import { factoryContract } from "../api.js";

const urlNodo = "http://127.0.0.1:8545";

const CFP_FACTORY_ADDRESS = process.env.CFP_FACTORY_ADDRESS;
const CFP_MNEMONIC = process.env.CFP_MNEMONIC;

const FACTORY_ABI_ADDRESS =
  "../../contracts/artifacts/contracts/CFPFactory.sol/CFPFactory.json";
const CFP_ABI_ADDRESS = "../../contracts/artifacts/contracts/CFP.sol/CFP.json";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const abiPath = path.join(__dirname, FACTORY_ABI_ADDRESS);
const abiCfpPath = path.join(__dirname, CFP_ABI_ADDRESS);

const artifactRaw = fs.readFileSync(abiPath, "utf8");
const artifactJson = JSON.parse(artifactRaw);
const factoryABI = artifactJson.abi;

const artifactRawCfp = fs.readFileSync(abiCfpPath, "utf8");
const artifactJsonCfp = JSON.parse(artifactRawCfp);
const cfpABI = artifactJsonCfp.abi;
/*
const provider = new ethers.JsonRpcProvider(urlNodo, null, {
  cacheTimeout: -1,
});

const wallet = ethers.Wallet.fromPhrase(CFP_MNEMONIC, provider);

const factoryContract = new ethers.Contract(
  CFP_FACTORY_ADDRESS,
  factoryABI,
  wallet,
);
*/
export async function registerProposal(req, res) {
  const { callId, title, description, files } = req.body;
  let proposal;
  let proofObject = {};
  const db = getDb();

  const callIdLower = callId.toLowerCase();
  const titleHash = ethers.keccak256(ethers.toUtf8Bytes(title.trim()));
  const descriptionHash = ethers.keccak256(
    ethers.toUtf8Bytes((description ?? "").trim()),
  );

  try {
    let hojas = [callIdLower, titleHash, descriptionHash, ...files.map(f => f.toLowerCase())];
    //console.log(...files);

    const newMerkelTree = createMerkleTreeManual(hojas);
    proposal = newMerkelTree.proposalId;
    proofObject = newMerkelTree.proof;
    /*const buffersHoja = hojas.map((leaf) =>
      keccak256(Buffer.from(ethers.getBytes(leaf))),
    );

    const tree = new MerkleTree(buffersHoja,keccak256, {
      sortPairs: true,
    });

    proposal = tree.getHexRoot();
    //ahora tengo que armar el diccionario de proof
    proofObject = {};
    for (const leaf of hojas) {
      const leafBuffer = keccak256(Buffer.from(ethers.getBytes(leaf)));
      proofObject[leaf] = tree.getHexProof(leafBuffer);
    }*/
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }

  try {
    const tx = await factoryContract.registerProposal(callId, proposal);
    // await tx.wait();

    const coreKeys = [callIdLower, titleHash, descriptionHash];
    const storedProof = {};
    for (const key of coreKeys) {
      storedProof[key] = proofObject[key];
    }

    await insertProposalsDb(
      db,
      proposal,
      callId,
      title,
      description,
      storedProof,
    );
    res.status(201).json({
      id: "OK",
      message: "OK",
      proposalId: proposal,
      proof: proofObject,
    });
  } catch (error) {
    if (
      error.code === "CALL_EXCEPTION" &&
      error.reason === "El llamado no existe"
    ) {
      return res.status(404).json({
        id: "CALLID_NOT_FOUND",
        message: "El llamado no existe",
      });
    }

    if (
      error.code === "CALL_EXCEPTION" &&
      error.reason === "La propuesta ya ha sido registrada"
    ) {
      return res.status(403).json({
        id: "ALREADY_REGISTERED",
        message: "La propuesta ya ha sido registrada",
      });
    }
    console.error(error);
    return res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }
}

function hashPair(a, b) {
  const min = a < b ? a : b;
  const max = a < b ? b : a;
  return ethers.keccak256(min + max.slice(2));
}

function createMerkleTreeManual(rawLeaves) {
  const leaves = rawLeaves.map((l) => l.toLowerCase()).sort();
  const n = leaves.length;
  const proofs = {};
  for (const leaf of leaves) { //para cada hoja creo una prueba
    proofs[leaf] = [];
  }

  if (n === 1) { //chequeo por lasw dudas para que no se rompa en la siguiente linea
    return { proposalId: leaves[0], proof: proofs };
  }

  //el tamano del arbol total va a ser de 2n-1
  //por las dudas se rellena con null porque por ahi los map y eso hacen bochinche
  const tree = new Array(2 * n - 1).fill(null);

  // Hojas al fondo del árbol en orden inverso
  for (let i = 0; i < n; i++) {
    tree[2 * n - 2 - i] = leaves[i];
  }

  // Nodos internos de abajo hacia arriba
  for (let i = n - 2; i >= 0; i--) {
    tree[i] = hashPair(tree[2 * i + 1], tree[2 * i + 2]);
  }

  // Pruebas de Merkle caminando desde cada hoja hacia la raíz
  for (let leafIdx = 0; leafIdx < n; leafIdx++) {
    let pos = 2 * n - 2 - leafIdx;
    while (pos > 0) { //raiz, inidice = 0
      const siblingIdx = pos % 2 === 0 ? pos - 1 : pos + 1; //encontramos al hermano,
      //hijos izquierdos quedan en indices impares, hermano derecho esta en pos + 1
      //hijos derechos siempre quedan en índices pares, Su hermano izquierdo está en pos - 1
      proofs[leaves[leafIdx]].push(tree[siblingIdx]); //guardamos el hash de su hermano
      pos = Math.floor((pos - 1) / 2); //pasamos de nodo hijo a su nodo padre
    }
  }

  return { proposalId: tree[0], proof: proofs };
}
