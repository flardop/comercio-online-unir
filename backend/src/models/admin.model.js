import { pool } from '../config/db.js';

const ROLES_ADMIN = ['administrador', 'admin'];
const ROL_BASE = { user: 'usuario', moderator: 'moderador', admin: 'administrador' };
const RANGO = { user: 1, usuario: 1, moderator: 2, moderador: 2, admin: 3, administrador: 3 };
const ROL_PUBLICO = {
    user: 'user', usuario: 'user',
    moderator: 'moderator', moderador: 'moderator',
    admin: 'admin', administrador: 'admin',
};

export async function esAdministrador(usuarioId) {
    const [rows] = await pool.execute(
        `SELECT r.nombre
           FROM roles r
           JOIN usuario_roles ur ON ur.rol_id = r.id
          WHERE ur.usuario_id = ?`,
        [usuarioId]
    );
    return rows.some((row) => ROLES_ADMIN.includes(String(row.nombre).toLowerCase()));
}

function rolMasAlto(nombres) {
    let elegido = null;
    let rango = 0;
    for (const nombre of nombres) {
        const clave = String(nombre).trim().toLowerCase();
        if ((RANGO[clave] ?? 0) > rango) {
            rango = RANGO[clave];
            elegido = ROL_PUBLICO[clave];
        }
    }
    return elegido ?? 'user';
}

function usuarioPublico(row) {
    const nombres = String(row.roles ?? '').split(',').map((nombre) => nombre.trim()).filter(Boolean);
    return {
        id: Number(row.id),
        email: row.email,
        username: row.nombre_usuario,
        name: row.nombre_completo,
        city: row.ciudad,
        status: row.estado,
        role: rolMasAlto(nombres),
    };
}

const CONSULTA_USUARIOS = `SELECT u.id, u.email, u.nombre_usuario, u.nombre_completo, u.ciudad, u.estado,
            GROUP_CONCAT(r.nombre ORDER BY r.id SEPARATOR ',') AS roles
       FROM usuarios u
       LEFT JOIN usuario_roles ur ON ur.usuario_id = u.id
       LEFT JOIN roles r ON r.id = ur.rol_id`;

export async function listarUsuarios() {
    const [rows] = await pool.execute(`${CONSULTA_USUARIOS} GROUP BY u.id ORDER BY u.nombre_completo, u.id`);
    return rows.map(usuarioPublico);
}

export async function obtenerUsuario(id) {
    const [rows] = await pool.execute(`${CONSULTA_USUARIOS} WHERE u.id = ? GROUP BY u.id`, [id]);
    return rows[0] ? usuarioPublico(rows[0]) : null;
}

async function esUnicoAdministradorActivo(usuarioId) {
    const [rows] = await pool.execute(
        `SELECT COUNT(DISTINCT u.id) AS total
           FROM usuarios u
           JOIN usuario_roles ur ON ur.usuario_id = u.id
           JOIN roles r ON r.id = ur.rol_id
          WHERE u.estado = 'activo'
            AND LOWER(r.nombre) IN ('admin', 'administrador')`
    );
    const usuario = await obtenerUsuario(usuarioId);
    return usuario?.role === 'admin' && usuario.status === 'activo' && Number(rows[0].total) === 1;
}

function denegado(message, code = 'FORBIDDEN') {
    return { error: { status: 403, code, message } };
}

async function aplicarRol(conn, usuarioId, role) {
    const [roles] = await conn.execute(
        `SELECT id, LOWER(nombre) AS nombre
           FROM roles
          WHERE LOWER(nombre) IN ('usuario', 'user', 'moderador', 'moderator', 'administrador', 'admin')`
    );
    const porNombre = new Map(roles.map((rol) => [rol.nombre, rol.id]));
    const base = porNombre.get('usuario') ?? porNombre.get('user');
    const extraNombre = ROL_BASE[role];
    const extra = role === 'user' ? null : (porNombre.get(extraNombre) ?? porNombre.get(role));
    if (!base || (role !== 'user' && !extra)) {
        const error = new Error('Falta un rol en la tabla roles.');
        error.status = 500;
        error.code = 'ROLE_CONFIGURATION_ERROR';
        throw error;
    }
    await conn.execute(
        `DELETE ur FROM usuario_roles ur
           JOIN roles r ON r.id = ur.rol_id
          WHERE ur.usuario_id = ?
            AND LOWER(r.nombre) IN ('moderador', 'moderator', 'administrador', 'admin')`,
        [usuarioId]
    );
    await conn.execute('INSERT IGNORE INTO usuario_roles (usuario_id, rol_id) VALUES (?, ?)', [usuarioId, base]);
    if (extra) {
        await conn.execute('INSERT IGNORE INTO usuario_roles (usuario_id, rol_id) VALUES (?, ?)', [usuarioId, extra]);
    }
}

