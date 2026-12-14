-- Ejecutar después de comercio_online.sql. No cambia las tablas ni los datos existentes.
USE comercio_online;



CREATE TABLE IF NOT EXISTS notificaciones (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id BIGINT UNSIGNED NULL,
  reporte_id BIGINT UNSIGNED NULL,
  mensaje TEXT NOT NULL,
  leida BOOLEAN NOT NULL DEFAULT FALSE,
  creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notificaciones_usuario FOREIGN KEY (usuario_id)
    REFERENCES usuarios(id) ON DELETE SET NULL,
  CONSTRAINT fk_notificaciones_reporte FOREIGN KEY (reporte_id)
    REFERENCES reportes(id) ON DELETE SET NULL,
  CONSTRAINT chk_notificaciones_mensaje CHECK (CHAR_LENGTH(TRIM(mensaje)) > 0),
  INDEX idx_notificaciones_usuario (usuario_id, leida, creado_en)
) ENGINE=InnoDB;

-- Cada hilo se identifica por articulo_id, comprador_id y vendedor_id.
-- La API debe comprobar el propietario real del artículo y los permisos de lectura.
-- La API valida que los participantes sean distintos y el remitente sea uno de ellos.
-- No se guarda su email ni teléfono.
CREATE TABLE IF NOT EXISTS mensajes (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  articulo_id BIGINT UNSIGNED NULL,
  comprador_id BIGINT UNSIGNED NULL,
  vendedor_id BIGINT UNSIGNED NULL,
  remitente_id BIGINT UNSIGNED NULL,
  contenido TEXT NOT NULL,
  creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  leido_en DATETIME NULL,
  CONSTRAINT fk_mensajes_articulo FOREIGN KEY (articulo_id)
    REFERENCES articulos(id) ON DELETE SET NULL,
  CONSTRAINT fk_mensajes_comprador FOREIGN KEY (comprador_id)
    REFERENCES usuarios(id) ON DELETE SET NULL,
  CONSTRAINT fk_mensajes_vendedor FOREIGN KEY (vendedor_id)
    REFERENCES usuarios(id) ON DELETE SET NULL,
  CONSTRAINT fk_mensajes_remitente FOREIGN KEY (remitente_id)
    REFERENCES usuarios(id) ON DELETE SET NULL,
  CONSTRAINT chk_mensajes_contenido CHECK (CHAR_LENGTH(TRIM(contenido)) > 0),
  INDEX idx_mensajes_hilo (articulo_id, comprador_id, vendedor_id, creado_en, id)
) ENGINE=InnoDB;
