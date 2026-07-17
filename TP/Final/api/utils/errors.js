export const ERROR_REGISTRY = {
  // Errores de Formato / Validación (400)
  INVALID_MIMETYPE: { status: 400, message: "Tipo MIME inválido" },
  MISSING_FIELD: { status: 400, message: "Campo requerido ausente" },
  INVALID_TITLE: { status: 400, message: "Título inválido" },
  TITLE_TOO_LONG: { status: 400, message: "Título demasiado largo" },
  DESCRIPTION_TOO_LONG: { status: 400, message: "Descripción demasiado larga" },
  INVALID_CALLID: {
    status: 400,
    message: "Identificador de llamado incorrecto",
  },
  INVALID_SIGNATURE: { status: 400, message: "Firma inválida" },
  INVALID_NAME: { status: 400, message: "Nombre inválido" },
  NAME_TOO_LONG: { status: 400, message: "Nombre demasiado largo" },
  INVALID_ADDRESS: { status: 400, message: "Dirección inválida" },
  NONCE_OVERFLOW: { status: 400, message: "Overflow de nonce" },
  INVALID_PROPOSAL: { status: 400, message: "Formato de propuesta incorrecto" },
  TOO_MANY_FILES: { status: 400, message: "Demasiados archivos" },
  PROOF_TOO_LONG: { status: 400, message: "Prueba de Merkle demasiado larga" },

  // Errores de Autorización / Conflictos (403)
  ALREADY_CREATED: { status: 403, message: "El llamado ya existe" },
  UNAUTHORIZED: { status: 403, message: "No autorizado" },
  ALREADY_IN_SYSTEM: {
    status: 403,
    message: "Ya está registrado en el sistema",
  },
  ALREADY_REGISTERED: {
    status: 403,
    message: "La propuesta ya ha sido registrada",
  },

  // Errores de No Encontrado (404)
  CALLID_NOT_FOUND: { status: 404, message: "El llamado no existe" },
  NOT_REGISTERED: { status: 404, message: "La dirección no está registrada" },
  PROPOSAL_NOT_FOUND: { status: 404, message: "La propuesta no existe" },
  CALL_OPEN: { status: 400, message: "El llamado aún no cerró" },
  DELIVERY_ALREADY_EXISTS: { status: 400, message: "La entrega ya fue registrada" },
  DELIVERY_INTEGRITY_FAILED: { status: 400, message: "Los archivos no coinciden con el recibo" },
  FILE_TOO_LARGE: { status: 400, message: "Archivo demasiado grande" },
  DELIVERY_NOT_FOUND: { status: 404, message: "Entrega no encontrada" },

  // Error Interno (500)
  INTERNAL_ERROR: { status: 500, message: "Error interno" },

  // Extra: OK (Por si usas el registro de forma general para tus respuestas)
  OK: { status: 200, message: "OK" },
};
