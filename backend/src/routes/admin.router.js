import { Router } from 'express';
import { requireAuth } from '../auth.js';
import {
    altaDeCategoria,
    cambiarCategoria,
    cambiarUsuario,
    categorias,
    estadisticas,
    roles,
    usuarios,
} from '../controllers/admin.controller.js';

const router = Router();

router.use(requireAuth);
router.get('/stats', estadisticas);
router.get('/users', usuarios);
router.patch('/users/:id', cambiarUsuario);
router.get('/roles', roles);
router.get('/categories', categorias);
router.post('/categories', altaDeCategoria);
router.patch('/categories/:id', cambiarCategoria);

export default router;
