# Colección de Postman

- `mercado-artesanal.postman_collection.json`: las peticiones de la API (formato v2.1), agrupadas por módulo, con cuerpos de ejemplo.
- `produccion.postman_environment.json`: entorno con `baseUrl` de producción y `token` vacío.

## Importar

1. En Postman, **Import** y elige los dos archivos.
2. Arriba a la derecha, selecciona el entorno **Mercado Artesanal · Producción**.

## Iniciar sesión

Abre **Autenticación > Inicia sesión y devuelve un token JWT** y envíala. El cuerpo ya trae una cuenta de prueba; al responder, la petición guarda el token en `{{token}}` y las demás lo usan solas.

| Cuenta | Contraseña | Para probar |
|---|---|---|
| catalina@example.com | demo12345 | Mi taller: productos, fotos, entregas, consultas y ventas |
| evaluador@example.com | demo12345 | Revisión de talleres en Administración |
| admin@example.com | demo12345 | Todo Administración, categorías y comunidades |

Para cambiar de cuenta, edita el correo en el cuerpo del login y vuelve a enviarlo.

## Probar

- Las peticiones públicas (catálogo, talleres, categorías, comunidades, cotizar envío) no necesitan sesión.
- Los parámetros de búsqueda vienen desactivados en la pestaña **Params**; actívalos según lo que quieras filtrar.
- Las rutas con `:id` toman su valor de la pestaña **Params > Path Variables**.
- Para comprar, inicia sesión con una cuenta que no sea la del taller del que compras: nadie puede comprar en su propio taller.
- El detalle de cada endpoint (campos, respuestas y errores) está en Swagger: https://oaken-darkgray-panther-10.hostingersite.com/api/docs

**Cuidado:** la colección apunta a la base de producción que usa todo el equipo. Las peticiones POST, PUT, PATCH y DELETE crean, cambian o borran datos reales; no corras la colección completa con el Runner. En particular, **Cambia la contraseña** cambia de verdad la contraseña de la cuenta con la que iniciaste sesión.

La colección se regenera desde la documentación de la API con `node scripts/generar-postman.js`.
