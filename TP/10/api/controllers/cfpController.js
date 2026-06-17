import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { ethers } from "ethers";
import { getDb } from "../database/database.js";
import * as callsRepository from "../database/repository/callsRepository.js";
import * as proposalRepository from "../database/repository/proposalRepository.js";
import { ERROR_REGISTRY } from "../utils/errors.js";
import { domain, factoryContract, wallet } from "../api.js";
import { verifyMerkleProofManual } from "../utils/merkel.js";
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
      try {
        const cfpContract = new ethers.Contract(callData.cfp, cfpABI, wallet);
        const ct = await cfpContract.closingTime();
        closingTime = new Date(Number(ct) * 1000).toISOString();
      } catch { /* empty */ }
      onchainCalls.push({ callId, creator: callData.creator, cfp: callData.cfp, closingTime });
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
    }));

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
    try {
      const cfpContract = new ethers.Contract(callData.cfp, cfpABI, wallet);
      const ct = await cfpContract.closingTime();
      closingTime = new Date(Number(ct) * 1000).toISOString();
    } catch { /* empty */ }
    onchainCalls.push({ callId, creator: callData.creator, cfp: callData.cfp, closingTime, status: "created" });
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
      })),
    ];

    res.status(200).json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ id: "INTERNAL_ERROR", message: "Error interno" });
  }
}
