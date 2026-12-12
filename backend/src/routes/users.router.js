import { Router } from "express";
import { requireAuth } from "../auth.js";
import { obtenerUsuarioPorId, actualizarMiPerfil, } from "../controllers/user.controller.js";

const router = Router();

router.patch('/me', requireAuth, actualizarMiPerfil);
router.get("/:id", obtenerUsuarioPorId);

export default router;
