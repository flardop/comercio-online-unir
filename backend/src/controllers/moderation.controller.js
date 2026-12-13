import { z } from 'zod';
import { listarHistorial, listarPendientes, obtenerPendiente, puedeModerar, resolverReporte } from '../models/moderation.model.js';

function denegado(res) {
    return res.status(403).json({
        error: { code: 'FORBIDDEN', message: 'No puedes revisar los reportes.' }
    });
}

async function exigirModeracion(req, res) {
    if (!(await puedeModerar(req.auth.userId))) {
        denegado(res);
        return false;
    }
    return true;
}

export async function pendientes(req, res) {
    if (!(await exigirModeracion(req, res))) return;
    res.json({ data: await listarPendientes() });
}

export async function detalle(req, res) {
    if (!(await exigirModeracion(req, res))) return;
    const id = z.coerce.number().int().positive().safeParse(req.params.id);
    if (!id.success) {
        return res.status(404).json({
            error: { code: 'NOT_FOUND', message: 'Reporte no encontrado.' }
        });
    }
    const report = await obtenerPendiente(id.data);
    if (!report) {
        return res.status(404).json({
            error: { code: 'NOT_FOUND', message: 'Reporte no encontrado.' }
        });
    }
    res.json({ report });
}

export async function historial(req, res) {
    if (!(await exigirModeracion(req, res))) return;
    res.json({ data: await listarHistorial() });
}

const decision = z.object({
    action: z.enum(['mantener', 'retirar']),
    note: z.string().trim().max(500).optional(),
});

export async function resolver(req, res) {
    if (!(await exigirModeracion(req, res))) return;
    const id = z.coerce.number().int().positive().safeParse(req.params.id);
    if (!id.success) {
        return res.status(404).json({
            error: { code: 'NOT_FOUND', message: 'Reporte no encontrado.' }
        });
    }
    const { action, note } = decision.parse(req.body ?? {});
    const resultado = await resolverReporte(req.auth.userId, id.data, action, note);
    if (resultado.error) {
        return res.status(resultado.error.status).json({
            error: { code: resultado.error.code, message: resultado.error.message }
        });
    }
    res.json({ ok: true });
}
