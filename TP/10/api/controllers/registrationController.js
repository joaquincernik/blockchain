import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { ethers } from "ethers";
import { getDb } from "../database/database.js";
import * as registrationsRepository from "../database/repository/registrationsRepository.js";
import { ERROR_REGISTRY } from "../utils/errors.js";
import { factoryContract } from "../api.js";
import { domain } from "../api.js";
const REGISTER_PREFIX = "registerPOST";
const PATCH_PREFIX = "registrationsPATCH";
const AUTHORIZE_PREFIX = "authorizePOST";
const UNAUTHORIZE_PREFIX = "unauthorizePOST";

const types = {
  RegisterRequest: [
    { name: "operation", type: "string" },
    { name: "contract", type: "address" },
    { name: "nonce", type: "uint256" },
    { name: "name", type: "string" },
  ],
};

const typesAdmin = {
  AdminActionRequest: [
    { name: "operation", type: "string" },
    { name: "contract", type: "address" },
    { name: "nonce", type: "uint256" },
    { name: "target", type: "address" },
  ],
};

const CFP_FACTORY_ADDRESS = process.env.CFP_FACTORY_ADDRESS;
const CFP_ADMIN_ADDRESS = process.env.CFP_ADMIN_ADDRESS.toLowerCase();

const FACTORY_ABI_ADDRESS =
  "../../contracts/artifacts/contracts/CFPFactory.sol/CFPFactory.json";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const abiPath = path.join(__dirname, FACTORY_ABI_ADDRESS);

