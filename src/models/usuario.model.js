const { query } = require("../config/db");

const crear = async ({ nombre, email, passwordHash, telefono }) => {
  const { rows } = await query(
    `INSERT INTO usuario (nombre, email, password_hash, telefono)
     VALUES ($1, $2, $3, $4)
     RETURNING id, nombre, email, telefono, rol, created_at`,
    [nombre, email, passwordHash, telefono || null]
  );
  return rows[0];
};

// Incluye password_hash: solo para el login
const buscarPorEmail = async (email) => {
  const { rows } = await query(
    `SELECT id, nombre, email, password_hash, telefono, rol, activo
       FROM usuario
      WHERE email = $1`,
    [email]
  );
  return rows[0] || null;
};

// Usuario con su taller, si tiene
const buscarPorId = async (id) => {
  const { rows } = await query(
    `SELECT u.id, u.nombre, u.email, u.telefono, u.rol, u.activo, u.created_at,
            pr.id AS productor_id, pr.nombre_taller, pr.estado_verificacion
       FROM usuario u
       LEFT JOIN productor pr ON pr.usuario_id = u.id
      WHERE u.id = $1`,
    [id]
  );
  const fila = rows[0];
  if (!fila) return null;

  const { productor_id, nombre_taller, estado_verificacion, ...usuario } = fila;
  usuario.productor = productor_id
    ? { id: productor_id, nombre_taller, estado_verificacion }
    : null;
  return usuario;
};

// Rol vigente en la base; el del token puede estar desactualizado
const buscarRol = async (id) => {
  const { rows } = await query("SELECT rol, activo FROM usuario WHERE id = $1", [id]);
  return rows[0] || null;
};

const CAMPOS_ADMIN = `u.id, u.nombre, u.email, u.rol, u.created_at,
  EXISTS (SELECT 1 FROM productor pr WHERE pr.usuario_id = u.id) AS tiene_taller`;

// Usuarios por rol y por texto en nombre o correo
const listarParaAdmin = async ({ rol, q }) => {
  const { rows } = await query(
    `SELECT ${CAMPOS_ADMIN}
       FROM usuario u
      WHERE ($1::text IS NULL OR u.rol = $1)
        AND ($2::text IS NULL OR u.nombre ILIKE $2 OR u.email ILIKE $2)
      ORDER BY u.nombre, u.id`,
    [rol || null, q ? `%${q}%` : null]
  );
  return rows;
};

const buscarParaAdmin = async (id) => {
  const { rows } = await query(`SELECT ${CAMPOS_ADMIN} FROM usuario u WHERE u.id = $1`, [id]);
  return rows[0] || null;
};

// No asigna 'evaluador' si el usuario tiene taller; en ese caso devuelve null
const cambiarRol = async (id, rol) => {
  const { rows } = await query(
    `UPDATE usuario u SET rol = $2
      WHERE u.id = $1
        AND ($2 <> 'evaluador' OR NOT EXISTS (SELECT 1 FROM productor pr WHERE pr.usuario_id = u.id))
     RETURNING ${CAMPOS_ADMIN}`,
    [id, rol]
  );
  return rows[0] || null;
};

const actualizarPerfil = async (id, cambios) => {
  const columnas = ["nombre", "telefono"].filter((c) => cambios[c] !== undefined);
  const sets = columnas.map((c, i) => `${c} = $${i + 2}`);
  await query(`UPDATE usuario SET ${sets.join(", ")} WHERE id = $1`, [id, ...columnas.map((c) => cambios[c])]);
};

// Solo para verificar la contraseña actual
const buscarHash = async (id) => {
  const { rows } = await query("SELECT password_hash FROM usuario WHERE id = $1", [id]);
  return rows[0] ? rows[0].password_hash : null;
};

const cambiarPassword = (id, passwordHash) =>
  query("UPDATE usuario SET password_hash = $2 WHERE id = $1", [id, passwordHash]);

module.exports = {
  crear, buscarPorEmail, buscarPorId, buscarRol, actualizarPerfil, buscarHash, cambiarPassword, listarParaAdmin, buscarParaAdmin, cambiarRol };
