import express from "express";
import path from "path";
import fs from "fs";
import dotenv from "dotenv";
import { fileURLToPath } from "url";
import { ethers } from "ethers";
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const addressContract = process.env.CONTRACT_ADDRESS; //address

//obtenemos la direccion
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const abiPath = path.join(__dirname, process.env.CONTRACT_ABI);

//leemos el archivo JSON
const artifactRaw = fs.readFileSync(abiPath, "utf8"); // Lee el archivo como texto
const artifactJson = JSON.parse(artifactRaw); // Lo transforma en un objeto JS
const factoryABI = artifactJson.abi; // abi

app.use(express.json());
//app.use(express.urlencoded({ extended: true }));

//configuracion de conexion al contrato
const urlNodo = process.env.NODE_RPC_URL || "http://127.0.0.1:8545";
const provider = new ethers.JsonRpcProvider(urlNodo); //conectamos al nodo de hardhat

// creamos la billetera del owner con la mnemonic
const wallet = ethers.Wallet.fromPhrase(process.env.MNEMONIC_PHRASE, provider);

const factoryContract = new ethers.Contract(
  addressContract,
  factoryABI,
  wallet,
);

// Rutas
app.post(
  "/create",
  validateAddress,
  validateCallId,
  validateHeader,
  validateIsoDate,
  async (req, res) => {
    const { callId, closingTime, signature } = req.body;
    //check de que esten los campos
    if (
      callId == undefined ||
      closingTime == undefined ||
      signature == undefined
    )
      return res
        .status(400)
        .json({ id: "MISSING_FIELD", message: "Campo requerido ausente" });

    console.log(req.body);

    const unixTimestamp = Math.floor(new Date(closingTime).getTime() / 1000);
    const nowTimestamp = Math.floor(Date.now() / 1000);

    if (unixTimestamp <= nowTimestamp) {
      return res.status(400).json({
        id: "INVALID_CLOSING_TIME",
        message: "El tiempo de cierre debe estar en el futuro",
      });
    }
    // console.log(unixTimestamp);

    const payloadHex = ethers.solidityPacked(
      ["address", "bytes32", "uint256"],
      [addressContract, callId, unixTimestamp],
    ); //aca concateno todo
    const messageBytes = ethers.getBytes(payloadHex);
    try {
      const msgSignerAddress = ethers.verifyMessage(messageBytes, signature); //aca descubro quien firmo ese message

      console.log(`Firma verificada. Creador asignado: ${msgSignerAddress}`);

      const tx = await factoryContract.createFor(
        callId,
        unixTimestamp,
        msgSignerAddress,
      );
      const receipt = await tx.wait();
      res.status(201).json({
        id: "OK",
        message: "OK",
        callId: callId,
        owner: msgSignerAddress,
        transactionHash: receipt.hash,
      });
    } catch (e) {
      console.log(e);

      return res
        .status(400)
        .json({ id: "INVALID_SIGNATURE", message: "Firma inválida" });
    }
  },
);

app.post("/register", validateHeader, validateAddress, async (req, res) => {
  const { address, signature } = req.body;
  // check de que esten los datos
  if (address == undefined || signature == undefined)
    return res
      .status(400)
      .json({ id: "MISSING_FIELD", message: "Campo requerido ausente" });

  //este mensaje tiene solo el address del pibe, no hace falta hacer tanto bochinche
  const messageBytes = ethers.getBytes(address);
  try {
    const msgSignerAddress = ethers.verifyMessage(messageBytes, signature); //aca descubro quien firmo ese message
    const tx = await factoryContract.authorize(msgSignerAddress);
    const receipt = await tx.wait();
    res.status(200).json({
      id: "OK",
      message: "OK",
    });
  } catch (e) {
    console.log(e);
  }
});

app.post(
  "/register-proposal",
  validateHeader,
  validateCallId,
  validateProposalFormat,
  async (req, res) => {
    const { callId, proposal } = req.body;
    // check de que esten los datos
    if (callId == undefined || proposal == undefined)
      return res
        .status(400)
        .json({ id: "MISSING_FIELD", message: "Campo requerido ausente" });

    try {
      const tx = await factoryContract.registerProposal(callId, proposal);
      const receipt = await tx.wait();
      res.status(200).json({
        id: "OK",
        message: "OK",
      });
    } catch (e) {
      console.log(e);
    }
  },
);

app.get("/authorized/:address", async (req, res) => {
  const address = req.params.address;

  if (!ethers.isAddress(address)) {
    return res.status(400).json({
      id: "INVALID_ADDRESS",
      message: "Dirección incorrecta o inválida",
    });
  }

  try {
    const tx = await factoryContract.isAuthorized(address);
    res.status(200).json({
      authorized: tx,
    });
  } catch (e) {
    console.log(e);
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
    res.status(200).json({
      creator: tx.creator,
      cfp:tx.cfp
    });
  } catch (e) {
    console.log(e);
  }
});

app.get("/closing_time/:call_id", async (req, res) => {
  const callId = req.params.call_id;

  if (!ethers.isHexString(callId, 32))
    return res.status(400).json({
      id: "INVALID_CALLID",
      message: "Identificador de llamado incorrecto",
    });

  try {
    const cfp = await factoryContract.calls(callId);
    res.status(200).json({
      creator: tx.creator,
      cfp:tx.cfp
    });
  } catch (e) {
    console.log(e);
  }
});



app.listen(PORT, () => {
  console.log(`Servidor ejecutándose en http://localhost:${PORT}`);
});

function isIsoDate(str) {
  const isoRegex = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;
  if (!isoRegex.test(str)) return false;

  const date = new Date(str);
  return !isNaN(date.getTime()) && date.toISOString() === str; //verifica que la fecha este bien
}

// -----------------MIDDLEWARESS ---------------
const validateAddress = (req, res, next) => {
  const address = req.body.address;
  if (!ethers.isAddress(address)) {
    return res.status(400).json({
      id: "INVALID_ADDRESS",
      message: "Dirección incorrecta o inválida",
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

const validateIsoDate = (req, res, next) => {
  //check del closingTIme
  if (!isIsoDate(req.body.closingTime))
    return res.status(400).json({
      id: "INVALID_TIME_FORMAT",
      message: "Formato de tiempo incorrecto",
    });

  next(); // Si está todo bien, pasa al siguiente bloque
};
