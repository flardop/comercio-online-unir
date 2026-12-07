-- Ejecutar después de comercio_online.sql. No cambia las tablas ni los datos existentes.
USE comercio_online;

-- La API de Cristian gestiona los permisos y el cambio de estado del artículo.
-- Los estados del reporte son pending (pendiente) y resolved (gestionado).
-- SET NULL conserva el registro si otra parte de la API elimina un usuario o artículo.
CREATE TABLE IF NOT EXISTS reportes (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  articulo_id BIGINT UNSIGNED NULL,
  reportante_id BIGINT UNSIGNED NULL,
  motivo TEXT NOT NULL,
  estado ENUM('pending', 'resolved') NOT NULL DEFAULT 'pending',
  creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resuelto_en DATETIME NULL,
  CONSTRAINT fk_reportes_articulo FOREIGN KEY (articulo_id)
    REFERENCES articulos(id) ON DELETE SET NULL,
  CONSTRAINT fk_reportes_reportante FOREIGN KEY (reportante_id)
    REFERENCES usuarios(id) ON DELETE SET NULL,
  CONSTRAINT chk_reportes_motivo CHECK (CHAR_LENGTH(TRIM(motivo)) > 0),
  INDEX idx_reportes_pendientes (estado, creado_en),
  INDEX idx_reportes_articulo (articulo_id, estado)
) ENGINE=InnoDB;

-- Publicar o retirar un artículo deja una entrada con el motivo de la decisión.
CREATE TABLE IF NOT EXISTS historial_moderacion (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  reporte_id BIGINT UNSIGNED NULL,
  moderador_id BIGINT UNSIGNED NULL,
  decision ENUM('published', 'removed') NOT NULL,
  motivo TEXT NOT NULL,
  creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_historial_reporte FOREIGN KEY (reporte_id)
    REFERENCES reportes(id) ON DELETE SET NULL,
  CONSTRAINT fk_historial_moderador FOREIGN KEY (moderador_id)
    REFERENCES usuarios(id) ON DELETE SET NULL,
  CONSTRAINT chk_historial_motivo CHECK (CHAR_LENGTH(TRIM(motivo)) > 0),
  INDEX idx_historial_reporte (reporte_id, creado_en),
  INDEX idx_historial_fecha (creado_en)
) ENGINE=InnoDB;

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
