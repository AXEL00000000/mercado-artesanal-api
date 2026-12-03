const { Router } = require("express");
const { registrar, login, perfil, actualizarPerfil, cambiarPassword } = require("../controllers/auth.controller");
const { autenticar } = require("../middlewares/auth.middleware");

const router = Router();

/**
 * @openapi
 * tags:
 *   - name: Autenticación
 *     description: Registro, inicio de sesión y perfil del usuario
 *
 * components:
 *   schemas:
 *     Usuario:
 *       type: object
 *       properties:
 *         id: { type: integer, example: 1 }
 *         nombre: { type: string, example: Catalina Pérez }
 *         email: { type: string, example: catalina@correo.com }
 *         telefono: { type: string, example: "9511234567" }
 *         rol: { type: string, enum: [usuario, evaluador, admin], example: usuario }
 *     Sesion:
 *       type: object
 *       properties:
 *         usuario: { $ref: '#/components/schemas/Usuario' }
 *         token: { type: string, example: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9... }
 *
 * /api/auth/registro:
 *   post:
 *     tags: [Autenticación]
 *     summary: Crea una cuenta nueva y devuelve su token
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [nombre, email, password]
 *             properties:
 *               nombre: { type: string, example: Catalina Pérez }
 *               email: { type: string, example: catalina@correo.com }
 *               password: { type: string, minLength: 8, example: barronegro2026 }
 *               telefono: { type: string, example: "9511234567" }
 *     responses:
 *       201:
 *         description: Cuenta creada
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Sesion' }
 *       400:
 *         description: Datos inválidos
 *         content:
 *           application/json:
 *             example: { error: "Datos inválidos", detalles: ["email no es válido", "password debe tener al menos 8 caracteres"] }
 *       409:
 *         description: Ya existe una cuenta con ese email
 *         content:
 *           application/json:
 *             example: { error: "Ya existe una cuenta con ese email" }
 *
 * /api/auth/login:
 *   post:
 *     tags: [Autenticación]
 *     summary: Inicia sesión y devuelve un token JWT
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email: { type: string, example: catalina@example.com }
 *               password: { type: string, example: demo12345 }
 *     responses:
 *       200:
 *         description: Sesión iniciada
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Sesion' }
 *       401:
 *         description: Email o contraseña incorrectos
 *         content:
 *           application/json:
 *             example: { error: "Email o contraseña incorrectos" }
 *       403:
 *         description: La cuenta está desactivada
 *         content:
 *           application/json:
 *             example: { error: "La cuenta está desactivada" }
 *
 * /api/auth/perfil:
 *   get:
 *     tags: [Autenticación]
 *     summary: Datos del usuario que inició sesión, con su taller si tiene
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Perfil del usuario
 *         content:
 *           application/json:
 *             example:
 *               id: 1
 *               nombre: Catalina Pérez
 *               email: catalina@correo.com
 *               telefono: "9511234567"
 *               rol: usuario
 *               productor: { id: 1, nombre_taller: Barro Negro Doña Catalina, estado_verificacion: aprobado }
 *       401:
 *         description: Falta el token o no es válido
 *         content:
 *           application/json:
 *             example: { error: "Falta el token de acceso" }
 *   put:
 *     tags: [Autenticación]
 *     summary: Edita el nombre y el teléfono del usuario que inició sesión
 *     description: >
 *       Solo se cambian los campos enviados. telefono en null o "" lo borra.
 *       El correo y el rol no se cambian por aquí.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               nombre: { type: string, maxLength: 120, example: Catalina Pérez López }
 *               telefono: { type: string, nullable: true, description: Solo dígitos, de 10 a 15, example: "9511234567" }
 *     responses:
 *       200:
 *         description: Perfil actualizado, con el mismo formato que GET /api/auth/perfil
 *         content:
 *           application/json:
 *             example:
 *               id: 4
 *               nombre: Catalina Pérez López
 *               email: catalina@example.com
 *               telefono: "9511234567"
 *               rol: usuario
 *               productor: { id: 2, nombre_taller: Barro Negro Doña Catalina, estado_verificacion: aprobado }
 *       400:
 *         description: Datos inválidos, cuerpo vacío o se intentó cambiar el correo o el rol
 *         content:
 *           application/json:
 *             examples:
 *               datos:
 *                 value: { error: "Datos inválidos", detalles: ["telefono debe tener solo dígitos (10 a 15)"] }
 *               correoRol:
 *                 value: { error: "Datos inválidos", detalles: ["email y rol no se pueden cambiar aquí"] }
 *               vacio:
 *                 value: { error: "No enviaste ningún campo para actualizar" }
 *       401:
 *         description: Falta el token o no es válido
 *         content:
 *           application/json:
 *             example: { error: "Falta el token de acceso" }
 *
 * /api/auth/password:
 *   put:
 *     tags: [Autenticación]
 *     summary: Cambia la contraseña del usuario que inició sesión
 *     description: Pide la contraseña actual. La nueva debe tener al menos 8 caracteres y ser distinta de la actual.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [actual, nueva]
 *             properties:
 *               actual: { type: string, example: demo12345 }
 *               nueva: { type: string, minLength: 8, example: barronegro2026 }
 *     responses:
 *       204:
 *         description: Contraseña cambiada
 *       400:
 *         description: Falta la actual o la nueva no es válida
 *         content:
 *           application/json:
 *             examples:
 *               sinActual:
 *                 value: { error: "actual es obligatoria" }
 *               corta:
 *                 value: { error: "La nueva contraseña debe tener al menos 8 caracteres" }
 *               igual:
 *                 value: { error: "La nueva contraseña debe ser distinta de la actual" }
 *       401:
 *         description: Falta el token, no es válido o la contraseña actual no coincide
 *         content:
 *           application/json:
 *             examples:
 *               actual:
 *                 value: { error: "La contraseña actual no es correcta" }
 *               token:
 *                 value: { error: "Falta el token de acceso" }
 */
router.post("/registro", registrar);
router.post("/login", login);
router.get("/perfil", autenticar, perfil);
router.put("/perfil", autenticar, actualizarPerfil);
router.put("/password", autenticar, cambiarPassword);

module.exports = router;
