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
