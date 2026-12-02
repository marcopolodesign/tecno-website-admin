import { acotarTiemposTabata } from '../lib/formatos'
import { supabase, toCamelCase, toSnakeCase, getCurrentUser } from '../lib/supabase'
import { acotarSesiones, sugerirHasta, semanasPara, SESIONES_POR_DEFECTO } from './routineVigencia'

// Tabata: 6 rondas de 60 s (trabajo 30-40, descanso = 60 - trabajo). Otros formatos pasan igual.
const tabataAcotado = (d) => acotarTiemposTabata(d.formato, d.trabajoSeg, d.descansoSeg, d.rondas)

export const routinesService = {
  // ==================== BOXES (STATIONS) ====================
  async getBoxes() {
    try {
      // Con su línea y su sede: una estación se llama "3" en cada línea de cada local, así que
      // el número solo no alcanza para elegirla ni para preguntarle qué material tiene.
      const { data, error } = await supabase
        .from('boxes')
        .select('*, production_lines (id, name, line_number, location_id, locations (id, name))')
        .eq('is_active', true)
        .order('box_number', { ascending: true })

      if (error) throw error
      return { data: toCamelCase(data) }
    } catch (error) {
      console.error('Error fetching boxes:', error)
      throw error
    }
  },

  async getBoxElements(boxId) {
    try {
      const { data, error } = await supabase
        .from('box_elements')
        .select('*')
        .eq('box_id', boxId)
        .order('element_name', { ascending: true })

      if (error) throw error
      return { data: toCamelCase(data) }
    } catch (error) {
      console.error('Error fetching box elements:', error)
      throw error
    }
  },

  // ==================== TRAINING ROUTINES ====================
  async getRoutines(clientId = null, status = null) {
    try {
      let query = supabase
        .from('training_routines')
        .select(`
          *,
          users (
            id,
            first_name,
            last_name,
            email
          ),
          routine_sessions (
            id,
            session_number,
            title,
            foco,
            status,
            completed_at
          )
        `)
        .order('created_at', { ascending: false })

      if (clientId) {
        query = query.eq('client_id', clientId)
      }

      if (status) {
        query = query.eq('status', status)
      }

      const { data, error } = await query

      if (error) throw error
      return { data: toCamelCase(data) }
    } catch (error) {
      console.error('Error fetching routines:', error)
      throw error
    }
  },

  async getRoutine(id) {
    try {
      const { data, error } = await supabase
        .from('training_routines')
        .select(`
          *,
          users (
            id,
            first_name,
            last_name,
            email
          ),
          arquetipos (
            id,
            nombre
          ),
          routine_sessions (
            id,
            session_number,
            title,
            description,
            foco,
            status,
            completed_at,
            session_exercises (
              id,
              exercise_order,
              box_id,
              box_number,
              is_cooldown,
              sets_reps,
              rest_time,
              repetition_time,
              weight_kg,
              micro_pause,
              notes,
              formato,
              rondas,
              trabajo_seg,
              descanso_seg,
              ejercicios_por_minuto,
              segundos_por_ejercicio,
              is_pinned,
              formato_fijo,
              is_auto_generated,
              boxes (
                id,
                name,
                box_number
              ),
              exercises!session_exercises_exercise_id_fkey (
                id,
                name,
                description,
                instructions,
                difficulty_level,
                exercise_categories (
                  id,
                  name,
                  body_zones (
                    id,
                    name
                  )
                )
              )
            )
          )
        `)
        .eq('id', id)
        .single()

      if (error) throw error
      return { data: toCamelCase(data) }
    } catch (error) {
      console.error('Error fetching routine:', error)
      throw error
    }
  },

  async createRoutine(routineData) {
    try {
      const user = await getCurrentUser()
      
      // Cantidad de sesiones y vigencia las elige el coach (default 30 sesiones). Si no manda
      // "hasta", se sugiere desde + semanas necesarias a la frecuencia del socio (3/sem sin dato).
      const startDate = routineData.validFrom || new Date().toISOString().split('T')[0]
      const totalSessions = acotarSesiones(routineData.totalSessions ?? SESIONES_POR_DEFECTO)
      const freq = routineData.weeklyFrequency

      const insertData = {
        client_id: routineData.clientId,
        title: routineData.title,
        description: routineData.description || null,
        valid_from: startDate,
        valid_until: routineData.validUntil || sugerirHasta(startDate, totalSessions, freq),
        total_sessions: totalSessions,
        estimated_weeks: semanasPara(totalSessions, freq),
        goals: routineData.goal ? [routineData.goal] : null,
        status: 'active',
        created_by: user?.id,
        assigned_trainer_id: routineData.assignedTrainerId || user?.id
      }

      const { data, error } = await supabase
        .from('training_routines')
        .insert([insertData])
        .select()
        .single()

      if (error) throw error
      return { data: toCamelCase(data) }
    } catch (error) {
      console.error('Error creating routine:', error)
      throw error
    }
  },

  async updateRoutine(id, routineData) {
    try {
      const { data, error } = await supabase
        .from('training_routines')
        .update(toSnakeCase(routineData))
        .eq('id', id)
        .select()
        .single()

      if (error) throw error
      return { data: toCamelCase(data) }
    } catch (error) {
      console.error('Error updating routine:', error)
      throw error
    }
  },

  async deleteRoutine(id) {
    try {
      const { error } = await supabase
        .from('training_routines')
        .delete()
        .eq('id', id)

      if (error) throw error
      return { success: true }
    } catch (error) {
      console.error('Error deleting routine:', error)
      throw error
    }
  },

  // ==================== ROUTINE SESSIONS ====================
  async getSessions(routineId) {
    try {
      const { data, error } = await supabase
        .from('routine_sessions')
        .select(`
          *,
          session_exercises (
            id,
            exercise_order,
            box_id,
            box_number,
            is_cooldown,
            sets_reps,
            rest_time,
            repetition_time,
            weight_kg,
            micro_pause,
            notes,
            boxes (
              id,
              name,
              box_number
            ),
            exercises!session_exercises_exercise_id_fkey (
              id,
              name,
              description,
              difficulty_level
            )
          )
        `)
        .eq('routine_id', routineId)
        .order('session_number', { ascending: true })

      if (error) throw error
      return { data: toCamelCase(data) }
    } catch (error) {
      console.error('Error fetching sessions:', error)
      throw error
    }
  },

  // Igual forma que las routine_sessions anidadas de getRoutine (mismos campos de
  // session_exercises: formato/rondas/trabajo_seg/... que la lista de Rutinas necesita para
  // pintar la modalidad de cada estación), pero sin traer toda la fila de training_routines ni
  // users/arquetipos. La usa el refresco en vivo mientras se está generando una rutina
  // (Routines.jsx): un fetchRoutineDetail entero pone loadingDetail y tapa el panel con el
  // spinner grande — esto sólo trae lo que cambia sesión a sesión, para reemplazar
  // selectedRoutine.routineSessions in place sin taparle la pantalla al coach que está mirando.
  async getRoutineSessionsLive(routineId) {
    try {
      const { data, error } = await supabase
        .from('routine_sessions')
        .select(`
          id,
          session_number,
          title,
          description,
          foco,
          status,
          completed_at,
          session_exercises (
            id,
            exercise_order,
            box_id,
            box_number,
            is_cooldown,
            sets_reps,
            rest_time,
            repetition_time,
            weight_kg,
            micro_pause,
            notes,
            formato,
            rondas,
            trabajo_seg,
            descanso_seg,
            ejercicios_por_minuto,
            segundos_por_ejercicio,
            is_pinned,
            formato_fijo,
            is_auto_generated,
            boxes (
              id,
              name,
              box_number
            ),
            exercises!session_exercises_exercise_id_fkey (
              id,
              name,
              description,
              instructions,
              difficulty_level,
              exercise_categories (
                id,
                name,
                body_zones (
                  id,
                  name
                )
              )
            )
          )
        `)
        .eq('routine_id', routineId)
        .order('session_number', { ascending: true })

      if (error) throw error
      return { data: toCamelCase(data) }
    } catch (error) {
      console.error('Error fetching live routine sessions:', error)
      throw error
    }
  },

  // Realtime de las sesiones de una rutina mientras se está generando — para que la lista se
  // vaya llenando sola (en la pestaña que la disparó Y en cualquier otra que tenga la misma
  // rutina abierta) en vez de esperar a que el coach recargue. routine_sessions sí tiene
  // routine_id para filtrar; session_exercises no (sólo session_id), así que esa tabla no se
  // puede filtrar por rutina directo — pero como generar_sesion inserta la sesión Y sus
  // ejercicios en la misma transacción, el INSERT de routine_sessions llega por este canal
  // recién cuando ambos ya están commiteados: alcanza con reaccionar a esta tabla y volver a
  // pedir getRoutineSessionsLive.
  subscribeToRoutineSessions(routineId, onChange) {
    const channel = supabase
      .channel(`routine-sessions-${routineId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'routine_sessions', filter: `routine_id=eq.${routineId}` },
        onChange
      )
      .subscribe()

    return () => supabase.removeChannel(channel)
  },

  async getSessionExercisesByBox(sessionId) {
    try {
      const { data, error } = await supabase
        .rpc('get_session_exercises_by_box', { p_session_id: sessionId })

      if (error) throw error
      return { data: toCamelCase(data) }
    } catch (error) {
      console.error('Error fetching session exercises by box:', error)
      throw error
    }
  },

  async createSession(sessionData) {
    try {
      const insertData = {
        routine_id: sessionData.routineId,
        session_number: sessionData.sessionNumber,
        title: sessionData.title || `Sesión ${sessionData.sessionNumber}`,
        description: sessionData.description || null,
        foco: sessionData.foco || null,
        status: sessionData.sessionNumber === 1 ? 'available' : 'locked'
      }

      const { data, error } = await supabase
        .from('routine_sessions')
        .insert([insertData])
        .select()
        .single()

      if (error) throw error
      return { data: toCamelCase(data) }
    } catch (error) {
      console.error('Error creating session:', error)
      throw error
    }
  },

  async updateSession(id, sessionData) {
    try {
      const { data, error } = await supabase
        .from('routine_sessions')
        .update(toSnakeCase(sessionData))
        .eq('id', id)
        .select()
        .single()

      if (error) throw error
      return { data: toCamelCase(data) }
    } catch (error) {
      console.error('Error updating session:', error)
      throw error
    }
  },

  async deleteSession(id) {
    try {
      const { error } = await supabase
        .from('routine_sessions')
        .delete()
        .eq('id', id)

      if (error) throw error
      return { success: true }
    } catch (error) {
      console.error('Error deleting session:', error)
      throw error
    }
  },

  // ==================== SESSION EXERCISES ====================
  async addExerciseToSession(sessionExerciseData) {
    try {
      const insertData = {
        session_id: sessionExerciseData.sessionId,
        exercise_id: sessionExerciseData.exerciseId,
        exercise_order: sessionExerciseData.exerciseOrder,
        box_id: sessionExerciseData.boxId || null,
        box_number: sessionExerciseData.boxNumber || null,
        sets_reps: sessionExerciseData.setsReps,
        rest_time: sessionExerciseData.restTime || '60s',
        repetition_time: sessionExerciseData.repetitionTime || null,
        weight_kg: sessionExerciseData.weightKg || null,
        micro_pause: sessionExerciseData.microPause || 0,
        notes: sessionExerciseData.notes || null,
        is_cooldown: sessionExerciseData.isCooldown || false,
        is_pinned: sessionExerciseData.isPinned || false,
        // Series leaves these null on purpose — the CHECK on session_exercises rejects a timed
        // format with no duration, and rejects Series carrying one.
        formato: sessionExerciseData.formato || 'Series',
        rondas: tabataAcotado(sessionExerciseData).rondas || null,
        trabajo_seg: tabataAcotado(sessionExerciseData).trabajoSeg || null,
        descanso_seg: tabataAcotado(sessionExerciseData).descansoSeg ?? null,
        // De la ESTACIÓN, como formato/rondas/trabajo_seg — se replica igual en todas sus filas
        // (ver syncEstacionFormato). segundos_por_ejercicio es de CADA fila: null = va por reps.
        ejercicios_por_minuto: sessionExerciseData.ejerciciosPorMinuto || null,
        segundos_por_ejercicio: sessionExerciseData.segundosPorEjercicio || null
      }

      const { data, error } = await supabase
        .from('session_exercises')
        .insert([insertData])
        .select(`
          *,
          boxes (
            id,
            name,
            box_number
          ),
          exercises!session_exercises_exercise_id_fkey (
            id,
            name,
            description,
            difficulty_level
          )
        `)
        .single()

      if (error) throw error
      return { data: toCamelCase(data) }
    } catch (error) {
      console.error('Error adding exercise to session:', error)
      throw error
    }
  },

  async updateSessionExercise(id, exerciseData) {
    try {
      // El formulario guarda los campos numéricos vacíos como '' (inputs controlados), y la base
      // los rechaza: "invalid input syntax for type integer". Pasaba al editar cualquier ejercicio
      // de una sesión generada (Lucas, 2026-09-24). Vacío = sin valor; micro_pause usa 0, que es
      // su default al crear (ver addExerciseToSession).
      const limpio = { ...exerciseData }
      for (const k of ['repetitionTime', 'weightKg', 'rondas', 'trabajoSeg', 'descansoSeg', 'ejerciciosPorMinuto', 'segundosPorEjercicio']) {
        if (limpio[k] === '') limpio[k] = null
      }
      if (limpio.microPause === '' || limpio.microPause == null) {
        if ('microPause' in limpio) limpio.microPause = 0
      }
      const { data, error } = await supabase
        .from('session_exercises')
        .update(toSnakeCase(limpio))
        .eq('id', id)
        .select()
        .single()

      if (error) throw error
      return { data: toCamelCase(data) }
    } catch (error) {
      console.error('Error updating session exercise:', error)
      throw error
    }
  },

  // Fijar/soltar la modalidad de una estación entera (como el pin de un ejercicio, pero de la
  // estación): con la modalidad fija, el motor mantiene formato y cantidad de ejercicios al
  // generar — ver 20261029180000_motor_segmento_por_puesto_y_modalidad_fija.sql.
  async setEstacionFormatoFijo(sessionId, boxNumber, fijo) {
    const { error } = await supabase
      .from('session_exercises')
      .update({ formato_fijo: fijo })
      .eq('session_id', sessionId)
      .eq('box_number', boxNumber)
      .eq('is_cooldown', false)
    if (error) throw error
    return { success: true }
  },

  // Cómo quedarían las próximas sesiones generadas, sin guardar nada: previsualizar_semana()
  // corre el motor adentro de un bloque que se deshace y devuelve el resultado.
  async previsualizarSemana(routineId, sesiones = 5) {
    const { data, error } = await supabase.rpc('previsualizar_semana', {
      p_routine_id: routineId,
      p_sesiones: sesiones,
    })
    if (error) throw error
    return toCamelCase(data || [])
  },

  async removeExerciseFromSession(id) {
    try {
      const { error } = await supabase
        .from('session_exercises')
        .delete()
        .eq('id', id)

      if (error) throw error
      return { success: true }
    } catch (error) {
      console.error('Error removing exercise from session:', error)
      throw error
    }
  },

  // La modalidad es de la estación entera, no de cada fila — todas las de un mismo
  // session_id + box_number tienen que compartir formato/rondas/trabajo_seg/descanso_seg. Se
  // corre después de guardar cualquiera de sus ejercicios, para que el resto de la estación
  // quede sincronizado con el cambio (excluye la fila recién guardada: esa ya salió con estos
  // valores en el propio insert/update).
  async syncEstacionFormato(sessionId, boxNumber, formatoData, exceptoId = null) {
    try {
      let query = supabase
        .from('session_exercises')
        .update({
          formato: formatoData.formato || 'Series',
          rondas: tabataAcotado(formatoData).rondas || null,
          trabajo_seg: tabataAcotado(formatoData).trabajoSeg || null,
          descanso_seg: tabataAcotado(formatoData).descansoSeg ?? null,
          // De la estación, igual que los tres de arriba — no de cada fila (eso es
          // segundos_por_ejercicio, que cada fila trae y guarda por su cuenta).
          ejercicios_por_minuto: formatoData.ejerciciosPorMinuto || null
        })
        .eq('session_id', sessionId)
        .eq('box_number', boxNumber)
        .eq('is_cooldown', false)

      if (exceptoId) query = query.neq('id', exceptoId)

      const { error } = await query
      if (error) throw error
      return { success: true }
    } catch (error) {
      console.error('Error syncing station modality:', error)
      throw error
    }
  },

  async reorderSessionExercises(sessionId, exerciseOrders) {
    try {
      // Update each exercise's order
      for (const item of exerciseOrders) {
        await supabase
          .from('session_exercises')
          .update({ exercise_order: item.order })
          .eq('id', item.id)
      }
      return { success: true }
    } catch (error) {
      console.error('Error reordering exercises:', error)
      throw error
    }
  },

  // ==================== UTILITY METHODS ====================
  async getClientRoutines(clientId) {
    return this.getRoutines(clientId)
  },

  async getActiveRoutines() {
    return this.getRoutines(null, 'active')
  },

  async duplicateRoutine(routineId, newClientId) {
    try {
      // Get the original routine with all its data
      const { data: original } = await this.getRoutine(routineId)
      if (!original) throw new Error('Routine not found')

      // Create new routine
      const { data: newRoutine } = await this.createRoutine({
        clientId: newClientId,
        title: `${original.title} (Copia)`,
        description: original.description,
        goal: original.goals?.[0] || null
      })

      // Duplicate sessions and exercises
      for (const session of original.routineSessions || []) {
        const { data: newSession } = await this.createSession({
          routineId: newRoutine.id,
          sessionNumber: session.sessionNumber,
          title: session.title,
          description: session.description
        })

        // Duplicate exercises in the session (including box info)
        for (const exercise of session.sessionExercises || []) {
          await this.addExerciseToSession({
            sessionId: newSession.id,
            exerciseId: exercise.exercises.id,
            exerciseOrder: exercise.exerciseOrder,
            boxId: exercise.boxId,
            boxNumber: exercise.boxNumber,
            setsReps: exercise.setsReps,
            restTime: exercise.restTime,
            repetitionTime: exercise.repetitionTime,
            weightKg: exercise.weightKg,
            microPause: exercise.microPause,
            notes: exercise.notes,
            isCooldown: exercise.isCooldown || false
          })
        }
      }

      return { data: newRoutine }
    } catch (error) {
      console.error('Error duplicating routine:', error)
      throw error
    }
  }
}

export default routinesService

