# ESTADO — Radar Comercial (loop de desarrollo)

Última actualización: 11-ago-2026, iteración 1 del loop.

## Contexto
Copia local en `C:\dev\radar-comercial`, rama `mejoras-local`. Nada commiteado ni pusheado.
`.env.local` tiene claves **placeholder** de Supabase: la app compila y `/demo` funciona, pero
el login y cualquier escritura real siguen sin poder probarse. El usuario debe pegar las claves reales.
Permiso de push a `mbcPe/radar-comercial`: solo lectura (hace falta colaborador o fork).

## Hecho
- Sistema de diseño Minsait en `app/globals.css` (Pruno #4F062A, Fucsia #FF0054, Cerámica #E3E2DA,
  acentos Holmes) + primitivas en `components/ui/kit.tsx`. Bloques **octogonales** (`.notch`, `.card-oct`).
- `components/AppShell.tsx`: topbar Pruno, sidebar Pruno oscuro, toggle Mi cartera / Equipo.
- Dashboard rehecho: `components/dashboard/DashboardView.tsx` (presentacional) + `app/(app)/page.tsx` (datos).
  KPIs, semáforo con donas, agenda semanal con check + medio, cumpleaños, barras de actividad, mix de canales.
- Check de agenda: inserta en `actividades` y recalcula `next_touch` (P1 30 / P2 60 / P3 75 días).
- Cumpleaños: campo `cumple` añadido a ModalEditarContacto; chip 🎂 en lista de contactos; panel en el radar.
- `/contactos`: filtro por estado (chips + `?estado=` desde el semáforo).
- `/demo`: dashboard con datos ficticios, sin Supabase.
- `docs/diagnostico-benchmark.md`: diagnóstico, benchmark (Affinity, Attio, folk, Pipedrive, HubSpot, Salesforce) y roadmap en 3 olas.
- Eliminados los datos simulados del gráfico de estados (mentían al usuario).

## Hecho en la iteración 1 del loop
- **Línea de tiempo compartida** lista: `components/timeline/TimelineView.tsx`,
  `/linea-tiempo` (datos reales) y `/demo/linea-tiempo` (ficticios). Es **horizontal**, eje con fecha +
  "hace X", etiqueta de mes al cambiar, ícono y color por medio, orden más reciente → más antiguo.
  Agrupa **por cliente (por defecto)** o por contacto; muestra avatares de todos los consultores que
  tocaron la cuenta y avisa "⚠ Contacto simultáneo" si 2+ consultores contactaron en 60 días.
  Filtro "Solo compartidos" y por medio. Entrada añadida al sidebar.
- Datos ficticios movidos a `lib/demoData.ts` (los usan `/demo` y `/demo/linea-tiempo`).

## Hecho en la iteración 2 del loop
- **Buenas prácticas + plantillas** listo: `lib/plantillas.ts` (10 situaciones con su regla de uso),
  `components/plantillas/PlantillasView.tsx`, rutas `/plantillas` y `/demo/plantillas`, ítem en el sidebar.
  Canal WhatsApp/correo, sustitución de variables desde el contacto elegido, chips de "falta completar",
  copiar, abrir en `wa.me/` o `mailto:`, y edición guardada en localStorage (`mbc-plantillas-v1`)
  hasta que exista tabla en Supabase.
- Correcciones de la auditoría UX: contraste del semáforo (`ESTADO_META.fg`), `--color-arena` a #8A8674,
  `bg-opacity-50` → `bg-black/50` (Tailwind 4 lo pintaba negro sólido), y columna "Último" de /contactos
  que mostraba `next_touch` en vez de `last_touch`.

## Hecho en la iteración 3 del loop
- **Alertas de cadencia** en `AppShell`: cuenta los contactos propios vencidos o que vencen hasta el
  domingo; badge fucsia sobre "Radar Comercial" en el menú y banda de aviso al entrar
  ("Tienes N contactos que tocar esta semana" + "Ver la agenda" + cerrar).
