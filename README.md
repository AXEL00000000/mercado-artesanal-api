# Mercado Artesanal · API

API REST de un marketplace de artesanía de comunidades de Oaxaca. Cada producto es de **precio fijo**, que se compra y paga en línea, o de **precio a tratar**, que se consulta directamente con el artesano por WhatsApp. La consumen el sitio web y la app móvil.

## Enlaces

| | |
|---|---|
| API en producción | https://oaken-darkgray-panther-10.hostingersite.com/api |
| Documentación (Swagger) | https://oaken-darkgray-panther-10.hostingersite.com/api/docs |
| Frontend | https://mercado-artesanal-web.vercel.app |
| Repositorio del frontend | https://github.com/AXEL00000000/mercado-artesanal-web |

## Tecnologías

- Node.js y Express 5 (CommonJS)
- PostgreSQL en Supabase, con `pg` y SQL parametrizado
- Supabase Storage para las fotos de los productos y de los talleres
- JWT (`jsonwebtoken`) y contraseñas con bcrypt (`bcryptjs`)
- Swagger (`swagger-jsdoc` y `swagger-ui-express`)
- Mercado Pago, Checkout Pro mediante la API de Orders, en sandbox
- Envia.com para cotizar envíos y consultar códigos postales, en sandbox

Se despliega en Hostinger: cada push a `main` se publica automáticamente.

## Arquitectura

Cada petición pasa por cuatro capas:

- **routes**: definen la URL, los middlewares (sesión, rol, taller, subida de archivos) y la documentación `@openapi` del endpoint.
- **controllers**: leen la petición, llaman al servicio y responden. No llevan `try/catch`; Express 5 manda los errores al middleware de errores.
- **services**: validan los datos y aplican las reglas de negocio; los errores se lanzan como `HttpError(status, mensaje, detalles)`.
- **models**: solo SQL con parámetros (`$1`, `$2`…).

El middleware de errores responde siempre `{ error, detalles? }` y convierte los errores de PostgreSQL (llave única, llave foránea, CHECK) en 409 o 400.

```
index.js                 Archivo de entrada para Hostinger
database/                Scripts SQL de la base y respaldo (dump.sql)
scripts/                 Generadores del respaldo de la base y de la colección de Postman
api/                     Colección y entorno de Postman
src/
  index.js               Carga .env y levanta el servidor
  app.js                 CORS, JSON, Swagger, rutas y manejo de errores
  config/                Conexión a PostgreSQL y clientes de Supabase Storage, Mercado Pago y Envia
  docs/swagger.js        Junta los bloques @openapi de las rutas
  middlewares/           Sesión y roles, taller del usuario, subida de imágenes, errores
  routes/                Un archivo por módulo; index.js los registra bajo /api
  controllers/
  services/
  models/
  utils/                 HttpError y validaciones comunes
```

## Roles

| Rol | Qué puede hacer |
|---|---|
| `usuario` | Cualquier cuenta. Compra, consulta por WhatsApp, edita su perfil y su contraseña, y puede registrar un taller. Con taller, administra sus productos, fotos, entregas, consultas y ventas. |
| `evaluador` | Compra y consulta como cualquier usuario, y revisa talleres: los lista, los aprueba y los rechaza. No puede tener taller. |
| `admin` | Revisa talleres como un evaluador, y además administra los catálogos de categorías y comunidades y asigna o quita el rol de evaluador. |

Ser artesano no es un rol: es tener un taller registrado.

- **Quién revisa no puede ser artesano.** Un evaluador no puede registrar un taller (403), y no se le puede dar el rol de evaluador a un usuario que ya tiene taller (409). En la lista de usuarios de admin, `tiene_taller` indica quién no puede ser evaluador. Además, nadie puede revisar su propio taller.
- **Los cambios de rol aplican al momento.** Solo un admin asigna o quita el rol de evaluador, y el cambio surte efecto aunque la persona tenga una sesión abierta, porque los permisos se revisan contra el rol guardado en la base.
- **Cada taller guarda quién lo revisó y cuándo.** Si vuelve a revisión por una edición, esos datos se limpian.

