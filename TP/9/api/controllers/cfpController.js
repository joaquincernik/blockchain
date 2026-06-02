import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { MerkleTree } from "merkletreejs";
import { ethers } from "ethers";
import {
  getDb,
  insertCallsDb,
  getCallsDb,
  getProposalsDb,
} from "../database.js";
import { ERROR_REGISTRY } from "../errors.js";
import { factoryContract, wallet } from "../api.js";


const urlNodo = "http://127.0.0.1:8545";

const CREATE_PREFIX = "createPOST";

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

/*const provider = new ethers.JsonRpcProvider(urlNodo, null, {
  cacheTimeout: -1,
});

const wallet = ethers.Wallet.fromPhrase(CFP_MNEMONIC, provider);

const factoryContract = new ethers.Contract(
  CFP_FACTORY_ADDRESS,
  factoryABI,
  wallet,
);*/

export async function create(req, res) {
  const { callId, title, description, signature } = req.body;
  //primero check de que callId sea correcto
  let callIdCorrecto = ethers.keccak256(
    ethers.encodeRlp([
      ethers.toUtf8Bytes(title.trim()),
      ethers.toUtf8Bytes((description ?? "").trim()),
    ]),
  );

  if (callId !== callIdCorrecto) {
    return res.status(ERROR_REGISTRY["INVALID_CALLID"].status).json({
      id: "INVALID_CALLID",
      message: ERROR_REGISTRY["INVALID_CALLID"].message,
    });
  }

  if (!ethers.isHexString(signature) || ethers.getBytes(signature).length !== 65) {
    return res.status(ERROR_REGISTRY["INVALID_SIGNATURE"].status).json({
      id: "INVALID_SIGNATURE",
      message: ERROR_REGISTRY["INVALID_SIGNATURE"].message,
    });
  }
  const payloadHex = ethers.solidityPacked(
    ["string", "address", "bytes32"],
    [CREATE_PREFIX, CFP_FACTORY_ADDRESS, callId],
  ); //aca concateno todo
  const messageBytes = ethers.getBytes(payloadHex);
  let msgSignerAddress;
  try {
    msgSignerAddress = ethers.verifyMessage(messageBytes, signature); //aca descubro quien firmo ese message
    // console.log(`Firma verificada. Creador asignado: ${msgSignerAddress}`);
  } catch (e) {
    // console.error(e);
    return res.status(ERROR_REGISTRY["INVALID_SIGNATURE"].status).json({
      id: "INVALID_SIGNATURE",
      message: ERROR_REGISTRY["INVALID_SIGNATURE"].message,
    });
  }
  //check de que este athorized
  const authorized = await factoryContract.isAuthorized(msgSignerAddress.toLowerCase());
  if (!authorized)
    return res.status(ERROR_REGISTRY["UNAUTHORIZED"].status).json({
      id: "UNAUTHORIZED",
      message: ERROR_REGISTRY["UNAUTHORIZED"].message,
    });

  try {
    const db = getDb();
    await insertCallsDb(db, callId, title, description);
  } catch (error) {
    return res.status(ERROR_REGISTRY["ALREADY_CREATED"].status).json({
      id: "ALREADY_CREATED",
      message: ERROR_REGISTRY["ALREADY_CREATED"].message,
    });
    console.error(error);
  }

  res.status(201).json({
    id: "OK",
    message: "OK",
  });
}

export async function callId(req, res) {
  const callId = req.params.call_id;
  const db = getDb();

  if (!ethers.isHexString(callId, 32))
    return res.status(ERROR_REGISTRY["INVALID_CALLID"].status).json({
      id: "INVALID_CALLID",
      message: ERROR_REGISTRY["INVALID_CALLID"].message,
    });

  try {
    let call = await getCallsDb(db, callId);
    if (!call) {
      return res.status(404).json({
        id: "CALLID_NOT_FOUND",
        message: "El llamado no existe",
      });
    }
    if (call.status === "pending") {
      return res.status(200).json({
        title: call.title,
        description: call.description,
        status: call.status,
      });
    } else if (call.status === "created") {
      const callData = await factoryContract.calls(callId);
      return res.status(200).json({
        title: call.title,
        description: call.description,
        status: call.status,
        creator: callData.creator,
        cfp: callData.cfp,
      });
    }
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }
}

