"""Precalcula el resultado del ejemplo inicial para que la página lo muestre mientras carga Python.

Usa el mismo código Python que corre el worker (el bloque PEGAMENTO de web/worker.js), así que no hay
una segunda versión de los cálculos. Correr de nuevo si cambia el ejemplo inicial o Funciones.py:
    python tools/inicial.py
"""
import json
import re
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))

ENTRADA = {"expresion": "exp(-(x^2 + y^2)/2)*(1 + x)", "variables": "x,y",
           "limites": [[-2.5, 2.5], [-2.5, 2.5]], "punto": [0.5, 0.5]}

codigo = re.search(r"const PEGAMENTO = `(.*?)`;", (RAIZ / "web" / "worker.js").read_text(encoding="utf-8"), re.S).group(1)
espacio = {}
exec(codigo, espacio)
resultado = json.loads(espacio["simbolico"](json.dumps(ENTRADA)))
resultado.update(json.loads(espacio["numerica"](json.dumps(ENTRADA))))
resultado["entrada"] = ENTRADA
(RAIZ / "web" / "inicial.json").write_text(json.dumps(resultado, separators=(",", ":")), encoding="utf-8")
print("web/inicial.json:", round((RAIZ / "web" / "inicial.json").stat().st_size / 1024), "KB, integral", resultado["integral"])
