import { Router } from 'express';
import { requireAuth } from '../auth.js';
import { publicarValoracion } from '../controllers/rating.controller.js';

const router = Router({ mergeParams: true });

router.post('/', requireAuth, publicarValoracion);

export default router;
