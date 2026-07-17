
export async function updateRegistrationsDb(db, address, name, status) {
  const sql = `
    UPDATE registrations 
    SET name = ?, status = ? 
    WHERE address = ?
  `;
  await db.run(sql, [name, status, address]);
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
export async function getAllRegistrationsDb(db) {
  const sql = `SELECT * FROM registrations ORDER BY status DESC`;
  return await db.all(sql);
}

export async function getRegistrationsDb(db, address) {
  const sql = `SELECT * FROM registrations WHERE address = ?`;
  // db.get devuelve la fila como objeto o undefined si no existe
  return await db.get(sql, [address]);
}

export async function insertRegistrationsDb(db, address, status, name = null) {
  const sql = `
    INSERT INTO registrations (address, name, nonce, status) 
    VALUES (?, ?, 1, ?)
  `;
  await db.run(sql, [address, name, status]);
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
export async function insertTemporalDb(db, address, name) {
  const sql = `
    INSERT OR REPLACE INTO registrations_temporal (address, name)
    VALUES (?, ?)
  `;
  await db.run(sql, [address, name]);
}

export async function getTemporalDb(db, address) {
  return await db.get(
    `SELECT * FROM registrations_temporal WHERE address = ?`,
    [address],
  );
}

export async function deleteTemporalDb(db, address) {
  await db.run(
    `DELETE FROM registrations_temporal WHERE address = ?`,
    [address],
  );
}

export async function syncNameRegistrationsDb(db, name, address) {
  const sql = `UPDATE registrations 
      SET name = ?
      WHERE address = ?
    `;
  await db.run(sql, [name, address]);
  
}

