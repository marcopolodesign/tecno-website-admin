import { useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { ChevronDownIcon } from '@heroicons/react/24/outline'
import bibliotecaService, { CATEGORIAS } from '../services/bibliotecaService'

// "Para hoy ▾" (biblioteca de rutinas, versión C "Un toque"): un menú con las categorías y, en cada
// una, la plantilla sugerida para ESTE socio. Un toque asigna; abajo aparece un aviso con "Deshacer".
// Qué plantilla se sugiere y qué se puede asignar lo decide la base (sugerir_plantillas /
// asignar_plantilla_para_hoy): el front sólo muestra y llama.
//
//   hoy         la asignación de biblioteca que el socio ya tiene hoy (o null) — cambia el rótulo a "Cambiar"
//   onCambio    se llama después de asignar o deshacer, para que el padre refresque
export default function ParaHoy({ userId, hoy, onCambio, etiqueta, className = '' }) {
  const navigate = useNavigate()
  const [abierto, setAbierto] = useState(false)
  const [sugeridas, setSugeridas] = useState(null)
  const [error, setError] = useState(null)
  const [trabajando, setTrabajando] = useState(false)
  const [aviso, setAviso] = useState(null) // { texto, asignacionId } | { texto, error: true }
  const caja = useRef(null)
  const menuRef = useRef(null)
  const [pos, setPos] = useState(null)

  useEffect(() => {
    if (!abierto) return
    const fuera = (e) =>
      caja.current && !caja.current.contains(e.target) && !menuRef.current?.contains(e.target) && setAbierto(false)
    document.addEventListener('mousedown', fuera)
    return () => document.removeEventListener('mousedown', fuera)
  }, [abierto])

  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => setAviso(null), aviso.error ? 7000 : 9000)
    return () => clearTimeout(t)
  }, [aviso])

  const abrir = (e) => {
    e.stopPropagation()
    const siguiente = !abierto
    if (siguiente) {
      // El menú sale en un portal con posición fija: adentro de un panel con scroll se cortaba.
      // Si abajo no entra, se abre hacia arriba.
      const r = e.currentTarget.getBoundingClientRect()
      const abajo = window.innerHeight - r.bottom
      setPos({ right: Math.max(window.innerWidth - r.right, 8), ...(abajo < 300 ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }) })
    }
    setAbierto(siguiente)
    if (siguiente) {
      setError(null)
      bibliotecaService.sugeridas(userId).then(setSugeridas).catch((er) => setError(er))
    }
  }

  const asignar = async (s) => {
    setAbierto(false)
    setTrabajando(true)
    try {
      const id = await bibliotecaService.asignarParaHoy(userId, s.plantilla_id)
      setAviso({ texto: `${s.titulo} quedó para hoy`, asignacionId: id })
      onCambio?.()
    } catch (er) {
      setAviso({ texto: er.message || 'No se pudo asignar', error: true })
    } finally {
      setTrabajando(false)
    }
  }

  const deshacer = async () => {
    const id = aviso.asignacionId
    setAviso(null)
    try {
      await bibliotecaService.deshacer(id)
      onCambio?.()
    } catch (er) {
      setAviso({ texto: er.message || 'No se pudo deshacer', error: true })
    }
  }

  const porCategoria = new Map((sugeridas || []).map((s) => [s.categoria, s]))

  return (
    <span ref={caja} className={`relative inline-block ${className}`} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={abrir}
        disabled={trabajando}
        aria-haspopup="menu"
        aria-expanded={abierto}
        className="inline-flex items-center gap-1 text-xs font-medium text-text-primary bg-bg-surface rounded-lg px-2.5 py-1.5 transition-colors hover:bg-bg-surface-hover disabled:opacity-50"
      >
        {etiqueta || (hoy ? 'Cambiar' : 'Para hoy')}
        <ChevronDownIcon className="h-3.5 w-3.5" />
      </button>

      {abierto && pos && createPortal(
        <div ref={menuRef} role="menu" style={{ position: 'fixed', ...pos }} className="z-[95] w-72 rounded-xl bg-bg-secondary p-1.5 shadow-xl ring-1 ring-black/5">
          {error ? (
            <p className="px-3 py-2 text-xs text-error">{error.message || 'No se pudo cargar la biblioteca'}</p>
          ) : !sugeridas ? (
            <p className="px-3 py-2 text-xs text-text-tertiary">Cargando…</p>
          ) : (
            <>
              {CATEGORIAS.map((c) => {
                const s = porCategoria.get(c)
                return (
                  <button
                    key={c}
                    type="button"
                    role="menuitem"
                    disabled={!s}
                    onClick={() => s && asignar(s)}
                    className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors enabled:hover:bg-bg-surface disabled:opacity-40"
                  >
                    <span className="font-medium text-text-primary">{c}</span>
                    <span className="truncate text-xs text-text-tertiary">{s ? s.titulo : 'sin plantillas'}</span>
                  </button>
                )
              })}
              <div className="my-1 h-px bg-border-default" />
              <button
                type="button"
                role="menuitem"
                onClick={() => navigate('/routines?tab=biblioteca')}
                className="w-full rounded-lg px-3 py-2 text-left text-sm text-text-secondary transition-colors hover:bg-bg-surface"
              >
                Ver la biblioteca
              </button>
            </>
          )}
        </div>,
        document.body
      )}

      {aviso && createPortal(
        <div
          role="status"
          className="fixed inset-x-4 bottom-6 z-[90] mx-auto flex w-fit max-w-[calc(100vw-2rem)] items-center gap-4 rounded-xl bg-text-primary px-4 py-3 text-sm text-white shadow-xl"
        >
          <span>{aviso.texto}</span>
          {aviso.asignacionId ? (
            <button type="button" onClick={deshacer} className="font-semibold text-white underline underline-offset-2">
              Deshacer
            </button>
          ) : (
            <button type="button" onClick={() => setAviso(null)} className="font-semibold text-white/80">Cerrar</button>
          )}
        </div>,
        document.body
      )}
    </span>
  )
}
