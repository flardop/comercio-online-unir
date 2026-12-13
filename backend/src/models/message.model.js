import {pool} from '../config/db.js';

export async function existeConversacion(article, buyerId) {
    const [rows] = await pool.execute(
        'SELECT COUNT(*) AS total FROM mensajes WHERE articulo_id = ? AND comprador_id = ? AND vendedor_id = ?',
        [article.id, buyerId, article.ownerId]
    );
    return rows[0].total > 0;
}

export async function obtenerVendedorArticulo(articleId) {
    const [rows] = await pool.execute(
        'SELECT vendedor_id FROM articulos WHERE id = ? LIMIT 1',
        [articleId]
    );
    return rows[0] ? Number(rows[0].vendedor_id) : null;
}

export async function obtenerTituloArticulo(articleId) {
    const [rows] = await pool.execute(
        'SELECT titulo FROM articulos WHERE id = ? LIMIT 1',
        [articleId]
    );
    return rows[0] ? rows[0].titulo : null;
}

export async function usuarioActivo(userId) {
    const [rows] = await pool.execute(
        "SELECT id FROM usuarios WHERE id = ? AND estado = 'activo' LIMIT 1",
        [userId]
    );
    return rows.length > 0;
}

function mensajeDeFila(row) {
    return {
        id: Number(row.id),
        senderId: row.senderId === null ? null : Number(row.senderId),
        senderName: row.senderName || 'Usuario',
        content: row.content,
        createdAt: row.createdAt
    };
}

const camposMensaje = `m.id, m.remitente_id AS senderId,
    COALESCE(u.nombre_completo, u.nombre_usuario) AS senderName,
    m.contenido AS content, m.creado_en AS createdAt`;

export async function listarMensajes(articleId, buyerId, sellerId) {
    const [rows] = await pool.execute(
        `SELECT ${camposMensaje}
           FROM mensajes m
           LEFT JOIN usuarios u ON u.id = m.remitente_id
          WHERE m.articulo_id = ? AND m.comprador_id = ? AND m.vendedor_id = ?
          ORDER BY m.creado_en ASC, m.id ASC`,
        [articleId, buyerId, sellerId]
    );
    return rows.map(mensajeDeFila);
}

export async function guardarMensaje(articleId, buyerId, sellerId, senderId, content) {
    const [result] = await pool.execute(
        `INSERT INTO mensajes
            (articulo_id, comprador_id, vendedor_id, remitente_id, contenido)
         VALUES (?, ?, ?, ?, ?)`,
        [articleId, buyerId, sellerId, senderId, content]
    );
    const [rows] = await pool.execute(
        `SELECT ${camposMensaje}
           FROM mensajes m
           LEFT JOIN usuarios u ON u.id = m.remitente_id
          WHERE m.id = ?
          LIMIT 1`,
        [result.insertId]
    );
    return mensajeDeFila(rows[0]);
}
/** Lista los compradores que han iniciado una conversación sobre un artículo. */
export async function listarCompradoresArticulo(articleId, sellerId) {
    const [rows] = await pool.execute(
        `SELECT DISTINCT
            m.comprador_id AS buyerId,
            COALESCE(u.nombre_completo, u.nombre_usuario) AS buyerName
         FROM mensajes m
         INNER JOIN usuarios u ON u.id = m.comprador_id
         WHERE m.articulo_id = ?
           AND m.vendedor_id = ?
           AND u.estado = 'activo'
         ORDER BY 2 ASC`,
        [articleId, sellerId]
    );

    return rows.map((row) => ({
        buyerId: Number(row.buyerId),
        buyerName: row.buyerName
    }));
}