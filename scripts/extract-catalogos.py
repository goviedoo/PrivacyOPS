"""Genera scripts/data/catalogos.json desde el Excel RAT (posiciones fijas de celda).

Uso: python3 -I scripts/extract-catalogos.py <ruta-al-xlsx>
Sólo hace falta cuando cambia el Excel; el seed TS lee el JSON generado.
"""
import json
import sys
from pathlib import Path

import openpyxl

FIRST_ROW, LAST_ROW = 5, 60  # Catalogos: la hoja admite filas hasta la 60
TIPO = {"Personal": "PERSONAL", "Especial": "ESPECIAL", "Sensible": "SENSIBLE"}
REGLAS = {  # celda de valor en hoja Reglas (columna B) -> clave Regla
    "B4": "factor.sensible",
    "B5": "factor.regimen_especial",
    "B6": "factor.titular_vulnerable",
    "B7": "factor.decisiones_automatizadas",
    "B8": "factor.gran_escala",
    "B9": "factor.ia",
    "B10": "factor.transferencia_internacional",
    "B11": "factor.datos_terceros",
    "B12": "factor.encargados",
    "B15": "riesgo.medio_desde",
    "B16": "riesgo.alto_desde",
    "B17": "rat.vigencia_meses",
}


def txt(v):
    if v is None:
        return None
    s = str(v).strip()
    return s or None


def main():
    xlsx = Path(sys.argv[1])
    wb = openpyxl.load_workbook(xlsx, data_only=True)
    cat, reglas = wb["Catalogos"], wb["Reglas"]

    finalidades, datos, titulares = [], [], []
    for r in range(FIRST_ROW, LAST_ROW + 1):
        if txt(cat[f"A{r}"].value):
            finalidades.append({
                "nombre": txt(cat[f"A{r}"].value),
                "baseSugerida": txt(cat[f"B{r}"].value),
                "admiteExcepcionSensible": txt(cat[f"C{r}"].value) == "Sí",
                "plazoSugerido": txt(cat[f"D{r}"].value),
                "nota": txt(cat[f"E{r}"].value),
            })
        if txt(cat[f"G{r}"].value):
            tipo = txt(cat[f"H{r}"].value)
            datos.append({
                "nombre": txt(cat[f"G{r}"].value),
                "tipo": TIPO[tipo],
                "ejemplos": txt(cat[f"I{r}"].value),
            })
        if txt(cat[f"K{r}"].value):
            titulares.append({
                "nombre": txt(cat[f"K{r}"].value),
                "vulnerable": txt(cat[f"L{r}"].value) == "Sí",
            })

    reglas_out = []
    for cell, clave in REGLAS.items():
        valor = reglas[cell].value
        assert isinstance(valor, (int, float)), f"Reglas!{cell} no numérico: {valor!r}"
        reglas_out.append({"clave": clave, "valor": valor})

    for nombre, lista in [("finalidades", finalidades), ("datos", datos), ("titulares", titulares)]:
        nombres = [x["nombre"] for x in lista]
        assert len(nombres) == len(set(nombres)), f"duplicados en {nombre}"

    out = {
        "fuente": xlsx.name,
        "finalidades": finalidades,
        "categoriasDato": datos,
        "categoriasTitular": titulares,
        "reglas": reglas_out,
    }
    dest = Path(__file__).parent / "data" / "catalogos.json"
    dest.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"finalidades={len(finalidades)} categoriasDato={len(datos)} "
          f"categoriasTitular={len(titulares)} reglas={len(reglas_out)} -> {dest}")


if __name__ == "__main__":
    main()
