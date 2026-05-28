import express from "express";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { ethers, NonceManager } from "ethers";
import {
  validateAddress,
  validateHeader,
  validateCallId,
  validateProposalFormat,
  validatePresenceCreate,
  validateIsoDate,
  validatePresenceRegister,
  validatePresenceRegisterProposal,
  validateBytesLengthDescription,
  validateBytesLengthTitle,
  validateBytesName,
  validateFiles,
} from "./middlewares.js";
import sqlite3 from "sqlite3";
import { open } from "sqlite";
import * as cfpController from "./cfpController.js";
import {
  initDb,
  insertarNuevoRegistro,
  authorizeRegistrationDb,
  unauthorizeRegistrationDb,
  insertCfp,
  obtenerRegistro,
  updateRegistrationState
} from "./database.js";
const app = express();
const PORT = 5000;

const urlNodo = "http://127.0.0.1:8545";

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

// Rutas
app.post(
  "/create",
  validateHeader,
  validatePresenceCreate,
  validateCallId,
  validateBytesLengthTitle,
  validateBytesLengthDescription,
  cfpController.create,
);

app.post(
  "/register",
  validateHeader,
  validatePresenceRegister,
  validateBytesName,
  validateAddress,
  cfpController.register,
);

app.post(
  "/register-proposal",
  validateHeader,
  validatePresenceRegisterProposal,
  validateCallId,
  validateBytesLengthTitle,
  validateBytesLengthDescription,
  validateFiles,
  cfpController.registerProposal,
);

app.get("/authorized/:address", async (req, res) => {
  const address = req.params.address;

  if (!ethers.isAddress(address)) {
    return res.status(400).json({
      id: "INVALID_ADDRESS",
      message: "Dirección inválida",
    });
  }

  try {
    const tx = await factoryContract.isAuthorized(address);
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
});

app.get("/calls/:call_id", cfpController.callId);
app.get("/registrations/:address", cfpController.registrationsGet);
app.patch(
  "/registrations/:address",
  validateHeader,
  validateBytesName,
  cfpController.registrationsPatch,
);

app.get("/admin/nonce", cfpController.getAdminNonce);
app.post("/authorize/:address", validateHeader, cfpController.authorize);
app.post("/unauthorize/:address", validateHeader, cfpController.unauthorize);
app.post("/verify-proof", validateHeader, cfpController.verifyMerkel);
app.get("/closing-time/:call_id", async (req, res) => {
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
});

app.get("/contract-address", async (req, res) => {
  res.status(200).json({
    address: factoryContract.target,
  });
});

app.get("/contract-owner", async (req, res) => {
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
});

app.get("/proposal-data/:call_id/:proposal", cfpController.proposalData);

async function handle(evt, db) {
  if (evt.eventName == "CreatorRegistered") {
    let addressRegistred = evt.args[0];
    let registrationDb = await obtenerRegistro(db,addressRegistred)
    if(!registrationDb){

      await insertarNuevoRegistro(db, addressRegistred);
    }
    else{
      await updateRegistrationState(db,addressRegistred,'registered')
    }
  } else if (evt.eventName == "CreatorAuthorized") {
    let addressAuthorized = evt.args[0];
    await authorizeRegistrationDb(db, addressAuthorized);
  } else if (evt.eventName == "CreatorUnauthorized") {
    let addressAuthorized = evt.args[0];
    await unauthorizeRegistrationDb(db, addressAuthorized);
  }
   else if (evt.eventName == "CFPCreated") {
    let callId = evt.args[1];
    await insertCfp(db, callId);
  }
}
async function polling(db) {
  // ethers v6 — estrategia poll
  let lastBlock = await provider.getBlockNumber();
  while (true) {
    await new Promise((r) => setTimeout(r, 1000));
    const currentBlock = await provider.getBlockNumber();
    if (currentBlock > lastBlock) {
      for (const evt of await factoryContract.queryFilter(
        "*",
        lastBlock + 1,
        currentBlock,
      )) //todos los eventos de creator registered entre el last block + 1 y el current
        handle(evt, db);
      lastBlock = currentBlock;
    }
  }
}
app.listen(PORT, async () => {
  const db = await initDb(CFP_DB_PATH);
  console.log(`Contrato desplegado en: ${CFP_FACTORY_ADDRESS}`);
  console.log(`Mnemonic usado: "${CFP_MNEMONIC}"`);
  console.log(`Admin address: ${CFP_ADMIN_ADDRESS}`);
  console.log(`Base de datos conectada en: ${CFP_DB_PATH}`);
  console.log(`Servidor ejecutándose en http://localhost:${PORT}`);
  polling(db).catch(err => console.error("Error crítico en el polling:", err));
});

function isIsoDate(str) {
  const isoRegex =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?(Z|[+-]\d{2}:\d{2})$/;
  if (!isoRegex.test(str)) return false;

  const date = new Date(str);

  // Para verificar que la fecha sea real (ej: que no hayan puesto 31 de febrero),
  // comparamos el valor numérico del tiempo. Si es una fecha inválida, da NaN.
  return !isNaN(date.getTime());
}
