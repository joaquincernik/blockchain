import { Router } from "express";
import * as cfpController from "../controllers/cfpController.js";

export default function createDeliveryRoutes() {
  const router = Router();

  const deliveryUpload = cfpController.upload.fields([
    { name: "receipt", maxCount: 1 },
    { name: "files" },
  ]);

  router.post("/deliver/:callId", deliveryUpload, cfpController.deliverPostClose);
  router.get("/calls/:callId/status", cfpController.callStatus);
  router.get("/deliveries/:callId", cfpController.getCallDeliveries);
  router.get("/deliveries/:callId/proposals", cfpController.getCallProposalsForDelivery);
  router.get("/files/:callId/:proposalId", cfpController.getProposalFiles);
  router.get("/files/:callId/:proposalId/:filename", cfpController.getFile);

  return router;
}
