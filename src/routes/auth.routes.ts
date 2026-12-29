import { Router } from "express";
import {
  login,
  register,
  registerAdmin,
  renewAccessToken,
} from "../controllers/auth.controller.js";
import { authorizeAdminRegistration } from "../middlewares/require-root-admin.middleware.js";

const router = Router();

router.post("/login", login);
router.post("/renewAccessToken", renewAccessToken);
router.post("/register", register);
router.post("/registerAdmin", authorizeAdminRegistration, registerAdmin);

export default router;
