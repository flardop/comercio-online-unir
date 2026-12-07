-- Aplicar primero comercio_online.sql y fase_2.sql.
-- Un reporte gestionado es un reporte resolved; varias acciones no lo cuentan varias veces.
-- Usuario activo significa cuenta con estado activo, no una conexión en tiempo real.
SELECT
  (SELECT COUNT(*) FROM articulos WHERE estado_publicacion = 'published') AS articulos_publicados,
  (SELECT COUNT(*) FROM usuarios WHERE estado = 'activo') AS usuarios_activos,
  (SELECT COUNT(*) FROM reportes WHERE estado = 'resolved') AS reportes_gestionados,
  (SELECT COUNT(*) FROM articulos WHERE estado_publicacion = 'sold') AS articulos_vendidos;
