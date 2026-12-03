const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const Usuario = require("../models/usuario.model");
const HttpError = require("../utils/HttpError");

const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TELEFONO_VALIDO = /^[0-9]{10,15}$/;

const generarToken = (usuario) =>
  jwt.sign({ sub: usuario.id, rol: usuario.rol }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });

const registrar = async ({ nombre, email, password, telefono }) => {
  const errores = [];
  if (!nombre || !nombre.trim()) errores.push("nombre es obligatorio");
  if (!email || !EMAIL_VALIDO.test(email.trim())) errores.push("email no es válido");
  if (!password || password.length < 8) errores.push("password debe tener al menos 8 caracteres");
  if (telefono && !TELEFONO_VALIDO.test(telefono)) errores.push("telefono debe tener solo dígitos (10 a 15)");
  if (errores.length) throw new HttpError(400, "Datos inválidos", errores);

  const emailNormalizado = email.trim().toLowerCase();
  if (await Usuario.buscarPorEmail(emailNormalizado)) {
    throw new HttpError(409, "Ya existe una cuenta con ese email");
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const usuario = await Usuario.crear({
    nombre: nombre.trim(),
    email: emailNormalizado,
    passwordHash,
    telefono,
  });

  return { usuario, token: generarToken(usuario) };
};

const login = async ({ email, password }) => {
  if (!email || !password) throw new HttpError(400, "email y password son obligatorios");

  const usuario = await Usuario.buscarPorEmail(email.trim().toLowerCase());
  const coincide = usuario && (await bcrypt.compare(password, usuario.password_hash));
  if (!coincide) throw new HttpError(401, "Email o contraseña incorrectos");
  if (!usuario.activo) throw new HttpError(403, "La cuenta está desactivada");

  const { password_hash, activo, ...datos } = usuario;
  return { usuario: datos, token: generarToken(usuario) };
};

const perfil = async (id) => {
  const usuario = await Usuario.buscarPorId(id);
  if (!usuario) throw new HttpError(404, "Usuario no encontrado");
  return usuario;
};

const NOMBRE_MAXIMO = 120;
const PASSWORD_MINIMO = 8;

// Solo nombre y telefono; telefono null o "" lo borra
const actualizarPerfil = async (id, datos) => {
  const errores = [];
  const limpio = {};
  if (datos.email !== undefined || datos.rol !== undefined) errores.push("email y rol no se pueden cambiar aquí");
  if (datos.nombre !== undefined) {
    if (typeof datos.nombre !== "string" || !datos.nombre.trim()) errores.push("nombre no puede estar vacío");
    else if (datos.nombre.trim().length > NOMBRE_MAXIMO) errores.push(`nombre no puede pasar de ${NOMBRE_MAXIMO} caracteres`);
    else limpio.nombre = datos.nombre.trim();
  }
  if (datos.telefono !== undefined) {
    if (datos.telefono === null || datos.telefono === "") limpio.telefono = null;
    else if (typeof datos.telefono !== "string" || !TELEFONO_VALIDO.test(datos.telefono)) errores.push("telefono debe tener solo dígitos (10 a 15)");
    else limpio.telefono = datos.telefono;
  }
  if (errores.length) throw new HttpError(400, "Datos inválidos", errores);
  if (!Object.keys(limpio).length) throw new HttpError(400, "No enviaste ningún campo para actualizar");

  await Usuario.actualizarPerfil(id, limpio);
  return perfil(id);
};

const cambiarPassword = async (id, { actual, nueva }) => {
  if (typeof actual !== "string" || !actual) throw new HttpError(400, "actual es obligatoria");
  if (typeof nueva !== "string" || nueva.length < PASSWORD_MINIMO) {
    throw new HttpError(400, `La nueva contraseña debe tener al menos ${PASSWORD_MINIMO} caracteres`);
  }
  if (nueva === actual) throw new HttpError(400, "La nueva contraseña debe ser distinta de la actual");

  const hash = await Usuario.buscarHash(id);
  if (!hash) throw new HttpError(404, "Usuario no encontrado");
  if (!(await bcrypt.compare(actual, hash))) throw new HttpError(401, "La contraseña actual no es correcta");

  await Usuario.cambiarPassword(id, await bcrypt.hash(nueva, 10));
};

module.exports = { registrar, login, perfil, actualizarPerfil, cambiarPassword };
