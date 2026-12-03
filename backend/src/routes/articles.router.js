import { Router } from "express";
import { obtenerTodosLosArticulos, obtenerArticuloPorId, obtenerArticulosPropios } from "../controllers/article.controller.js";
import { requireAuth } from '../auth.js';

const router = Router();


router.get("/mine", requireAuth, obtenerArticulosPropios);
router.get("/", obtenerTodosLosArticulos);
router.get("/:id", obtenerArticuloPorId);

export default router;
