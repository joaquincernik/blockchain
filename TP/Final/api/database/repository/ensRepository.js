// --- ENS User Temporal (usuarios.cfp) ---

export async function insertUserTemporalDb(db, address, name, step) {
  const sql = `
    INSERT OR REPLACE INTO ens_user_temporal (address, name, step)
    VALUES (?, ?, ?)
  `;
  await db.run(sql, [address, name, step]);
}

export async function getUserTemporalDb(db, address) {
  return await db.get(
    `SELECT * FROM ens_user_temporal WHERE address = ?`,
    [address],
  );
}

export async function deleteUserTemporalDb(db, address) {
  await db.run(
    `DELETE FROM ens_user_temporal WHERE address = ?`,
    [address],
  );
}

// --- ENS Call Temporal (llamados.cfp) ---

export async function insertCallTemporalDb(db, callId, creator, name, step) {
  const sql = `
    INSERT OR REPLACE INTO ens_call_temporal (callId, creator, name, step)
    VALUES (?, ?, ?, ?)
  `;
  await db.run(sql, [callId, creator, name, step]);
}

export async function getCallTemporalDb(db, callId) {
  return await db.get(
    `SELECT * FROM ens_call_temporal WHERE callId = ?`,
    [callId],
  );
}

export async function getCallsTemporalByCreatorDb(db, creator) {
  return await db.all(
    `SELECT * FROM ens_call_temporal WHERE creator = ?`,
    [creator],
  );
}

export async function deleteCallTemporalDb(db, callId) {
  await db.run(
    `DELETE FROM ens_call_temporal WHERE callId = ?`,
    [callId],
  );
}
