import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { PlusIcon } from '@heroicons/react/24/outline'
import bibliotecaService from '../services/bibliotecaService'
import ParaHoy from './ParaHoy'

// Línea de tiempo de rutinas arriba de la ficha del socio (biblioteca de rutinas, versión C):
//   Hoy → la rutina de la biblioteca de hoy (con "Cambiar")
//   Próximas sesiones → su rutina personalizada ("Armar la suya" si no tiene una vigente)
//   Hasta el … → la anterior
// Todo sale de rutinas_de_socio (RPC); acá sólo se ordena para mostrar.
const fechaCorta = (iso) => {
  if (!iso) return ''
  const [, m, d] = String(iso).split('T')[0].split('-')
  return `${d}/${m}`
}
const hoyBA = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date())

function Punto({ activo }) {
  return <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${activo ? 'bg-brand' : 'bg-border-hover'}`} />
}

export default function LineaRutinas({ userId }) {
  const navigate = useNavigate()
  const [filas, setFilas] = useState(null)
  const [error, setError] = useState(null)

  const cargar = useCallback(() => {
    bibliotecaService.rutinasDeSocio(userId).then(setFilas).catch(setError)
  }, [userId])
  useEffect(() => { setFilas(null); cargar() }, [cargar])

  if (error) return <p className="mb-4 text-xs text-error">{error.message || 'No se pudieron cargar las rutinas'}</p>
  if (!filas) return <div className="mb-6 h-24 animate-pulse rounded-xl bg-bg-surface" />

  const hoy = hoyBA()
  const deHoy = filas.find((r) => r.origen === 'biblioteca' && String(r.valid_from).slice(0, 10) === hoy && r.status !== 'expired' && r.status !== 'cancelled')
  const personales = filas.filter((r) => r.origen !== 'biblioteca')
  const vigente = personales.find((r) => r.status === 'active' && String(r.valid_until).slice(0, 10) >= hoy)
  const anterior = personales.find((r) => r !== vigente)
  const enPreparacion = vigente && ['pending', 'generating'].includes(vigente.generation_status)

  return (
    <div className="mb-6 space-y-5 border-b border-border-default pb-6">
      <div className="flex items-start gap-3">
        <Punto activo />
        <div className="min-w-0 flex-1">
          <p className="text-xs text-text-tertiary">Hoy</p>
          <p className="text-sm font-semibold text-text-primary">
            {deHoy ? `${deHoy.categoria} · ${deHoy.titulo}` : vigente ? `Sigue con ${vigente.titulo}` : 'Sin rutina para hoy'}
          </p>
        </div>
        {deHoy && <span className="rounded-full bg-brand/10 px-2.5 py-1 text-xs font-medium text-brand">Biblioteca</span>}
        <ParaHoy userId={userId} hoy={deHoy} onCambio={cargar} />
      </div>

      <div className="flex items-start gap-3">
        <Punto />
        <div className="min-w-0 flex-1">
          <p className="text-xs text-text-tertiary">{vigente ? (enPreparacion ? 'En preparación' : 'Próximas sesiones') : 'Próximas sesiones'}</p>
          <p className="text-sm font-semibold text-text-primary">
            {vigente
              ? `${vigente.titulo} · ${Math.max(vigente.sesiones_total - vigente.sesiones_completadas, 0)} sesiones por hacer`
              : 'Su rutina personalizada'}
          </p>
        </div>
        {vigente ? (
          <button type="button" onClick={() => navigate(`/routines?rutina=${vigente.routine_id}`)} className="rounded-lg bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-primary hover:bg-bg-surface-hover">
            Ver
          </button>
        ) : (
          <button type="button" onClick={() => navigate(`/routines?nueva=${userId}`)} className="inline-flex items-center gap-1 rounded-full bg-brand px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover">
            <PlusIcon className="h-3.5 w-3.5" /> Armar la suya
          </button>
        )}
      </div>

      {anterior && (
        <div className="flex items-start gap-3">
          <Punto />
          <div className="min-w-0 flex-1">
            <p className="text-xs text-text-tertiary">{anterior.status === 'active' && String(anterior.valid_until).slice(0, 10) < hoy ? 'Venció' : 'Hasta'} el {fechaCorta(anterior.valid_until)}</p>
            <p className="text-sm font-semibold text-text-primary">
              {anterior.titulo}{anterior.sesiones_total ? ` · ${anterior.sesiones_total} sesiones` : ''}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
