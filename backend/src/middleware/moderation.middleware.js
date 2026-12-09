import {z} from 'zod';
import {pool} from '../config/db.js';

const reportIdSchema = z.coerce.number().int().positive().safe();

const resolverSchema = z.object({
    decision: z.enum(['keep', 'remove']),
    notes: z.string().trim().max(2000).optional()
});

const ROLES_MODERACION = ['moderador', 'moderator', 'administrador', 'admin'];

export async function puedeModerar(req, res, next) {
    const usuarioId = req.auth.userId;
    const [rows] = await pool.execute(
        `SELECT r.nombre
           FROM roles r
           JOIN usuario_roles ur ON ur.rol_id = r.id
          WHERE ur.usuario_id = ?`,
        [usuarioId]
    );
    if (!rows.some((row) => ROLES_MODERACION.includes(String(row.nombre).toLowerCase()))) {
        return res.status(403).json({
            error: {code: 'FORBIDDEN', message: 'No puedes revisar los reportes.'}
        });
    }
    next();
}

export async function validarResolucion(req, res, next) {
    const id = reportIdSchema.safeParse(req.params.id);
    if (!id.success) {
        return res.status(404).json({
            error: {code: 'VALIDATION_ERROR', message: 'ID de reporte inválido.'}
        });
    }
    const { decision, notes } = resolverSchema.safeParse(req.body).data;

    if (!decision) {
        return res.status(400).json({
            error: {code: 'VALIDATION_ERROR', message: 'Decisión inválida.'}
        });
    }
    if (!notes) {
        req.body.notes = '';
    }

    next();
}

export async function reporteExiste(req, res, next) {
    const id = reportIdSchema.safeParse(req.params.id);
    const [rows] = await pool.execute(
        `SELECT *
           FROM reportes r
          WHERE r.id = ?`,
        [id.data]
    );
    
    if (rows.length === 0) {
        return res.status(404).json({
            error: {code: 'NOT_FOUND', message: 'Reporte no encontrado.'}
        });
    }
  
    if (rows[0].estado !== 'pending') {
        return res.status(409).json({
            error: {code: 'CONFLICT', message: 'El reporte ya ha sido resuelto.'}
        });
    }
    req.reportId = id.data;
    next();
}

export async function articuloExiste(req, res, next) {
    const id = reportIdSchema.safeParse(req.params.id);
    const [rows] = await pool.execute(
        `SELECT a.id FROM articulos a JOIN reportes r ON r.articulo_id = a.id WHERE r.id = ?`,
        [id.data]
    );
    if (rows.length === 0) {
        return res.status(404).json({
            error: {code: 'NOT_FOUND', message: 'Artículo no encontrado.'}
        });
    }
    req.articleId = rows[0].id;
    next();
}