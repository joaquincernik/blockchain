import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { ethers } from "ethers";
import { getDb } from "../database/database.js";
import * as registrationsRepository from "../database/repository/registrationsRepository.js";
import { ERROR_REGISTRY } from "../utils/errors.js";
import { factoryContract } from "../api.js";
import { domain } from "../api.js";
import { batchReverseResolve, reverseResolve } from "../utils/ens.js";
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

  if (addressLower === CFP_ADMIN_ADDRESS) {
    return res.status(ERROR_REGISTRY["UNAUTHORIZED"].status).json({
      id: "UNAUTHORIZED",
      message: "El administrador no puede registrarse como creador",
    });
  }

  //primero chequeamos con la bd
  const usuarioExistente = await registrationsRepository.getRegistrationsDb(
    db,
    addressLower,
  );

  //aca ya sabemos que hizo el registro mediante la api antes
  if (usuarioExistente?.name != null) {
    return res.status(ERROR_REGISTRY["ALREADY_IN_SYSTEM"].status).json({
      id: "ALREADY_IN_SYSTEM",
      message: ERROR_REGISTRY["ALREADY_IN_SYSTEM"].message,
      status: usuarioExistente.status,
    });
  }

  const nonce = usuarioExistente.nonce ?? 0;
  //armado de la 712
  const message = {
    operation: "register",
    contract: CFP_FACTORY_ADDRESS.toLowerCase(),
    nonce,
    name,
  };

  //armado de la firma
  let msgSignerAddress;
  try {
    msgSignerAddress = ethers.verifyTypedData(
      domain,
      types,
      message,
      signature,
    ); //aca descubro quien firmo ese message
  } catch (e) {
    console.error(e);
    return res.status(ERROR_REGISTRY["INVALID_SIGNATURE"].status).json({
      id: "INVALID_SIGNATURE",
      message: ERROR_REGISTRY["INVALID_SIGNATURE"].message,
    });
  }

  try {
    //hasta aca dejamos su nombre en la bd con estaado pending
    if (usuarioExistente) {
      await registrationsRepository.syncNameRegistrationsDb(
        db,
        name,
        addressLower,
      );
    } else {
      await registrationsRepository.insertRegistrationsDb(
        db,
        addressLower,
        "pending",
        name,
      );
    }

    // Limpiar registro temporal si existe
    await registrationsRepository.deleteTemporalDb(db, addressLower);

    //primero hay que asegurarnos de que en la blockchain ya este registrado
    if (await factoryContract.isRegistered(addressLower)) {
      //recien ahora actualizamos el estado
      await registrationsRepository.updateRegistrationsStatusDb(
        db,
        addressLower,
        "registered",
      );
      res.status(200).json({
        id: "OK",
        message: "OK",
        status: "registered",
      });
    }
  } catch (error) {
    //// console.error(error);

    console.error(error);
    return res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }
}

export async function registerTemporal(req, res) {
  const { address, name } = req.body;
  const db = getDb();
  const addressLower = address.toLowerCase();

  try {
    await registrationsRepository.insertTemporalDb(
      db,
      addressLower,
      name.trim(),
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

export async function getTemporal(req, res) {
  const address = req.params.address.toLowerCase();
  const db = getDb();

  try {
    const record = await registrationsRepository.getTemporalDb(db, address);
    if (record) {
      res.status(200).json({ address: record.address, name: record.name });
    } else {
      res.status(200).json(null);
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({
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
    const ensName = await reverseResolve(address);
    return res.status(200).json({
      id: "OK",
      status: registration.status,
      nonce: Number(registration.nonce),
      name: registration.name,
      ensName: ensName || null,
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
  const allRegistrations =
    await registrationsRepository.getAllRegistrationsDb(db);

  // Enriquecer con nombres ENS
  const addrs = allRegistrations.map((r) => r.address);
  const ensNames = await batchReverseResolve(addrs);

  return res.status(200).json(
    allRegistrations.map((r) => ({
      address: r.address,
      name: r.name,
      nonce: Number(r.nonce),
      status: r.status,
      ensName: ensNames.get(r.address.toLowerCase()) || null,
    })),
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

export async function getPendingCreators(req, res) {
  try {
    const pending = await factoryContract.getAllPending();
    return res.status(200).json({
      id: "OK",
      creators: pending.map((addr) => addr.toLowerCase()),
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }
}

export async function adminCreators(req, res) {
  try {
    const count = Number(await factoryContract.creatorsCount());
    const authorizedAddrs = [];
    for (let i = 0; i < count; i++) {
      authorizedAddrs.push(
        (await factoryContract.creatorsList(i)).toLowerCase(),
      );
    }

    const pendingAddrs = (await factoryContract.getAllPending()).map((a) =>
      a.toLowerCase(),
    );

    const db = getDb();
    const dbRegistrations =
      await registrationsRepository.getAllRegistrationsDb(db);
    const dbMap = {};
    for (const r of dbRegistrations) {
      dbMap[r.address.toLowerCase()] = { name: r.name, nonce: Number(r.nonce) };
    }

    const enrich = (addr) => ({
      address: addr,
      name: dbMap[addr]?.name || null,
      nonce: dbMap[addr]?.nonce ?? null,
    });

    // Enriquecer con nombres ENS
    const allAddrs = [...authorizedAddrs, ...pendingAddrs];
    const ensNames = await batchReverseResolve(allAddrs);

    const enrichWithENS = (addr) => ({
      ...enrich(addr),
      ensName: ensNames.get(addr) || null,
    });

    return res.status(200).json({
      authorized: authorizedAddrs.map(enrichWithENS),
      pending: pendingAddrs.map(enrichWithENS),
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }
}

export async function creatorsGetAll(req, res) {
  try {
    const count = Number(await factoryContract.creatorsCount());
    const addrs = [];
    for (let i = 0; i < count; i++) {
      addrs.push((await factoryContract.creatorsList(i)).toLowerCase());
    }

    const db = getDb();
    const dbRegistrations =
      await registrationsRepository.getAllRegistrationsDb(db);
    const dbMap = {};
    for (const r of dbRegistrations) {
      dbMap[r.address.toLowerCase()] = {
        name: r.name,
        nonce: Number(r.nonce),
        status: r.status,
      };
    }

    const result = addrs.map((addr) => ({
      address: addr,
      name: dbMap[addr]?.name || null,
      nonce: dbMap[addr]?.nonce ?? null,
      status: dbMap[addr]?.status || "authorized",
    }));

    // Enriquecer con nombres ENS
    const ensNames = await batchReverseResolve(addrs);
    for (const r of result) {
      r.ensName = ensNames.get(r.address) || null;
    }

    return res.status(200).json(result);
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }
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
    await registrationsRepository.updateRegistrationsStatusDb(
      db,
      address,
      "pending",
    );
    await registrationsRepository.incrementNonceRegistrationsDb(
      db,
      CFP_ADMIN_ADDRESS,
    );
    await registrationsRepository.syncNameRegistrationsDb(db, null, address);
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