export async function actualizarUsuario(actorId, id, cambios) {
    const actual = await obtenerUsuario(id);
    if (!actual) return { error: { status: 404, code: 'NOT_FOUND', message: 'Usuario no encontrado.' } };
    if (actorId === id && ['bloqueado', 'eliminado'].includes(cambios.status)) {
      return denegado('No puedes bloquearte ni eliminarte a ti mismo.');
    }
    if (actorId === id && cambios.role && cambios.role !== 'admin') {
        return denegado('No puedes quitarte el rol de administrador.');
    }
    const pierdeAdmin = (cambios.role && cambios.role !== 'admin') || ['bloqueado', 'eliminado'].includes(cambios.status);
    if (pierdeAdmin && await esUnicoAdministradorActivo(id)) {
        return denegado('Tiene que quedar al menos un administrador activo.', 'LAST_ADMIN');
    }

    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();
        if (cambios.status) {
            await conn.execute('UPDATE usuarios SET estado = ? WHERE id = ?', [cambios.status, id]);
        }
        if (cambios.role) await aplicarRol(conn, id, cambios.role);
        await conn.commit();
    } catch (error) {
        await conn.rollback();
        throw error;
    } finally {
        conn.release();
    }
    return { user: await obtenerUsuario(id) };
}

export async function listarRoles() {
    const [rows] = await pool.execute(
        `SELECT r.id, r.nombre, r.descripcion, COUNT(ur.usuario_id) AS usuarios
           FROM roles r
           LEFT JOIN usuario_roles ur ON ur.rol_id = r.id
          GROUP BY r.id
          ORDER BY r.id`
    );
    return rows.map((row) => ({
        id: Number(row.id),
        name: row.nombre,
        description: row.descripcion,
        userCount: Number(row.usuarios),
    }));
}

function estaActiva(valor) {
    if (typeof valor === 'boolean') return valor;
    if (typeof valor === 'number') return valor === 1;
    if (Buffer.isBuffer(valor)) return valor[0] === 1;
    return false;
}

function categoriaPublica(row) {
    return {
        id: Number(row.id),
        name: row.nombre,
        slug: row.slug,
        isActive: estaActiva(row.activa),
        articleCount: Number(row.articulos),
    };
}

export async function listarCategorias() {
    const [rows] = await pool.execute(
        `SELECT c.id, c.nombre, c.slug, c.activa, COUNT(a.id) AS articulos
           FROM categorias c
           LEFT JOIN articulos a ON a.categoria_id = c.id
          GROUP BY c.id
          ORDER BY c.nombre, c.id`
    );
    return rows.map(categoriaPublica);
}

function aSlug(nombre) {
    return nombre.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
        .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 100);
}

async function slugUnico(nombre, excluirId = null) {
    const base = aSlug(nombre);
    if (!base) return null;
    for (let intento = 1; intento <= 100; intento += 1) {
        const sufijo = intento === 1 ? '' : `-${intento}`;
        const slug = `${base.slice(0, 120 - sufijo.length)}${sufijo}`;
        const [filas] = excluirId === null
            ? await pool.execute(
                'SELECT id FROM categorias WHERE slug = ?',
                [slug]
            )
            : await pool.execute(
                'SELECT id FROM categorias WHERE slug = ? AND id <> ?',
                [slug, excluirId]
            );

        if (filas.length === 0) return slug;
    }
    return null;
}

