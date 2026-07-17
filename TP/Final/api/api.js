import express from "express";
import path from "path";
import fs from "fs";
import { unlink } from "fs/promises";
import { fileURLToPath } from "url";
import { ethers } from "ethers";
import cors from "cors";
import {
  validateAddress,
  validateHeader,
  validateCallId,
  validatePresenceCreate,
  validatePresenceRegister,
  validatePresenceRegisterProposal,
  validateBytesLengthDescription,
  validateBytesLengthTitle,
  validateBytesName,
  validateFiles,
  validateAddressParam,
  validateProposalFormat,
  validatePresenceRegistrationPatch,
} from "./middlewares/middlewares.js";
import * as cfpController from "./controllers/cfpController.js";
import * as registrationController from "./controllers/registrationController.js";
import * as proposalController from "./controllers/proposalController.js";
import {
  initENS,
  resolveName,
  reverseResolve,
  isNameRegistered,
  batchReverseResolve,
  getRegistryAddress,
  getResolverAddress,
} from "./utils/ens.js";

import { initDb, closeDb } from "./database/database.js";
import * as callsRepository from "./database/repository/callsRepository.js";
import * as registrationsRepository from "./database/repository/registrationsRepository.js";
const app = express();
app.use(cors());
const PORT = 5000;

const urlNodo = "http://127.0.0.1:8545";

//variables de entorno
const CFP_FACTORY_ADDRESS = process.env.CFP_FACTORY_ADDRESS; //address DONDE FUE DESPLEGAFO LA FACT
const CFP_MNEMONIC_ADMIN = process.env.CFP_MNEMONIC_ADMIN;
const CFP_MNEMONIC = process.env.CFP_MNEMONIC;

const CFP_ADMIN_ADDRESS = process.env.CFP_ADMIN_ADDRESS.toLowerCase();
const CFP_DB_PATH = process.env.CFP_DB_PATH || "./database/cfp.db";

// Variables ENS
const CFP_ENS_REGISTRY = process.env.CFP_ENS_REGISTRY;
const CFP_ENS_RESOLVER = process.env.CFP_ENS_RESOLVER;

//obtenemos la direccion
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadAbi(relPath) {
  const raw = fs.readFileSync(path.join(__dirname, relPath), "utf8");
  return JSON.parse(raw).abi;
}

const factoryABI = loadAbi("../contracts/artifacts/contracts/CFPFactory.sol/CFPFactory.json");
const cfpABI = loadAbi("../contracts/artifacts/contracts/CFP.sol/CFP.json");
const ensRegistryAbi = loadAbi("../contracts/artifacts/contracts/ENSRegistry.sol/ENSRegistry.json");
const ensResolverAbi = loadAbi("../contracts/artifacts/contracts/PublicResolver.sol/PublicResolver.json");

//para las nuevas firmas
export const domain = {
  name: "CFP API",
  version: "1",
  chainId: 31337,
  verifyingContract: CFP_FACTORY_ADDRESS,
};
app.use(express.json());
//app.use(express.urlencoded({ extended: true }));

//configuracion de conexion al contrato
export const provider = new ethers.JsonRpcProvider(urlNodo, undefined, {
  cacheTimeout: -1,
}); //conectamos al nodo de hardhat

// creamos la billetera del owner con la mnemonic
export const wallet = ethers.Wallet.fromPhrase(CFP_MNEMONIC, provider);

export const factoryContract = new ethers.Contract(
  CFP_FACTORY_ADDRESS,
  factoryABI,
  wallet,
);

// Inicializar ENS si las variables de entorno están configuradas
if (CFP_ENS_REGISTRY && CFP_ENS_RESOLVER) {
  initENS(provider, CFP_ENS_REGISTRY, ensRegistryAbi, CFP_ENS_RESOLVER, ensResolverAbi);
}

