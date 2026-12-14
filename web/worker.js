// Python en un Web Worker: si SymPy tarda con una integral difícil, la página no se congela.
// Corre los mismos Funciones.py y Calculos.py del repositorio, sin copias.
importScripts('https://cdn.jsdelivr.net/pyodide/v0.29.0/full/pyodide.js');

const PEGAMENTO = `
import json, math
import numpy as np, sympy as sp
from Funciones import FunctionCalculator

def _num(v):
    try:
        v = complex(v)
    except Exception:
        return None
    if abs(v.imag) > 1e-12 or not math.isfinite(v.real):
        return None
    return v.real

def _malla(f, xs):
    with np.errstate(all="ignore"):
        z = np.broadcast_to(np.asarray(f(*xs)), xs[0].shape)  # una constante también llena la malla
        z = np.where(np.abs(np.imag(z)) < 1e-12, np.real(z), np.nan).astype(float)
    return [[None if not math.isfinite(v) else round(v, 6) for v in fila] for fila in np.atleast_2d(z)]

def _preparar(e):
    vs = [v.strip() for v in e["variables"].split(",") if v.strip()]
    c = FunctionCalculator(e["expresion"], vs)
    lims = [tuple(map(float, l)) for l in e["limites"]]
    for a, b in lims:
        if not a < b:
            raise ValueError("Cada límite inferior tiene que ser menor que el superior")
    return c, vs, lims, [float(p) for p in e["punto"]]

def simbolico(entrada):
    c, vs, lims, punto = _preparar(json.loads(entrada))
    en_punto = dict(zip(c.sym_vars, punto))
    filas = []
    for v in vs:
        d, i = c.derivada(v), c.integral(v)
        filas.append({"var": v, "derivada": sp.latex(d), "integral": sp.latex(i), "cerrada": not i.has(sp.Integral),
                      "num": _num(c.derivadaNum(None, v, punto)), "exacta": _num(d.subs(en_punto))})
    out = {"funcion": sp.latex(c.sym_expr), "vars": vs, "filas": filas, "valor": _num(c.sym_expr.subs(en_punto))}
    if len(vs) == 1:
        x = np.linspace(*lims[0], 400)
        out["grafica"] = {"x": x.round(6).tolist(), "y": _malla(c.f, [x])[0]}
    elif len(vs) == 2:
        x, y = np.linspace(*lims[0], 90), np.linspace(*lims[1], 90)
        X, Y = np.meshgrid(x, y)
        out["grafica"] = {"x": x.round(6).tolist(), "y": y.round(6).tolist(), "z": _malla(c.f, [X, Y])}
    return json.dumps(out)

def numerica(entrada):
    c, vs, lims, _ = _preparar(json.loads(entrada))
    return json.dumps({"integral": _num(c.integralNum(None, lims[0] if len(vs) == 1 else lims))})
`;

let py;
const base = (async () => {
  py = await loadPyodide();
  await py.loadPackage(['sympy', 'numpy']);
  for (const f of ['Funciones.py', 'Calculos.py']) {
    const r = await fetch('/' + f);
    if (!r.ok) throw new Error(`No se pudo leer ${f}`);
    py.FS.writeFile(f, await r.text());
  }
  py.runPython(PEGAMENTO);
})();
base.then(() => postMessage({ tipo: 'listo' }), e => postMessage({ tipo: 'fallo', error: String(e) }));
const conScipy = base.then(() => py.loadPackage('scipy'));
conScipy.then(() => postMessage({ tipo: 'scipy' }), () => {});

// De un error de Python solo interesa la última línea, sin el tipo: "ValueError: Nombre desconocido: foo"
const mensaje = e => (String(e.message || e).trim().split('\n').pop() || 'Error').replace(/^\w+(Error|Exception): /, '');

onmessage = async ({ data }) => {
  try {
    await (data.tipo === 'numerica' ? conScipy : base);
    const r = py.globals.get(data.tipo)(JSON.stringify(data.entrada));
    postMessage({ tipo: data.tipo, id: data.id, ...JSON.parse(r) });
  } catch (e) {
    postMessage({ tipo: data.tipo, id: data.id, error: mensaje(e) });
  }
};
