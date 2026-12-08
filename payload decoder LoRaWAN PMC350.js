// codec_pmc350c_v4.js — ChirpStack v4
// CET PMC-350-C · LoRaWAN Application Protocol v1.1 (manual V1.4, cap. 6)
// Proyecto de título — Cristóbal Paz Avilez — Universidad Mayor
//
// Decodifica los 29 paquetes de la Tabla 6-2 y la respuesta a downlink (0xFF, Tabla 6-35).
// Codifica downlinks Modbus RTU (Unit ID 248, sección 6.5) con CRC.
//
// Formato: big endian. FLOAT = IEEE 754 32 bit (ABCD). Energía = INT32 x 0,01.
// LOG (Max./Min. y Máx. demanda) = UINT32 hora UNIX del medidor + FLOAT (8 bytes).
// Nombres de campo = ESP-01 (InfluxDB). Potencias y demandas en kW / kvar / kVA.
// THD, TDD, HDn y desequilibrios en % (el medidor los entrega como fracción: 0,0288 = 2,88 %,
// verificado con tramas reales del 30-09-2026).
//
// Node-RED: usar `paquete` como tag o measurement. Los campos de 0xA0 llevan
// prefijo `evento_` para no mezclarse con la serie de 1 minuto.

// ---------------------------------------------------------------- configuración
var CFG = {
  TIPO_TENSION: "LN", // registro 6349: 1 = ULN (3P4W, recomendado) · 0 = ULL
  ZONA_MEDIDOR: "Z",  // zona del reloj del medidor: "Z" = UTC · "-03:00" = hora local fija
  DIV_POTENCIA: 1000, // el medidor entrega W/var/VA (Tabla 6-8) -> kW/kvar/kVA (ESP-01 §5)
  FPORT: 10           // registro 6338
};

// Custom Data 1-11 (registros 6900-6910). DEBE coincidir con iPQ Explore -> Custom Data.
// Solo estas 11 ranuras viajan por LoRaWAN (Tabla 5-41, nota 3).
// Tipo: "f" = FLOAT · "p" = FLOAT potencia (W -> kW) · "e" = INT32 x 0,01 (energía)
//       "q" = FLOAT fracción -> % (THD, HDn, TDD, desequilibrio)
var CUSTOM_SLOTS = [
  ["corriente_n", "f"],      // 1  In (Calculated)            [A]
  ["angulo_ia", "f"],        // 2  Ia Angle                   [°]
  ["angulo_ib", "f"],        // 3  Ib Angle                   [°]
  ["angulo_ic", "f"],        // 4  Ic Angle                   [°]
  ["angulo_ub", "f"],        // 5  Ub/Ubc Angle               [°]  (Ua = 0°, referencia)
  ["angulo_uc", "f"],        // 6  Uc/Uca Angle               [°]
  ["hd03_corriente_a", "q"], // 7  Ia HD03
  ["hd03_corriente_b", "q"], // 8  Ib HD03
  ["hd03_corriente_c", "q"], // 9  Ic HD03
  ["hd05_corriente_a", "q"], // 10 Ia HD05
  ["hd07_corriente_a", "q"]  // 11 Ia HD07
];

// ---------------------------------------------------------------- tabla de paquetes
// Tipos de campo: F = FLOAT · P = FLOAT potencia · Q = FLOAT fracción -> % · E = INT32 x0,01
//                 U = UINT16 · L = LOG (ts + FLOAT) · LP = LOG de potencia · LQ = LOG en %
// Cabeceras: dd = A|M D|H Min|DI-DO (6 B) · ds = A|M D|H Min|Seg (6 B)
//            dsm = ds + ms UINT16 (8 B) · none = sin cabecera
var LN = CFG.TIPO_TENSION === "LN";
var U3 = LN ? ["a", "b", "c"] : ["ab", "bc", "ca"];

function fases(prefijo, sufijo, tipo) {
  return [[prefijo + "a" + sufijo, tipo], [prefijo + "b" + sufijo, tipo], [prefijo + "c" + sufijo, tipo]];
}
function tens(prefijo, sufijo, tipo) {
  return [[prefijo + U3[0] + sufijo, tipo], [prefijo + U3[1] + sufijo, tipo], [prefijo + U3[2] + sufijo, tipo]];
}

