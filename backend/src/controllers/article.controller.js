import fs from 'fs/promises';
import { z } from 'zod';
import { obtenerTodos, obtenerPorId, eliminar, crear } from '../models/article.model.js';

const filtrosSchema = z.object({
    q: z.string().trim().max(200).optional(),
    ownerId: z.coerce.number().int().positive().safe().optional(),
    categoryId: z.coerce.number().int().positive().safe().optional(),
    minPrice: z.coerce.number().finite().nonnegative().optional(),
    maxPrice: z.coerce.number().finite().nonnegative().optional(),
    condition: z.enum(['new', 'like_new', 'good', 'fair', 'poor']).optional(),
    city: z.string().trim().max(100).optional(),
    sort: z.enum(['recent', 'price_asc', 'price_desc']).default('recent'),
    page: z.coerce.number().int().min(1).max(1000000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20)
}).refine(f => f.minPrice === undefined || f.maxPrice === undefined || f.minPrice <= f.maxPrice,
    { message: 'El precio mínimo no puede superar al máximo.', path: ['minPrice'] });

const crearArticuloSchema = z.object({
    title: z.string().trim().min(3).max(120),
    description: z.string().trim().min(1).max(5000),
    price: z.coerce.number().finite().nonnegative(),
    categoryId: z.coerce.number().int().positive().safe(),
    condition: z.enum(['new', 'like_new', 'good', 'fair', 'poor']),
    status: z.enum(['draft', 'published']),
    city: z.string().trim().max(100).optional(),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional()
});

async function borrarFicheros(files = []) {
    await Promise.allSettled(files.map(f => fs.unlink(f.path)));
}

export async function obtenerTodosLosArticulos(req, res) {
    const filtros = filtrosSchema.parse(req.query);
    res.json(await obtenerTodos(filtros));
}

export async function obtenerArticuloPorId(req, res) {
    const id = z.coerce.number().int().positive().safe().parse(req.params.id);
    const article = await obtenerPorId(id);
    if (!article) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Artículo no encontrado.' } });
    res.json({ article });
}

export async function crearArticulo(req, res) {
    const files = req.files ?? [];
    try {
        const datos = crearArticuloSchema.parse(req.body);

        if (datos.status === 'published' && files.length === 0) {
            await borrarFicheros(files);
            return res.status(400).json({
                error: {
                    code: 'VALIDATION_ERROR',
                    message: 'Datos inválidos',
                    details: [{ field: 'images', message: 'Para publicar se requiere al menos una imagen.' }]
                }
            });
        }

        const baseUrl = process.env.PUBLIC_URL ?? 'http://localhost:3000';
        const imagenes = files.map(f => ({ url: `${baseUrl}/articles-images/${f.filename}` }));

        const article = await crear(req.auth.userId, datos, imagenes);
        return res.status(201).json({ article });
    } catch (error) {
        await borrarFicheros(files);
        if (error.code === 'ER_NO_REFERENCED_ROW_2') {
            return res.status(400).json({
                error: {
                    code: 'VALIDATION_ERROR',
                    message: 'Datos inválidos',
                    details: [{ field: 'categoryId', message: 'La categoría no existe.' }]
                }
            });
        }
        throw error;
    }
}

export async function eliminarArticulo(req, res) {
    const id = req.id;
    await eliminar(id);
    res.status(204).send();
}