import { pool } from "../config/db.js";

export async function insertReport(reportData, reportedBy) {
    const {targetType, targetId, reason, description} = reportData;
    const [result] = await pool.query(
        "INSERT INTO reportes (articulo_id, reportante_id, motivo, estado) VALUES (?, ?, ?, ?)",
        [targetId, reportedBy, reason, "pending"]
    );
    await pool.query(
        "UPDATE articulos SET estado_publicacion = ? WHERE id = ?",
        ["in_review", targetId]
    );
    return result;
}

export async function getByTargetId(targetId) {
    const [rows] = await pool.query(
        "SELECT * FROM reportes WHERE articulo_id = ? AND estado = 'pending'",
        [targetId]
    );
    return rows;
}