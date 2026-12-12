import { Router } from 'express';
import { requireAuth } from '../auth.js';
import { leer, listar } from '../controllers/notification.controller.js';

const router = Router();

router.use(requireAuth);
router.get('/', listar);
router.post('/read', leer);

export default router;
