export const ERROR_REGISTRY = {
  // Errores de Formato / Validación (400)
  INVALID_MIMETYPE: { status: 400, message: "INVALID_MIMETYPE" },
  MISSING_FIELD: { status: 400, message: "MISSING_FIELD" },
  INVALID_TITLE: { status: 400, message: "INVALID_TITLE" },
  TITLE_TOO_LONG: { status: 400, message: "TITLE_TOO_LONG" },
  DESCRIPTION_TOO_LONG: { status: 400, message: "DESCRIPTION_TOO_LONG" },
  INVALID_CALLID: { status: 400, message: "INVALID_CALLID" },
  INVALID_SIGNATURE: { status: 400, message: "INVALID_SIGNATURE" },
  INVALID_NAME: { status: 400, message: "INVALID_NAME" },
  NAME_TOO_LONG: { status: 400, message: "NAME_TOO_LONG" },
  INVALID_ADDRESS: { status: 400, message: "INVALID_ADDRESS" },
  NONCE_OVERFLOW: { status: 400, message: "NONCE_OVERFLOW" },
  INVALID_PROPOSAL: { status: 400, message: "INVALID_PROPOSAL" },
  TOO_MANY_FILES: { status: 400, message: "TOO_MANY_FILES" },
  PROOF_TOO_LONG: { status: 400, message: "PROOF_TOO_LONG" },

  // Errores de Autorización / Conflictos (403)
  ALREADY_CREATED: { status: 403, message: "ALREADY_CREATED" },
  UNAUTHORIZED: { status: 403, message: "UNAUTHORIZED" },
  ALREADY_IN_SYSTEM: { status: 403, message: "ALREADY_IN_SYSTEM" },
  ALREADY_REGISTERED: { status: 403, message: "ALREADY_REGISTERED" },

  // Errores de No Encontrado (404)
  CALLID_NOT_FOUND: { status: 404, message: "CALLID_NOT_FOUND" },
  NOT_REGISTERED: { status: 404, message: "NOT_REGISTERED" },
  PROPOSAL_NOT_FOUND: { status: 404, message: "PROPOSAL_NOT_FOUND" },

  // Error Interno (500)
  INTERNAL_ERROR: { status: 500, message: "INTERNAL_ERROR" }
};