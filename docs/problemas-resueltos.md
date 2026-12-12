# Problemas encontrados y soluciones

## Caso destacado: retransmisión no conforme del firmware

**Síntoma.** La pérdida de paquetes era de 9 % (18 de 200) con una señal excelente (RSSI −55 dBm, SNR +12 dB). Siempre se perdía el paquete que venía *después* de uno sin ACK.

**Diagnóstico.** Se compararon por XOR dos tramas recibidas con el mismo fCnt (389). El resultado, 0x31 = 0x10 ⊕ 0x21, prueba que las dos tramas tenían contenido distinto: una era de energía y la otra la básica. Cuando el medidor no recibe el ACK de un uplink confirmado, **reintenta con el paquete siguiente y conserva el fCnt anterior**. Eso viola LoRaWAN, y ChirpStack descarta con razón cada reintento. Cada serie ocupaba además ~40 s de aire, escalando hasta SF10.

**Corrección.** TransCnt = 1.

| | TransCnt = 8 | TransCnt = 1 |
|---|---|---|
| Series de reintentos | 23 | 0 |
| fCnt repetidos | Sí | Ninguno |
| Paquetes perdidos | 9 % | 0 % (PDR 99,45 % en 25 h) |

El síntoma apuntaba a la radio, pero la causa estaba en el firmware.

## Tabla de casos

| # | Problema | Causa comprobada | Solución |
|---|---|---|---|
| 1 | El medidor no aparece en la herramienta | PMC Setup 1.1 no soporta el PMC-350-C | iPQ Explore con el driver «Modbus V1.3» |
| 2 | Lecturas de 10–21 V y 0 Hz en banco | Faltaba el neutro en el borne VN (entrada de 5 MΩ flotando) | Conectar VN |
| 3 | iPQ Explore sin conexión en modo Ethernet | La pasarela transporta Modbus RTU sobre TCP, sin MBAP | Modo *Local Gateway* (puerto 20001) |
| 4 | Concentratord: *Unsupported region: AU915* | El perfil `dragino_pg1302` solo trae EU868 y US915 | Perfil US915 con los canales AU915 |
| 5 | MQTT Forwarder detenido en «Reading gateway id» | Permisos de los sockets IPC entre usuarios de servicio | `ExecStartPost` con `chgrp`/`chmod` y orden de arranque |
| 6 | Puente MQTT: *not authorised* | El *Will* por defecto es incompatible con un usuario de solo suscripción | `notifications_local_only true` |
| 7 | RSSI de −116 a −131 dBm a 1 m | Antena en el conector equivocado del concentrador | Instalarla según el fabricante (−45 a −60 dBm) |
| 8 | La pasarela publica con la hora errónea | SNTP en 127.0.0.1; el campo solo acepta IP | SNTP a una IP pública |
| 9 | 9 % de pérdida LoRaWAN | Reintento con otro contenido y el mismo fCnt | TransCnt = 1 |
| 10 | Desfase de horas en el medidor | Reloj en UTC+8 de fábrica o en hora local | Escritura de hora por downlink y corrección en Node-RED |
| 11 | Paneles de calidad vacíos | Consultas a la medición equivocada | Corrección del tablero |
| 12 | 1 de cada 8 paquetes sin canal RF en el CSV | ChirpStack omite los campos que valen 0 | Campo ausente = canal 0 |
| 13 | Potencias 1000 veces menores | El medidor entrega W | ÷ 1000 en el codec |
| 14 | El nuevo intervalo del Canal B no se aplica | La pasarela necesita reiniciarse | Reinicio |
| 15 | `payload.forEach is not a function` | Función equivocada en el nodo; esquema antiguo | Normalizador v2.1 y CSV v3 |
| 16 | Datos en un sitio «desconocido» | Se renombró el IED en la pasarela | Medidor por defecto, con aviso |
| 17 | dPF vacío | Nombres «Displacement PF…» sin mapear | Patrón corregido |
| 18 | THD de corriente ~100 % | Fundamental casi nula | Umbral de corriente; uso de la TDD |
| 19 | In del medidor contradice Kirchhoff | Suma de muestras con ruido | Suma fasorial |
| 20 | Desequilibrio de 99,99 % | Convención de secuencia del medidor | VUF calculado |
| 21 | Demanda máxima de un mes anterior | Autolectura en manual | Autolectura a fin de mes |
| 22 | Hueco de datos por un corte de alimentación del nodo | Sin UPS | Riesgo aceptado; respaldo en CSV diario |
| 23 | Registros de sistema perdidos | Journal volátil | Journal persistente |
| 24 | 2–8 re-joins por día (2–3,5 min sin datos) | Abierto: watchdog del registro 6339 o reinicio del módulo | Prueba con uplinks no confirmados; la recepción diaria se mantiene > 99 % |
