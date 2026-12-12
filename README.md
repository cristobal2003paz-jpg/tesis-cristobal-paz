# ElectroSense IIoT

**Monitoreo eléctrico industrial con LoRaWAN privado, nodo de borde y detección de anomalías con IA**

Proyecto de título · Ingeniería Civil Electrónica · Universidad Mayor (Chile) · 2026
Autor: Cristóbal Paz Avilez

---

Un medidor trifásico de calidad de energía, instalado en el tablero general de una planta, entrega sus datos por **dos canales independientes**. Los datos se consolidan en un **nodo de borde** (Raspberry Pi 4) dentro de la propia planta, que los guarda, los muestra en tableros y los analiza con un modelo de detección de anomalías.

El sistema se construyó y se puso en marcha en terreno, en dos etapas:

- **Sitio preliminar** (17 al 31-10-2026): fábrica de ventanas de PVC y termopanel, con interruptor general de 100 A y TC de 100 A. Operó solo el Canal A.
- **Sitio definitivo** (desde el 31-10-2026): papelera que fabrica rollos de papel, con interruptor general de 250 A y TC de 400 A. Operan los dos canales.

Los nombres de las empresas, sus datos de cliente y todas las credenciales se omitieron a propósito (ver [Privacidad y datos](#privacidad-y-datos)).

## Arquitectura

```mermaid
flowchart LR
  subgraph TT01["Tablero de telemetría TT-01"]
    M["Medidor PMC-350-C<br/>3P4W · Clase 1"]
    G["Pasarela iSmartGate SE<br/>Modbus RTU + 4G"]
    M -- RS-485 --> G
  end
  M -- "Canal A · LoRaWAN AU915<br/>1 min" --> C["Concentrador PG1302<br/>(SX1302)"]
  G -- "Canal B · MQTT/TLS por 4G<br/>15 min" --> H["Broker MQTT<br/>en la nube"]
  subgraph EDGE["Nodo de borde · Raspberry Pi 4"]
    C --> CS["Concentratord → MQTT Forwarder<br/>→ ChirpStack v4"]
    CS --> MQ["Mosquitto"]
    H -. "puente solo de entrada" .-> MQ
    MQ --> NR["Node-RED<br/>normalización"]
    NR --> DB[("InfluxDB 2<br/>pmc_raw · ia")]
    NR --> CSV["Respaldo CSV<br/>+ visor web"]
    DB --> GR["Grafana<br/>técnico · administrativo · IA"]
    CSV --> IA["iamon<br/>IF + AE + NBM + reglas"]
    IA --> DB
  end
```

| Canal | Transporte | Contenido | Resolución |
|---|---|---|---|
| **A** (principal) | LoRaWAN AU915, red privada sin internet | Tensiones, corrientes, P/Q/S, FP, frecuencia, ángulos, HD3/HD5/HD7, THD, TDD, factor K, energía, máximos y mínimos, cierres diarios | 1 min (calidad 5 min, energía 15 min) |
| **B** (complementario) | Modbus RTU → 4G → MQTT/TLS | Espectro armónico HD02–HD31 de tensión y corriente, THD/TOHD/TEHD, FP de desplazamiento, 13 bits de diagnóstico de cableado, energía de respaldo (218 variables) | 15 min, muestra puntual |

El espectro completo no cabe en las tramas LoRaWAN (51 bytes de carga útil). Esa limitación es la que justifica el diseño de dos canales.

## Contenido del repositorio

| Carpeta | Contenido |
|---|---|
| [`canal-a/`](canal-a/) | Decodificador ChirpStack del medidor (codec v4, 29 tipos de paquete y downlinks Modbus con CRC), pruebas y notas de configuración LoRaWAN |
| [`canal-b/`](canal-b/) | Configuración de la pasarela y plantilla del puente MQTT de Mosquitto |
| [`hardware/`](hardware/) | Planos del tablero de telemetría TT-01 (DXF + PDF): disposición física y unilineales de ambos sitios |
| [`docs/`](docs/) | [Modelo de datos](docs/modelo-datos.md) · [Validación de la medición](docs/validacion-medicion.md) · [IA](docs/ia.md) · [Problemas resueltos](docs/problemas-resueltos.md) · [Decisiones y desviaciones](docs/decisiones-y-desviaciones.md) |

Próximamente: funciones y flujos de Node-RED, tableros de Grafana, scripts de verificación Modbus (pymodbus), kit de IA `iamon` con su despliegue en la Pi, simulación MATLAB/Simscape y una muestra de datos.

## Resultados principales

| Indicador | Resultado |
|---|---|
| Entrega de paquetes del Canal A | 99,45 % en banco (25 h); 99,2–99,9 % diario en terreno |
| Latencia del Canal A (mediana / p95) | 63 s / 86–88 s (requisito: p95 < 90 s) |
| Latencia del Canal B | 6–7 s de punta a punta |
| Pérdida por retransmisión no conforme del firmware | De 9 % a 0 % (diagnosticada por XOR de tramas, ver [problemas resueltos](docs/problemas-resueltos.md)) |
| Detección de anomalías (sitio definitivo, IA + reglas) | F1 = 0,85; exhaustividad 0,98; ~1 episodio de falsa alarma por día |
| Equivalencia notebook ↔ Pi | 190/190 ventanas idénticas en alerta, severidad y regla |

## Pila de software

ChirpStack v4 · chirpstack-concentratord-sx1302 · chirpstack-mqtt-forwarder · Mosquitto · Node-RED · InfluxDB 2 (Flux) · Grafana · Python (pymodbus, scikit-learn, ONNX Runtime) · MATLAB/Simscape Electrical · Raspberry Pi OS Lite 64 bits · Tailscale · AutoCAD Electrical

## Hardware

| Función | Equipo |
|---|---|
| Medidor trifásico | CET PMC-350-C (firmware V2.51.01), Clase 1 (IEC 62053-21) |
| TC de núcleo partido | CET 100 A (sitio preliminar) y 400 A Clase 0,5, ventana φ35 (sitio definitivo) |
| Pasarela Modbus/4G | CET iSmartGate SE, variante 4G (sufijo `SA`) |
| Concentrador LoRaWAN | Dragino PG1302 (SX1302, 915 MHz) |
| Nodo de borde | Raspberry Pi 4 Model B 8 GB, SSD por USB 3.0 |
| Gabinete TT-01 | Plástico sobrepuesto 300 × 400 × 180 mm, IP65 |

## Uso rápido del codec

1. En ChirpStack: *Device profiles → Codec → JavaScript functions* y pegar [`canal-a/chirpstack/codec_pmc350c_v4.js`](canal-a/chirpstack/codec_pmc350c_v4.js).
2. Ajustar `CUSTOM_SLOTS` para que coincida con el *Custom Data* configurado en iPQ Explore.
3. Probarlo localmente con `node canal-a/chirpstack/test_codec.js`.

## Privacidad y datos

- El repositorio no contiene credenciales (AppKey, usuarios MQTT, dirección del broker, IMEI ni IP). Las plantillas usan marcadores `<...>`.
- Los sitios se designan como «sitio preliminar» y «sitio definitivo (papelera)», sin razón social, número de cliente de la distribuidora ni personas de planta.
- [`PRIVACIDAD.md`](PRIVACIDAD.md) es la política de privacidad de la aplicación que sube los respaldos del nodo de borde a Google Drive.
