"""Pruebas: lo numérico tiene que coincidir con lo simbólico. Correr con `python -m pytest`."""
import math
import pytest
import sympy as sp
from Funciones import FunctionCalculator
from Calculos import parse_lim


def test_acepta_funciones_y_constantes_comunes():
    c = FunctionCalculator("sqrt(x) + Abs(sin(x)) + log(x) + atan(x) + pi*exp(-x^2) + E", ["x"])
    assert c.f(1.0) == pytest.approx(1 + math.sin(1) + math.atan(1) + math.pi * math.exp(-1) + math.e)


def test_funciones_matematicas_y_potencia_con_circunflejo():
    c = FunctionCalculator("sin(x)*y^2", ["x", "y"])
    assert c.f(math.pi / 2, 3) == pytest.approx(9)
    assert c.derivada("y") == 2 * sp.sin(sp.Symbol("x")) * sp.Symbol("y")


def test_derivada_numerica_igual_a_la_simbolica():
    c = FunctionCalculator("exp(x)*cos(y)", ["x", "y"])
    exacta = float(c.derivada("x").subs({"x": 0.5, "y": 1.0}))
    assert c.derivadaNum(None, "x", (0.5, 1.0)) == pytest.approx(exacta, rel=1e-8)


def test_integral_numerica_respeta_el_orden_de_las_variables():
    # con límites distintos por variable: x en [0,1], y en [0,2] → 1/2 · 8/3
    c = FunctionCalculator("x*y**2", ["x", "y"])
    assert c.integralNum(None, parse_lim("0,1;0,2")) == pytest.approx(4 / 3)
    c3 = FunctionCalculator("x*y*z**2", ["x", "y", "z"])
    assert c3.integralNum(None, parse_lim("0,1;0,2;0,3")) == pytest.approx(0.5 * 2 * 9)


def test_integral_numerica_1d_igual_a_la_simbolica():
    c = FunctionCalculator("x*exp(-x)", ["x"])
    exacta = float(sp.integrate(c.sym_expr, (sp.Symbol("x"), 0, 2)))
    assert c.integralNum(None, parse_lim("0,2")) == pytest.approx(exacta)


@pytest.mark.parametrize("expr, variables", [
    ("__import__('os').getcwd()", ["x"]),  # no se ejecuta código
    ("print('hola')", ["x"]),
    ("(lambda: 1)()", ["x"]),
    ("x.__class__", ["x"]),
    ("preview(x)", ["x"]),                   # de SymPy, pero no es matemática
    ("x + z", ["x"]),                        # variable no declarada
])
def test_entradas_invalidas_se_rechazan(expr, variables, capsys):
    with pytest.raises(ValueError):
        FunctionCalculator(expr, variables)
    assert capsys.readouterr().out == ""  # nada se ejecutó
