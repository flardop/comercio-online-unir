# Base de datos

El esquema y los datos iniciales del Sprint 1 están en `comercio_online.sql`.
El archivo crea las tablas de usuarios, roles, categorías y artículos, y carga
cuentas y artículos ficticios para probar el recorrido público.

Para revisar las comprobaciones previstas durante la integración, consulta
[`docs/PRUEBAS_SPRINT_01.md`](../docs/PRUEBAS_SPRINT_01.md). La lista distingue lo probado localmente de las pruebas de integración pendientes.



`fase_2.sql` añade las tablas de notificaciones y mensajes, y `fase_3.sql`
añade el comprador de cada artículo vendido y las valoraciones. La aplicación
necesita los tres.

Para una instalación nueva con MySQL 8 o superior, ejecútalos en este orden:

```sh
mysql -u TU_USUARIO -p --default-character-set=utf8mb4 -e "source database/comercio_online.sql"
mysql -u TU_USUARIO -p --default-character-set=utf8mb4 -e "source database/fase_2.sql"
mysql -u TU_USUARIO -p --default-character-set=utf8mb4 -e "source database/fase_3.sql"
mysql -u TU_USUARIO -p --default-character-set=utf8mb4 -e "source database/favoritos.sql"
```

`fase_3.sql` se ejecuta una sola vez: si se repite, falla porque la columna ya existe.

Ejecuta los comandos desde la raíz del repositorio y configura `backend/.env`
según el ejemplo del backend. El SQL usa la base `comercio_online`.
`CREATE TABLE IF NOT EXISTS` no modifica tablas antiguas: si ya tienes otro
esquema, guarda una copia y revisa sus diferencias antes de importarlo.