- **Menú móvil**: el sidebar arranca cerrado por debajo de 768px, se muestra como drawer fijo sobre
  velo negro y se cierra al navegar.
- **Puente radar → plantillas**: botón "✍ Redactar" en cada fila de la agenda que abre
  `/plantillas?contacto=<id>&situacion=<id>`. La situación se deduce del contacto: cumpleaños ≤7 días →
  cumpleaños; con oportunidad → seguimiento de propuesta; rezagado → reactivación; resto → sondeo.
  `PlantillasView` lee esos parámetros y precarga contacto y plantilla. Verificado en /demo.
- OJO, SIN VERIFICAR EN PANTALLA: badge, banda de aviso y drawer viven dentro de `AppShell`, que solo
  se monta en rutas autenticadas. Compilan y el tipado pasa, pero nadie los ha visto funcionando.

## Cambio de marca (iteración 4): de Minsait a MBC
El usuario pasó el logotipo MBC (rectángulo azul marino con esquinas achaflanadas y "MBC" en blanco)
y pidió usar esa paleta y ese arte. Repintado completo, 25 archivos:
- Tokens renombrados: `pruno` → `mbc`, `fucsia` → `acento`. Valores nuevos en `app/globals.css`:
  marino `#0A3A6B` (**estimado del logo**, cambiar aquí si el manual dice otro), `#06274A` oscuro,
  `#14548F` medio; acento interactivo `#1F6FEB`; neutros fríos `#EDF1F6` / `#D6DEE8` / `#7C8899` / `#2B3440`.
- Semáforo re-armonizado: rezagado `#D64545`, próximo `#E58413`, al día `#2E9E5B`, pausa `#0D8FA6`.
- `LogoMBC` en `components/ui/kit.tsx` (octógono con las siglas, tamaños sm/md/lg) usado en el topbar
  y en el login. Clase `.notch-sm` para el octógono pequeño.
- Verificado por estilos computados en /demo: fondo #EDF1F6, cabeceras #0A3A6B, octógono de 8 lados,
  los cuatro tintes del semáforo. Sin captura de pantalla: el panel del navegador estaba oculto.

## Modo demo (iteración 5)
`lib/modoDemo.ts` expone `MODO_DEMO` (`NEXT_PUBLIC_DEMO=1` en `.env.local`, ya activado).
Con él, `AppShell` y las 7 páginas de `app/(app)/` cortan antes de llamar a Supabase y leen
`lib/demoData.ts` (14 contactos, 94 actividades en 6 meses, 7 proyectos, 3 consultores).
Se entra sin login como Nelson Bernal y aparece un distintivo naranja "Demo" en la barra.
Verificado abriendo las 8 rutas: /, /contactos, /contactos/c1, /actividades, /linea-tiempo,
/proyectos, /equipo, /plantillas.
OJO: los modales (nuevo contacto, editar, registrar acción, pausar, proyecto, importar) siguen
escribiendo contra Supabase; en modo demo fallarán. Solo el check de la agenda está protegido.

## Línea de tiempo a escala temporal
`calcularEje()` en `TimelineView.tsx` posiciona los hitos por fecha real, no por orden:
5 px por día, con separación mínima de 34 px para que dos íconos contiguos no se pisen.
Marcas de mes a lo largo del eje y etiqueta del silencio entre contactos cuando pasan 21 días
o más (en rojo a partir de 60: "⚠ N d sin contacto"). Verificado: 28 días = 140 px, 12 = 60 px.

## Línea de tiempo minimalista
El eje muestra solo íconos, la etiqueta de mes y la fecha corta; el detalle (tipo, con quién,
fecha, autor, resultado, próximos pasos) aparece en un panel bajo el eje al pasar el cursor
o al enfocar con teclado. El ícono señalado crece un 18%.

