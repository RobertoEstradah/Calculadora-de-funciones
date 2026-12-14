import ast
import sympy as sp
from sympy.parsing.sympy_parser import parse_expr, standard_transformations, convert_xor

# Nodos permitidos en una expresión: números, nombres, operadores y llamadas a funciones por nombre.
# parse_expr usa eval por dentro, así que se revisa antes: nada de atributos, índices, cadenas ni lambdas.
_NODOS = (ast.Expression, ast.BinOp, ast.UnaryOp, ast.Call, ast.Name, ast.Load, ast.Constant,
          ast.Add, ast.Sub, ast.Mult, ast.Div, ast.Pow, ast.BitXor, ast.USub, ast.UAdd, ast.Mod)


def validar(expresion, variables):
    """Lanza ValueError si la expresión tiene algo distinto de matemáticas."""
    try:
        arbol = ast.parse(expresion, mode="eval")
    except SyntaxError as e:
        raise ValueError("Expresión mal escrita: revisa operadores y paréntesis") from None
    for nodo in ast.walk(arbol):
        if not isinstance(nodo, _NODOS):
            raise ValueError(f"No permitido en una expresión: {type(nodo).__name__}")
        if isinstance(nodo, ast.Constant) and not isinstance(nodo.value, (int, float)):
            raise ValueError("Solo se permiten números como constantes")
        if isinstance(nodo, ast.Call) and not isinstance(nodo.func, ast.Name):
            raise ValueError("Solo se permiten funciones por nombre, como sin(x)")
        if isinstance(nodo, ast.Name) and nodo.id not in variables and not _es_matematica(nodo.id):
            raise ValueError(f"Nombre desconocido: {nodo.id}")


def _es_matematica(nombre):
    """Funciones y constantes de SymPy (sin, exp, Abs, pi, E…), no utilidades como preview o plot."""
    obj = getattr(sp, nombre, None)
    es_clase = isinstance(obj, type) and issubclass(obj, sp.Basic)
    return not nombre.startswith("_") and (es_clase or isinstance(obj, sp.Basic) or nombre in ("sqrt", "root", "cbrt"))


class FunctionCalculator:
    """
    Clase para calcular derivadas e integrales tanto simbólicas como numéricas de una función dada.
    
    Atributos:
        expresion (str): Expresión matemática en forma de cadena.
        variables (list): Lista de variables utilizadas en la expresión.
        sym_expr (sp.Basic): Expresión simbólica de la función.
        sym_vars (list): Lista de variables simbólicas.
        f (callable): La expresión como función numérica de NumPy, con argumentos en el orden de `variables`.
    """
    
    def __init__(self, expresion, variables):
        """
        Inicializa una instancia de FunctionCalculator.
        
        Args:
            expresion (str): Expresión matemática en forma de cadena.
            variables (list): Lista de variables utilizadas en la expresión.
        """
        self.expresion = expresion
        self.variables = list(variables)
        validar(expresion, self.variables)
        self.sym_vars = sp.symbols(self.variables)
        # parse_expr no ejecuta código como eval; convert_xor acepta x^2 como potencia
        self.sym_expr = parse_expr(expresion, local_dict=dict(zip(self.variables, self.sym_vars)),
                                   transformations=standard_transformations + (convert_xor,))
        sobran = {str(s) for s in self.sym_expr.free_symbols} - set(self.variables)
        if sobran:
            raise ValueError(f"La expresión usa variables no declaradas: {', '.join(sorted(sobran))}")
        self.f = sp.lambdify(self.sym_vars, self.sym_expr, "numpy")
        
    def derivada(self, var):
        """
        Calcula la derivada simbólica de la expresión con respecto a una variable dada.
        
        Args:
            var (str): Variable con respecto a la cual calcular la derivada.
        
        Returns:
            sp.Basic: Derivada simbólica de la expresión.
        
        Raises:
            ValueError: Si la variable no está incluida en las variables.
        """
        if var in self.variables:
            return sp.diff(self.sym_expr, sp.Symbol(var))
        else:
            raise ValueError(f"Variable '{var}' no está incluida en las variables")
    
    def integral(self, var):
        """
        Calcula la integral simbólica de la expresión con respecto a una variable dada.
        
        Args:
            var (str): Variable con respecto a la cual calcular la integral.
        
        Returns:
            sp.Basic: Integral simbólica de la expresión.
        
        Raises:
            ValueError: Si la variable no está incluida en las variables.
        """
        if var in self.variables:
            var_symbol = sp.Symbol(var)
            return sp.integrate(self.sym_expr, var_symbol)
        else:
            raise ValueError(f"Variable '{var}' no está incluida en las variables")
    
    def derivadaNum(self, func, var, punto, h=1e-5):  # func=None usa self.f
        """
        Calcula la derivada numérica de una función en un punto dado con respecto a una variable dada,
        con diferencia centrada: (f(x+h) - f(x-h)) / 2h, error de orden h².
        
        Args:
            func (callable): Función cuya derivada se calculará.
            var (str): Variable con respecto a la cual calcular la derivada.
            punto (list): Coordenadas del punto en el que se calculará la derivada.
            h (float): Tamaño del paso para el cálculo numérico (por defecto es 1e-5).
        
        Returns:
            float: Derivada numérica de la función en el punto dado.
        
        Raises:
            ValueError: Si la variable no está incluida en las variables.
        """
        if var in self.variables:
            f = func or self.f
            idx = self.variables.index(var)
            mas, menos = list(punto), list(punto)
            mas[idx] += h
            menos[idx] -= h
            return float((f(*mas) - f(*menos)) / (2 * h))
        else:
            raise ValueError(f"Variable '{var}' no está incluida en las variables")
    
    def integralNum(self, func, lim):
        """
        Calcula la integral numérica de una función en un intervalo o caja (1 a 3 variables).
        func=None usa self.f. nquad pasa los argumentos en el orden de `variables`; dblquad y tplquad
        los esperan al revés (y, x), y eso cruzaba los límites de cada variable.
        
        Args:
            func (callable): Función que se integrará.
            lim (tuple): Limites de integración. Para 1D, es una tupla de dos elementos; para 2D, es una tupla de dos tuplas; 
                         para 3D, es una tupla de tres tuplas.
        
        Returns:
            float: Integral numérica de la función en el dominio dado.
        
        Raises:
            ValueError: Si el número de variables no está entre 1 y 3.
        """
        from scipy.integrate import nquad  # aquí y no arriba: la versión web carga SciPy después de SymPy
        n = len(self.variables)
        if not 1 <= n <= 3:
            raise ValueError("La integral numérica solo está implementada para 1 a 3 variables")
        rangos = [lim] if n == 1 else list(lim)
        if len(rangos) != n:
            raise ValueError(f"Se esperaban {n} pares de límites y llegaron {len(rangos)}")
        resultado, _ = nquad(func or self.f, rangos)
        return resultado
