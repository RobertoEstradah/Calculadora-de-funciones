# Calculadora de funciones

Calculadora de terminal para funciones de una a tres variables. Deriva e integra en forma simbólica con SymPy, en forma numérica con SciPy, y grafica en 2D o 3D con Matplotlib.

![Superficie de sin(sqrt(x^2 + y^2))](docs/superficie-3d.png)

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

## Correrlo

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
