# Modelo de datos

## InfluxDB 2 — bucket `pmc_raw`

Etiquetas comunes a todas las mediciones: `sitio`, `medidor` y `canal` (`A` o `B`). El Canal A agrega además `paquete`.

| Medición | Canal A (paquetes) | Canal B | Ejemplos de campos |
|---|---|---|---|
| `electrica` | basic, custom | THD, dPF, energía de respaldo | `tension_a`, `corriente_b`, `potencia_activa_total`, `fp_total`, `angulo_ib`, `thd_corriente_a`, `fp_desplazamiento_a` |
| `calidad` | thd, tdd_k_cresta_deseq | HD02–HD31, TOHD, TEHD | `tdd_a`, `factor_k_b`, `deseq_tension`, `hd05_corriente_a` |
| `energia` | 0x10–0x14 | — | `energia_activa_imp`, `demanda_kw` |
| `cierre` | 0x70, 0x80 | — | `energia_activa_imp` |
| `extremos` | 0x40, 0x51–0x66 | — | `corriente_a_max`, `demanda_max_kw` |
| `evento` | 0x90, 0xA0 | — | `evento_corriente_a` |
| `diagnostico` | — | 13 bits del registro 0101 | `diag_secuencia_tension_inv`, `diag_polaridad_ct_a` |
| `enlace` | RSSI, SNR, SF, fCnt, canal RF, latencia, `desfase_reloj_s` | `latencia_s`, `recuperado`, `n_puntos`, `invalidos`, `latido` | — |

**Marca de tiempo.** El Canal A usa la hora del medidor, ya corregida, para que `basic` y `custom` del mismo minuto queden alineados. Como el medidor marca el minuto, la incertidumbre es de ±30 s. El Canal B usa la marca de tiempo de cada punto que informa la pasarela.

**Corrección de reloj.** El medidor no maneja zona horaria. Cuando el normalizador detecta una diferencia de horas enteras entre la hora del medidor y la de llegada (con un residuo de −120 a 900 s), la corrige y registra el desfase en `enlace.desfase_reloj_s`.

## InfluxDB 2 — bucket `ia`

Lo escribe el ciclo de inferencia de la IA cada 15 min: `ia_ventana`, `ia_alerta`, `ia_maquina`, `ia_horometro`, `ia_estado` e `ia_reentreno`.

## Normalización del Canal B por patrón

No hace falta escribir nombres de destino en la pasarela: los 218 puntos se reconocen por el nombre del registro.

| Patrón | Ejemplo | Destino |
|---|---|---|
| Nombres fijos | `kWh Import` | `electrica.energia_activa_imp` |
| `^I([abc]) (THD\|TOHD\|TEHD\|HDnn)$` | `Ib HD05` | `calidad.hd05_corriente_b` (el THD va a `electrica`) |
| `^U([abc])n( U..)? (THD\|TOHD\|TEHD\|HDnn)$` | `Uan Uab THD` | `electrica.thd_tension_a` |
| `^(dPF\|Displacement PF) ?([abc]\|total)$` | `Displacement PFa` | `electrica.fp_desplazamiento_a` |
| Textos del diagnóstico 0101 | `CTa polarity may be reversed` | `diagnostico.diag_polaridad_ct_a` |
| Cualquier otro | — | `calidad.x_<nombre>`, con aviso (no se pierde) |

El normalizador descarta los valores inválidos (no los interpola), rechaza marcas de tiempo más de 120 s en el futuro y tolera las irregularidades de nombre de la pasarela (espacios sobrantes, doble referencia).

## Respaldo CSV

Es independiente de la base de datos:

```
~/datos_csv/<sitio>/<grupo>_canal<A|B>/<AAAA-MM-DD>.csv
```

- Un archivo por grupo, canal y día, con columnas fijas por esquema: `timestamp_utc`, `hora_chile` y luego los campos del grupo.
- Si el esquema cambia a mitad de día, se abre `<fecha>_2.csv` para no mezclar columnas.
- **Dataset ancho para la IA** (`~/datos_csv/dataset/`): una fila por minuto con ~275 columnas (Canal A, Canal B con prefijo `b_`, enlace).

### Visor web (Node-RED, nodos *http in*)

| Ruta | Función |
|---|---|
| `GET /csv` | Días por sitio y canal: filas, último dato, tamaño |
| `GET /csv/ver` | Últimas *n* filas de un archivo |
| `GET /csv/descargar` | Original, o formato Excel (`;`, coma decimal, BOM) |
| `GET /csv/zip` | Zip de un día, un rango o días elegidos |
| `GET/POST /csv/borrar` | Mover a una papelera fechada, restaurar o vaciar (hay que escribir «BORRAR» o «VACIAR») |

Las rutas se validan contra la carpeta base (`path.resolve` con control de prefijo). El visor solo se expone en la red local o la VPN.
