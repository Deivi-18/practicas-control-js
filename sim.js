/*
 * Prácticas de Control - Simulador
 * Autor: Jose David Lopez Avila - C.C. 30.901.291
 *
 * Lógica pura (sin DOM) de los tres proyectos de control: PD con modulación
 * de pulsos, On/Off de temperatura y PID de velocidad de motor de inducción
 * monofásico. Se puede usar en el navegador (window.ControlSim) o en Node.js
 * (require('./sim.js')).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ControlSim = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  // Generador pseudoaleatorio reproducible (Mulberry32)
  function makeRng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function signed(value, digits = 0) {
    const v = Number(value);
    const normalized = Object.is(v, -0) ? 0 : v;
    const s = normalized.toFixed(digits);
    return normalized >= 0 ? '+' + s : s;
  }

  /* ========================================================================
   * PROYECTO 1: Control Proporcional - Derivativo con modulación de pulsos
   * ====================================================================== */
  class PDLightSim {
    constructor(options = {}) {
      this.config = Object.assign(
        {
          freqHz: 5.0,
          initialHighMs: 100.0,
          setpointPct: 60.0,
          kp: 0.40,
          kd: 0.80,
          highMinMs: 10.0,
          highMaxMs: 190.0,
          controlMs: 100,
          perturbMs: 5000,
          ambientMaxPct: 20.0,
          ledMaxPct: 80.0,
          initialLdrPercent: 50.0,
        },
        options
      );
      this.seed = options.seed === undefined ? 101 : options.seed;
      this.rng = options.rng || makeRng(this.seed);
      this.reset();
    }

    reset() {
      const c = this.config;
      this.timeMs = 0;
      this.highMs = c.initialHighMs;
      this.lowMs = 1000.0 / c.freqHz - this.highMs;
      this.highUs = this.highMs * 1000;
      this.lowUs = this.lowMs * 1000;
      this.waveIsHigh = true;
      this.waveElapsedUs = 0;
      this.ldrPercent = c.initialLdrPercent;
      this.disturbancePct = 0;
      this.previousError = 0;
      this.lastControlMs = 0;
      this.lastPerturbMs = 0;
      this.events = [];
      this.measuredPct = this.readDetectedLight();
      this.previousError = c.setpointPct - this.measuredPct;
    }

    setLdrPercent(percent) {
      this.ldrPercent = clamp(Number(percent) || 0, 0, 100);
    }

    readDetectedLight() {
      const c = this.config;
      this.ldrPct = this.ldrPercent;
      this.ambientPct = (this.ldrPct / 100.0) * c.ambientMaxPct;
      const periodMs = 1000.0 / c.freqHz;
      const duty = this.highMs / periodMs;
      this.ledPct = c.ledMaxPct * duty;
      const total = this.ambientPct + this.ledPct + this.disturbancePct;
      this.measuredPct = clamp(total, 0, 100);
      return this.measuredPct;
    }

    applyPdControl() {
      const c = this.config;
      const measured = this.readDetectedLight();
      const error = c.setpointPct - measured;
      const deltaError = error - this.previousError;
      const deltaHigh = c.kp * error + c.kd * deltaError;
      this.highMs = clamp(this.highMs + deltaHigh, c.highMinMs, c.highMaxMs);
      this.lowMs = 1000.0 / c.freqHz - this.highMs;
      this.highUs = this.highMs * 1000;
      this.lowUs = this.lowMs * 1000;
      this.previousError = error;
    }

    tick(dtMs) {
      const c = this.config;
      this.timeMs += dtMs;

      // 1) Onda cuadrada por software
      this.waveElapsedUs += dtMs * 1000;
      if (this.waveIsHigh) {
        if (this.waveElapsedUs >= this.highUs) {
          this.waveIsHigh = false;
          this.waveElapsedUs = 0;
        }
      } else if (this.waveElapsedUs >= this.lowUs) {
        this.waveIsHigh = true;
        this.waveElapsedUs = 0;
      }

      // 2) Perturbación aleatoria cada 5 s
      if (this.timeMs + 1e-9 >= this.lastPerturbMs + c.perturbMs) {
        this.lastPerturbMs += c.perturbMs;
        this.disturbancePct = (Math.floor(this.rng() * 201) - 100) / 10.0;
        this.events.push({
          timeMs: this.timeMs,
          type: 'warn',
          message:
            'ALGORITMO ALEATORIO -> cambio de luz: ' +
            signed(this.disturbancePct, 1) +
            ' %',
        });
      }

      // 3) Lazo PD cada 100 ms
      if (this.timeMs + 1e-9 >= this.lastControlMs + c.controlMs) {
        this.lastControlMs += c.controlMs;
        this.applyPdControl();
      }
    }

    advance(dtMs) {
      let remaining = Math.max(0, Number(dtMs) || 0);
      const step = 5; // resolución interna de 5 ms
      while (remaining > 1e-9) {
        const dt = Math.min(step, remaining);
        this.tick(dt);
        remaining -= dt;
      }
    }

    drainEvents() {
      const out = this.events;
      this.events = [];
      return out;
    }

    getState() {
      const c = this.config;
      const measured = this.readDetectedLight();
      const periodMs = 1000.0 / c.freqHz;
      return {
        timeMs: this.timeMs,
        timeS: this.timeMs / 1000,
        freqHz: c.freqHz,
        periodMs,
        setpointPct: c.setpointPct,
        measuredPct: measured,
        error: c.setpointPct - measured,
        highMs: this.highMs,
        lowMs: this.lowMs,
        duty: this.highMs / periodMs,
        kp: c.kp,
        kd: c.kd,
        ldrPercent: this.ldrPercent,
        ldrPct: this.ldrPct,
        ambientPct: this.ambientPct,
        ledPct: this.ledPct,
        disturbancePct: this.disturbancePct,
        waveIsHigh: this.waveIsHigh,
        ledOn: this.waveIsHigh,
      };
    }
  }

  /* ========================================================================
   * PROYECTO 2: Control On/Off de temperatura
   * ====================================================================== */
  class OnOffTempSim {
    constructor(options = {}) {
      this.config = Object.assign(
        {
          minC: 50.0,
          maxC: 70.0,
          stateChangeTimeS: 3.0,
          rateCPerS: 2.0,
          initialTempC: 55.0,
        },
        options
      );
      this.seed = options.seed === undefined ? 202 : options.seed;
      this.rng = options.rng || makeRng(this.seed);
      this.reset();
    }

    reset() {
      const c = this.config;
      this.timeMs = 0;
      this.temperatureC = c.initialTempC;
      this.heaterOn = false;
      this.trend = -1; // +1 sube, -1 baja
      this.inertiaActive = false;
      this.inertiaStartMs = 0;
      this.pendingTrend = -1;
      this.events = [];
    }

    readTemperatureSensor() {
      return this.temperatureC;
    }

    tick(dtMs) {
      const c = this.config;
      this.timeMs += dtMs;

      // 1) ¿Terminó el tiempo para cambio de estado?
      if (
        this.inertiaActive &&
        this.timeMs - this.inertiaStartMs + 1e-9 >= c.stateChangeTimeS * 1000
      ) {
        this.inertiaActive = false;
        this.trend = this.pendingTrend;
        this.events.push({
          timeMs: this.timeMs,
          type: 'info',
          message:
            'TÉRMICO -> termina el tiempo para cambio de estado; tendencia ahora: ' +
            (this.trend > 0 ? 'SUBIENDO' : 'BAJANDO'),
        });
      }

      // 2) Evolución de la temperatura
      this.temperatureC = clamp(
        this.temperatureC + (this.trend * c.rateCPerS * dtMs) / 1000.0,
        -20,
        150
      );

      // 3) Lectura del sensor y control On/Off con histéresis
      const sensorC = this.readTemperatureSensor();
      if (!this.heaterOn && sensorC <= c.minC) {
        this.heaterOn = true;
        this.inertiaActive = true;
        this.inertiaStartMs = this.timeMs;
        this.pendingTrend = +1;
        this.events.push({
          timeMs: this.timeMs,
          type: 'hot',
          message:
            'LÍMITE INFERIOR (' +
            sensorC.toFixed(1) +
            ' °C) -> CALENTADOR ENCENDIDO; durante ' +
            c.stateChangeTimeS.toFixed(1) +
            ' s continúa bajando (inercia térmica)',
        });
      } else if (this.heaterOn && sensorC >= c.maxC) {
        this.heaterOn = false;
        this.inertiaActive = true;
        this.inertiaStartMs = this.timeMs;
        this.pendingTrend = -1;
        this.events.push({
          timeMs: this.timeMs,
          type: 'cool',
          message:
            'LÍMITE SUPERIOR (' +
            sensorC.toFixed(1) +
            ' °C) -> CALENTADOR APAGADO; durante ' +
            c.stateChangeTimeS.toFixed(1) +
            ' s continúa subiendo (inercia térmica)',
        });
      }
    }

    advance(dtMs) {
      let remaining = Math.max(0, Number(dtMs) || 0);
      const step = 10; // resolución interna de 10 ms
      while (remaining > 1e-9) {
        const dt = Math.min(step, remaining);
        this.tick(dt);
        remaining -= dt;
      }
    }

    drainEvents() {
      const out = this.events;
      this.events = [];
      return out;
    }

    getState() {
      const c = this.config;
      const sensorC = this.readTemperatureSensor();
      const remainingInertiaS = this.inertiaActive
        ? Math.max(0, (c.stateChangeTimeS * 1000 - (this.timeMs - this.inertiaStartMs)) / 1000)
        : 0;
      return {
        timeMs: this.timeMs,
        timeS: this.timeMs / 1000,
        tempC: this.temperatureC,
        sensorC,
        minC: c.minC,
        maxC: c.maxC,
        stateChangeTimeS: c.stateChangeTimeS,
        rateCPerS: c.rateCPerS,
        heaterOn: this.heaterOn,
        trend: this.trend,
        trendLabel: this.trend > 0 ? 'SUBIENDO' : 'BAJANDO',
        inertiaActive: this.inertiaActive,
        remainingInertiaS,
      };
    }
  }

  /* ========================================================================
   * PROYECTO 3: Control PID de velocidad de motor de inducción monofásico
   * ====================================================================== */
  class PidMotorSim {
    constructor(options = {}) {
      this.config = Object.assign(
        {
          setpointRpm: 1200.0,
          initialFreqHz: 30.0,
          freqMinHz: 0.0,
          freqMaxHz: 60.0,
          poles: 4,
          slip: 0.04,
          motorTauS: 0.8,
          distTauS: 0.4,
          kp: 0.020,
          ki: 0.120,
          kd: 0.003,
          pidDtMs: 50,
          perturbMs: 3000,
        },
        options
      );
      this.seed = options.seed === undefined ? 303 : options.seed;
      this.rng = options.rng || makeRng(this.seed);
      this.reset();
    }

    reset() {
      const c = this.config;
      this.rpmPerHz = (120.0 / c.poles) * (1.0 - c.slip);
      this.timeMs = 0;
      this.frequencyHz = c.initialFreqHz;
      this.rpmActual = this.rpmPerHz * c.initialFreqHz;
      this.rpmLeido = this.rpmActual;
      this.rpmFiltered = this.rpmActual;
      this.prevRpmFiltered = this.rpmActual;
      this.integral = 0;
      this.distTarget = 0;
      this.distActual = 0;
      this.eventName = 'INICIO';
      this.lastPidMs = 0;
      this.lastPerturbMs = 0;
      this.pTerm = 0;
      this.iTerm = 0;
      this.dTerm = 0;
      this.lastError = 0;
      this.events = [];
    }

    updateDisturbance() {
      const c = this.config;
      let detail;
      if (this.distTarget !== 0) {
        this.distTarget = 0;
        this.eventName = 'LIBERACION';
        detail = 'LIBERACIÓN: perturbación objetivo +0 rpm';
      } else if (this.rng() < 0.5) {
        this.distTarget = -(80 + Math.floor(this.rng() * 141)); // -80 .. -220 rpm
        this.eventName = 'FRENADO';
        detail = 'FRENADO: perturbación objetivo ' + this.distTarget + ' rpm';
      } else {
        this.distTarget = 60 + Math.floor(this.rng() * 121); // +60 .. +180 rpm
        this.eventName = 'ACELERACION';
        detail = 'ACELERACIÓN: perturbación objetivo +' + this.distTarget + ' rpm';
      }
      this.events.push({
        timeMs: this.timeMs,
        type: 'warn',
        message:
          'ALGORITMO ALEATORIO -> ' +
          detail +
          ' (la frecuencia del variador NO cambia por el evento)',
      });
    }

    updatePid(dt) {
      const c = this.config;
      if (dt <= 0) return;
      dt = Math.min(dt, 0.2);

      // 1) Lectura del sensor de RPM (ruido ±1 rpm) y filtro suave
      this.rpmLeido = this.rpmActual + (Math.floor(this.rng() * 21) - 10) / 10.0;
      this.rpmFiltered += 0.2 * (this.rpmLeido - this.rpmFiltered);

      // 2) Control PID
      const error = c.setpointRpm - this.rpmFiltered;
      const dRpm = (this.rpmFiltered - this.prevRpmFiltered) / dt;
      this.prevRpmFiltered = this.rpmFiltered;

      const p = c.kp * error;
      const i = c.ki * this.integral;
      const d = -c.kd * dRpm;
      this.pTerm = p;
      this.iTerm = i;
      this.dTerm = d;
      this.lastError = error;

      const unsat = c.initialFreqHz + p + i + d;
      const canIntegrate =
        (unsat > c.freqMinHz && unsat < c.freqMaxHz) ||
        (unsat >= c.freqMaxHz && error < 0) ||
        (unsat <= c.freqMinHz && error > 0);
      if (canIntegrate) {
        this.integral += error * dt;
      }

      this.frequencyHz = clamp(
        c.initialFreqHz + c.kp * error + c.ki * this.integral - c.kd * dRpm,
        c.freqMinHz,
        c.freqMaxHz
      );
    }

    tick(dtMs) {
      const c = this.config;
      const dtS = dtMs / 1000.0;
      this.timeMs += dtMs;

      // 1) Evento aleatorio cada 3 s (no modifica la frecuencia directamente)
      if (this.timeMs + 1e-9 >= this.lastPerturbMs + c.perturbMs) {
        this.lastPerturbMs += c.perturbMs;
        this.updateDisturbance();
      }

      // 2) Modelo de la perturbación y del motor
      const aDist = Math.min(1, dtS / c.distTauS);
      this.distActual += (this.distTarget - this.distActual) * aDist;

      const targetRpm = this.rpmPerHz * this.frequencyHz + this.distActual;
      const aMotor = Math.min(1, dtS / c.motorTauS);
      this.rpmActual += (targetRpm - this.rpmActual) * aMotor;

      // 3) PID cada 50 ms
      if (this.timeMs + 1e-9 >= this.lastPidMs + c.pidDtMs) {
        const pidNow = this.lastPidMs + c.pidDtMs;
        const dtPid = (pidNow - this.lastPidMs) / 1000.0;
        this.lastPidMs = pidNow;
        this.updatePid(dtPid);
      }
    }

    advance(dtMs) {
      let remaining = Math.max(0, Number(dtMs) || 0);
      const step = 10; // resolución interna de 10 ms
      while (remaining > 1e-9) {
        const dt = Math.min(step, remaining);
        this.tick(dt);
        remaining -= dt;
      }
    }

    drainEvents() {
      const out = this.events;
      this.events = [];
      return out;
    }

    getState() {
      const c = this.config;
      return {
        timeMs: this.timeMs,
        timeS: this.timeMs / 1000,
        setpointRpm: c.setpointRpm,
        frequencyHz: this.frequencyHz,
        initialFreqHz: c.initialFreqHz,
        freqMinHz: c.freqMinHz,
        freqMaxHz: c.freqMaxHz,
        rpmPerHz: this.rpmPerHz,
        poles: c.poles,
        slip: c.slip,
        rpmActual: this.rpmActual,
        rpmLeido: this.rpmLeido,
        rpmFiltered: this.rpmFiltered,
        error: c.setpointRpm - this.rpmLeido,
        errorFiltered: c.setpointRpm - this.rpmFiltered,
        integral: this.integral,
        pTerm: this.pTerm,
        iTerm: this.iTerm,
        dTerm: this.dTerm,
        distTarget: this.distTarget,
        distActual: this.distActual,
        eventName: this.eventName,
        kp: c.kp,
        ki: c.ki,
        kd: c.kd,
      };
    }
  }

  return {
    PDLightSim,
    OnOffTempSim,
    PidMotorSim,
    makeRng,
    signed,
    clamp,
  };
});
