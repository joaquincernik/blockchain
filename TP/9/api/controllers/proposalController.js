import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { MerkleTree } from "merkletreejs";
import { ethers } from "ethers";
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

  try {
    const titleHash = ethers.keccak256(ethers.toUtf8Bytes(title.trim()));
    const descriptionHash = ethers.keccak256(
      ethers.toUtf8Bytes((description ?? "").trim()),
    );

    let hojas = [callId, titleHash, descriptionHash, ...files];
    hojas = hojas.map((leaf) => leaf.toLowerCase());

    const customHashFn = (data) =>
      Buffer.from(ethers.getBytes(ethers.keccak256(data)));

    const buffersHoja = hojas.map((leaf) => Buffer.from(ethers.getBytes(leaf)));

    const tree = new MerkleTree(buffersHoja, customHashFn, {
      sortLeaves: true,
      sortPairs: true,
    });

    proposal = tree.getHexRoot();
    proofObject = {};
    for (const leaf of hojas) {
      const leafBuffer = Buffer.from(ethers.getBytes(leaf));
      proofObject[leaf] = tree.getHexProof(leafBuffer);
    }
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
    await insertProposalsDb(db, proposal, callId, title, description, proofObject);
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
