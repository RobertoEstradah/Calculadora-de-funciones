// Interfaz de Escorzo: arma la entrada, se la pasa al worker de Python y pinta lo que vuelve.
const $ = id => document.getElementById(id);
const LIMITE_MS = 20000;  // si SymPy o SciPy tardan más, se reinicia el worker
let worker, listo = false, scipy = false, id = 0, reloj, ultima, entradaUltima, primeraVez = true, inicial;
const valores = {};  // límites y punto por variable, para no perderlos al editar la lista de variables

// ---------- estado y worker ----------
function estado(texto, tipo) {
  $('estado').textContent = texto;
  $('punto').className = 'punto ' + (tipo || '');
}

// botón y estado cuando no se está calculando nada
function reposo() {
  const b = $('calcular');
  b.disabled = !listo;
  b.textContent = listo ? 'Calcular' : 'Cargando Python…';
  $('resultados').removeAttribute('aria-busy');
  if (listo) estado(scipy ? 'Python, SymPy y SciPy listos' : 'Python y SymPy listos · cargando SciPy…', scipy ? 'listo' : 'cargando');
}

function falloCarga() {
  estado('Python no cargó', '');
  const e = $('error');
  e.hidden = false;
  e.innerHTML = 'No se pudo cargar Python. Revisa la conexión y <button type="button" class="btn-txt">vuelve a intentar</button>.';
  e.querySelector('button').onclick = () => { mostrarError(''); worker.terminate(); arrancar(); };
}

