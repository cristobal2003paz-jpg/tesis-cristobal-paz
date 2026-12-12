# Validación de la medición por consistencia física

Se detectaron cinco valores del medidor que no podían usarse tal cual. Todos se corrigieron con las mismas mediciones del sistema, sin instrumentos adicionales.

## Variables calculadas

El medidor no transmite por LoRaWAN la tensión de línea, la corriente de neutro medida ni el FP por fase. Se calculan a partir de las magnitudes y los ángulos del Canal A, con Ua como referencia (θUa = 0°).

| Variable | Ecuación |
|---|---|
| Tensión de línea | U_ab = √(U_a² + U_b² − 2·U_a·U_b·cos(θ_a − θ_b)) |
| Desequilibrio de tensión | β = ΣU_ll⁴ / (ΣU_ll²)² ; VUF = √[(1 − √(3 − 6β)) / (1 + √(3 − 6β))] × 100 % |
| Desequilibrio de corriente (NEMA) | máx\|I_x − Ī\| / Ī × 100 %, solo con I_máx ≥ 8 A |
| Corriente de neutro | I_n = \|I_a∠θ_Ia + I_b∠θ_Ib + I_c∠θ_Ic\| |
| FP de desplazamiento por fase | dPF_x = cos(θ_Ux − θ_Ix) |
| FP real | FP = P_total / Σ(U_x·I_x) |
| Relación FP–distorsión | FP = cos φ₁ / √(1 + THD_I²) |
| P por fase desde la energía | P_x = ΔE_x / Δt |
| TDD (IEEE 519) | √(Σ_{h≥2} I_h²) / I_L × 100 % |

El VUF calculado solo depende de las magnitudes de las tensiones de línea, no de la convención de secuencia. En Grafana se calcula con `pivot` de `basic` y `custom` por marca de tiempo, seguido de `map()`.

## Hallazgos

### 1. THD de corriente con poca carga

Con la planta casi detenida, el medidor reportaba un THD de corriente de 80–99,99 %. El THD es relativo a la fundamental: con 0,06 A, el indicador queda indeterminado. La verificación se hizo con la relación FP–distorsión, sin usar los armónicos del medidor:

| Carga | Ia | FP real | cos φ₁ | THD estimado | THD del medidor |
|---|---|---|---|---|---|
| Electrónica, ~85 W | 0,74 A | 0,47 | 0,92 | 166 % | 99,99 % (saturado) |
| Carga de 2–3 A | 2,75 A | 0,97 | 1,00 | 25 % | 25 % |
| Calefactor de 1,9 kW | 8,2 A | 1,00 | 1,00 | ~1 % | 2 % |

**Corrección:** THD, HD, factor K, factor de cresta y desequilibrio de I se usan solo con I ≥ 8 A (2 % del TC de 400 A), y para evaluar cumplimiento se usa la TDD.

### 2. Corriente de neutro inconsistente con Kirchhoff

Con carga solo en la fase A, In debería ser igual a Ia. Sin embargo, el medidor informó 2,5 A con Ia = 0,06 A, y en el sitio definitivo, ~10 A nocturnos frente a menos de 1 A calculado. La causa probable es que el medidor suma las muestras de los tres canales y el ruido de las fases sin carga entra en la suma. **Corrección:** In por suma fasorial, que coincidió con Ia en todos los minutos con carga monofásica.

### 3. Desequilibrio de tensión de 99,99 %

Con tensiones casi iguales y ángulos θUb ≈ +119°, θUc ≈ +240°, el indicador del medidor se saturaba, porque usa una convención de rotación fija. Se mantuvo el conexionado verificado en terreno, se adoptó la convención R 0°, S 120°, T 240° y el desequilibrio se calcula con el VUF.

En el sitio definitivo, el VUF fue de ~3 % de mediana **y se mantuvo con la planta apagada**: el desequilibrio viene de la red, no de las cargas.

### 4. Sobretensión y eventos de red

- **Sitio preliminar:** la tensión de fase superó la banda de +7,5 % (236,5 V) entre el 55 % y el 100 % del día en las fases B y C. Impedancia de la fuente estimada: ~0,37 Ω.
- **Sitio definitivo:** rampas de 3–6 min en la fase T hasta 255–264 V, con componente homopolar ≈ 0 y VUF de 7–8,5 %, también con la planta apagada, lo que confirma que son eventos externos.

### 5. Unidades y bases de cálculo

- El medidor entrega las potencias en W, var y VA; el codec divide por 1000 (verificado con una carga de 1,9 kW).
- La TDD usa la corriente de demanda máxima, así que requiere autolectura a fin de mes.
- El cálculo de kVA en modo vectorial excluye la distorsión; por eso el FP real se calcula aparte.
- Los contadores de energía arrastraban valores del banco, así que los tableros trabajan con diferencias.

## Exactitud

- Medidor Clase 1 (IEC 62053-21), respaldado por el certificado de fábrica.
- Verificación funcional con pinza de valor eficaz verdadero: 4,03 A frente a 4,14 A (2,7 %, dentro de la incertidumbre combinada a 4 % del rango).
- Contraste con el analizador de red del tablero general: diferencia < 1 %.

Son verificaciones funcionales, **no una calibración trazable**.
