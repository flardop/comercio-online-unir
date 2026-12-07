import { Router } from 'express';
import { requireAuth } from '../auth.js';
import { detalle, historial, pendientes } from '../controllers/moderation.controller.js';

const router = Router();

router.use(requireAuth);
router.get('/reports', pendientes);
router.get('/reports/:id', detalle);
router.get('/history', historial);

export default router;
