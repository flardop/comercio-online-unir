import { pool } from "../config/db.js";

export async function insertReport(targetId, reportedBy, reason) {
    const [result] = await pool.query(
        "INSERT INTO reportes (articulo_id, reportante_id, motivo, estado) VALUES (?, ?, ?, 'pendiente')",
        [targetId, reportedBy, reason]
    );
    await pool.query(
        "UPDATE articulos SET estado_publicacion = 'in_review' WHERE id = ?",
        [targetId]
    );
    return result;
}

export async function getByTargetId(targetId) {
    const [rows] = await pool.query(
        "SELECT * FROM reportes WHERE articulo_id = ? AND estado = 'pendiente'",
        [targetId]
    );
    return rows;
}
