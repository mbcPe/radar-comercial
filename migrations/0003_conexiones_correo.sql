-- Conexión de cada persona con su buzón de Outlook (solo lectura).
-- Se guarda únicamente el refresh token CIFRADO (AES-GCM, secreto CORREO_CLAVE);
-- nunca el access token ni contenido de correos.
-- OJO: esta tabla NO va en ESQUEMA (lib/servidor/sql.ts): /api/db no debe verla.

CREATE TABLE IF NOT EXISTS conexiones_correo (
  manager_id      TEXT PRIMARY KEY,
  buzon           TEXT NOT NULL,
  microsoft_id    TEXT NOT NULL,
  refresh_cifrado TEXT NOT NULL,
  alcance         TEXT,
  creado          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  actualizado     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
