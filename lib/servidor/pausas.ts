/**
 * Fin de las pausas: el contacto en pausa vuelve solo a la agenda el día que
 * eligió su responsable ("Reactivar a partir de").
 *
 * Se guarda en la base, y no se calcula en cada pantalla, para que la agenda,
 * el dashboard, el equipo y el correo semanal vean lo mismo. Corre al iniciar
 * sesión y antes del correo de los lunes; repetirlo no cambia nada.
 */

/** Día del calendario en Lima (UTC-5 todo el año): el servidor corre en UTC. */
const hoyEnLima = () => new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);

/**
 * El próximo contacto queda en el fin de la pausa, salvo que ya hubiera uno
 * posterior: así no reaparece "vencido hace 90 días" por el tiempo pausado.
 * `pausa_hasta` y `pausa_motivo` se conservan como rastro.
 */
export async function reactivarPausasVencidas(db: D1Database): Promise<void> {
  try {
    await db
      .prepare(
        `UPDATE contactos
            SET estado = 'activo',
                next_touch = CASE WHEN date(next_touch) > date(pausa_hasta) THEN next_touch ELSE date(pausa_hasta) END
          WHERE estado = 'pausa' AND date(pausa_hasta) <= ?`
      )
      .bind(hoyEnLima())
      .run();
  } catch (e) {
    // No debe impedir que la persona entre ni que salga el correo; queda en el log
    console.error('[pausas] no se pudieron reactivar:', e instanceof Error ? e.message : e);
  }
}
