# Decisiones de diseño y desviaciones

## Diseño frente a implementación

| Aspecto | Diseño | Implementado | Motivo |
|---|---|---|---|
| Conexión de medición | 3P3W | **3P4W** con neutro | El punto de medición tiene neutro; se recuperan P, Q, S y FP por fase |
| Paquete configurable del Canal A | Hasta 30 variables | **11 ranuras** | Por LoRaWAN solo viajan las 11 primeras (51 bytes de carga útil) |
| Intervalo del Canal B | 60 s | **15 min**, muestra puntual | El espectro cambia lentamente; el Canal A ya envía THD cada 5 min con máximos y mínimos |
| Gateway LoRaWAN | Gateway Bridge | **MQTT Forwarder** + Concentratord | Recomendación de ChirpStack v4 cuando el concentrador y el servidor comparten equipo |
| Perfil de radio | AU915 | **US915 con canales AU915** | El perfil del concentrador no implementa AU915 |
| Reintentos de enlace | Uplinks confirmados con reintentos | **TransCnt = 1** | Retransmisión no conforme del firmware |
| Clase LoRaWAN | A | **C** | El medidor viene en Clase C y se alimenta de red: sin costo energético |
| Interfaz de usuario | Panel web propio con asistente | **Grafana** (técnico, administrativo, IA) + página de consultas en Node-RED | Plazo y alcance |
| Nodo de borde | — | Raspberry Pi **4** (no 5) | El chip RP1 de la Pi 5 cambia el acceso SPI/GPIO que usa el PG1302 |
| Almacenamiento | — | SSD por USB | La microSD no tiene la durabilidad para escritura continua de InfluxDB |

## Desviaciones formales

| Tema | Comprometido | Real | Consecuencia |
|---|---|---|---|
| Clase de exactitud | 0,5S | Clase 1 (IEC 62053-21) | El error ≤ 2 % se cumple. Nota: la 0,5S se define en la IEC 62053-22 |
| Intervalo de muestreo | 30 s | 60 s (mínimo del hardware por LoRaWAN) | — |
| Marca de tiempo del Canal A | — | ±30 s | Se declara en la latencia |
| Validación de exactitud | Instrumento patrón | Certificado de fábrica + pinza + analizador del tablero + validación cruzada entre canales | Verificación, no calibración |
| Tensión de línea, In, FP por fase | Medidos | Calculados | El In del medidor no es válido |
| Canal B | Medición de calidad | Muestra puntual cada 15 min | No equivale a Clase S (IEC 61000-4-30) |

## Principios de diseño

- **Portabilidad:** el TT-01 y la pasarela son *plug and play* entre sitios, sin configuración de red del cliente. El precio de la energía se define en Grafana y no en el medidor, porque la tarifa cambia por cliente.
- **Sin IP pública:** el Canal A termina en la planta, el Canal B sale hacia el broker y el acceso remoto es por VPN de malla.
- **Un único modelo de estado eléctrico:** los dos canales escriben en las mismas mediciones de InfluxDB, para que se puedan comparar entre sí.
- **Validación no intervencionista:** como no se puede pedir a la planta que provoque fallas, las métricas con fallas controladas se asignan a la simulación.
