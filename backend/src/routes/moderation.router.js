import { Router } from 'express';
import { requireAuth } from '../auth.js';
import { detalle, historial, pendientes, resolver } from '../controllers/moderation.controller.js';
import { puedeModerar, validarResolucion, reporteExiste, articuloExiste } from '../middleware/moderation.middleware.js';

const router = Router();

router.use(requireAuth);
router.get('/reports', pendientes);
router.get('/reports/:id', detalle);
router.get('/history', historial);
router.post('/reports/:id/resolve', puedeModerar, validarResolucion, reporteExiste, articuloExiste, resolver);

export default router;
