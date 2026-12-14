import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import test from 'node:test';
import mysql from 'mysql2/promise';

// Solo se utiliza MySQL local. No se leen las credenciales DB_* del equipo.
const conexion = {
    host: '127.0.0.1',
    port: Number(process.env.TEST_DB_PORT || 3306),
    user: process.env.TEST_DB_USER || 'root',
    password: process.env.TEST_DB_PASSWORD || ''
};
const nombreBase = `comercio_online_test_${randomBytes(8).toString('hex')}`;

await test('MySQL y API del Sprint 1', { timeout: 30000 }, async (t) => {
    let administrador, baseCreada = false, servidor, pool;
    try {
        administrador = await mysql.createConnection(conexion);
        // Sin IF NOT EXISTS: nunca se reutiliza ni se borra una base anterior.
        await administrador.query(`CREATE DATABASE \`${nombreBase}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);
        baseCreada = true;
        const sql = await readFile(new URL('../../database/comercio_online.sql', import.meta.url), 'utf8');
        const cabecera = /^CREATE DATABASE IF NOT EXISTS comercio_online\s+CHARACTER SET utf8mb4\s+COLLATE utf8mb4_0900_ai_ci;\s+USE comercio_online;\s*/;
        assert.match(sql, cabecera, 'Revisar la cabecera del SQL antes de adaptar la carga de prueba.');
        const semilla = sql.replace(cabecera, '');
        assert.doesNotMatch(semilla, /\b(?:USE|CREATE\s+DATABASE|DROP\s+DATABASE)\b/i);
        const datos = await mysql.createConnection({ ...conexion, database: nombreBase, multipleStatements: true });
        try {
            await datos.query(semilla);
            await datos.query(semilla);
            // Las rutas existentes también deben funcionar con las tablas nuevas instaladas.
            const faseSql = await readFile(new URL('../../database/fase_2.sql', import.meta.url), 'utf8');
            assert.match(faseSql, /^--[^\n]*\nUSE comercio_online;/);
            const ampliacion = faseSql.replace(/^--[^\n]*\nUSE comercio_online;\s*/, '');
            assert.doesNotMatch(ampliacion, /\b(?:USE|CREATE\s+DATABASE|DROP\s+DATABASE)\b/i);
            await datos.query(ampliacion);
            const fase3Sql = await readFile(
    new URL('../../database/fase_3.sql', import.meta.url),
    'utf8'
);
            assert.match(fase3Sql, /^--[^\n]*\nUSE comercio_online;/);
            const ampliacionFase3 = fase3Sql.replace( /^--[^\n]*\nUSE comercio_online;\s*/,'');
            assert.doesNotMatch(ampliacionFase3, /\b(?:USE|CREATE\s+DATABASE|DROP\s+DATABASE)\b/i);
           await datos.query(ampliacionFase3);
        } finally { await datos.end(); }

        Object.assign(process.env, {
            NODE_ENV: 'test', DB_HOST: conexion.host, DB_PORT: String(conexion.port),
            DB_USER: conexion.user, DB_PASSWORD: conexion.password, DB_NAME: nombreBase,
            JWT_SECRET: randomBytes(32).toString('hex'), JWT_EXPIRES_IN: '1h'
        });
        // La aplicación se importa después de configurar la base temporal.
        const { default: app } = await import('../src/app.js');
        ({ pool } = await import('../src/config/db.js'));
        servidor = app.listen(0, '127.0.0.1');
        await once(servidor, 'listening');
        const url = `http://127.0.0.1:${servidor.address().port}/api`;
        async function pedir(ruta, estado = 200, opciones = {}) {
            const respuesta = await fetch(url + ruta, { ...opciones, signal: AbortSignal.timeout(5000) });
            const cuerpo = await respuesta.json();
            assert.equal(respuesta.status, estado, `${ruta}: ${JSON.stringify(cuerpo)}`);
            return cuerpo;
        }
        const enviar = (body) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const sesionesPrueba = new Map();

        await t.test('la semilla se puede cargar dos veces sin duplicar datos', async () => {
            for (const [tabla, cantidad] of [['usuarios', 3], ['roles', 3], ['categorias', 5], ['articulos', 7]]) {
                const [[fila]] = await pool.query(`SELECT COUNT(*) AS total FROM ${tabla}`);
                assert.equal(Number(fila.total), cantidad, tabla);
            }
        });
        await t.test('el borrador de la semilla tiene foto y queda fuera de las rutas públicas', async () => {
            const [[borrador]] = await pool.query("SELECT id, vendedor_id, imagen_url, publicado_en FROM articulos WHERE titulo = 'Bicicleta en borrador' AND estado_publicacion = 'draft'");
            assert.ok(borrador, 'La semilla debe incluir el borrador de prueba.');
            assert.ok(borrador.imagen_url);
            assert.equal(borrador.publicado_en, null);
            for (const filtro of ['', `?ownerId=${borrador.vendedor_id}`, '?q=Bicicleta']) {
                const listado = await pedir(`/articles${filtro}`);
                assert.ok(listado.data.every(articulo => articulo.id !== Number(borrador.id)));
            }
            await pedir(`/articles/${borrador.id}`, 404);
            // Se usa el borrador para no cambiar los seis artículos de la demo.
            try {
                for (const estado of ['draft', 'published', 'in_review', 'removed', 'sold']) {
                    await pool.execute('UPDATE articulos SET estado_publicacion=? WHERE id=?', [estado, borrador.id]);
                    const listado = await pedir(`/articles?ownerId=${borrador.vendedor_id}`);
                    assert.equal(listado.data.some(articulo => articulo.id === Number(borrador.id)), estado === 'published', estado);
                    await pedir(`/articles/${borrador.id}`, estado === 'published' ? 200 : 404);
                }
            } finally {
                await pool.execute("UPDATE articulos SET estado_publicacion='draft' WHERE id=?", [borrador.id]);
            }
        });
        await t.test('listado y ficha respetan el contrato de frontend', async () => {
            await pedir('/health');
            const listado = await pedir('/articles');
            assert.deepEqual(listado.pagination, { page: 1, pageSize: 20, total: 5, totalPages: 1 });
            assert.equal(listado.data.length, 5);
            const campos = ['id', 'ownerId', 'title', 'description', 'price', 'categoryId', 'condition', 'status', 'city', 'lat', 'lng', 'images', 'createdAt'].sort();
            for (const articulo of listado.data) {
                assert.deepEqual(Object.keys(articulo).sort(), campos);
                assert.equal(typeof articulo.price, 'number');
                assert.equal(articulo.status, 'published');
                assert.ok(Array.isArray(articulo.images));
                assert.ok(Number.isFinite(Date.parse(articulo.createdAt)));
                assert.deepEqual((await pedir(`/articles/${articulo.id}`)).article, articulo);
            }
        });
        await t.test('los filtros funcionan por separado y combinados', async () => {
            const todos = (await pedir('/articles')).data;

            const [[categoriaElectronica]] = await pool.query(
                "SELECT id FROM categorias WHERE slug = 'electronica'"
            );

            assert.ok(categoriaElectronica, 'Debe existir la categoria Electronica.');

            const casos = [
                {
                    filtro: 'city=Bilbao',
                    esperados: todos.filter(a => a.city?.toLowerCase().includes('bilbao'))
                },
                {
                    filtro: `categoryId=${categoriaElectronica.id}`,
                    esperados: todos.filter(a => a.categoryId === Number(categoriaElectronica.id))
                },
                {
                    filtro: 'q=Cámara',
                    esperados: todos.filter(a => (a.title.toLowerCase().includes('cámara') || a.description?.toLowerCase().includes('cámara')))
                },
                {
                    filtro: 'maxPrice=20',
                    esperados: todos.filter(a => a.price <= 20)
                },
                {
                    filtro: 'minPrice=40',
                    esperados: todos.filter(a => a.price >= 40)
                },
                {
                    filtro: 'condition=fair',
                    esperados: todos.filter(a => a.condition === 'fair')
                },
                {
                    filtro: `city=Bilbao&categoryId=${categoriaElectronica.id}&minPrice=50&maxPrice=90`,
                    esperados: todos.filter(a =>
                        a.city?.toLowerCase().includes('bilbao') &&
                        a.categoryId === Number(categoriaElectronica.id) &&
                        a.price >= 50 &&
                        a.price <= 90
                    )
                },
                {
                    filtro: `q=${encodeURIComponent("' OR 1=1 --")}`,
                    esperados: []
                }
            ];

            for (const { filtro, esperados } of casos) {
                const listado = await pedir(`/articles?${filtro}`);

                const idsActuales = listado.data.map(a => Number(a.id)).sort((a, b) => a - b);
                const idsEsperados = esperados.map(a => Number(a.id)).sort((a, b) => a - b);

                assert.deepEqual(idsActuales, idsEsperados, `Filtro: ${filtro}`);
                assert.equal(listado.pagination.total, idsEsperados.length);
            }
        });

await t.test('el perfil puede pedir solo los artículos publicados de su vendedor', async () => {
            const todos = (await pedir('/articles')).data;
            for (const vendedor of [1, 2, 3]) {
                const esperados = todos.filter(a => a.ownerId === vendedor);
                const listado = await pedir(`/articles?ownerId=${vendedor}`);
                assert.ok(esperados.length > 0);
                assert.deepEqual(listado.data, esperados);
                assert.equal(listado.pagination.total, esperados.length);
            }
            const vacio = await pedir('/articles?ownerId=999999');
            assert.deepEqual(vacio.data, []);
            assert.equal(vacio.pagination.total, 0);
            assert.equal(vacio.pagination.totalPages, 0);
            for (const id of ['0', '-1', 'abc', '1.5', '9007199254740992']) {
                assert.equal((await pedir(`/articles?ownerId=${id}`, 400)).error.code, 'VALIDATION_ERROR');
            }
            const muestra = todos.find(a => a.ownerId === 1);
            const combinado = await pedir(`/articles?ownerId=1&categoryId=${muestra.categoryId}&maxPrice=${muestra.price}`);
            assert.deepEqual(combinado.data, todos.filter(a => a.ownerId === 1 && a.categoryId === muestra.categoryId && a.price <= muestra.price));
            const primera = await pedir('/articles?ownerId=1&pageSize=1');
            const segunda = await pedir('/articles?ownerId=1&pageSize=1&page=2');
            assert.equal(primera.data.length, 1);
            assert.equal(segunda.data.length, 1);
            assert.notEqual(primera.data[0].id, segunda.data[0].id);
            assert.ok([...primera.data, ...segunda.data].every(a => a.ownerId === 1));
            await pool.execute("UPDATE articulos SET estado_publicacion='draft' WHERE id=?", [muestra.id]);
            try {
                const listado = await pedir('/articles?ownerId=1');
                assert.deepEqual(listado.data, todos.filter(a => a.ownerId === 1 && a.id !== muestra.id));
                assert.equal(listado.pagination.total, todos.filter(a => a.ownerId === 1).length - 1);
            } finally {
                await pool.execute("UPDATE articulos SET estado_publicacion='published' WHERE id=?", [muestra.id]);
            }
        });
        await t.test('paginación y orden por precio', async () => {
            const primera = await pedir('/articles?pageSize=2');
            const segunda = await pedir('/articles?pageSize=2&page=2');
            assert.deepEqual(primera.pagination, { page: 1, pageSize: 2, total: 5, totalPages: 3 });
            assert.equal(primera.data.length, 2);
            assert.equal(segunda.data.length, 2);
            assert.ok(primera.data.every(a => segunda.data.every(b => a.id !== b.id)));
            for (const orden of ['price_asc', 'price_desc']) {
                const precios = (await pedir(`/articles?sort=${orden}`)).data.map(a => a.price);
                assert.deepEqual(precios, [...precios].sort((a, b) => orden === 'price_asc' ? a - b : b - a));
            }
        });
        await t.test('categorías activas y perfiles sin datos privados', async () => {
            const categorias = await pedir('/categories');
            assert.equal(categorias.length, 5);
            const [[categoriaElectronica]] = await pool.query("SELECT id FROM categorias WHERE slug = 'electronica'");
            assert.ok(categoriaElectronica, 'Debe existir la categoría Electrónica.');

            const [articulosElectronica] = await pool.execute(`SELECT id FROM articulos WHERE categoria_id = ? AND estado_publicacion = 'published' ORDER BY id`, [categoriaElectronica.id]);
            const idsElectrionica = articulosElectronica.map((articulo) => Number(articulo.id));
            for (const categoria of categorias) {
                assert.deepEqual(Object.keys(categoria).sort(), ['id', 'name', 'slug', 'parentId', 'isActive'].sort());
                assert.equal(categoria.isActive, true);
            }
            assert.equal((await pedir('/categories/1')).category.name, 'Electrónica');
            for (const id of [1, 2, 3]) {
                const { user } = await pedir(`/users/${id}`);
                assert.deepEqual(Object.keys(user).sort(), ['id', 'username', 'name', 'city', 'avatarUrl', 'bio', 'ratingAverage', 'ratingCount'].sort());
                assert.equal(user.ratingCount, 0);
            }
        });
        await t.test('identificadores y filtros incorrectos devuelven 400', async () => {
            for (const ruta of ['/articles/abc', '/categories/0', '/users/-1', '/articles?page=0', '/articles?pageSize=101', '/articles?sort=incorrecto', '/articles?condition=incorrecto', '/articles?minPrice=30&maxPrice=20', '/articles?categoryId=abc', '/articles?minPrice=-1']) {
                assert.equal((await pedir(ruta, 400)).error.code, 'VALIDATION_ERROR');
            }
            for (const ruta of ['/articles/999999', '/categories/999999', '/users/999999']) await pedir(ruta, 404);
        });
        await t.test('login y sesión de las tres cuentas de prueba', async () => {
            for (const [email, password, rol] of [
                ['lucia@correo.com', 'Usuario2026!', 'user'],
                ['andres@correo.com', 'Moderador2026!', 'moderator'],
                ['nora@correo.com', 'Admin2026!', 'admin']
            ]) {
                const acceso = await pedir('/auth/login', 200, enviar({ email, password }));
                sesionesPrueba.set(rol, acceso);
                assert.ok(acceso.accessToken);
                assert.equal(acceso.user.role, rol);
                const sesion = await pedir('/auth/me', 200, { headers: { Authorization: `Bearer ${acceso.accessToken}` } });
                assert.equal(sesion.user.id, acceso.user.id);
                assert.equal(sesion.user.role, rol);
            }
            await pedir('/auth/login', 401, enviar({ email: 'lucia@correo.com', password: 'Incorrecta2026!' }));
            await pedir('/auth/me', 401);
            await pedir('/auth/me', 401, { headers: { Authorization: 'Bearer invalido' } });
            await pedir('/auth/login', 400, enviar({ email: 'incorrecto', password: 'x' }));
        });
        await t.test('nadie puede reportar su propio artículo', async () => {
            const dueno = sesionesPrueba.get('admin');
            const [[articulo]] = await pool.execute(
                "SELECT id FROM articulos WHERE vendedor_id = ? AND estado_publicacion = 'published' ORDER BY id LIMIT 1",
                [dueno.user.id]
            );
            const rechazo = await pedir('/reports', 400, {
                ...enviar({ targetId: Number(articulo.id), reason: 'Prueba' }),
                headers: { Authorization: `Bearer ${dueno.accessToken}`, 'Content-Type': 'application/json' }
            });
            assert.equal(rechazo.error.code, 'OWN_ARTICLE');
            await pedir(`/articles/${articulo.id}`);
        });
            await t.test('solo el comprador de un artículo vendido puede valorarlo', async () => {
                const [[article]] = await pool.query(`SELECT a.id, a.vendedor_id FROM articulos a JOIN usuarios seller ON seller.id = a.vendedor_id WHERE a.titulo = 'Lámpara de mesa'
            AND seller.email = 'andres@correo.com' AND a.estado_publicacion = 'published' LIMIT 1`);
                 const [[buyer]] = await pool.query(`SELECT id FROM usuarios WHERE email = 'lucia@correo.com' LIMIT 1`);
                assert.ok(article, 'Debe existir la lámpara publicada de Andrés.');
                assert.ok(buyer, 'Debe existir la cuenta de Lucía.');

                const articleId = Number(article.id);
                const sellerId = Number(article.vendedor_id);
                const buyerId = Number(buyer.id);
                const [mensaje] = await pool.execute(`INSERT INTO mensajes (articulo_id, comprador_id, vendedor_id, remitente_id, contenido) VALUES (?, ?, ?, ?, ?)`,
        [articleId, buyerId, sellerId, buyerId, 'Mensaje de prueba para la venta.']);
    try {
        const sellerToken = sesionesPrueba.get('moderator').accessToken;
        const buyerToken = sesionesPrueba.get('user').accessToken;
        const otherToken = sesionesPrueba.get('admin').accessToken;
        const venta = await fetch(`${url}/articles/${articleId}/sold`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${sellerToken}`
            },
            body: JSON.stringify({ buyerId })
        });
        assert.equal(venta.status, 200);
        const compradorNoAutorizado = await fetch(`${url}/articles/${articleId}/ratings`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${otherToken}`
                },
                body: JSON.stringify({ score: 5 })
            }
        );
        assert.equal(compradorNoAutorizado.status, 403);
        const puntuacionInvalida = await pedir(`/articles/${articleId}/ratings`,
            400,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${buyerToken}`
                },
                body: JSON.stringify({ score: 6 })
            }
        );
        assert.equal(puntuacionInvalida.error.code, 'VALIDATION_ERROR');
        await pedir(`/articles/${articleId}/ratings`, 201, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${buyerToken}`
            },
            body: JSON.stringify({ score: 5 })
        });
        await pedir(`/articles/${articleId}/ratings`, 409, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${buyerToken}`
            },
            body: JSON.stringify({ score: 4 })
        });
        const perfil = await pedir(`/users/${sellerId}`);
        assert.equal(perfil.user.ratingAverage, 5);
        assert.equal(perfil.user.ratingCount, 1);
    } finally {
        await pool.execute('DELETE FROM valoraciones WHERE articulo_id = ? AND comprador_id = ?',
            [articleId, buyerId]
        );
        await pool.execute('DELETE FROM mensajes WHERE id = ?',
            [mensaje.insertId]
        );

        await pool.execute(`UPDATE articulos SET estado_publicacion = 'published', comprador_id = NULL WHERE id = ?`, [articleId]);
    }
});
        await t.test('mis artículos requiere sesión y devuelve solo los del usuario, incluidos borradores', async () => {
            await pedir('/articles/mine', 401);
            const acceso = await pedir('/auth/login', 200, enviar({ email: 'lucia@correo.com', password: 'Usuario2026!' }));
            const opciones = { headers: { Authorization: `Bearer ${acceso.accessToken}` } };
            const [propios] = await pool.execute('SELECT id, estado_publicacion FROM articulos WHERE vendedor_id = ? ORDER BY id', [acceso.user.id]);
            assert.ok(propios.length > 0);
            const articuloPrueba = propios[0];
            await pool.execute("UPDATE articulos SET estado_publicacion='draft' WHERE id=?", [articuloPrueba.id]);
            try {
                const listado = await pedir('/articles/mine', 200, opciones);
                assert.deepEqual(listado.pagination, {
                    page: 1, pageSize: 20, total: propios.length, totalPages: Math.ceil(propios.length / 20)
                });
                assert.deepEqual(listado.data.map(a => a.id).sort((a, b) => a - b), propios.map(a => a.id));
                assert.ok(listado.data.every(a => a.ownerId === acceso.user.id));
                assert.ok(listado.data.some(a => a.status === 'draft'));
                assert.equal((await pedir('/articles/mine?pageSize=1', 200, opciones)).data.length, 1);
            } finally {
                await pool.execute('UPDATE articulos SET estado_publicacion=? WHERE id=?', [articuloPrueba.estado_publicacion, articuloPrueba.id]);
            }
        });
        await t.test('comprador y vendedor comparten el hilo y un tercero no puede leerlo', async () => {
            const comprador = sesionesPrueba.get('user');
            const vendedor = sesionesPrueba.get('moderator');
            const tercero = sesionesPrueba.get('admin');
            const [[articulo]] = await pool.execute(
                "SELECT id, titulo FROM articulos WHERE vendedor_id = ? AND estado_publicacion = 'published' ORDER BY id LIMIT 1",
                [vendedor.user.id]
            );
            assert.ok(articulo, 'El vendedor debe tener un artículo publicado para iniciar el hilo.');
            const articleId = Number(articulo.id);
            const autenticar = (sesion) => ({
                headers: { Authorization: `Bearer ${sesion.accessToken}` }
            });

            await pedir(`/articles/${articleId}/messages`, 401);
            await pedir(`/articles/${articleId}/messages`, 400, autenticar(vendedor));
            assert.deepEqual(await pedir(`/articles/${articleId}/messages`, 200, autenticar(comprador)), { data: [] });

            const avisosAnteriores = await pedir('/notifications', 200, autenticar(vendedor));
            const idsAvisosAnteriores = new Set(avisosAnteriores.data.map(aviso => aviso.id));
            const primerEnvio = await pedir(`/articles/${articleId}/messages`, 201, {
                ...enviar({ content: '  Hola, ¿sigue disponible?  ' }),
                headers: {
                    ...autenticar(comprador).headers,
                    'Content-Type': 'application/json'
                }
            });
            assert.deepEqual(Object.keys(primerEnvio.message).sort(), [
                'id', 'senderId', 'senderName', 'content', 'createdAt'
            ].sort());
            assert.equal(primerEnvio.message.senderId, comprador.user.id);
            assert.equal(primerEnvio.message.senderName, comprador.user.name);
            assert.equal(primerEnvio.message.content, 'Hola, ¿sigue disponible?');
            assert.equal('email' in primerEnvio.message, false);
            assert.equal('phone' in primerEnvio.message, false);
            const avisoAlVendedor = `${comprador.user.name} te ha escrito sobre «${articulo.titulo}».`;
            const avisosVendedor = await pedir('/notifications', 200, autenticar(vendedor));
            assert.equal(avisosVendedor.data.length, avisosAnteriores.data.length + 1);
            const avisosNuevos = avisosVendedor.data.filter(aviso => !idsAvisosAnteriores.has(aviso.id));
            assert.equal(avisosNuevos.length, 1);
            assert.equal(avisosNuevos[0].message, avisoAlVendedor);
            assert.equal(avisosNuevos[0].read, false);
            assert.ok(avisosAnteriores.data.every(anterior =>
                avisosVendedor.data.some(actual => actual.id === anterior.id)
            ));
            assert.deepEqual(await pedir('/notifications', 200, autenticar(comprador)), { data: [] });
            assert.deepEqual(await pedir('/notifications', 200, autenticar(tercero)), { data: [] });

            const hiloVendedor = await pedir(
                `/articles/${articleId}/messages?buyerId=${comprador.user.id}`,
                200,
                autenticar(vendedor)
            );
            assert.equal(hiloVendedor.data.length, 1);
            assert.equal(hiloVendedor.data[0].id, primerEnvio.message.id);
            await pedir(
                `/articles/${articleId}/messages?buyerId=${tercero.user.id}`,
                403,
                autenticar(comprador)
            );
            const hiloPropioTercero = await pedir(
                `/articles/${articleId}/messages`,
                200,
                autenticar(tercero)
            );
            assert.deepEqual(hiloPropioTercero.data, []);

            const respuestaVendedor = await pedir(
                `/articles/${articleId}/messages?buyerId=${comprador.user.id}`,
                201,
                {
                    ...enviar({ content: 'Sí, todavía está disponible.' }),
                    headers: {
                        ...autenticar(vendedor).headers,
                        'Content-Type': 'application/json'
                    }
                }
            );
            assert.equal(respuestaVendedor.message.senderId, vendedor.user.id);
            const avisosComprador = await pedir('/notifications', 200, autenticar(comprador));
            assert.equal(avisosComprador.data.length, 1);
            assert.equal(
                avisosComprador.data[0].message,
                `${vendedor.user.name} te ha escrito sobre «${articulo.titulo}».`
            );
            assert.equal((await pedir('/notifications', 200, autenticar(vendedor))).data.length, avisosAnteriores.data.length + 1);

            const hiloComprador = await pedir(`/articles/${articleId}/messages`, 200, autenticar(comprador));
            assert.equal(hiloComprador.data.length, 2);
            assert.deepEqual(
                hiloComprador.data.map((mensaje) => mensaje.senderId),
                [comprador.user.id, vendedor.user.id]
            );
            await pedir(
                `/articles/${articleId}/messages?buyerId=${comprador.user.id}`,
                403,
                autenticar(tercero)
            );
        });
        await t.test('las estadísticas solo las ve un administrador activo con su rol actual', async () => {
            await pedir('/admin/stats', 401);
            await pedir('/admin/stats', 401, { headers: { Authorization: 'Bearer invalido' } });
            const opciones = rol => ({ headers: { Authorization: `Bearer ${sesionesPrueba.get(rol).accessToken}` } });
            for (const rol of ['user', 'moderator']) {
                assert.equal((await pedir('/admin/stats', 403, opciones(rol))).error.code, 'FORBIDDEN');
            }
            assert.deepEqual(await pedir('/admin/stats', 200, opciones('admin')), {
                stats: { publishedArticles: 5, activeUsers: 3, handledReports: 0, soldArticles: 0 }
            });
            const id = sesionesPrueba.get('admin').user.id;
            await pool.execute("UPDATE usuarios SET estado='bloqueado' WHERE id=?", [id]);
            try { await pedir('/admin/stats', 401, opciones('admin')); }
            finally { await pool.execute("UPDATE usuarios SET estado='activo' WHERE id=?", [id]); }
            const [[rol]] = await pool.query("SELECT id FROM roles WHERE nombre='administrador'");
            await pool.execute('DELETE FROM usuario_roles WHERE usuario_id=? AND rol_id=?', [id, rol.id]);
            try { await pedir('/admin/stats', 403, opciones('admin')); }
            finally { await pool.execute('INSERT INTO usuario_roles (usuario_id, rol_id) VALUES (?, ?)', [id, rol.id]); }
        });
        await t.test('registro asigna el rol usuario y rechaza duplicados', async () => {
            const nuevaCuenta = { email: 'prueba@correo.com', username: 'prueba_local', password: 'Prueba2026!', name: 'Cuenta de prueba' };
            const registro = await pedir('/auth/register', 201, enviar(nuevaCuenta));
            assert.equal(registro.user.role, 'user');
            assert.ok(registro.accessToken);
            const acceso = await pedir('/auth/login', 200, enviar(nuevaCuenta));
            assert.equal(acceso.user.id, registro.user.id);
            await pedir('/auth/register', 409, enviar(nuevaCuenta));
              assert.equal(acceso.user.id, registro.user.id);
            const cambiosPerfil = {username: 'prueba_local_actualizada',bio: 'Biografía de prueba',city: 'Bilbao',avatarUrl: 'https://example.com/perfil.jpg',
    };
            const actualizado = await pedir('/users/me', 200, {method: 'PATCH', headers: { 'Content-Type': 'application/json',Authorization: `Bearer ${registro.accessToken}`,},
        body: JSON.stringify(cambiosPerfil),
    });
           assert.equal(actualizado.user.username, cambiosPerfil.username);
           assert.equal(actualizado.user.bio, cambiosPerfil.bio);
           assert.equal(actualizado.user.city, cambiosPerfil.city);
           assert.equal(actualizado.user.avatarUrl, cambiosPerfil.avatarUrl);

           const perfil = await pedir(`/users/${registro.user.id}`);
           assert.equal(perfil.user.username, cambiosPerfil.username);
           assert.equal(perfil.user.bio, cambiosPerfil.bio);
           assert.equal(perfil.user.city, cambiosPerfil.city);
           assert.equal(perfil.user.avatarUrl, cambiosPerfil.avatarUrl);

        await pedir('/auth/register', 409, enviar(nuevaCuenta));
        });
        await t.test('artículos no publicados y recursos inactivos quedan ocultos', async () => {
            const totalAntes = (await pedir('/articles')).pagination.total;
            const [[articuloPublicado]] = await pool.query( `SELECT id FROM articulos WHERE estado_publicacion = 'published' ORDER BY id LIMIT 1`);
            assert.ok(articuloPublicado, 'Debe haber al menos un articulo publicado.');
            const idArticulo = Number(articuloPublicado.id);
            try { await pool.execute( "UPDATE articulos SET estado_publicacion='draft' WHERE id=?", [idArticulo]);
            assert.equal((await pedir('/articles')).pagination.total, totalAntes - 1);
            await pedir(`/articles/${idArticulo}`, 404);
            } finally { await pool.execute("UPDATE articulos SET estado_publicacion='published' WHERE id=?", [idArticulo]); }
            const accesoAntesBloqueo = await pedir('/auth/login', 200, enviar({ email: 'lucia@correo.com', password: 'Usuario2026!' }));
            assert.ok(accesoAntesBloqueo.accessToken);
            await pool.execute('UPDATE categorias SET activa=FALSE WHERE id=1');
            assert.equal((await pedir('/categories')).length, 4);
            await pedir('/categories/1', 404);
            await pool.execute("UPDATE usuarios SET estado='bloqueado' WHERE id=1");
            await pedir('/users/1', 404);
            await pedir('/auth/me', 401, { headers: { Authorization: `Bearer ${accesoAntesBloqueo.accessToken}` } });
            const rechazo = await pedir('/auth/login', 403, enviar({ email: 'lucia@correo.com', password: 'Usuario2026!' }));
            assert.equal(rechazo.error.code, 'ACCOUNT_BLOCKED');
            assert.equal(rechazo.accessToken, undefined);
        });
        await t.test('la imagen principal llega como lista de imágenes', async () => {
          const [[articuloPublicado]] = await pool.query( `SELECT id FROM articulos WHERE estado_publicacion = 'published' ORDER BY id LIMIT 1`);
          assert.ok(articuloPublicado, 'Debe haber al menos un articulo publicado.');
          const idArticulo = Number(articuloPublicado.id);
          const imagenPrueba = 'https://example.com/prueba.jpg';
          await pool.execute('UPDATE articulos SET imagen_url = ? WHERE id = ?', [imagenPrueba, idArticulo]);
          const respuesta = await pedir(`/articles/${idArticulo}`);
          assert.deepEqual(respuesta.article.images, [
            {
              id: idArticulo,
              url: imagenPrueba,
              sortOrder: 0
            }
          ]);
        });
    } finally {
        if (servidor) await new Promise((resolve, reject) => servidor.close(error => error ? reject(error) : resolve()));
        if (pool) await pool.end();
        if (administrador) {
            try { if (baseCreada) await administrador.query(`DROP DATABASE \`${nombreBase}\``); }
            finally { await administrador.end(); }
        }
    }
});
