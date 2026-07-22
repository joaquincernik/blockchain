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

export async function syncCallsDb(db, callId, title, description) {
  const existing = await getCallsDb(db, callId);
  if (existing) {
    if (existing.title) {
      throw new Error("ALREADY_CREATED");
    }
    await db.run(
      `UPDATE calls SET title = ?, description = ? WHERE callId = ?`,
      [title, description, callId],
    );
  } else {
    await db.run(
      `INSERT INTO calls (callId, title, description, status) VALUES (?, ?, ?, 'pending')`,
      [callId, title, description],
    );
  }
}

export async function getAllCallsDb(db) {
  return await db.all(`SELECT * FROM calls ORDER BY status DESC`);
}

export async function getCallsDb(db, callId) {
  const sql = `SELECT * FROM calls WHERE callId = ?`;
  const call = await db.get(sql, [callId]);
  return call;
}

export async function insertCallTemporalDb(db, callId, creator, title, description, closingTimestamp) {
  const sql = `
    INSERT OR REPLACE INTO calls_temporal (callId, creator, title, description, closingTimestamp)
    VALUES (?, ?, ?, ?, ?)
  `;
  await db.run(sql, [callId, creator, title, description, closingTimestamp]);
}

export async function getCallsTemporalDb(db, creator) {
  return await db.all(`SELECT * FROM calls_temporal WHERE creator = ?`, [creator]);
}

export async function deleteCallTemporalDb(db, callId) {
  await db.run(`DELETE FROM calls_temporal WHERE callId = ?`, [callId]);
}

export async function updateCallsStatusWithClosingTimeDb(db, callId, closingTime) {
  const existing = await getCallsDb(db, callId);
  if (existing) {
    await db.run(
      `UPDATE calls SET status = 'created', closingTime = ? WHERE callId = ?`,
      [closingTime, callId],
    );
  } else {
    await db.run(
      `INSERT INTO calls (callId, status, closingTime) VALUES (?, 'created', ?)`,
      [callId, closingTime],
    );
  }
}

export async function updateCallStatusDb(db, callId, status) {
  await db.run(`UPDATE calls SET status = ? WHERE callId = ?`, [status, callId]);
}

export async function getOpenCallsPastClosingTimeDb(db) {
  return await db.all(
    `SELECT * FROM calls WHERE status = 'created' AND closingTime IS NOT NULL AND closingTime <= ?`,
    [Math.floor(Date.now() / 1000)],
  );
}

export async function getClosedCallsByCreatorDb(db, creator) {
  return await db.all(
    `SELECT * FROM calls WHERE status = 'closed'`,
  );
}
