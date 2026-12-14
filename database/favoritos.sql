-- Ejecutar despues de comercio_online.sql.
USE comercio_online;

CREATE TABLE IF NOT EXISTS favoritos (
  usuario_id BIGINT UNSIGNED NOT NULL,
  articulo_id BIGINT UNSIGNED NOT NULL,
  creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (usuario_id, articulo_id),
  CONSTRAINT fk_favoritos_usuario
    FOREIGN KEY (usuario_id)
    REFERENCES usuarios(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_favoritos_articulo
    FOREIGN KEY (articulo_id)
    REFERENCES articulos(id)
    ON DELETE CASCADE,
  INDEX idx_favoritos_articulo (articulo_id)
) ENGINE=InnoDB;