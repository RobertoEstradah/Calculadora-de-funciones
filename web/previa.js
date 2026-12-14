// Vista previa al escribir: convierte la expresión a LaTeX sin esperar a Python.
// Solo es para mostrarla; el cálculo lo hace SymPy. Si no se puede leer, devuelve null.
const aLatex = (() => {
  const FUNCIONES = { sin: '\\sin', cos: '\\cos', tan: '\\tan', cot: '\\cot', sec: '\\sec', csc: '\\csc',
    asin: '\\arcsin', acos: '\\arccos', atan: '\\arctan', sinh: '\\sinh', cosh: '\\cosh', tanh: '\\tanh', log: '\\log', ln: '\\ln' };
  const CONSTANTES = { pi: '\\pi', E: 'e', I: 'i', oo: '\\infty' };
  const GRIEGAS = new Set(['alpha', 'beta', 'gamma', 'delta', 'theta', 'lambda', 'mu', 'sigma', 'phi', 'omega', 'tau', 'rho']);

  function fichas(s) {
    const re = /\s*(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[A-Za-z_]\w*|\*\*|[-+*/^(),])/gy;
    const out = []; let m;
    while (re.lastIndex < s.length && (m = re.exec(s))) out.push(m[1]);
    if (s.slice(re.lastIndex).trim()) throw 0;
    return out;
  }

  return function (texto) {
    let t, i = 0;
    try { t = fichas(texto); } catch (e) { return null; }
    if (!t.length) return null;
    const ver = () => t[i], toma = x => { if (t[i] !== x) throw 0; i++; };
    // cada nodo: { tex, p } con p = precedencia (1 suma, 2 producto, 3 unario, 4 potencia, 5 átomo)
    const par = (n, min) => n.p < min ? `\\left(${n.tex}\\right)` : n.tex;
    function suma() {
      let a = producto();
      while (ver() === '+' || ver() === '-') { const op = t[i++]; const b = producto(); a = { tex: `${a.tex} ${op} ${par(b, 2)}`, p: 1 }; }
      return a;
    }
    function producto() {
      let a = unario();
      while (ver() === '*' || ver() === '/') {
        const op = t[i++], b = unario();
        a = op === '/' ? { tex: `\\frac{${a.tex}}{${b.tex}}`, p: 5 } : { tex: `${par(a, 2)} \\cdot ${par(b, 3)}`, p: 2 };
      }
      return a;
    }
    function unario() {
      if (ver() === '-' || ver() === '+') { const op = t[i++]; const a = unario(); return { tex: (op === '-' ? '-' : '') + par(a, 3), p: 3 }; }
      return potencia();
    }
    function potencia() {
      const a = atomo();
      if (ver() === '^' || ver() === '**') { i++; const b = unario(); return { tex: `${par(a, 5)}^{${b.tex}}`, p: 4 }; }
      return a;
    }
    function atomo() {
      const x = t[i++];
      if (x === undefined) throw 0;
      if (x === '(') { const a = suma(); toma(')'); return { tex: a.tex, p: a.p }; }
      if (/^[\d.]/.test(x)) return { tex: x, p: 5 };
      if (!/^[A-Za-z_]/.test(x)) throw 0;
      if (ver() === '(') {
        i++; const args = [];
        if (ver() !== ')') { args.push(suma()); while (ver() === ',') { i++; args.push(suma()); } }
        toma(')');
        const a = args.map(n => n.tex);
        if (x === 'sqrt' && a.length === 1) return { tex: `\\sqrt{${a[0]}}`, p: 5 };
        if (x === 'root' && a.length === 2) return { tex: `\\sqrt[${a[1]}]{${a[0]}}`, p: 5 };
        if (x === 'cbrt' && a.length === 1) return { tex: `\\sqrt[3]{${a[0]}}`, p: 5 };
        if (x === 'Abs' && a.length === 1) return { tex: `\\left|${a[0]}\\right|`, p: 5 };
        if (x === 'exp' && a.length === 1) return { tex: `e^{${a[0]}}`, p: 5 };
        const nombre = FUNCIONES[x] || `\\operatorname{${x}}`;
        return { tex: `${nombre}\\left(${a.join(', ')}\\right)`, p: 5 };
      }
      if (CONSTANTES[x]) return { tex: CONSTANTES[x], p: 5 };
      if (GRIEGAS.has(x)) return { tex: '\\' + x, p: 5 };
      return { tex: x.length > 1 ? `\\mathit{${x.replace(/_/g, '\\_')}}` : x, p: 5 };
    }
    try { const r = suma(); return i === t.length ? r.tex : null; } catch (e) { return null; }
  };
})();

if (typeof module !== 'undefined') {  // node web/previa.js: chequeo rápido
  const assert = require('assert');
  assert.strictEqual(aLatex('sin(sqrt(x^2 + y^2))'), '\\sin\\left(\\sqrt{x^{2} + y^{2}}\\right)');
  assert.strictEqual(aLatex('x*exp(-x)/2'), '\\frac{x \\cdot e^{-x}}{2}');
  assert.strictEqual(aLatex('-(x+1)**2'), '-\\left(x + 1\\right)^{2}');
  assert.strictEqual(aLatex('x^2 +'), null);
  assert.strictEqual(aLatex('print("a")'), null);
  console.log('previa.js ok');
}
