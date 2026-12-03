// Genera api/mercado-artesanal.postman_collection.json (Postman v2.1) a partir de los bloques @openapi.
const fs = require("fs");
const path = require("path");

const RAIZ = path.join(__dirname, "..");
process.chdir(RAIZ);
const spec = require("../src/docs/swagger");

const URL_PRODUCCION = "https://oaken-darkgray-panther-10.hostingersite.com/api";
const ORDEN_MODULOS = [
  "Sistema", "Autenticación", "Categorías", "Comunidades", "Productos", "Talleres",
  "Mi taller", "Consultas", "Entregas", "Pedidos", "Administración",
];
const METODOS = ["get", "post", "put", "patch", "delete"];

const resolver = (schema) => {
  if (!schema || !schema.$ref) return schema;
  return resolver(spec.components.schemas[schema.$ref.split("/").pop()]);
};

// Arma un valor de ejemplo con los example del esquema
const ejemplo = (schemaOriginal) => {
  const schema = resolver(schemaOriginal);
  if (!schema) return undefined;
  if (schema.example !== undefined) return schema.example;
  if (schema.allOf) {
    return schema.allOf.reduce((acc, parte) => {
      const valor = ejemplo(parte);
      return valor && typeof valor === "object" && !Array.isArray(valor) ? { ...acc, ...valor } : acc;
    }, {});
  }
  if (schema.type === "array") return [ejemplo(schema.items)].filter((v) => v !== undefined);
  if (schema.type === "object" || schema.properties) {
    const objeto = {};
    for (const [nombre, prop] of Object.entries(schema.properties || {})) {
      const valor = ejemplo(prop);
      if (valor !== undefined) objeto[nombre] = valor;
    }
    return objeto;
  }
  if (schema.enum) return schema.enum[0];
  return undefined;
};

const ejemploDeContenido = (contenido) => {
  if (contenido.example !== undefined) return contenido.example;
  if (contenido.examples) return Object.values(contenido.examples)[0].value;
  return ejemplo(contenido.schema);
};

const cuerpo = (requestBody) => {
  if (!requestBody) return undefined;
  const contenido = requestBody.content || {};
  if (contenido["multipart/form-data"]) {
    const props = resolver(contenido["multipart/form-data"].schema).properties || {};
    return {
      mode: "formdata",
      formdata: Object.entries(props).map(([key, prop]) =>
        prop.format === "binary" ? { key, type: "file", src: [] } : { key, type: "text", value: String(ejemplo(prop) ?? "") }
      ),
    };
  }
  if (contenido["application/json"]) {
    const valor = ejemploDeContenido(contenido["application/json"]);
    return {
      mode: "raw",
      raw: JSON.stringify(valor === undefined ? {} : valor, null, 2),
      options: { raw: { language: "json" } },
    };
  }
  return undefined;
};

const parametros = (lista, donde) =>
  lista
    .filter((p) => p.in === donde)
    .map((p) => {
      const valor = p.example ?? (p.schema && (p.schema.example ?? p.schema.default));
      return {
        key: p.name,
        value: valor === undefined ? "" : String(valor),
        description: p.description || "",
        ...(donde === "query" && !p.required && { disabled: true }),
      };
    });

const url = (ruta, params) => {
  const relativa = ruta.replace(/^\/api/, "").replace(/\{(\w+)\}/g, ":$1");
  const query = parametros(params, "query");
  const raw = `{{baseUrl}}${relativa}${query.length ? "?" + query.filter((q) => !q.disabled).map((q) => `${q.key}=${q.value}`).join("&") : ""}`;
  return {
    raw: raw.replace(/\?$/, ""),
    host: ["{{baseUrl}}"],
    path: relativa.split("/").filter(Boolean),
    ...(query.length && { query }),
    ...(parametros(params, "path").length && { variable: parametros(params, "path") }),
  };
};

const usaToken = (op) => (op.security || []).some((s) => "bearerAuth" in s);

const SCRIPT_LOGIN = [
  "const datos = pm.response.json();",
  "pm.test(\"Inicio de sesión correcto\", () => pm.expect(datos.token).to.be.a(\"string\"));",
  "if (datos.token) {",
  "  pm.collectionVariables.set(\"token\", datos.token);",
  "  if (pm.environment.name) pm.environment.set(\"token\", datos.token);",
  "}",
];

const peticion = (ruta, metodo, op) => {
  const params = [...(spec.paths[ruta].parameters || []), ...(op.parameters || [])];
  const item = {
    name: op.summary,
    request: {
      method: metodo.toUpperCase(),
      header: [],
      auth: usaToken(op)
        ? { type: "bearer", bearer: [{ key: "token", value: "{{token}}", type: "string" }] }
        : { type: "noauth" },
      url: url(ruta, params),
      description: [op.description, usaToken(op) ? "Requiere sesión." : "Público."].filter(Boolean).join("\n\n"),
    },
  };
  const body = cuerpo(op.requestBody);
  if (body) item.request.body = body;
  if (ruta === "/api/auth/login") item.event = [{ listen: "test", script: { type: "text/javascript", exec: SCRIPT_LOGIN } }];
  return item;
};

const carpetas = new Map(ORDEN_MODULOS.map((m) => [m, []]));
for (const [ruta, operaciones] of Object.entries(spec.paths)) {
  for (const metodo of METODOS) {
    const op = operaciones[metodo];
    if (!op) continue;
    const modulo = (op.tags && op.tags[0]) || "Otros";
    if (!carpetas.has(modulo)) carpetas.set(modulo, []);
    carpetas.get(modulo).push(peticion(ruta, metodo, op));
  }
}

const descripcionModulo = (nombre) => {
  const tag = (spec.tags || []).find((t) => t.name === nombre);
  return tag ? tag.description : "";
};

const coleccion = {
  info: {
    name: "Mercado Artesanal API",
    description:
      `${spec.info.description}\n\nGenerada desde la documentación OpenAPI con node scripts/generar-postman.js. ` +
      "Ejecuta primero Autenticación > Inicia sesión: guarda el token en {{token}}. " +
      "Las peticiones POST, PUT, PATCH y DELETE modifican la base compartida: no corras la colección completa con el Runner.",
    schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
  },
  item: [...carpetas]
    .filter(([, items]) => items.length)
    .map(([nombre, items]) => ({ name: nombre, description: descripcionModulo(nombre), item: items })),
  variable: [
    { key: "baseUrl", value: URL_PRODUCCION, type: "string" },
    { key: "token", value: "", type: "string" },
  ],
};

const destino = path.join(RAIZ, "api", "mercado-artesanal.postman_collection.json");
fs.mkdirSync(path.dirname(destino), { recursive: true });
fs.writeFileSync(destino, JSON.stringify(coleccion, null, 2) + "\n");
const total = coleccion.item.reduce((n, c) => n + c.item.length, 0);
console.log(`Listo: ${path.relative(RAIZ, destino)} (${coleccion.item.length} módulos, ${total} peticiones)`);
