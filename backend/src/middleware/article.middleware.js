import { obtenerParaEdicion, obtenerPorId } from '../models/article.model.js';
import { z } from 'zod';
import { esAdmin } from '../models/role.model.js';
import { obtenerPorId as obtenerUserPorId } from '../models/user.model.js';
import { existeConversacion } from '../models/message.model.js';

const articleParamsSchema = z.object({
    id: z.coerce.number().int().positive(),
});

// Valida el :articleId y lo convierte a número, guardándolo en req.id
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

export async function articleExists(req, res, next) {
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
    req.article = article;
    next();
}

/** Para editar o borrar: el artículo existe aunque siga en borrador. */
export async function articleExistsForEdit(req, res, next) {
    const article = await obtenerParaEdicion(req.id);
    if (!article) {
        return res.status(404).json({
            error: {
                code: 'NOT_FOUND',
                message: 'Artículo no encontrado.',
                details: [{ field: 'id', message: 'No existe un artículo con ese id.' }],
            },
        });
    }
    req.article = article;
    next();
}

// Carga el artículo y comprueba que el usuario sea dueño o admin
export async function requireArticleOwnerOrAdmin(req, res, next) {
    /*const article = await obtenerPorId(req.id);
    if (!article || article.status === 'removed') {
        return res.status(404).json({
            error: {
                code: 'NOT_FOUND', message: 'Artículo no encontrado.', details: [{
                    field: 'id', message: 'No existe un artículo con ese id.'
                }]
                ,
            }
        });
    }*/
    const article = req.article;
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

    req.article = article;
    next();
}

export async function isOwner(req, res, next) {
    /*const article = await obtenerPorId(req.id);

    if (!article) {
        return res.status(404).json({
            error: { code: 'NOT_FOUND', message: 'Artículo no encontrado.' }
        });
    }*/
    const article = req.article;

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

export async function requireConversation(req, res, next) {
  const buyerIdSchema = z.coerce.number().int().positive().safe();
  const parsedBuyerId = buyerIdSchema.safeParse(req.body?.buyerId);
if (!parsedBuyerId.success) {
        return res.status(400).json({
            error: {
                code: 'VALIDATION_ERROR',
                message: 'Datos inválidos',
                details: [{
                    field: 'buyerId',
                    message: 'Debe ser un identificador entero positivo.'
                }]
            }
        });
      }
      const buyerId = parsedBuyerId.data;
    const article = req.article;
    const buyer = await obtenerUserPorId(buyerId);
    if (!buyer) {
        return res.status(404).json({
            error: { code: 'NOT_FOUND', message: 'Comprador no encontrado.' }
        });
    }
    if (buyerId === article.ownerId) {
        return res.status(400).json({
            error: {
                code: 'VALIDATION_ERROR',
                message: 'El vendedor no puede ser el comprador.'
            }
        });
    }
    const exists = await existeConversacion(article, buyerId);

    if (!exists) {
        return res.status(400).json({
            error: {
                code: 'NOT_FOUND',
                message: 'No existe conversación entre el comprador y el vendedor para este artículo.',
                details: [{
                    field: 'buyerId',
                    message: 'El comprador no ha iniciado conversación con el vendedor para este artículo.'
                }]
            }
        });
    }
    req.buyerId = buyerId;
    return next();
}
