export async function insertDeliveredFileDb(db, callId, proposalId, filename, fileHash, filePath, fileSize) {
  const sql = `
    INSERT INTO delivered_files (callId, proposalId, filename, fileHash, filePath, fileSize, deliveredAt)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `;
  await db.run(sql, [callId, proposalId, filename, fileHash, filePath, fileSize, new Date().toISOString()]);
}

export async function getDeliveriesByCallIdDb(db, callId) {
  const sql = `SELECT DISTINCT proposalId, deliveredAt FROM delivered_files WHERE callId = ?`;
  return await db.all(sql, [callId]);
}

export async function getFilesByProposalDb(db, callId, proposalId) {
  const sql = `SELECT * FROM delivered_files WHERE callId = ? AND proposalId = ?`;
  return await db.all(sql, [callId, proposalId]);
}

export async function getDeliveryByProposalDb(db, callId, proposalId) {
  const sql = `SELECT * FROM delivered_files WHERE callId = ? AND proposalId = ? LIMIT 1`;
  return await db.get(sql, [callId, proposalId]);
}
