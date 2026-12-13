import { Router } from 'express';
import { requireAuth } from '../auth.js';
import { detalle, historial, pendientes, resolver } from '../controllers/moderation.controller.js';

const router = Router();

router.use(requireAuth);
router.get('/reports', pendientes);
router.get('/reports/:id', detalle);
router.post('/reports/:id/resolve', resolver);
router.get('/history', historial);

export default router;
