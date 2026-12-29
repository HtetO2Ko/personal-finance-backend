import { Router } from "express";
import {
  create,
  get,
  list,
  remove,
  update,
} from "../controllers/category.controller.js";
import { requireAuth } from "../middlewares/require-auth.middleware.js";

const router = Router();

router.use(requireAuth);
router.post("/", create);
router.get("/", list);
router.get("/:id", get);
router.patch("/:id", update);
router.delete("/:id", remove);

export default router;