## Modo demo con escritura (iteración 6) — RESUELTO
`lib/supabaseDemo.ts` implementa un cliente falso con la misma API (auth + constructor de consultas
encadenable: select/insert/update/delete, eq/neq/in/gte/lte, order, single, count) sobre los arrays
de `lib/demoData.ts`. `lib/supabase.ts` lo devuelve cuando `MODO_DEMO` está activo, tipado como el
cliente real para no destipar la app (si se devuelve `any`, tsc lanza 30 errores TS7006).
Con esto los 6 modales y todas las escrituras funcionan en memoria; se pierden al recargar.
Verificado en el navegador: check de agenda con medio WhatsApp → el contacto sale de la semana
y el KPI de actividades pasa de 17 a 18; modal "Registrar acción" → guarda y pasa a 19.
Copia de la versión de GitHub en `C:\dev\radar-original` (worktree de origin/main en 2c1a87f) con
el mismo truco en su `lib/supabase.ts`, corriendo en el puerto 3001 para comparar.

## Nueva portada accionable (iteración 7)
`/` ya no es el dashboard: ahora es `components/agenda/AgendaView.tsx` — lo que toca hacer esta
semana, **agrupado por cliente** y clasificado por **temática** (🎂 cumpleaños, 📄 propuesta en juego,
🧊 relación enfriada, 🔎 sondear oportunidad, 🤝 mantener contacto). Cada temática enlaza con su
plantilla en `/plantillas?situacion=…&contacto=…`. Barra de avance de la semana, filtros por
temática con conteo, cabecera octogonal por cuenta que se pone verde al cerrarla, y botón
"Contactado" → selector de medio, igual que en el radar.
El dashboard se movió a `/dashboard` y es el **último** ítem del menú. El contador de pendientes
del sidebar pasó del ítem `radar` al ítem `agenda`.
La portada respeta el alcance "Mi cartera / Equipo" de la barra superior.
Novedad: esta pantalla sí distingue error de vacío (banda roja con el mensaje de Supabase).

## Modo enfoque + móvil (iteración 8)
- **Modo enfoque** dentro de `AgendaView`: botón "▶ Modo enfoque" en la portada. Muestra una tarjeta
  a la vez con contador "1 de N", barra de avance, la temática en grande y tres acciones:
  Contactado (→ selector de medio), Posponer 7 días (`onPosponer`, mueve `next_touch` sin registrar
  actividad) y Saltar. Pantalla de cierre al terminar la cola.
  Verificado en navegador: posponer sacó a Rosa de la semana (badge 2→1), el siguiente fue Luis Pareja,
  contactado por WhatsApp, y salió la pantalla de cierre.
- **Móvil**: el sidebar ya era cajón superpuesto con velo y se cierra al navegar; ajustado para que
  arranque bajo la barra (`top-[52px]`) en vez de taparla.

## Adaptativo (iteración 9) — COMPLETO
- `/contactos`: la tabla de 11 columnas se oculta bajo `md` y aparece una lista de tarjetas
  (nombre + 🎂, empresa · cargo, chips de estado/prioridad/próximo, oportunidad y dos botones
  de 40px). Encima de `md` sigue la tabla intacta.
- Ficha de contacto: las filas del historial pasan de `grid-cols-[80px_1fr_140px]` a una columna en móvil.
- **Bug encontrado midiendo**: en la portada las tarjetas de cuenta medían 389px dentro de 375 y
  quedaban cortadas — los hijos de un grid no bajan de su ancho de contenido. Arreglado con `min-w-0`.
- `globals.css`: `:focus-visible` global (antes no había ninguno) y altura mínima de 40px para
  botones, selects y date en <768px.
- Verificado a 375px en /, /dashboard, /contactos, /contactos/c1, /linea-tiempo, /plantillas, /equipo:
  **0 elementos desbordados** fuera de contenedores con scroll propio y **0 botones bajo 40px**.
  A 1280px vuelve la tabla y los botones compactos. Build de producción en verde.

## Móvil real (iteración 10)
Causa principal de "en el teléfono no funciona": el servidor solo escuchaba en localhost.
`package.json` ahora usa `next dev -H 0.0.0.0`; la PC es 192.168.1.4, así que desde el
celular se entra por http://192.168.1.4:3000. Falta abrir el puerto en el firewall de Windows
(perfil Público activo, sin regla de entrada para el 3000): es acción del usuario, con admin.

