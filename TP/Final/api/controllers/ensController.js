import { ethers } from "ethers";
import { getDb } from "../database/database.js";
import * as ensRepository from "../database/repository/ensRepository.js";

// --- ENS User Temporal (usuarios.cfp) ---

export async function saveUserTemporal(req, res) {
  const { address, name, step } = req.body;
  const db = getDb();
  const addressLower = address.toLowerCase();

  try {
    await ensRepository.insertUserTemporalDb(
      db,
      addressLower,
      name.trim(),
      step,
    );
    res.status(200).json({ id: "OK" });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }
}

export async function getUserTemporal(req, res) {
  const address = req.params.address.toLowerCase();
  const db = getDb();

  try {
    const record = await ensRepository.getUserTemporalDb(db, address);
    if (record) {
      res.status(200).json({
        address: record.address,
        name: record.name,
        step: record.step,
      });
    } else {
      res.status(200).json({});
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }
}

export async function deleteUserTemporal(req, res) {
  const address = req.params.address.toLowerCase();
  const db = getDb();

  try {
    await ensRepository.deleteUserTemporalDb(db, address);
    res.status(200).json({ id: "OK" });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }
}

// --- ENS Call Temporal (llamados.cfp) ---

export async function saveCallTemporal(req, res) {
  const { callId, creator, name, step } = req.body;
  const db = getDb();

  try {
    await ensRepository.insertCallTemporalDb(
      db,
      callId,
      creator.toLowerCase(),
      name.trim(),
      step,
    );
    res.status(200).json({ id: "OK" });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }
}

export async function getCallTemporal(req, res) {
  const callId = req.params.callId;
  const db = getDb();

  try {
    const record = await ensRepository.getCallTemporalDb(db, callId);
    if (record) {
      res.status(200).json({
        callId: record.callId,
        creator: record.creator,
        name: record.name,
        step: record.step,
      });
    } else {
      res.status(200).json({});
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }
}

export async function getCallTemporalByCreator(req, res) {
  const address = req.params.address.toLowerCase();
  const db = getDb();

  try {
    const records = await ensRepository.getCallsTemporalByCreatorDb(db, address);
    if (records.length > 0) {
      res.status(200).json(
        records.map(r => ({
          callId: r.callId,
          creator: r.creator,
          name: r.name,
          step: r.step,
        })),
      );
    } else {
      res.status(200).json([]);
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }
}

export async function deleteCallTemporal(req, res) {
  const callId = req.params.callId;
  const db = getDb();

  try {
    await ensRepository.deleteCallTemporalDb(db, callId);
    res.status(200).json({ id: "OK" });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      id: "INTERNAL_ERROR",
      message: "Error interno",
    });
  }
}
