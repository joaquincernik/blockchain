import sqlite3 from "sqlite3";
import { open } from "sqlite";

let dbInstance = null;

// Función para inicializar y guardar la conexión
export async function initDb(dbPath, adminAddress) {
  if (dbInstance) return dbInstance;

  dbInstance = await open({
    filename: dbPath,
    driver: sqlite3.Database,
  });

  // Aquí llamas a tu función configurarTablas
  await configurarTablas(dbInstance);
  const adminDB = await getRegistrationsDb(dbInstance, adminAddress);
  if (!adminDB) await insertAdminRegistrationsDb(dbInstance, adminAddress); //crea el admin el la db

  return dbInstance;
}

// Función para obtener la conexión desde otros archivos
export function getDb() {
  if (!dbInstance) {
    throw new Error("La base de datos aún no ha sido inicializada");
  }
  return dbInstance;
}

async function configurarTablas(db) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS registrations (
      address TEXT PRIMARY KEY,
      name TEXT ,
      nonce INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL CHECK(status IN ('pending', 'registered', 'authorized', 'archived'))
    );
  `);

  // NUEVA TABLA PARA LOS LLAMADOS (CALLS)
  await db.exec(`
    CREATE TABLE IF NOT EXISTS calls (
      callId TEXT PRIMARY KEY,
      title TEXT ,
      description TEXT,
      status TEXT NOT NULL CHECK(status IN ('pending', 'created')),
      cfp TEXT -- Aquí guardaremos la dirección del contrato cuando se despliegue (event listener)
    );
  `);
  await db.exec(`
    CREATE TABLE IF NOT EXISTS proposals (
      proposalId TEXT PRIMARY KEY,
      callId TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      proof TEXT NOT NULL, -- Guardaremos el objeto JSON completo de las pruebas como TEXT
      status TEXT NOT NULL CHECK(status IN ('open', 'closed')),
      FOREIGN KEY(callId) REFERENCES calls(callId)
    );
  `);
  console.log("Tablas listas.");
}

// UTILSSS
/**
 * Actualiza un registro existente que estaba 'archived' (Re-registro)
 * Mantiene el nonce que ya tenía e incrementa tras procesar
 */
export async function updateRegistrationsDb(db, address, nuevoNombre, status) {
  const sql = `
    UPDATE registrations 
    SET name = ?, status = ? 
    WHERE address = ?
  `;
  await db.run(sql, [nuevoNombre,status, address]);
}
export async function authorizeRegistrationsDb(db, address) {
  const sql = `
    UPDATE registrations 
    SET status = 'authorized' 
    WHERE address = ?
  `;
  await db.run(sql, [address]);
}

export async function unauthorizeRegistrationsDb(db, address) {
  const sql = `
    UPDATE registrations 
    SET status = 'archived' 
    WHERE address = ?
  `;
  await db.run(sql, [address]);
}

export async function deleteRegistrationsDb(db, address) {
  const sql = `
    DELETE FROM registrations  
    WHERE address = ?
  `;
  await db.run(sql, [address]);
}

/**
 * Busca un registro por su dirección
 */
export async function getRegistrationsDb(db, address) {
  const sql = `SELECT * FROM registrations WHERE address = ?`;
  // db.get devuelve la fila como objeto o undefined si no existe
  return await db.get(sql, [address]);
}
export async function getProposalsDb(db, callId, proposalId) {
  const sql = `SELECT * FROM proposals WHERE proposalId = ? AND callId = ?`;
  // db.get devuelve la fila como objeto o undefined si no existe
  return await db.get(sql, [proposalId, callId]);
}

/**
 * Crea un nuevo registro desde cero (Primer registro, nonce = 1 por defecto en la tabla)
 */
export async function insertRegistrationsDb(db, address, name, status) {
  const sql = `
    INSERT INTO registrations (address, name, nonce, status) 
    VALUES (?, ?, 1, ?)
  `;
  await db.run(sql, [address, name, status]);
}

export async function insertRegistrationsRegisteredDb(db, address, status) {
  const sql = `
    INSERT INTO registrations (address, nonce, status) 
    VALUES (?, 1,?)
  `;
  await db.run(sql, [address, status]);
}
export async function insertAdminRegistrationsDb(db, address) {
  const sql = `
    INSERT INTO registrations (address,nonce, status) 
    VALUES (?, 1, 'pending')
  `;
  await db.run(sql, [address]);
}
export async function incrementNonceRegistrationsDb(db, address) {
  const sql = `UPDATE registrations 
      SET nonce = nonce + 1 
      WHERE address = ?
    `;
  await db.run(sql, [address]);
}

export async function updateRegistrationsStatusDb(db, address, status) {
  const sql = `UPDATE registrations 
      SET status = ? 
      WHERE address = ?
    `;
  await db.run(sql, [status, address]);
}
export async function updateNameRegistrationsDb(db, name, address) {
  const sql = `UPDATE registrations 
      SET name = ?, nonce = nonce + 1 
      WHERE address = ?
    `;
  await db.run(sql, [name, address]);
}

//Funciones de CALLS ---------------------------------
export async function insertCallsDb(db, callId, title, description) {
  const sql = `
    INSERT INTO calls (callId, title, description, status) 
    VALUES (?, ?, ?, 'pending')
  `;

  try {
    await db.run(sql, [callId, title, description]);
  } catch (error) {
    // Código de error de SQLite cuando se viola la restricción UNIQUE (Primary Key)
    if (error.code === "SQLITE_CONSTRAINT") {
      throw new Error("ALREADY_CREATED");
    }
    // Si es otro error de base de datos, lo lanzamos hacia arriba
    throw error;
  }
}

export async function updateCallsStatusDb(db, callId) {
  let sql;
  const existingCall = await getCallsDb(db, callId);
  if (existingCall) {
    sql = `UPDATE calls 
      SET status = 'created' 
      WHERE callId = ?
    `;
  } else {
    sql = `
      INSERT INTO calls (callId, status) 
      VALUES (?, 'created')
    `;
  }

  await db.run(sql, [callId]);
}

export async function getCallsDb(db, callId) {
  const sql = `SELECT * FROM calls WHERE callId = ?`;
  const call = await db.get(sql, [callId]);
  return call;
}
//---------------------------------------------

//Funciones de propoasl ----------------------------
export async function insertProposalsDb(
  db,
  proposal,
  callId,
  title,
  description,
  proof,
) {
  const sql = `
      INSERT INTO proposals (proposalId, callId, title, description, proof, status) 
      VALUES (?, ?, ?, ?, ?, 'open')
    `;

  await db.run(sql, [
    proposal,
    callId,
    title.trim(),
    description.trim(),
    JSON.stringify(proof), // Guardamos el JSON de las pruebas como texto
  ]);
}