Arreglos de layout específicos de teléfono en `AppShell.tsx`:
- El scroll vivía en `<main overflow-y-auto>` dentro de un contenedor `overflow-hidden`. Ese
  scroll anidado impide que el navegador móvil oculte su barra de direcciones y rompe el
  desplazamiento por inercia. Ahora en <768px scrollea el documento (`md:overflow-hidden`,
  `md:overflow-y-auto`).
- `min-w-0` en `<main>`: sin eso un hijo ancho estira el flex y aparece scroll horizontal.
- `min-h-[100dvh]` junto a `min-h-screen`: 100vh cuenta la barra del navegador y corta contenido.

Verificado a 375px con el menú ABIERTO (caso que no había probado): el panel es `fixed` y se
superpone, `<main>` conserva sus 375px, hay velo, 0 elementos desbordados y el documento scrollea.
Nota: en el panel de vista previa la transición de ancho del menú queda congelada
(`CSSTransition` en `currentTime: 0`) porque el panel no dibuja frames; en un teléfono real anima.

## Pendiente (orden de ataque)
1. Estados de error en el resto de pantallas (solo la portada distingue error de vacío). (propuesta 1 del agente UX): sidebar drawer < md, tarjetas en vez
   de tabla en /contactos, y pantalla de una tarjeta a la vez con botón grande y swipe.
3. Enlazar plantillas desde la agenda del radar y desde la ficha ("Redactar" con la situación elegida).
4. Antiguo pendiente: **plantillas** — `/plantillas`: plantillas WhatsApp/correo con formato Minsait por
   tipo de contacto (cumpleaños, seguimiento de propuesta, sondeo de oportunidad, post-reunión,
   reactivación, aporte de valor, felicitación por hito/nombramiento, cierre de año).
   Variables `{{nombre}} {{empresa}} {{propuesta}}`, botón copiar y abrir en WhatsApp/mailto.
3. **Alertas de contacto** — badge de pendientes en el sidebar y aviso al entrar.
4. Rediseño de layout pendiente en: `/contactos`, ficha de contacto, `/actividades`, `/proyectos`, `/equipo`.
5. Ola 1 del roadmap: snapshot diario de estados, digest semanal por correo, RLS por rol.

## Auditoría UX (agente experto, iteración 1)
Corregido ya: contraste del semáforo (`ESTADO_META` ahora expone `fg` oscuro para texto),
`--color-arena` oscurecida a #8A8674, `bg-opacity-50` → `bg-black/50` en dos modales
(no existe en Tailwind 4: pintaba el velo negro sólido), y la columna "Último" de /contactos
que mostraba `next_touch` en vez de `last_touch`.

Pendiente de la auditoría, por orden de impacto:
- **Móvil**: sidebar de 208px fija y tabla de 11 columnas. Hace falta drawer < md y lista de tarjetas.
- **Errores tragados**: las consultas destructuran solo `data`; si falla, se muestra "no tienes contactos"
  (mentira). Separar estados cargando / error / vacío y quitar `alert()`/`confirm()` por toasts.
- **Jerarquía**: la agenda del día está bajo ~700px de KPIs; subirla arriba del pliegue y bajar el
  reporting. Seis cabeceras Pruno iguales compiten entre sí: dejar una por pantalla.
- **Teclado y toque**: filas de tabla con `onClick` por celda (no tabulables), chips de 21px
  (mínimo WCAG 24px), sin `:focus-visible` global, modales sin `role="dialog"` ni Escape.
- **Duplicación de reglas**: umbrales del semáforo en 4 archivos y cadencia P1/P2/P3 en 2.
  Extraer `lib/cartera.ts`. Además "activo" se define de dos formas distintas en el dashboard.
