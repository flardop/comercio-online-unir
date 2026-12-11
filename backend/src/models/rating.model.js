import { pool } from '../config/db.js';
import { crearAviso } from './notification.model.js';

export async function crearValoracion(articleId, buyerId, score) {
    const connection = await pool.getConnection();
    let transaccionIniciada = false;

    try {
        await connection.beginTransaction();
        transaccionIniciada = true;
        const [articles] = await connection.execute(`SELECT id, vendedor_id, comprador_id, titulo, estado_publicacion FROM articulos WHERE id = ? LIMIT 1 FOR UPDATE`, [articleId]);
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

        const [result] = await connection.execute(`INSERT INTO valoraciones (articulo_id, comprador_id, puntuacion) VALUES (?, ?, ?)`, [articleId, buyerId, score]);
        const mensaje = `Has recibido una valoración de ${score} ${
            score === 1 ? 'estrella' : 'estrellas'
        } por tu artículo «${article.titulo}».`;

        await crearAviso(
            Number(article.vendedor_id),
            mensaje,
            connection
        );

        const [ratings] = await connection.execute(`SELECT id, articulo_id, comprador_id, puntuacion, creado_en FROM valoraciones WHERE id = ? LIMIT 1`, [result.insertId]);
        const rating = ratings[0];
        await connection.commit();
        transaccionIniciada = false;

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
        if (transaccionIniciada) {
            await connection.rollback();
            transaccionIniciada = false;
        }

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
    } finally {
        if (transaccionIniciada) {
            await connection.rollback();
        }

        connection.release();
    }
}
