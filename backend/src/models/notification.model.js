import { pool } from '../config/db.js';

export async function listarPorUsuario(usuarioId) {
    const [rows] = await pool.execute(
        `SELECT id, mensaje, leida, creado_en
           FROM notificaciones
          WHERE usuario_id = ? AND leida = 0
          ORDER BY creado_en DESC, id DESC`,
        [usuarioId]
    );
    return rows.map((row) => ({
        id: Number(row.id),
        message: row.mensaje,
        read: Number(row.leida) === 1,
        createdAt: row.creado_en,
    }));
}

export async function crearAviso(usuarioId, mensaje, ejecutor = pool) {
    await ejecutor.execute(
        'INSERT INTO notificaciones (usuario_id, mensaje) VALUES (?, ?)',
        [usuarioId, mensaje]
    );
}

export async function marcarLeidas(usuarioId) {
    await pool.execute(
        'UPDATE notificaciones SET leida = 1 WHERE usuario_id = ? AND leida = 0',
        [usuarioId]
    );
}
