// Control "lo arreglado no vuelve": la cantidad de sesiones y la vigencia de una rutina no se
// clavan en 30. Falla si el motor deja de respetar total_sessions o si vuelve un 30 hardcodeado.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {
  numerosAGenerar, sugerirHasta, extender, semanasPara, frecuenciaSemanal, acotarSesiones,
} from '../src/services/routineVigencia.js'

// total_sessions = 45, 5 a mano -> 40 sesiones nuevas, de la 6 a la 45
const n45 = numerosAGenerar(45, 5)
assert.equal(n45.length, 40); assert.equal(n45[0], 6); assert.equal(n45.at(-1), 45)
// total 12 -> no genera de más
assert.equal(numerosAGenerar(12, 3).length, 9)
// extender: ya existen 1..30, total nuevo 36 -> sólo 31..36
assert.deepEqual(numerosAGenerar(36, 5, Array.from({ length: 30 }, (_, i) => i + 1)), [31, 32, 33, 34, 35, 36])
assert.equal(acotarSesiones(500), 120); assert.equal(acotarSesiones(0), 1)
// sugerencia de "hasta": 45 sesiones a 3/sem = 15 semanas = 105 días -> desde + 104
assert.equal(semanasPara(45, 3), 15)
assert.equal(sugerirHasta('2026-12-01', 45, 3), '2027-03-15')
assert.equal(sugerirHasta('2026-12-01', 30, undefined), '2027-02-08') // sin frecuencia: 3/sem
assert.equal(frecuenciaSemanal(null), 3); assert.equal(frecuenciaSemanal(5), 5)
// +2 semanas a un socio de 4/sem: +14 días, +8 sesiones
assert.deepEqual(extender({ validUntil: '2026-12-31', totalSessions: 30 }, 2, 4), { validUntil: '2027-01-14', totalSessions: 38 })

// Nada de 30 clavado en el motor ni en el alta
const gen = fs.readFileSync(new URL('../src/services/routineGenerationService.js', import.meta.url), 'utf8')
assert.ok(gen.includes('numerosAGenerar'), 'routineGenerationService debe decidir el rango con numerosAGenerar')
assert.ok(!/n\s*<=\s*30\b/.test(gen), 'routineGenerationService clava 30')
const svc = fs.readFileSync(new URL('../src/services/routinesService.js', import.meta.url), 'utf8')
assert.ok(!/getDate\(\)\s*\+\s*30/.test(svc), 'createRoutine clava vigencia de 30 días')
assert.ok(svc.includes('total_sessions'), 'createRoutine debe guardar total_sessions')
console.log('check-vigencia-sesiones OK')
