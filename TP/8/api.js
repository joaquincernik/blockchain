import express from "express";
import path from "path";
import fs from "fs";
import dotenv from "dotenv";
import { fileURLToPath } from "url";
import { ethers, NonceManager } from "ethers";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const addressContract = process.env.CONTRACT_ADDRESS; //address

//obtenemos la direccion
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const abiPath = path.join(__dirname, process.env.CONTRACT_ABI);
const abiCfpPath = path.join(__dirname, process.env.CONTRACT_ABI_CFP);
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
const urlNodo = process.env.NODE_RPC_URL || "http://127.0.0.1:8545";
const provider = new ethers.JsonRpcProvider(urlNodo, null, {
  cacheTimeout: -1,
}); //conectamos al nodo de hardhat

// creamos la billetera del owner con la mnemonic
const wallet = ethers.Wallet.fromPhrase(process.env.MNEMONIC_PHRASE, provider);

let txQueue = Promise.resolve();

async function sendSerialized(fn) {
  const prev = txQueue;
  let release;
  txQueue = new Promise((resolve) => {
    release = resolve;
  });
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

const factoryContract = new ethers.Contract(
  addressContract,
  factoryABI,
  wallet,
);

// -----------------MIDDLEWARESS ---------------
const validateAddress = (req, res, next) => {
  const address = req.body.address;
  if (!ethers.isAddress(address)) {
    return res.status(400).json({
      id: "INVALID_ADDRESS",
      message: "Dirección inválida",
    });
  }
  next(); // Si está todo bien, pasa al siguiente bloque
};

const validateHeader = (req, res, next) => {
  //check de la cabecera
  if (!req.is("application/json"))
    return res
      .status(400)
      .json({ id: "INVALID_MIMETYPE", message: "Tipo MIME inválido" });

  next(); // Si está todo bien, pasa al siguiente bloque
};

const validateCallId = (req, res, next) => {
  //check del callId
  if (!ethers.isHexString(req.body.callId, 32))
    return res.status(400).json({
      id: "INVALID_CALLID",
      message: "Identificador de llamado incorrecto",
    });

  next(); // Si está todo bien, pasa al siguiente bloque
};

const validateProposalFormat = (req, res, next) => {
  //check del callId
  if (!ethers.isHexString(req.body.proposal, 32))
    return res.status(400).json({
      id: "INVALID_PROPOSAL",
      message: "Formato de propuesta incorrecto",
    });

  next(); // Si está todo bien, pasa al siguiente bloque
};

const validatePresenceCreate = (req, res, next) => {
  if (!req.body)
    return res
      .status(400)
      .json({ id: "MISSING_FIELD", message: "Campo requerido ausente" });
  if (
    req.body.callId == undefined ||
    req.body.closingTime == undefined ||
    req.body.signature == undefined
  )
    return res
      .status(400)
      .json({ id: "MISSING_FIELD", message: "Campo requerido ausente" });

  next(); // Si está todo bien, pasa al siguiente bloque
};

const validateIsoDate = (req, res, next) => {
  //check del closingTIme
  const closingTime = req.body.closingTime;
  if (typeof closingTime !== "string" || !isIsoDate(closingTime)) {
    //console.log(closingTime);
    return res.status(400).json({
      id: "INVALID_TIME_FORMAT",
      message: "Formato de tiempo incorrecto",
    });
  }

  next(); // Si está todo bien, pasa al siguiente bloque
};

const validatePresenceRegister = (req, res, next) => {
  if (!req.body)
    return res
      .status(400)
      .json({ id: "MISSING_FIELD", message: "Campo requerido ausente" });

  if (req.body.address == undefined || req.body.signature == undefined)
    return res
      .status(400)
      .json({ id: "MISSING_FIELD", message: "Campo requerido ausente" });

  next(); // Si está todo bien, pasa al siguiente bloque
};

const validatePresenceRegisterProposal = (req, res, next) => {
  // check de que esten los datos
  if (!req.body)
    return res
      .status(400)
      .json({ id: "MISSING_FIELD", message: "Campo requerido ausente" });

  if (req.body.callId == undefined || req.body.proposal == undefined)
    return res
      .status(400)
      .json({ id: "MISSING_FIELD", message: "Campo requerido ausente" });

  next(); // Si está todo bien, pasa al siguiente bloque
};
//-------------------------

// Rutas
app.post(
  "/create",
  validateHeader,
  validatePresenceCreate,
  //validateAddress,
  validateCallId,
  validateIsoDate,
  async (req, res) => {
    const { callId, closingTime, signature } = req.body;
    //check de que esten los campos
    // // console.log(req.body);

    const unixTimestamp = Math.floor(new Date(closingTime).getTime() / 1000);
    // // console.log(unixTimestamp);

    const payloadHex = ethers.solidityPacked(
      ["address", "bytes32", "uint256"],
      [addressContract, callId, unixTimestamp],
    ); //aca concateno todo
    const messageBytes = ethers.getBytes(payloadHex);
    let msgSignerAddress;
    try {
      msgSignerAddress = ethers.verifyMessage(messageBytes, signature); //aca descubro quien firmo ese message
      // console.log(`Firma verificada. Creador asignado: ${msgSignerAddress}`);
    } catch (e) {
      // console.error(e);
      return res.status(400).json({
        id: "INVALID_SIGNATURE",
        message: "Firma inválida",
      });
    }
    try {
      // console.log(unixTimestamp);

      const tx = await sendSerialized(() =>
        factoryContract.createFor(callId, unixTimestamp, msgSignerAddress),
      );
      const receipt = await tx.wait();
      res.status(201).json({
        id: "OK",
        message: "OK",
      });
    } catch (error) {
      //403 UNAOUTHARIZED
      if (error.code === "CALL_EXCEPTION" && error.reason === "No autorizado") {
        return res.status(403).json({
          id: "UNAUTHORIZED",
          message: "No autorizado",
        });
      }

      // 403, LLAMADO YA EXISTE
      if (
        error.code === "CALL_EXCEPTION" &&
        error.reason === "El llamado ya existe"
      ) {
        return res.status(403).json({
          id: "ALREADY_CREATED",
          message: "El llamado ya existe",
        });
      }

      if (
        error.code === "CALL_EXCEPTION" &&
        error.reason ===
          "El cierre de la convocatoria no puede estar en el pasado"
      ) {
        return res.status(400).json({
          id: "INVALID_CLOSING_TIME",
          message: "Tiempo de cierre inválido",
        });
      }

      console.error(error);
      return res.status(500).json({
        id: "INTERNAL_ERROR",
        message: "Error interno",
      });
    }
  },
);

app.post(
  "/register",
  validateHeader,
  validatePresenceRegister,
  validateAddress,
  async (req, res) => {
    const { address, signature } = req.body;

    //este mensaje tiene solo el address del pibe, no hace falta hacer tanto bochinche
    const messageBytes = ethers.getBytes(addressContract);
    let msgSignerAddress;
    try {
      msgSignerAddress = ethers.verifyMessage(messageBytes, signature); //aca descubro quien firmo ese message
    } catch (e) {
      //console.error(e);
      return res.status(400).json({
        id: "INVALID_SIGNATURE",
        message: "Firma inválida",
      });
    }
    // el que firmo sea la misma address de el que esta pidiendo ser authorized
    if (msgSignerAddress.toLowerCase() !== address.toLowerCase()) {
      return res.status(400).json({
        id: "INVALID_SIGNATURE",
        message: "Firma inválida",
      });
    }
    try {
      if (await factoryContract.isAuthorized(msgSignerAddress))
        return res.status(403).json({
          id: "ALREADY_AUTHORIZED",
          message: "Ya está autorizado",
        });
      const tx = await sendSerialized(() =>
        factoryContract.authorize(msgSignerAddress),
      );
      const receipt = await tx.wait();
      res.status(200).json({
        id: "OK",
        message: "OK",
      });
    } catch (error) {
      //// console.error(error);
      //403 YA AUTHORIZED
      if (error.code === "CALL_EXCEPTION" && error.reason === "No autorizado") {
        return res.status(403).json({
          id: "UNAUTHORIZED",
          message: "El llamado ya existe",
        });
      }
      console.error(error);
      return res.status(500).json({
        id: "INTERNAL_ERROR",
        message: "Error interno",
      });
    }
  },
);

app.post(
  "/register-proposal",
  validateHeader,
  validatePresenceRegisterProposal,
  validateCallId,
  validateProposalFormat,
  async (req, res) => {
    const { callId, proposal } = req.body;

    try {
      const tx = await sendSerialized(() =>
        factoryContract.registerProposal(callId, proposal),
      );
      const receipt = await tx.wait();
      res.status(201).json({
        id: "OK",
        message: "OK",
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
  },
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

app.get("/calls/:call_id", async (req, res) => {
  const callId = req.params.call_id;

  if (!ethers.isHexString(callId, 32))
    return res.status(400).json({
      id: "INVALID_CALLID",
      message: "Identificador de llamado incorrecto",
    });

  try {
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
  }
});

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

app.get("/proposal-data/:call_id/:proposal", async (req, res) => {
  const callId = req.params.call_id;
  const proposal = req.params.proposal;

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

    res.status(200).json({
      blockNumber: Number(proposalData.blockNumber),
      sender: proposalData.sender,
      timestamp: isoDateString,
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }
});

app.listen(PORT, () => {
  console.log(`Servidor ejecutándose en http://localhost:${PORT}`);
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