async function obtenerCategoriaAdmin(id) {
  const [filas] = await pool.execute(
    `SELECT c.id, c.nombre, c.slug, c.activa, COUNT(a.id) AS articulos
       FROM categorias c
       LEFT JOIN articulos a ON a.categoria_id = c.id
      WHERE c.id = ?
      GROUP BY c.id`, [id]
  );
  return filas[0] ? categoriaPublica(filas[0]) : null;
}

export async function crearCategoria(nombre) {
  if (!aSlug(nombre)) {
    return { error: { status: 400, code: 'VALIDATION_ERROR', message: 'Nombre de categoría inválido.', }, };
  }

  const slug = await slugUnico(nombre);
  if (!slug) {
    return { error: { status: 409, code: 'SLUG_CONFLICT', message: 'No se ha podido generar un identificador único.', }, };
  }

  const [resultado] = await pool.execute(
    'INSERT INTO categorias (nombre, slug, activa) VALUES (?, ?, TRUE)', [nombre, slug]
  );
  return  { category: await obtenerCategoriaAdmin(resultado.insertId), };
}

export async function actualizarCategoria(id, cambios) {
  const [existences] = await pool.execute('SELECT id FROM categorias WHERE id = ?', [id]);
  if (existences.length === 0) {
    return { error: { status: 404, code: 'NOT_FOUND', message: 'Categoría no encontrada.', }, };
  }

const campos = [];
const valores = [];

if (cambios.name !== undefined) {
  if (!aSlug(cambios.name)) {
    return { error: { status: 400, code: 'VALIDATION_ERROR', message: 'Nombre de categoría inválido.', }, };
  }

  const slug = await slugUnico(cambios.name, id);
  if (!slug) {
    return { error: { status: 409, code: 'SLUG_CONFLICT', message: 'No se ha podido generar un identificador único.', }, };
  }
  campos.push('nombre = ?', 'slug = ?');
  valores.push(cambios.name, slug);
}

if (cambios.isActive !== undefined) {
  campos.push('activa = ?');
  valores.push(cambios.isActive ? 1 : 0);
}

await pool.execute(`UPDATE categorias SET ${campos.join(', ')} WHERE id = ?`, [...valores, id]);
  return { category: await obtenerCategoriaAdmin(id), };
}

export async function eliminarCategoria(id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [categorias] = await conn.execute('SELECT id FROM categorias WHERE id = ? FOR UPDATE', [id]);

    if (categorias.length === 0) {
      await conn.rollback();
      return { error: { status: 404, code: 'NOT_FOUND', message: 'Categoría no encontrada.', }, };
    }

    const [referencias] = await conn.execute('SELECT COUNT(*) AS total FROM articulos WHERE categoria_id = ?', [id]);

    if (Number(referencias[0].total) > 0) {
      await conn.rollback();
      return { error: { status: 400, code: 'CATEGORY_IN_USE', message: 'No se puede eliminar la categoría porque tiene artículos asociados.', }, };
    }

    await conn.execute('DELETE FROM categorias WHERE id = ?', [id]);
    await conn.commit();
    return { deleted: true };
  } catch (error) {
    await conn.rollback();

    if (error.code === 'ER_ROW_IS_REFERENCED_2') {
      return { error: { status: 409, code: 'CATEGORY_IN_USE', message: 'No se puede eliminar la categoría porque tiene artículos asociados.', }, };
    }
    throw error;
  } finally {
    conn.release();
  }
}
export async function obtenerEstadisticas() {
    const [[fila]] = await pool.query(`SELECT
        (SELECT COUNT(*) FROM articulos WHERE estado_publicacion = 'published') AS publishedArticles,
        (SELECT COUNT(*) FROM usuarios WHERE estado = 'activo') AS activeUsers,
        (SELECT COUNT(*) FROM reportes WHERE estado = 'resuelto') AS handledReports,
        (SELECT COUNT(*) FROM articulos WHERE estado_publicacion = 'sold') AS soldArticles`);
    return Object.fromEntries(Object.entries(fila).map(([clave, valor]) => [clave, Number(valor)]));
}

