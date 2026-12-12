// Creation and configuration of the Express APP
import express from "express";
import cors from "cors";
import { config } from './config/config.js';

import apiRoutes from "./routes/api.routes.js";

const app = express();
app.disable('x-powered-by');
app.use(cors({ origin: config.FRONTEND_URL }));
app.use(express.json({ limit: '32kb' }));

// Route configuration
app.use("/api", apiRoutes);
app.use("/articles-images", express.static("public/articles"));

// 404 handler
app.use((req, res, next) => {
    res.status(404).json({
        error: {
            code: 'NOT_FOUND',
            message: 'Not found',
            details: 'The requested resource was not found.'
        }
    });
});

app.use((err, _req, res, _next) => {
  if (err?.name === 'ZodError') {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Revisa los datos enviados.',
        details: err.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message }))
      }
    });
  }
  console.error(err);
  return res.status(err.status || 500).json({
    error: { code: err.code || 'INTERNAL_ERROR', message: err.status ? err.message : 'Error interno del servidor.' }
  });
});

export function errorHandler(err, req, res, next) {
  if (err.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({
      error: { code: "PAYLOAD_TOO_LARGE", message: "Cada imagen debe pesar como máximo 5 MB." },
    });
  }
  if (["INVALID_FILE_TYPE", "LIMIT_UNEXPECTED_FILE", "LIMIT_FILE_COUNT"].includes(err.code)) {
    return res.status(400).json({
      error: { code: "VALIDATION_ERROR", message: err.message },
    });
  }
  console.error(err);
  res.status(500).json({
    error: { code: "INTERNAL_ERROR", message: "Error interno del servidor" },
  });
}

export default app;
