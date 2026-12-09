import { pool } from '../config/db.js';

export async function crearValoracion(articleId, buyerId, score) {
    const [articles] = await pool.execute(
        `SELECT id, vendedor_id, comprador_id, estado_publicacion FROM articulos WHERE id = ? LIMIT 1`, [articleId]
    );
    const article = articles[0];
    if (!article) {
        return {
            error: {
                status: 404,
                code: 'NOT_FOUND',
                message: 'Artículo no encontrado.'
            }
        };
    }
    if (article.estado_publicacion !== 'sold') {
        return {
            error: {
                status: 409,
                code: 'ARTICLE_NOT_SOLD',
                message: 'Solo se pueden valorar artículos vendidos.'
            }
        };
    }
    if (
        article.comprador_id === null ||
        Number(article.comprador_id) !== Number(buyerId)
    ) {
        return {
            error: {
                status: 403,
                code: 'NOT_PURCHASER',
                message: 'Solo puede valorar el comprador asociado a la venta.'
            }
        };
    }
    try {
        const [result] = await pool.execute(
            `INSERT INTO valoraciones (articulo_id, comprador_id, puntuacion) VALUES (?, ?, ?)`, [articleId, buyerId, score]
        );
        const [ratings] = await pool.execute(
            `SELECT id, articulo_id, comprador_id, puntuacion, creado_en FROM valoraciones WHERE id = ? LIMIT 1`, [result.insertId]
        );
        const rating = ratings[0];
        return {
            rating: {
                id: Number(rating.id),
                articleId: Number(rating.articulo_id),
                buyerId: Number(rating.comprador_id),
                score: Number(rating.puntuacion),
                createdAt: rating.creado_en
            }
        };
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return {
                error: {
                    status: 409,
                    code: 'RATING_EXISTS',
                    message: 'Ya has valorado este artículo.'
                }
            };
        }
        throw error;
    }
}