- **Check sin deshacer**: al marcar contactado la fila desaparece; falta toast "deshacer" 8s.
- Menores: `.sort()` muta el estado en /contactos; `chart.js` sigue en package.json sin usarse;
  la ficha de contacto monta su propia barra de marca dentro del AppShell (duplicada).

## Propuestas disruptivas priorizadas (mismo agente)
1. **Modo Triage** — una tarjeta a la vez a pantalla completa, con la excusa de contacto y tres
   botones grandes (Contactado / Posponer 7 días / Saltar); swipe en móvil. Convierte el CRM en
   una tarea de 90 segundos. Va junto con el layout móvil.
2. **Briefing diario 7:30 por WhatsApp** + pantalla `/hoy` de una columna, generados del mismo objeto.
3. **Generador de la excusa de contacto** (primero plantillas, luego IA) — se une con la sección
   de plantillas ya pendiente.
Siguientes: expediente de cuenta `/cuentas/[empresa]` con bloque de "huecos" de cobertura;
mapa de calor cuenta × mes en escala monocroma Pruno; matriz quién-conoce-a-quién con botón
"pedir presentación"; captura por voz con ficha previa editable; barra de comandos Ctrl+K.

## Reglas aprendidas en esta sesión
- Los bordes de los bloques Pruno son **octógonos** (ocho lados), no chaflán de dos esquinas.
- Nunca reescribir archivos con `Get-Content -Raw` + `Set-Content`: rompe los acentos (UTF-8 → cp1252).
  Usar `[System.IO.File]::ReadAllText/WriteAllText` con UTF8 sin BOM.
- Tras tocar `globals.css`, Turbopack sirve CSS cacheado: hay que reiniciar `npm run dev` y borrar `.next`.

## Versión Cloudflare: D1 + Access (rama `cloudflare-d1`, pusheada a origin)
Se armó una segunda versión del backend para desplegar como herramienta propia del Hub MBC
(pedido del usuario: "copiar el CRM y desplegarlo como subdominio de hub.mbc-latam.com"),
en paralelo a la versión Vercel/Supabase de `main`, que sigue intacta.

**Piezas (todas ya escritas y funcionando):**
- `lib/supabaseD1.ts`: mismo cliente encadenable que `supabase-js` (`.from().select().eq()...`)
  pero cada consulta viaja a `/api/db`. Así ninguna pantalla tuvo que reescribirse.
- `app/api/db/route.ts` + `lib/servidor/sql.ts`: traducen esas consultas a SQL contra D1 con
  lista blanca de columnas/operadores (sin DELETE, sin UPDATE sin filtro).
- `app/api/sesion/route.ts` + `lib/servidor/identidad.ts`: el login lo hace **Cloudflare Access**
  delante del Worker (JWT verificado con `jose`), no la app. Si el email no existe en `managers`
  se crea solo; el primero en entrar queda admin.
- `migrations/0001_esquema.sql`: mismas 4 tablas que Supabase, mismos nombres de columna
  (para que el respaldo JSON de "Equipo > Respaldo de datos" sirva para poblar D1 tal cual).
- `wrangler.jsonc`: `workers_dev: false` y `preview_urls: false` **a propósito** — sin Access
  configurado, no debe existir ninguna URL sin login. Única entrada: `comercial.mbc-latam.com`.

**Estado real verificado (2026-09-18):**
- Base D1 `radar-comercial` creada y migrada (4 tablas + `d1_migrations`), vacía de datos.
- Deploy real y en vivo en `comercial.mbc-latam.com` (confirmado con `wrangler tail`: `/login`
  200, `/api/sesion` 401 "Access no configurado" — falla cerrada, como debe ser).
- Rutas de prueba anteriores (`radar.hub.mbc-latam.com`, `hub.mbc-latam.com/lead_comercial`)
  limpiadas con `wrangler triggers deploy` (deja solo la ruta declarada en `wrangler.jsonc`).
- Tarjeta "Radar · El Cazador" agregada al Hub (`nelson2206/mbc-hub`, grupo Administrativo)
  apuntando a `https://comercial.mbc-latam.com/`.
