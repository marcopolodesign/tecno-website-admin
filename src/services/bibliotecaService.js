import { supabase } from '../lib/supabase'

// Biblioteca de rutinas (2026-12-02). Todo lo que decide algo vive en la base: asignar, deshacer y
// sugerir son RPC con chequeo de rol (migración 20261202120000_biblioteca_rutinas.sql). Acá sólo se llama.
export const CATEGORIAS = ['Tren superior', 'Tren inferior', 'Full body', 'Core y movilidad']

export const bibliotecaService = {
  async listar() {
    const { data, error } = await supabase.rpc('biblioteca_plantillas')
    if (error) throw error
    return data || []
  },

  async crear({ titulo, categoria }) {
    const { data, error } = await supabase.rpc('crear_plantilla', { p_titulo: titulo, p_categoria: categoria })
    if (error) throw error
    return data // id de la plantilla (rutina sin socio con su única sesión)
  },

  // La sugerida de cada categoría para ese socio: la que hizo hace más tiempo o nunca.
  async sugeridas(userId) {
    const { data, error } = await supabase.rpc('sugerir_plantillas', { p_user_id: userId })
    if (error) throw error
    return data || []
  },

  async asignarParaHoy(userId, plantillaId) {
    const { data, error } = await supabase.rpc('asignar_plantilla_para_hoy', { p_user_id: userId, p_plantilla_id: plantillaId })
    if (error) throw error
    return data // id de la rutina de hoy (sirve para deshacer)
  },

  async deshacer(asignacionId) {
    const { error } = await supabase.rpc('deshacer_plantilla_para_hoy', { p_asignacion_id: asignacionId })
    if (error) throw error
  },

  // Qué rutina de biblioteca tiene hoy cada uno de estos socios.
  async hoy(userIds) {
    if (!userIds?.length) return []
    const { data, error } = await supabase.rpc('biblioteca_hoy', { p_user_ids: userIds })
    if (error) throw error
    return data || []
  },

  // Las rutinas del socio (más nueva primero) para la línea de tiempo de la ficha.
  async rutinasDeSocio(userId) {
    const { data, error } = await supabase.rpc('rutinas_de_socio', { p_user_id: userId })
    if (error) throw error
    return data || []
  },

  async borrar(plantillaId) {
    const { error } = await supabase.from('training_routines').delete().eq('id', plantillaId)
    if (error) throw error
  },
}

export default bibliotecaService
