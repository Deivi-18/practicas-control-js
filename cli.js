#!/usr/bin/env node
/*
 * Simulador por línea de comandos (Node.js) de las tres prácticas de control.
 * Uso:
 *   node cli.js all --seconds 30 --seed 123 --ldr 50
 *   node cli.js pd --seconds 20 --ldr 50
 *   node cli.js onoff --seconds 40
 *   node cli.js pid --seconds 30
 */
'use strict';

const { PDLightSim, OnOffTempSim, PidMotorSim, signed } = require('./sim.js');

function parseArgs(argv) {
  const args = { target: 'all', seconds: 30, seed: 12345, ldr: 50 };
  const rest = argv.slice(2);
  if (rest[0] && !rest[0].startsWith('--')) {
    args.target = rest.shift().toLowerCase();
  }
  for (let i = 0; i < rest.length; i++) {
    const key = rest[i];
    const val = rest[i + 1];
    if (key === '--seconds' || key === '-s') {
      args.seconds = Math.max(1, Number(val) || 30);
      i++;
    } else if (key === '--seed') {
      args.seed = (Number(val) || 12345) >>> 0;
      i++;
    } else if (key === '--ldr') {
      args.ldr = Math.min(100, Math.max(0, Number(val)));
      i++;
    } else if (key === '--help' || key === '-h') {
      args.help = true;
    }
  }
  return args;
}

function usage() {
  console.log(`
Prácticas de Control - Simulador (Node.js)

Uso:
  node cli.js [pd|onoff|pid|all] [opciones]

Opciones:
  --seconds N   Duración simulada en segundos (por defecto 30)
  --seed N      Semilla aleatoria reproducible (por defecto 12345)
  --ldr N       Nivel del LDR en % para el proyecto PD, 0..100 (por defecto 50)
  --help        Muestra esta ayuda

Ejemplos:
  node cli.js pd --seconds 20 --ldr 75
  node cli.js onoff --seconds 45
  node cli.js pid --seconds 30
  node cli.js all --seconds 40
`);
}

function runPD(seconds, seed, ldrPercent) {
  const sim = new PDLightSim({ seed, initialLdrPercent: ldrPercent });
  const totalMs = seconds * 1000;
  let nextPrint = 500;
  console.log('\n=== PROYECTO 1: CONTROL PD CON MODULACIÓN DE PULSOS ===');
  const c = sim.config;
  console.log(
    `Config -> frecuencia: ${c.freqHz.toFixed(2)} Hz | alto inicial: ${c.initialHighMs.toFixed(1)} ms | bajo inicial: ${(1000 / c.freqHz - c.initialHighMs).toFixed(1)} ms | setPoint: ${c.setpointPct.toFixed(1)} % | LDR: ${ldrPercent.toFixed(0)} %`
  );
  console.log(
    `PD -> Kp=${c.kp.toFixed(2)} ms/% | Kd=${c.kd.toFixed(2)} ms/% | muestreo=${c.controlMs} ms | perturbación aleatoria cada ${(c.perturbMs / 1000).toFixed(0)} s`
  );

  while (sim.timeMs < totalMs) {
    sim.advance(50);
    for (const ev of sim.drainEvents()) {
      console.log(`[t=${(ev.timeMs / 1000).toFixed(1)} s] ${ev.message}`);
    }
    while (sim.timeMs + 1e-9 >= nextPrint) {
      const s = sim.getState();
      console.log(
        `[PD t=${s.timeS.toFixed(1)} s] Salida1 -> f=${s.freqHz.toFixed(2)} Hz, alto=${s.highMs.toFixed(1)} ms, bajo=${s.lowMs.toFixed(1)} ms | Entrada1 -> f=${s.freqHz.toFixed(2)} Hz, alto=${s.highMs.toFixed(1)} ms, bajo=${s.lowMs.toFixed(1)} ms, luz=${s.measuredPct.toFixed(1)} % | SP=${s.setpointPct.toFixed(1)} % error=${signed(s.error, 1)} % | LDR=${s.ldrPct.toFixed(1)} % LED=${s.ledPct.toFixed(1)} % dist=${signed(s.disturbancePct, 1)} %`
      );
      nextPrint += 500;
    }
  }
}

