const jwt = require("jsonwebtoken");
const HttpError = require("../utils/HttpError");
const Usuario = require("../models/usuario.model");

// Verifica el token "Authorization: Bearer <token>" y deja el usuario en req.usuario
const autenticar = (req, res, next) => {
  const [tipo, token] = (req.headers.authorization || "").split(" ");
  if (tipo !== "Bearer" || !token) {
    throw new HttpError(401, "Falta el token de acceso");
  }

  try {
    const datos = jwt.verify(token, process.env.JWT_SECRET);
    req.usuario = { id: datos.sub, rol: datos.rol };
    next();
  } catch {
    throw new HttpError(401, "Token inválido o expirado");
  }
};

// Si llega un token válido deja el usuario en req.usuario; si no, sigue sin usuario.
const autenticarOpcional = (req, res, next) => {
  const [tipo, token] = (req.headers.authorization || "").split(" ");
  if (tipo === "Bearer" && token) {
    try {
      const datos = jwt.verify(token, process.env.JWT_SECRET);
      req.usuario = { id: datos.sub, rol: datos.rol };
    } catch {
      req.usuario = undefined;
    }
  }
  next();
};

// Solo deja pasar a los roles indicados, con el rol vigente en la base. Va después de autenticar.
const permitirRoles = (...roles) => async (req, res, next) => {
  const actual = await Usuario.buscarRol(req.usuario.id);
  if (!actual || !actual.activo || !roles.includes(actual.rol)) {
    throw new HttpError(403, "No tienes permiso para esta acción");
  }
  req.usuario.rol = actual.rol;
  next();
};

module.exports = { autenticar, autenticarOpcional, permitirRoles };
