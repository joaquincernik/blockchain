import path from "path";
import fs, { stat } from "fs";
import { fileURLToPath } from "url";
import { ethers } from "ethers";
import {
  getDb,
  getRegistrationsDb,
  insertRegistrationsDb,
  updateRegistrationsDb,
  authorizeRegistrationsDb,
  unauthorizeRegistrationsDb,
  deleteRegistrationsDb,
  updateNameRegistrationsDb,
  incrementNonceRegistrationsDb,
} from "../database.js";
import { ERROR_REGISTRY } from "../errors.js";
import { factoryContract } from "../api.js";


const urlNodo = "http://127.0.0.1:8545";

const REGISTER_PREFIX = "registerPOST";
const PATCH_PREFIX = "registrationsPATCH";
const AUTHORIZE_PREFIX = "authorizePOST";
const UNAUTHORIZE_PREFIX = "unauthorizePOST";

const CFP_FACTORY_ADDRESS = process.env.CFP_FACTORY_ADDRESS;
const CFP_MNEMONIC = process.env.CFP_MNEMONIC;
const CFP_ADMIN_ADDRESS = process.env.CFP_ADMIN_ADDRESS.toLowerCase();

const FACTORY_ABI_ADDRESS =
  "../../contracts/artifacts/contracts/CFPFactory.sol/CFPFactory.json";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const abiPath = path.join(__dirname, FACTORY_ABI_ADDRESS);

