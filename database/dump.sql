-- =============================================================
-- Mercado Artesanal · Respaldo de la base de datos
-- Generado el 2026-12-03T18:55:51.959Z con npm run dump.
-- Contiene la estructura (schema.sql, 02-correcciones.sql y 03-rol-evaluador.sql)
-- y los datos de las 12 tablas del proyecto. Se corre sobre una base vacía.
-- Los usuarios cuyo correo no es @example.com aparecen como Comprador N, sin teléfono y con
-- la contraseña demo12345; sus envíos llevan dirección y teléfono de prueba.
-- =============================================================

-- ---------- schema.sql ----------
-- =============================================================
-- Mercado Artesanal · Esquema de base de datos (PostgreSQL)
-- Se ejecuta una sola vez en el SQL Editor de Supabase.
-- Para empezar de cero, primero corre database/drop.sql.
-- =============================================================

-- -------------------------------------------------------------
-- USUARIO: cualquier persona con cuenta. Todos pueden comprar.
-- Es productor quien tiene un registro en PRODUCTOR.
-- -------------------------------------------------------------
CREATE TABLE usuario (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre        VARCHAR(120) NOT NULL,
  email         VARCHAR(160) NOT NULL UNIQUE,
  password_hash TEXT         NOT NULL,
  telefono      VARCHAR(15),
  rol           VARCHAR(10)  NOT NULL DEFAULT 'usuario'
                CHECK (rol IN ('usuario', 'admin')),
  activo        BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- -------------------------------------------------------------
-- COMUNIDAD: localidad de Oaxaca de donde es el taller.
-- -------------------------------------------------------------
CREATE TABLE comunidad (
  id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre    VARCHAR(120) NOT NULL,
  municipio VARCHAR(120) NOT NULL,
  distrito  VARCHAR(120),
  region    VARCHAR(60)  NOT NULL,
  UNIQUE (nombre, municipio)
);

-- -------------------------------------------------------------
-- CATEGORIA: ramas artesanales según la clasificación de FONART.
-- -------------------------------------------------------------
CREATE TABLE categoria (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre      VARCHAR(80) NOT NULL UNIQUE,
  slug        VARCHAR(80) NOT NULL UNIQUE,
  descripcion TEXT
);

-- -------------------------------------------------------------
-- PRODUCTOR: el taller de un usuario. Un usuario tiene 0 o 1 taller.
-- -------------------------------------------------------------
CREATE TABLE productor (
  id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id          BIGINT       NOT NULL UNIQUE REFERENCES usuario (id),
  comunidad_id        BIGINT       NOT NULL REFERENCES comunidad (id),
  nombre_taller       VARCHAR(120) NOT NULL,
  biografia           TEXT,
  foto_url            TEXT,
  whatsapp            VARCHAR(15)  NOT NULL
                      CHECK (whatsapp ~ '^[0-9]{10,15}$'),  -- solo dígitos, con lada: 529511234567
  direccion_taller    TEXT         NOT NULL,                -- origen para Envia.com y para "recoger en taller"
  cp_taller           CHAR(5)      NOT NULL CHECK (cp_taller ~ '^[0-9]{5}$'),
  estado_verificacion VARCHAR(10)  NOT NULL DEFAULT 'pendiente'
                      CHECK (estado_verificacion IN ('pendiente', 'aprobado', 'rechazado')),
  created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- -------------------------------------------------------------
-- PRODUCTO
--   modo_venta 'fijo'  : se compra en la página; precio final; stock obligatorio.
--   modo_venta 'tratar': se consulta por WhatsApp; precio es el "desde";
--                        stock NULL significa que se hace sobre pedido.
-- -------------------------------------------------------------
CREATE TABLE producto (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  productor_id BIGINT        NOT NULL REFERENCES productor (id),
  categoria_id BIGINT        NOT NULL REFERENCES categoria (id),
  nombre       VARCHAR(150)  NOT NULL,
  slug         VARCHAR(170)  NOT NULL UNIQUE,
  descripcion  TEXT,
  modo_venta   VARCHAR(6)    NOT NULL CHECK (modo_venta IN ('fijo', 'tratar')),
  precio       NUMERIC(10,2) NOT NULL CHECK (precio > 0),
  stock        INTEGER       CHECK (stock >= 0),
  material     VARCHAR(150),
  tecnica      VARCHAR(150),
  peso_g       INTEGER       CHECK (peso_g > 0),          -- para cotizar con Envia.com
  alto_cm      NUMERIC(6,1)  CHECK (alto_cm > 0),
  ancho_cm     NUMERIC(6,1)  CHECK (ancho_cm > 0),
  largo_cm     NUMERIC(6,1)  CHECK (largo_cm > 0),
  activo       BOOLEAN       NOT NULL DEFAULT TRUE,       -- se desactiva en vez de borrarse
  created_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  CONSTRAINT producto_fijo_con_stock CHECK (modo_venta = 'tratar' OR stock IS NOT NULL)
);

-- -------------------------------------------------------------
-- IMAGEN_PRODUCTO: rutas de Supabase Storage. Una sola principal por producto.
-- -------------------------------------------------------------
CREATE TABLE imagen_producto (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  producto_id  BIGINT   NOT NULL REFERENCES producto (id) ON DELETE CASCADE,
  url          TEXT     NOT NULL,
  orden        SMALLINT NOT NULL DEFAULT 0,
  es_principal BOOLEAN  NOT NULL DEFAULT FALSE
);
CREATE UNIQUE INDEX imagen_una_principal ON imagen_producto (producto_id) WHERE es_principal;

-- -------------------------------------------------------------
-- CONSULTA: registra el clic al enlace wa.me (no el mensaje).
-- -------------------------------------------------------------
CREATE TABLE consulta (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  producto_id BIGINT      NOT NULL REFERENCES producto (id),
  usuario_id  BIGINT      REFERENCES usuario (id) ON DELETE SET NULL,  -- NULL si no inició sesión
  origen      VARCHAR(12) NOT NULL CHECK (origen IN ('boton_tratar', 'link_dudas')),
  canal       VARCHAR(3)  NOT NULL CHECK (canal IN ('web', 'app')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -------------------------------------------------------------
-- OPCION_ENTREGA: formas de entrega que ofrece cada taller.
-- -------------------------------------------------------------
CREATE TABLE opcion_entrega (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  productor_id  BIGINT        NOT NULL REFERENCES productor (id),
  tipo          VARCHAR(14)   NOT NULL CHECK (tipo IN ('envia', 'costo_fijo', 'recoger_taller')),
  costo_fijo    NUMERIC(10,2) CHECK (costo_fijo >= 0),
  instrucciones TEXT,
  activo        BOOLEAN       NOT NULL DEFAULT TRUE,
  UNIQUE (productor_id, tipo),
  CONSTRAINT opcion_costo_fijo CHECK (tipo <> 'costo_fijo' OR costo_fijo IS NOT NULL)
);

-- -------------------------------------------------------------
-- PEDIDO: siempre de un solo productor.
-- -------------------------------------------------------------
CREATE TABLE pedido (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  comprador_id BIGINT        NOT NULL REFERENCES usuario (id),
  productor_id BIGINT        NOT NULL REFERENCES productor (id),
  estado       VARCHAR(14)   NOT NULL DEFAULT 'pendiente_pago'
               CHECK (estado IN ('pendiente_pago', 'pagado', 'enviado', 'entregado', 'cancelado')),
  subtotal     NUMERIC(10,2) NOT NULL CHECK (subtotal >= 0),
  costo_envio  NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (costo_envio >= 0),
  total        NUMERIC(10,2) NOT NULL,
  nota         TEXT,
  created_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  CONSTRAINT pedido_total CHECK (total = subtotal + costo_envio)
);

-- -------------------------------------------------------------
-- DETALLE_PEDIDO: nombre y precio se copian para que el historial
-- no cambie si el producto se edita o se desactiva.
-- -------------------------------------------------------------
CREATE TABLE detalle_pedido (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  pedido_id       BIGINT        NOT NULL REFERENCES pedido (id) ON DELETE CASCADE,
  producto_id     BIGINT        NOT NULL REFERENCES producto (id),
  nombre_producto VARCHAR(150)  NOT NULL,
  cantidad        INTEGER       NOT NULL CHECK (cantidad > 0),
  precio_unitario NUMERIC(10,2) NOT NULL CHECK (precio_unitario > 0),
  subtotal        NUMERIC(10,2) NOT NULL,
  CONSTRAINT detalle_subtotal CHECK (subtotal = cantidad * precio_unitario)
);

-- -------------------------------------------------------------
-- PAGO: Mercado Pago en sandbox. Un pedido puede tener varios
-- intentos. La liquidación al artesano es simulada.
-- -------------------------------------------------------------
CREATE TABLE pago (
  id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  pedido_id           BIGINT        NOT NULL REFERENCES pedido (id),
  proveedor           VARCHAR(20)   NOT NULL DEFAULT 'mercadopago',
  mp_preference_id    VARCHAR(80),
  mp_payment_id       VARCHAR(40)   UNIQUE,
  estado              VARCHAR(12)   NOT NULL DEFAULT 'pendiente'
                      CHECK (estado IN ('pendiente', 'aprobado', 'rechazado', 'reembolsado')),
  monto               NUMERIC(10,2) NOT NULL CHECK (monto > 0),
  comision_plataforma NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (comision_plataforma >= 0),
  monto_artesano      NUMERIC(10,2) NOT NULL,
  liquidado_simulado  BOOLEAN       NOT NULL DEFAULT FALSE,
  created_at          TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  CONSTRAINT pago_reparto CHECK (monto_artesano = monto - comision_plataforma)
);

-- -------------------------------------------------------------
-- ENVIO: dirección capturada en el checkout. En 'recoger_taller'
-- los campos de dirección y paquetería quedan en NULL.
-- -------------------------------------------------------------
CREATE TABLE envio (
  id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  pedido_id          BIGINT        NOT NULL UNIQUE REFERENCES pedido (id) ON DELETE CASCADE,
  opcion_entrega_id  BIGINT        NOT NULL REFERENCES opcion_entrega (id),
  costo              NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (costo >= 0),
  paqueteria         VARCHAR(40),   -- fedex, estafeta, redpack...
  servicio           VARCHAR(60),   -- "Estándar", "Express"...
  destinatario       VARCHAR(120),
  telefono           VARCHAR(15),
  calle              VARCHAR(150),
  colonia            VARCHAR(120),
  ciudad             VARCHAR(120),
  entidad_federativa VARCHAR(60),
  cp                 CHAR(5)       CHECK (cp ~ '^[0-9]{5}$'),
  guia               VARCHAR(60),
  tracking_url       TEXT,
  estado_envio       VARCHAR(14)   NOT NULL DEFAULT 'pendiente'
                     CHECK (estado_envio IN ('pendiente', 'guia_generada', 'en_transito', 'entregado'))
);

-- -------------------------------------------------------------
-- Índices para las llaves foráneas (PostgreSQL no los crea solo)
-- -------------------------------------------------------------
CREATE INDEX idx_productor_comunidad ON productor (comunidad_id);
CREATE INDEX idx_producto_productor  ON producto (productor_id);
CREATE INDEX idx_producto_categoria  ON producto (categoria_id);
CREATE INDEX idx_imagen_producto     ON imagen_producto (producto_id);
CREATE INDEX idx_consulta_producto   ON consulta (producto_id);
CREATE INDEX idx_pedido_comprador    ON pedido (comprador_id);
CREATE INDEX idx_pedido_productor    ON pedido (productor_id);
CREATE INDEX idx_detalle_pedido      ON detalle_pedido (pedido_id);
CREATE INDEX idx_pago_pedido         ON pago (pedido_id);

-- ---------- 02-correcciones.sql ----------
-- =============================================================
-- Mercado Artesanal · Correcciones al esquema
-- Borrado lógico de productos y motivo de rechazo de talleres.
-- Se puede correr más de una vez.
-- =============================================================

ALTER TABLE producto  ADD COLUMN IF NOT EXISTS eliminado      BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE productor ADD COLUMN IF NOT EXISTS motivo_rechazo TEXT;

-- ---------- 03-rol-evaluador.sql ----------
-- =============================================================
-- Mercado Artesanal · Rol evaluador
-- Rol que revisa talleres, registro de quién y cuándo revisó cada
-- taller, y cuenta de prueba evaluador@example.com (demo12345).
-- Se puede correr más de una vez.
-- =============================================================

ALTER TABLE usuario DROP CONSTRAINT IF EXISTS usuario_rol_check;
ALTER TABLE usuario ADD CONSTRAINT usuario_rol_check
  CHECK (rol IN ('usuario', 'admin', 'evaluador'));

ALTER TABLE productor ADD COLUMN IF NOT EXISTS revisado_por BIGINT REFERENCES usuario (id) ON DELETE SET NULL;
ALTER TABLE productor ADD COLUMN IF NOT EXISTS revisado_en  TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_productor_revisado_por ON productor (revisado_por);

INSERT INTO usuario (nombre, email, password_hash, rol) VALUES
  ('Evaluador', 'evaluador@example.com', '$2b$10$GfEGS95pnnqJCCZpsYJkjuYLQeNq6lWLajbAxli6zjJEzEgK4Vvi2', 'evaluador')
ON CONFLICT (email) DO NOTHING;

-- ---------- Datos ----------
BEGIN;

TRUNCATE usuario, comunidad, categoria, productor, producto, imagen_producto, consulta, opcion_entrega, pedido, detalle_pedido, pago, envio RESTART IDENTITY CASCADE;

INSERT INTO usuario (id, nombre, email, password_hash, telefono, rol, activo, created_at) OVERRIDING SYSTEM VALUE VALUES
  ('1', 'Comprador 1', 'comprador1@example.com', '$2b$10$GfEGS95pnnqJCCZpsYJkjuYLQeNq6lWLajbAxli6zjJEzEgK4Vvi2', NULL, 'usuario', TRUE, '2026-11-22 23:50:38.592636+00'),
  ('2', 'Administrador', 'admin@example.com', '$2b$10$GfEGS95pnnqJCCZpsYJkjuYLQeNq6lWLajbAxli6zjJEzEgK4Vvi2', NULL, 'admin', TRUE, '2026-11-23 00:14:19.756301+00'),
  ('3', 'Isaías Bautista', 'isaias@example.com', '$2b$10$GfEGS95pnnqJCCZpsYJkjuYLQeNq6lWLajbAxli6zjJEzEgK4Vvi2', '9511000001', 'usuario', TRUE, '2026-11-23 00:14:19.756301+00'),
  ('4', 'Catalina Pérez', 'catalina@example.com', '$2b$10$GfEGS95pnnqJCCZpsYJkjuYLQeNq6lWLajbAxli6zjJEzEgK4Vvi2', '9511000002', 'usuario', TRUE, '2026-11-23 00:14:19.756301+00'),
  ('5', 'Marisol Fuentes', 'marisol@example.com', '$2b$10$GfEGS95pnnqJCCZpsYJkjuYLQeNq6lWLajbAxli6zjJEzEgK4Vvi2', '9511000003', 'usuario', TRUE, '2026-11-23 00:14:19.756301+00'),
  ('6', 'Prueba Artesano', 'prueba.taller@example.com', '$2b$10$tCBjM2DeSkqJHLK.67woCufCAAKkCfVM7iyg71P7WCJsTF2/zRucm', '9510000000', 'usuario', TRUE, '2026-11-23 00:50:30.725535+00'),
  ('7', 'Usuario Prueba API', 'usuario.prueba.api@example.com', '$2b$10$xm0SISe2/h.Kj/t6GgwDo.FP6csPq.qMkcAljM0Bnf0qxxR4mim1u', '9510000001', 'usuario', TRUE, '2026-11-24 20:29:36.615705+00'),
  ('8', 'Comprador 2', 'comprador2@example.com', '$2b$10$GfEGS95pnnqJCCZpsYJkjuYLQeNq6lWLajbAxli6zjJEzEgK4Vvi2', NULL, 'usuario', TRUE, '2026-11-25 22:20:52.214974+00'),
  ('11', 'Comprador Prueba Base', 'comprador.base@example.com', '$2b$10$UJkb7iixUF3Jdt7mf940vuhKMhDcvj/9S/in7BUwrAWi4cz26bMRW', NULL, 'usuario', TRUE, '2026-11-26 23:40:48.96958+00'),
  ('12', 'Comprador 3', 'comprador3@example.com', '$2b$10$GfEGS95pnnqJCCZpsYJkjuYLQeNq6lWLajbAxli6zjJEzEgK4Vvi2', NULL, 'usuario', TRUE, '2026-11-28 19:29:18.371941+00'),
  ('13', 'Evaluador', 'evaluador@example.com', '$2b$10$GfEGS95pnnqJCCZpsYJkjuYLQeNq6lWLajbAxli6zjJEzEgK4Vvi2', NULL, 'evaluador', TRUE, '2026-12-03 18:54:30.923219+00');

INSERT INTO comunidad (id, nombre, municipio, distrito, region) OVERRIDING SYSTEM VALUE VALUES
  ('1', 'San Bartolo Coyotepec', 'San Bartolo Coyotepec', 'Centro', 'Valles Centrales'),
  ('2', 'Santa María Atzompa', 'Santa María Atzompa', 'Centro', 'Valles Centrales'),
  ('3', 'San Antonio Arrazola', 'Santa Cruz Xoxocotlán', 'Centro', 'Valles Centrales'),
  ('4', 'Teotitlán del Valle', 'Teotitlán del Valle', 'Tlacolula', 'Valles Centrales'),
  ('5', 'San Juan Guelavía', 'San Juan Guelavía', 'Tlacolula', 'Valles Centrales'),
  ('6', 'San Martín Tilcajete', 'San Martín Tilcajete', 'Ocotlán', 'Valles Centrales'),
  ('7', 'Santo Tomás Jalieza', 'Santo Tomás Jalieza', 'Ocotlán', 'Valles Centrales'),
  ('8', 'San Antonino Castillo Velasco', 'San Antonino Castillo Velasco', 'Ocotlán', 'Valles Centrales'),
  ('9', 'Ocotlán de Morelos', 'Ocotlán de Morelos', 'Ocotlán', 'Valles Centrales'),
  ('10', 'Juchitán de Zaragoza', 'Juchitán de Zaragoza', 'Juchitán', 'Istmo');

INSERT INTO categoria (id, nombre, slug, descripcion) OVERRIDING SYSTEM VALUE VALUES
  ('1', 'Alfarería y cerámica', 'alfareria-y-ceramica', 'Piezas de barro modelado y cocido: barro negro, barro verde, figuras y loza.'),
  ('2', 'Textiles', 'textiles', 'Tejidos en telar de pedal y de cintura, bordados y prendas de lana o algodón.'),
  ('3', 'Madera', 'madera', 'Talla y pintura en madera: alebrijes de copal, máscaras y utensilios.'),
  ('4', 'Fibras vegetales', 'fibras-vegetales', 'Cestería y tejido de palma, carrizo, tule y otras fibras.'),
  ('5', 'Metalistería', 'metalisteria', 'Trabajo en hojalata, hierro forjado, cobre y otros metales.'),
  ('6', 'Joyería y orfebrería', 'joyeria-y-orfebreria', 'Piezas de oro, plata y filigrana.'),
  ('7', 'Cartonería y papel', 'cartoneria-y-papel', 'Figuras de cartón y papel, papel picado.'),
  ('8', 'Talabartería y peletería', 'talabarteria-y-peleteria', 'Artículos de piel y cuero: bolsas, cinturones y sillas de montar.'),
  ('9', 'Maque y laca', 'maque-y-laca', 'Objetos de madera o guaje decorados con laca.'),
  ('10', 'Cerería', 'cereria', 'Velas y ceras decoradas para uso ceremonial y ornamental.'),
  ('11', 'Lapidaria y cantería', 'lapidaria-y-canteria', 'Labrado de piedra y cantera.');

INSERT INTO productor (id, usuario_id, comunidad_id, nombre_taller, biografia, foto_url, whatsapp, direccion_taller, cp_taller, estado_verificacion, created_at, motivo_rechazo, revisado_por, revisado_en) OVERRIDING SYSTEM VALUE VALUES
  ('1', '3', '4', 'Tapetes Bautista', 'Tejedor de tapetes de lana teñida con grana cochinilla y plantas de la región.', NULL, '529511000001', 'Av. Juárez 12, Teotitlán del Valle', '70420', 'aprobado', '2026-11-23 00:14:19.756301+00', NULL, NULL, NULL),
  ('2', '4', '1', 'Barro Negro Doña Catalina', 'Tercera generación de alfareras de barro negro bruñido a mano.', NULL, '529511000002', 'Calle Benito Juárez 5, San Bartolo Coyotepec', '71256', 'aprobado', '2026-11-23 00:14:19.756301+00', NULL, NULL, NULL),
  ('3', '5', '6', 'Alebrijes Fuentes', 'Talla y pintura de alebrijes en madera de copal.', NULL, '529511000003', 'Calle Hidalgo 20, San Martín Tilcajete', '71506', 'aprobado', '2026-11-23 00:14:19.756301+00', NULL, NULL, NULL),
  ('4', '6', '1', 'Taller de Prueba', 'Taller editado', NULL, '529510000000', 'Calle 1, Oaxaca', '68000', 'rechazado', '2026-11-23 00:50:32.007358+00', NULL, NULL, NULL);

INSERT INTO producto (id, productor_id, categoria_id, nombre, slug, descripcion, modo_venta, precio, stock, material, tecnica, peso_g, alto_cm, ancho_cm, largo_cm, activo, created_at, updated_at, eliminado) OVERRIDING SYSTEM VALUE VALUES
  ('1', '1', '2', 'Tapete de grana cochinilla', 'tapete-de-grana-cochinilla', 'Grecas de Mitla sobre fondo rojo. Se teje a la medida que pidas.', 'tratar', '9800.00', NULL, 'Lana de borrego, grana cochinilla', 'Telar de pedal', '6000', '2.0', '120.0', '180.0', TRUE, '2026-11-23 00:14:19.756301+00', '2026-11-23 00:14:19.756301+00', FALSE),
  ('2', '1', '2', 'Camino de mesa de lana', 'camino-de-mesa-de-lana', 'Camino de mesa tejido en telar con tintes naturales.', 'fijo', '950.00', '6', 'Lana de borrego', 'Telar de pedal', '600', '1.0', '35.0', '150.0', TRUE, '2026-11-23 00:14:19.756301+00', '2026-11-23 00:14:19.756301+00', FALSE),
  ('3', '1', '4', 'Tenate de palma', 'tenate-de-palma', 'Canasta tejida de palma para tortillas o pan.', 'fijo', '320.00', '10', 'Palma', 'Tejido a mano', '300', '15.0', '25.0', '25.0', TRUE, '2026-11-23 00:14:19.756301+00', '2026-11-23 00:14:19.756301+00', FALSE),
  ('4', '2', '1', 'Cántaro de barro negro', 'cantaro-de-barro-negro', 'Modelado a mano, sin torno, y bruñido con piedra de cuarzo.', 'fijo', '1200.00', '2', 'Barro de Coyotepec', 'Bruñido', '2500', '32.0', '22.0', '22.0', TRUE, '2026-11-23 00:14:19.756301+00', '2026-11-25 22:39:04.500858+00', FALSE),
  ('5', '2', '1', 'Jarrón calado de barro negro', 'jarron-calado-de-barro-negro', 'Pieza calada a mano, cada una es distinta.', 'tratar', '4500.00', '1', 'Barro de Coyotepec', 'Calado y bruñido', '3000', '40.0', '25.0', '25.0', TRUE, '2026-11-23 00:14:19.756301+00', '2026-11-25 22:36:49.795226+00', FALSE),
  ('6', '2', '1', 'Juego de tazas de barro negro', 'juego-de-tazas-de-barro-negro', 'Cuatro tazas de barro negro mate.', 'fijo', '680.00', '3', 'Barro de Coyotepec', 'Modelado a mano', '1200', '9.0', '9.0', '9.0', TRUE, '2026-11-23 00:14:19.756301+00', '2026-12-02 22:37:28.693978+00', FALSE),
  ('7', '3', '3', 'Alebrije de jaguar', 'alebrije-de-jaguar', 'Jaguar tallado en copal y pintado a mano con detalle fino.', 'tratar', '6500.00', '1', 'Madera de copal', 'Talla y pintura', '1500', '30.0', '15.0', '45.0', TRUE, '2026-11-23 00:14:19.756301+00', '2026-11-23 00:14:19.756301+00', FALSE),
  ('8', '3', '3', 'Nahual de copal chico', 'nahual-de-copal-chico', 'Figura pequeña de nahual pintada con colores vivos.', 'fijo', '680.00', '12', 'Madera de copal', 'Talla y pintura', '300', '12.0', '6.0', '15.0', TRUE, '2026-11-23 00:14:19.756301+00', '2026-11-23 00:14:19.756301+00', FALSE),
  ('9', '3', '3', 'Máscara de madera tallada', 'mascara-de-madera-tallada', 'Máscara decorativa de copal con pintura acrílica.', 'fijo', '1450.00', '3', 'Madera de copal', 'Talla y pintura', '700', '30.0', '20.0', '10.0', TRUE, '2026-11-23 00:14:19.756301+00', '2026-11-26 22:15:11.581558+00', FALSE),
  ('10', '3', '3', 'Alebrije a pedido', 'alebrije-a-pedido', 'Diseñamos tu alebrije con el animal y colores que elijas.', 'tratar', '3000.00', NULL, 'Madera de copal', 'Talla y pintura', NULL, NULL, NULL, NULL, TRUE, '2026-11-23 00:14:19.756301+00', '2026-11-23 00:14:19.756301+00', FALSE),
  ('11', '4', '1', 'Olla de barro', 'olla-de-barro', NULL, 'tratar', '500.00', NULL, NULL, NULL, '1500', '30.0', '20.0', '20.0', FALSE, '2026-11-23 00:50:43.335385+00', '2026-11-23 00:50:46.811242+00', FALSE),
  ('12', '4', '1', 'Cántaro de barro negro', 'cantaro-de-barro-negro-2', NULL, 'tratar', '800.00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, TRUE, '2026-11-23 00:50:43.974129+00', '2026-11-23 00:50:57.823395+00', FALSE),
  ('13', '4', '1', 'Cántaro de barro negro', 'cantaro-de-barro-negro-3', NULL, 'fijo', '650.55', '2', NULL, NULL, NULL, NULL, NULL, NULL, TRUE, '2026-11-23 00:50:58.456945+00', '2026-11-23 00:50:58.456945+00', FALSE),
  ('14', '4', '1', 'Cántaro de barro negro', 'cantaro-de-barro-negro-4', NULL, 'fijo', '650.00', '2', NULL, NULL, NULL, NULL, NULL, NULL, TRUE, '2026-11-23 00:50:59.086319+00', '2026-11-23 00:50:59.086319+00', FALSE);

INSERT INTO imagen_producto (id, producto_id, url, orden, es_principal) OVERRIDING SYSTEM VALUE VALUES
  ('11', '14', 'https://wwgrncunuihbbpjbyjdy.supabase.co/storage/v1/object/public/productos/4/14/449c5804-6a34-46e1-9f9d-b1478bc4ba91.png', '0', TRUE),
  ('14', '6', 'https://wwgrncunuihbbpjbyjdy.supabase.co/storage/v1/object/public/productos/2/6/2045c7ec-fb79-4e39-85e7-d4579df61a38.jpg', '0', FALSE),
  ('15', '5', 'https://wwgrncunuihbbpjbyjdy.supabase.co/storage/v1/object/public/productos/2/5/4784cb54-3232-4f49-ae0f-d2de0d848406.jpg', '0', TRUE),
  ('17', '3', 'https://wwgrncunuihbbpjbyjdy.supabase.co/storage/v1/object/public/productos/1/3/52de9118-dde4-4445-a6e7-aefb740ba351.jpg', '0', TRUE),
  ('18', '2', 'https://wwgrncunuihbbpjbyjdy.supabase.co/storage/v1/object/public/productos/1/2/a8f36993-d9e3-45c7-bd78-3574369cbdc9.webp', '0', TRUE),
  ('19', '1', 'https://wwgrncunuihbbpjbyjdy.supabase.co/storage/v1/object/public/productos/1/1/0dd54308-3512-42fd-93fd-dcba2326a5ce.jpg', '0', TRUE),
  ('20', '10', 'https://wwgrncunuihbbpjbyjdy.supabase.co/storage/v1/object/public/productos/3/10/1b44ff6e-21fe-48dd-b159-eb7b1e77e652.webp', '0', TRUE),
  ('21', '9', 'https://wwgrncunuihbbpjbyjdy.supabase.co/storage/v1/object/public/productos/3/9/392a57b2-205c-4b3e-8c0c-d0c2c66f0b23.jpg', '0', TRUE),
  ('22', '8', 'https://wwgrncunuihbbpjbyjdy.supabase.co/storage/v1/object/public/productos/3/8/c121ab95-85aa-4946-853b-d598f2022b28.webp', '0', TRUE),
  ('24', '7', 'https://wwgrncunuihbbpjbyjdy.supabase.co/storage/v1/object/public/productos/3/7/bc7a5215-44b5-4642-9bbf-2487348df34f.jpg', '0', TRUE),
  ('25', '4', 'https://wwgrncunuihbbpjbyjdy.supabase.co/storage/v1/object/public/productos/2/4/121b06b3-b2bb-4baa-a7fe-8f80a04a1cd2.webp', '0', TRUE),
  ('26', '6', 'https://wwgrncunuihbbpjbyjdy.supabase.co/storage/v1/object/public/productos/2/6/6a12ffe3-aec0-46ba-aa22-032ed45b9467.jpg', '1', TRUE);

INSERT INTO consulta (id, producto_id, usuario_id, origen, canal, created_at) OVERRIDING SYSTEM VALUE VALUES
  ('1', '1', NULL, 'boton_tratar', 'web', '2026-11-23 00:53:03.257306+00'),
  ('2', '2', '5', 'link_dudas', 'app', '2026-11-23 00:53:03.591526+00'),
  ('3', '1', NULL, 'boton_tratar', 'app', '2026-11-23 00:53:03.945277+00'),
  ('5', '6', NULL, 'link_dudas', 'web', '2026-11-28 05:55:27.162799+00'),
  ('6', '10', '4', 'boton_tratar', 'app', '2026-12-02 22:30:06.793594+00');

INSERT INTO opcion_entrega (id, productor_id, tipo, costo_fijo, instrucciones, activo) OVERRIDING SYSTEM VALUE VALUES
  ('1', '2', 'costo_fijo', '180.00', 'Paquetería local', TRUE),
  ('2', '2', 'recoger_taller', NULL, 'Lunes a sábado de 9 a 18', TRUE),
  ('3', '2', 'envia', NULL, NULL, TRUE);

INSERT INTO pedido (id, comprador_id, productor_id, estado, subtotal, costo_envio, total, nota, created_at, updated_at) OVERRIDING SYSTEM VALUE VALUES
  ('1', '5', '2', 'entregado', '3760.00', '0.00', '3760.00', 'Para regalo', '2026-11-23 01:03:05.565989+00', '2026-11-23 01:04:12.888099+00'),
  ('2', '5', '2', 'cancelado', '680.00', '180.00', '860.00', NULL, '2026-11-23 01:03:07.158547+00', '2026-11-23 01:04:14.550967+00'),
  ('3', '5', '2', 'cancelado', '1200.00', '163.72', '1363.72', NULL, '2026-11-23 01:03:13.406826+00', '2026-11-23 01:04:15.67402+00'),
  ('4', '5', '2', 'pagado', '680.00', '0.00', '680.00', NULL, '2026-11-23 01:04:27.969756+00', '2026-11-23 02:01:09.90073+00'),
  ('9', '8', '2', 'pendiente_pago', '1360.00', '309.22', '1669.22', 'AA', '2026-11-30 21:33:15.498428+00', '2026-11-30 21:33:15.498428+00'),
  ('10', '8', '2', 'pendiente_pago', '680.00', '0.00', '680.00', NULL, '2026-11-30 21:40:50.080186+00', '2026-11-30 21:40:50.080186+00'),
  ('11', '8', '2', 'pagado', '1360.00', '309.22', '1669.22', NULL, '2026-11-30 21:52:53.362813+00', '2026-11-30 22:07:24.851088+00'),
  ('12', '12', '2', 'pendiente_pago', '1200.00', '0.00', '1200.00', NULL, '2026-12-02 22:10:00.768034+00', '2026-12-02 22:10:00.768034+00'),
  ('13', '12', '2', 'cancelado', '1200.00', '0.00', '1200.00', NULL, '2026-12-02 22:11:26.110235+00', '2026-12-02 22:36:37.80376+00'),
  ('14', '8', '2', 'pendiente_pago', '680.00', '274.83', '954.83', NULL, '2026-12-03 00:35:02.780136+00', '2026-12-03 00:35:02.780136+00'),
  ('15', '8', '2', 'pendiente_pago', '680.00', '274.83', '954.83', NULL, '2026-12-03 01:45:41.589257+00', '2026-12-03 01:45:41.589257+00');

INSERT INTO detalle_pedido (id, pedido_id, producto_id, nombre_producto, cantidad, precio_unitario, subtotal) OVERRIDING SYSTEM VALUE VALUES
  ('1', '1', '4', 'Cántaro de barro negro', '2', '1200.00', '2400.00'),
  ('2', '1', '6', 'Juego de tazas de barro negro', '2', '680.00', '1360.00'),
  ('3', '2', '6', 'Juego de tazas de barro negro', '1', '680.00', '680.00'),
  ('4', '3', '4', 'Cántaro de barro negro', '1', '1200.00', '1200.00'),
  ('5', '4', '6', 'Juego de tazas de barro negro', '1', '680.00', '680.00'),
  ('10', '9', '6', 'Juego de tazas de barro negro', '2', '680.00', '1360.00'),
  ('11', '10', '6', 'Juego de tazas de barro negro', '1', '680.00', '680.00'),
  ('12', '11', '6', 'Juego de tazas de barro negro', '2', '680.00', '1360.00'),
  ('13', '12', '4', 'Cántaro de barro negro', '1', '1200.00', '1200.00'),
  ('14', '13', '4', 'Cántaro de barro negro', '1', '1200.00', '1200.00'),
  ('15', '14', '6', 'Juego de tazas de barro negro', '1', '680.00', '680.00'),
  ('16', '15', '6', 'Juego de tazas de barro negro', '1', '680.00', '680.00');

INSERT INTO pago (id, pedido_id, proveedor, mp_preference_id, mp_payment_id, estado, monto, comision_plataforma, monto_artesano, liquidado_simulado, created_at) OVERRIDING SYSTEM VALUE VALUES
  ('1', '1', 'mercadopago', 'ORDSIM-1', 'PAYSIM-1', 'aprobado', '3760.00', '0.00', '3760.00', TRUE, '2026-11-23 01:03:53.777355+00'),
  ('2', '2', 'mercadopago', 'ORDSIM-2', 'PAYSIM-2', 'aprobado', '860.00', '0.00', '860.00', FALSE, '2026-11-23 01:03:53.869931+00'),
  ('3', '4', 'mercadopago', 'ORDTST01M831VDMV757TZ1RRNH7FQNT2', 'PAY01M8322RY4XW0YSQA1SZW8WB2K', 'aprobado', '680.00', '0.00', '680.00', FALSE, '2026-11-23 01:55:40.659397+00'),
  ('7', '9', 'mercadopago', 'ORDTST01M8Q60Q8CSTSQD1SZS6EKV86Z', NULL, 'pendiente', '1669.22', '0.00', '1669.22', FALSE, '2026-11-30 21:33:16.181807+00'),
  ('8', '10', 'mercadopago', 'ORDTST01M8Q6EK69XY1C1YVQWQP1N082', NULL, 'pendiente', '680.00', '0.00', '680.00', FALSE, '2026-11-30 21:40:50.71432+00'),
  ('9', '11', 'mercadopago', 'ORDTST01M8Q74NFK3TVKZA853A0V79FH', 'PAY01M8Q7E384G2RP5BMN3YK2GXAD', 'aprobado', '1669.22', '0.00', '1669.22', FALSE, '2026-11-30 21:52:54.002471+00'),
  ('10', '12', 'mercadopago', 'ORDTST01M8WCXF29TWVCAT6F2NDRD18A', NULL, 'pendiente', '1200.00', '0.00', '1200.00', FALSE, '2026-12-02 22:10:01.546076+00'),
  ('11', '13', 'mercadopago', 'ORDTST01M8WD029W52BVGB933GX5VSQY', NULL, 'pendiente', '1200.00', '0.00', '1200.00', FALSE, '2026-12-02 22:11:26.842394+00'),
  ('12', '14', 'mercadopago', 'ORDTST01M8WN713TS013J1A51EY6JXMN', NULL, 'pendiente', '954.83', '0.00', '954.83', FALSE, '2026-12-03 00:35:03.63485+00'),
  ('13', '15', 'mercadopago', 'ORDTST01M8WS8CJCEJ86Y5NB692Q8GMC', NULL, 'pendiente', '954.83', '0.00', '954.83', FALSE, '2026-12-03 01:45:42.478318+00');

INSERT INTO envio (id, pedido_id, opcion_entrega_id, costo, paqueteria, servicio, destinatario, telefono, calle, colonia, ciudad, entidad_federativa, cp, guia, tracking_url, estado_envio) OVERRIDING SYSTEM VALUE VALUES
  ('1', '1', '2', '0.00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '7701234567', 'https://www.estafeta.com/rastreo', 'entregado'),
  ('2', '2', '1', '180.00', NULL, NULL, 'Marisol Fuentes', '9511000003', 'Calle Hidalgo 20', 'Centro', 'Oaxaca de Juárez', 'Oaxaca', '68000', NULL, NULL, 'pendiente'),
  ('3', '3', '3', '163.72', 'estafeta', 'Estafeta Terrestre', 'Marisol Fuentes', '9511000003', 'Calle Hidalgo 20', 'Centro', 'Oaxaca de Juárez', 'Oaxaca', '68000', NULL, NULL, 'pendiente'),
  ('4', '4', '2', '0.00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'pendiente'),
  ('9', '9', '3', '309.22', 'dhl', 'DHL Economy Ocurre - Domicilio', 'Comprador 2', '52951000002', 'Calle de prueba 1', 'Colonia de prueba', 'Oaxaca de Juárez', 'Oaxaca', '68115', NULL, NULL, 'pendiente'),
  ('10', '10', '2', '0.00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'pendiente'),
  ('11', '11', '3', '309.22', 'dhl', 'DHL Economy Ocurre - Domicilio', 'Comprador 2', '52951000002', 'Calle de prueba 1', 'Colonia de prueba', 'Oaxaca de Juárez', 'Oaxaca', '68000', NULL, NULL, 'pendiente'),
  ('12', '12', '2', '0.00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'pendiente'),
  ('13', '13', '2', '0.00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'pendiente'),
  ('14', '14', '3', '274.83', 'dhl', 'DHL Express Domestic 12:00', 'Comprador 2', '52951000002', 'Calle de prueba 1', 'Colonia de prueba', 'Oaxaca de Juárez', 'Oaxaca', '68115', NULL, NULL, 'pendiente'),
  ('15', '15', '3', '274.83', 'dhl', 'DHL Express Domestic 12:00', 'Comprador 2', '52951000002', 'Calle de prueba 1', 'Colonia de prueba', 'Oaxaca de Juárez', 'Oax.', '68115', NULL, NULL, 'pendiente');

-- Las secuencias siguen después del id más alto de cada tabla
SELECT setval(pg_get_serial_sequence('usuario', 'id'), COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM usuario;
SELECT setval(pg_get_serial_sequence('comunidad', 'id'), COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM comunidad;
SELECT setval(pg_get_serial_sequence('categoria', 'id'), COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM categoria;
SELECT setval(pg_get_serial_sequence('productor', 'id'), COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM productor;
SELECT setval(pg_get_serial_sequence('producto', 'id'), COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM producto;
SELECT setval(pg_get_serial_sequence('imagen_producto', 'id'), COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM imagen_producto;
SELECT setval(pg_get_serial_sequence('consulta', 'id'), COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM consulta;
SELECT setval(pg_get_serial_sequence('opcion_entrega', 'id'), COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM opcion_entrega;
SELECT setval(pg_get_serial_sequence('pedido', 'id'), COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM pedido;
SELECT setval(pg_get_serial_sequence('detalle_pedido', 'id'), COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM detalle_pedido;
SELECT setval(pg_get_serial_sequence('pago', 'id'), COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM pago;
SELECT setval(pg_get_serial_sequence('envio', 'id'), COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM envio;

COMMIT;
