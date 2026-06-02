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

    const coreKeys = [callIdLower, titleHash, descriptionHash]; //el test solo espera las proofs de esto
    const storedProof = {};
    for (const key of coreKeys) {
      storedProof[key] = proofObject[key];
    }

    await proposalRepository.insertProposalsDb(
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
