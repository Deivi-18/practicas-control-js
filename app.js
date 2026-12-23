/*
 * Interfaz web del simulador de las Prácticas de Control.
 * Autor: Jose David Lopez Avila - C.C. 30.901.291
 */
(function () {
  'use strict';

  const { PDLightSim, OnOffTempSim, PidMotorSim, signed, clamp } = window.ControlSim;
  const $ = (id) => document.getElementById(id);
  const FONT = '"Cascadia Code", "JetBrains Mono", Consolas, monospace';

  const projects = {};
  let activeKey = 'pd';
  let running = true;
  let speed = 2;
  let lastTs = performance.now();
  let seedCounter = 1;

  function nextSeed() {
    seedCounter++;
    return (((Date.now() & 0xffffffff) ^ Math.imul(seedCounter, 2654435761) ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) || 1;
  }

  function pad16(text) {
    return String(text).padEnd(16, ' ').slice(0, 16);
  }

  /* ------------------------ Creación de simulaciones ----------------------- */
  function createSim(key) {
    if (key === 'pd') {
      return new PDLightSim({
        seed: nextSeed(),
        initialLdrPercent: Number($('pd-ldr').value),
      });
    }
    if (key === 'onoff') {
      return new OnOffTempSim({ seed: nextSeed() });
    }
    return new PidMotorSim({ seed: nextSeed() });
  }

  function setupLines(key, sim) {
    const c = sim.config;
    if (key === 'pd') {
      return [
        { text: '=== PROYECTO 1: CONTROL PD CON MODULACIÓN DE PULSOS ===', cls: 'setup' },
        {
          text:
            `Config -> frecuencia: ${c.freqHz.toFixed(2)} Hz | alto inicial: ${c.initialHighMs.toFixed(1)} ms | bajo inicial: ${(1000 / c.freqHz - c.initialHighMs).toFixed(1)} ms | setPoint: ${c.setpointPct.toFixed(1)} %`,
          cls: 'setup',
        },
        {
          text:
            `PD -> Kp=${c.kp.toFixed(2)} ms/% | Kd=${c.kd.toFixed(2)} ms/% | muestreo=${c.controlMs} ms | perturbación aleatoria cada ${(c.perturbMs / 1000).toFixed(0)} s`,
          cls: 'setup',
        },
      ];
    }
    if (key === 'onoff') {
      return [
        { text: '=== PROYECTO 2: CONTROL ON/OFF DE TEMPERATURA ===', cls: 'setup' },
        {
          text:
            `Config -> Rango mínimo: ${c.minC.toFixed(0)} °C | Rango máximo: ${c.maxC.toFixed(0)} °C | Tiempo para cambio de estado: ${c.stateChangeTimeS.toFixed(1)} s | Temp. inicial: ${c.initialTempC.toFixed(1)} °C | Velocidad: ${c.rateCPerS.toFixed(1)} °C/s`,
          cls: 'setup',
        },
      ];
    }
    return [
      { text: '=== PROYECTO 3: CONTROL PID DE VELOCIDAD - MOTOR DE INDUCCIÓN MONOFÁSICO ===', cls: 'setup' },
      {
        text: `Config -> Set Point: ${c.setpointRpm.toFixed(0)} RPM | Frecuencia inicial: ${c.initialFreqHz.toFixed(1)} Hz`,
        cls: 'setup',
      },
      {
        text:
          `Motor simulado -> ${c.poles} polos, deslizamiento ${(c.slip * 100).toFixed(0)} %, relación ${sim.rpmPerHz.toFixed(2)} rpm/Hz | RPM inicial: ${sim.rpmActual.toFixed(0)}`,
        cls: 'setup',
      },
      {
        text:
          `PID -> Kp=${c.kp.toFixed(3)} Hz/rpm | Ki=${c.ki.toFixed(3)} Hz/(rpm·s) | Kd=${c.kd.toFixed(4)} Hz/(rpm/s) | muestreo=${c.pidDtMs} ms | perturbación cada ${(c.perturbMs / 1000).toFixed(0)} s`,
        cls: 'setup',
      },
    ];
  }

  /* ------------------------------ Serial ---------------------------------- */
  function appendSerial(p, text, cls) {
    const div = document.createElement('div');
    div.className = 'serial-line ' + (cls || '');
    div.textContent = text;
    p.serialEl.appendChild(div);
    while (p.serialEl.childElementCount > 350) {
      p.serialEl.removeChild(p.serialEl.firstElementChild);
    }
    p.serialEl.scrollTop = p.serialEl.scrollHeight;
  }

  function formatSerial(key, s) {
    if (key === 'pd') {
      return `[PD t=${s.timeS.toFixed(1)} s] Salida1 -> f=${s.freqHz.toFixed(2)} Hz, alto=${s.highMs.toFixed(1)} ms, bajo=${s.lowMs.toFixed(1)} ms | Entrada1 -> f=${s.freqHz.toFixed(2)} Hz, alto=${s.highMs.toFixed(1)} ms, bajo=${s.lowMs.toFixed(1)} ms, luz=${s.measuredPct.toFixed(1)} % | SP=${s.setpointPct.toFixed(1)} % error=${signed(s.error, 1)} % | LDR=${s.ldrPct.toFixed(1)} % LED=${s.ledPct.toFixed(1)} % dist=${signed(s.disturbancePct, 1)} %`;
    }
    if (key === 'onoff') {
      return `[ON/OFF t=${s.timeS.toFixed(1)} s] Entrada1 -> Temperatura muestreada: ${s.sensorC.toFixed(1)} °C | Salida1 -> Temperatura: ${s.tempC.toFixed(1)} °C, Calentador: ${s.heaterOn ? 'ENCENDIDO' : 'APAGADO'} | Tendencia: ${s.trendLabel} | Config: min=${s.minC.toFixed(0)} °C, max=${s.maxC.toFixed(0)} °C, t_cambio=${s.stateChangeTimeS.toFixed(1)} s | Inercia: ${s.inertiaActive ? 'ACTIVA' : 'TERMINADA'}`;
    }
    return `[PID t=${s.timeS.toFixed(1)} s] Salida1 -> Frecuencia=${s.frequencyHz.toFixed(2)} Hz, RPM leídos=${s.rpmLeido.toFixed(1)} | Entrada1 -> Frecuencia=${s.frequencyHz.toFixed(2)} Hz, RPM actual=${s.rpmActual.toFixed(1)} | SP=${s.setpointRpm.toFixed(0)} RPM | error=${signed(s.error, 1)} rpm | dist=${signed(s.distActual, 0)} rpm | evento=${s.eventName}`;
  }

  function handleEvents(key) {
    const p = projects[key];
    for (const ev of p.sim.drainEvents()) {
      const cls = 'event ' + (ev.type || '');
      appendSerial(p, `[t=${(ev.timeMs / 1000).toFixed(1)} s] ${ev.message}`, cls);
    }
  }

  /* ------------------------- Actualización visual -------------------------- */
  function updateProjectVisuals(key, s) {
    if (key === 'pd') {
      $('pd-led').classList.toggle('on', s.ledOn);
      $('pd-led-label').textContent = s.ledOn ? 'LED ENCENDIDO' : 'LED APAGADO';
      $('pd-light').textContent = s.measuredPct.toFixed(1) + ' %';
      $('pd-error').textContent = signed(s.error, 1) + ' %';
      $('pd-high').textContent = s.highMs.toFixed(1) + ' ms';
      $('pd-low').textContent = s.lowMs.toFixed(1) + ' ms';
      $('pd-duty').textContent = (s.duty * 100).toFixed(1) + ' %';
      $('pd-dist').textContent = signed(s.disturbancePct, 1) + ' %';
      $('pd-ambient').textContent = s.ambientPct.toFixed(1) + ' %';
      $('pd-ledpct').textContent = s.ledPct.toFixed(1) + ' %';
      $('pd-ambient-bar').style.width = clamp((s.ambientPct / 20) * 100, 0, 100) + '%';
      $('pd-led-bar').style.width = clamp((s.ledPct / 80) * 100, 0, 100) + '%';
      $('pd-lcd0').textContent = pad16(`SP:${s.setpointPct.toFixed(0)}% L:${s.measuredPct.toFixed(1)}%`);
      $('pd-lcd1').textContent = pad16(`${s.freqHz.toFixed(0)}Hz H:${s.highMs.toFixed(0)} L:${s.lowMs.toFixed(0)}`);
      return;
    }

    if (key === 'onoff') {
      $('onoff-led').classList.toggle('on', s.heaterOn);
      $('onoff-led-label').textContent = s.heaterOn ? 'CALENTADOR ENCENDIDO' : 'CALENTADOR APAGADO';
      $('onoff-temp').textContent = s.tempC.toFixed(1) + ' °C';
      $('onoff-heater').textContent = s.heaterOn ? 'ENCENDIDO' : 'APAGADO';
      $('onoff-trend').textContent = s.trendLabel;
      $('onoff-inertia').textContent = s.inertiaActive
        ? `ACTIVA (${s.remainingInertiaS.toFixed(1)} s)`
        : 'TERMINADA';
      $('onoff-range').textContent = `${s.minC.toFixed(0)} – ${s.maxC.toFixed(0)} °C`;
      $('onoff-rate').textContent = s.rateCPerS.toFixed(1) + ' °C/s';
      const marker = $('onoff-marker');
      const pct = clamp(((s.tempC - 35) / (85 - 35)) * 100, 0, 100);
      marker.style.left = pct + '%';
      marker.classList.toggle('cool', !s.heaterOn);
      $('onoff-lcd0').textContent = pad16(`T:${s.tempC.toFixed(1)}C [${s.minC.toFixed(0)}-${s.maxC.toFixed(0)}]`);
      $('onoff-lcd1').textContent = pad16(
        `CAL:${s.heaterOn ? 'ON ' : 'OFF'} ${s.trend > 0 ? 'SUBIENDO' : 'BAJANDO '}`
      );
      return;
    }

    // PID
    $('pid-motor').classList.toggle('on', s.frequencyHz > 0.1);
    const duration = clamp(2.4 - (s.rpmActual / 1200) * 2.0, 0.18, 2.6);
    $('pid-rotor').style.animationDuration = duration.toFixed(2) + 's';
    $('pid-motor-label').textContent = Math.round(s.rpmActual) + ' RPM';
    $('pid-rpm').textContent = s.rpmActual.toFixed(1) + ' RPM';
    $('pid-rpm-read').textContent = s.rpmLeido.toFixed(1) + ' RPM';
    $('pid-freq').textContent = s.frequencyHz.toFixed(2) + ' Hz';
    $('pid-error').textContent = signed(s.error, 1) + ' RPM';
    $('pid-dist').textContent = signed(s.distActual, 0) + ' RPM';
    const ev = $('pid-event');
    ev.textContent = s.eventName;
    ev.dataset.kind = s.eventName;
    $('pid-freq-bar').style.width = clamp((s.frequencyHz / 60) * 100, 0, 100) + '%';
    $('pid-freq-bar-val').textContent = s.frequencyHz.toFixed(2) + ' Hz';

    if (Math.floor(s.timeMs / 2000) % 2 === 0) {
      $('pid-lcd0').textContent = pad16(`SP:${s.setpointRpm.toFixed(0)} RPM`);
      $('pid-lcd1').textContent = pad16(`R:${s.rpmLeido.toFixed(0)} F:${s.frequencyHz.toFixed(1)}Hz`);
    } else {
      $('pid-lcd0').textContent = pad16(`EVT: ${s.eventName}`);
      $('pid-lcd1').textContent = pad16(`DIST:${signed(s.distActual, 0)} RPM`);
    }
  }

  /* ------------------------------- Samples -------------------------------- */
  function sampleValue(key, s) {
    if (key === 'pd') return s.measuredPct;
    if (key === 'onoff') return s.tempC;
    return s.rpmActual;
  }

  /* ------------------------------ Reset ----------------------------------- */
  function resetProject(key) {
    const p = projects[key];
    if (!p) return;
    p.sim = createSim(key);
    p.samples = [];
    p.nextPrint = 500;
    p.serialEl.innerHTML = '';
    for (const line of setupLines(key, p.sim)) {
      appendSerial(p, line.text, line.cls);
    }
    const snap = p.sim.getState();
    p.lastSnap = snap;
    p.samples.push({ t: 0, v: sampleValue(key, snap) });
    updateProjectVisuals(key, snap);
    drawChart(key);
  }

  function setupProject(key) {
    projects[key] = {
      key,
      chart: $(key + '-chart'),
      serialEl: $(key + '-serial'),
      samples: [],
      nextPrint: 500,
      lastSnap: null,
      sim: null,
    };
    resetProject(key);
  }

  /* ------------------------------ Gráficas -------------------------------- */
  function formatTick(value) {
    return Math.round(value).toString();
  }

  function drawChart(key) {
    const p = projects[key];
    if (!p || !p.chart) return;
    const canvas = p.chart;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = rect.width;
    const h = rect.height;
    const cw = Math.round(w * dpr);
    const ch = Math.round(h * dpr);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const pad = { l: 54, r: 18, t: 16, b: 28 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    if (pw <= 0 || ph <= 0) return;

    const windowS = 20;
    const latest = p.lastSnap ? p.lastSnap.timeS : 0;
    const xMax = Math.max(windowS, latest);
    const xMin = xMax - windowS;

    let yMin;
    let yMax;
    let stroke;
    let fill;
    let refs = [];
    let band = null;

    if (key === 'pd') {
      yMin = 0;
      yMax = 100;
      stroke = '#ffd166';
      fill = 'rgba(255, 209, 102, 0.12)';
      refs = [{ v: 60, color: '#ffd166', label: '60 %' }];
    } else if (key === 'onoff') {
      yMin = 35;
      yMax = 85;
      stroke = '#ff9f43';
      fill = 'rgba(255, 159, 67, 0.13)';
      band = [50, 70];
      refs = [
        { v: 50, color: '#ff6b6b', label: '50 °C' },
        { v: 70, color: '#ff6b6b', label: '70 °C' },
      ];
    } else {
      const sp = p.lastSnap ? p.lastSnap.setpointRpm : 1200;
      let lo = sp;
      let hi = sp;
      for (const pt of p.samples) {
        if (pt.t >= xMin) {
          lo = Math.min(lo, pt.v);
          hi = Math.max(hi, pt.v);
        }
      }
      const padY = Math.max(70, (hi - lo) * 0.18);
      yMin = Math.max(0, Math.floor((lo - padY) / 50) * 50);
      yMax = Math.ceil((hi + padY) / 50) * 50;
      if (yMax - yMin < 250) yMax = yMin + 250;
      stroke = '#4cc9f0';
      fill = 'rgba(76, 201, 240, 0.12)';
      refs = [{ v: sp, color: '#ffd166', label: `${Math.round(sp)} RPM` }];
    }

    const mapX = (t) => pad.l + ((t - xMin) / (xMax - xMin)) * pw;
    const mapY = (v) => pad.t + ph - ((v - yMin) / (yMax - yMin)) * ph;

    // Banda del rango permitido (On/Off)
    if (band) {
      const yTop = mapY(band[1]);
      const yBot = mapY(band[0]);
      ctx.fillStyle = 'rgba(54, 211, 153, 0.08)';
      ctx.fillRect(pad.l, yTop, pw, yBot - yTop);
    }

    // Cuadrícula horizontal y etiquetas del eje Y
    ctx.font = '11px ' + FONT;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const val = yMin + ((yMax - yMin) * i) / 4;
      const y = Math.round(mapY(val)) + 0.5;
      ctx.strokeStyle = 'rgba(142, 166, 197, 0.10)';
      ctx.beginPath();
      ctx.moveTo(pad.l, y);
      ctx.lineTo(pad.l + pw, y);
      ctx.stroke();
      ctx.fillStyle = '#6f86a6';
      ctx.fillText(formatTick(val), pad.l - 9, y);
    }

    // Cuadrícula vertical y etiquetas del eje X
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const firstTick = Math.ceil((xMin - 1e-9) / 5) * 5;
    for (let t = firstTick; t <= xMax + 1e-9; t += 5) {
      const x = Math.round(mapX(t)) + 0.5;
      ctx.strokeStyle = 'rgba(142, 166, 197, 0.08)';
      ctx.beginPath();
      ctx.moveTo(x, pad.t);
      ctx.lineTo(x, pad.t + ph);
      ctx.stroke();
      ctx.fillStyle = '#6f86a6';
      ctx.fillText(`${Math.round(t)} s`, x, pad.t + ph + 8);
    }

    // Líneas de referencia (setPoint / límites)
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 1.5;
    for (const ref of refs) {
      if (ref.v < yMin || ref.v > yMax) continue;
      const y = mapY(ref.v);
      ctx.strokeStyle = ref.color;
      ctx.beginPath();
      ctx.moveTo(pad.l, y);
      ctx.lineTo(pad.l + pw, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = ref.color;
      ctx.font = '600 10.5px ' + FONT;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText(ref.label, pad.l + pw - 4, y - 3);
      ctx.setLineDash([6, 5]);
    }
    ctx.setLineDash([]);

    // Serie de datos
    const pts = p.samples.filter((pt) => pt.t >= xMin - 0.001 && pt.t <= xMax + 0.001);
    if (pts.length > 0) {
      // Relleno bajo la curva
      ctx.beginPath();
      pts.forEach((pt, i) => {
        const x = mapX(pt.t);
        const y = mapY(pt.v);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.lineTo(mapX(pts[pts.length - 1].t), pad.t + ph);
      ctx.lineTo(mapX(pts[0].t), pad.t + ph);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();

      // Línea
      ctx.beginPath();
      pts.forEach((pt, i) => {
        const x = mapX(pt.t);
        const y = mapY(pt.v);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.2;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();

      // Punto actual
      const last = pts[pts.length - 1];
      const lx = mapX(last.t);
      const ly = mapY(last.v);
      ctx.beginPath();
      ctx.arc(lx, ly, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = stroke;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#08111f';
      ctx.stroke();
    }
  }

  /* ------------------------------- Loop ----------------------------------- */
  function frame(ts) {
    const dtReal = Math.min(0.1, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;

    if (running) {
      const p = projects[activeKey];
      const dtSim = dtReal * 1000 * speed;
      p.sim.advance(dtSim);
      handleEvents(activeKey);
      const snap = p.sim.getState();
      p.lastSnap = snap;

      while (p.sim.timeMs + 1e-9 >= p.nextPrint) {
        appendSerial(p, formatSerial(activeKey, snap), 'data');
        p.nextPrint += 500;
      }

      p.samples.push({ t: snap.timeS, v: sampleValue(activeKey, snap) });
      if (p.samples.length > 3500) {
        p.samples.splice(0, p.samples.length - 3500);
      }

      updateProjectVisuals(activeKey, snap);
      drawChart(activeKey);
    }

    requestAnimationFrame(frame);
  }

  /* ------------------------------ Eventos UI ------------------------------- */
  document.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.project;
      if (!projects[key]) return;
      activeKey = key;
      document.querySelectorAll('.tab').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      document.querySelectorAll('.project').forEach((sec) => {
        sec.classList.toggle('active', sec.dataset.project === key);
      });
      requestAnimationFrame(() => {
        const p = projects[key];
        if (p.lastSnap) updateProjectVisuals(key, p.lastSnap);
        drawChart(key);
      });
    });
  });

  $('btnRun').addEventListener('click', () => {
    running = !running;
    $('btnRun').textContent = running ? 'Pausar' : 'Reanudar';
    $('runIndicator').classList.toggle('paused', !running);
    $('runIndicatorText').textContent = running ? 'EN EJECUCIÓN' : 'EN PAUSA';
    lastTs = performance.now();
  });

  $('btnReset').addEventListener('click', () => {
    resetProject(activeKey);
    running = true;
    $('btnRun').textContent = 'Pausar';
    $('runIndicator').classList.remove('paused');
    $('runIndicatorText').textContent = 'EN EJECUCIÓN';
    lastTs = performance.now();
  });

  $('speed').addEventListener('change', (e) => {
    speed = Number(e.target.value) || 1;
  });

  $('pd-ldr').addEventListener('input', (e) => {
    const val = Number(e.target.value);
    $('pd-ldr-val').textContent = val + ' %';
    const p = projects.pd;
    if (p && p.sim) {
      p.sim.setLdrPercent(val);
      const snap = p.sim.getState();
      p.lastSnap = snap;
      updateProjectVisuals('pd', snap);
      drawChart('pd');
    }
  });

  document.querySelectorAll('[data-clear]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = projects[btn.dataset.clear];
      if (p) p.serialEl.innerHTML = '';
    });
  });

  window.addEventListener('resize', () => {
    drawChart(activeKey);
  });

  /* ------------------------------ Arranque -------------------------------- */
  setupProject('pd');
  setupProject('onoff');
  setupProject('pid');
  $('pd-ldr-val').textContent = $('pd-ldr').value + ' %';
  lastTs = performance.now();
  requestAnimationFrame(frame);
})();