var P = {};
P[0x10] = { n: "energia_demanda", h: "dd", f: [
  ["energia_activa_imp", "E"], ["energia_activa_exp", "E"],
  ["energia_reactiva_imp", "E"], ["energia_reactiva_exp", "E"], ["energia_aparente", "E"],
  ["demanda_ia", "F"], ["demanda_ib", "F"], ["demanda_ic", "F"],
  ["demanda_kw", "P"], ["demanda_kvar", "P"], ["demanda_kva", "P"]] };
P[0x11] = { n: "energia_fase_total", h: "dd", f: [
  ["energia_activa_tot_a", "E"], ["energia_reactiva_tot_a", "E"], ["energia_aparente_a", "E"],
  ["energia_activa_tot_b", "E"], ["energia_reactiva_tot_b", "E"], ["energia_aparente_b", "E"],
  ["energia_activa_tot_c", "E"], ["energia_reactiva_tot_c", "E"], ["energia_aparente_c", "E"]] };
P[0x12] = { n: "energia_activa_fase", h: "dd", f: [
  ["energia_activa_imp_a", "E"], ["energia_activa_exp_a", "E"], ["energia_activa_neta_a", "E"],
  ["energia_activa_imp_b", "E"], ["energia_activa_exp_b", "E"], ["energia_activa_neta_b", "E"],
  ["energia_activa_imp_c", "E"], ["energia_activa_exp_c", "E"], ["energia_activa_neta_c", "E"]] };
P[0x13] = { n: "energia_reactiva_fase", h: "dd", f: [
  ["energia_reactiva_imp_a", "E"], ["energia_reactiva_exp_a", "E"], ["energia_reactiva_neta_a", "E"],
  ["energia_reactiva_imp_b", "E"], ["energia_reactiva_exp_b", "E"], ["energia_reactiva_neta_b", "E"],
  ["energia_reactiva_imp_c", "E"], ["energia_reactiva_exp_c", "E"], ["energia_reactiva_neta_c", "E"]] };
P[0x14] = { n: "energia_trifasica", h: "dd", f: [
  ["energia_activa_imp", "E"], ["energia_activa_exp", "E"], ["energia_activa_neta", "E"], ["energia_activa_tot", "E"],
  ["energia_reactiva_imp", "E"], ["energia_reactiva_exp", "E"], ["energia_reactiva_neta", "E"], ["energia_reactiva_tot", "E"],
  ["energia_aparente", "E"]] };
P[0x21] = { n: "basic", h: "dd", f: [].concat(
  fases("corriente_", "", "F"), tens("tension_", "", "F"),
  [["potencia_activa_total", "P"], ["potencia_reactiva_total", "P"], ["potencia_aparente_total", "P"],
   ["frecuencia", "F"], ["fp_total", "F"]]) };
P[0x22] = { n: "ir_temperatura", h: "dd", f: [
  ["corriente_residual_ma", "F"], ["temp_tc1", "F"], ["temp_tc2", "F"], ["temp_tc3", "F"], ["temp_tc4", "F"]] };
P[0x23] = { n: "custom", h: "dd", custom: true };
P[0x31] = { n: "thd", h: "dd", f: [].concat(fases("thd_corriente_", "", "Q"), tens("thd_tension_", "", "Q")) };
P[0x32] = { n: "tdd_k_cresta_deseq", h: "dd", f: [].concat(
  fases("tdd_", "", "Q"), fases("factor_k_", "", "F"), fases("factor_cresta_", "", "F"),
  [["deseq_tension", "Q"], ["deseq_corriente", "Q"]]) };
P[0x40] = { n: "demanda_max_mes", h: "none", f: [
  ["demanda_max_ia", "L"], ["demanda_max_ib", "L"], ["demanda_max_ic", "L"],
  ["demanda_max_kw", "LP"], ["demanda_max_kvar", "LP"], ["demanda_max_kva", "LP"]] };
P[0x51] = { n: "max_corriente_tension", h: "none", f: [].concat(fases("corriente_", "_max", "L"), tens("tension_", "_max", "L")) };
P[0x52] = { n: "min_corriente_tension", h: "none", f: [].concat(fases("corriente_", "_min", "L"), tens("tension_", "_min", "L")) };
P[0x53] = { n: "max_potencia_frec_fp", h: "none", f: [
  ["potencia_activa_total_max", "LP"], ["potencia_reactiva_total_max", "LP"], ["potencia_aparente_total_max", "LP"],
  ["frecuencia_max", "L"], ["fp_total_max", "L"]] };
