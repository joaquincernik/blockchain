import { ethers } from "ethers";
import { ERROR_REGISTRY } from "./errors.js";
// -----------------MIDDLEWARESS ---------------
export const validateAddress = (req, res, next) => {
  const address = req.body.address;
  if (!ethers.isAddress(address)) {
    return res.status(400).json({
      id: "INVALID_ADDRESS",
      message: "Dirección inválida",
    });
  }
  next(); // Si está todo bien, pasa al siguiente bloque
};

export const validateAddressParam = (req, res, next) => {
  const address = req.params.address;
  if (!ethers.isAddress(address)) {
    return res.status(400).json({
      id: "INVALID_ADDRESS",
      message: "Dirección inválida",
    });
  }
  next(); // Si está todo bien, pasa al siguiente bloque
};

export const validateHeader = (req, res, next) => {
  //check de la cabecera
  if (!req.is("application/json"))
    return res
      .status(400)
      .json({ id: "INVALID_MIMETYPE", message: "Tipo MIME inválido" });

  next(); // Si está todo bien, pasa al siguiente bloque
};

export const validateCallId = (req, res, next) => {
  //check del callId
  if (!ethers.isHexString(req.body.callId, 32))
    return res.status(400).json({
      id: "INVALID_CALLID",
      message: "Identificador de llamado incorrecto",
    });

  next(); // Si está todo bien, pasa al siguiente bloque
};

export const validateProposalFormat = (req, res, next) => {
  //check del proposalId
  if (req.body.proposalId && !ethers.isHexString(req.body.proposalId, 32))
    return res.status(400).json({
      id: "INVALID_PROPOSAL",
      message: "Formato de propuesta incorrecto",
    });

  next(); // Si está todo bien, pasa al siguiente bloque
};

export const validatePresenceCreate = (req, res, next) => {
  if (!req.body)
    return res
      .status(400)
      .json({ id: "MISSING_FIELD", message: "Campo requerido ausente" });
  if (
    req.body.callId == undefined ||
    req.body.title == undefined ||
    req.body.signature == undefined || req.body.description == undefined
  )
    return res.status(ERROR_REGISTRY["MISSING_FIELD"].status).json({
      id: "MISSING_FIELD",
      message: ERROR_REGISTRY["MISSING_FIELD"].message,
    });

  next(); // Si está todo bien, pasa al siguiente bloque
};

