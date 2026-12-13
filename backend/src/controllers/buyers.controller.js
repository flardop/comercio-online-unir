import { listarCompradoresArticulo } from '../models/message.model.js';

/** Solo el propietario del artículo puede consultar sus compradores interesados. */
export async function obtenerCompradoresArticulo(req, res) {
    const data = await listarCompradoresArticulo(
        req.id,
        req.auth.userId
    );

    return res.status(200).json({ data });
}