// Rutas de CFP --------------------------
app.post(
  "/create",
  validateHeader,
  validatePresenceCreate,
  validateCallId,
  validateBytesLengthTitle,
  validateBytesLengthDescription,
  cfpController.create,
);
app.get("/calls", cfpController.callsGetAll);
app.get(
  "/my-calls/:address",
  validateAddressParam,
  cfpController.getMyCalls,
);
app.get("/calls/:call_id", cfpController.callId);
app.post(
  "/call-temporal",
  validateHeader,
  cfpController.saveCallTemporal,
);
app.get(
  "/calls-temporal/:address",
  validateAddressParam,
  cfpController.getCallsTemporal,
);
app.post(
  "/verify-proof",
  validateHeader,
  validateProposalFormat,
  cfpController.verifyMerkel,
);
app.get("/closing-time/:call_id", cfpController.closingTime);
app.get("/contract-address", cfpController.contractAddress);
app.get("/contract-abi", (req, res) => {
  res.status(200).json({
    factoryABI,
  });
}); // NEWWWW
app.get("/contract-owner", cfpController.contractOwner);

// Rutas de ENS ---------------------------------------------------------
app.get("/ens/config", (req, res) => {
  res.status(200).json({
    registry: getRegistryAddress(),
    resolver: getResolverAddress(),
  });
});
app.get("/ens/abis", (req, res) => {
  res.status(200).json({
    registry: ensRegistryAbi,
    resolver: ensResolverAbi,
    fifsRegistrar: loadAbi("../contracts/artifacts/contracts/FIFSRegistrar.sol/FIFSRegistrar.json"),
    reverseRegistrar: loadAbi("../contracts/artifacts/contracts/ReverseRegistrar.sol/ReverseRegistrar.json"),
  });
});
app.get("/ens/resolve/:name", async (req, res) => {
  const name = req.params.name;
  const address = await resolveName(name);
  res.status(200).json({ name, address: address || null });
});
app.get("/ens/reverse/:address", async (req, res) => {
  const address = req.params.address;
  const name = await reverseResolve(address);
  res.status(200).json({ address, name: name || null });
});
app.get("/ens/check/:name", async (req, res) => {
  const name = req.params.name;
  const registered = await isNameRegistered(name);
  res.status(200).json({ name, registered });
});
app.get("/ens/batch-reverse", async (req, res) => {
  const addresses = (req.query.addresses || "").split(",").filter(Boolean);
  if (addresses.length === 0) {
    return res.status(200).json({});
  }
  const results = await batchReverseResolve(addresses);
  const obj = {};
  for (const [addr, name] of results) {
    obj[addr] = name;
  }
  res.status(200).json(obj);
});
//---------------------------------------------------

// Rutas de registration -----------------------------
app.post(
  "/register",
  validateHeader,
  validatePresenceRegister,
  validateBytesName,
  validateAddress,
  registrationController.register,
);
app.get(
  "/authorized/:address",
  validateAddressParam,
  registrationController.authorizedAddress,
);
app.get(
  "/registrations/:address",
  validateAddressParam,
  registrationController.registrationsGet,
);
app.get("/registrations", registrationController.registrationsGetAll);
app.patch(
  "/registrations/:address",
  validateHeader,
  validateAddressParam,
  validatePresenceRegistrationPatch,
  validateBytesName,
  registrationController.registrationsPatch,
);
app.get("/admin/nonce", registrationController.getAdminNonce);
app.get("/admin/address", registrationController.getAdminAddress);
app.get("/admin/pending-creators", registrationController.getPendingCreators);
app.get("/admin/creators", registrationController.adminCreators);
app.get("/creators", registrationController.creatorsGetAll);
app.post(
  "/register-temporal",
  validateHeader,
  validateAddress,
  validateBytesName,
  registrationController.registerTemporal,
);
app.get(
  "/register-temporal/:address",
  validateAddressParam,
  registrationController.getTemporal,
);
app.post(
  "/authorize/:address",
  validateHeader,
  validateAddressParam,
  registrationController.authorize,
);
app.post(
  "/unauthorize/:address",
  validateHeader,
  validateAddressParam,
  registrationController.unauthorize,
);
//---------------------------------------------------------------------

//rutas de proposal ----------------------------------------------
app.post(
  "/register-proposal",
  validateHeader,
  validatePresenceRegisterProposal,
  validateCallId,
  validateBytesLengthTitle,
  validateBytesLengthDescription,
  validateFiles,
  proposalController.registerProposal,
);
app.get("/proposal-data/:call_id/:proposal", cfpController.proposalData);

