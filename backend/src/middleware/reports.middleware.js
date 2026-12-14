import { z } from 'zod';
import { obtenerPorId as obtenerArticlePorId } from '../models/article.model.js';
import { getByTargetId } from '../models/reports.model.js';

const reportSchema = z.object({
    targetId: z.coerce.number().int().positive(),
    reason: z.string().trim().min(1).max(500),
}).strict();

export async function validateReportData(req, res, next) {
    const parsed = reportSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({
            error: { code: 'VALIDATION_ERROR', message: 'Datos inválidos.' },
        });
    }
    req.body = parsed.data;
    next();
}

export async function targetExists(req, res, next) {
    const target = await obtenerArticlePorId(req.body.targetId);
    if (!target) {
        return res.status(404).json({
            error: { code: 'NOT_FOUND', message: 'Artículo no encontrado.' },
        });
    }
    if (Number(target.ownerId) === Number(req.auth.userId)) {
        return res.status(400).json({
            error: { code: 'OWN_ARTICLE', message: 'No puedes reportar tu propio artículo.' },
        });
    }
    next();
}

export async function alreadyReported(req, res, next) {
    const reports = await getByTargetId(req.body.targetId);
    if (reports.length > 0) {
        return res.status(400).json({
            error: { code: 'REPORT_ALREADY_OPEN', message: 'Este artículo ya ha sido reportado.' },
        });
    }
    next();
}
