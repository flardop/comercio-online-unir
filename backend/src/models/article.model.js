import { pool } from '../config/db.js';

function articuloPublico(row) {
    return {
        id: Number(row.id), ownerId: Number(row.vendedor_id),
        title: row.titulo, description: row.descripcion, price: Number(row.precio),
        categoryId: Number(row.categoria_id), condition: row.estado_conservacion,
        status: row.estado_publicacion, city: row.ciudad,
        lat: row.latitud === null ? null : Number(row.latitud),
        lng: row.longitud === null ? null : Number(row.longitud),
        images: row.imagen_url ? [{ id: Number(row.id), url: row.imagen_url, sortOrder: 0 }] : [],
        createdAt: row.creado_en
    };
}

const campos = `id, vendedor_id, categoria_id, titulo, descripcion, precio,
    estado_conservacion, estado_publicacion, ciudad, latitud, longitud,
    imagen_url, creado_en`;

export async function obtenerTodos(filtros) {
    const condiciones = ["estado_publicacion = 'published'"];
    const params = [];
    if (filtros.q) {
        // LIKE permite buscar sin requerir un índice FULLTEXT en la base del sprint.
        condiciones.push('(titulo LIKE ? OR descripcion LIKE ?)');
        params.push(`%${filtros.q}%`, `%${filtros.q}%`);
    }
    for (const [valor, condicion] of [
        [filtros.ownerId, 'vendedor_id = ?'],
        [filtros.categoryId, 'categoria_id = ?'],
        [filtros.minPrice, 'precio >= ?'], [filtros.maxPrice, 'precio <= ?'],
        [filtros.condition, 'estado_conservacion = ?']
    ]) {
        if (valor !== undefined) { condiciones.push(condicion); params.push(valor); }
    }
    if (filtros.city) { condiciones.push('ciudad LIKE ?'); params.push(`%${filtros.city}%`); }
    const where = condiciones.join(' AND ');
    const [cuenta] = await pool.execute(`SELECT COUNT(*) AS total FROM articulos WHERE ${where}`, params);
    const total = Number(cuenta[0].total);
    const ordenes = { recent: 'publicado_en DESC, id DESC', price_asc: 'precio ASC, id ASC', price_desc: 'precio DESC, id DESC' };
    const offset = (filtros.page - 1) * filtros.pageSize;
    // page/pageSize están validados como enteros positivos antes de llegar al modelo.
    const [rows] = await pool.execute(
        `SELECT ${campos} FROM articulos WHERE ${where} ORDER BY ${ordenes[filtros.sort]} LIMIT ${filtros.pageSize} OFFSET ${offset}`, params
    );
    return { data: rows.map(articuloPublico), pagination: {
        page: filtros.page, pageSize: filtros.pageSize, total,
        totalPages: Math.ceil(total / filtros.pageSize)
    } };
}

export async function obtenerPorId(id) {
    const [rows] = await pool.execute(`SELECT ${campos} FROM articulos WHERE id = ? AND estado_publicacion = 'published'`, [id]);
    return rows[0] ? articuloPublico(rows[0]) : null;
}

/** El dueño edita sus borradores. La ficha pública sigue usando obtenerPorId. */
export async function obtenerParaEdicion(id) {
    const [rows] = await pool.execute(`SELECT ${campos} FROM articulos WHERE id = ?`, [id]);
    return rows[0] ? articuloPublico(rows[0]) : null;
}

export async function obtenerPropios(vendedorId, filtros) {
    const [cuenta] = await pool.execute(
        'SELECT COUNT(*) AS total FROM articulos WHERE vendedor_id = ?',
        [vendedorId]
    );
    const total = Number(cuenta[0].total);
    const ordenes = {
        recent: 'creado_en DESC, id DESC',
        price_asc: 'precio ASC, id ASC',
        price_desc: 'precio DESC, id DESC'
    };
    const offset = (filtros.page - 1) * filtros.pageSize;
    const [rows] = await pool.execute(
        `SELECT ${campos} FROM articulos WHERE vendedor_id = ? ORDER BY ${ordenes[filtros.sort]} LIMIT ${filtros.pageSize} OFFSET ${offset}`,
        [vendedorId]
    );
    return {
        data: rows.map(articuloPublico),
        pagination: {
            page: filtros.page,
            pageSize: filtros.pageSize,
            total,
            totalPages: Math.ceil(total / filtros.pageSize)
        }
    };
}

export async function crear(ownerId, datos, imagenes) {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const [result] = await connection.execute(
            `INSERT INTO articulos
               (vendedor_id, titulo, descripcion, precio, categoria_id, estado_conservacion, ciudad, latitud, longitud, estado_publicacion, imagen_url)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [ownerId, datos.title, datos.description, datos.price, datos.categoryId,
             datos.condition, datos.city ?? null, datos.lat ?? null, datos.lng ?? null, datos.status, imagenes[0]?.url ?? null]
        );

        await connection.commit();
        return await obtenerPorId(result.insertId);
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }

}

export async function actualizar(id, articulo) {
    await pool.execute(
        `UPDATE articulos
            SET titulo = ?, descripcion = ?, precio = ?, categoria_id = ?,
                estado_conservacion = ?, ciudad = ?, latitud = ?, longitud = ?,
                estado_publicacion = ?, imagen_url = ?
          WHERE id = ?`,
        [articulo.title, articulo.description, articulo.price, articulo.categoryId,
         articulo.condition, articulo.city ?? null, articulo.lat ?? null, articulo.lng ?? null,
         articulo.status, articulo.images?.[0]?.url ?? null, id]
    );
    return obtenerParaEdicion(id);
}

export async function eliminar(id) {
    await pool.execute('UPDATE articulos SET estado_publicacion = "removed" WHERE id = ?', [id]);
}

export async function marcarVendido(id, buyerId) {
    const [result] = await pool.execute(`UPDATE articulos SET estado_publicacion = 'sold', comprador_id = ? WHERE id = ? AND estado_publicacion = 'published'`, [buyerId, id]);
    return result.affectedRows === 1;
}

/** Devuelve los articulos comprados por un usuario y su valoracion. */
export async function obtenerCompras(compradorId) {
    const [rows] = await pool.execute(
        `SELECT
            a.id, a.vendedor_id, a.categoria_id, a.titulo,
            a.descripcion, a.precio, a.estado_conservacion,
            a.estado_publicacion, a.ciudad, a.latitud,
            a.longitud, a.imagen_url, a.creado_en,
            v.puntuacion AS rating
         FROM articulos a
         LEFT JOIN valoraciones v
           ON v.articulo_id = a.id
          AND v.comprador_id = ?
         WHERE a.comprador_id = ?
           AND a.estado_publicacion = 'sold'
         ORDER BY a.creado_en DESC, a.id DESC`,
        [compradorId, compradorId]
    );

    return rows.map((row) => ({
        article: articuloPublico(row),
        rating: row.rating === null ? null : Number(row.rating)
    }));
}