export const validateIsoDate = (req, res, next) => {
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

export const validatePresenceRegister = (req, res, next) => {
  if (!req.body)
    return res
      .status(400)
      .json({ id: "MISSING_FIELD", message: "Campo requerido ausente" });

  if (
    req.body.address == undefined ||
    req.body.signature == undefined ||
    req.body.name == undefined
  )
    return res
      .status(400)
      .json({ id: "MISSING_FIELD", message: "Campo requerido ausente" });

  next(); // Si está todo bien, pasa al siguiente bloque
};

export const validatePresenceRegisterProposal = (req, res, next) => {
  // check de que esten los datos
  if (!req.body)
    return res
      .status(400)
      .json({ id: "MISSING_FIELD", message: "Campo requerido ausente" });

  if (req.body.callId == undefined || req.body.title == undefined || req.body.description == undefined || req.body.files == undefined)
    return res
      .status(400)
      .json({ id: "MISSING_FIELD", message: "Campo requerido ausente" });

  next(); // Si está todo bien, pasa al siguiente bloque
};


export const validatePresenceRegistrationPatch = (req, res, next) => {
  // check de que esten los datos
  if (!req.body)
    return res
      .status(400)
      .json({ id: "MISSING_FIELD", message: "Campo requerido ausente" });

  if (req.body.signature == undefined || req.body.name == undefined )
    return res
      .status(400)
      .json({ id: "MISSING_FIELD", message: "Campo requerido ausente" });

  next(); // Si está todo bien, pasa al siguiente bloque
};

export const validateBytesLengthTitle = (req, res, next) => {
  // check de que esten los datos

  if (!req.body.title)
    return res
      .status(400)
      .json({ id: "MISSING_FIELD", message: "Campo requerido ausente" });

  if (req.body.title.trim().length == 0) {
    return res.status(ERROR_REGISTRY["INVALID_TITLE"].status).json({
      id: "INVALID_TITLE",
      message: ERROR_REGISTRY["INVALID_TITLE"].message,
    });
  }
  if (Buffer.byteLength(req.body.title.trim(), "utf-8") > 512)
    return res.status(ERROR_REGISTRY["TITLE_TOO_LONG"].status).json({
      id: "TITLE_TOO_LONG",
      message: ERROR_REGISTRY["TITLE_TOO_LONG"].message,
    });

  next(); // Si está todo bien, pasa al siguiente bloque
};

export const validateBytesLengthDescription = (req, res, next) => {
  // check de que esten los datos
  if (req.body.description) {
    if (Buffer.byteLength(req.body.description.trim(), "utf-8") > 4096)
      return res.status(ERROR_REGISTRY["DESCRIPTION_TOO_LONG"].status).json({
        id: "DESCRIPTION_TOO_LONG",
        message: ERROR_REGISTRY["DESCRIPTION_TOO_LONG"].message,
      });
  }

  next(); // Si está todo bien, pasa al siguiente bloque
};

export const validateBytesName = (req, res, next) => {
  // check de que esten los datos
  if (req.body.name.trim().length == 0) {
    return res.status(ERROR_REGISTRY["INVALID_NAME"].status).json({
      id: "INVALID_NAME",
      message: ERROR_REGISTRY["INVALID_NAME"].message,
    });
  }

  if (Buffer.byteLength(req.body.name.trim(), "utf-8") > 512)
    return res.status(ERROR_REGISTRY["NAME_TOO_LONG"].status).json({
      id: "NAME_TOO_LONG",
      message: ERROR_REGISTRY["NAME_TOO_LONG"].message,
    });

  next(); // Si está todo bien, pasa al siguiente bloque
};

export const validateFiles = (req, res, next) => {
  const files = req.body.files;
  if (!Array.isArray(files))
    return res.status(ERROR_REGISTRY["INVALID_PROPOSAL"].status).json({
      id: "INVALID_PROPOSAL",
      message: ERROR_REGISTRY["INVALID_PROPOSAL"].message,
    });
  if (files.length > 125)
    return res.status(ERROR_REGISTRY["TOO_MANY_FILES"].status).json({
      id: "TOO_MANY_FILES",
      message: ERROR_REGISTRY["TOO_MANY_FILES"].message,
    });

  for (const file of files) {
    if (typeof file !== "string" || !ethers.isHexString(file, 32)) {
      return res.status(ERROR_REGISTRY["INVALID_PROPOSAL"].status).json({
        id: "INVALID_PROPOSAL",
        message: ERROR_REGISTRY["INVALID_PROPOSAL"].message,
      });
    }
  }

  const uniqueFiles = new Set(files.map((hash) => hash.toLowerCase()));
  if (uniqueFiles.size !== files.length) {
    return res.status(ERROR_REGISTRY["INVALID_PROPOSAL"].status).json({
      id: "INVALID_PROPOSAL",
      message: ERROR_REGISTRY["INVALID_PROPOSAL"].message,
    });
  }
  next(); // Si está todo bien, pasa al siguiente bloque
};

//-------------------------
function isIsoDate(str) {
  const isoRegex =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?(Z|[+-]\d{2}:\d{2})$/;
  if (!isoRegex.test(str)) return false;

  const date = new Date(str);

  // Para verificar que la fecha sea real (ej: que no hayan puesto 31 de febrero),
  // comparamos el valor numérico del tiempo. Si es una fecha inválida, da NaN.
  return !isNaN(date.getTime());
}
