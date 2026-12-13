import { pool } from '../config/db.js';

function perfilPublico(row) {
  return{
    id: Number(row.id),
    username: row.nombre_usuario,
    name: row.nombre_completo || row.nombre_usuario,
    city: row.ciudad,
    avatarUrl: row.foto_perfil ?? null,
    bio: row.biografia ?? null,
    ratingAverage: Number(row.rating_average ?? 0),
    ratingCount: Number(row.rating_count ?? 0)
  };
}

export async function obtenerPorId(id) {
    // Selección explícita: el perfil público no incluye email ni contraseña.
    const [rows] = await pool.execute(`SELECT u.id, u.nombre_usuario, u.nombre_completo, u.foto_perfil, u.biografia, u.ciudad,
            COALESCE(
                ( SELECT ROUND(AVG(v.puntuacion), 1)
                      FROM valoraciones v
                      JOIN articulos a ON a.id = v.articulo_id
                     WHERE a.vendedor_id = u.id
                ), 0) AS rating_average,
            (SELECT COUNT(*)
                  FROM valoraciones v
                  JOIN articulos a ON a.id = v.articulo_id
                 WHERE a.vendedor_id = u.id
            ) AS rating_count
         FROM usuarios u
         WHERE u.id = ?
           AND u.estado = 'activo'`, [id]);
  return rows[0] ? perfilPublico(rows[0]) : null;
}

export async function actualizarPerfilPropio(id, cambios) {
  const columnas = {
    username: 'nombre_usuario',
    bio: 'biografia',
    city: 'ciudad',
    avatarUrl: 'foto_perfil',
  };

  const entradas = Object.entries(cambios).filter(([clave, valor]) => columnas[clave] && valor !== undefined);
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    //Un usuario bloqueado o dado de baja no puede usar un token antiguo para editarse.
    const [cuentas] = await conn.execute( 'SELECT estado FROM usuarios WHERE id = ? FOR UPDATE', [id],);

    if (!cuentas[0] || cuentas[0].estado !== 'activo') {
      await conn.rollback();
      return{
        error: {
          status: 401,
          code: 'UNAUTHENTICATED',
          message: 'La sesión ya no es valida.',
        },
      };
    }

    if (cambios.username !== undefined) {
      const [duplicados] = await conn.execute(`SELECT id FROM usuarios WHERE nombre_usuario = ? AND id <> ? LIMIT 1`, [cambios.username, id],);

      if (duplicados.length > 0) {
        await conn.rollback();
        return {
          error: {
            status: 409,
            code: 'USERNAME_EXISTS',
            message: 'Ese nombre de usuario ya está en uso.',
          },
        };
      }
    }
    const asignaciones = entradas.map(([clave]) => `${columnas[clave]} = ?`)
    .join(',');
    const valores = entradas.map(([, valor]) => valor);
    if (entradas.length > 0) {
  await conn.execute(
    `UPDATE usuarios SET ${asignaciones} WHERE id = ?`,
    [...valores, id]
  );
}

    const [actualizados] = await conn.execute(`SELECT id, nombre_usuario, nombre_completo, foto_perfil, biografia, ciudad FROM usuarios WHERE id = ?`, [id],);
    await conn.commit();
    return { user: perfilPublico(actualizados[0])};
  } catch (error) {
    await conn.rollback();
throw error;
  } finally { conn.release();}
}


