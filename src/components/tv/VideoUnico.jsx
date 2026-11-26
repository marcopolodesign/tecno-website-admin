// Un solo <video> para toda la pantalla, que nunca se desarma (TVs Samsung, 2026-11-26).
//
// Prueba de 5 socios en la línea A (25/11): la A5 se clavó ~50 s al pasar de la explicación a la
// estación con el MISMO ejercicio. Cada vista montaba su propio <video>: el de la explicación se
// destruía y el de la estación volvía a pedir el mismo archivo enseguida, y la Samsung (un solo
// decodificador) no lo soltaba a tiempo. Es lo que hace el sistema viejo (boxes.js): un único
// <video> al que sólo se le cambia la fuente.
//
// Acá el <video> vive en un div propio (`host`) que se mueve de tarjeta en tarjeta. El componente
// <VideoUnicoHost/> lo dibuja con un portal y queda montado mientras dure la pantalla, así que al
// cambiar de vista el elemento es el mismo: si el ejercicio es el mismo, sigue corriendo; si es otro,
// sólo cambia la fuente. Lo usan las TarjetaUnVideo (modo UN_VIDEO) cuando el host está montado.
// Control: scripts/check-tv-legacy.mjs.
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import VideoEjercicio, { reproducirSeguro } from '../VideoEjercicio'

let host = null
let hostVivo = false // se marca al dibujar el host (antes que las tarjetas, que van después en el árbol)
let actual = null // { dueño, src, srcRespaldo, poster, recorte, style, dataClave, alProgreso }
const subs = new Set()

function hostDiv() {
  if (!host && typeof document !== 'undefined') {
    host = document.createElement('div')
    host.setAttribute('data-video-unico', '')
    host.style.cssText = 'position:absolute;top:0;right:0;bottom:0;left:0;z-index:1'
  }
  return host
}

export const videoUnicoActivo = () => hostVivo

// La tarjeta dueña del turno se lleva el video: lo cuelga en su contenedor y le pasa su ejercicio.
export function tomarVideoUnico(contenedor, datos) {
  const h = hostDiv()
  if (!h || !contenedor) return
  actual = datos
  subs.forEach((f) => f())
  if (h.parentNode !== contenedor) contenedor.appendChild(h)
  // Sacarlo del documento lo pausa: al volver a colgarlo se le pide que siga.
  const v = h.querySelector('video')
  if (v) reproducirSeguro(v)
}

// Al desmontarse la tarjeta: se descuelga sólo si sigue siendo suya (la próxima ya se lo pudo llevar).
export function soltarVideoUnico(contenedor, dueño) {
  const h = hostDiv()
  if (h && h.parentNode === contenedor && actual && actual.dueño === dueño) contenedor.removeChild(h)
}

export function VideoUnicoHost() {
  const [, forzar] = useState(0)
  hostVivo = true
  useEffect(() => {
    const f = () => forzar((n) => n + 1)
    subs.add(f)
    return () => { subs.delete(f); hostVivo = false }
  }, [])
  const h = hostDiv()
  if (!h || !actual || !actual.src) return null
  return createPortal(
    <VideoEjercicio
      key="video-unico"
      data-clave={actual.dataClave}
      src={actual.src}
      srcRespaldo={actual.srcRespaldo}
      poster={actual.poster}
      recorte={actual.recorte}
      preload="auto"
      alProgreso={(t) => { if (actual && actual.alProgreso) actual.alProgreso(t) }}
      style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, ...actual.style }}
    />,
    h,
  )
}
