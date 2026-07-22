import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { ethers } from "ethers";
import { getDb } from "../database/database.js";
import * as proposalRepository from "../database/repository/proposalRepository.js";
import { createMerkleTreeManual } from "../utils/merkel.js";
import { ERROR_REGISTRY } from "../utils/errors.js";
import { factoryContract } from "../api.js";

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