- **Bloqueado en**: la app de Cloudflare Access todavía no existe. `ACCESS_TEAM_DOMAIN` y
  `ACCESS_AUD` en `wrangler.jsonc` siguen vacíos. Esto requiere que el usuario (Nelson) entre a
  **Cloudflare → Zero Trust → Access → Applications**, cree una app "Self-hosted" para
  `comercial.mbc-latam.com` (recomendado: login por "One-time PIN" restringido a los correos del
  equipo), y pase el Team Domain + AUD Tag generados. El token OAuth de `wrangler` en esta
  máquina no tiene scope de Access, así que ningún agente puede hacer este paso por API.
  Con esos dos valores: pegarlos en `wrangler.jsonc` → `vars` y `npm run cf:deploy`.
- Cargador de datos listo y probado (2026-09-18): `npm run db:cargar -- <respaldo.json>`
  (solo revisa y genera SQL) → `... --remote --aplicar` (carga). Ver sección siguiente.
- Pendiente después de Access: bajar el respaldo real desde Vercel (Equipo > Descargar
  respaldo, requiere que Nelson entre con su usuario) y cargarlo; y decidir si se resuelve el bloqueo de Netskope a
  `*.mbc-latam.com` desde la red de Indra (ya afecta a otras herramientas del Hub; hay ticket
  pendiente a TI) o si mientras tanto el equipo entra desde fuera de esa red.

## Recuperar los datos reales en D1 (`scripts/cargar-respaldo.mjs`)
1. En la versión Vercel (radar-comercial-kappa.vercel.app) → Equipo → **Descargar respaldo**.
   Baja `radar-comercial-respaldo-<fecha>.json` con las 4 tablas completas.
2. `npm run db:cargar -- ruta/al/respaldo.json` → muestra filas por tabla, avisa columnas
   nuevas y deja el SQL en `.wrangler/`. No toca ninguna base.
3. `npm run db:cargar -- ruta/al/respaldo.json --remote --aplicar` → carga en la D1 de
   producción y muestra el conteo final por tabla (comparar con el del paso 2).

Garantías (probadas en local con respaldo sintético): `INSERT OR IGNORE` (no pisa filas
existentes; repetir la carga no duplica), columnas desconocidas se crean con `ALTER TABLE`
en vez de perderse, y si alguien entró antes por Access (manager con id nuevo) se reasigna
por email al id original junto con sus contactos/actividades/proyectos. Apóstrofes,
comillas, tildes, booleanos y decimales pasan intactos.

**Vía directa, sin Vercel (preferida):** `npm run db:migrar` lee Supabase por su API REST
(paginado de 1000 en 1000, probado con 1500 filas), guarda la copia en `respaldos/`
(ignorada por git: contiene datos reales) y la pasa a `cargar-respaldo`. Las claves van en
`.env.migracion` (ignorado por git) con `SUPABASE_URL` y `SUPABASE_KEY`, que llena el usuario.
Sin `--aplicar` no escribe en D1; con `--remote --aplicar` carga en producción. Si la clave
falla o Supabase devuelve todo vacío (posible RLS → usar service_role), aborta sin cargar.

**Decisión 2026-09-18 (Nelson): partir de cero.** No se migran los datos de Supabase por
ahora. D1 remota verificada con 0 filas en las 4 tablas; D1 local reseteada (esquema vacío).
`db:migrar` / `db:cargar` quedan disponibles por si más adelante se decide recuperar datos.
El primero que entre por Access queda como administrador.

