import { pool } from '../config/db.js';

const ROLES_MODERACION = ['moderador', 'moderator', 'administrador', 'admin'];

export async function puedeModerar(usuarioId) {
    const [rows] = await pool.execute(
        `SELECT r.nombre
           FROM roles r
           JOIN usuario_roles ur ON ur.rol_id = r.id
          WHERE ur.usuario_id = ?`,
        [usuarioId]
    );
    return rows.some((row) => ROLES_MODERACION.includes(String(row.nombre).toLowerCase()));
}

function reportePublico(row) {
    return {
        id: Number(row.id),
        articleId: Number(row.articulo_id),
        title: row.titulo,
        description: row.descripcion,
        price: Number(row.precio),
        city: row.ciudad,
        condition: row.estado_conservacion,
        status: row.estado_publicacion,
        reason: row.motivo,
        reporterName: row.reportante,
        createdAt: row.creado_en
    };
}

export async function listarPendientes() {
    const [rows] = await pool.execute(
        `SELECT r.id, r.articulo_id, r.motivo, r.creado_en,
                a.titulo, a.descripcion, a.precio, a.ciudad, a.estado_conservacion, a.estado_publicacion,
                u.nombre_completo AS reportante
           FROM reportes r
           JOIN articulos a ON a.id = r.articulo_id
           JOIN usuarios u ON u.id = r.reportante_id
          WHERE r.estado = 'pendiente'
          ORDER BY r.creado_en ASC, r.id ASC`
    );
    return rows.map(reportePublico);
}

export async function obtenerPendiente(id) {
    const [rows] = await pool.execute(
        `SELECT r.id, r.articulo_id, r.motivo, r.creado_en,
                a.titulo, a.descripcion, a.precio, a.ciudad, a.estado_conservacion, a.estado_publicacion,
                u.nombre_completo AS reportante
           FROM reportes r
           JOIN articulos a ON a.id = r.articulo_id
           JOIN usuarios u ON u.id = r.reportante_id
          WHERE r.id = ? AND r.estado = 'pendiente'`,
        [id]
    );
    return rows[0] ? reportePublico(rows[0]) : null;
}

export async function listarHistorial() {
    const [rows] = await pool.execute(
        `SELECT h.id, h.articulo_id, h.accion, h.nota, h.creado_en,
                a.titulo, u.nombre_completo AS moderador
           FROM historial_moderacion h
           JOIN articulos a ON a.id = h.articulo_id
           JOIN usuarios u ON u.id = h.moderador_id
          ORDER BY h.creado_en DESC, h.id DESC`
    );
    return rows.map((row) => ({
        id: Number(row.id),
        articleId: Number(row.articulo_id),
        title: row.titulo,
        action: row.accion,
        note: row.nota,
        moderatorName: row.moderador,
        createdAt: row.creado_en
    }));
}

export async function resolverReporte(reportId, articleId, actorId, decision, notes){
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const nuevoEstado = decision === 'keep' ? 'published' : 'removed';
        
        const motivo = notes?.trim() || (decision === 'keep' ? 'Reporte desestimado: el artículo se mantiene publicado.' : 'Artículo retirado por moderación.');

        await connection.execute(
            'UPDATE articulos SET estado_publicacion = ? WHERE id = ?',
            [nuevoEstado, articleId]
        );

        await connection.execute(
            'UPDATE reportes SET estado = ?, resuelto_en = NOW() WHERE id = ?',
            ["resolved", reportId]
        );

        await connection.execute(
            'INSERT INTO historial_moderacion (reporte_id, moderador_id, decision, motivo, creado_en) VALUES (?, ?, ?, ?, NOW())',
            [reportId, actorId, nuevoEstado, motivo]
        );

        await connection.execute(
            'INSERT INTO notificaciones (usuario_id, reporte_id, mensaje, leida, creado_en) VALUES ((SELECT reportante_id FROM reportes WHERE id = ?), ?, ?, 0, NOW())',
            [reportId, reportId, motivo]
        );

        await connection.commit();
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }


}
