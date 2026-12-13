-- Ejectutar después de comercio_online.sql y fase_2.sql.
USE comercio_online;

-- Guarda quien compró cada artículo vendido.
ALTER TABLE articulos ADD COLUMN comprador_id BIGINT UNSIGNED NULL AFTER vendedor_id,
ADD CONSTRAINT fk_articulos_comprador
FOREIGN KEY (comprador_id) REFERENCES usuarios(id) ON DELETE SET NULL,
ADD INDEX idx_articulos_comprador_estado(comprador_id, estado_publicacion);

-- Guarda la puntuación que el comprador da al artículo.
CREATE TABLE IF NOT EXISTS valoraciones (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  articulo_id BIGINT UNSIGNED NOT NULL,
  comprador_id BIGINT UNSIGNED NOT NULL,
  puntuacion TINYINT UNSIGNED NOT NULL,
  creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_valoraciones_puntuacion CHECK (puntuacion BETWEEN 1 AND 5),
  CONSTRAINT uq_valoraciones_articulo_comprador UNIQUE (articulo_id, comprador_id),
  CONSTRAINT fk_valoraciones_articulo FOREIGN KEY (articulo_id) REFERENCES articulos(id) ON DELETE RESTRICT,
  CONSTRAINT fk_valoraciones_comprador FOREIGN KEY (comprador_id) REFERENCES usuarios(id) ON DELETE RESTRICT,

  INDEX idx_valoraciones_comprador (comprador_id)
) ENGINE=InnoDB;