function arrancar() {
  listo = scipy = false;
  reposo();
  estado('Cargando Python y SymPy…', 'cargando');
  worker = new Worker('/web/worker.js');
  worker.onerror = falloCarga;  // importScripts falla sin conexión al CDN
  worker.onmessage = ({ data }) => {
    if (data.tipo === 'listo') { listo = true; reposo();
      // la primera vez solo se calcula si ya cambiaron la función mientras cargaba; tras cancelar no se repite
      if (primeraVez) { primeraVez = false; if (!mismaQueInicial()) calcular(); } }
    else if (data.tipo === 'scipy') { scipy = true; if ($('calcular').textContent === 'Calculando…') return;  // el cálculo en curso pedirá su integral
      reposo(); if (ultima && ultima.integral == null) { pintarIntegral({ espera: 'Calculando con SciPy…' }); pedir('numerica', entradaUltima); } }
    else if (data.tipo === 'fallo') falloCarga();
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
  const falla = (texto, campo) => { const e = new Error(texto); e.campo = campo; throw e; };
  if (!vs.length) falla('Escribe al menos una variable.', $('vars'));
  if (vs.length > 3) falla('La calculadora trabaja con 1 a 3 variables.', $('vars'));
  const num = (i, k, que) => {
    const t = valores[vs[i]][k], n = Number(String(t).replace(',', '.'));
    if (t === '' || !isFinite(n)) falla(`«${t}» no es un número (${que}).`, $('rangos').children[i]?.querySelector(`[data-k="${k}"]`));
    return n;
  };
  return {
    expresion: $('expr').value,
    variables: vs.join(','),
    limites: vs.map((v, i) => [num(i, 'a', `${v} desde`), num(i, 'b', `${v} hasta`)]),
    punto: vs.map((v, i) => num(i, 'p', `punto de ${v}`)),
  };
}

function calcular() {
  if (!listo) return;
  try { entradaUltima = leerEntrada(); } catch (e) { mostrarError(e.message, e.campo); e.campo?.focus(); return; }
  mostrarError('');
  $('calcular').disabled = true;
  $('calcular').textContent = 'Calculando…';
  estado('Calculando…', 'cargando');
  $('resultados').setAttribute('aria-busy', 'true');
  pedir('simbolico', entradaUltima);
}

function mostrarError(texto, campo = $('expr')) {
  $('error').hidden = !texto;
  $('error').textContent = texto;
  document.querySelectorAll('.campo[aria-invalid]').forEach(c => c.removeAttribute('aria-invalid'));
  if (texto && campo) campo.setAttribute('aria-invalid', 'true');
  if (texto) { reposo(); marcarViejo(); }
}

// si lo escrito ya no es lo que se calculó, el resultado se atenúa y lo dice
function marcarViejo() {
  let viejo = false;
  try { viejo = !!ultima && !ultima.error && JSON.stringify(leerEntrada()) !== JSON.stringify(entradaUltima); } catch (e) { viejo = !!ultima; }
  if (!$('error').hidden && ultima) viejo = true;
  document.querySelector('.grafica-sec').classList.toggle('viejo', viejo);
  $('resultados').classList.toggle('viejo', viejo);
  $('aviso-viejo').hidden = !viejo;
}

// ---------- resultados ----------
const tex = (el, s, display) => katex.render(s, el, { throwOnError: false, displayMode: !!display });
const fmt = v => v == null ? '—' : String(+v.toPrecision(8)).replace('-', '−');
const num = v => String(v).replace('-', '−');

function mismaQueInicial() {
  try { return !!inicial && JSON.stringify(leerEntrada()) === JSON.stringify(inicial.entrada); } catch (e) { return false; }
}

function pintar(r, guardado) {
  if (r.error) { mostrarError(r.error); return; }
  ultima = r;
  mostrarError('');
  reposo();
  marcarViejo();
  const vs = r.vars.join(', '), punto = entradaUltima.punto.map(num).join(', ');
  tex($('funcion'), `f(${vs}) = ${r.funcion}`, true);
  $('filas').replaceChildren(...r.filas.map(f => {
    const d = document.createElement('div');
    d.className = 'fila';
    d.innerHTML = `<h3></h3><div class="formula"></div><div class="formula"></div><p class="cifras"></p>`;
    d.querySelector('h3').textContent = `Respecto a ${f.var}`;
    const [fd, fi] = d.querySelectorAll('.formula');
    tex(fd, `\\frac{\\partial f}{\\partial ${f.var}} = ${f.derivada}`);
    if (f.cerrada) tex(fi, `\\int f\\,d${f.var} = ${f.integral}`); else fi.remove();  // sin forma cerrada solo repetiría ∫ f
    d.querySelector('.cifras').innerHTML = `<span class="comp-t">Comprobación en (${punto})</span><span>numérica <b></b></span><span>exacta <b></b></span><span>diferencia <i></i></span>`;
    const [bn, be] = d.querySelectorAll('.cifras b');
    bn.textContent = fmt(f.num); be.textContent = fmt(f.exacta);
    d.querySelector('.cifras i').textContent = f.num == null || f.exacta == null ? '—' : Math.abs(f.num - f.exacta).toExponential(1).replace('-', '−');
    return d;
  }));
  const sinCerrada = r.filas.filter(f => !f.cerrada).map(f => f.var);
  $('nota-integral').hidden = !sinCerrada.length;
  $('nota-integral').textContent = `SymPy no encontró una forma cerrada para la integral respecto a ${sinCerrada.join(', ')}.`;
  // la integral numérica con su dominio: ∫ de a a b, ∬ sobre [a,b]×[c,d], ∭ …
  const L = entradaUltima.limites, dif = ['', 'dA', 'dV'][L.length - 1] || `d${r.vars[0]}`;
  tex($('integral-rotulo'), L.length === 1 ? `\\int_{${L[0][0]}}^{${L[0][1]}} f\\,d${r.vars[0]} =`
    : `${['\\iint', '\\iiint'][L.length - 2]}_{${L.map(l => `[${l[0]},\\,${l[1]}]`).join('\\times')}} f\\,${dif} =`);
  graficar(r);
  // en celular el resultado queda bajo el formulario: se baja a la gráfica tras calcular
  if (!guardado && innerWidth <= 900) document.querySelector('.grafica-sec').scrollIntoView({ block: 'start' });
  if (guardado) pintarIntegral(r);
  else { pintarIntegral({ espera: scipy ? 'Calculando con SciPy…' : 'Se calcula cuando cargue SciPy…' }); if (scipy) pedir('numerica', entradaUltima); }
}

function pintarIntegral(r) {
  if (ultima && r.integral != null) ultima.integral = r.integral;
  const el = $('integral');
  el.classList.toggle('espera', !!(r.espera || r.error));
  el.textContent = r.espera ? r.espera : r.error ? `No se pudo calcular: ${r.error}` : fmt(r.integral);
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
    caja.setAttribute('aria-label', 'Sin gráfica para 3 variables');
    $('exportar').hidden = true;
    return;
  }
  const L = entradaUltima.limites;
  caja.setAttribute('aria-label', `${r.grafica.z ? 'Superficie' : 'Curva'} de f(${r.vars.join(', ')}) para `
    + r.vars.map((v, i) => `${v} de ${num(L[i][0])} a ${num(L[i][1])}`).join(', '));
  const angosta = innerWidth <= 600;
  $('exportar').hidden = false;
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
        scene: { xaxis: { ...ejes, title: vx }, yaxis: { ...ejes, title: vy }, zaxis: { ...ejes, title: 'f' }, camera: { eye: angosta ? { x: 1.9, y: 1.9, z: 1.15 } : { x: 1.5, y: 1.5, z: 0.9 } } } },
      { displaylogo: false, responsive: true, displayModeBar: !angosta, modeBarButtonsToRemove: ['toImage'] });
  } else {
    $('nota-grafica').textContent = 'Pasa el cursor para leer valores.';
    Plotly.newPlot(caja, [{ type: 'scatter', mode: 'lines', x: g.x, y: g.y, line: { color: c('--dato'), width: 3 }, hovertemplate: `${vx} = %{x:.4g}<br>f = %{y:.4g}<extra></extra>` }],
      { ...base, margin: { l: 48, r: 12, t: 8, b: 40 }, xaxis: { ...ejes, title: vx }, yaxis: { ...ejes, title: `f(${vx})` } },
      { displaylogo: false, responsive: true, displayModeBar: false });
  }
}

// ---------- exportar ----------
const NOMBRE = 'escorzo';
const archivo = () => `${NOMBRE}-${entradaUltima.expresion.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'grafica'}`;