## Feedback de usuarios (2026-10-06) — rama `feedback-usuarios-oct` sobre `cloudflare-d1`
Decisión del usuario: implementar sobre la versión **Cloudflare D1**, eliminar = **archivar reversible**,
y **publicar directo** (deploy a comercial.mbc-latam.com). El correo semanal queda para una 2.ª entrega
(requiere proveedor de correo + Cron Trigger).
- [x] 1 Próximos pasos con estado hecho/pendiente (`actividades.pasos_hecho`, `pasos_hecho_en`)
- [x] 2 Filtro "próximos pasos pendientes" en /actividades
- [x] 3 Cumpleaños con año opcional (`cumple` admite `--MM-DD`; helpers en `lib/cartera.ts`)
- [x] 5 Responsive: modales a pantalla completa en móvil, grids 1 columna, /actividades
- [x] 6 Clic en el fondo no cierra ventanas (se pierde lo escrito)
- [x] 7 "Contactado" en portada abre el detalle con el medio ya elegido
- [x] 8 Editar acciones registradas (`actividades.editado_en`)
- [x] 9 Al registrar acción: cambiar prioridad y pasar a editar datos del contacto
- [x] 10 Fecha de próximo contacto válida siempre: import robusto (dd/mm/aaaa), relleno por cadencia,
       aviso de fechas lejanas, filtro "Revisar fechas" en /contactos, sin fecha = pendiente en agenda
- [x] 11 Archivar / restaurar contacto (`contactos.archivado`, `archivado_en`)
- [x] 4 Correo semanal (2.ª entrega): construido y desplegado, envío apagado hasta tener clave de Resend

Estado 2026-10-06: código de la Entrega 1 escrito; `tsc` limpio; lint sin errores nuevos (11 previos).
Piezas nuevas: `lib/cartera.ts` (fechas locales, cadencia, cumple sin año), `components/ui/Ventana.tsx`
(marco de modales: sin cierre por clic de fondo, pantalla completa en móvil), `components/ui/CampoCumple.tsx`,
`migrations/0002_feedback_usuarios.sql`. Causa raíz del #10: la plantilla de importación decía
"DEJAR EN BLANCO" en next_touch y el import guardaba texto crudo como fecha.
Verificado 2026-10-06 en local con D1 y datos sintéticos (`.wrangler/seed_prueba.sql`): los 10 puntos
probados en navegador (agenda con sin-fecha, medio→detalle, fondo no cierra, cambio de prioridad +
editar contacto, cumple con/sin año, editar acción, check de pasos, filtro pendientes, revisar fechas,
archivar/restaurar), 9 rutas sin desborde a 375px, 16 pruebas de `lib/cartera.ts` en verde
(`node --experimental-strip-types .wrangler/prueba_cartera.mts`), `cf:build` OK.
Publicado: migración 0002 aplicada en D1 remota, deploy versión 80056fc2 en comercial.mbc-latam.com,
push de `cloudflare-d1` a origin (297d87b).
**Sigue bloqueado por Cloudflare Access** (ACCESS_TEAM_DOMAIN / ACCESS_AUD vacíos): nadie puede entrar
hasta que Nelson cree la app en Zero Trust. Los usuarios que dieron el feedback usan hoy la versión
Vercel/Supabase (`main`), que NO tiene estos cambios.
Pendiente: #4 correo semanal (proveedor de correo + Cron Trigger), Access, y decidir si portar a `main`.

## Correo semanal (#4) — 2026-10-06
`lib/servidor/resumenSemanal.ts` arma un correo por manager (contactos de la semana: sin fecha, vencidos y
hasta el domingo; próximos pasos pendientes; cumpleaños a 7 días). Sin pendientes no hay correo.
`worker.mjs` envuelve el bundle de OpenNext y suma `scheduled`; cron `0 13 * * 1` (lunes 08:00 Lima).
Vista previa sin enviar: `npm run correo:vista` (D1 local; `-- --remote` para producción) → `.wrangler/resumen-*.html`.
Probado: cron disparado en local con `wrangler dev --test-scheduled` → log "no se envía… 1: dev@… (3 contactos, 1 pasos)".
**Para activarlo** (acción de Nelson): cuenta en Resend + verificar dominio mbc-latam.com (registros DNS en Cloudflare),
`npx wrangler secret put RESEND_API_KEY`, poner `RESUMEN_DESDE` en wrangler.jsonc y, para el piloto, `RESUMEN_SOLO_A`
con su propio correo. Luego `npm run cf:deploy`.

