// Prueba mínima del codec v4 fuera de ChirpStack.
// Uso: node canal-a/chirpstack/test_codec.js
// Construye tramas sintéticas con el formato del manual (big endian, FLOAT ABCD)
// y verifica la decodificación y el CRC de los downlinks.

const fs = require("fs");
const path = require("path");
const assert = require("assert");
const vm = require("vm");

const src = fs.readFileSync(path.join(__dirname, "codec_pmc350c_v4.js"), "utf8");
const ctx = {};
vm.createContext(ctx);
vm.runInContext(src, ctx);

function f32(x) {
  const b = Buffer.alloc(4);
  b.writeFloatBE(x);
  return [...b];
}

// Cabecera "dd": año-2000, mes, día, hora, minuto, DI/DO
const cab = [26, 11, 16, 14, 30, 0];

// 0x21 basic: Ia Ib Ic Ua Ub Uc P Q S f FP (P, Q, S en W/var/VA)
const valores = [82.1, 86.4, 111.2, 220.29, 221.5, 223.0, 64000, 25000, 68700, 50.05, 0.93];
const basic = [0x21, ...cab, ...valores.flatMap(f32)];
const r1 = ctx.decodeUplink({ bytes: basic, fPort: 10 });
assert.strictEqual(r1.data.paquete, "basic");
assert.strictEqual(r1.warnings.length, 0, JSON.stringify(r1.warnings));
assert.ok(Math.abs(r1.data.potencia_activa_total - 64) < 1e-3, "potencia en kW");
assert.ok(Math.abs(r1.data.frecuencia - 50.05) < 1e-3, "frecuencia");
console.log("0x21 basic OK:", JSON.stringify(r1.data));

// 0x31 thd: fracción -> %
const thd = [0x31, ...cab, ...[0.0288, 0.03, 0.031, 0.014, 0.015, 0.016].flatMap(f32)];
const r2 = ctx.decodeUplink({ bytes: thd, fPort: 10 });
assert.ok(Math.abs(Object.values(r2.data).find((v) => typeof v === "number" && v > 2.8 && v < 2.9) - 2.88) < 1e-3, "THD en %");
console.log("0x31 thd OK");

// Downlink: leer el registro 0101 (diagnóstico de cableado)
const d = ctx.encodeDownlink({ data: { frame: 1, fc: 3, addr: 101, qty: 1 } });
assert.deepStrictEqual(Array.from(d.bytes.slice(0, 7)), [1, 248, 3, 0, 101, 0, 1]); // Array.from: el codec corre en otro contexto vm
assert.strictEqual(d.bytes.length, 9, "frame + PDU de 6 bytes + CRC");
assert.deepStrictEqual(Array.from(d.bytes.slice(7)), [0x80, 0x7c], "CRC-16 Modbus (verificado aparte)");
console.log("downlink OK:", d.bytes.map((x) => x.toString(16).padStart(2, "0")).join(" "));

console.log("Todas las pruebas pasaron.");
