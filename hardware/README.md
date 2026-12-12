# Hardware — Tablero de telemetría TT-01

El medidor y la pasarela van en un gabinete independiente, el TT-01. Se conecta al tablero general de cada planta, así que el sistema puede trasladarse entre sitios sin intervenir el tablero del cliente más allá del punto de conexión.

## Planos

Cada plano está en DXF (editable) y en PDF/PNG (vista previa).

| Plano | Archivos | Vista previa |
|---|---|---|
| Disposición física del TT-01 | [`disposicion_tt01.dxf`](planos/disposicion_tt01.dxf) · [PDF](planos/disposicion_tt01.pdf) | ![](planos/disposicion_tt01.png) |
| Unilineal, sitio definitivo (250 A, TC de 400 A) | [`unilineal_papelera.dxf`](planos/unilineal_papelera.dxf) · [PDF](planos/unilineal_papelera.pdf) | ![](planos/unilineal_papelera.png) |
| Unilineal, sitio preliminar (100 A, TC de 100 A) | [`unilineal_termopaneles.dxf`](planos/unilineal_termopaneles.dxf) · [PDF](planos/unilineal_termopaneles.pdf) | ![](planos/unilineal_termopaneles.png) |

El multifilar (`01_Multifilar`) se hizo en AutoCAD Electrical: 22 conductores con numeración automática y auditoría eléctrica sin problemas.

## Composición

| Elemento | Implementación |
|---|---|
| Gabinete | Plástico sobrepuesto, tapa transparente, 300 × 400 × 180 mm, IP65; placa de montaje 250 × 290 mm |
| Protección de la alimentación auxiliar | Q1: RCBO 1P+N C10, 30 mA, tipo A |
| Protección de las tomas de tensión | F1–F4: portafusibles 10 × 38 con fusible de 2 A gG |
| Neutro y tierra | Borne seccionable de neutro (XN) y bornes PE |
| Entradas de cables | Prensaestopas M20 (× 2) y M16 |
| TC | Núcleo partido, conectados al medidor con el cable de fábrica (2 m); el TT-01 debe quedar a menos de 2 m de recorrido del interruptor general |
| Conexión al tablero general | RZ1-K 5 × 1,5 mm², tramo ≤ 3 m en tubo, protegido por F1–F4 dentro del TT-01 (IEC 60364-4-43) |
| Fuera del gabinete | Nodo de borde y concentrador: el TT-01 no tiene lado de corriente continua |
| Reserva | 25 % de capacidad de reserva (RIC N° 02, cláusula 6.1.16.3) |

## Puesta en servicio

1. Configurar el medidor en 3P4W y con el SCCT correspondiente al TC (100 o 400 A) **antes de energizar**.
2. Instalar los toroides en los conductores de salida del interruptor general, con la flecha hacia la carga.
3. Verificar la secuencia de fases y la polaridad de los TC con el diagnóstico de cableado (registro 0101) y los ángulos.

Marco normativo: D.S. 8/2019 y pliegos técnicos RIC (SEC Res. Ex. 33.877).
