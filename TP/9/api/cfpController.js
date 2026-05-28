import express from "express";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { MerkleTree } from "merkletreejs";
import { ethers, keccak256, NonceManager } from "ethers";
import {
  validateAddress,
  validateHeader,
  validateCallId,
  validateProposalFormat,
  validatePresenceCreate,
  validateIsoDate,
  validatePresenceRegister,
  validatePresenceRegisterProposal,
} from "./middlewares.js";
import {
  authorizeRegistrationDb,
  getDb,
  incrementNonce,
  unauthorizeRegistrationDb,
  deleteRegistrationDb,
  updateNameRegister,
  getProposalById,
} from "./database.js";
import {
  insertarNuevoRegistro,
  obtenerRegistro,
  crearLlamadoPendiente,
  updateRegisterName,
  getCallById,
  insertProposal,
} from "./database.js";
import { ERROR_REGISTRY } from "./errors.js";

import sqlite3 from "sqlite3";
import { open } from "sqlite";

const app = express();
const PORT = 5000;

const urlNodo = "http://127.0.0.1:8545";

const CREATE_PREFIX = "createPOST";
const REGISTER_PREFIX = "registerPOST";
const PATCH_PREFIX = "registrationPATCH";
const AUTHORIZE_PREFIX = "authorizePOST";
const UNAUTHORIZE_PREFIX = "unauthorizePOST";

//variables de entorno
const CFP_FACTORY_ADDRESS = process.env.CFP_FACTORY_ADDRESS; //address DONDE FUE DESPLEGAFO LA FACT
const CFP_MNEMONIC = process.env.CFP_MNEMONIC;
const CFP_ADMIN_ADDRESS = process.env.CFP_ADMIN_ADDRESS;
const CFP_DB_PATH = process.env.CFP_DB_PATH || "cfp.db";

const FACTORY_ABI_ADDRESS =
  "../contracts/artifacts/contracts/CFPFactory.sol/CFPFactory.json";
const CFP_ABI_ADDRESS = "../contracts/artifacts/contracts/CFP.sol/CFP.json";

//obtenemos la direccion
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const abiPath = path.join(__dirname, FACTORY_ABI_ADDRESS);
const abiCfpPath = path.join(__dirname, CFP_ABI_ADDRESS);

//leemos el archivo JSON
const artifactRaw = fs.readFileSync(abiPath, "utf8"); // Lee el archivo como texto
const artifactJson = JSON.parse(artifactRaw); // Lo transforma en un objeto JS
const factoryABI = artifactJson.abi; // abi

const artifactRawCfp = fs.readFileSync(abiCfpPath, "utf8"); // Lee el archivo como texto
const artifactJsonCfp = JSON.parse(artifactRawCfp); // Lo transforma en un objeto JS
const cfpABI = artifactJsonCfp.abi; // abi

app.use(express.json());
//app.use(express.urlencoded({ extended: true }));

//configuracion de conexion al contrato
const provider = new ethers.JsonRpcProvider(urlNodo, null, {
  cacheTimeout: -1,
}); //conectamos al nodo de hardhat

// creamos la billetera del owner con la mnemonic
const wallet = ethers.Wallet.fromPhrase(CFP_MNEMONIC, provider);

const factoryContract = new ethers.Contract(
  CFP_FACTORY_ADDRESS,
  factoryABI,
  wallet,
);

