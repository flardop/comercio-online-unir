import { z } from 'zod';
import {
    actualizarCategoria,
    actualizarUsuario,
    crearCategoria,
    eliminarCategoria as eliminarCategoriaModel,
    listarCategorias,
    listarRoles,
    listarUsuarios,
    obtenerEstadisticas,
    obtenerUsuario,
} from '../models/admin.model.js';

function denegado(res) {
    return res.status(403).json({
        error: { code: 'FORBIDDEN', message: 'No puedes gestionar la plataforma.' },
    });
}

async function exigirAdmin(req, res) {
  const usuario = await obtenerUsuario(req.auth.userId);

    if (!usuario || usuario.status !== 'activo') {
        res.status(401).json({
            error: {
                code: 'UNAUTHENTICATED',
                message: 'La sesión ya no es válida.',
            },
        });
        return false;
    }

    if (usuario.role !== 'admin') {
        denegado(res);
        return false;
    }

    return true;
}

function idValido(valor) {
    const id = z.coerce.number().int().positive().safeParse(valor);
    return id.success ? id.data : null;
}

function responderError(res, error) {
    return res.status(error.status).json({ error: { code: error.code, message: error.message } });
}

const cambioUsuario = z.object({
    status: z.enum(['activo', 'bloqueado', 'eliminado']).optional(),
    role: z.enum(['user', 'moderator', 'admin']).optional(),
}).refine((valor) => valor.status !== undefined || valor.role !== undefined, {
    message: 'Indica el estado o el rol.',
});

const altaCategoria = z.object({
    name: z.string().trim().min(2).max(100),
});

const cambioCategoria = z.object({
  name: z.string().trim().min(2).max(100).optional(),
    isActive: z.boolean().optional(),
}).refine(
  (valor) => valor.name !== undefined || valor.isActive !== undefined,
  { message: 'Indica el nombre o el estado de la categoría.' }
);

export async function estadisticas(req, res) {
    if (!(await exigirAdmin(req, res))) return;
    res.json({ stats: await obtenerEstadisticas() });
}

export async function usuarios(req, res) {
    if (!(await exigirAdmin(req, res))) return;
    res.json({ data: await listarUsuarios() });
}

export async function cambiarUsuario(req, res) {
    if (!(await exigirAdmin(req, res))) return;
    const id = idValido(req.params.id);
    if (!id) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Usuario no encontrado.' } });
    }
    const cambios = cambioUsuario.parse(req.body ?? {});
    const resultado = await actualizarUsuario(req.auth.userId, id, cambios);
    if (resultado.error) return responderError(res, resultado.error);
    res.json({ user: resultado.user });
}

export async function roles(req, res) {
    if (!(await exigirAdmin(req, res))) return;
    res.json({ data: await listarRoles() });
}

export async function categorias(req, res) {
    if (!(await exigirAdmin(req, res))) return;
    res.json({ data: await listarCategorias() });
}

export async function altaDeCategoria(req, res) {
    if (!(await exigirAdmin(req, res))) return;
    const { name } = altaCategoria.parse(req.body ?? {});
    const resultado = await crearCategoria(name);
    if (resultado.error) return responderError(res, resultado.error);
    res.status(201).json({ category: resultado.category });
}

export async function cambiarCategoria(req, res) {
    if (!(await exigirAdmin(req, res))) return;
    const id = idValido(req.params.id);
    if (!id) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Categoría no encontrada.' } });
    }
    const cambios = cambioCategoria.parse(req.body ?? {});
    const resultado = await actualizarCategoria(id, cambios);
    if (resultado.error) return responderError(res, resultado.error);
    res.json({ category: resultado.category });
}

export async function borrarCategoria(req, res) {
    if (!(await exigirAdmin(req, res))) return;

    const id = idValido(req.params.id);
    if (!id) {
        return res.status(404).json({
            error: {
                code: 'NOT_FOUND',
                message: 'Categoría no encontrada.',
            },
        });
    }

    const resultado = await eliminarCategoriaModelo(id);

    if (resultado.error) {
        return responderError(res, resultado.error);
    }

    return res.status(204).send();
}
