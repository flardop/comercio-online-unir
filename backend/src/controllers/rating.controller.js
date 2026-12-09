import { z } from 'zod';
import { crearValoracion } from '../models/rating.model.js';

const paramsSchema = z.object({
    id: z.coerce.number().int().positive().safe()
});
const bodySchema = z.object({
    score: z.number().int().min(1).max(5)
}).strict();
export async function publicarValoracion(req, res) {
    const parsedParams = paramsSchema.safeParse(req.params);
    if (!parsedParams.success) {
        return res.status(400).json({
            error: {
                code: 'VALIDATION_ERROR',
                message: 'Datos inválidos',
                details: [{
                    field: 'id',
                    message: 'Debe ser un identificador entero positivo.'
                }]
            }
        });
    }
    const parsedBody = bodySchema.safeParse(req.body);
    if (!parsedBody.success) {
        return res.status(400).json({
            error: {
                code: 'VALIDATION_ERROR',
                message: 'Revisa los datos enviados.',
                details: parsedBody.error.issues.map((issue) => ({
                    field: issue.path.join('.'),
                    message: issue.message
                }))
            }
        });
    }
    const resultado = await crearValoracion(
        parsedParams.data.id,
        req.auth.userId,
        parsedBody.data.score
    );
    if (resultado.error) {
        return res.status(resultado.error.status).json({
            error: {
                code: resultado.error.code,
                message: resultado.error.message
            }
        });
    }
    return res.status(201).json({ rating: resultado.rating });
}
