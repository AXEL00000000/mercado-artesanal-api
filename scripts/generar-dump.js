// Genera database/dump.sql: estructura del proyecto y datos de sus 12 tablas como INSERT.
// Anonimiza a los usuarios cuyo correo no termina en @example.com y las direcciones de sus envíos.
require("dotenv").config({ quiet: true });
const fs = require("fs");
const path = require("path");
const { Client } = require("pg");

const CARPETA = path.join(__dirname, "..", "database");
const ESTRUCTURA = ["schema.sql", "02-correcciones.sql", "03-rol-evaluador.sql"];
const TABLAS = [
  "usuario", "comunidad", "categoria", "productor", "producto", "imagen_producto",
  "consulta", "opcion_entrega", "pedido", "detalle_pedido", "pago", "envio",
];
const DOMINIO_PRUEBA = "@example.com";
const BOOLEANO = 16;
// Hash de demo12345, el mismo de seed-demo.sql
const HASH_DEMO = "$2b$10$GfEGS95pnnqJCCZpsYJkjuYLQeNq6lWLajbAxli6zjJEzEgK4Vvi2";

// Todos los valores llegan como texto, salvo los booleanos
const tipos = { getTypeParser: (oid) => (oid === BOOLEANO ? (v) => v === "t" : (v) => v) };

const literal = (valor) => {
  if (valor === null) return "NULL";
  if (typeof valor === "boolean") return valor ? "TRUE" : "FALSE";
  return `'${String(valor).replace(/'/g, "''")}'`;
};

// Número de comprador (1, 2…) de cada usuario real, por id
const numerarReales = (usuarios) => {
  const numeros = new Map();
  for (const u of usuarios) {
    if (!u.email.toLowerCase().endsWith(DOMINIO_PRUEBA)) numeros.set(u.id, numeros.size + 1);
  }
  return numeros;
};

const anonimizarUsuario = (u, n) => ({
  ...u,
  nombre: `Comprador ${n}`,
  email: `comprador${n}${DOMINIO_PRUEBA}`,
  telefono: null,
  password_hash: HASH_DEMO,
});

// Conserva ciudad, estado y CP; sin dirección (recoger en taller) no hay nada que cambiar
const anonimizarEnvio = (e, n) =>
  e.destinatario === null && e.calle === null
    ? e
    : { ...e, destinatario: `Comprador ${n}`, telefono: `5295100000${n}`, calle: "Calle de prueba 1", colonia: "Colonia de prueba" };

const columnasDe = async (cliente, tabla) => {
  const { rows } = await cliente.query(
    `SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = $1
      ORDER BY ordinal_position`,
    [tabla]
  );
  return rows.map((r) => r.column_name);
};

const insertsDe = (tabla, columnas, filas) => {
  if (!filas.length) return `-- ${tabla}: sin registros\n`;
  const valores = filas.map((f) => `  (${columnas.map((c) => literal(f[c])).join(", ")})`);
  return `INSERT INTO ${tabla} (${columnas.join(", ")}) OVERRIDING SYSTEM VALUE VALUES\n${valores.join(",\n")};\n`;
};

const main = async () => {
  if (!process.env.DATABASE_URL) throw new Error("Falta DATABASE_URL en el archivo .env");
  const cliente = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DB_SSL === "false" ? false : { rejectUnauthorized: false },
    types: tipos,
  });
  await cliente.connect();

  const partes = [
    "-- =============================================================",
    "-- Mercado Artesanal · Respaldo de la base de datos",
    `-- Generado el ${new Date().toISOString()} con npm run dump.`,
    "-- Contiene la estructura (schema.sql, 02-correcciones.sql y 03-rol-evaluador.sql)",
    "-- y los datos de las 12 tablas del proyecto. Se corre sobre una base vacía.",
    "-- Los usuarios cuyo correo no es @example.com aparecen como Comprador N, sin teléfono y con",
    "-- la contraseña demo12345; sus envíos llevan dirección y teléfono de prueba.",
    "-- =============================================================",
    "",
  ];

  for (const archivo of ESTRUCTURA) {
    partes.push(`-- ---------- ${archivo} ----------`, fs.readFileSync(path.join(CARPETA, archivo), "utf8").trim(), "");
  }

  partes.push(
    "-- ---------- Datos ----------",
    "BEGIN;",
    "",
    `TRUNCATE ${TABLAS.join(", ")} RESTART IDENTITY CASCADE;`,
    ""
  );

  try {
    await cliente.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    let reales = new Map();
    const compradorDePedido = new Map();
    for (const tabla of TABLAS) {
      const columnas = await columnasDe(cliente, tabla);
      let { rows } = await cliente.query(`SELECT ${columnas.join(", ")} FROM ${tabla} ORDER BY id`);
      if (tabla === "usuario") {
        reales = numerarReales(rows);
        rows = rows.map((u) => (reales.has(u.id) ? anonimizarUsuario(u, reales.get(u.id)) : u));
      }
      if (tabla === "pedido") rows.forEach((p) => compradorDePedido.set(p.id, p.comprador_id));
      if (tabla === "envio") {
        rows = rows.map((e) => {
          const n = reales.get(compradorDePedido.get(e.pedido_id));
          return n ? anonimizarEnvio(e, n) : e;
        });
      }
      partes.push(insertsDe(tabla, columnas, rows));
      console.log(`${tabla}: ${rows.length}`);
    }
    await cliente.query("COMMIT");
  } finally {
    await cliente.end();
  }

  partes.push("-- Las secuencias siguen después del id más alto de cada tabla");
  for (const tabla of TABLAS) {
    partes.push(
      `SELECT setval(pg_get_serial_sequence('${tabla}', 'id'), COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM ${tabla};`
    );
  }
  partes.push("", "COMMIT;", "");

  const destino = path.join(CARPETA, "dump.sql");
  fs.writeFileSync(destino, partes.join("\n"));
  console.log(`Listo: ${path.relative(process.cwd(), destino)}`);
};

main().catch((err) => {
  console.error("No se pudo generar el dump:", err.message);
  process.exit(1);
});
