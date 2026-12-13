import { Router } from 'express';
import { requireAuth } from '../auth.js';
import { permisosDelUsuario, obtenerEstadisticas } from '../models/stats.model.js';

const router = Router();

router.get('/', requireAuth, async (req, res) => {
    // Se consulta el estado y el rol actuales: un token antiguo no conserva los permisos.
    const usuario = await permisosDelUsuario(req.auth.userId);
    if (!usuario || usuario.estado !== 'activo') {
        return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'La sesión ya no es válida.' } });
    }
    if (!Number(usuario.administrador)) {
        return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Se requiere el rol de administrador.' } });
    }
    return res.json({ stats: await obtenerEstadisticas() });
});

export default router;
