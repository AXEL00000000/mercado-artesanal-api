const adminService = require("../services/admin.service");

const listarProductores = async (req, res) => {
  res.json(await adminService.listarProductores(req.query));
};

const decidirProductor = async (req, res) => {
  res.json(await adminService.decidirProductor(req.usuario, req.params.id, req.body || {}));
};

const listarUsuarios = async (req, res) => {
  res.json(await adminService.listarUsuarios(req.query));
};

const cambiarRol = async (req, res) => {
  res.json(await adminService.cambiarRol(req.params.id, req.body || {}));
};

const listarRevisiones = async (req, res) => {
  res.json(await adminService.listarRevisiones(req.params.id));
};

module.exports = { listarProductores, decidirProductor, listarUsuarios, cambiarRol, listarRevisiones };
