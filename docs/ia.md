# Detección de anomalías con IA (`iamon`)

El entrenamiento se hace fuera de línea en el notebook. La inferencia corre en el nodo de borde con un modelo congelado de un *run* aprobado.

## Estrategia

1. **Lo normal se aprende de datos reales** del sitio definitivo, separando regímenes (día laboral, sábado, domingo; producción, base, apagado) e incluyendo variables de contexto (hora, día).
2. **La simulación MATLAB/Simscape aporta firmas de anomalía etiquetadas** (huecos, desequilibrio, pérdida de fase, aumento de THD, sobrecorriente). Se inyectan sobre datos reales normales para una evaluación semisintética.
3. **El reentrenamiento es controlado:** se dispara por detección de cambio y no en forma continua, para no aprender como normal una degradación progresiva.

## Método

**Datos**
- Limpieza: 99,99 se trata como inválido; THD/HD solo con I > 8 A; TDD, factor K y cresta solo con I > 30 A; In fasorial; VUF calculado.
- Ventanas de 15 min.
- Variables derivadas: reparto de corriente por fase, corriente armónica en A, tensión mínima y máxima relativa.

**Modelos**
- **NBM** (modelo de comportamiento normal): árboles extremos que predicen cada variable desde la carga y la hora; sus residuos entran como variables.
- **Isolation Forest + autoencoder por régimen**, con fusión máx(IF/u, AE/u) y umbral en el p99 de calibración.
- **Guardia de persistencia** de 1 h sobre el reparto de fases y los armónicos.
- **Reglas físicas**, incluida la sobrecorriente (1,10 × p99,9 del entrenamiento).
- **Horómetro por máquina** a partir de escalones ΔP/ΔQ, validado con las hojas de producción.

**Evaluación**
- 40 inyecciones por tipo × 3 semillas; las degradaciones se inyectan como episodios de 2 h.
- Las falsas alarmas se miden sobre todas las ventanas reales.

## Resultados (sitio definitivo, IA + reglas, umbral p99)

| Indicador | v1 | v2 |
|---|---|---|
| Exhaustividad | 0,56 | 0,98 |
| Precisión | 0,64 | 0,75 |
| F1 | 0,60 | **0,85** |
| Falsas alarmas por día (episodios) | — | 1,0 |

**Ablación (F1 en cada paso):** 0,76 con el método v1 y la evaluación corregida → 0,80 con las variables derivadas → 0,82 con NBM y fusión → 0,87 con la regla de sobrecorriente → 0,85 con la guardia de persistencia (exhaustividad 0,98).

**Prueba ciega** (primer día no visto): 4 ventanas de advertencia en 3 episodios, todos coincidentes con máquinas identificadas.

**Horómetro:** presencia correcta de la máquina de sabanillas en 10/10 días y de la interfoliadora en 9/10.

## Simulación (etapa previa)

Modelo Simscape de un tablero con motores de partida directa y un variador de 6 pulsos; THD según IEC 61000-4-7 con ventana de 20 ciclos. Se generaron 1000 observaciones de 6 escenarios con `parsim`. Resultados: Isolation Forest F1 = 0,96; autoencoder F1 = 0,998.

## Operación en la Raspberry Pi

- Timer systemd a :02:30, :17:30, :32:30 y :47:30. Cada ciclo lee 48 h de CSV y aplica la misma limpieza y las mismas ventanas que el entrenamiento.
- Escribe en el bucket `ia` por protocolo de líneas HTTP, con cola de pendientes si InfluxDB no responde, y tiene su tablero de Grafana.
- Modo sombra por defecto; en modo operación publica por MQTT solo el inicio de cada episodio.
- **Equivalencia con el notebook:** 190/190 ventanas idénticas, puntajes con diferencia ≤ 2·10⁻¹⁵; ~3–5 s por ciclo.

### Reentrenamiento autónomo controlado (timer 01:40)

1. **Disparadores:** programado (7 días y ≥ 5 días completos nuevos), por cambio (episodios por día > 2 × la referencia durante 3 días) o forzado.
2. **Candidato:** se entrena en la Pi con el mismo código, usando los días con ≥ 80 % de completitud y reservando los 3 últimos.
3. **Duelo pareado** entre el modelo activo y el candidato sobre los días reservados, con las mismas inyecciones.
4. **Compuerta de no inferioridad:** F1 ≥ 0,80 y ≥ F1 del activo − 0,02; episodios de falsa alarma por día ≤ los del activo + 0,5; los tipos críticos no bajan más de 0,05.
5. Modo `proponer` (instala sin activar) o `auto` (activa).

Recursos: `nice 19`, máximo 2 núcleos y 3 GB.
