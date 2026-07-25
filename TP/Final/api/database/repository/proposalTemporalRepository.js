export async function insertProposalTemporalDb(db, proposalId, callId, address, step) {
  const sql = `
    INSERT OR REPLACE INTO proposals_temporal (proposalId, callId, address, step)
    VALUES (?, ?, ?, ?)
  `;
  await db.run(sql, [proposalId, callId, address.toLowerCase(), step]);
}

export async function getProposalTemporalByAddressAndCallDb(db, address, callId) {
  return await db.get(
    `SELECT * FROM proposals_temporal WHERE address = ? AND callId = ?`,
    [address.toLowerCase(), callId],
  );
}

export async function deleteProposalTemporalDb(db, proposalId) {
  await db.run(
    `DELETE FROM proposals_temporal WHERE proposalId = ?`,
    [proposalId],
  );
}
