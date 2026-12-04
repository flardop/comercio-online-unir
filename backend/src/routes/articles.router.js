import { Router } from "express";
import {obtenerTodosLosArticulos, obtenerArticuloPorId, eliminarArticulo, crearArticulo, actualizarArticulo} from "../controllers/article.controller.js";
import { validateArticleId, requireArticleOwnerOrAdmin, isOwner } from "../middleware/article.middleware.js";
import upload from "../middleware/images.middleware.js";
import { requireAuth } from "../auth.js";

const router = Router();


router.get("/", obtenerTodosLosArticulos);
router.get("/:id", validateArticleId, obtenerArticuloPorId);
router.delete("/:id", requireAuth, validateArticleId, requireArticleOwnerOrAdmin, eliminarArticulo);
router.patch("/:id", requireAuth, validateArticleId, isOwner, upload.array("images", 6), actualizarArticulo);
router.post("/", requireAuth, upload.array("images", 6), crearArticulo);
//router.post("/:id/sold", requireAuth, validateArticleId, isOwner, );

export default router;