import { pool } from '../config/db.js';

export async function permisosDelUsuario(id) {
    const [filas] = await pool.execute(`SELECT u.estado,
        EXISTS(SELECT 1 FROM usuario_roles ur JOIN roles r ON r.id=ur.rol_id
            WHERE ur.usuario_id=u.id AND LOWER(TRIM(r.nombre)) IN ('admin', 'administrador')) AS administrador
        FROM usuarios u WHERE u.id=?`, [id]);
    return filas[0] ?? null;
}

export async function obtenerEstadisticas() {
    // Cada subconsulta cuenta por separado para no multiplicar reportes por sus acciones.
    // Activos son las cuentas con estado activo, no los usuarios conectados en este momento.
    const [[fila]] = await pool.query(`SELECT
        (SELECT COUNT(*) FROM articulos WHERE estado_publicacion='published') AS publishedArticles,
        (SELECT COUNT(*) FROM usuarios WHERE estado='activo') AS activeUsers,
        (SELECT COUNT(*) FROM reportes WHERE estado='resolved') AS handledReports,
        (SELECT COUNT(*) FROM articulos WHERE estado_publicacion='sold') AS soldArticles`);
    return Object.fromEntries(Object.entries(fila).map(([clave, valor]) => [clave, Number(valor)]));
}
