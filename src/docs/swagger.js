// Especificación OpenAPI. Cada archivo de rutas documenta sus endpoints
// con comentarios @openapi, y aquí se juntan.
const swaggerJsdoc = require("swagger-jsdoc");

const opciones = {
  definition: {
    openapi: "3.0.3",
    info: {
      title: "Mercado Artesanal API",
      version: "1.0.0",
      description: [
        "API REST del marketplace de artesanía de comunidades de Oaxaca. La consumen el sitio web (Vue) y la app móvil (Ionic).",
        "",
        "**Roles**",
        "",
        "- **usuario**: cualquier cuenta. Compra, consulta por WhatsApp y puede registrar un taller; con taller, administra sus productos, entregas y ventas en /api/mi-taller.",
        "- **evaluador**: compra y consulta como cualquier usuario y revisa talleres en /api/admin/productores (listar, aprobar y rechazar). No puede tener taller: no puede registrar uno, y a un usuario con taller no se le puede dar este rol.",
        "- **admin**: todo lo del evaluador, más los catálogos de categorías y comunidades y la gestión de evaluadores en /api/admin/usuarios.",
        "",
        "Los permisos de evaluador y admin se revisan contra el rol vigente en la base, así que un cambio de rol aplica de inmediato.",
        "",
        "**Errores**: código HTTP y cuerpo `{ error, detalles? }`.",
      ].join("\n"),
    },
    servers: [{ url: "/", description: "Este servidor" }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
          description: "Token de POST /api/auth/login o /api/auth/registro. Dura lo que indique JWT_EXPIRES_IN (7 días por defecto).",
        },
      },
      schemas: {
        Error: {
          type: "object",
          properties: {
            error: { type: "string", example: "Mensaje del error" },
          },
        },
      },
    },
  },
  apis: ["./src/routes/*.js"],
};

module.exports = swaggerJsdoc(opciones);
