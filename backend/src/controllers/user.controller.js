import { z } from 'zod';
import {
    actualizarPerfilPropio,
    obtenerPorId,
} from '../models/user.model.js';

const patchPerfilSchema = z.object({
    username: z.string().trim().min(3).max(40)
        .regex(/^[a-zA-Z0-9_.-]+$/)
        .optional(),
    bio: z.string().trim().max(2000).nullable().optional(),
    city: z.string().trim().max(100).nullable().optional(),
    avatarUrl: z.string().trim().url().max(500).nullable().optional(),
}).strict().refine(
    (datos) => Object.values(datos).some((valor) => valor !== undefined),
    { message: 'Indica al menos un campo para actualizar.' },
);

export async function obtenerUsuarioPorId(req, res) {
    const id = z.coerce.number().int().positive().safe().parse(req.params.id);
    const user = await obtenerPorId(id);

    if (!user) {
        return res.status(404).json({
            error: { code: 'NOT_FOUND', message: 'Usuario no encontrado.' },
        });
    }

    return res.json({ user });
}

export async function actualizarMiPerfil(req, res) {
    const cambios = patchPerfilSchema.parse(req.body ?? {});
    const resultado = await actualizarPerfilPropio(req.auth.userId, cambios);

    if (resultado.error) {
        return res.status(resultado.error.status).json({
            error: {
                code: resultado.error.code,
                message: resultado.error.message,
            },
        });
    }

    return res.json({ user: resultado.user });
}
