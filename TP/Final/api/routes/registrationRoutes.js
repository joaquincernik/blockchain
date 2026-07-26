import { Router } from "express";
import {
  validateHeader,
  validateAddress,
  validateBytesName,
  validateAddressParam,
  validatePresenceRegister,
  validatePresenceRegistrationPatch,
} from "../middlewares/middlewares.js";
import * as registrationController from "../controllers/registrationController.js";

export default function createRegistrationRoutes() {
  const router = Router();

  router.post(
    "/register",
    validateHeader,
    validatePresenceRegister,
    validateBytesName,
    validateAddress,
    registrationController.register,
  );
  router.get(
    "/authorized/:address",
    validateAddressParam,
    registrationController.authorizedAddress,
  );
  router.get(
    "/registrations/:address",
    validateAddressParam,
    registrationController.registrationsGet,
  );
  router.get("/registrations", registrationController.registrationsGetAll);
  router.patch(
    "/registrations/:address",
    validateHeader,
    validateAddressParam,
    validatePresenceRegistrationPatch,
    validateBytesName,
    registrationController.registrationsPatch,
  );
  router.get("/admin/nonce", registrationController.getAdminNonce);
  router.get("/admin/address", registrationController.getAdminAddress);
  // router.get("/admin/pending-creators", registrationController.getPendingCreators);
  router.get("/admin/creators", registrationController.adminCreators);
  router.get("/creators", registrationController.creatorsGetAll);
  router.post(
    "/register-temporal",
    validateHeader,
    validateAddress,
    validateBytesName,
    registrationController.registerTemporal,
  );
  router.get(
    "/register-temporal/:address",
    validateAddressParam,
    registrationController.getTemporal,
  );
  router.post(
    "/authorize/:address",
    validateHeader,
    validateAddressParam,
    registrationController.authorize,
  );
  router.post(
    "/unauthorize/:address",
    validateHeader,
    validateAddressParam,
    registrationController.unauthorize,
  );

  return router;
}