// Rutas de delivery ---------------------------------------------
const deliveryUpload = cfpController.upload.fields([
  { name: "receipt", maxCount: 1 },
  { name: "files" },
]);

app.post("/deliver/:callId", deliveryUpload, cfpController.deliverPostClose);
app.get("/deliveries/:callId", cfpController.getCallDeliveries);
app.get("/deliveries/:callId/proposals", cfpController.getCallProposalsForDelivery);
app.get("/files/:callId/:proposalId", cfpController.getProposalFiles);
app.get("/files/:callId/:proposalId/:filename", cfpController.getFile);

async function handle(evt, db) {
  try {
    console.log("SE ESCUCHO UN EVENTO Y SE SINCRONIZO CON BD");

    //que el creator registerted se maneje enteramente con la api
    if (evt.eventName == "CreatorRegistered") {
      let addressRegistred = evt.args[0].toLowerCase();
      let registrationDb = await registrationsRepository.getRegistrationsDb(
        db,
        addressRegistred,
      );
      //para que no muestre sin el nombre, tengo que asegurarme que haya terminado el ultimo paso mediante la api.
      //Por lo tanto lo dejo en estado pending hasta que complete los pasos
      if (!registrationDb) {
        await registrationsRepository.insertRegistrationsDb(
          db,
          addressRegistred,
          "pending",
        );
      } else {
        //significa que la transaccion llego despues que la firma
        await registrationsRepository.updateRegistrationsStatusDb(
          db,
          addressRegistred,
          "registered",
        );
      }
    } else if (evt.eventName == "CreatorAuthorized") {
      let addressAuthorized = evt.args[0].toLowerCase();
      await registrationsRepository.updateRegistrationsStatusDb(
        db,
        addressAuthorized,
        "authorized",
      );
    } else if (evt.eventName == "CreatorUnauthorized") {
      let addressAuthorized = evt.args[0].toLowerCase();
      await registrationsRepository.updateRegistrationsStatusDb(
        db,
        addressAuthorized,
        "pending",
      );
    } else if (evt.eventName == "CFPCreated") {
      let callId = evt.args[1];
      await callsRepository.updateCallsStatusDb(db, callId);
    }
  } catch (error) {
    console.error(`Error procesando evento ${evt.eventName}:`, error);
  }
}
async function deleteDatabase() {
  await closeDb();
  try {
    await unlink(CFP_DB_PATH);
    console.log(`Base de datos eliminada: ${CFP_DB_PATH}`);
  } catch (err) {
    if (err.code !== "ENOENT") {
      console.error("Error al eliminar la base de datos:", err.message);
    }
  }
}
async function polling(db) {
  try {
    let lastBlock = await provider.getBlockNumber();
    while (true) {
      await new Promise((r) => setTimeout(r, 1000));
      const currentBlock = await provider.getBlockNumber();
      if (currentBlock > lastBlock) {
        for (const evt of await factoryContract.queryFilter(
          "*",
          lastBlock + 1,
          currentBlock,
        ))
          await handle(evt, db);
        lastBlock = currentBlock;
      }
    }
  } catch (err) {
    console.error(
      "El nodo Hardhat parece estar caído. Eliminando base de datos...",
      err.message,
    );
    await deleteDatabase();
    console.error("Cerrando servidor por caída del nodo...");
    process.exit(1);
  }
}
app.listen(PORT, async () => {
  const db = await initDb(CFP_DB_PATH, CFP_ADMIN_ADDRESS);
  console.log(`Contrato desplegado en: ${CFP_FACTORY_ADDRESS}`);
  console.log(`Mnemonic usado para desplegar el contrato: "${CFP_MNEMONIC}"`);
  console.log(`Admin address: ${CFP_ADMIN_ADDRESS}`);
  if (CFP_ENS_REGISTRY) {
    console.log(`ENS Registry: ${CFP_ENS_REGISTRY}`);
    console.log(`ENS Resolver: ${CFP_ENS_RESOLVER}`);
  }
  console.log(`Base de datos conectada en: ${CFP_DB_PATH}`);
  console.log(`Servidor ejecutándose en http://localhost:${PORT}`);
  polling(db).catch((err) =>
    console.error("Error crítico en el polling:", err),
  );
});
