# Canal A — LoRaWAN privado (AU915)

Canal principal: el medidor transmite por LoRaWAN a un concentrador montado en el nodo de borde. Funciona **sin internet**.

```
PG1302 (SPI) → chirpstack-concentratord-sx1302 → (ZeroMQ, IPC) → chirpstack-mqtt-forwarder
             → Mosquitto (au915_0/gateway/…) → ChirpStack v4 (región au915_0)
             → Mosquitto (application/+/device/+/event/up) → Node-RED
```

## Codec (`chirpstack/codec_pmc350c_v4.js`)

Implementa el *LoRaWAN Application Protocol v1.1* del PMC-350-C (manual V1.4, cap. 6):

- Decodifica los **29 tipos de paquete** de la tabla 6-2 y la respuesta a downlink (0xFF).
- Codifica downlinks Modbus RTU con CRC-16 hacia la dirección 248, que es la del medidor por LoRaWAN.
- Formato big endian: FLOAT IEEE 754 en orden ABCD, energías INT32 × 0,01.
- Potencias de W a kW (÷ 1000); THD, HDn, TDD y desequilibrios de fracción a %.
- Los nombres de campo siguen la especificación de variables del proyecto (`tension_a`, `thd_corriente_b`, `hd05_corriente_a`, …).

| Código | Paquete | Periodicidad |
|---|---|---|
| 0x10–0x14 | Energía y demanda; energía por fase | 15 min |
| 0x21 | `basic`: I, U, P, Q, S, f, FP | 1 min |
| 0x23 | `custom`: 11 ranuras configurables | 1 min |
| 0x31 / 0x32 | THD; TDD, factor K, factor de cresta, desequilibrio | 5 min |
| 0x40, 0x51–0x66 | Demanda máxima del mes; máximos y mínimos con hora | Diferido |
| 0x70 / 0x80 | Cierre diario / mensual | Diario / mensual |
| 0x90 / 0xA0 | Estado de E/S; pérdida de fase (envío con supercondensador) | Por evento |
| 0xFF | Respuesta Modbus a un downlink | Por comando |

**Ranuras *Custom* vigentes:** In calculada, ángulos de Ia/Ib/Ic, ángulos de Ub/Uc (Ua = 0°), HD3 de Ia/Ib/Ic, HD5 y HD7 de Ia. Aunque el firmware admite 30 variables en *Custom Data*, **por LoRaWAN solo viajan las 11 primeras** (tabla 5-41, nota 3).

**Downlinks de ejemplo** (FPort 10):

```json
{"frame": 1, "fc": 3,  "addr": 101,  "qty": 1}        // leer el diagnóstico de cableado 0101
{"frame": 2, "fc": 16, "addr": 6352, "values": [15]}  // intervalo de energía = 15 min
{"frame": 4, "sincronizar_hora": true}                // escribir la hora en el medidor
```

Prueba local: `node chirpstack/test_codec.js`.

## Configuración LoRaWAN del medidor

| Parámetro | Valor | Registro |
|---|---|---|
| Plan de canales | AU915 FSB1, CH0–CH7 (915,2–916,6 MHz) | 6412–6419 |
| Activación | OTAA | 6300–6331 |
| ADR | Deshabilitado | 6332 |
| Tasa de datos / potencia | DR5 (SF7, 125 kHz) / máxima | 6334 / 6333 |
| Clase | C (alimentado de red) | 6335 |
| Reintentos (TransCnt) | **1** (fábrica: 8; ver [problema #9](../docs/problemas-resueltos.md)) | 6336 |
| FPort | 10 | 6338 |
| *Transmission TimeOut* | 60 min: es un **watchdog**, no el intervalo de envío | 6339 |
| Intervalos *Auto-Push* | Energía 15 min · tiempo real 1 min · calidad 5 min · retardo de máx./mín. 3600 s | 6352–6355 |

> Configurar AU915 **antes** de energizar el nodo para evitar fallas silenciosas de *join*.

## Concentratord con AU915

El perfil `dragino_pg1302` de chirpstack-concentratord solo implementa EU868 y US915. Con `region = "AU915"`, el proceso termina con *Unsupported region*. Como el hardware de 915 MHz cubre 902–928 MHz, la solución fue esta:

- en Concentratord: `region = "US915"`, `model = "dragino_pg1302"`, reset en **GPIO23**, SPI `/dev/spidev0.0`;
- canales declarados de forma explícita: 8 canales multi-SF de 915,2 a 916,6 MHz (paso de 200 kHz) y el canal LoRa estándar en 915,9 MHz (500 kHz, SF8);
- los parámetros regionales de LoRaWAN (downlinks, tasas) los aplica ChirpStack con la región `au915_0`.

### Permisos de los sockets IPC

Concentratord y el MQTT Forwarder corren con usuarios distintos. Sin el ajuste de permisos, el Forwarder queda detenido en «Reading gateway id». Se agregó un *override* de systemd para Concentratord:

```ini
# /etc/systemd/system/chirpstack-concentratord.service.d/override.conf
[Service]
ExecStartPost=/bin/sh -c 'sleep 2; chgrp <grupo-compartido> /tmp/concentratord_event /tmp/concentratord_command; chmod 660 /tmp/concentratord_event /tmp/concentratord_command'
```

Además, el Forwarder debe arrancar después de Concentratord (`After=` / `Requires=`). Los dos componentes tienen que ser de la misma generación, porque la API ZeroMQ cambia entre versiones.

## Desempeño medido

| Indicador | Banco | Sitio preliminar | Requisito |
|---|---|---|---|
| Entrega de paquetes | 99,45 % (25 h) | 99,2–99,9 % diario | Pérdida < 5 % |
| RSSI mediana | −45 a −59 dBm | −54 a −63 dBm | — |
| SNR mediana | 8,5–15 dB | ≈ +13,5 dB | — |
| Latencia mediana / p95 | — | 63 s / 86–88 s | p95 < 90 s |

Tiempo en el aire de una trama de 51 bytes a SF7, 125 kHz: ~118 ms; ocupación del canal < 0,5 %.
