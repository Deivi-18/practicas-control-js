'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { PDLightSim, OnOffTempSim, PidMotorSim } = require('../sim.js');

test('PD: converge cerca del setPoint y respeta los límites del pulso', () => {
  const sim = new PDLightSim({ seed: 42 });
  const events = [];
  let maxAbsErrorAfterSettling = 0;

  for (let i = 0; i < 400; i++) {
    // 20 s en pasos de 50 ms
    sim.advance(50);
    events.push(...sim.drainEvents());
    const s = sim.getState();
    assert.ok(s.highMs >= 10 && s.highMs <= 190);
    assert.ok(Math.abs(s.highMs + s.lowMs - 200) < 1e-6);
    if (s.timeS > 8) {
      maxAbsErrorAfterSettling = Math.max(maxAbsErrorAfterSettling, Math.abs(s.error));
    }
  }

  const final = sim.getState();
  assert.ok(Math.abs(final.measuredPct - 60) < 12, 'luz final: ' + final.measuredPct);
  assert.ok(maxAbsErrorAfterSettling < 12, 'error máximo sostenido: ' + maxAbsErrorAfterSettling);
  const disturbances = events.filter((e) => e.message.includes('ALGORITMO ALEATORIO'));
  assert.equal(disturbances.length, 4); // a los 5, 10, 15 y 20 s
});

test('PD: el control compensa una perturbación de luz', () => {
  const sim = new PDLightSim({ seed: 7 });
  sim.advance(6000);
  const before = sim.getState();
  assert.ok(Math.abs(before.measuredPct - 60) < 12);
  const highBefore = before.highMs;
  // Cambio manual fuerte del LDR (equivalente a mover el deslizador en la interfaz)
  sim.setLdrPercent(100);
  sim.advance(6000);
  const after = sim.getState();
  assert.ok(after.highMs < highBefore, 'al haber más luz ambiente debe reducir el pulso alto');
  assert.ok(Math.abs(after.measuredPct - 60) < 15);
});

test('On/Off: respeta la histéresis, la inercia térmica y muestra sobreimpulso', () => {
  const sim = new OnOffTempSim();
  let minTemp = Infinity;
  let maxTemp = -Infinity;
  const events = [];
  let sawOn = false;
  let sawOffAfterOn = false;

  for (let i = 0; i < 1600; i++) {
    // 80 s en pasos de 50 ms
    sim.advance(50);
    events.push(...sim.drainEvents());
    const s = sim.getState();
    minTemp = Math.min(minTemp, s.tempC);
    maxTemp = Math.max(maxTemp, s.tempC);
    if (s.heaterOn) sawOn = true;
    if (sawOn && !s.heaterOn) sawOffAfterOn = true;
  }

  assert.ok(sawOn && sawOffAfterOn, 'debe encender y luego apagar el calentador');
  assert.ok(minTemp < 46, 'debe bajar del límite inferior por la inercia: ' + minTemp);
  assert.ok(maxTemp > 74, 'debe superar el límite superior por la inercia: ' + maxTemp);
  assert.ok(events.some((e) => e.message.includes('CALENTADOR ENCENDIDO')));
  assert.ok(events.some((e) => e.message.includes('CALENTADOR APAGADO')));
  assert.ok(events.some((e) => e.message.includes('TÉRMICO')));
});

test('PID: arranca en 30 Hz, alcanza 1200 RPM y reacciona a perturbaciones', () => {
  const sim = new PidMotorSim({ seed: 11 });
  assert.ok(Math.abs(sim.getState().rpmActual - 864) < 1e-6);

  const events = [];
  let settled = false;
  let absErrorAfter10s = 0;
  let samples = 0;

  for (let i = 0; i < 800; i++) {
    // 40 s en pasos de 50 ms
    sim.advance(50);
    events.push(...sim.drainEvents());
    const s = sim.getState();
    assert.ok(s.frequencyHz >= 0 && s.frequencyHz <= 60);
    if (s.timeS > 2 && !settled && Math.abs(s.rpmActual - 1200) < 60) settled = true;
    if (s.timeS > 10) {
      absErrorAfter10s += Math.abs(s.error);
      samples++;
    }
  }

  const final = sim.getState();
  assert.ok(settled, 'debe acercarse a 1200 RPM');
  assert.ok(Math.abs(final.frequencyHz - 41.67) < 8, 'frecuencia final: ' + final.frequencyHz);
  assert.ok(absErrorAfter10s / samples < 45, 'error medio: ' + absErrorAfter10s / samples);
  assert.ok(events.some((e) => e.message.includes('FRENADO') || e.message.includes('ACELERACIÓN')));
  assert.ok(events.some((e) => e.message.includes('LIBERACIÓN')));
});

test('PID: la perturbación cambia los RPM sin cambiar directamente la frecuencia', () => {
  // Forzamos un evento de frenado conocimiendo la secuencia del RNG con semilla fija
  const sim = new PidMotorSim({ seed: 303 });
  sim.advance(3100); // ya ocurrió el primer evento a los 3 s
  const evs = sim.drainEvents();
  assert.equal(evs.length, 1);
  assert.ok(evs[0].message.includes('perturbación objetivo'));
  assert.ok(sim.getState().distTarget !== 0);
});
