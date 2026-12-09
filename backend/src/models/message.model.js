import {pool} from '../config/db.js';

export async function existeConversacion(article, buyerId) {
    const [rows] = await pool.execute(
        'SELECT COUNT(*) AS total FROM mensajes WHERE articulo_id = ? AND comprador_id = ? AND vendedor_id = ?',
        [article.id, buyerId, article.ownerId]
    );
    return rows[0].total > 0;
}