
export async function getProposalsDb(db, callId, proposalId) {
  const sql = `SELECT * FROM proposals WHERE proposalId = ? AND callId = ?`;
  // db.get devuelve la fila como objeto o undefined si no existe
  return await db.get(sql, [proposalId, callId]);
}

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

export async function updateProposalsStatusByCallIdDb(db, callId, status) {
  await db.run(
    `UPDATE proposals SET status = ? WHERE callId = ?`,
    [status, callId],
  );
}