export async function create(req, res) {
  const { callId, title, description, signature } = req.body;
  //primero check de que callId sea correcto
  let callIdCorrecto = ethers.keccak256(
    ethers.encodeRlp([
      ethers.toUtf8Bytes(title.trim()),
      ethers.toUtf8Bytes(description.trim()),
    ]),
  );

  if (callId !== callIdCorrecto) {
    return res.status(ERROR_REGISTRY["INVALID_CALLID"].status).json({
      id: "INVALID_CALLID",
      message: ERROR_REGISTRY["INVALID_CALLID"].message,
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
  const authorized = await factoryContract.isAuthorized(msgSignerAddress);
  if (!authorized)
    return res.status(ERROR_REGISTRY["UNAUTHORIZED"].status).json({
      id: "UNAUTHORIZED",
      message: ERROR_REGISTRY["UNAUTHORIZED"].message,
    });

  try {
    const db = getDb();
    await crearLlamadoPendiente(db, callId, title, description);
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

export async function register(req, res) {
  const { address, name, signature } = req.body;
  const db = getDb();

  //primero chequeamos con la bd
  const usuarioExistente = await obtenerRegistro(db, address);
  let nonceAFirmar = 0; // Por defecto para cuenta nueva

  if (usuarioExistente) {
    const estado = usuarioExistente.status;
    // Si está 'archived', se permite el re-registro.
    // El mensaje debió ser firmado usando el nonce actual que quedó en la DB.
    if (estado === "archived") {
      nonceAFirmar = usuarioExistente.nonce;
    } else {
      return res.status(ERROR_REGISTRY["ALREADY_IN_SYSTEM"].status).json({
        id: "ALREADY_IN_SYSTEM",
        message: ERROR_REGISTRY["ALREADY_IN_SYSTEM"].message,
        status: estado,
      });
    }
  }
  const payloadHex = ethers.solidityPacked(
    ["string", "address", "uint256", "string"], // Los tipos de datos
    ["registerPOST", CFP_FACTORY_ADDRESS, 0, name], // Los valores
  );
  //este mensaje tiene solo el address del pibe, no hace falta hacer tanto bochinche
  const messageBytes = ethers.getBytes(payloadHex);
  let msgSignerAddress;
  try {
    msgSignerAddress = ethers.verifyMessage(messageBytes, signature); //aca descubro quien firmo ese message
  } catch (e) {
    //console.error(e);
    return res.status(ERROR_REGISTRY["INVALID_SIGNATURE"].status).json({
      id: "INVALID_SIGNATURE",
      message: ERROR_REGISTRY["INVALID_SIGNATURE"].message,
    });
  }
  // el que firmo sea la misma address de el que esta pidiendo ser authorized
  if (msgSignerAddress.toLowerCase() !== address.toLowerCase()) {
    return res.status(ERROR_REGISTRY["INVALID_SIGNATURE"].status).json({
      id: "INVALID_SIGNATURE",
      message: ERROR_REGISTRY["INVALID_SIGNATURE"].message,
    });
  }
  try {
    // 3. Guardar los cambios en SQLite
    if (usuarioExistente && usuarioExistente.status === "archived") {
      // Caso: Re-registro de una cuenta archivada
      await updateRegisterName(db, address, name);
    } else {
      // Caso: Cuenta completamente nueva
      await insertarNuevoRegistro(db, address, name);
    }

    let status = usuarioExistente ? usuarioExistente.status : "pending";

    res.status(200).json({
      id: "OK",
      message: "OK",
      status,
    });
  } catch (error) {
    //// console.error(error);

    console.error(error);
    return res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }
}

export async function registerProposal(req, res) {
  const { callId, title, description, files } = req.body;
  let proposal;
  let proofObject = {};
  const db = getDb();

  try {
    //hasheamos primero
    const titleHash = ethers.keccak256(ethers.toUtf8Bytes(title.trim()));
    const descriptionHash = ethers.keccak256(
      ethers.toUtf8Bytes(description.trim()),
    );

    //tenemos todo en un mismo array
    let hojas = [callId, titleHash, descriptionHash, ...files];
    hojas = hojas.map((leaf) => leaf.toLowerCase());

    // preparar la función de Hash para merkletreejs
    // La librería espera trabajar con Buffers de Node.js, así que envolvemos ethers.keccak256
    const customHashFn = (data) =>
      Buffer.from(ethers.getBytes(ethers.keccak256(data)));

    // Convertimos nuestras hojas de string hexadecimal a Buffers
    const buffersHoja = hojas.map((leaf) => Buffer.from(ethers.getBytes(leaf)));

    // Construir el Árbol
    const tree = new MerkleTree(buffersHoja, customHashFn, {
      sortPairs: true,
    });

    // Construir el objeto "proof"
    proposal = tree.getHexRoot();
    proofObject = {};
    for (const leaf of hojas) {
      // getHexProof busca la hoja y nos devuelve el array de hashes "hermanos" en el camino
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
    const receipt = await tx.wait();
    // GUARDADO EN SQLITE (Solo si la tx en la blockchain fue exitosa)
    await insertProposal(proposal, callId, title, description, proofObject);
    res.status(201).json({
      id: "OK",
      message: "OK",
      proposalId: proposal,
      proof: proofObject,
    });
  } catch (error) {
    // // console.error(error);
    //403 CALL NOT FOUNF
    if (
      error.code === "CALL_EXCEPTION" &&
      error.reason === "El llamado no existe"
    ) {
      return res.status(404).json({
        id: "CALLID_NOT_FOUND",
        message: "El llamado no existe",
      });
    }

    // PROPOSAL YA REGISTRADA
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

export async function callId(req, res) {
  const callId = req.params.call_id;
  const db = getDb();

  if (!ethers.isHexString(callId, 32))
    return res.status(ERROR_REGISTRY["INVALID_CALLID"].status).json({
      id: "INVALID_CALLID",
      message: ERROR_REGISTRY["INVALID_CALLID"].message,
    });

  try {
    let call = getCallById(db, callId);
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
      return res.status(200).json({
        title: call.title,
        description: call.description,
        status: call.status,
        creator: call.creator,
        cfp: call.cfp,
      });
    }
    /* try {
    const tx = await factoryContract.calls(callId);
    if (tx.creator === ethers.ZeroAddress) {
      return res.status(404).json({
        id: "CALLID_NOT_FOUND",
        message: "El llamado no existe",
      });
    }
    res.status(200).json({
      creator: tx.creator,
      cfp: tx.cfp,
    });
  } catch (error) {
    // console.error(error);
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
  }*/
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }
}

export async function registrationsGet(req, res) {
  const db = getDb();
  let address = req.params.address;
  const registration = await obtenerRegistro(db, address);
  if (registration) {
    //ya esta en la bd
    return res.status(200).json({
      id: "OK",
      status: registration.status,
      nonce: Number(registration.nonce),
      name: registration.name,
    });
  } else {
    const isAuthorized = await factoryContract.isAuthorized(address);
    if (isAuthorized) {
      return res.status(200).json({
        id: "OK",
        status: "authorized",
      });
    }
    const isRegistered = await factoryContract.isRegistered(address); //quedo en pending
    if (isRegistered) {
      return res.status(200).json({
        id: "OK",
        status: "registered",
      });
    }
    if (!isRegistered && factoryContract.createdByCount(address)) {
      //aca significa que el pibe llego a estar registraod y lo baneraon
      return res.status(200).json({
        id: "OK",
        status: "archived",
      });
    } else {
      return res.status(200).json({
        id: "OK",
        status: "pending",
      });
    }
  }
}

export async function registrationsPatch(req, res) {
  const db = getDb();
  let address = req.params.address;
  let signature = req.body.signature;
  let newName = req.body.name.trim();

  const registration = obtenerRegistro(db, address);
  if (registration) {
    //ya esta en la bd
    const payloadHex = ethers.solidityPacked(
      ["string", "address", "uint256", "string"],
      [PATCH_PREFIX, CFP_FACTORY_ADDRESS, registration.nonce, newName],
    ); //aca concateno todo
    const messageBytes = ethers.getBytes(payloadHex);
    let msgSignerAddress;
    try {
      msgSignerAddress = ethers.verifyMessage(messageBytes, signature); //aca descubro quien firmo ese message
      // console.log(`Firma verificada. Creador asignado: ${msgSignerAddress}`);
    } catch (e) {
      console.error(e);
      return res.status(ERROR_REGISTRY["INVALID_SIGNATURE"].status).json({
        id: "INVALID_SIGNATURE",
        message: ERROR_REGISTRY["INVALID_SIGNATURE"].message,
      });
    }
    if (msgSignerAddress !== address) {
      return res.status(ERROR_REGISTRY["INVALID_SIGNATURE"].status).json({
        id: "INVALID_SIGNATURE",
        message: ERROR_REGISTRY["INVALID_SIGNATURE"].message,
      });
    }
    await updateNameRegister(db, newName, address);

    return res.status(200).json({
      id: "OK",
      message: "OK",
    });
  } else {
    return res.status(ERROR_REGISTRY["NOT_REGISTERED"].status).json({
      id: "NOT_REGISTERED",
      message: ERROR_REGISTRY["NOT_REGISTERED"].message,
    });
  }
}

export async function getAdminNonce(req, res) {
  const db = getDb();
  const admin = await obtenerRegistro(db, CFP_ADMIN_ADDRESS);
  return res.status(200).json({
    id: "OK",
    message: "OK",
    nonce: admin.nonce,
  });
}

export async function authorize(req, res) {
  const signature = req.body.signature;
  const address = req.params.address;
  const db = getDb();
  const nonceAdmin = await obtenerRegistro((db, CFP_ADMIN_ADDRESS)).nonce;
  const payloadHex = ethers.solidityPacked(
    ["string", "address", "uint256", "address"],
    [AUTHORIZE_PREFIX, CFP_FACTORY_ADDRESS, nonceAdmin, address],
  ); //aca concateno todo
  const messageBytes = ethers.getBytes(payloadHex);
  let msgSignerAddress;
  try {
    msgSignerAddress = ethers.verifyMessage(messageBytes, signature); //aca descubro quien firmo ese message
    // console.log(`Firma verificada. Creador asignado: ${msgSignerAddress}`);
  } catch (e) {
    console.error(e);
    return res.status(ERROR_REGISTRY["INVALID_SIGNATURE"].status).json({
      id: "INVALID_SIGNATURE",
      message: ERROR_REGISTRY["INVALID_SIGNATURE"].message,
    });
  }
  if (msgSignerAddress !== CFP_ADMIN_ADDRESS) {
    return res.status(ERROR_REGISTRY["INVALID_SIGNATURE"].status).json({
      id: "INVALID_SIGNATURE",
      message: ERROR_REGISTRY["INVALID_SIGNATURE"].message,
    });
  }

  try {
    const tx = await factoryContract.authorize(address);
    const receipt = await tx.wait();
  } catch (error) {
    console.error(error);
  }

  try {
    await authorizeRegistrationDb(address);
    await incrementNonce(CFP_ADMIN_ADDRESS);
  } catch (error) {
    console.error(error);
  }

  return res.status(200).json({
    id: "OK",
    message: "OK",
  });
}

export async function unauthorize(req, res) {
  const signature = req.body.signature;
  const address = req.params.address;
  const db = getDb();
  const nonceAdmin = await obtenerRegistro((db, CFP_ADMIN_ADDRESS)).nonce;
  const payloadHex = ethers.solidityPacked(
    ["string", "address", "uint256", "address"],
    [UNAUTHORIZE_PREFIX, CFP_FACTORY_ADDRESS, nonceAdmin, address],
  ); //aca concateno todo
  const messageBytes = ethers.getBytes(payloadHex);
  let msgSignerAddress;
  try {
    msgSignerAddress = ethers.verifyMessage(messageBytes, signature); //aca descubro quien firmo ese message
    // console.log(`Firma verificada. Creador asignado: ${msgSignerAddress}`);
  } catch (e) {
    console.error(e);
    return res.status(ERROR_REGISTRY["INVALID_SIGNATURE"].status).json({
      id: "INVALID_SIGNATURE",
      message: ERROR_REGISTRY["INVALID_SIGNATURE"].message,
    });
  }
  if (msgSignerAddress !== CFP_ADMIN_ADDRESS) {
    return res.status(ERROR_REGISTRY["INVALID_SIGNATURE"].status).json({
      id: "INVALID_SIGNATURE",
      message: ERROR_REGISTRY["INVALID_SIGNATURE"].message,
    });
  }

  try {
    const tx = await factoryContract.unauthorize(address);
    const receipt = await tx.wait();
  } catch (error) {
    console.error(error);
  }

  try {
    if (factoryContract.createdByCount(address) == 0) {
      await deleteRegistrationDb(db, address);
    } else {
      await unauthorizeRegistrationDb(db, address);
    }
    await incrementNonce(db, CFP_ADMIN_ADDRESS);
  } catch (error) {
    console.error(error);
  }

  return res.status(200).json({
    id: "OK",
    message: "OK",
  });
}

export async function verifyMerkel(req, res) {
  const { proposalId, leaf, proof } = req.body;

  if (!proposalId || !leaf || !Array.isArray(proof)) {
    return res.status(ERROR_REGISTRY["MISSING_FIELD"].status).json({
      id: "MISSING_FIELD",
      message: ERROR_REGISTRY["MISSING_FIELD"].message,
    });
  }

  if (proof.length > 7) {
    return res.status(ERROR_REGISTRY["INVALID_REQUEST"].status).json({
      id: "INVALID_REQUEST",
      message: ERROR_REGISTRY["INVALID_REQUEST"].message,
    });
  }

  try {
    const rootHex = proposalId.toLowerCase();
    const leafHex = leaf.toLowerCase();
    const proofHex = proof.map((p) => p.toLowerCase());

    // 3. Necesitamos exactamente la misma función de hash que usamos al crear el árbol
    const customHashFn = (data) =>
      Buffer.from(ethers.getBytes(ethers.keccak256(data)));

    // 4. Usamos el método estático de la librería
    const isValid = MerkleTree.verify(
      proofHex,
      leafHex,
      rootHex,
      customHashFn,
      { sortPairs: true },
    );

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
    let proposalDb = await getProposalById(db, callId, proposal);
    if (!proposalDb) {
      res.status(200).json({
        blockNumber,
        sender,
        timestamp,
      });
    } else {
      let proof = JSON.parse(proposalDb.proof);
      proof = Object.keys(proof);
      const titleHash = ethers
        .keccak256(ethers.toUtf8Bytes(proposalDb.title.trim()))
        .toLowerCase();
      const descHash = ethers
        .keccak256(ethers.toUtf8Bytes(proposalDb.description.trim()))
        .toLowerCase();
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
        descriptionHash,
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