P[0x54] = { n: "min_potencia_frec_fp", h: "none", f: [
  ["potencia_activa_total_min", "LP"], ["potencia_reactiva_total_min", "LP"], ["potencia_aparente_total_min", "LP"],
  ["frecuencia_min", "L"], ["fp_total_min", "L"]] };
P[0x55] = { n: "max_ir_temperatura", h: "none", f: [
  ["corriente_residual_ma_max", "L"], ["temp_tc1_max", "L"], ["temp_tc2_max", "L"], ["temp_tc3_max", "L"], ["temp_tc4_max", "L"]] };
P[0x56] = { n: "min_ir_temperatura", h: "none", f: [
  ["corriente_residual_ma_min", "L"], ["temp_tc1_min", "L"], ["temp_tc2_min", "L"], ["temp_tc3_min", "L"], ["temp_tc4_min", "L"]] };
P[0x61] = { n: "max_thd", h: "none", f: [].concat(fases("thd_corriente_", "_max", "LQ"), tens("thd_tension_", "_max", "LQ")) };
P[0x62] = { n: "min_thd", h: "none", f: [].concat(fases("thd_corriente_", "_min", "LQ"), tens("thd_tension_", "_min", "LQ")) };
P[0x63] = { n: "max_tdd", h: "none", f: fases("tdd_", "_max", "LQ") };
P[0x64] = { n: "min_tdd", h: "none", f: fases("tdd_", "_min", "LQ") };
P[0x65] = { n: "max_k_cresta", h: "none", f: [].concat(fases("factor_k_", "_max", "L"), fases("factor_cresta_", "_max", "L")) };
P[0x66] = { n: "min_k_cresta", h: "none", f: [].concat(fases("factor_k_", "_min", "L"), fases("factor_cresta_", "_min", "L")) };
P[0x70] = { n: "cierre_diario", h: "ds", f: [["energia_activa_imp", "E"], ["energia_reactiva_imp", "E"], ["energia_aparente", "E"]] };
P[0x80] = { n: "cierre_mensual", h: "ds", f: [["energia_activa_imp", "E"], ["energia_reactiva_imp", "E"], ["energia_aparente", "E"]] };
P[0x90] = { n: "estado_io", h: "dsm", f: [
  ["di", "U"], ["do", "U"], ["autodiag_ir", "U"], ["autodiag_temp", "U"],
  ["alarma_ir", "U"], ["aviso_ir", "U"], ["alarma_tc", "U"], ["aviso_tc", "U"],
  ["sobrecorriente", "U"], ["setpoints", "U"]] };
P[0xA0] = { n: "urgente_perdida_fase", h: "dd", f: [
  ["evento_corriente_a", "F"], ["evento_corriente_b", "F"], ["evento_corriente_c", "F"],
  ["evento_tension_ab", "F"], ["evento_tension_bc", "F"], ["evento_tension_ca", "F"]] };

// ---------------------------------------------------------------- utilidades
function u16(b, i) { return (b[i] << 8) | b[i + 1]; }
function u32(b, i) { return ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3]; }
function i32(b, i) { var v = u32(b, i); return v > 0x7fffffff ? v - 0x100000000 : v; }
function f32(b, i) {
  var bits = u32(b, i), sign = bits >>> 31 ? -1 : 1;
  var exp = (bits >>> 23) & 0xff, frac = bits & 0x7fffff;
  if (exp === 0) return sign * frac * Math.pow(2, -149);
  if (exp === 0xff) return frac ? NaN : sign * Infinity;
  return sign * (1 + frac / 8388608) * Math.pow(2, exp - 127);
}
function p2(n) { return ("0" + n).slice(-2); }
function hex(b) { var s = ""; for (var i = 0; i < b.length; i++) s += p2(b[i].toString(16)); return s; }
function r(x, n) { var k = Math.pow(10, n); return Math.round(x * k) / k; }
function crc16(b, n) {
  var crc = 0xffff;
  for (var i = 0; i < n; i++) {
    crc ^= b[i];
    for (var j = 0; j < 8; j++) crc = (crc & 1) ? (crc >>> 1) ^ 0xa001 : crc >>> 1;
  }
  return crc;
}
// Desfase de la zona del medidor en segundos ("Z" -> 0, "-03:00" -> -10800)
function zonaSeg() {
  var z = CFG.ZONA_MEDIDOR;
  if (z === "Z") return 0;
  var s = z.charAt(0) === "-" ? -1 : 1;
  return s * (parseInt(z.substr(1, 2), 10) * 3600 + parseInt(z.substr(4, 2), 10) * 60);
}
// El medidor no maneja zona: su hora UNIX es la hora de pared tratada como UTC.
function isoMedidor(unixPared) {
  var d = new Date(unixPared * 1000);
  return d.getUTCFullYear() + "-" + p2(d.getUTCMonth() + 1) + "-" + p2(d.getUTCDate()) + "T" +
    p2(d.getUTCHours()) + ":" + p2(d.getUTCMinutes()) + ":" + p2(d.getUTCSeconds()) + CFG.ZONA_MEDIDOR;
}

