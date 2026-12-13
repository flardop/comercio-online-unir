import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import mysql from 'mysql2/promise';

// Base temporal local: no usa ni modifica la base configurada por los compañeros.
const conexion = {
    host: '127.0.0.1',
    port: Number(process.env.TEST_DB_PORT || 3307),
    user: process.env.TEST_DB_USER || 'root',
    password: process.env.TEST_DB_PASSWORD || ''
};
const nombreBase = `comercio_online_bd_test_${randomBytes(8).toString('hex')}`;

await test('Base de datos de la fase 2', { timeout: 30000 }, async (t) => {
    let administrador, datos, baseCreada = false;
    try {
        administrador = await mysql.createConnection(conexion);
        await administrador.query(`CREATE DATABASE \`${nombreBase}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);
        baseCreada = true;
        datos = await mysql.createConnection({ ...conexion, database: nombreBase, multipleStatements: true });
        const baseSql = await readFile(new URL('../../database/comercio_online.sql', import.meta.url), 'utf8');
        const faseSql = await readFile(new URL('../../database/fase_2.sql', import.meta.url), 'utf8');
        const panelSql = await readFile(new URL('../../database/consultas_panel.sql', import.meta.url), 'utf8');
        const cabecera = /^CREATE DATABASE IF NOT EXISTS comercio_online\s+CHARACTER SET utf8mb4\s+COLLATE utf8mb4_0900_ai_ci;\s+USE comercio_online;\s*/;
        assert.match(baseSql, cabecera);
        assert.match(faseSql, /^--[^\n]*\nUSE comercio_online;/);
        const semilla = baseSql.replace(cabecera, '');
        const ampliacion = faseSql.replace(/^--[^\n]*\nUSE comercio_online;\s*/, '');
        for (const sql of [semilla, ampliacion]) {
            assert.doesNotMatch(sql, /\b(?:USE|CREATE\s+DATABASE|DROP\s+DATABASE)\b/i);
            await datos.query(sql);
            await datos.query(sql);
        }
        async function aislada(nombre, probar) {
            await t.test(nombre, async () => {
                await datos.beginTransaction();
                try { await probar(); }
                finally { await datos.rollback(); }
            });
        }
        async function cifras() {
            const [filas] = await datos.query(panelSql);
            assert.equal(filas.length, 1);
            return Object.fromEntries(Object.entries(filas[0]).map(([clave, valor]) => [clave, Number(valor)]));
        }
        await aislada('la ampliación se puede aplicar dos veces sin tocar la demo', async () => {
            for (const tabla of ['reportes', 'historial_moderacion', 'notificaciones', 'mensajes']) {
                const [[fila]] = await datos.query(`SELECT COUNT(*) AS total FROM ${tabla}`);
                assert.equal(Number(fila.total), 0, tabla);
            }
            assert.deepEqual(await cifras(), { articulos_publicados: 6, usuarios_activos: 3, reportes_gestionados: 0, articulos_vendidos: 0 });
        });
        await aislada('un reporte permite guardar la decisión, el historial y la notificación', async () => {
            const [reporte] = await datos.execute('INSERT INTO reportes (articulo_id, reportante_id, motivo) VALUES (2, 3, ?)', ['La descripción no corresponde.']);
            await datos.execute("UPDATE articulos SET estado_publicacion='in_review' WHERE id=2");
            const [[pendiente]] = await datos.query('SELECT estado FROM reportes WHERE id=?', [reporte.insertId]);
            assert.equal(pendiente.estado, 'pending');
            await datos.execute("UPDATE articulos SET estado_publicacion='removed' WHERE id=2");
            await datos.execute("UPDATE reportes SET estado='resolved', resuelto_en=NOW() WHERE id=?", [reporte.insertId]);
            await datos.execute("INSERT INTO historial_moderacion (reporte_id, moderador_id, decision, motivo) VALUES (?, 2, 'removed', ?)", [reporte.insertId, 'Retirado por descripción incorrecta.']);
            await datos.execute('INSERT INTO notificaciones (usuario_id, reporte_id, mensaje) VALUES (1, ?, ?)', [reporte.insertId, 'Hemos retirado tu artículo por descripción incorrecta.']);
            const [[resultado]] = await datos.query('SELECT r.estado, h.decision, n.leida FROM reportes r JOIN historial_moderacion h ON h.reporte_id=r.id JOIN notificaciones n ON n.reporte_id=r.id WHERE r.id=?', [reporte.insertId]);
            assert.equal(resultado.estado, 'resolved');
            assert.equal(resultado.decision, 'removed');
            assert.equal(Number(resultado.leida), 0);
        });
        await aislada('las referencias inválidas y los textos vacíos se rechazan', async () => {
            await assert.rejects(datos.execute("INSERT INTO reportes (articulo_id, reportante_id, motivo) VALUES (999999, 1, 'Prueba')"), { code: 'ER_NO_REFERENCED_ROW_2' });
            for (const sql of [
                "INSERT INTO reportes (articulo_id, reportante_id, motivo) VALUES (2, 3, '   ')",
                "INSERT INTO historial_moderacion (moderador_id, decision, motivo) VALUES (2, 'published', '')",
                "INSERT INTO notificaciones (usuario_id, mensaje) VALUES (1, '')",
                "INSERT INTO mensajes (articulo_id, comprador_id, vendedor_id, remitente_id, contenido) VALUES (2, 3, 1, 3, '')"
            ]) await assert.rejects(datos.execute(sql), { code: 'ER_CHECK_CONSTRAINT_VIOLATED' });
        });
        await aislada('los mensajes se pueden consultar por artículo y pareja de participantes', async () => {
            for (const [comprador, remitente, contenido] of [[3, 3, '¿Sigue disponible?'], [3, 1, 'Sí, sigue disponible.'], [2, 2, 'Otra conversación.']]) {
                await datos.execute('INSERT INTO mensajes (articulo_id, comprador_id, vendedor_id, remitente_id, contenido) VALUES (2, ?, 1, ?, ?)', [comprador, remitente, contenido]);
            }
            const [hilo] = await datos.query('SELECT remitente_id, contenido, leido_en FROM mensajes WHERE articulo_id=2 AND comprador_id=3 AND vendedor_id=1 ORDER BY creado_en, id');
            assert.deepEqual(hilo.map(fila => Number(fila.remitente_id)), [3, 1]);
            assert.deepEqual(hilo.map(fila => fila.contenido), ['¿Sigue disponible?', 'Sí, sigue disponible.']);
            assert.ok(hilo.every(fila => fila.leido_en === null));
        });
        await aislada('las cuatro cifras cuentan estados y no duplican reportes con varias acciones', async () => {
            await datos.execute("UPDATE articulos SET estado_publicacion='sold' WHERE id=2");
            await datos.execute("UPDATE usuarios SET estado='bloqueado' WHERE id=3");
            const [reporte] = await datos.execute("INSERT INTO reportes (articulo_id, reportante_id, motivo, estado, resuelto_en) VALUES (3, 1, 'Revisado', 'resolved', NOW())");
            await datos.execute("INSERT INTO reportes (articulo_id, reportante_id, motivo) VALUES (4, 1, 'Pendiente')");
            for (const decision of ['published', 'removed']) {
                await datos.execute('INSERT INTO historial_moderacion (reporte_id, moderador_id, decision, motivo) VALUES (?, 2, ?, ?)', [reporte.insertId, decision, 'Revisión de prueba.']);
            }
            assert.deepEqual(await cifras(), { articulos_publicados: 5, usuarios_activos: 2, reportes_gestionados: 1, articulos_vendidos: 1 });
        });
        await aislada('eliminar un artículo no bloquea la API ni borra reportes, historial y mensajes', async () => {
            const [reporte] = await datos.execute("INSERT INTO reportes (articulo_id, reportante_id, motivo) VALUES (2, 3, 'Prueba de baja')");
            await datos.execute("INSERT INTO historial_moderacion (reporte_id, moderador_id, decision, motivo) VALUES (?, 2, 'published', 'Revisado')", [reporte.insertId]);
            await datos.execute("INSERT INTO mensajes (articulo_id, comprador_id, vendedor_id, remitente_id, contenido) VALUES (2, 3, 1, 3, 'Consulta de prueba')");
            await datos.execute('DELETE FROM articulos WHERE id=2');
            const [[r]] = await datos.query('SELECT articulo_id FROM reportes WHERE id=?', [reporte.insertId]);
            const [[m]] = await datos.query('SELECT articulo_id, contenido FROM mensajes');
            const [[h]] = await datos.query('SELECT COUNT(*) AS total FROM historial_moderacion WHERE reporte_id=?', [reporte.insertId]);
            assert.equal(r.articulo_id, null);
            assert.equal(m.articulo_id, null);
            assert.equal(m.contenido, 'Consulta de prueba');
            assert.equal(Number(h.total), 1);
        });
        await aislada('la baja de un participante conserva los registros sin bloquear la eliminación', async () => {
            const [usuario] = await datos.execute("INSERT INTO usuarios (email, password_hash, nombre_usuario, nombre_completo) VALUES ('baja@prueba.local', 'solo-prueba', 'baja_temporal', 'Cuenta temporal')");
            const id = usuario.insertId;
            const [reporte] = await datos.execute("INSERT INTO reportes (articulo_id, reportante_id, motivo) VALUES (2, ?, 'Prueba de conservación')", [id]);
            await datos.execute("INSERT INTO historial_moderacion (reporte_id, moderador_id, decision, motivo) VALUES (?, ?, 'published', 'Revisado')", [reporte.insertId, id]);
            await datos.execute("INSERT INTO notificaciones (usuario_id, reporte_id, mensaje) VALUES (?, ?, 'Resultado de la revisión')", [id, reporte.insertId]);
            await datos.execute("INSERT INTO mensajes (articulo_id, comprador_id, vendedor_id, remitente_id, contenido) VALUES (2, ?, 1, ?, 'Consulta')", [id, id]);
            await datos.execute('DELETE FROM usuarios WHERE id=?', [id]);
            for (const [tabla, campo] of [['reportes', 'reportante_id'], ['historial_moderacion', 'moderador_id'], ['notificaciones', 'usuario_id'], ['mensajes', 'comprador_id'], ['mensajes', 'remitente_id']]) {
                const [[fila]] = await datos.query(`SELECT ${campo} AS referencia FROM ${tabla}`);
                assert.equal(fila.referencia, null, `${tabla}.${campo}`);
            }
        });
    } finally {
        if (datos) await datos.end();
        if (administrador) {
            try { if (baseCreada) await administrador.query(`DROP DATABASE \`${nombreBase}\``); }
            finally { await administrador.end(); }
        }
    }
});
