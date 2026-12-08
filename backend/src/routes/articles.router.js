import { Router } from "express";
import {obtenerTodosLosArticulos, obtenerArticuloPorId, eliminarArticulo, crearArticulo, actualizarArticulo, vendidoArticulo} from "../controllers/article.controller.js";
import { validateArticleId, requireArticleOwnerOrAdmin, isOwner, articleExists, requireConversation } from "../middleware/article.middleware.js";
import upload from "../middleware/images.middleware.js";
import { requireAuth } from "../auth.js";

const router = Router();


router.get("/", obtenerTodosLosArticulos);
router.get("/:id", validateArticleId, articleExists, obtenerArticuloPorId);
router.delete("/:id", requireAuth, validateArticleId, articleExists, requireArticleOwnerOrAdmin, eliminarArticulo);
router.patch("/:id", requireAuth, validateArticleId, articleExists, isOwner, upload.array("images", 6), actualizarArticulo);
router.post("/", requireAuth, upload.array("images", 6), crearArticulo);
router.post("/:id/sold", requireAuth, validateArticleId, articleExists, isOwner, requireConversation, vendidoArticulo);

export default router;