const artifactRaw = fs.readFileSync(abiPath, "utf8");
const artifactJson = JSON.parse(artifactRaw);
const factoryABI = artifactJson.abi;
export async function register(req, res) {
  const { address, signature } = req.body;
  let name = req.body.name;
  name = name.trim();
  const db = getDb();
  const addressLower = address.toLowerCase();

  //primero chequeamos con la bd
  const usuarioExistente = await registrationsRepository.getRegistrationsDb(
    db,
    addressLower,
  );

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

  const nonce = usuarioExistente ? usuarioExistente.nonce : 0; // si nunca se registor su nonce arranca en 0
  //armado de la 712
  const message = {
    operation: "register",
    contract: CFP_FACTORY_ADDRESS.toLowerCase(),
    nonce,
    name,
  };

  let msgSignerAddress;
  try {
    msgSignerAddress = ethers.verifyTypedData(
      domain,
      types,
      message,
      signature,
    ); //aca descubro quien firmo ese message
  } catch (e) {
    //console.error(e);
    return res.status(ERROR_REGISTRY["INVALID_SIGNATURE"].status).json({
      id: "INVALID_SIGNATURE",
      message: ERROR_REGISTRY["INVALID_SIGNATURE"].message,
    });
  }
  // el que firmo sea la misma address de el que esta pidiendo ser authorized
  if (msgSignerAddress.toLowerCase() !== addressLower) {
    return res.status(ERROR_REGISTRY["INVALID_SIGNATURE"].status).json({
      id: "INVALID_SIGNATURE",
      message: ERROR_REGISTRY["INVALID_SIGNATURE"].message,
    });
  }
  try {
    let status = "pending";
    let isRegistered = await factoryContract.isRegistered(addressLower);
    if (isRegistered) status = "registered";
    let isAuthorized = await factoryContract.isAuthorized(addressLower);
    if (isAuthorized) status = "authorized";

    if (usuarioExistente) {
      // Caso: Re-registro de una cuenta archivada
      await registrationsRepository.updateRegistrationsDb(
        db,
        addressLower,
        name,
        status,
      );
    } else {
      // Caso: Cuenta completamente nueva
      await registrationsRepository.insertRegistrationsDb(
        db,
        addressLower,
        status,
        name,
      );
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
  const registration = await registrationsRepository.getRegistrationsDb(
    db,
    address,
  );
  if (registration) {
    //ya esta en la bd
    return res.status(200).json({
      id: "OK",
      status: registration.status,
      nonce: Number(registration.nonce),
      name: registration.name,
    });
  } else {
    const isRegistered = await factoryContract.isRegistered(address); //quedo en pending

    if (!isRegistered) {
      return res.status(200).json({
        id: "OK",
        status: "pending",
      });
    }

    const isAuthorized = await factoryContract.isAuthorized(address);
    if (isAuthorized) {
      return res.status(200).json({
        id: "OK",
        status: "authorized",
      });
    }
    if (isRegistered) {
      return res.status(200).json({
        id: "OK",
        status: "registered",
      });
    }
  }
}


export async function registrationsGetAll(req, res) {
  const db = getDb();
  const allRegistrations = await registrationsRepository.getAllRegistrationsDb(db);
  return res.status(200).json(
    allRegistrations.map(r => ({
      address: r.address,
      name: r.name,
      nonce: Number(r.nonce),
      status: r.status,
    }))
  );
}

export async function registrationsPatch(req, res) {
  const db = getDb();
  let address = req.params.address.toLowerCase();
  let signature = req.body.signature;
  let newName = req.body.name.trim();

  const registration = await registrationsRepository.getRegistrationsDb(
    db,
    address,
  );
  if (registration) {
    let nonce = registration.nonce;
    const message = {
      operation: "register",
      contract: CFP_FACTORY_ADDRESS.toLowerCase(),
      nonce,
      name: newName,
    };

    let msgSignerAddress;
    try {
      msgSignerAddress = ethers.verifyTypedData(
        domain,
        types,
        message,
        signature,
      ); //aca descubro quien firmo ese message      // console.log(`Firma verificada. Creador asignado: ${msgSignerAddress}`);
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
    await registrationsRepository.updateNameRegistrationsDb(
      db,
      newName,
      address,
    );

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

export async function getAdminAddress(req, res) {
  return res.status(200).json({ address: CFP_ADMIN_ADDRESS });
}

export async function getAdminNonce(req, res) {
  const db = getDb();
  const admin = await registrationsRepository.getRegistrationsDb(
    db,
    CFP_ADMIN_ADDRESS,
  );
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

  let admin = await registrationsRepository.getRegistrationsDb(
    db,
    CFP_ADMIN_ADDRESS,
  );
  const nonceAdmin = admin.nonce;

  //armado de la 712
  const message = {
    operation: "authorize",
    contract: CFP_FACTORY_ADDRESS.toLowerCase(),
    nonce: nonceAdmin,
    target: address,
  };

  let msgSignerAddress;
  try {
    msgSignerAddress = ethers.verifyTypedData(
      domain,
      typesAdmin,
      message,
      signature,
    );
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

  const target = await registrationsRepository.getRegistrationsDb(db, address);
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
    await registrationsRepository.updateRegistrationsStatusDb(
      db,
      address,
      "authorized",
    );
    await registrationsRepository.incrementNonceRegistrationsDb(
      db,
      CFP_ADMIN_ADDRESS,
    );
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

  let admin = await registrationsRepository.getRegistrationsDb(
    db,
    CFP_ADMIN_ADDRESS,
  );
  const nonceAdmin = admin.nonce;

  //armado de la 712
  const message = {
    operation: "unauthorize",
    contract: CFP_FACTORY_ADDRESS.toLowerCase(),
    nonce: nonceAdmin,
    target: address,
  };

  let msgSignerAddress;
  try {
    msgSignerAddress = ethers.verifyTypedData(
      domain,
      typesAdmin,
      message,
      signature,
    );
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

  const target = await registrationsRepository.getRegistrationsDb(db, address);
  if (!target) {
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
    await registrationsRepository.updateRegistrationsStatusDb(db, address, "pending");
    await registrationsRepository.incrementNonceRegistrationsDb(
      db,
      CFP_ADMIN_ADDRESS,
    );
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
