# Canal B — Modbus RTU + 4G + MQTT

La pasarela lee el medidor por RS-485 (Modbus RTU) y publica por 4G en un broker MQTT en la nube, por TLS. Un puente de Mosquitto en el nodo de borde trae esos mensajes al broker local.

```
Medidor ──RS-485──> Pasarela ──4G, MQTT/TLS 8883──> Broker en la nube ──puente (solo entrada)──> Mosquitto local (canalB/#) ──> Node-RED
```

## Pasarela (CET iSmartGate SE, configurada con PMC-EasyCom)

| Bloque | Configuración |
|---|---|
| Canal de adquisición 1 | Modbus RTU por P1 (RS-485), 9600 bps, 8E1, dirección del medidor 100, puerto de acceso 20001 |
| Canal LoRa propietario (1200 bps) | **Deshabilitado**: es un protocolo propio de CET, no LoRaWAN |
| Servidor serie (TCP 30001) | Deshabilitado; se habilita solo en forma temporal para iPQ Explore. Transporta **Modbus RTU sobre TCP**, sin cabecera MBAP |
| Celular | APN del operador local, PAP, `*99#`; sondeo a un sitio local cada 300 s |
| Hora | GMT−03:00, SNTP a una **dirección IP** (el campo no acepta nombres de dominio) |
| Parámetros remotos | **Deshabilitados** |
| *Data Cache 1* | MQTT/JSON, TLS, almacenamiento y publicación cada 15 min / 900 s, subida de históricos habilitada |

### Endurecimiento de la configuración de fábrica

La pasarela llega configurada para el mercado chino, con telemetría saliente hacia el fabricante. Antes de llevarla a planta hay que corregir lo siguiente:

| Parámetro | De fábrica | Corregido |
|---|---|---|
| Parámetros remotos | Habilitados hacia un servidor del fabricante (puerto 18084) | Deshabilitados |
| DNS | 114.114.114.114 | 8.8.8.8 / 1.1.1.1 |
| Sondeo de enlace | `www.baidu.com` | Un sitio local |
| APN | `cmnet` (China Mobile) | APN del operador local |
| Zona y reloj | UTC+8 / RTC | GMT−03:00 / SNTP |

En Chile, los equipos con módem móvil requieren inscripción del IMEI.

### Restricciones encontradas

- El servidor serie y el canal de adquisición no pueden habilitarse a la vez sobre el mismo puerto RS-485.
- Cada puerto TCP admite un solo cliente a la vez.
- El bus RS-485 admite un solo maestro: no se puede usar el conversor USB y la pasarela al mismo tiempo.
- Los cambios de intervalo de *Data Cache* se aplican recién después de **reiniciar** la pasarela.

## Mensaje publicado

Dos mensajes por ciclo, con 218 variables en total (~9,7 kB por ciclo, ~28 MB al mes):

```json
{"ver":"2.2.x","pKey":"<clave de producto>","sn":"<serie>","ts":1791760500,
 "devs":[{"dev":"<IED>","ts":1791760500,
          "d":[{"m":"Ia THD","ts":1791760500,"v":2.43},
               {"m":"Uan HD03","ts":1791760500,"v":0.81},
               {"m":"Displacement PFa","ts":1791760500,"v":0.98}]}]}
```

| Grupo | Variables |
|---|---|
| HD02–HD31 de Ia, Ib, Ic | 90 |
| HD02–HD31 de Ua, Ub, Uc | 90 |
| THD, TOHD y TEHD de I y U por fase | 18 |
| dPF a, b, c y total | 4 |
| kWh importados, kvarh importados y exportados | 3 |
| Diagnóstico de cableado (registro 0101, 13 bits) | 13 |

La pasarela entrega los armónicos **ya en %**. Por LoRaWAN, en cambio, llegan en tanto por uno y el codec los convierte. En la base de datos, ambos canales quedan en %.

## Puente MQTT

Ver [`mosquitto/canalb-bridge.conf.example`](mosquitto/canalb-bridge.conf.example). Decisiones de diseño:

- **Solo de entrada** (`topic # in`): nada del Canal A sale a internet.
- **Mínimo privilegio**: en la nube, la pasarela solo publica y el nodo de borde solo suscribe.
- `notifications_local_only true` es obligatorio con un usuario de solo suscripción. Sin esa opción, el broker remoto rechaza el *Will* que Mosquitto registra por defecto (*not authorised*).
- El estado del puente se publica en `edge/bridge/estado`.

## Validación en banco (11-10-2026)

218 variables cada 15 min, ningún campo fuera de esquema, latencia de punta a punta de 6–7 s. Como el Canal B entrega una muestra puntual y no un agregado de 10 min, **no equivale a una medición Clase S de la IEC 61000-4-30**.