## Responsive en celular (2026-12-28)
Causa raíz: en "Esta semana" los botones de la fila eran `shrink-0` y dejaban ~40px al nombre y al tema sugerido.
Las filas de agenda y del dashboard ahora miden la **tarjeta** (`@container`), no la pantalla: si es angosta, los botones
bajan a su propia fila. Barra superior de 56px en móvil ("Salir" pasa al menú), filtros en tira deslizable (`.tira`),
"Agrupar por cliente" también en la lista móvil y `BarraBloque` plegada por defecto en móvil.
Verificado en modo demo: 9 rutas a 320/360/412/768/1280 px sin scroll horizontal. Revisado por Nelson en su teléfono.

## Avance, pausas, usuarios y contacto directo (2026-12-28)
- **Avance de la semana**: sale de `last_touch` (lunes a hoy), no de la memoria de la pantalla; no se pierde al recargar.
- **Pausas**: `lib/servidor/pausas.ts` reactiva las vencidas al iniciar sesión y antes del correo de los lunes.
- **Usuarios**: `/api/db` rechaza (403) crear o modificar `managers`. Un cambio de rol se hace directo en D1.
- **Llamar / WhatsApp**: `AccionesContacto` en agenda, enfoque y ficha; sin teléfono ofrece correo y "Agregar teléfono".
  En D1 (28-dic) solo 55 de 328 contactos activos tienen teléfono.
- **Contraste**: etiquetas de la agenda y gris `arena` por encima de 4.5:1.
- **Compilación**: `turbopackFileSystemCacheForBuild: false`; la caché publicaba un `globals.css` viejo.

Verificado con Playwright (4 agentes con roles de usuario y luego regresión en 6 equipos: iPhone SE, 13 Mini y 17 Pro Max con
WebKit; Galaxy S8, Z Fold 7 cerrado y abierto con Chromium), más D1 local para pausas, permisos y avance.
Sin probar: teclado y zoom reales de iOS.

Pendiente: (1) Permisos sobre contactos: cualquiera con acceso puede editar los de todo el equipo (falta decisión).
(2) Acciones del mismo día salen sin orden fijo en Actividades. (3) Línea de tiempo exige deslizar de lado en celular.

## Botón Atrás (2026-12-28)
`lib/historial.ts`: `useVista` guarda filtros y modos en `history.state` (no en la URL: serían nombres de contactos) y
`useAtras` hace que Atrás atienda primero el formulario o el modo enfoque. `Ventana` lo aplica a los 6 formularios: si hay
algo escrito, pregunta antes de salir. Entrar por el menú empieza sin filtros. "← Volver" de la ficha regresa a donde se estaba.
OJO: Next monta la pantalla anterior dentro del mismo evento `popstate`; por eso existe la marca `atendidas`.
No cubre: cerrar la pestaña o recargar con un formulario a medias.

## Listas de más de 100 (2026-12-29)
D1 admite 100 parámetros por consulta. Actividades y Línea de tiempo filtraban por la lista completa de contactos (`.in(...)`),
fallaban con carteras de más de 100 y mostraban "0", como si no hubiera historial. Ahora `lib/servidor/sql.ts` envía la lista
como un solo parámetro JSON (`json_each`), y `components/ui/ErrorCarga.tsx` avisa y permite reintentar si una lectura falla.
Probado en D1 local con 328 contactos ficticios. Pendiente: otras pantallas aún ignoran el `error` de sus consultas.

## Fechas un día antes (2026-12-30)
`new Date('AAAA-MM-DD')` se lee en UTC y en Lima cae el día anterior. Línea de tiempo y Ganados mostraban un día menos, y el
Dashboard omitía lo registrado el día 1 del mes. Además, desde las 19:00 el check del Dashboard guardaba la fecha de mañana, y
Pausar y Proyecto ganado la proponían. Todo pasa ahora por `lib/cartera.ts` (`leerFecha`, `hoyISO`, `aISO`, `sumarDias`).
Lo ya guardado de noche con la fecha adelantada no se corrigió.
