# Diseño: contratos, propuestas, interlocutores y duplicados

Objetivo: que ningún contrato venza sin aviso, que toda propuesta abierta tenga próximo paso con fecha,
que se sepa quién decide en cada cliente y que no haya fichas repetidas.

## Datos y servidor (listo)
- `migrations/0004_negocios.sql`: `propuestas`, `contratos`, `fusiones`, `duplicados_descartados` y `contactos.rol_compra`.
- `lib/negocios.ts`: tipos, listas de opciones, `alertaContrato`, `alertaPropuesta`, `formatearImporte`, `totalesPorMoneda`.
- `lib/duplicados.ts`: `buscarDuplicados`, `motivoDuplicado`, `clavePar`, `claveCliente`, `TEXTO_MOTIVO`.
- `/api/negocios` y `/api/duplicados`: ver la cabecera de cada archivo. No pasan por `/api/db`.

## Reglas
- Todos ven qué hay en curso. Monto, notas y detalle del motivo: solo responsable y administradores (`restringido`).
- Edita la persona responsable o un administrador. Solo un administrador cambia el responsable.
- Una propuesta abierta exige próximo paso y fecha; enviada o en negociación, además fecha de envío; cerrada, motivo.
- Ganar una propuesta la suma a "Proyectos ganados" (visible para todos, en US$) y ya no se puede reabrir.
- Soles y dólares nunca se suman juntos.
- Unificar no borra: archiva el duplicado, pasa su historial y se puede deshacer. Permiso: administrador o dueño de ambos.

## Pantallas

### Paquete A · Negocios (`/proyectos`, en el menú "Negocios")
- Tres pestañas: Propuestas, Contratos, Ganados (la pantalla actual, sin cambios). La pestaña se conserva con `useVista`.
- Propuestas: filtro por etapa (abiertas por defecto) y por mías/equipo según `useScope`; total abierto por moneda; tarjetas ordenadas por alerta.
- Contratos: filtro (por atender, vigentes, todos); vencimiento, documentos pendientes y alerta.
- Modales para crear y editar; al marcar "Ganada", casilla "Mostrar el monto al equipo en Proyectos ganados" (marcada; solo US$) y aviso de que no se puede reabrir.
- Tras ganar, ofrecer "Registrar contrato" con los datos precargados.
- "Esta semana": tarjeta breve con las alertas propias (máximo 5 y enlace al resto); sin alertas no aparece.
- Ficha del contacto: sus propuestas y contratos, con botón para crear, y su rol.
- El respaldo descargable incluye las dos tablas nuevas.

### Paquete B · Clientes y duplicados
- `/clientes` (menú "Clientes"): una fila por empresa con quién decide, influye, usa y compra; aviso cuando hay una propuesta abierta sin decisor identificado; al abrirla, asignar el rol de cada persona.
- Rol también en crear y editar contacto.
- Contactos: botón "Posibles duplicados · N" que abre la revisión: los dos contactos lado a lado, elegir cuál se conserva, unificar, "No son la misma persona" y lista de unificaciones con "Deshacer".
- Al crear un contacto, aviso si se parece a uno existente (no bloquea). Al importar, conteo de posibles repetidos.

## Criterios comunes
- Celular 375 px sin desplazamiento horizontal, botones de 44 px, contraste AA, etiquetas en cada campo, foco visible.
- Estados de carga, vacío y error visibles. Nunca se pierde lo escrito si falla el guardado.
- Solo en la versión Cloudflare o en modo demo (`MODO_D1 || MODO_DEMO`); en demo, datos ficticios y sin guardar.