function cabecera(b, tipo, out, warnings) {
  if (tipo === "none") return 1;
  if (b.length < 7) { warnings.push("trama sin cabecera completa"); return b.length; }
  var anio = 2000 + b[1], mes = b[2], dia = b[3], hora = b[4], min = b[5];
  var seg = tipo === "dd" ? 0 : b[6];
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31 || hora > 23 || min > 59 || seg > 59) {
    warnings.push("hora de cabecera inválida");
  }
  var pared = Date.UTC(anio, mes - 1, dia, hora, min, seg) / 1000;
  out.meter_time = isoMedidor(pared);
  out.meter_time_unix = pared - zonaSeg();
  if (tipo === "dd") { out.di_do = b[6]; return 7; }
  if (tipo === "dsm") {
    if (b.length < 9) { warnings.push("falta campo ms"); return b.length; }
    out.meter_ms = u16(b, 7);
    return 9;
  }
  return 7;
}

// ---------------------------------------------------------------- respuesta a downlink (0xFF)
function respuestaDownlink(b, out, warnings) {
  out.paquete = "respuesta_downlink";
  if (b.length < 2) { warnings.push("respuesta sin número de trama"); return; }
  out.frame_number = b[1];
  var m = b.slice(2);
  out.modbus_hex = hex(m);
  if (m.length < 5) { warnings.push("respuesta Modbus demasiado corta"); return; }
  out.unit_id = m[0];
  var fc = m[1];
  out.funcion = fc;
  var largo;
  if (fc & 0x80) {
    out.excepcion_modbus = m[2]; // 1 función, 2 dirección, 3 valor inválido
    largo = 3;
  } else if (fc === 0x03 || fc === 0x04) {
    var bc = m[2];
    largo = 3 + bc;
    if (m.length < largo + 2) { warnings.push("faltan bytes de datos o CRC"); return; }
    var regs = [];
    for (var k = 0; k < bc / 2; k++) regs.push(u16(m, 3 + 2 * k));
    out.registros = regs;
    if (bc % 4 === 0) {
      var fl = [];
      for (var q = 0; q < bc / 4; q++) fl.push(r(f32(m, 3 + 4 * q), 4));
      out.como_float = fl;
    }
  } else if (fc === 0x06 || fc === 0x10) {
    largo = 6;
    out.direccion = u16(m, 2);
    out[fc === 0x06 ? "valor" : "cantidad"] = u16(m, 4);
  } else {
    warnings.push("función Modbus no interpretada");
    return;
  }
  if (m.length >= largo + 2) {
    out.crc_ok = crc16(m, largo) === (m[largo] | (m[largo + 1] << 8));
    if (!out.crc_ok) warnings.push("CRC Modbus incorrecto");
  }
}