// script que reproduce la gráfica: misma expresión (parse_expr con ^), mismos límites, colores de la página
function codigoPython() {
  const e = entradaUltima, vs = ultima.vars, L = e.limites, dos = vs.length === 2;
  const M = vs.map(v => v + '_m').join(', ');  // mallas con nombre propio: no chocan con Z ni con las variables
  const malla = dos
    ? `${M} = np.meshgrid(np.linspace(${L[0][0]}, ${L[0][1]}, 200), np.linspace(${L[1][0]}, ${L[1][1]}, 200))
F = f(${M}) * np.ones_like(${vs[0]}_m)  # ones_like: por si f es constante

ax = plt.figure(figsize=(8, 6)).add_subplot(projection="3d")
ax.plot_surface(${M}, F, cmap=colores, linewidth=0, antialiased=True)
ax.set(xlabel="${vs[0]}", ylabel="${vs[1]}", zlabel="f")`
    : `${vs[0]}_m = np.linspace(${L[0][0]}, ${L[0][1]}, 400)
F = f(${vs[0]}_m) * np.ones_like(${vs[0]}_m)

fig, ax = plt.subplots(figsize=(8, 4.5))
ax.plot(${vs[0]}_m, F, color="#D55E00", linewidth=2.5)
ax.set(xlabel="${vs[0]}", ylabel="f(${vs[0]})")
ax.grid(alpha=.3)`;
  return `# f(${vs.join(', ')}) = ${e.expresion}
# Exportado de ${location.origin}/
import numpy as np
import sympy as sp
import matplotlib.pyplot as plt
from matplotlib.colors import LinearSegmentedColormap
from sympy.parsing.sympy_parser import parse_expr, standard_transformations, convert_xor

${vs.join(', ')}${vs.length === 1 ? ',' : ''} = sp.symbols("${vs.join(' ')},")
expresion = parse_expr(${JSON.stringify(e.expresion)}, local_dict={${vs.map(v => `"${v}": ${v}`).join(', ')}},
                       transformations=standard_transformations + (convert_xor,))  # ^ como potencia
f = sp.lambdify((${vs.join(', ')}${vs.length === 1 ? ',' : ''}), expresion, "numpy")
colores = LinearSegmentedColormap.from_list("piedra", ["#EFEBE2", "#A5A199", "#D55E00"])

${malla}
plt.tight_layout()
plt.show()
`;
}

function bajar(nombre, contenido, tipo) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

document.querySelectorAll('[data-formato]').forEach(b => b.addEventListener('click', () =>
  Plotly.downloadImage($('grafica'), { format: b.dataset.formato, filename: archivo(), width: 1600, height: 1100, scale: 1 })));
$('ver-codigo').addEventListener('click', () => {
  $('codigo').textContent = codigoPython();
  $('copiado').textContent = '';
  $('dialogo-codigo').showModal();
});
$('copiar-codigo').addEventListener('click', () => navigator.clipboard.writeText($('codigo').textContent)
  .then(() => { $('copiado').textContent = 'Copiado'; }, () => { $('copiado').textContent = 'No se pudo copiar: selecciónalo a mano'; }));
$('bajar-codigo').addEventListener('click', () => bajar(archivo() + '.py', $('codigo').textContent, 'text/x-python'));

// ---------- vista previa ----------
function previa() {
  const el = $('previa'), tex = aLatex($('expr').value);
  el.classList.toggle('vacia', !tex);
  if (tex) katex.render(`f = ${tex}`, el, { throwOnError: false });
  else el.textContent = $('expr').value.trim() ? 'Sigue escribiendo… la vista previa aparece cuando la expresión está completa.' : 'Escribe una función.';
}

// ---------- eventos ----------
$('expr').addEventListener('input', previa);
$('calc').addEventListener('input', marcarViejo);
$('calc').addEventListener('submit', e => { e.preventDefault(); calcular(); });
$('vars').addEventListener('input', filasRango);
document.querySelectorAll('.ejemplos .chip').forEach(b => b.addEventListener('click', () => {
  $('expr').value = b.dataset.expr;
  $('vars').value = b.dataset.vars;
  const lims = b.dataset.lims.split(';'), pts = b.dataset.punto.split(';');
  listaVars().forEach((v, i) => { const [a, z] = lims[i].split(','); valores[v] = { a, b: z, p: pts[i] }; });
  filasRango();
  previa();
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

Object.assign(valores, { x: { a: '-2.5', b: '2.5', p: '0.5' }, y: { a: '-2.5', b: '2.5', p: '0.5' } });
filasRango();
previa();
arrancar();
// mientras carga Python, el ejemplo inicial ya calculado (tools/inicial.py) se ve de inmediato
fetch('/web/inicial.json').then(r => r.json()).then(r => {
  inicial = r;
  if (ultima || !mismaQueInicial()) return;  // ya hay un resultado propio o la función cambió
  entradaUltima = r.entrada;
  pintar(r, true);
  if (!listo) estado('Ejemplo listo · cargando Python…', 'cargando');
}).catch(() => {});
