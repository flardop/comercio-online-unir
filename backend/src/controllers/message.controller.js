import { z } from 'zod';
import {
    guardarMensaje,
    listarMensajes,
    obtenerTituloArticulo,
    obtenerVendedorArticulo,
    usuarioActivo
} from '../models/message.model.js';
import { crearAviso } from '../models/notification.model.js';

const mensajeSchema = z.object({
    content: z.string().trim().min(1).max(2000)
});

const buyerIdSchema = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER);

function error(res, status, code, message) {
    return res.status(status).json({ error: { code, message } });
}

async function obtenerParticipantes(req, res) {
    const sellerId = await obtenerVendedorArticulo(req.id);
    if (sellerId === null) {
        error(res, 404, 'NOT_FOUND', 'Artículo no encontrado.');
        return null;
    }

    const usuarioId = req.auth.userId;
    let buyerId;
    if (usuarioId === sellerId) {
        const buyerIdQuery = buyerIdSchema.safeParse(req.query.buyerId);
        if (!buyerIdQuery.success) {
            error(res, 400, 'VALIDATION_ERROR', 'El vendedor debe indicar un buyerId válido para abrir el hilo.');
            return null;
        }
        buyerId = buyerIdQuery.data;
    } else {
        buyerId = usuarioId;
        if (req.query.buyerId !== undefined) {
            const buyerIdQuery = buyerIdSchema.safeParse(req.query.buyerId);
            if (!buyerIdQuery.success) {
                error(res, 400, 'VALIDATION_ERROR', 'El buyerId debe ser un entero positivo.');
                return null;
            }
            if (buyerIdQuery.data !== usuarioId) {
                error(res, 403, 'FORBIDDEN', 'Solo puedes acceder a tu propia conversación.');
                return null;
            }
        }
    }

    if (buyerId === sellerId) {
        error(res, 400, 'INVALID_CONVERSATION', 'El comprador y el vendedor deben ser distintos.');
        return null;
    }
    if (usuarioId !== buyerId && usuarioId !== sellerId) {
        error(res, 403, 'FORBIDDEN', 'Solo el comprador y el vendedor pueden acceder a esta conversación.');
        return null;
    }
    const [buyerIsActive, sellerIsActive] = await Promise.all([
        usuarioActivo(buyerId),
        usuarioActivo(sellerId)
    ]);
    if (!buyerIsActive || !sellerIsActive) {
        error(res, 404, 'NOT_FOUND', 'Uno de los participantes ya no está disponible.');
        return null;
    }

    return { articleId: req.id, buyerId, sellerId };
}

export async function obtenerHilo(req, res) {
    const participantes = await obtenerParticipantes(req, res);
    if (!participantes) return;

    const data = await listarMensajes(
        participantes.articleId,
        participantes.buyerId,
        participantes.sellerId
    );
    return res.json({ data });
}

export async function enviarMensaje(req, res) {
    const participantes = await obtenerParticipantes(req, res);
    if (!participantes) return;

    const contenido = mensajeSchema.parse(req.body).content;
    const message = await guardarMensaje(
        participantes.articleId,
        participantes.buyerId,
        participantes.sellerId,
        req.auth.userId,
        contenido
    );
    const destinatarioId = req.auth.userId === participantes.sellerId
        ? participantes.buyerId
        : participantes.sellerId;
    const titulo = await obtenerTituloArticulo(participantes.articleId);
    if (titulo) {
        await crearAviso(
            destinatarioId,
            `${message.senderName} te ha escrito sobre «${titulo}».`
        );
    }
    return res.status(201).json({ message });
}
