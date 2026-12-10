import { obtenerCompradoresArticulo } from '../controllers/buyers.controller.js';
import { Router } from "express";
import { obtenerTodosLosArticulos, obtenerArticuloPorId, obtenerArticulosPropios, obtenerComprasUsuario, eliminarArticulo, crearArticulo, actualizarArticulo, vendidoArticulo } from "../controllers/article.controller.js";
import { validateArticleId, requireArticleOwnerOrAdmin, isOwner, articleExists, articleExistsForEdit, requireConversation } from "../middleware/article.middleware.js";
import upload from "../middleware/images.middleware.js";
import { requireAuth } from "../auth.js";
import ratingsRouter from './ratings.router.js';
import { enviarMensaje, obtenerHilo } from "../controllers/message.controller.js";

const router = Router();


router.get("/mine", requireAuth, obtenerArticulosPropios);
router.get("/purchases", requireAuth, obtenerComprasUsuario);
router.get("/", obtenerTodosLosArticulos);
router.get("/:id/buyers", requireAuth, validateArticleId, articleExistsForEdit, isOwner, obtenerCompradoresArticulo);
router.get("/:id/messages", requireAuth, validateArticleId, obtenerHilo);
router.post("/:id/messages", requireAuth, validateArticleId, enviarMensaje);
router.get("/:id", validateArticleId, articleExists, obtenerArticuloPorId);
router.delete("/:id", requireAuth, validateArticleId, articleExistsForEdit, requireArticleOwnerOrAdmin, eliminarArticulo);
router.patch("/:id", requireAuth, validateArticleId, articleExistsForEdit, isOwner, upload.array("images", 1), actualizarArticulo);
router.post("/", requireAuth, upload.array("images", 1), crearArticulo);
router.post("/:id/sold", requireAuth, validateArticleId, articleExists, isOwner, requireConversation, vendidoArticulo);
router.use('/:id/ratings', ratingsRouter);

export default router;
