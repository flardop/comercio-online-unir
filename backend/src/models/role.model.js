import {pool} from "../config/db.js";

export async function esAdmin(userId) {
    const [rows] = await pool.execute('SELECT rol_id FROM usuario_roles WHERE usuario_id = ? AND rol_id = 3', [userId]);
    return rows.length > 0;
}

