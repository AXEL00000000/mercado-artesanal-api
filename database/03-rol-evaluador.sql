-- =============================================================
-- Mercado Artesanal · Rol evaluador
-- Rol que revisa talleres, registro de quién y cuándo revisó cada
-- taller, y cuenta de prueba evaluador@example.com (demo12345).
-- Se puede correr más de una vez.
-- =============================================================

ALTER TABLE usuario DROP CONSTRAINT IF EXISTS usuario_rol_check;
ALTER TABLE usuario ADD CONSTRAINT usuario_rol_check
  CHECK (rol IN ('usuario', 'admin', 'evaluador'));

ALTER TABLE productor ADD COLUMN IF NOT EXISTS revisado_por BIGINT REFERENCES usuario (id) ON DELETE SET NULL;
ALTER TABLE productor ADD COLUMN IF NOT EXISTS revisado_en  TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_productor_revisado_por ON productor (revisado_por);

INSERT INTO usuario (nombre, email, password_hash, rol) VALUES
  ('Evaluador', 'evaluador@example.com', '$2b$10$GfEGS95pnnqJCCZpsYJkjuYLQeNq6lWLajbAxli6zjJEzEgK4Vvi2', 'evaluador')
ON CONFLICT (email) DO NOTHING;
