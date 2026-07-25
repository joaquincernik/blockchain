import path from "path";
import fs from "fs";
import { mkdir } from "fs/promises";
import { fileURLToPath } from "url";
import { ethers } from "ethers";
import { getDb } from "../database/database.js";
import * as proposalRepository from "../database/repository/proposalRepository.js";
import * as proposalTemporalRepository from "../database/repository/proposalTemporalRepository.js";
import { createMerkleTreeManual } from "../utils/merkel.js";
import { ERROR_REGISTRY } from "../utils/errors.js";
import { factoryContract } from "../api.js";
import { reverseResolve } from "../utils/ens.js";

const UPLOADS_DIR = path.resolve("uploads");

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

function buildMerkleFromProposal(callId, title, description, files) {
  const callIdLower = callId.toLowerCase();
  const titleHash = ethers.keccak256(ethers.toUtf8Bytes(title.trim()));
  const descriptionHash = ethers.keccak256(
    ethers.toUtf8Bytes((description ?? "").trim()),
  );
  const hojas = [callIdLower, titleHash, descriptionHash, ...files.map(f => f.toLowerCase())];
  const tree = createMerkleTreeManual(hojas);
  return { proposalId: tree.proposalId, proof: tree.proof };
}

export async function buildProposal(req, res) {
  const { callId, title, description, files } = req.body;
  try {
    const { proposalId, proof } = buildMerkleFromProposal(callId, title, description, files);
    res.status(200).json({ proposalId, proof });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }
}

export async function registerProposal(req, res) {
  const { callId, title, description, files } = req.body;
  const db = getDb();

  let proposal;
  let proofObject;
  try {
    const result = buildMerkleFromProposal(callId, title, description, files);
    proposal = result.proposalId;
    proofObject = result.proof;
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }

  try {
    const tx = await factoryContract.registerProposal(callId, proposal);
    const receipt = await tx.wait();

    await proposalRepository.insertProposalsDb(
      db,
      proposal,
      callId,
      title,
      description,
      proofObject,
    );
    res.status(201).json({
      id: "OK",
      message: "OK",
      proposalId: proposal,
      proof: proofObject,
      txHash: tx.hash,
      blockNumber: receipt?.blockNumber ?? null,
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

export async function syncProposal(req, res) {
  const { callId, proposalId, title, description, files } = req.body;
  if (!callId || !proposalId) {
    return res.status(400).json({ id: "MISSING_FIELD", message: "callId y proposalId son requeridos" });
  }

  const db = getDb();

  try {
    const callData = await factoryContract.calls(callId);
    if (callData.creator === ethers.ZeroAddress) {
      return res.status(404).json({ id: "CALLID_NOT_FOUND", message: "El llamado no existe" });
    }

    const cfpAbi = [
      "function proposalData(bytes32) view returns (tuple(address sender, uint256 blockNumber, uint256 timestamp))",
    ];
    const cfp = new ethers.Contract(callData.cfp, cfpAbi, factoryContract.runner);
    const pData = await cfp.proposalData(proposalId);
    if (pData.timestamp === 0n) {
      return res.status(404).json({ id: "PROPOSAL_NOT_FOUND", message: "La propuesta no existe on-chain" });
    }

    const proofObj = files ? { synced: true } : {};
    await proposalRepository.insertProposalsDb(
      db,
      proposalId,
      callId,
      title || "",
      description || "",
      proofObj,
    );
    res.status(200).json({ ok: true });
  } catch (error) {
    if (error.message === "ALREADY_CREATED") {
      return res.status(200).json({ ok: true });
    }
    console.error(error);
    return res.status(500).json({ id: "INTERNAL_ERROR", message: "Error interno" });
  }
}

export async function checkUserProposal(req, res) {
  const { callId, address } = req.params;
  try {
    const callData = await factoryContract.calls(callId);
    if (callData.creator === ethers.ZeroAddress) {
      return res.status(404).json({ hasProposal: false });
    }

    const cfpAbi = [
      "function proposalCount() view returns (uint256)",
      "function proposals(uint256) view returns (bytes32)",
      "function proposalData(bytes32) view returns (tuple(address sender, uint256 blockNumber, uint256 timestamp))",
    ];
    const cfp = new ethers.Contract(callData.cfp, cfpAbi, factoryContract.runner);
    const count = Number(await cfp.proposalCount());

    for (let i = 0; i < count; i++) {
      const pHash = await cfp.proposals(i);
      const pData = await cfp.proposalData(pHash);
      if (pData.sender.toLowerCase() === address.toLowerCase()) {
        return res.status(200).json({ hasProposal: true, proposalId: pHash });
      }
    }

    return res.status(200).json({ hasProposal: false });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ hasProposal: false });
  }
}

function getReceiptPath(callEns, proposerEns) {
  const safeCallEns = callEns.replace(/\./g, "_");
  const safeProposerEns = proposerEns.replace(/\./g, "_");
  return path.join(UPLOADS_DIR, safeCallEns, safeProposerEns, "recibo.json");
}

export async function storeReceipt(req, res) {
  const { callId } = req.params;
  const { receipt } = req.body;

  if (!receipt || !receipt.proposalId || !receipt.callId) {
    return res.status(400).json({ id: "MISSING_FIELD", message: "receipt inválido" });
  }

  try {
    const callData = await factoryContract.calls(callId);
    if (callData.creator === ethers.ZeroAddress) {
      return res.status(404).json({ id: "CALLID_NOT_FOUND", message: "El llamado no existe" });
    }

    const cfpAbi = [
      "function proposalData(bytes32) view returns (tuple(address sender, uint256 blockNumber, uint256 timestamp))",
    ];
    const cfp = new ethers.Contract(callData.cfp, cfpAbi, factoryContract.runner);
    const pData = await cfp.proposalData(receipt.proposalId);
    if (pData.timestamp === 0n) {
      return res.status(404).json({ id: "PROPOSAL_NOT_FOUND", message: "La propuesta no existe on-chain" });
    }

    const callEns = await reverseResolve(callData.cfp) || callId;
    const proposerEns = await reverseResolve(pData.sender) || pData.sender;
    const receiptPath = getReceiptPath(callEns, proposerEns);

    await mkdir(path.dirname(receiptPath), { recursive: true });
    fs.writeFileSync(receiptPath, JSON.stringify(receipt, null, 2));

    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ id: "INTERNAL_ERROR", message: "Error interno" });
  }
}

