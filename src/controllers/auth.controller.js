const authService = require("../services/auth.service");

const registrar = async (req, res) => {
  res.status(201).json(await authService.registrar(req.body || {}));
};

const login = async (req, res) => {
  res.json(await authService.login(req.body || {}));
};

const perfil = async (req, res) => {
  res.json(await authService.perfil(req.usuario.id));
};

const actualizarPerfil = async (req, res) => {
  res.json(await authService.actualizarPerfil(req.usuario.id, req.body || {}));
};

const cambiarPassword = async (req, res) => {
  await authService.cambiarPassword(req.usuario.id, req.body || {});
  res.status(204).end();
};

module.exports = { registrar, login, perfil, actualizarPerfil, cambiarPassword };
