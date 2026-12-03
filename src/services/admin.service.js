const Productor = require("../models/productor.model");
const Usuario = require("../models/usuario.model");
const HttpError = require("../utils/HttpError");
const { validarId, esTextoVacio } = require("../utils/validaciones");

const ESTADOS = ["pendiente", "aprobado", "rechazado"];
const DECISIONES = ["aprobado", "rechazado"];
const ROLES_ASIGNABLES = ["evaluador", "usuario"];
const MOTIVO_MAXIMO = 500;
const BUSQUEDA_MAXIMA = 100;

const listarProductores = async ({ estado } = {}) => {
  if (estado !== undefined && !ESTADOS.includes(estado)) {
    throw new HttpError(400, `estado debe ser uno de: ${ESTADOS.join(", ")}`);
  }
  return Productor.listarParaAdmin({ estado });
};

const decidirProductor = async (revisor, idTexto, { estado, motivo } = {}) => {
  const id = validarId(idTexto);
  if (!DECISIONES.includes(estado)) throw new HttpError(400, "estado debe ser aprobado o rechazado");
  if (estado === "rechazado") {
    if (esTextoVacio(motivo)) throw new HttpError(400, "motivo es obligatorio al rechazar un taller");
    if (motivo.trim().length > MOTIVO_MAXIMO) throw new HttpError(400, `motivo no puede pasar de ${MOTIVO_MAXIMO} caracteres`);
  }

  const taller = await Productor.buscarTallerPorId(id);
  if (!taller) throw new HttpError(404, "Taller no encontrado");
  if (taller.usuario_id === revisor.id) throw new HttpError(403, "No puedes revisar tu propio taller");

  await Productor.cambiarEstado(id, {
    estado,
    motivo: estado === "rechazado" ? motivo.trim() : null,
    revisorId: revisor.id,
  });
  return Productor.buscarParaAdmin(id);
};

const listarUsuarios = async ({ rol, q } = {}) => {
  if (rol !== undefined && !ROLES_ASIGNABLES.includes(rol)) {
    throw new HttpError(400, `rol debe ser uno de: ${ROLES_ASIGNABLES.join(", ")}`);
  }
  if (q !== undefined && (typeof q !== "string" || q.trim().length > BUSQUEDA_MAXIMA)) {
    throw new HttpError(400, `q debe ser texto de hasta ${BUSQUEDA_MAXIMA} caracteres`);
  }
  return Usuario.listarParaAdmin({ rol, q: q && q.trim() });
};

const buscarUsuario = async (idTexto) => {
  const usuario = await Usuario.buscarParaAdmin(validarId(idTexto));
  if (!usuario) throw new HttpError(404, "Usuario no encontrado");
  return usuario;
};

const cambiarRol = async (idTexto, { rol } = {}) => {
  const id = validarId(idTexto);
  if (!ROLES_ASIGNABLES.includes(rol)) throw new HttpError(400, "rol debe ser evaluador o usuario");
  const usuario = await buscarUsuario(id);
  if (usuario.rol === "admin") throw new HttpError(403, "No se puede cambiar el rol de un administrador");
  if (usuario.rol === rol) return usuario;

  const actualizado = await Usuario.cambiarRol(id, rol);
  if (!actualizado) throw new HttpError(409, "Un usuario con taller no puede ser evaluador");
  return actualizado;
};

const listarRevisiones = async (idTexto) => {
  const usuario = await buscarUsuario(idTexto);
  return Productor.listarRevisadosPor(usuario.id);
};

module.exports = { listarProductores, decidirProductor, listarUsuarios, cambiarRol, listarRevisiones };
