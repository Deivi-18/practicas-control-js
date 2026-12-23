# Prácticas de Control · Simulador

**Autor:** Jose David Lopez Avila · C.C. 30.901.291  
**Ingeniería en Telecomunicaciones**

[![Pruebas del simulador](https://github.com/Deivi-18/practicas-control-js/actions/workflows/js-tests.yml/badge.svg)](https://github.com/Deivi-18/practicas-control-js/actions/workflows/js-tests.yml)

Simulador de los tres proyectos de control:

1. **PD** con modulación de pulsos (LED + LDR + SetPoint 60 % + perturbación aleatoria cada 5 s).
2. **On/Off** de temperatura (rango 50–70 °C, calentador e inercia térmica de 3 s).
3. **PID** de velocidad de un motor de inducción monofásico actuando por **frecuencia** (perturbaciones aleatorias cada 3 s).

El proyecto está implementado con JavaScript, HTML y CSS. Se ejecuta en el navegador (sin instalaciones) o en Node.js, e incluye pruebas automatizadas y verificación continua con GitHub Actions.

## Capturas

| Proyecto | Captura |
|---|---|
| 01 · PD con modulación de pulsos | ![PD](capturas/pd.png) |
| 02 · On/Off de temperatura | ![On/Off](capturas/onoff.png) |
| 03 · PID de motor de inducción | ![PID](capturas/pid.png) |

---

## 1. Inicio rápido

**En el navegador (sin instalar nada):** abre [`index.html`](index.html) con doble clic en Chrome, Edge o Firefox.

**En Node.js (Node 18+):**

```bash
node cli.js all --seconds 40
node cli.js pd --seconds 20 --ldr 75
node cli.js pid --seconds 30 --seed 123
node --test tests/sim.test.js
```

---

## 2. Verificación del código por funcionamiento

El funcionamiento del simulador se verifica en tres niveles: pruebas automatizadas, verificación continua en GitHub Actions y comprobación funcional de la interfaz en el navegador.

### 2.1 Pruebas automatizadas en tu computador

```bash
node --test tests/sim.test.js
```

Debe mostrar **5 pruebas aprobadas (`pass 5`, `fail 0`)**:

| Prueba | Qué comprueba | Resultado esperado |
|---|---|---|
| PD: converge cerca del setPoint | Pulso ALTO entre 10 y 190 ms, ALTO + BAJO = 200 ms, luz cerca de 60 %, 4 perturbaciones en 20 s | ✔ |
| PD: compensa una perturbación de luz | Al subir el LDR al 100 % el pulso ALTO baja y la luz vuelve cerca de 60 % | ✔ |
| On/Off: histéresis e inercia | El calentador enciende y apaga; la temperatura baja de 46 °C y supera 74 °C por la inercia de 3 s | ✔ |
| PID: alcanza 1200 RPM | Arranca en 864 RPM (30 Hz), frecuencia dentro de 0–60 Hz, llega cerca de 1200 RPM y hay eventos de frenado/aceleración y liberación | ✔ |
| PID: la perturbación no cambia la frecuencia | El evento aleatorio solo cambia la perturbación; la frecuencia la decide el PID | ✔ |

### 2.2 Verificación continua en GitHub Actions

Cada vez que se hace `push` a `main`, GitHub ejecuta el flujo [`.github/workflows/js-tests.yml`](.github/workflows/js-tests.yml) con Node.js 20:

1. Ejecuta `node --test tests/sim.test.js`.
2. Ejecuta una prueba rápida del CLI (`node cli.js all --seconds 5 --seed 42`).

**Cómo verlo:** entra al repositorio en GitHub → pestaña **Actions** → flujo **“Pruebas del simulador”**. Si el último run tiene el check verde ✔, el código pasó todas las pruebas en un entorno limpio. El estado también aparece en el badge al inicio de este README.

### 2.3 Comprobación funcional en el navegador

Abre `index.html`, deja la velocidad en **1× o 2×** y observa:

| Proyecto | Qué debes ver | Valores esperados |
|---|---|---|
| **01 PD · Luz LED** | El LED parpadea a 5 Hz; la gráfica se acerca a la línea de 60 %; cada 5 s aparece `ALGORITMO ALEATORIO -> cambio de luz` en el serial y el pulso se corrige | Con LDR al 50 % la línea base es LCD `SP:60% L:59.x%` y `5Hz H:125 L:75` aprox. (ALTO ≈ 125 ms, BAJO ≈ 75 ms). Tras cada perturbación el pulso cambia (p. ej. 110–140 ms) para volver a 60 % |
| **01 PD** (deslizador LDR) | Al subir el LDR al 100 % el pulso ALTO debe **disminuir**; al bajarlo al 0 % debe **aumentar** | El pulso ALTO se mantiene siempre entre 10 y 190 ms |
| **02 On/Off · Temperatura** | Empieza en 55 °C con calentador apagado; al llegar a 50 °C se **enciende** el LED, sigue bajando 3 s hasta ≈44 °C y luego sube; al llegar a 70 °C se **apaga**, sigue subiendo 3 s hasta ≈76 °C y vuelve a bajar | LCD: `T:xx.xC [50-70]` y `CAL:ON  SUBIENDO` / `CAL:OFF BAJANDO`. Eventos `LÍMITE INFERIOR`, `TÉRMICO`, `LÍMITE SUPERIOR` en el serial |
| **03 PID · Motor** | Arranca en 30 Hz (864 RPM) y sube hasta ≈1200 RPM; cada 3 s hay un evento `FRENADO`, `ACELERACION` o `LIBERACION` y el PID corrige la frecuencia | Frecuencia estabilizada ≈ 41.67 Hz (varía ±2–3 Hz por las perturbaciones), siempre entre 0 y 60 Hz. Error cercano a 0 tras cada corrección. LCD alterna `SP:1200 RPM` y `EVT: ...` |

También puedes pausar, reanudar y reiniciar cada proyecto; al reiniciar debe volver a las condiciones iniciales (100/100 ms, 55 °C, 30 Hz / 864 RPM).

### 2.4 Alcance de la verificación

- **Lógica de control:** las 5 pruebas y el flujo de GitHub Actions verifican las fórmulas de PD, On/Off y PID, los límites, los tiempos de muestreo, la inercia térmica, el modelo del motor y las perturbaciones.
- **Interfaz:** la interfaz web se comprobó en Chrome headless y corre sin errores de JavaScript.
- **Modelo:** es un simulador de control y de la planta; no representa electrónica física (voltajes ni señales analógicas).
- **Aleatoriedad:** en el navegador cada ejecución usa una semilla nueva, así que los valores exactos de las perturbaciones cambian; el comportamiento (rangos, convergencia, eventos) es el mismo. En `cli.js` puedes fijar `--seed` para obtener siempre el mismo resultado.
- **Cobertura:** en conjunto, las pruebas automatizadas, el flujo de Actions y la comprobación funcional cubren la lógica de control, los modelos, los límites, los eventos y la presentación de resultados.

---

## 3. Archivos del repositorio

```
.
├── index.html                    Interfaz web del simulador (abrir con doble clic)
├── styles.css                    Estilos de la interfaz
├── sim.js                        Lógica pura: PDLightSim, OnOffTempSim, PidMotorSim
├── app.js                        Interfaz: pestañas, animación, gráficas, LCD, serial, controles
├── cli.js                        Simulador por línea de comandos (Node.js)
├── package.json                  Scripts: npm test, npm start, npm run cli
├── tests/
│   └── sim.test.js               5 pruebas automatizadas (node:test)
├── capturas/                     Capturas de pantalla de los 3 proyectos
└── .github/workflows/
    └── js-tests.yml              GitHub Actions: ejecuta las pruebas en cada push
```

---

## 4. Interfaz web

- **Pestañas** para los tres proyectos: `01 PD · Luz LED`, `02 On/Off · Temperatura` y `03 PID · Motor de inducción`.
- **Controles:** `Pausar / Reanudar`, `Reiniciar` y velocidad `1×`, `2×`, `5×` o `10×`.
- **Deslizador del LDR** (proyecto 1): ajusta el nivel de luz ambiente del fotoresistor (0–100 %).
- **LCD1602 virtual** (16×2) con dos líneas de texto.
- **Planta y hardware:** LED que parpadea con el pulso (PD), LED calentador (On/Off), motor que gira a velocidad proporcional a los RPM (PID).
- **Gráfica en tiempo real** (últimos 20 s) con el SetPoint o los límites de control.
- **Monitor Serial** con el detalle de cada muestreo y los eventos `ALGORITMO ALEATORIO`.

Los proyectos se simulan cuando su pestaña está activa; al entrar a una pestaña por primera vez arranca desde t = 0 s.

---

## 5. Línea de comandos (Node.js)

```bash
node cli.js all --seconds 40
node cli.js pd --seconds 20 --ldr 75
node cli.js onoff --seconds 45
node cli.js pid --seconds 30 --seed 123
```

| Opción | Descripción | Valor por defecto |
|---|---|---|
| `[pd\|onoff\|pid\|all]` | Proyecto a simular | `all` |
| `--seconds N` | Duración simulada en segundos | 30 |
| `--seed N` | Semilla del generador aleatorio reproducible | 12345 |
| `--ldr N` | Nivel del LDR en % para el proyecto PD (0–100) | 50 |
| `--help` | Muestra la ayuda | — |

También funcionan `npm start` y `npm test`.

---

## 6. Parámetros y modelos

| Parámetro | PD | On/Off | PID |
|---|---|---|---|
| Frecuencia / rango | 5 Hz (período 200 ms) | 50–70 °C | SetPoint 1200 RPM |
| Condición inicial | ALTO 100 ms, BAJO 100 ms | Temp. 55 °C, apagado | Frecuencia 30 Hz (864 RPM) |
| SetPoint | 60 % | — | — |
| Ganancias / constantes | Kp = 0.40 ms/%, Kd = 0.80 ms/% | Velocidad 2 °C/s, inercia 3 s | Kp = 0.020, Ki = 0.120, Kd = 0.003 |
| Muestreo | 100 ms | Paso interno de 10 ms | 50 ms |
| Límites | ALTO 10–190 ms | Enciende ≤ 50 °C, apaga ≥ 70 °C | Frecuencia 0–60 Hz |
| Perturbación | ±10 % cada 5 s | — | Cada 3 s: FRENADO, ACELERACIÓN o LIBERACIÓN |
| Relación del motor | — | — | 28.8 RPM/Hz (4 polos, deslizamiento 4 %) |

Modelos utilizados:

- **Luz detectada (PD):** luz ambiente del LDR (0–20 %) + aporte del LED (0–80 % según el ciclo de trabajo) + perturbación aleatoria (±10 % cada 5 s). El pulso se genera por software a 5 Hz manteniendo constante el período de 200 ms: `ancho_bajo = 200 ms − ancho_alto`.
- **Temperatura (On/Off):** evoluciona a 2 °C/s según la tendencia; al cambiar el estado del calentador la tendencia anterior se mantiene 3 s (inercia térmica) antes de invertirse.
- **Motor (PID):** `rpm_objetivo = 28.8 × frecuencia + perturbación`; la velocidad y la perturbación se filtran con constantes de tiempo τ = 0.8 s y τ = 0.4 s. El sensor tiene ruido de ±1 RPM y un filtro suave; el PID actúa sobre la frecuencia (0–60 Hz) con anti-windup en el integrador.
- **Tiempo:** la simulación avanza con `requestAnimationFrame` y una resolución interna de 5 ms (PD) o 10 ms (On/Off y PID).
- **Aleatoriedad:** generador pseudoaleatorio con semilla (Mulberry32) para que los resultados sean reproducibles.

---

## 7. Licencia

Uso educativo. Licencia MIT.
