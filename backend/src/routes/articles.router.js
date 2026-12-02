import { Router } from "express";
import {obtenerTodosLosArticulos, obtenerArticuloPorId, eliminarArticulo} from "../controllers/article.controller.js";
import { validateArticleId, requireArticleOwnerOrAdmin } from "../middleware/article.middleware.js";
import { requireAuth } from "../auth.js";

const router = Router();


router.get("/", obtenerTodosLosArticulos);
router.get("/:id", obtenerArticuloPorId);
router.delete("/:id", requireAuth, validateArticleId, requireArticleOwnerOrAdmin, eliminarArticulo);
//router.patch("/:id", requireAuth, validateArticleId, requireArticleOwnerOrAdmin, );

export default router;