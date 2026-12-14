// Interfaz de la calculadora: arma la entrada, se la pasa al worker de Python y pinta lo que vuelve.
const $ = id => document.getElementById(id);
const LIMITE_MS = 20000;  // si SymPy o SciPy tardan más, se reinicia el worker
let worker, listo = false, scipy = false, id = 0, reloj, ultima, entradaUltima, primeraVez = true;
const valores = {};  // límites y punto por variable, para no perderlos al editar la lista de variables

// ---------- estado y worker ----------
function estado(texto, tipo) {
  $('estado').textContent = texto;
  $('punto').className = 'punto ' + (tipo || '');
}

function arrancar() {
  listo = scipy = false;
  $('calcular').disabled = true;
  estado('Cargando Python y SymPy…', 'cargando');
  worker = new Worker('/web/worker.js');
  worker.onmessage = ({ data }) => {
    if (data.tipo === 'listo') { listo = true; $('calcular').disabled = false; estado('Python listo · cargando SciPy para lo numérico…', 'cargando');
      if (primeraVez) { primeraVez = false; calcular(); } }  // tras cancelar no se repite el cálculo lento
    else if (data.tipo === 'scipy') { scipy = true; estado('Python, SymPy y SciPy listos', 'listo'); if (ultima && !ultima.error) pedir('numerica', entradaUltima); }
    else if (data.tipo === 'fallo') estado('No se pudo cargar Python: ' + data.error, '');
    else if (data.id === id) { clearTimeout(reloj); data.tipo === 'simbolico' ? pintar(data) : pintarIntegral(data); }
  };
}

function pedir(tipo, entrada) {
  clearTimeout(reloj);
  worker.postMessage({ tipo, id: ++id, entrada });
  reloj = setTimeout(() => {
    worker.terminate();
    mostrarError(`Se canceló: el cálculo ${tipo === 'numerica' ? 'numérico' : 'simbólico'} tardó más de ${LIMITE_MS / 1000} s con esta función.`);
    if (tipo === 'numerica') pintarIntegral({ integral: null, error: 'tardó demasiado' });
    arrancar();
  }, LIMITE_MS);
}

// ---------- formulario ----------
const listaVars = () => $('vars').value.split(',').map(v => v.trim()).filter(Boolean);

function filasRango() {
  const caja = $('rangos');
  caja.replaceChildren(...listaVars().map(v => {
    const r = valores[v] || (valores[v] = { a: '-3', b: '3', p: '1' });
    const fila = document.createElement('div');
    fila.className = 'rango';
    fila.innerHTML = `<span class="var" aria-hidden="true"></span>
      <label><span>desde</span><input class="campo mono" inputmode="decimal" data-k="a"></label>
      <label><span>hasta</span><input class="campo mono" inputmode="decimal" data-k="b"></label>
      <label><span>punto</span><input class="campo mono" inputmode="decimal" data-k="p"></label>`;
    fila.querySelector('.var').textContent = v;
    fila.querySelectorAll('input').forEach(i => {
      i.value = r[i.dataset.k];
      i.setAttribute('aria-label', `${v}: ${i.previousElementSibling.textContent}`);
      i.addEventListener('input', () => { r[i.dataset.k] = i.value; });
    });
    return fila;
  }));
}

function leerEntrada() {
  const vs = listaVars();
  if (!vs.length) throw new Error('Escribe al menos una variable.');
  if (vs.length > 3) throw new Error('La calculadora trabaja con 1 a 3 variables.');
  const num = (t, que) => { const n = Number(String(t).replace(',', '.')); if (t === '' || !isFinite(n)) throw new Error(`«${t}» no es un número (${que}).`); return n; };
  return {
    expresion: $('expr').value,
    variables: vs.join(','),
    limites: vs.map(v => [num(valores[v].a, `${v} desde`), num(valores[v].b, `${v} hasta`)]),
    punto: vs.map(v => num(valores[v].p, `punto de ${v}`)),
  };
}

function calcular() {
  if (!listo) return;
  try { entradaUltima = leerEntrada(); } catch (e) { mostrarError(e.message); return; }
  mostrarError('');
  $('calcular').disabled = true;
  pedir('simbolico', entradaUltima);
}

function mostrarError(texto) {
  $('error').hidden = !texto;
  $('error').textContent = texto;
  $('expr').setAttribute('aria-invalid', texto ? 'true' : 'false');
  if (texto) $('calcular').disabled = !listo;
}

// ---------- resultados ----------
const tex = (el, s, display) => katex.render(s, el, { throwOnError: false, displayMode: !!display });
const fmt = v => v == null ? '—' : String(+v.toPrecision(8)).replace('-', '−');

