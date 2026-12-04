import { obtenerPorId } from '../models/article.model.js';
import { z } from 'zod';
import { esAdmin } from '../models/role.model.js';

const articleParamsSchema = z.object({
    id: z.coerce.number().int().positive(),
});

// 1) Valida el :articleId y lo convierte a número, guardándolo en req.id
export function validateArticleId(req, res, next) {
    const parsed = articleParamsSchema.safeParse(req.params);
    if (!parsed.success) {
        return res.status(400).json({
            error: {
                code: 'VALIDATION_ERROR',
                message: 'Datos inválidos',
                details: parsed.error.issues.map((i) => ({
                    field: i.path.join('.'),
                    message: 'Debe ser un entero positivo',
                })),
            },
        });
    }

    req.id = parsed.data.id;
    next();
}


//req.auth
// 2) Carga el artículo y comprueba que el usuario sea dueño o admin
export async function requireArticleOwnerOrAdmin(req, res, next) {
    const article = await obtenerPorId(req.id);
    if (!article || article.status === 'removed') {
        return res.status(404).json({
            error: {
                code: 'NOT_FOUND', message: 'Artículo no encontrado.', details: [{
                    field: 'id', message: 'No existe un artículo con ese id.'
                }]
                ,
            }
        });
    }
    if (!(req.auth.userId === article.ownerId) && !(await esAdmin(req.auth.userId))) {
        return res.status(403).json({
            error: {
                code: 'FORBIDDEN', message: 'Acceso denegado.', details: [{
                    field: 'user', message: 'El usuario no es dueño del artículo ni administrador.'
                }]
                ,
            }
        });
    }

    next();
}

export async function isOwner(req, res, next) {
    const article = await obtenerPorId(req.id);

    if (!article) {
        return res.status(404).json({
            error: { code: 'NOT_FOUND', message: 'Artículo no encontrado.' }
        });
    }

    if (Number(article.ownerId) !== req.auth.userId) {
        return res.status(403).json({
            error: {
                code: 'FORBIDDEN',
                message: 'Acceso denegado.',
                details: [{ field: 'user', message: 'El usuario no es el dueño del artículo.' }]
            }
        });
    }

    req.article = article;
    next();
}


