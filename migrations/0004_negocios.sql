-- Propuestas, contratos con vencimiento, rol del interlocutor y unificación de duplicados.
-- Solo agrega: no cambia ni borra nada de lo que ya existe.
-- OJO: estas tablas NO van en ESQUEMA (lib/servidor/sql.ts). Se leen y escriben por
-- /api/negocios y /api/duplicados, que ocultan los montos a quien no es responsable.

CREATE TABLE IF NOT EXISTS propuestas (
  id               TEXT PRIMARY KEY,
  nombre           TEXT NOT NULL,
  contacto_id      TEXT NOT NULL,
  manager_id       TEXT NOT NULL,
  etapa            TEXT NOT NULL DEFAULT 'preparacion',
  monto            REAL,
  moneda           TEXT NOT NULL DEFAULT 'USD',
  fecha_envio      TEXT,
  ultima_respuesta TEXT,
  proximo_paso     TEXT,
  proxima_fecha    TEXT,
  motivo           TEXT,
  motivo_detalle   TEXT,
  fecha_cierre     TEXT,
  notas            TEXT,
  proyecto_id      TEXT,
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  editado_en       TEXT
);
CREATE INDEX IF NOT EXISTS idx_propuestas_contacto ON propuestas (contacto_id);
CREATE INDEX IF NOT EXISTS idx_propuestas_manager ON propuestas (manager_id);

CREATE TABLE IF NOT EXISTS contratos (
  id           TEXT PRIMARY KEY,
  nombre       TEXT NOT NULL,
  contacto_id  TEXT NOT NULL,
  manager_id   TEXT NOT NULL,
  propuesta_id TEXT,
  tipo         TEXT NOT NULL DEFAULT 'contrato',
  estado       TEXT NOT NULL DEFAULT 'vigente',
  fecha_inicio TEXT,
  fecha_fin    TEXT NOT NULL,
  aviso_dias   INTEGER NOT NULL DEFAULT 30,
  doc_adenda   TEXT NOT NULL DEFAULT 'no_aplica',
  doc_oc       TEXT NOT NULL DEFAULT 'no_aplica',
  doc_firma    TEXT NOT NULL DEFAULT 'pendiente',
  proximo_paso TEXT,
  monto        REAL,
  moneda       TEXT NOT NULL DEFAULT 'USD',
  notas        TEXT,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  editado_en   TEXT
);
CREATE INDEX IF NOT EXISTS idx_contratos_contacto ON contratos (contacto_id);
CREATE INDEX IF NOT EXISTS idx_contratos_manager ON contratos (manager_id);
CREATE INDEX IF NOT EXISTS idx_contratos_fin ON contratos (fecha_fin);

-- Quién decide, influye, usa o compra en cada cliente
ALTER TABLE contactos ADD COLUMN rol_compra TEXT;

-- Rastro de cada unificación: "detalle" guarda lo necesario para deshacerla
CREATE TABLE IF NOT EXISTS fusiones (
  id            TEXT PRIMARY KEY,
  principal_id  TEXT NOT NULL,
  duplicado_id  TEXT NOT NULL,
  hecho_por     TEXT NOT NULL,
  hecho_en      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  detalle       TEXT NOT NULL,
  revertido_en  TEXT,
  revertido_por TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_fusiones_activa ON fusiones (duplicado_id) WHERE revertido_en IS NULL;

-- Pares que alguien ya revisó y son personas distintas (a_id < b_id)
CREATE TABLE IF NOT EXISTS duplicados_descartados (
  a_id      TEXT NOT NULL,
  b_id      TEXT NOT NULL,
  hecho_por TEXT NOT NULL,
  hecho_en  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (a_id, b_id)
);
