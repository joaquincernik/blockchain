import { Router } from "express";
import {
  resolveName,
  reverseResolve,
  isNameRegistered,
  batchReverseResolve,
  getRegistryAddress,
  getResolverAddress,
} from "../utils/ens.js";
import { loadAbi } from "../utils/loadAbi.js";
import {
  validateHeader,
  validateAddressParam,
} from "../middlewares/middlewares.js";
import * as ensController from "../controllers/ensController.js";

export default function createEnsRoutes({ ensRegistryAbi, ensResolverAbi }) {
  const router = Router();

  const fifsRegistrarAbi = loadAbi("../contracts/artifacts/contracts/FIFSRegistrar.sol/FIFSRegistrar.json");
  const reverseRegistrarAbi = loadAbi("../contracts/artifacts/contracts/ReverseRegistrar.sol/ReverseRegistrar.json");

  router.get("/ens/config", (req, res) => {
    res.status(200).json({
      registry: getRegistryAddress(),
      resolver: getResolverAddress(),
    });
  });
  router.get("/ens/abis", (req, res) => {
    res.status(200).json({
      registry: ensRegistryAbi,
      resolver: ensResolverAbi,
      fifsRegistrar: fifsRegistrarAbi,
      reverseRegistrar: reverseRegistrarAbi,
    });
  });
  router.get("/ens/resolve/:name", async (req, res) => {
    const name = req.params.name;
    const address = await resolveName(name);
    res.status(200).json({ name, address: address || null });
  });
  router.get("/ens/reverse/:address", async (req, res) => {
    const address = req.params.address;
    const name = await reverseResolve(address);
    res.status(200).json({ address, name: name || null });
  });
  router.get("/ens/check/:name", async (req, res) => {
    const name = req.params.name;
    const registered = await isNameRegistered(name);
    res.status(200).json({ name, registered });
  });
  router.get("/ens/batch-reverse", async (req, res) => {
    const addresses = (req.query.addresses || "").split(",").filter(Boolean);
    if (addresses.length === 0) {
      return res.status(200).json({});
    }
    const results = await batchReverseResolve(addresses);
    const obj = {};
    for (const [addr, name] of results) {
      obj[addr] = name;
    }
    res.status(200).json(obj);
  });

  // ENS Temporal
  router.post(
    "/ens-user-temporal",
    validateHeader,
    (req, res, next) => {
      if (!req.body) return res.status(400).json({ id: "MISSING_FIELD", message: "Campo requerido ausente" });
      const { address, name, step } = req.body;
      if (!address || !name || step === undefined || step === null)
        return res.status(400).json({ id: "MISSING_FIELD", message: "Campo requerido ausente" });
      next();
    },
    ensController.saveUserTemporal,
  );
  router.get(
    "/ens-user-temporal/:address",
    validateAddressParam,
    ensController.getUserTemporal,
  );
  router.delete(
    "/ens-user-temporal/:address",
    validateAddressParam,
    ensController.deleteUserTemporal,
  );
  router.post(
    "/ens-call-temporal",
    validateHeader,
    (req, res, next) => {
      if (!req.body) return res.status(400).json({ id: "MISSING_FIELD", message: "Campo requerido ausente" });
      const { callId, creator, name, step } = req.body;
      if (!callId || !creator || !name || step === undefined || step === null)
        return res.status(400).json({ id: "MISSING_FIELD", message: "Campo requerido ausente" });
      next();
    },
    ensController.saveCallTemporal,
  );
  router.get(
    "/ens-call-temporal/:callId",
    ensController.getCallTemporal,
  );
  router.get(
    "/ens-call-temporal-by-address/:address",
    validateAddressParam,
    ensController.getCallTemporalByCreator,
  );
  router.delete(
    "/ens-call-temporal/:callId",
    ensController.deleteCallTemporal,
  );

  return router;
}