export async function getReceipt(req, res) {
  const { callId, address } = req.params;
  const db = getDb();
  try {
    const callData = await factoryContract.calls(callId);
    if (callData.creator === ethers.ZeroAddress) {
      return res.status(404).json({ id: "CALLID_NOT_FOUND", message: "El llamado no existe" });
    }

    const cfpAbi = [
      "function proposalCount() view returns (uint256)",
      "function proposals(uint256) view returns (bytes32)",
      "function proposalData(bytes32) view returns (tuple(address sender, uint256 blockNumber, uint256 timestamp))",
    ];
    const cfp = new ethers.Contract(callData.cfp, cfpAbi, factoryContract.runner);
    const count = Number(await cfp.proposalCount());

    let proposalId = null;
    for (let i = 0; i < count; i++) {
      const pHash = await cfp.proposals(i);
      const pData = await cfp.proposalData(pHash);
      if (pData.sender.toLowerCase() === address.toLowerCase()) {
        proposalId = pHash;
        break;
      }
    }

    if (!proposalId) {
      return res.status(404).json({ id: "PROPOSAL_NOT_FOUND", message: "No se encontró propuesta para esta dirección" });
    }

    const callEns = await reverseResolve(callData.cfp) || callId;
    const proposerEns = await reverseResolve(address) || address;
    const receiptPath = getReceiptPath(callEns, proposerEns);

    if (fs.existsSync(receiptPath)) {
      const stored = JSON.parse(fs.readFileSync(receiptPath, "utf8"));
      return res.status(200).json(stored);
    }

    const dbProposal = await proposalRepository.getProposalsDb(db, callId, proposalId);

    const receipt = {
      version: "1",
      timestamp: new Date().toISOString(),
      callId,
      proposalId,
      data: {
        title: dbProposal?.title || "",
        description: dbProposal?.description || "",
        files: [],
      },
      proof: dbProposal?.proof || {},
    };

    return res.status(200).json(receipt);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ id: "INTERNAL_ERROR", message: "Error interno" });
  }
}

// --- Proposal Temporal ---

export async function saveProposalTemporal(req, res) {
  const { proposalId, callId, address, step } = req.body;
  const db = getDb();

  try {
    await proposalTemporalRepository.insertProposalTemporalDb(
      db,
      proposalId,
      callId,
      address,
      step,
    );
    res.status(200).json({ id: "OK" });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }
}

export async function getProposalTemporal(req, res) {
  const { callId, address } = req.params;
  const db = getDb();

  try {
    const record = await proposalTemporalRepository.getProposalTemporalByAddressAndCallDb(
      db,
      address,
      callId,
    );
    if (record) {
      res.status(200).json({
        proposalId: record.proposalId,
        callId: record.callId,
        address: record.address,
        step: record.step,
      });
    } else {
      res.status(200).json({});
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }
}

export async function deleteProposalTemporal(req, res) {
  const { proposalId } = req.params;
  const db = getDb();

  try {
    await proposalTemporalRepository.deleteProposalTemporalDb(db, proposalId);
    res.status(200).json({ id: "OK" });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }
}
