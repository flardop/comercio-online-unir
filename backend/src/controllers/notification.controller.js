import { listarPorUsuario, marcarLeidas } from '../models/notification.model.js';

export async function listar(req, res) {
    res.json({ data: await listarPorUsuario(req.auth.userId) });
}

export async function leer(req, res) {
    await marcarLeidas(req.auth.userId);
    res.json({ ok: true });
}