// ---------------------------------------------------------------- uplink
function decodeUplink(input) {
  var b = input.bytes, out = {}, warnings = [];
  if (!b || b.length === 0) return { data: {}, warnings: ["payload vacío"] };
  if (input.fPort !== undefined && input.fPort !== CFG.FPORT) warnings.push("FPort " + input.fPort + " distinto de " + CFG.FPORT);
  out.frame_type = "0x" + p2(b[0].toString(16));
  out.payload_len = b.length;

  if (b[0] === 0xff) { respuestaDownlink(b, out, warnings); return { data: out, warnings: warnings }; }

  var def = P[b[0]];
  if (!def) {
    out.raw_hex = hex(b);
    return { data: out, warnings: ["clasificación no reconocida"] };
  }
  out.paquete = def.n;
  var off = cabecera(b, def.h, out, warnings);
  var campos = def.custom
    ? CUSTOM_SLOTS.map(function (s) { return [s[0], ({ e: "E", p: "P", q: "Q" })[s[1]] || "F"]; })
    : def.f;

  for (var i = 0; i < campos.length; i++) {
    var nombre = campos[i][0], t = campos[i][1];
    var tam = t.charAt(0) === "L" ? 8 : (t === "U" ? 2 : 4);
    if (off + tam > b.length) { warnings.push("trama corta: falta " + nombre); break; }
    if (t === "F") out[nombre] = r(f32(b, off), 4);
    else if (t === "P") out[nombre] = r(f32(b, off) / CFG.DIV_POTENCIA, 4);
    else if (t === "Q") out[nombre] = r(f32(b, off) * 100, 3);
    else if (t === "E") out[nombre] = r(i32(b, off) * 0.01, 2);
    else if (t === "U") out[nombre] = u16(b, off);
    else {
      var v = f32(b, off + 4);
      out[nombre] = t === "LP" ? r(v / CFG.DIV_POTENCIA, 4) : (t === "LQ" ? r(v * 100, 3) : r(v, 4));
      out[nombre + "_ts"] = isoMedidor(u32(b, off));
    }
    off += tam;
  }
  if (off < b.length) warnings.push((b.length - off) + " bytes sobrantes: revisar CUSTOM_SLOTS o firmware");

  if (b[0] === 0x90) {
    var sp = [];
    for (var j = 0; j < 10; j++) if (out.setpoints & (1 << j)) sp.push(j + 1);
    out.setpoints_activos = sp;
    out.sobrecorriente_alarma = (out.sobrecorriente & 1) === 1;
    out.sobrecorriente_aviso = (out.sobrecorriente & 2) === 2;
  }
  return { data: out, warnings: warnings };
}

// ---------------------------------------------------------------- downlink
// Ejemplos para "Enqueue" en ChirpStack (FPort 10):
//   {"frame": 1, "fc": 3,  "addr": 101,  "qty": 1}        leer diagnóstico de cableado 0101
//   {"frame": 2, "fc": 16, "addr": 6352, "values": [15]}  intervalo de energía = 15 min
//   {"frame": 3, "fc": 6,  "addr": 6354, "value": 1}      intervalo de calidad = 1 min
//   {"frame": 4, "sincronizar_hora": true}                escribe la hora UNIX en 60004
//     (con ZONA_MEDIDOR = "Z" deja el medidor en UTC; con "-03:00", en hora local fija)
// Límites (sección 6.5): petición < 50 bytes; respuesta <= 50 bytes -> leer máx. 22 registros.
function encodeDownlink(input) {
  var d = input.data || {}, errors = [];
  var frame = (d.frame === undefined ? 0 : d.frame) & 0xff;
  var fc = d.fc, addr = d.addr, pdu;

  if (d.sincronizar_hora) {
    var t = Math.floor(Date.now() / 1000) + zonaSeg();
    fc = 0x10; addr = 60004;
    d.values = [(t >>> 16) & 0xffff, t & 0xffff];
  }
  if (addr === undefined || addr < 0 || addr > 0xffff) errors.push("addr fuera de rango");

  if (fc === 3 || fc === 4) {
    var qty = d.qty || 1;
    if (qty < 1 || qty > 22) errors.push("qty entre 1 y 22 (respuesta máx. 50 bytes)");
    pdu = [248, fc, addr >> 8, addr & 0xff, qty >> 8, qty & 0xff];
  } else if (fc === 6) {
    var v = d.value & 0xffff;
    pdu = [248, 6, addr >> 8, addr & 0xff, v >> 8, v & 0xff];
  } else if (fc === 16) {
    var vals = d.values || [];
    if (vals.length < 1 || vals.length > 20) errors.push("values: entre 1 y 20 registros (petición < 50 bytes)");
    pdu = [248, 16, addr >> 8, addr & 0xff, vals.length >> 8, vals.length & 0xff, vals.length * 2];
    for (var i = 0; i < vals.length; i++) pdu.push((vals[i] >> 8) & 0xff, vals[i] & 0xff);
  } else {
    errors.push("fc debe ser 3, 4, 6 o 16");
  }
  if (errors.length) return { errors: errors };
  var c = crc16(pdu, pdu.length);
  pdu.push(c & 0xff, c >> 8);
  return { bytes: [frame].concat(pdu) };
}