## Módulos y endpoints

Todas las rutas cuelgan de `/api`. En la columna **Acceso**:
- **Sesión**: requiere `Authorization: Bearer <token>`.
- **Taller**: requiere sesión y que el usuario tenga taller registrado.
- **Evaluador**: requiere sesión con rol `evaluador` o `admin`.
- **Admin**: requiere sesión con rol `admin`.

Los cuerpos, filtros y respuestas de cada endpoint están en [Swagger](https://oaken-darkgray-panther-10.hostingersite.com/api/docs). También hay una colección de Postman en [api/](api/README.md).

**Sistema**

| Método | Ruta | Acceso |
|---|---|---|
| GET | `/health` | Público |

**Autenticación**

| Método | Ruta | Acceso |
|---|---|---|
| POST | `/auth/registro` | Público |
| POST | `/auth/login` | Público |
| GET · PUT | `/auth/perfil` | Sesión |
| PUT | `/auth/password` | Sesión |

**Categorías**

| Método | Ruta | Acceso |
|---|---|---|
| GET | `/categorias` | Público |
| GET | `/categorias/{slug}` | Público |
| POST | `/categorias` | Admin |
| PUT · DELETE | `/categorias/{slug}` | Admin |

**Comunidades**

| Método | Ruta | Acceso |
|---|---|---|
| GET | `/comunidades` | Público |
| GET | `/comunidades/regiones` | Público |
| GET | `/comunidades/{id}` | Público |
| POST | `/comunidades` | Admin |
| PUT · DELETE | `/comunidades/{id}` | Admin |

**Productos (catálogo público)**

| Método | Ruta | Acceso |
|---|---|---|
| GET | `/productos` | Público |
| GET | `/productos/{slug}` | Público |

**Talleres (perfiles públicos)**

| Método | Ruta | Acceso |
|---|---|---|
| GET | `/productores` | Público |
| GET | `/productores/{id}` | Público |

**Mi taller (panel del artesano)**

| Método | Ruta | Acceso |
|---|---|---|
| POST | `/mi-taller` | Sesión |
| GET · PUT | `/mi-taller` | Taller |
| POST · DELETE | `/mi-taller/foto` | Taller |
| GET · POST | `/mi-taller/productos` | Taller |
| GET · PUT · PATCH · DELETE | `/mi-taller/productos/{id}` | Taller |
| POST | `/mi-taller/productos/{id}/imagenes` | Taller |
| DELETE | `/mi-taller/productos/{id}/imagenes/{imagenId}` | Taller |
| PATCH | `/mi-taller/productos/{id}/imagenes/{imagenId}/principal` | Taller |

**Consultas por WhatsApp**

| Método | Ruta | Acceso |
|---|---|---|
| POST | `/consultas` | Público (la sesión es opcional) |
| GET | `/mi-taller/consultas` | Taller |

**Entregas y envíos**

| Método | Ruta | Acceso |
|---|---|---|
| GET · POST | `/mi-taller/opciones-entrega` | Taller |
| PUT · DELETE | `/mi-taller/opciones-entrega/{id}` | Taller |
| GET | `/productores/{id}/opciones-entrega` | Público |
| POST | `/envios/cotizar` | Público |
| GET | `/envios/codigo-postal/{cp}` | Público |

**Pedidos y pagos**

| Método | Ruta | Acceso |
|---|---|---|
| POST · GET | `/pedidos` | Sesión |
| GET | `/pedidos/{id}` | Sesión |
| POST | `/pedidos/{id}/pago` | Sesión |
| POST | `/pagos/webhook` | Público (lo llama Mercado Pago) |
| GET | `/mi-taller/pedidos` | Taller |
| PATCH | `/mi-taller/pedidos/{id}` | Taller |

**Administración**

| Método | Ruta | Acceso |
|---|---|---|
| GET | `/admin/productores` | Evaluador |
| PATCH | `/admin/productores/{id}` | Evaluador |
| GET | `/admin/usuarios` | Admin |
| PATCH | `/admin/usuarios/{id}/rol` | Admin |
| GET | `/admin/usuarios/{id}/revisiones` | Admin |

## Base de datos

| Tabla | Qué guarda |
|---|---|
| `usuario` | Cuentas; rol `usuario`, `evaluador` o `admin`. Todos pueden comprar. |
| `comunidad` | Localidades de Oaxaca de donde son los talleres, con su región. |
| `categoria` | Ramas artesanales según la clasificación de FONART. |
| `productor` | El taller de un usuario (máximo uno), con su foto, su estado de verificación, el motivo de rechazo y quién lo revisó y cuándo. |
| `producto` | Piezas de un taller: modo de venta, precio, stock, peso y medidas; se marcan como eliminadas en lugar de borrarse. |
| `imagen_producto` | Fotos de cada producto en Supabase Storage; una es la principal. |
| `consulta` | Cada clic al enlace de WhatsApp, con su origen y canal. |
| `opcion_entrega` | Formas de entrega de cada taller: Envia, costo fijo o recoger en el taller. |
| `pedido` | Compra de un solo taller, con subtotal, envío, total y estado. |
| `detalle_pedido` | Productos del pedido, con nombre y precio copiados al momento de la compra. |
| `pago` | Intentos de pago en Mercado Pago y la liquidación simulada al artesano. |
| `envio` | Dirección y forma de entrega de un pedido, guía y estado del envío. |

Los scripts de `database/` se corren en el SQL Editor de Supabase en este orden:

1. `schema.sql`: crea las 12 tablas, sus reglas e índices.
2. `seed.sql`: categorías y comunidades iniciales.
3. `rls.sql`: activa Row Level Security en todas las tablas. La API se conecta directo a PostgreSQL y no le afecta; lo que bloquea es el acceso a las tablas con las llaves públicas de Supabase.
4. `02-correcciones.sql`: agrega `producto.eliminado` y `productor.motivo_rechazo`. Se puede correr más de una vez.
5. `03-rol-evaluador.sql`: agrega el rol `evaluador`, las columnas `productor.revisado_por` y `productor.revisado_en`, y la cuenta evaluador@example.com. Se puede correr más de una vez.
6. `seed-demo.sql`: datos de demostración: 1 admin, 3 talleres aprobados y 10 productos.

`drop.sql` borra todas las tablas y sus datos; solo sirve para empezar de cero.

`dump.sql` es un respaldo completo que se genera con `npm run dump`. Contiene la estructura (`schema.sql`, `02` y `03`) y los datos de las 12 tablas como INSERT, en orden de dependencias, y deja cada secuencia después del id más alto. Se corre sobre una base vacía, en lugar de los scripts anteriores. Los correos que no terminan en @example.com se cambian por comprador1@example.com, comprador2@example.com, etc.

## Cómo correrlo local

**Requisitos:**
- Node.js 22 o superior (lo exige `@supabase/supabase-js`).
- Un proyecto de Supabase con los scripts de `database/` ya corridos y un bucket público llamado `productos` (jpg, png o webp, máximo 5 MB).
- Credenciales de prueba de Mercado Pago y de Envia.

```bash
npm install
cp .env.example .env
npm run dev
```

Variables de `.env`:

| Variable | Qué es |
|---|---|
| `PORT` | Puerto del servidor (3000 si no se indica). |
| `DATABASE_URL` | Cadena de conexión de PostgreSQL de Supabase. |
| `JWT_SECRET` | Secreto para firmar los tokens. Obligatorio. |
| `JWT_EXPIRES_IN` | Vigencia del token, por ejemplo `7d`. |
| `SUPABASE_URL` | URL del proyecto de Supabase. |
| `SUPABASE_SERVICE_ROLE_KEY` | Llave secreta de Supabase (`sb_secret_…`), solo para el servidor; se usa para subir y borrar fotos. |
| `MP_ACCESS_TOKEN` | Access token de producción de un usuario de prueba vendedor de Mercado Pago. |
| `MP_WEBHOOK_SECRET` | Opcional. Si se define, el webhook valida la firma `x-signature` de Mercado Pago. |
| `ENVIA_API_KEY` | Llave de la API de Envia en sandbox. |
| `FRONT_URL` | URL del frontend; ahí regresa el comprador después de pagar (`/pedidos/{id}?pago=…`). |
| `API_URL` | URL pública de esta API; Mercado Pago manda las notificaciones a `API_URL/api/pagos/webhook`. |

El código también lee dos variables opcionales que no vienen en `.env.example`:
- `CORS_ORIGIN`: dominios permitidos, separados por comas. Si no se define, se acepta cualquier origen.
- `DB_SSL=false`: desactiva SSL para una base PostgreSQL local.

Con el servidor arriba, la documentación queda en http://localhost:3000/api/docs.

En local, Mercado Pago no puede llamar al webhook porque `API_URL` apunta a `localhost`. La notificación se puede mandar a mano con `POST /api/pagos/webhook?data.id=<id de la order>&type=order`; la API consulta la order en Mercado Pago antes de aplicar cualquier cambio.

## Cuentas de prueba

| Cuenta | Contraseña | Rol |
|---|---|---|
| catalina@example.com | demo12345 | Artesana con taller aprobado |
| evaluador@example.com | demo12345 | Evaluador de talleres |
| admin@example.com | demo12345 | Administrador |

Para pagar se usan cuentas o tarjetas de prueba de Mercado Pago, en una ventana sin sesión iniciada. Por ejemplo, Mastercard `5474 9254 3267 0366`, vencimiento `11/30`, CVV `123` y titular `APRO` para que el pago se apruebe.

## Decisiones y limitaciones

- **Borrado lógico de productos.** Un producto eliminado no se borra: se marca `eliminado` y deja de aparecer en el catálogo, en los conteos y en el panel del artesano. Los pedidos anteriores conservan su nombre y precio.
- **Un taller por pedido.** Un pedido solo puede tener productos de un taller, porque cada taller tiene sus propias formas de entrega y su propio cobro.
- **Revisión de talleres.** Un taller nuevo queda pendiente hasta que un evaluador o un admin lo aprueba, y mientras tanto sus productos no salen en el catálogo. Si un taller aprobado cambia su nombre o su comunidad, vuelve a revisión. Un taller rechazado vuelve a revisión al editarlo. Cambiar la foto del taller no lo regresa a revisión.
- **Pagos y envíos en modo de prueba.** Mercado Pago y Envia usan credenciales de sandbox; no se mueve dinero ni se generan guías reales. El envío por paquetería se cotiza con FedEx, Estafeta y DHL, y al crear el pedido se vuelve a cotizar en el servidor en lugar de confiar en el costo que manda el cliente.
- **Liquidación al artesano simulada.** La comisión de la plataforma es 0 y el monto completo se registra para el artesano. Al marcar el pedido como entregado, la liquidación se da por hecha, pero no hay una transferencia real.
- **Sobreventa posible del último artículo.** El stock se revisa al crear el pedido, pero se descuenta hasta que el pago se aprueba. Si dos personas pagan la última pieza, ambos pagos se aceptan: el stock queda en 0 y la API registra un aviso en su log.
- **Cancelación sin reembolso real.** Un artesano puede cancelar un pedido pagado y el stock regresa, pero el dinero no se devuelve en Mercado Pago: el pago sigue registrado como aprobado.
- **Sin cobros duplicados.** Si el comprador vuelve a pedir el pago, se reutiliza la order abierta de Mercado Pago mientras tenga menos de 24 horas; si venció, se cancela y se crea otra.

## Equipo

- Vera Ortiz José Axel
- Fuentes López Leonardo
- Acevedo García José Antonio
- Antonio Méndez Ángel Gabriel
- Rodríguez Hernández Gabriel

Servicios Web · Instituto Tecnológico de Oaxaca
