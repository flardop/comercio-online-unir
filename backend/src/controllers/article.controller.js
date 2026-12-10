import fs from 'fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { obtenerTodos, obtenerPorId, obtenerPropios, obtenerCompras, eliminar, crear, actualizar, marcarVendido } from '../models/article.model.js';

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

const filtrosPropiosSchema = z.object({
    sort: z.enum(['recent', 'price_asc', 'price_desc']).default('recent'),
    page: z.coerce.number().int().min(1).max(1000000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20)
});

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

const actualizarArticuloSchema = z.object({
    title: z.string().trim().min(3).max(120).optional(),
    description: z.string().trim().min(1).max(5000).optional(),
    price: z.coerce.number().finite().nonnegative().optional(),
    categoryId: z.coerce.number().int().positive().safe().optional(),
    condition: z.enum(['new', 'like_new', 'good', 'fair', 'poor']).optional(),
    city: z.string().trim().max(100).optional(),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    status: z.enum(['draft', 'published']).optional()
});


async function borrarFicheros(files = []) {
    await Promise.allSettled(files.map(f => fs.unlink(f.path)));
}

async function borrarImagenPorUrl(url) {
    if (!url) return;
    let nombre;
    try {
        nombre = path.basename(new URL(url).pathname);
    } catch {
        return;
    }
    if (!nombre || nombre === '.' || nombre === '..') return;
    await fs.unlink(path.join('public', 'articles', nombre)).catch(() => {});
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

/** Consulta las compras del usuario autenticado. */
export async function obtenerComprasUsuario(req, res) {
    const data = await obtenerCompras(req.auth.userId);
    return res.json({ data });
}
export async function obtenerArticulosPropios(req, res) {
    const filtros = filtrosPropiosSchema.parse(req.query);
    res.json(await obtenerPropios(req.auth.userId, filtros));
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

export async function actualizarArticulo(req, res) {
    const files = req.files ?? [];
    try {
        const actual = req.article; // lo deja isOwner

        // Decisión propia: el contrato no dice qué estados se pueden editar
        if (!['draft', 'published'].includes(actual.status)) {
            await borrarFicheros(files);
            return res.status(409).json({
                error: { code: 'CONFLICT', message: 'El artículo no se puede editar en su estado actual.' }
            });
        }

        const datos = actualizarArticuloSchema.parse(req.body);

        if (Object.keys(datos).length === 0 && files.length === 0) {
            await borrarFicheros(files);
            return res.status(400).json({
                error: {
                    code: 'VALIDATION_ERROR',
                    message: 'Datos inválidos',
                    details: [{ field: 'body', message: 'Debes enviar al menos un campo o una imagen.' }]
                }
            });
        }

        const imagenAnterior = actual.images?.[0]?.url ?? null;
        const baseUrl = process.env.PUBLIC_URL ?? 'http://localhost:3000';
        const nuevaUrl = files[0] ? `${baseUrl}/articles-images/${files[0].filename}` : null;

        if (datos.status === 'published' && !nuevaUrl && !imagenAnterior) {
            await borrarFicheros(files);
            return res.status(400).json({
                error: {
                    code: 'VALIDATION_ERROR',
                    message: 'Datos inválidos',
                    details: [{ field: 'images', message: 'Para publicar se requiere al menos una imagen.' }]
                }
            });
        }

        // Artículo completo: lo recibido pisa a lo que ya había
        const articulo = {
            title: datos.title ?? actual.title,
            description: datos.description ?? actual.description,
            price: datos.price ?? actual.price,
            categoryId: datos.categoryId ?? actual.categoryId,
            condition: datos.condition ?? actual.condition,
            city: datos.city ?? actual.city,
            lat: datos.lat ?? actual.lat,
            lng: datos.lng ?? actual.lng,
            status: datos.status ?? actual.status,
            images: nuevaUrl ? [{ url: nuevaUrl }] : actual.images
        };

        const actualizado = await actualizar(req.id, articulo);

        // Ya guardado: se limpia lo que sobra
        await borrarFicheros(files.slice(1));
        if (nuevaUrl) await borrarImagenPorUrl(imagenAnterior);

        return res.json({ article: actualizado });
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

export async function vendidoArticulo(req, res) {
    const actualizado = await marcarVendido(req.id, req.buyerId);
    if (!actualizado) {
        return res.status(409).json({
            error: {
                code: 'ARTICLE_NOT_AVAILABLE',
                message: 'El artículo ya no está disponible para marcarlo como vendido.'
            }
        });
    }
    return res.status(200).send();
}