const artifactRaw = fs.readFileSync(abiPath, "utf8");
const artifactJson = JSON.parse(artifactRaw);
const factoryABI = artifactJson.abi;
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
export async function register(req, res) {
  const { address,signature } = req.body;
  let name = req.body.name;
  name = name.trim()
  const db = getDb();
  const addressLower = address.toLowerCase();

  //primero chequeamos con la bd
  const usuarioExistente = await getRegistrationsDb(db, addressLower);

  if (usuarioExistente) {
    const estado = usuarioExistente.status;
    // Si está 'archived', se permite el re-registro.
    if (estado !== "archived") {
      return res.status(ERROR_REGISTRY["ALREADY_IN_SYSTEM"].status).json({
        id: "ALREADY_IN_SYSTEM",
        message: ERROR_REGISTRY["ALREADY_IN_SYSTEM"].message,
        status: estado,
      });
    }
  }
  const payloadHex = ethers.solidityPacked(
    ["string", "address", "uint256", "string"], // Los tipos de datos
    ["registerPOST", CFP_FACTORY_ADDRESS, 0, name.trim()], // Los valores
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
    let status = 'pending';
    let isRegistered = await factoryContract.isRegistered(addressLower);
    if (isRegistered) status = "registered";
    let isAuthorized = await factoryContract.isAuthorized(addressLower);
    if (isAuthorized) status = 'authorized'

    if (usuarioExistente) {
      // Caso: Re-registro de una cuenta archivada
      await updateRegistrationsDb(db, addressLower, name, status);
    } else {
      // Caso: Cuenta completamente nueva
      await insertRegistrationsDb(db, addressLower, name, status);
    }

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

export async function authorizedAddress(req, res) {
  const address = req.params.address;

  if (!ethers.isAddress(address)) {
    return res.status(400).json({
      id: "INVALID_ADDRESS",
      message: "Dirección inválida",
    });
  }

  try {
    const tx = await factoryContract.isAuthorized(address.toLowerCase());
    res.status(200).json({
      authorized: tx,
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }
}

export async function registrationsGet(req, res) {
  const db = getDb();
  let address = req.params.address.toLowerCase();
  const registration = await getRegistrationsDb(db, address);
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
    if (!isRegistered && (await factoryContract.createdByCount(address))) {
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
  let address = req.params.address.toLowerCase();
  let signature = req.body.signature;
  let newName = req.body.name.trim();

  const registration = await getRegistrationsDb(db, address);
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
      return res.status(ERROR_REGISTRY["INVALID_SIGNATURE"].status).json({
        id: "INVALID_SIGNATURE",
        message: ERROR_REGISTRY["INVALID_SIGNATURE"].message,
      });
    }
    if (msgSignerAddress.toLowerCase() !== address) {
      return res.status(ERROR_REGISTRY["INVALID_SIGNATURE"].status).json({
        id: "INVALID_SIGNATURE",
        message: ERROR_REGISTRY["INVALID_SIGNATURE"].message,
      });
    }
    await updateNameRegistrationsDb(db, newName, address);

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
  const admin = await getRegistrationsDb(db, CFP_ADMIN_ADDRESS);
  if (!admin) {
    return res
      .status(500)
      .json({ id: "ADMIN_NOT_FOUND", message: "Admin not found" });
  }
  return res.status(200).json({
    id: "OK",
    message: "OK",
    nonce: admin.nonce,
  });
}

export async function authorize(req, res) {
  const signature = req.body.signature;
  const address = req.params.address.toLowerCase();
  const db = getDb();

  let admin = await getRegistrationsDb(db, CFP_ADMIN_ADDRESS);
  const nonceAdmin = admin.nonce;

  const payloadHex = ethers.solidityPacked(
    ["string", "address", "uint256", "address"],
    [AUTHORIZE_PREFIX, CFP_FACTORY_ADDRESS, nonceAdmin, address],
  );
  const messageBytes = ethers.getBytes(payloadHex);
  let msgSignerAddress;
  try {
    msgSignerAddress = ethers.verifyMessage(messageBytes, signature);
  } catch (e) {
    return res.status(ERROR_REGISTRY["INVALID_SIGNATURE"].status).json({
      id: "INVALID_SIGNATURE",
      message: ERROR_REGISTRY["INVALID_SIGNATURE"].message,
    });
  }
  if (msgSignerAddress.toLowerCase() !== CFP_ADMIN_ADDRESS) {
    return res.status(ERROR_REGISTRY["INVALID_SIGNATURE"].status).json({
      id: "INVALID_SIGNATURE",
      message: ERROR_REGISTRY["INVALID_SIGNATURE"].message,
    });
  }

  const target = await getRegistrationsDb(db, address);
  if (!target) {
    return res.status(ERROR_REGISTRY["NOT_REGISTERED"].status).json({
      id: "NOT_REGISTERED",
      message: ERROR_REGISTRY["NOT_REGISTERED"].message,
    });
  }
  if (target.status === "archived") {
    return res.status(ERROR_REGISTRY["NOT_REGISTERED"].status).json({
      id: "NOT_REGISTERED",
      message: ERROR_REGISTRY["NOT_REGISTERED"].message,
    });
  }

  try {
    const tx = await factoryContract.authorize(address);
  } catch (error) {
    console.error(error);
  }

  try {
    await authorizeRegistrationsDb(db,address);
    await incrementNonceRegistrationsDb(db,CFP_ADMIN_ADDRESS);
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }

  return res.status(200).json({
    id: "OK",
    message: "OK",
  });
}

export async function unauthorize(req, res) {
  const signature = req.body.signature;
  const address = req.params.address.toLowerCase();
  const db = getDb();

  let admin = await getRegistrationsDb(db, CFP_ADMIN_ADDRESS);
  const nonceAdmin = admin.nonce;
  const payloadHex = ethers.solidityPacked(
    ["string", "address", "uint256", "address"],
    [UNAUTHORIZE_PREFIX, CFP_FACTORY_ADDRESS, nonceAdmin, address],
  );
  const messageBytes = ethers.getBytes(payloadHex);
  let msgSignerAddress;
  try {
    msgSignerAddress = ethers.verifyMessage(messageBytes, signature);
  } catch (e) {
    return res.status(ERROR_REGISTRY["INVALID_SIGNATURE"].status).json({
      id: "INVALID_SIGNATURE",
      message: ERROR_REGISTRY["INVALID_SIGNATURE"].message,
    });
  }
  if (msgSignerAddress.toLowerCase() !== CFP_ADMIN_ADDRESS) {
    return res.status(ERROR_REGISTRY["INVALID_SIGNATURE"].status).json({
      id: "INVALID_SIGNATURE",
      message: ERROR_REGISTRY["INVALID_SIGNATURE"].message,
    });
  }

  const target = await getRegistrationsDb(db, address);
  if (!target) {
    return res.status(ERROR_REGISTRY["NOT_REGISTERED"].status).json({
      id: "NOT_REGISTERED",
      message: ERROR_REGISTRY["NOT_REGISTERED"].message,
    });
  }
  if (target.status === "archived") {
    return res.status(ERROR_REGISTRY["NOT_REGISTERED"].status).json({
      id: "NOT_REGISTERED",
      message: ERROR_REGISTRY["NOT_REGISTERED"].message,
    });
  }

  try {
    const tx = await factoryContract.unauthorize(address);
  //  await tx.wait();
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }

  try {
    if (await factoryContract.createdByCount(address) == 0) {
      await deleteRegistrationsDb(db, address);
    } else {
      await unauthorizeRegistrationsDb(db, address);
    }
    await incrementNonceRegistrationsDb(db, CFP_ADMIN_ADDRESS);
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }

  return res.status(200).json({
    id: "OK",
    message: "OK",
  });
}