function runOnOff(seconds, seed) {
  const sim = new OnOffTempSim({ seed });
  const totalMs = seconds * 1000;
  let nextPrint = 500;
  console.log('\n=== PROYECTO 2: CONTROL ON/OFF DE TEMPERATURA ===');
  const c = sim.config;
  console.log(
    `Config -> Rango mínimo: ${c.minC.toFixed(0)} °C | Rango máximo: ${c.maxC.toFixed(0)} °C | Tiempo para cambio de estado: ${c.stateChangeTimeS.toFixed(1)} s | Temp. inicial: ${c.initialTempC.toFixed(1)} °C | Velocidad: ${c.rateCPerS.toFixed(1)} °C/s`
  );

  while (sim.timeMs < totalMs) {
    sim.advance(50);
    for (const ev of sim.drainEvents()) {
      console.log(`[t=${(ev.timeMs / 1000).toFixed(1)} s] ${ev.message}`);
    }
    while (sim.timeMs + 1e-9 >= nextPrint) {
      const s = sim.getState();
      console.log(
        `[ON/OFF t=${s.timeS.toFixed(1)} s] Entrada1 -> Temperatura muestreada: ${s.sensorC.toFixed(1)} °C | Salida1 -> Temperatura: ${s.tempC.toFixed(1)} °C, Calentador: ${s.heaterOn ? 'ENCENDIDO' : 'APAGADO'} | Tendencia: ${s.trendLabel} | Config: min=${s.minC.toFixed(0)} °C, max=${s.maxC.toFixed(0)} °C, t_cambio=${s.stateChangeTimeS.toFixed(1)} s | Inercia: ${s.inertiaActive ? 'ACTIVA' : 'TERMINADA'}`
      );
      nextPrint += 500;
    }
  }
}

function runPid(seconds, seed) {
  const sim = new PidMotorSim({ seed });
  const totalMs = seconds * 1000;
  let nextPrint = 500;
  console.log('\n=== PROYECTO 3: CONTROL PID DE VELOCIDAD - MOTOR DE INDUCCIÓN MONOFÁSICO ===');
  const c = sim.config;
  console.log(
    `Config -> Set Point: ${c.setpointRpm.toFixed(0)} RPM | Frecuencia inicial: ${c.initialFreqHz.toFixed(1)} Hz`
  );
  console.log(
    `Motor simulado -> ${c.poles} polos, deslizamiento ${(c.slip * 100).toFixed(0)} %, relación ${sim.rpmPerHz.toFixed(2)} rpm/Hz | RPM inicial: ${sim.rpmActual.toFixed(0)}`
  );
  console.log(
    `PID -> Kp=${c.kp.toFixed(3)} Hz/rpm | Ki=${c.ki.toFixed(3)} Hz/(rpm·s) | Kd=${c.kd.toFixed(4)} Hz/(rpm/s) | muestreo=${c.pidDtMs} ms | perturbación cada ${(c.perturbMs / 1000).toFixed(0)} s`
  );

  while (sim.timeMs < totalMs) {
    sim.advance(50);
    for (const ev of sim.drainEvents()) {
      console.log(`[t=${(ev.timeMs / 1000).toFixed(1)} s] ${ev.message}`);
    }
    while (sim.timeMs + 1e-9 >= nextPrint) {
      const s = sim.getState();
      console.log(
        `[PID t=${s.timeS.toFixed(1)} s] Salida1 -> Frecuencia=${s.frequencyHz.toFixed(2)} Hz, RPM leídos=${s.rpmLeido.toFixed(1)} | Entrada1 -> Frecuencia=${s.frequencyHz.toFixed(2)} Hz, RPM actual=${s.rpmActual.toFixed(1)} | SP=${s.setpointRpm.toFixed(0)} RPM | error=${signed(s.error, 1)} rpm | dist=${signed(s.distActual, 0)} rpm | evento=${s.eventName}`
      );
      nextPrint += 500;
    }
  }
}

function main() {
  const args = parseArgs(process.argv);
  if (args.help) {
    usage();
    return;
  }
  const valid = ['all', 'pd', 'onoff', 'pid'];
  if (!valid.includes(args.target)) {
    console.error(`Proyecto desconocido: ${args.target}`);
    usage();
    process.exitCode = 1;
    return;
  }
  if (args.target === 'all' || args.target === 'pd') runPD(args.seconds, args.seed, args.ldr);
  if (args.target === 'all' || args.target === 'onoff') runOnOff(args.seconds, args.seed + 1);
  if (args.target === 'all' || args.target === 'pid') runPid(args.seconds, args.seed + 2);
}

main();
