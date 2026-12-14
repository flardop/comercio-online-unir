import { Router } from "express";
import { pool } from "../config/db.js";
import { requireAuth } from "../auth.js";

const router = Router();

router.use(requireAuth);

function validarId(req, res, next) {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({
      error: {
        code: "INVALID_ARTICLE_ID",
        message: "Identificador de artículo incorrecto."
      }
    });
  }

  req.favoriteArticleId = id;
  next();
}

router.get("/", async (req, res) => {
  const [rows] = await pool.execute(
    `SELECT f.articulo_id AS articleId
     FROM favoritos f
     INNER JOIN articulos a ON a.id = f.articulo_id
     WHERE f.usuario_id = ?
       AND a.estado_publicacion = 'published'
     ORDER BY f.creado_en DESC, f.articulo_id DESC`,
    [req.auth.userId]
  );

  res.json({
    data: rows.map(row => Number(row.articleId))
  });
});

router.post("/:id", validarId, async (req, res) => {
  const articleId = req.favoriteArticleId;
  const userId = req.auth.userId;

  const [users] = await pool.execute(
    "SELECT id FROM usuarios WHERE id = ? AND estado = 'activo' LIMIT 1",
    [userId]
  );

  if (!users.length) {
    return res.status(403).json({
      error: {
        code: "ACCOUNT_NOT_ACTIVE",
        message: "La cuenta no está activa."
      }
    });
  }

  const [articles] = await pool.execute(
    `SELECT id, vendedor_id
     FROM articulos
     WHERE id = ? AND estado_publicacion = 'published'
     LIMIT 1`,
    [articleId]
  );

  if (!articles.length) {
    return res.status(404).json({
      error: {
        code: "ARTICLE_NOT_FOUND",
        message: "Artículo no encontrado."
      }
    });
  }

  if (Number(articles[0].vendedor_id) === userId) {
    return res.status(400).json({
      error: {
        code: "OWN_ARTICLE",
        message: "No puedes añadir tus propios artículos a favoritos."
      }
    });
  }

  await pool.execute(
    "INSERT IGNORE INTO favoritos (usuario_id, articulo_id) VALUES (?, ?)",
    [userId, articleId]
  );

  res.json({ articleId, favorite: true });
});

router.delete("/:id", validarId, async (req, res) => {
  const articleId = req.favoriteArticleId;

  await pool.execute(
    "DELETE FROM favoritos WHERE usuario_id = ? AND articulo_id = ?",
    [req.auth.userId, articleId]
  );

  res.json({ articleId, favorite: false });
});

export default router;