function pintar(r) {
  $('calcular').disabled = false;
  ultima = r;
  if (r.error) { mostrarError(r.error); return; }
  const vs = r.vars.join(', ');
  tex($('funcion'), `f(${vs}) = ${r.funcion}`, true);
  $('filas').replaceChildren(...r.filas.map(f => {
    const d = document.createElement('div');
    d.className = 'fila';
    d.innerHTML = `<h3></h3><div class="formula"></div><div class="formula"></div><p class="cifras"></p>`;
    d.querySelector('h3').textContent = `Respecto a ${f.var}`;
    const [fd, fi] = d.querySelectorAll('.formula');
    tex(fd, `\\frac{\\partial f}{\\partial ${f.var}} = ${f.derivada}`);
    tex(fi, `\\int f\\,d${f.var} = ${f.integral}`);
    d.querySelector('.cifras').innerHTML = `<span>en el punto, numérica <b></b></span><span>exacta <b></b></span>`
      + (f.cerrada ? '' : '<span>SymPy no encontró una forma cerrada para la integral</span>');
    const [bn, be] = d.querySelectorAll('.cifras b');
    bn.textContent = fmt(f.num); be.textContent = fmt(f.exacta);
    return d;
  }));
  graficar(r);
  if (scipy) pedir('numerica', entradaUltima);
  else pintarIntegral({ espera: true });
}

function pintarIntegral(r) {
  const el = $('integral');
  el.classList.toggle('espera', !!(r.espera || r.error));
  el.textContent = r.espera ? 'Calculando cuando cargue SciPy…' : r.error ? `No se pudo: ${r.error}` : fmt(r.integral);
}

// ---------- gráfica ----------
function graficar(r) {
  const caja = $('grafica');
  const css = getComputedStyle(document.documentElement);
  const c = n => css.getPropertyValue(n).trim();
  if (!r.grafica) {
    Plotly.purge(caja);
    caja.innerHTML = `<div class="vacio">Con ${r.vars.length} variables no hay gráfica: se puede graficar con una o dos.</div>`;
    $('nota-grafica').textContent = '';
    return;
  }
  caja.textContent = '';
  Plotly.purge(caja);  // Plotly.react sobre una superficie 3D ya dibujada la deja en blanco: se dibuja de cero
  const ejes = { gridcolor: c('--line'), zerolinecolor: c('--line'), color: c('--muted') };
  const base = { paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)', font: { family: c('--sans'), color: c('--text'), size: 12 } };
  const escala = [[0, c('--bg-2')], [0.5, '#A5A199'], [1, c('--dato')]];
  const g = r.grafica, [vx, vy] = r.vars;
  if (g.z) {
    $('nota-grafica').textContent = 'Arrastra para girarla.';
    Plotly.newPlot(caja, [{ type: 'surface', x: g.x, y: g.y, z: g.z, colorscale: escala, showscale: false,
      contours: { z: { show: true, usecolormap: true, project: { z: true } } } }],
      { ...base, margin: { l: 0, r: 0, t: 0, b: 0 },
        scene: { xaxis: { ...ejes, title: vx }, yaxis: { ...ejes, title: vy }, zaxis: { ...ejes, title: 'f' }, camera: { eye: { x: 1.5, y: 1.5, z: 0.9 } } } },
      { displaylogo: false, responsive: true, modeBarButtonsToRemove: ['toImage'] });
  } else {
    $('nota-grafica').textContent = 'Pasa el cursor para leer valores.';
    Plotly.newPlot(caja, [{ type: 'scatter', mode: 'lines', x: g.x, y: g.y, line: { color: c('--dato'), width: 3 }, hovertemplate: `${vx} = %{x:.4g}<br>f = %{y:.4g}<extra></extra>` }],
      { ...base, margin: { l: 48, r: 12, t: 8, b: 40 }, xaxis: { ...ejes, title: vx }, yaxis: { ...ejes, title: `f(${vx})` } },
      { displaylogo: false, responsive: true, displayModeBar: false });
  }
}

// ---------- eventos ----------
$('calc').addEventListener('submit', e => { e.preventDefault(); calcular(); });
$('vars').addEventListener('input', filasRango);
document.querySelectorAll('.chip').forEach(b => b.addEventListener('click', () => {
  $('expr').value = b.dataset.expr;
  $('vars').value = b.dataset.vars;
  const lims = b.dataset.lims.split(';'), pts = b.dataset.punto.split(';');
  listaVars().forEach((v, i) => { const [a, z] = lims[i].split(','); valores[v] = { a, b: z, p: pts[i] }; });
  filasRango();
  calcular();
}));

const raiz = document.documentElement, botonTema = $('tema');
const rotular = () => botonTema.setAttribute('aria-label', raiz.dataset.theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro');
botonTema.addEventListener('click', () => {
  raiz.dataset.theme = raiz.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('tema', raiz.dataset.theme); } catch (e) {}
  rotular();
  if (ultima && !ultima.error) graficar(ultima);
});
rotular();

Object.assign(valores, { x: { a: '-6', b: '6', p: '1' }, y: { a: '-6', b: '6', p: '2' } });
filasRango();
arrancar();
