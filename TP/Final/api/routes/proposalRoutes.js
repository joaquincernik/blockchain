import { Router } from "express";
import {
  validateHeader,
  validateCallId,
  validatePresenceRegisterProposal,
  validateBytesLengthTitle,
  validateBytesLengthDescription,
  validateFiles,
  validateAddressParam,
  validateProposalFormat,
} from "../middlewares/middlewares.js";
import * as proposalController from "../controllers/proposalController.js";
import * as cfpController from "../controllers/cfpController.js";

export default function createProposalRoutes() {
  const router = Router();

  router.post(
    "/register-proposal",
    validateHeader,
    validatePresenceRegisterProposal,
    validateCallId,
    validateBytesLengthTitle,
    validateBytesLengthDescription,
    validateFiles,
    proposalController.registerProposal,
  );
  router.get("/proposal-data/:call_id/:proposal", cfpController.proposalData);
  router.post(
    "/proposal-sync",
    validateHeader,
    validateCallId,
    proposalController.syncProposal,
  );
  router.post(
    "/build-proposal",
    validateHeader,
    validatePresenceRegisterProposal,
    validateCallId,
    validateBytesLengthTitle,
    validateBytesLengthDescription,
    validateFiles,
    proposalController.buildProposal,
  );
  router.post(
    "/verify-proof",
    validateHeader,
    validateProposalFormat,
    cfpController.verifyMerkel,
  );
  router.get(
    "/calls/:callId/check-proposal/:address",
    validateAddressParam,
    proposalController.checkUserProposal,
  );
  router.get(
    "/calls/:callId/receipt/:address",
    proposalController.getReceipt,
  );
  router.post(
    "/calls/:callId/store-receipt",
    validateHeader,
    proposalController.storeReceipt,
  );

  router.post(
    "/proposal-temporal",
    validateHeader,
    (req, res, next) => {
      if (!req.body) return res.status(400).json({ id: "MISSING_FIELD", message: "Campo requerido ausente" });
      const { proposalId, callId, address, step } = req.body;
      if (!proposalId || !callId || !address || step === undefined || step === null)
        return res.status(400).json({ id: "MISSING_FIELD", message: "Campo requerido ausente" });
      next();
    },
    proposalController.saveProposalTemporal,
  );
  router.get(
    "/proposal-temporal/:callId/:address",
    proposalController.getProposalTemporal,
  );
  router.delete(
    "/proposal-temporal/:proposalId",
    proposalController.deleteProposalTemporal,
  );

  return router;
}
