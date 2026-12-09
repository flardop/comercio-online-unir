import { z } from 'zod';
import { obtenerPorId as obtenerArticlePorId } from '../models/article.model.js';
import { getByTargetId } from '../models/reports.model.js';

const reportSchema = z.object({
    targetType: z.enum(['article', 'user', 'conversation']),
    targetId: z.number().positive(),
    reason: z.enum(['spam', 'inappropriate', 'fraud', 'wrong_category', 'harrassment', 'other']),
    description: z.string().max(1000),
});

export async function validateReportData(req, res, next) {
    const parsed = reportSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({
            code: 'VALIDATION_ERROR',
            message: "Datos inválidos",
            details: parsed.error.issues.map((i) => ({
                field: i.path.join('.'),
                message: i.message,
            })),
        });
    }

    next();
}

export async function targetExists(req, res, next) {
    const { targetType, targetId } = req.body;
    const target = await obtenerArticlePorId(targetId);
    if (!target) {
        return res.status(404).json({
            code: 'NOT_FOUND',
            message: `${targetType} no encontrado`
        });
    }
    next();
}

export async function alreadyReported(req, res, next) {
    const { targetId } = req.body;
    const reports = await getByTargetId(targetId);
    if (reports.length > 0) {
        return res.status(400).json({
            code: 'REPORT_ALREADY_OPEN',
            message: 'Este artículo ya ha sido reportado'
        });
    }

    next();
}