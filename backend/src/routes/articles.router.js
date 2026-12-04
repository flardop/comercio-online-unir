import { Router } from "express";
import {obtenerTodosLosArticulos, obtenerArticuloPorId, eliminarArticulo, crearArticulo} from "../controllers/article.controller.js";
import { validateArticleId, requireArticleOwnerOrAdmin } from "../middleware/article.middleware.js";
import upload from "../middleware/images.middleware.js";
import { requireAuth } from "../auth.js";

const router = Router();


router.get("/", obtenerTodosLosArticulos);
router.get("/:id", obtenerArticuloPorId);
router.delete("/:id", requireAuth, validateArticleId, requireArticleOwnerOrAdmin, eliminarArticulo);
//router.patch("/:id", requireAuth, validateArticleId, requireArticleOwnerOrAdmin, );
router.post("/", requireAuth, upload.array("images", 6), crearArticulo);

export default router;