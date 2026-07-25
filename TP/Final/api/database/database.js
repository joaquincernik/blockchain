import sqlite3 from "sqlite3";
import { open } from "sqlite";
import * as registrationsRepository from "./repository/registrationsRepository.js";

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
  const adminDB = await registrationsRepository.getRegistrationsDb(dbInstance, adminAddress);
  if (!adminDB) await registrationsRepository.insertRegistrationsDb(dbInstance, adminAddress, "pending");

  return dbInstance;
}

// Función para cerrar la conexión
export async function closeDb() {
  if (dbInstance) {
    await dbInstance.close();
    dbInstance = null;
  }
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
      status TEXT NOT NULL CHECK(status IN ('pending', 'created', 'closed', 'finished')),
      cfp TEXT,
      closingTime INTEGER
    );
  `);
  await db.exec(`
    CREATE TABLE IF NOT EXISTS registrations_temporal (
      address TEXT PRIMARY KEY,
      name TEXT NOT NULL
    );
  `);
  await db.exec(`
    CREATE TABLE IF NOT EXISTS calls_temporal (
      callId TEXT PRIMARY KEY,
      creator TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      closingTimestamp INTEGER NOT NULL
    );
  `);
  await db.exec(`
    CREATE TABLE IF NOT EXISTS ens_user_temporal (
      address TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      step INTEGER NOT NULL DEFAULT 0
    );
  `);
  await db.exec(`
    CREATE TABLE IF NOT EXISTS ens_call_temporal (
      callId TEXT PRIMARY KEY,
      creator TEXT NOT NULL,
      name TEXT NOT NULL,
      step INTEGER NOT NULL DEFAULT 0
    );
  `);
  await db.exec(`
    CREATE TABLE IF NOT EXISTS proposals_temporal (
      proposalId TEXT PRIMARY KEY,
      callId TEXT NOT NULL,
      address TEXT NOT NULL,
      step INTEGER NOT NULL DEFAULT 1
    );
  `);
  await db.exec(`
    CREATE TABLE IF NOT EXISTS proposals (
      proposalId TEXT PRIMARY KEY,
      callId TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      proof TEXT NOT NULL, -- Guardaremos el objeto JSON completo de las pruebas como TEXT
      status TEXT NOT NULL CHECK(status IN ('open', 'closed', 'finished')),
      FOREIGN KEY(callId) REFERENCES calls(callId)
    );
  `);
  await db.exec(`
    CREATE TABLE IF NOT EXISTS delivered_files (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      callId TEXT NOT NULL,
      proposalId TEXT NOT NULL,
      filename TEXT NOT NULL,
      fileHash TEXT NOT NULL,
      filePath TEXT NOT NULL,
      fileSize INTEGER NOT NULL,
      deliveredAt TEXT NOT NULL,
      FOREIGN KEY(proposalId) REFERENCES proposals(proposalId)
    );
  `);
  console.log("Tablas listas.");

  // Migraciones para DBs existentes
  try {
    await db.exec(`ALTER TABLE calls ADD COLUMN closingTime INTEGER`);
  } catch { /* columna ya existe */ }
}