export async function verifyMerkel(req, res) {
  const { proposalId, leaf, proof } = req.body;

  if (!proposalId || !leaf || proof === undefined || proof === null) {
    return res.status(ERROR_REGISTRY["MISSING_FIELD"].status).json({
      id: "MISSING_FIELD",
      message: ERROR_REGISTRY["MISSING_FIELD"].message,
    });
  }
  if (!Array.isArray(proof)) {
    return res.status(ERROR_REGISTRY["INVALID_PROPOSAL"].status).json({
      id: "INVALID_PROPOSAL",
      message: ERROR_REGISTRY["INVALID_PROPOSAL"].message,
    });
  }

  if (!ethers.isHexString(proposalId, 32)) {
    return res.status(ERROR_REGISTRY["INVALID_PROPOSAL"].status).json({
      id: "INVALID_PROPOSAL",
      message: ERROR_REGISTRY["INVALID_PROPOSAL"].message,
    });
  }

  if (!ethers.isHexString(leaf, 32)) {
    return res.status(ERROR_REGISTRY["INVALID_PROPOSAL"].status).json({
      id: "INVALID_PROPOSAL",
      message: ERROR_REGISTRY["INVALID_PROPOSAL"].message,
    });
  }

  for (const p of proof) {
    if (typeof p !== "string" || !ethers.isHexString(p, 32)) {
      return res.status(ERROR_REGISTRY["INVALID_PROPOSAL"].status).json({
        id: "INVALID_PROPOSAL",
        message: ERROR_REGISTRY["INVALID_PROPOSAL"].message,
      });
    }
  }

  if (proof.length > 7) {
    return res.status(ERROR_REGISTRY["PROOF_TOO_LONG"].status).json({
      id: "PROOF_TOO_LONG",
      message: ERROR_REGISTRY["PROOF_TOO_LONG"].message,
    });
  }

  try {
    const rootHex = proposalId.toLowerCase();
    const leafHex = leaf.toLowerCase();
    const proofHex = proof.map((p) => p.toLowerCase());

    const isValid = verifyMerkleProofManual(proofHex, rootHex, leafHex)
    /*const customHashFn = (data) =>
      Buffer.from(ethers.getBytes(ethers.keccak256(data)));

    const isValid = MerkleTree.verify(
      proofHex,
      leafHex,
      rootHex,
      customHashFn,
      { sortPairs: true },
    );*/

    return res.status(200).json({ id: "OK", message: "OK", valid: isValid });
  } catch (error) {
    console.error("Error en verifyProof:", error);
    return res.status(500).json({ message: "INTERNAL_ERROR" });
  }
}

export async function proposalData(req, res) {
  const callId = req.params.call_id;
  const proposal = req.params.proposal;
  const db = getDb();

  if (!ethers.isHexString(callId, 32))
    return res.status(400).json({
      id: "INVALID_CALLID",
      message: "Identificador de llamado incorrecto",
    });

  if (!ethers.isHexString(proposal, 32))
    return res.status(400).json({
      id: "INVALID_PROPOSAL",
      message: "Formato de propuesta incorrecto",
    });

  let cfp;

  try {
    cfp = await factoryContract.calls(callId);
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
    console.error(error);
    return res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }
  try {
    if (cfp.creator === ethers.ZeroAddress) {
      return res.status(404).json({
        id: "CALLID_NOT_FOUND",
        message: "El llamado no existe",
      });
    }
    const cfpContract = new ethers.Contract(
      cfp.cfp, // Dirección real del contrato CFP de este llamado
      cfpABI, // El ABI de tu archivo CFP.sol
      wallet,
    );

    const proposalData = await cfpContract.proposalData(proposal);
    if (proposalData.sender === ethers.ZeroAddress) {
      return res.status(404).json({
        id: "PROPOSAL_NOT_FOUND",
        message: "La propuesta no existe",
      });
    }
    const isoDateString = new Date(
      Number(proposalData.timestamp) * 1000,
    ).toISOString();

    let blockNumber = Number(proposalData.blockNumber);
    let sender = proposalData.sender;
    let timestamp = isoDateString;
    let proposalDb = await getProposalsDb(db, callId, proposal);
    if (!proposalDb) {
      res.status(200).json({
        blockNumber,
        sender,
        timestamp,
        estado: "open",
      });
    } else {
      let proof = JSON.parse(proposalDb.proof);
      const titleHash = ethers.keccak256(ethers.toUtf8Bytes(proposalDb.title.trim()));
      let descHash = '';
      if(proposalDb.description)
        descHash = ethers.keccak256(ethers.toUtf8Bytes(proposalDb.description.trim()));
      
      res.status(200).json({
        blockNumber,
        sender,
        timestamp,
        proof,
        estado: proposalDb.status,
        callId,
        title: proposalDb.title,
        titleHash,
        description: proposalDb.description,
        descHash,
      });
    }
    // no esta en la db
  } catch (e) {
    console.error(e);
    return res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }
}

export async function closingTime(req, res) {
  const callId = req.params.call_id;

  if (!ethers.isHexString(callId, 32))
    return res.status(400).json({
      id: "INVALID_CALLID",
      message: "Identificador de llamado incorrecto",
    });

  try {
    const cfp = await factoryContract.calls(callId);

    if (cfp.creator === ethers.ZeroAddress) {
      console.log(cfp.creator);
      return res.status(404).json({
        id: "CALLID_NOT_FOUND",
        message: "El llamado no existe",
      });
    }
    const cfpContract = new ethers.Contract(
      cfp.cfp, // Dirección real del contrato CFP de este llamado
      cfpABI, // El ABI de tu archivo CFP.sol
      wallet,
    );
    const closingTime = await cfpContract.closingTime();

    // Multiplicamos por 1000 porque JavaScript trabaja en milisegundos
    const isoDateString = new Date(Number(closingTime) * 1000).toISOString();

    res.status(200).json({
      closingTime: isoDateString,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }
}

export function contractAddress(req, res) {
  res.status(200).json({
    address: factoryContract.target,
  });
}
export async function contractOwner(req, res) {
  try {
    const ownerAddress = await factoryContract.owner();

    return res.status(200).json({
      address: ownerAddress,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno del servidor",
    });
  }
}
function verifyMerkleProofManual(proof, root, leaf) {
  let current = leaf.toLowerCase();
  const targetRoot = root.toLowerCase();

  for (const sibling of proof) {
    const s = sibling.toLowerCase();

    // Ordenamiento de parejas idéntico al del contrato inteligente
    const min = current < s ? current : s;
    const max = current < s ? s : current;

    // Recomputar el hash del nodo padre en este nivel
    current = ethers.keccak256(min + max.slice(2));
  }

  // Si el camino nos llevó exactamente al hash raíz, la prueba es válida
  return current === targetRoot;
}