import { z } from 'zod';
import {
    actualizarCategoria,
    actualizarUsuario,
    crearCategoria,
    esAdministrador,
    listarCategorias,
    listarRoles,
    listarUsuarios,
    obtenerEstadisticas,
} from '../models/admin.model.js';

function denegado(res) {
    return res.status(403).json({
        error: { code: 'FORBIDDEN', message: 'No puedes gestionar la plataforma.' },
    });
}

async function exigirAdmin(req, res) {
    if (!(await esAdministrador(req.auth.userId))) {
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
    status: z.enum(['activo', 'bloqueado']).optional(),
    role: z.enum(['user', 'moderator', 'admin']).optional(),
}).refine((valor) => valor.status !== undefined || valor.role !== undefined, {
    message: 'Indica el estado o el rol.',
});

const altaCategoria = z.object({
    name: z.string().trim().min(2).max(100),
});

const cambioCategoria = z.object({
    isActive: z.boolean(),
});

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
    const { isActive } = cambioCategoria.parse(req.body ?? {});
    const resultado = await actualizarCategoria(id, isActive);
    if (resultado.error) return responderError(res, resultado.error);
    res.json({ category: resultado.category });
}
