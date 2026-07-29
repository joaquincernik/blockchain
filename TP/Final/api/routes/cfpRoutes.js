import { Router } from "express";
import { ethers } from "ethers";
import {
  validateHeader,
  validateCallId,
  validatePresenceCreate,
  validateBytesLengthTitle,
  validateBytesLengthDescription,
  validateAddressParam,
} from "../middlewares/middlewares.js";
import * as cfpController from "../controllers/cfpController.js";

export default function createCfpRoutes({ factoryABI, cfpABI, CFP_TOKEN_ADDRESS, tokenABI }) {
  const router = Router();

  const provider = new ethers.JsonRpcProvider("http://127.0.0.1:8545", undefined, {
    cacheTimeout: -1,
  });

  let tokenContract = null;
  if (CFP_TOKEN_ADDRESS) {
    tokenContract = new ethers.Contract(CFP_TOKEN_ADDRESS, tokenABI, provider);
  }

  router.post(
    "/create",
    validateHeader,
    validatePresenceCreate,
    validateCallId,
    validateBytesLengthTitle,
    validateBytesLengthDescription,
    cfpController.create,
  );
  router.get("/calls", cfpController.callsGetAll);
  router.get(
    "/my-calls/:address",
    validateAddressParam,
    cfpController.getMyCalls,
  );
  router.get("/calls/:call_id", cfpController.callId);
  router.post(
    "/call-temporal",
    validateHeader,
    (req, res, next) => {
      if (!req.body) return res.status(400).json({ id: "MISSING_FIELD", message: "Campo requerido ausente" });
      const { callId, creator, title, description, closingTimestamp } = req.body;
      if (!callId || !creator || !title || !description || !closingTimestamp)
        return res.status(400).json({ id: "MISSING_FIELD", message: "Campo requerido ausente" });
      next();
    },
    cfpController.saveCallTemporal,
  );
  router.get(
    "/calls-temporal/:address",
    validateAddressParam,
    cfpController.getCallsTemporal,
  );
  router.get("/closing-time/:call_id", cfpController.closingTime);
  router.get("/contract-address", cfpController.contractAddress);
  router.get("/contract-abi", (req, res) => {
    res.status(200).json({ factoryABI, cfpABI });
  });
  router.get("/contract-owner", cfpController.contractOwner);

  router.get("/token/config", (req, res) => {
    if (!tokenContract) {
      return res.status(200).json({ address: null, price: null, abi: [] });
    }
    res.status(200).json({
      address: CFP_TOKEN_ADDRESS,
      abi: tokenABI,
    });
  });

  return router;
}
