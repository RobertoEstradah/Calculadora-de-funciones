# Escorzo

Calculadora para funciones de una a tres variables. Deriva e integra en forma simbólica con SymPy, en forma numérica con SciPy, y grafica en 2D o 3D. Se usa desde la terminal o desde el navegador. El nombre viene del dibujo: el escorzo es cómo se ve una superficie en perspectiva.

![Superficie de sin(sqrt(x^2 + y^2))](docs/superficie-3d.png)

## Versión web

**En vivo:** https://calculadora-de-funciones.vercel.app/ · [video de 30 s](web/escorzo.mp4) (hecho por código: `encargos/escorzo/video-30s/render.py` en RE:CORTE)

El mismo `Funciones.py` corre en el navegador con [Pyodide](https://pyodide.org), sin servidor. La página muestra a la vez todas las derivadas e integrales simbólicas (en LaTeX, con KaTeX), la derivada numérica comparada con la exacta en un punto, la integral numérica sobre los límites y una gráfica que se puede girar (Plotly).

![Versión web](docs/web.png)

- `web/worker.js`: carga Pyodide con SymPy en un Web Worker, para que la página no se congele mientras calcula. SciPy se carga después, porque solo lo usa la integral numérica. Si un cálculo tarda más de 20 s, se cancela y Python se reinicia.
- `web/app.js`: formulario, fórmulas y gráfica.
- `web/previa.js`: vista previa en LaTeX mientras se escribe, sin esperar a Python.
- `tools/inicial.py`: precalcula el ejemplo con el que abre la página (`web/inicial.json`), para que se vea mientras carga Pyodide. Vuelve a correrlo si cambias ese ejemplo o `Funciones.py`.
- `vercel.json`: sirve `web/index.html` en la raíz. El worker lee `Funciones.py` y `Calculos.py` de la raíz del repositorio, así que no hay copias del código.

Para probarla en local, desde la raíz del repositorio:

```bash
python -m http.server 8000
# abrir http://localhost:8000/web/
```

## Qué hace

| Opción | Cómo | Ejemplo con `sin(x)*y^2` |
|---|---|---|
| Derivada simbólica | `sympy.diff` | ∂/∂x → `y**2*cos(x)` |
| Integral simbólica | `sympy.integrate` | ∫ dy → `y**3*sin(x)/3` |
| Derivada numérica | diferencia centrada, error O(h²) | ∂/∂x en (1, 2) → 2.16121 (exacto: 4·cos 1) |
| Integral numérica | `scipy.integrate.nquad`, de 1 a 3 variables | x ∈ [0,1], y ∈ [0,2] → 1.22586 (exacto: (1 − cos 1)·8/3) |
| Gráfica | curva para 1 variable, superficie para 2 | ver imágenes |

La expresión acepta las funciones y constantes de SymPy (`sin`, `exp`, `log`, `sqrt`, `Abs`, `atan`, `pi`, `E`…) y la potencia escrita como `x**2` o `x^2`.

![Curva de x*exp(-x)*sin(3x)](docs/curva-2d.png)

## Correrlo en la terminal

```bash
pip install -r requirements.txt
python Main.py
```

```
Introduce la expresión de la función (por ejemplo, 'sin(x)*y^2'): sin(x)*y^2
Introduce las variables (separadas por comas, por ejemplo, 'x,y'): x,y
Elige una opción (1-6): 4
Introduce los límites de integración (separados por punto y coma, por ejemplo, '0,1;0,1;0,1'): 0,1;0,2
Integral numérica: 1.2258605176849608
```

Los límites van por variable, en el mismo orden en que se declararon y separados por `;`.

## Cómo está hecho

- `Funciones.py`: clase `FunctionCalculator`. Valida la expresión, la convierte a SymPy y genera con `lambdify` la versión numérica que usan la derivada, la integral y la gráfica.
- `Graficacion.py`: gráficas 2D y 3D.
- `Calculos.py`: lee límites del tipo `0,1;0,2`.
- `Main.py`: menú interactivo. Si una entrada está mal escrita, muestra el error y vuelve al menú.
- `test_calculadora.py`: compara cada resultado numérico con el simbólico y revisa que se rechacen las entradas inválidas.

```bash
python -m pytest
```

### Seguridad de la entrada

`sympy.parse_expr` evalúa la expresión con `eval`. Por eso, antes de pasarla, `validar()` recorre el árbol sintáctico (`ast`) y solo deja números, operadores, variables declaradas y funciones o constantes matemáticas de SymPy. Rechaza atributos, cadenas, lambdas y llamadas como `print` o `__import__`.

## Cambios de diciembre de 2026

- La integral numérica de 2 y 3 variables usaba `dblquad` y `tplquad`, que reciben los argumentos al revés (`f(y, x)`), así que cruzaba los límites de cada variable. Con x ∈ [0,1] e y ∈ [0,2], ∫∫ x·y² daba 0.667 en lugar de 1.333. Ahora usa `nquad`.
- La parte numérica evaluaba con `eval` sin funciones matemáticas: `sin(x)` fallaba y además se podía ejecutar cualquier código. Ahora usa `lambdify` y la validación descrita arriba.
- La derivada numérica pasó de diferencia hacia adelante (error O(h)) a centrada (O(h²)).
