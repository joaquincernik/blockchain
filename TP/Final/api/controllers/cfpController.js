import path from "path";
import fs from "fs";
import { mkdir } from "fs/promises";
import { fileURLToPath } from "url";
import { ethers } from "ethers";
import multer from "multer";
import { getDb } from "../database/database.js";
import * as callsRepository from "../database/repository/callsRepository.js";
import * as proposalRepository from "../database/repository/proposalRepository.js";
import * as deliveryRepository from "../database/repository/deliveryRepository.js";
import { ERROR_REGISTRY } from "../utils/errors.js";
import { domain, factoryContract, wallet } from "../api.js";
import { verifyMerkleProofManual, createMerkleTreeManual } from "../utils/merkel.js";
import { batchReverseResolve, reverseResolve } from "../utils/ens.js";

const UPLOADS_DIR = path.resolve("uploads");

const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const dir = path.join(UPLOADS_DIR, "tmp", String(Date.now()));
    await mkdir(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    cb(null, file.originalname);
  },
});

export const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB total
});
const CREATE_PREFIX = "createPOST";

const CFP_FACTORY_ADDRESS = process.env.CFP_FACTORY_ADDRESS;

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

  if (
    !ethers.isHexString(signature) ||
    ethers.getBytes(signature).length !== 65
  ) {
    return res.status(ERROR_REGISTRY["INVALID_SIGNATURE"].status).json({
      id: "INVALID_SIGNATURE",
      message: ERROR_REGISTRY["INVALID_SIGNATURE"].message,
    });
  }

  //armado de la 712
  const types = {
    CreateRequest: [
      { name: "operation", type: "string" },
      { name: "contract", type: "address" },
      { name: "callId", type: "bytes32" },
    ],
  };
  const message = {
    operation: "create",
    contract: CFP_FACTORY_ADDRESS.toLowerCase(),
    callId: callId.toLowerCase(),
  };

  let msgSignerAddress;

  try {
    msgSignerAddress = ethers.verifyTypedData(
      domain,
      types,
      message,
      signature,
    ); //aca descubro quien firmo ese message
    // console.log(`Firma verificada. Creador asignado: ${msgSignerAddress}`);
  } catch (e) {
    // console.error(e);
    return res.status(ERROR_REGISTRY["INVALID_SIGNATURE"].status).json({
      id: "INVALID_SIGNATURE",
      message: ERROR_REGISTRY["INVALID_SIGNATURE"].message,
    });
  }
  //check de que este athorized
  const authorized = await factoryContract.isAuthorized(
    msgSignerAddress.toLowerCase(),
  );
  if (!authorized)
    return res.status(ERROR_REGISTRY["UNAUTHORIZED"].status).json({
      id: "UNAUTHORIZED",
      message: ERROR_REGISTRY["UNAUTHORIZED"].message,
    });

  try {
    const db = getDb();
    await callsRepository.syncCallsDb(db, callId, title, description);
    await callsRepository.deleteCallTemporalDb(db, callId);
  } catch (error) {
    if (error.message === "ALREADY_CREATED") {
      return res.status(ERROR_REGISTRY["ALREADY_CREATED"].status).json({
        id: "ALREADY_CREATED",
        message: ERROR_REGISTRY["ALREADY_CREATED"].message,
      });
    }
    console.error(error);
    return res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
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
    let call = await callsRepository.getCallsDb(db, callId);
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
    } else {
      const callData = await factoryContract.calls(callId);
      const { reverseResolve } = await import("../utils/ens.js");
      const creatorName = await reverseResolve(callData.creator);
      let guaranteeAmount = "0";
      let tokenAddress = null;
      try {
        const cfpContract = new ethers.Contract(callData.cfp, cfpABI, wallet);
        const ga = await cfpContract.guaranteeAmount();
        guaranteeAmount = ga.toString();
        const tk = await cfpContract.token();
        if (tk !== ethers.ZeroAddress) tokenAddress = tk;
      } catch { /* empty */ }
      return res.status(200).json({
        title: call.title,
        description: call.description,
        status: call.status,
        creator: callData.creator,
        creatorName: creatorName || null,
        cfp: callData.cfp,
        guaranteeAmount,
        tokenAddress,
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

    const isValid = verifyMerkleProofManual(proofHex, rootHex, leafHex);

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
    let proposalDb = await proposalRepository.getProposalsDb(
      db,
      callId,
      proposal,
    );
    if (!proposalDb) {
      res.status(200).json({
        blockNumber,
        sender,
        timestamp,
        estado: "open",
      });
    } else {
      let proof = JSON.parse(proposalDb.proof);
      const titleHash = ethers.keccak256(
        ethers.toUtf8Bytes(proposalDb.title.trim()),
      );
      let descHash = "";
      if (proposalDb.description)
        descHash = ethers.keccak256(
          ethers.toUtf8Bytes(proposalDb.description.trim()),
        );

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

export async function callsGetAll(req, res) {
  try {
    const onchainCalls = [];
    const seenCallIds = new Set();
    const resolveCallOnChain = async (callId) => {
      const callData = await factoryContract.calls(callId);
      if (callData.creator === ethers.ZeroAddress) return;
      let closingTime = null;
      let guaranteeAmount = "0";
      let tokenAddress = null;
      try {
        const cfpContract = new ethers.Contract(callData.cfp, cfpABI, wallet);
        const ct = await cfpContract.closingTime();
        closingTime = new Date(Number(ct) * 1000).toISOString();
        const ga = await cfpContract.guaranteeAmount();
        guaranteeAmount = ga.toString();
        const tk = await cfpContract.token();
        if (tk !== ethers.ZeroAddress) tokenAddress = tk;
      } catch { /* empty */ }
      onchainCalls.push({ callId, creator: callData.creator, cfp: callData.cfp, closingTime, guaranteeAmount, tokenAddress });
    };

    // 1. Iterar creadores autorizados en la blockchain
    const count = Number(await factoryContract.creatorsCount());
    for (let i = 0; i < count; i++) {
      const creator = await factoryContract.creatorsList(i);
      const callCount = Number(await factoryContract.createdByCount(creator));
      for (let j = 0; j < callCount; j++) {
        const callId = await factoryContract.createdBy(creator, j);
        seenCallIds.add(callId.toLowerCase());
        await resolveCallOnChain(callId);
      }
    }

    // 2. Buscar en la BD llamados creados que no se encontraron en el paso 1
    //    (ej. creadores desautorizados que aún tienen llamados on-chain)
    const db = getDb();
    const dbCalls = await callsRepository.getAllCallsDb(db);
    for (const dbCall of dbCalls) {
      if (dbCall.status !== "created") continue;
      if (seenCallIds.has(dbCall.callId.toLowerCase())) continue;
      try {
        await resolveCallOnChain(dbCall.callId);
      } catch { /* empty */ }
    }

    // 3. Enriquecer con datos de la DB (title, description)
    const dbMap = {};
    for (const c of dbCalls) {
      dbMap[c.callId] = c;
    }

    const result = onchainCalls.map(c => ({
      callId: c.callId,
      title: dbMap[c.callId]?.title || null,
      description: dbMap[c.callId]?.description || null,
      status: "created",
      creator: c.creator,
      cfp: c.cfp,
      closingTime: c.closingTime,
      guaranteeAmount: c.guaranteeAmount || "0",
      tokenAddress: c.tokenAddress || null,
    }));

    // Enriquecer con nombres ENS
    const creatorAddrs = [...new Set(result.map(c => c.creator))];
    const ensNames = await batchReverseResolve(creatorAddrs);
    for (const c of result) {
      c.creatorName = ensNames.get(c.creator.toLowerCase()) || null;
    }

    res.status(200).json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({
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

export async function saveCallTemporal(req, res) {
  const { callId, creator, title, description, closingTimestamp } = req.body;
  const db = getDb();

  try {
    await callsRepository.insertCallTemporalDb(
      db,
      callId,
      creator.toLowerCase(),
      title.trim(),
      description.trim(),
      closingTimestamp,
    );
    res.status(200).json({ id: "OK" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ id: "INTERNAL_ERROR", message: "Error interno" });
  }
}

export async function getCallsTemporal(req, res) {
  const address = req.params.address.toLowerCase();
  const db = getDb();

  try {
    const records = await callsRepository.getCallsTemporalDb(db, address);
    res.status(200).json(
      records.map(r => ({
        callId: r.callId,
        creator: r.creator,
        title: r.title,
        description: r.description,
        closingTimestamp: r.closingTimestamp,
      })),
    );
  } catch (error) {
    console.error(error);
    res.status(500).json({ id: "INTERNAL_ERROR", message: "Error interno" });
  }
}

export async function getMyCalls(req, res) {
  const address = req.params.address.toLowerCase();
  const onchainCalls = [];
  const seenCallIds = new Set();

  const resolveCallOnChain = async (callId) => {
    const callData = await factoryContract.calls(callId);
    if (callData.creator === ethers.ZeroAddress) return;
    let closingTime = null;
    let guaranteeAmount = "0";
    let tokenAddress = null;
    try {
      const cfpContract = new ethers.Contract(callData.cfp, cfpABI, wallet);
      const ct = await cfpContract.closingTime();
      closingTime = new Date(Number(ct) * 1000).toISOString();
      const ga = await cfpContract.guaranteeAmount();
      guaranteeAmount = ga.toString();
      const tk = await cfpContract.token();
      if (tk !== ethers.ZeroAddress) tokenAddress = tk;
    } catch { /* empty */ }
    onchainCalls.push({ callId, creator: callData.creator, cfp: callData.cfp, closingTime, status: "created", guaranteeAmount, tokenAddress });
  };

  try {
    // 1. Leer llamados on-chain de este creador
    const callCount = Number(await factoryContract.createdByCount(address));
    for (let i = 0; i < callCount; i++) {
      const callId = await factoryContract.createdBy(address, i);
      seenCallIds.add(callId.toLowerCase());
      await resolveCallOnChain(callId);
    }

    // 2. Enriquecer con DB
    const db = getDb();
    const dbCalls = await callsRepository.getAllCallsDb(db);
    const dbMap = {};
    for (const c of dbCalls) {
      dbMap[c.callId] = c;
    }

    // 3. Leer temporales (pendientes)
    const temporalCalls = await callsRepository.getCallsTemporalDb(db, address);
    const pendingCalls = temporalCalls
      .filter(tc => !seenCallIds.has(tc.callId.toLowerCase()))
      .map(tc => ({
        callId: tc.callId,
        title: tc.title,
        description: tc.description,
        status: "pending",
        creator: address,
        cfp: null,
        closingTime: new Date(Number(tc.closingTimestamp) * 1000).toISOString(),
      }));

    const result = [
      ...pendingCalls,
      ...onchainCalls.map(c => ({
        callId: c.callId,
        title: dbMap[c.callId]?.title || null,
        description: dbMap[c.callId]?.description || null,
        status: c.status,
        creator: c.creator,
        cfp: c.cfp,
        closingTime: c.closingTime,
        guaranteeAmount: c.guaranteeAmount || "0",
        tokenAddress: c.tokenAddress || null,
      })),
    ];

    // Enriquecer con nombres ENS
    const creatorAddrs = [...new Set(result.map(c => c.creator))];
    const ensNames = await batchReverseResolve(creatorAddrs);
    for (const c of result) {
      c.creatorName = ensNames.get(c.creator.toLowerCase()) || null;
    }

    res.status(200).json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ id: "INTERNAL_ERROR", message: "Error interno" });
  }
}

export async function deliverPostClose(req, res) {
  const { callId } = req.params;
  const receiptFile = req.files?.receipt?.[0];
  const uploadedFiles = req.files?.files;

  if (!receiptFile) {
    return res.status(ERROR_REGISTRY["MISSING_FIELD"].status).json({
      id: "MISSING_FIELD",
      message: "Campo requerido ausente: receipt",
    });
  }

  let receipt;
  try {
    const receiptJson = fs.readFileSync(receiptFile.path, "utf8");
    receipt = JSON.parse(receiptJson);
  } catch {
    return res.status(400).json({ id: "INVALID_PROPOSAL", message: "Recibo JSON inválido" });
  } finally {
    try { fs.unlinkSync(receiptFile.path); } catch {}
  }

  if (!receipt.proposalId || !receipt.callId || !receipt.proof || !receipt.data) {
    return res.status(400).json({ id: "INVALID_PROPOSAL", message: "Recibo incompleto" });
  }

  try {
    const callData = await factoryContract.calls(callId);
    if (callData.creator === ethers.ZeroAddress) {
      return res.status(ERROR_REGISTRY["CALLID_NOT_FOUND"].status).json({
        id: "CALLID_NOT_FOUND",
        message: ERROR_REGISTRY["CALLID_NOT_FOUND"].message,
      });
    }

    const cfpContract = new ethers.Contract(callData.cfp, cfpABI, wallet);
    const closingTime = await cfpContract.closingTime();
    const now = BigInt(Math.floor(Date.now() / 1000));
    if (closingTime > now) {
      return res.status(ERROR_REGISTRY["CALL_OPEN"].status).json({
        id: "CALL_OPEN",
        message: ERROR_REGISTRY["CALL_OPEN"].message,
      });
    }

    const isFinalized = await cfpContract.finalized();
    if (isFinalized) {
      return res.status(400).json({
        id: "CALL_FINALIZED",
        message: "El llamado ya fue finalizado. No es posible entregar archivos.",
      });
    }

    const existing = await cfpContract.deliveryData(receipt.proposalId);
    if (existing.timestamp > 0) {
      return res.status(ERROR_REGISTRY["DELIVERY_ALREADY_EXISTS"].status).json({
        id: "DELIVERY_ALREADY_EXISTS",
        message: ERROR_REGISTRY["DELIVERY_ALREADY_EXISTS"].message,
      });
    }

    const proof = receipt.proof;
    const proposalId = receipt.proposalId;

    // Verify title
    if (receipt.data.title) {
      const titleHash = ethers.keccak256(ethers.toUtf8Bytes(receipt.data.title));
      const titleProof = proof[titleHash.toLowerCase()];
      if (!titleProof || !verifyMerkleProofManual(titleProof, proposalId, titleHash)) {
        return res.status(ERROR_REGISTRY["DELIVERY_INTEGRITY_FAILED"].status).json({
          id: "DELIVERY_INTEGRITY_FAILED",
          message: "El título no coincide con el recibo",
        });
      }
    }

    // Verify description
    if (receipt.data.description) {
      const descHash = ethers.keccak256(ethers.toUtf8Bytes(receipt.data.description));
      const descProof = proof[descHash.toLowerCase()];
      if (!descProof || !verifyMerkleProofManual(descProof, proposalId, descHash)) {
        return res.status(ERROR_REGISTRY["DELIVERY_INTEGRITY_FAILED"].status).json({
          id: "DELIVERY_INTEGRITY_FAILED",
          message: "La descripción no coincide con el recibo",
        });
      }
    }

    // Verify completeness: rebuild Merkle tree from receipt data and compare root
    const expectedLeaves = [
      receipt.callId.toLowerCase(),
      ethers.keccak256(ethers.toUtf8Bytes(receipt.data.title || "")),
      ethers.keccak256(ethers.toUtf8Bytes(receipt.data.description || "")),
      ...(receipt.data.files || []).map(f => f.hash.toLowerCase()),
    ];
    const rebuiltTree = createMerkleTreeManual(expectedLeaves);
    if (rebuiltTree.proposalId !== proposalId.toLowerCase()) {
      return res.status(ERROR_REGISTRY["DELIVERY_INTEGRITY_FAILED"].status).json({
        id: "DELIVERY_INTEGRITY_FAILED",
        message: "El recibo no coincide con la propuesta registrada. Faltan archivos o los datos fueron modificados.",
      });
    }

    // Verify uploaded files against receipt
    const db = getDb();
    const uploadedHashMap = {};
    for (const file of uploadedFiles || []) {
      const fileBuffer = fs.readFileSync(file.path);
      const fileHash = ethers.keccak256(fileBuffer);
      uploadedHashMap[file.originalname] = fileHash;

      // Check that this file hash exists in the receipt data
      const receiptFileEntry = (receipt.data.files || []).find(f => f.name === file.originalname);
      if (!receiptFileEntry) {
        return res.status(ERROR_REGISTRY["DELIVERY_INTEGRITY_FAILED"].status).json({
          id: "DELIVERY_INTEGRITY_FAILED",
          message: `Archivo "${file.originalname}" no está en el recibo`,
        });
      }

      if (receiptFileEntry.hash.toLowerCase() !== fileHash.toLowerCase()) {
        // Clean up uploaded file
        fs.unlinkSync(file.path);
        return res.status(ERROR_REGISTRY["DELIVERY_INTEGRITY_FAILED"].status).json({
          id: "DELIVERY_INTEGRITY_FAILED",
          message: `El hash del archivo "${file.originalname}" no coincide con el recibo`,
        });
      }

      // Verify Merkle proof for this file
      const fileProof = proof[fileHash.toLowerCase()];
      if (!fileProof || !verifyMerkleProofManual(fileProof, proposalId, fileHash)) {
        fs.unlinkSync(file.path);
        return res.status(ERROR_REGISTRY["DELIVERY_INTEGRITY_FAILED"].status).json({
          id: "DELIVERY_INTEGRITY_FAILED",
          message: `La prueba de Merkle del archivo "${file.originalname}" no es válida`,
        });
      }
    }

    // Verify all promised files were delivered
    const uploadedCount = (uploadedFiles || []).length;
    const promisedCount = (receipt.data.files || []).length;
    if (uploadedCount < promisedCount) {
      return res.status(ERROR_REGISTRY["DELIVERY_INTEGRITY_FAILED"].status).json({
        id: "DELIVERY_INTEGRITY_FAILED",
        message: `Se entregaron ${uploadedCount} archivos de ${promisedCount} prometidos.`,
      });
    }

    // All checks passed - register delivery on-chain
    const tx = await cfpContract.registerDelivery(receipt.proposalId);
    const txReceipt = await tx.wait();

    // Resolve ENS for file storage paths
    const callEnsName = await reverseResolve(callData.cfp) || callId;
    const proposalOnChain = await cfpContract.proposalData(receipt.proposalId);
    const proposerEnsName = await reverseResolve(proposalOnChain.sender) || proposalOnChain.sender;

    // Store files in ENS-based directory structure
    const safeCallEns = callEnsName.replace(/\./g, "_");
    const safeProposerEns = proposerEnsName.replace(/\./g, "_");
    const finalDir = path.join(UPLOADS_DIR, safeCallEns, safeProposerEns);
    const docsDir = path.join(finalDir, "documentos");
    await mkdir(docsDir, { recursive: true });

    // Save receipt JSON
    const receiptPath = path.join(finalDir, "recibo.json");
    fs.writeFileSync(receiptPath, JSON.stringify(receipt, null, 2));

    // Move delivery files from temp to final location
    for (const file of uploadedFiles || []) {
      const destPath = path.join(docsDir, file.originalname);
      await fs.promises.rename(file.path, destPath);
      await deliveryRepository.insertDeliveredFileDb(
        db,
        callId,
        receipt.proposalId,
        file.originalname,
        uploadedHashMap[file.originalname],
        destPath,
        file.size,
      );
    }

    // Update proposal status to closed
    try {
      await proposalRepository.insertProposalsDb(
        db,
        receipt.proposalId,
        callId,
        receipt.data.title || "",
        receipt.data.description || "",
        receipt.proof,
      );
    } catch {
      // May already exist, ignore
    }

    const receptionReceipt = {
      version: "1",
      timestamp: new Date().toISOString(),
      callId,
      proposalId: receipt.proposalId,
      callEnsName,
      proposerEnsName,
      txHash: tx.hash,
      blockNumber: txReceipt?.blockNumber ?? null,
      files: (uploadedFiles || []).map(f => ({
        name: f.originalname,
        size: f.size,
        hash: uploadedHashMap[f.originalname],
      })),
    };

    res.status(201).json({
      id: "OK",
      message: "OK",
      receptionReceipt,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ id: "INTERNAL_ERROR", message: "Error interno" });
  }
}

export async function getCallDeliveries(req, res) {
  const { callId } = req.params;
  const db = getDb();
  try {
    const deliveries = await deliveryRepository.getDeliveriesByCallIdDb(db, callId);
    res.status(200).json(deliveries);
  } catch (error) {
    console.error(error);
    res.status(500).json({ id: "INTERNAL_ERROR", message: "Error interno" });
  }
}

export async function getProposalFiles(req, res) {
  const { callId, proposalId } = req.params;
  const db = getDb();
  try {
    const files = await deliveryRepository.getFilesByProposalDb(db, callId, proposalId);
    res.status(200).json(files.map(f => ({
      name: f.filename,
      hash: f.fileHash,
      size: f.fileSize,
      deliveredAt: f.deliveredAt,
    })));
  } catch (error) {
    console.error(error);
    res.status(500).json({ id: "INTERNAL_ERROR", message: "Error interno" });
  }
}

export async function getFile(req, res) {
  const { callId, proposalId, filename } = req.params;
  const db = getDb();
  try {
    const files = await deliveryRepository.getFilesByProposalDb(db, callId, proposalId);
    const match = files.find(f => f.filename === filename);
    if (!match) {
      return res.status(404).json({ id: "DELIVERY_NOT_FOUND", message: "Archivo no encontrado" });
    }
    res.sendFile(path.resolve(match.filePath));
  } catch (error) {
    console.error(error);
    res.status(500).json({ id: "INTERNAL_ERROR", message: "Error interno" });
  }
}

export async function getCallProposalsForDelivery(req, res) {
  const { callId } = req.params;
  const db = getDb();
  try {
    const callData = await factoryContract.calls(callId);
    if (callData.creator === ethers.ZeroAddress) {
      return res.status(404).json({ id: "CALLID_NOT_FOUND", message: "El llamado no existe" });
    }
    const cfpContract = new ethers.Contract(callData.cfp, cfpABI, wallet);
    const count = Number(await cfpContract.proposalCount());
    const proposals = [];
    for (let i = 0; i < count; i++) {
      const p = await cfpContract.proposals(i);
      const dp = await cfpContract.proposalData(p);
      const delivery = await cfpContract.deliveryData(p);
      proposals.push({
        proposalId: p,
        sender: dp.sender,
        timestamp: new Date(Number(dp.timestamp) * 1000).toISOString(),
        delivered: delivery.timestamp > 0,
        deliveryTimestamp: delivery.timestamp > 0
          ? new Date(Number(delivery.timestamp) * 1000).toISOString()
          : null,
      });
    }
    res.status(200).json(proposals);
  } catch (error) {
    console.error(error);
    res.status(500).json({ id: "INTERNAL_ERROR", message: "Error interno" });
  }
}

export async function callStatus(req, res) {
  const { callId } = req.params;
  try {
    const callData = await factoryContract.calls(callId);
    if (callData.creator === ethers.ZeroAddress) {
      return res.status(404).json({ id: "CALLID_NOT_FOUND", message: "El llamado no existe" });
    }
    const cfpContract = new ethers.Contract(callData.cfp, cfpABI, wallet);
    const finalized = await cfpContract.finalized();
    const guaranteeAmount = await cfpContract.guaranteeAmount();
    res.status(200).json({ finalized, hasGuarantee: guaranteeAmount > 0n });
  } catch (error) {
    console.error(error);
    res.status(500).json({ id: "INTERNAL_ERROR", message: "Error interno" });
  }
}
