import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import mysql from 'mysql2/promise';

const conexion = {
    host: '127.0.0.1',
    port: Number(process.env.TEST_DB_PORT || 3306),
    user: process.env.TEST_DB_USER || 'root',
    password: process.env.TEST_DB_PASSWORD || ''
};

const nombreBase = `comercio_online_bd_test_${randomBytes(8).toString('hex')}`;

await test('Base de datos oficial de ChispApp', { timeout: 60000 }, async (t) => {
    let administrador;
    let datos;
    let baseCreada = false;

    try {
        administrador = await mysql.createConnection(conexion);

        await administrador.query(
            `CREATE DATABASE \`${nombreBase}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`
        );
        baseCreada = true;

        datos = await mysql.createConnection({
            ...conexion,
            database: nombreBase,
            multipleStatements: true
        });

        const baseSql = await readFile(
            new URL('../../database/comercio_online.sql', import.meta.url), 'utf8'
        );
        const faseSql = await readFile(
            new URL('../../database/fase_2.sql', import.meta.url), 'utf8'
        );
        const favoritosSql = await readFile(
            new URL('../../database/favoritos.sql', import.meta.url), 'utf8'
        );
        const panelSql = await readFile(
            new URL('../../database/consultas_panel.sql', import.meta.url), 'utf8'
        );

        const cabeceraBase =
            /^CREATE DATABASE IF NOT EXISTS comercio_online\s+CHARACTER SET utf8mb4\s+COLLATE utf8mb4_0900_ai_ci;\s+USE comercio_online;\s*/;

        assert.match(baseSql, cabeceraBase);

        const cabeceraFase = /^--[^\n]*\nUSE comercio_online;\s*/;
        const cabeceraFavoritos = /^--[^\n]*\nUSE comercio_online;\s*/;

        assert.match(faseSql, cabeceraFase);
        assert.match(favoritosSql, cabeceraFavoritos);

        const scripts = [
            baseSql.replace(cabeceraBase, ''),
            faseSql.replace(cabeceraFase, ''),
            favoritosSql.replace(cabeceraFavoritos, '')
        ];

        for (const sql of scripts) {
            assert.doesNotMatch(sql, /\b(?:USE|CREATE\s+DATABASE|DROP\s+DATABASE)\b/i);
            await datos.query(sql);
            await datos.query(sql);
        }

        async function aislada(nombre, probar) {
            await t.test(nombre, async () => {
                await datos.beginTransaction();
                try {
                    await probar();
                } finally {
                    await datos.rollback();
                }
            });
        }

        async function cifras() {
            const [filas] = await datos.query(panelSql);
            assert.equal(filas.length, 1);

            return Object.fromEntries(
                Object.entries(filas[0]).map(
                    ([clave, valor]) => [clave, Number(valor)]
                )
            );
        }

        await aislada('el esquema oficial y favoritos se instalan correctamente', async () => {
            for (const tabla of [
                'reportes',
                'historial_moderacion',
                'notificaciones',
                'mensajes',
                'favoritos'
            ]) {
                const [[fila]] = await datos.query(
                    `SELECT COUNT(*) AS total FROM ${tabla}`
                );
                assert.ok(Number(fila.total) >= 0, tabla);
            }

            const [[estructura]] = await datos.query(
                "SHOW COLUMNS FROM reportes LIKE 'estado'"
            );

            assert.match(estructura.Type, /pendiente/);
            assert.match(estructura.Type, /resuelto/);

            const [[historial]] = await datos.query(
                "SHOW COLUMNS FROM historial_moderacion LIKE 'accion'"
            );

            assert.match(historial.Type, /mantener/);
            assert.match(historial.Type, /retirar/);

            const resultado = await cifras();
            assert.ok(resultado.articulos_publicados >= 0);
            assert.ok(resultado.usuarios_activos >= 0);
        });

        await aislada('un reporte se resuelve y conserva historial y notificacion', async () => {
            const [reporte] = await datos.execute(
                "INSERT INTO reportes (articulo_id, reportante_id, motivo) VALUES (2, 3, ?)",
                ['La descripcion no corresponde.']
            );

            const [[pendiente]] = await datos.execute(
                'SELECT estado FROM reportes WHERE id=?',
                [reporte.insertId]
            );

            assert.equal(pendiente.estado, 'pendiente');

            await datos.execute(
                "UPDATE articulos SET estado_publicacion='removed' WHERE id=2"
            );

            await datos.execute(
                "UPDATE reportes SET estado='resuelto' WHERE id=?",
                [reporte.insertId]
            );

            const [historial] = await datos.execute(
                "INSERT INTO historial_moderacion (articulo_id, moderador_id, accion, nota) VALUES (2, 2, 'retirar', ?)",
                ['Retirado por descripcion incorrecta.']
            );

            await datos.execute(
                'INSERT INTO notificaciones (usuario_id, reporte_id, mensaje) VALUES (1, ?, ?)',
                [reporte.insertId, 'Hemos retirado tu articulo.']
            );

            const [[resultado]] = await datos.execute(
                `SELECT r.estado, h.accion, n.leida
                   FROM reportes r
                   JOIN historial_moderacion h ON h.id = ?
                   JOIN notificaciones n ON n.reporte_id = r.id
                  WHERE r.id = ?`,
                [historial.insertId, reporte.insertId]
            );

            assert.equal(resultado.estado, 'resuelto');
            assert.equal(resultado.accion, 'retirar');
            assert.equal(Number(resultado.leida), 0);
        });

        await aislada('las claves foraneas y campos obligatorios se validan', async () => {
            await assert.rejects(
                datos.execute(
                    "INSERT INTO reportes (articulo_id, reportante_id, motivo) VALUES (999999, 1, 'Prueba')"
                ),
                { code: 'ER_NO_REFERENCED_ROW_2' }
            );

            await assert.rejects(
                datos.execute(
                    "INSERT INTO historial_moderacion (articulo_id, moderador_id, accion) VALUES (999999, 2, 'mantener')"
                ),
                { code: 'ER_NO_REFERENCED_ROW_2' }
            );

            for (const sql of [
                "INSERT INTO notificaciones (usuario_id, mensaje) VALUES (1, '')",
                "INSERT INTO mensajes (articulo_id, comprador_id, vendedor_id, remitente_id, contenido) VALUES (2, 3, 1, 3, '')"
            ]) {
                await assert.rejects(
                    datos.execute(sql),
                    { code: 'ER_CHECK_CONSTRAINT_VIOLATED' }
                );
            }
        });

        await aislada('los mensajes se consultan por articulo y participantes', async () => {
            for (const [comprador, remitente, contenido] of [
                [3, 3, 'Sigue disponible?'],
                [3, 1, 'Si, sigue disponible.'],
                [2, 2, 'Otra conversacion.']
            ]) {
                await datos.execute(
                    'INSERT INTO mensajes (articulo_id, comprador_id, vendedor_id, remitente_id, contenido) VALUES (2, ?, 1, ?, ?)',
                    [comprador, remitente, contenido]
                );
            }

            const [hilo] = await datos.query(
                'SELECT remitente_id, contenido, leido_en FROM mensajes WHERE articulo_id=2 AND comprador_id=3 AND vendedor_id=1 ORDER BY creado_en, id'
            );

            assert.deepEqual(
                hilo.map(fila => Number(fila.remitente_id)),
                [3, 1]
            );

            assert.equal(hilo.length, 2);
            assert.ok(hilo.every(fila => fila.leido_en === null));
        });

        await aislada('las estadisticas cuentan reportes resueltos sin duplicarlos', async () => {
            const antes = await cifras();

            const [reporte] = await datos.execute(
                "INSERT INTO reportes (articulo_id, reportante_id, motivo, estado) VALUES (3, 1, 'Revisado', 'resuelto')"
            );

            for (const accion of ['mantener', 'retirar']) {
                await datos.execute(
                    'INSERT INTO historial_moderacion (articulo_id, moderador_id, accion, nota) VALUES (3, 2, ?, ?)',
                    [accion, `Revision del reporte ${reporte.insertId}`]
                );
            }

            const despues = await cifras();

            assert.equal(
                despues.reportes_gestionados,
                antes.reportes_gestionados + 1
            );
        });

        await aislada('las referencias oficiales protegen los articulos reportados', async () => {
            const [reporte] = await datos.execute(
                "INSERT INTO reportes (articulo_id, reportante_id, motivo) VALUES (2, 3, 'Prueba de conservacion')"
            );

            await assert.rejects(
                datos.execute('DELETE FROM articulos WHERE id=2'),
                { code: 'ER_ROW_IS_REFERENCED_2' }
            );

            const [[fila]] = await datos.execute(
                'SELECT articulo_id FROM reportes WHERE id=?',
                [reporte.insertId]
            );

            assert.equal(Number(fila.articulo_id), 2);
        });

        await aislada('las referencias oficiales protegen los usuarios de los reportes', async () => {
            const [usuario] = await datos.execute(
                "INSERT INTO usuarios (email, password_hash, nombre_usuario, nombre_completo) VALUES ('baja@prueba.local', 'solo-prueba', 'baja_temporal', 'Cuenta temporal')"
            );

            const id = usuario.insertId;

            await datos.execute(
                "INSERT INTO reportes (articulo_id, reportante_id, motivo) VALUES (2, ?, 'Prueba de conservacion')",
                [id]
            );

            await assert.rejects(
                datos.execute('DELETE FROM usuarios WHERE id=?', [id]),
                { code: 'ER_ROW_IS_REFERENCED_2' }
            );

            const [[fila]] = await datos.execute(
                'SELECT COUNT(*) AS total FROM reportes WHERE reportante_id=?',
                [id]
            );

            assert.equal(Number(fila.total), 1);
        });
    } finally {
        if (datos) await datos.end();

        if (administrador) {
            try {
                if (baseCreada) {
                    await administrador.query(
                        `DROP DATABASE \`${nombreBase}\``
                    );
                }
            } finally {
                await administrador.end();
            }
        }
    }
});
