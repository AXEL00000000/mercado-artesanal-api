const { Router } = require("express");
const c = require("../controllers/admin.controller");
const { autenticar, permitirRoles } = require("../middlewares/auth.middleware");

const router = Router();

/**
 * @openapi
 * tags:
 *   - name: Administración
 *     description: >
 *       Revisión de talleres (roles admin y evaluador) y gestión de evaluadores (solo admin).
 *       Los catálogos de categorías y comunidades se administran en sus propias rutas, solo con rol admin.
 *
 * components:
 *   schemas:
 *     Revisor:
 *       type: object
 *       nullable: true
 *       description: Quién aprobó o rechazó el taller por última vez; null si nadie lo ha revisado desde su última edición
 *       properties:
 *         id: { type: integer, example: 13 }
 *         nombre: { type: string, example: Evaluador }
 *         email: { type: string, example: evaluador@example.com }
 *     TallerAdmin:
 *       allOf:
 *         - $ref: '#/components/schemas/MiTaller'
 *         - type: object
 *           properties:
 *             artesano:
 *               type: object
 *               properties:
 *                 id: { type: integer, example: 6 }
 *                 nombre: { type: string, example: Prueba Artesano }
 *                 email: { type: string, example: artesano@example.com }
 *                 telefono: { type: string, nullable: true, example: "9510000000" }
 *             total_productos: { type: integer, description: Activos e inactivos, sin contar los eliminados, example: 4 }
 *             revisor: { $ref: '#/components/schemas/Revisor' }
 *             revisado_en: { type: string, format: date-time, nullable: true, example: "2026-12-03T17:20:00.000Z" }
 *     UsuarioAdmin:
 *       type: object
 *       properties:
 *         id: { type: integer, example: 7 }
 *         nombre: { type: string, example: Leonardo Fuentes }
 *         email: { type: string, example: leonardo@example.com }
 *         rol: { type: string, enum: [usuario, evaluador, admin], example: evaluador }
 *         created_at: { type: string, format: date-time, example: "2026-11-23T06:00:00.000Z" }
 *         tiene_taller: { type: boolean, description: Si tiene un taller registrado; con taller no puede ser evaluador, example: false }
 *
 * /api/admin/productores:
 *   get:
 *     tags: [Administración]
 *     summary: Lista los talleres en cualquier estado, del más antiguo al más nuevo (admin o evaluador)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: query, name: estado, schema: { type: string, enum: [pendiente, aprobado, rechazado] }, example: pendiente }
 *     responses:
 *       200:
 *         description: Talleres con los datos de contacto del artesano y de quien los revisó
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items: { $ref: '#/components/schemas/TallerAdmin' }
 *       400:
 *         description: El estado no es válido
 *         content:
 *           application/json:
 *             example: { error: "estado debe ser uno de: pendiente, aprobado, rechazado" }
 *       401:
 *         description: Falta el token o no es válido
 *         content:
 *           application/json:
 *             example: { error: "Falta el token de acceso" }
 *       403:
 *         description: El usuario no es admin ni evaluador
 *         content:
 *           application/json:
 *             example: { error: "No tienes permiso para esta acción" }
 *
 * /api/admin/productores/{id}:
 *   patch:
 *     tags: [Administración]
 *     summary: Aprueba o rechaza un taller (admin o evaluador)
 *     description: >
 *       Solo los talleres aprobados aparecen en el catálogo público. Al rechazar es obligatorio el motivo,
 *       que el artesano ve en GET /api/mi-taller; al aprobar, el motivo anterior se borra.
 *       Se guarda quién hizo la revisión y cuándo. Nadie puede revisar su propio taller.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer }, example: 4 }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [estado]
 *             properties:
 *               estado: { type: string, enum: [aprobado, rechazado], example: rechazado }
 *               motivo: { type: string, maxLength: 500, description: Obligatorio si estado es rechazado, example: Las fotos del taller no muestran piezas propias. }
 *     responses:
 *       200:
 *         description: Taller con su nuevo estado, motivo_rechazo y revisor
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/TallerAdmin' }
 *             example:
 *               id: 4
 *               nombre_taller: Taller de Prueba
 *               estado_verificacion: rechazado
 *               motivo_rechazo: Las fotos del taller no muestran piezas propias.
 *               revisor: { id: 13, nombre: Evaluador, email: evaluador@example.com }
 *               revisado_en: "2026-12-03T17:20:00.000Z"
 *       400:
 *         description: El estado, el motivo o el id no son válidos
 *         content:
 *           application/json:
 *             examples:
 *               estado:
 *                 value: { error: "estado debe ser aprobado o rechazado" }
 *               sinMotivo:
 *                 value: { error: "motivo es obligatorio al rechazar un taller" }
 *               motivoLargo:
 *                 value: { error: "motivo no puede pasar de 500 caracteres" }
 *       401:
 *         description: Falta el token o no es válido
 *         content:
 *           application/json:
 *             example: { error: "Falta el token de acceso" }
 *       403:
 *         description: El usuario no es admin ni evaluador, o el taller es suyo
 *         content:
 *           application/json:
 *             examples:
 *               sinPermiso:
 *                 value: { error: "No tienes permiso para esta acción" }
 *               propio:
 *                 value: { error: "No puedes revisar tu propio taller" }
 *       404:
 *         description: No existe el taller
 *         content:
 *           application/json:
 *             example: { error: "Taller no encontrado" }
 *
 * /api/admin/usuarios:
 *   get:
 *     tags: [Administración]
 *     summary: Lista usuarios para asignar o quitar el rol de evaluador (solo admin)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: query, name: rol, schema: { type: string, enum: [evaluador, usuario] }, example: evaluador }
 *       - { in: query, name: q, schema: { type: string, maxLength: 100 }, description: Busca en nombre o correo, example: leonardo }
 *     responses:
 *       200:
 *         description: Usuarios ordenados por nombre
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items: { $ref: '#/components/schemas/UsuarioAdmin' }
 *       400:
 *         description: El rol o el texto de búsqueda no son válidos
 *         content:
 *           application/json:
 *             examples:
 *               rol:
 *                 value: { error: "rol debe ser uno de: evaluador, usuario" }
 *               busqueda:
 *                 value: { error: "q debe ser texto de hasta 100 caracteres" }
 *       401:
 *         description: Falta el token o no es válido
 *         content:
 *           application/json:
 *             example: { error: "Falta el token de acceso" }
 *       403:
 *         description: El usuario no es admin
 *         content:
 *           application/json:
 *             example: { error: "No tienes permiso para esta acción" }
 *
 * /api/admin/usuarios/{id}/rol:
 *   patch:
 *     tags: [Administración]
 *     summary: Da o quita el rol de evaluador a un usuario (solo admin)
 *     description: >
 *       Solo se asignan los roles evaluador y usuario; el rol admin no se puede asignar ni quitar.
 *       Un usuario con taller no puede ser evaluador.
 *       El cambio aplica de inmediato, aunque la persona tenga una sesión abierta.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer }, example: 7 }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [rol]
 *             properties:
 *               rol: { type: string, enum: [evaluador, usuario], example: evaluador }
 *     responses:
 *       200:
 *         description: Usuario con su nuevo rol
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/UsuarioAdmin' }
 *       400:
 *         description: El rol o el id no son válidos
 *         content:
 *           application/json:
 *             examples:
 *               rol:
 *                 value: { error: "rol debe ser evaluador o usuario" }
 *               id:
 *                 value: { error: "El id debe ser un número entero positivo" }
 *       401:
 *         description: Falta el token o no es válido
 *         content:
 *           application/json:
 *             example: { error: "Falta el token de acceso" }
 *       403:
 *         description: Quien llama no es admin, o el usuario es un administrador
 *         content:
 *           application/json:
 *             examples:
 *               sinPermiso:
 *                 value: { error: "No tienes permiso para esta acción" }
 *               esAdmin:
 *                 value: { error: "No se puede cambiar el rol de un administrador" }
 *       404:
 *         description: No existe el usuario
 *         content:
 *           application/json:
 *             example: { error: "Usuario no encontrado" }
 *       409:
 *         description: Se intentó dar el rol evaluador a un usuario con taller
 *         content:
 *           application/json:
 *             example: { error: "Un usuario con taller no puede ser evaluador" }
 *
 * /api/admin/usuarios/{id}/revisiones:
 *   get:
 *     tags: [Administración]
 *     summary: Talleres cuya revisión vigente hizo ese usuario (solo admin)
 *     description: >
 *       Cada taller guarda solo su última revisión: si otra persona lo revisa después, o el taller
 *       vuelve a pendiente por una edición, deja de aparecer en esta lista.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer }, example: 13 }
 *     responses:
 *       200:
 *         description: Talleres revisados, del más reciente al más antiguo
 *         content:
 *           application/json:
 *             example:
 *               - { id: 4, nombre_taller: Taller de Prueba, estado_verificacion: rechazado, motivo_rechazo: Las fotos del taller no muestran piezas propias., revisado_en: "2026-12-03T17:20:00.000Z" }
 *               - { id: 2, nombre_taller: Barro Negro Doña Catalina, estado_verificacion: aprobado, motivo_rechazo: null, revisado_en: "2026-12-02T10:05:00.000Z" }
 *       400:
 *         description: El id no es válido
 *         content:
 *           application/json:
 *             example: { error: "El id debe ser un número entero positivo" }
 *       401:
 *         description: Falta el token o no es válido
 *         content:
 *           application/json:
 *             example: { error: "Falta el token de acceso" }
 *       403:
 *         description: El usuario no es admin
 *         content:
 *           application/json:
 *             example: { error: "No tienes permiso para esta acción" }
 *       404:
 *         description: No existe el usuario
 *         content:
 *           application/json:
 *             example: { error: "Usuario no encontrado" }
 */
router.use(autenticar);

router.get("/productores", permitirRoles("admin", "evaluador"), c.listarProductores);
router.patch("/productores/:id", permitirRoles("admin", "evaluador"), c.decidirProductor);

router.get("/usuarios", permitirRoles("admin"), c.listarUsuarios);
router.patch("/usuarios/:id/rol", permitirRoles("admin"), c.cambiarRol);
router.get("/usuarios/:id/revisiones", permitirRoles("admin"), c.listarRevisiones);

module.exports = router;
