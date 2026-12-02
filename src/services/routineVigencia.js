// Cuántas sesiones tiene una rutina y hasta cuándo vale. Todo puro (sin Supabase) para poder
// probarlo con scripts/check-vigencia-sesiones.mjs. Pedido de Lucas (2026-12): vigencias de más
// de un mes, más de 30 sesiones y vencimientos escalonados — nada de 30 clavado.

export const SESIONES_POR_DEFECTO = 30
export const SESIONES_MIN = 1
export const SESIONES_MAX = 120
export const FRECUENCIA_POR_DEFECTO = 3

// Frecuencia semanal del socio (users.weekly_frequency); sin dato o fuera de 1-7, 3 por semana.
export const frecuenciaSemanal = (freq) => {
  const n = Number(freq)
  return Number.isFinite(n) && n >= 1 && n <= 7 ? Math.round(n) : FRECUENCIA_POR_DEFECTO
}

export const acotarSesiones = (n) => {
  const v = Math.round(Number(n))
  if (!Number.isFinite(v)) return SESIONES_POR_DEFECTO
  return Math.min(SESIONES_MAX, Math.max(SESIONES_MIN, v))
}

export const semanasPara = (sesiones, freq) =>
  Math.max(1, Math.ceil(acotarSesiones(sesiones) / frecuenciaSemanal(freq)))

const sumarDias = (iso, dias) => {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number)
  const f = new Date(Date.UTC(y, m - 1, d + dias))
  return f.toISOString().slice(0, 10)
}
export { sumarDias }

// "Hasta" sugerido: desde + semanas necesarias, menos un día (la vigencia incluye el día de inicio).
export const sugerirHasta = (desde, sesiones, freq) =>
  desde ? sumarDias(desde, semanasPara(sesiones, freq) * 7 - 1) : ''

// Extender N semanas: nueva fecha y cuántas sesiones más caben a la frecuencia del socio.
export const extender = ({ validUntil, totalSessions }, semanas, freq) => ({
  validUntil: sumarDias(validUntil, semanas * 7),
  totalSessions: acotarSesiones((totalSessions || SESIONES_POR_DEFECTO) + semanas * frecuenciaSemanal(freq)),
})

// Números de sesión que faltan para llegar a `total`, dado lo que ya existe. Es el ÚNICO lugar
// que decide cuántas sesiones genera el motor: si alguien vuelve a clavar 30, esto lo atrapa.
export const numerosAGenerar = (total, aMano, existentes = []) => {
  const tope = acotarSesiones(total)
  const hay = new Set(existentes)
  const out = []
  for (let n = aMano + 1; n <= tope; n++) if (!hay.has(n)) out.push(n)
  return out
}
