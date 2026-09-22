#!/usr/bin/env node
// ===========================================================================
// hkl.mjs — Hekatan Lab CLI
// ===========================================================================
// Uso:
//   node hkl.mjs script.m [--mode=matlab|hekatan-lab]
//   node hkl.mjs script.m --matlab          (alias --mode=matlab)
//   node hkl.mjs -e "expr"                  (one-liner)
//
// Ejemplos:
//   node hkl.mjs ../Matlab/shear_wall_q4.m --matlab
//   node hkl.mjs -e "A = [1,2;3,4]; disp(det(A))"
//
// Requiere: el engine de Hekatan Lab — se carga via tsx. Si no tienes tsx:
//   npm install -g tsx
//   tsx hkl.mjs script.m
// O usar:
//   npx tsx hkl.mjs script.m
// ===========================================================================

import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { resolve, basename, join, dirname } from "node:path";
import { performance } from "node:perf_hooks";

// ── Argumentos ─────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
let scriptPath = null;
let inlineExpr = null;
let mode = "matlab"; // CLI default = MATLAB (texto plano)
let verbose = false;
let loadDirs = []; // carpetas a auto-cargar (todas las .m antes del script)

for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "-h" || a === "--help") {
    printHelp(); process.exit(0);
  } else if (a === "-e" || a === "--eval") {
    inlineExpr = args[++i];
  } else if (a === "--matlab") {
    mode = "matlab";
  } else if (a === "--hekatan-lab" || a === "--hk") {
    mode = "hekatan-lab";
  } else if (a.startsWith("--mode=")) {
    mode = a.split("=")[1];
  } else if (a === "-v" || a === "--verbose") {
    verbose = true;
  } else if (a === "--no-jit") {
    globalThis.__hekatanDisableJit = true;
  } else if (a === "-l" || a === "--load") {
    loadDirs.push(args[++i]);
  } else if (a === "--fn-debug") {
    globalThis.__hekatanFnDebug = true;
  } else if (!a.startsWith("-")) {
    scriptPath = a;
  } else {
    console.error(`Argumento desconocido: ${a}`);
    printHelp(); process.exit(1);
  }
}

function printHelp() {
  console.log(`
Hekatan Lab CLI — runner de scripts MATLAB-like en Node.js

Uso:
  node hkl.mjs script.m [opciones]
  node hkl.mjs -e "expresion" [opciones]

Opciones:
  -e, --eval EXPR     Evaluar una expresión inline en lugar de un archivo
  --matlab            Modo MATLAB estricto (default — output texto plano)
  --hekatan-lab       Modo Hekatan Lab (output con info de variables)
  --mode=MODE         Forma alternativa: --mode=matlab|hekatan-lab
  -v, --verbose       Imprimir detalles de inicialización
  -h, --help          Mostrar esta ayuda

Ejemplos:
  node hkl.mjs ../Matlab/shear_wall_q4.m
  node hkl.mjs -e "A = [1,2;3,4]; disp(inv(A))"
  node hkl.mjs simple.m --hekatan-lab
`);
}

if (!scriptPath && !inlineExpr) {
  console.error("Falta el script .m o la expresión -e. Usa -h para ayuda.");
  process.exit(1);
}

// ── Cargar el código fuente ─────────────────────────────────────────────────
let code;
let codeOrigin;
if (scriptPath) {
  const full = resolve(scriptPath);
  if (!existsSync(full)) {
    console.error(`No existe el archivo: ${full}`);
    process.exit(1);
  }
  code = readFileSync(full, "utf8");
  codeOrigin = full;
} else {
  code = inlineExpr;
  codeOrigin = "(inline)";
}

if (verbose) {
  console.log(`[hkl] Modo: ${mode}`);
  console.log(`[hkl] Script: ${codeOrigin}`);
  console.log(`[hkl] Tamaño: ${code.length} chars, ${code.split("\n").length} líneas`);
}

// ── --load: prefijar contenido de archivos .m de las carpetas indicadas ──
// Útil para cargar una librería de funciones reutilizables (ej. lib/q4_*.m)
// en lugar de depender de addpath (que el engine no soporta autoload).
for (const dir of loadDirs) {
  const fullDir = resolve(dir);
  if (!existsSync(fullDir) || !statSync(fullDir).isDirectory()) {
    console.error(`[hkl] --load: directorio no existe: ${fullDir}`);
    continue;
  }
  const files = readdirSync(fullDir).filter(f => f.endsWith(".m")).sort();
  let prefix = `% ── Auto-cargado por hkl --load ${dir} ──\n`;
  for (const f of files) {
    const full = join(fullDir, f);
    const txt = readFileSync(full, "utf8");
    prefix += `% --- ${f} ---\n${txt}\n`;
  }
  code = prefix + "\n" + code;
  if (verbose) console.error(`[hkl] Cargados ${files.length} archivos .m de ${dir}`);
}

// ── Soporte de --no-jit para diagnóstico ───────────────────────────────────
if (args.includes("--no-jit")) {
  globalThis.__hekatanDisableJit = true;
  if (verbose) console.error("[hkl] JIT statement-level deshabilitado");
}

// ── Polyfills mínimos para Node.js (engine.ts asume browser) ───────────────
// Algunos archivos del engine usan window/document/fetch. Stubeamos lo mínimo.
if (typeof globalThis.window === "undefined") globalThis.window = globalThis;
if (typeof globalThis.document === "undefined") {
  globalThis.document = {
    createElement: () => ({ style: {}, appendChild() {}, addEventListener() {} }),
    body: { appendChild() {} },
    head: { appendChild() {} },
  };
}
if (typeof globalThis.localStorage === "undefined") {
  const _store = new Map();
  globalThis.localStorage = {
    getItem: k => _store.get(k) ?? null,
    setItem: (k, v) => _store.set(k, String(v)),
    removeItem: k => _store.delete(k),
    clear: () => _store.clear(),
  };
}

// ── Cargar el engine ────────────────────────────────────────────────────────
let createEngine;
try {
  // El engine.ts está en ./src/engine.ts. Como este es un .mjs runtime,
  // requerimos que se ejecute con tsx para que entienda TypeScript.
  const mod = await import("./src/engine.ts");
  createEngine = mod.createEngine;
} catch (err) {
  console.error("No se pudo cargar el engine. Necesitas ejecutar con tsx:");
  console.error("  npx tsx hkl.mjs " + (scriptPath || `-e "${inlineExpr}"`));
  console.error("\nDetalle del error:");
  console.error(err?.message || err);
  process.exit(1);
}

// ── Ejecutar ───────────────────────────────────────────────────────────────
const t0 = performance.now();
const engine = createEngine();
if (mode === "matlab") engine.setMode("matlab");

let results;
try {
  results = await engine.evaluate(code);
} catch (err) {
  console.error(`Error de evaluación: ${err?.message || err}`);
  process.exit(1);
}

const dt = performance.now() - t0;

// ── Imprimir resultados ────────────────────────────────────────────────────
let exitCode = 0;
if (verbose) {
  console.error(`[hkl] ${results.length} results to render`);
  for (const r of results) {
    const valStr = r.value === undefined ? "<undef>" : JSON.stringify(r.value).substring(0, 40);
    console.error(`[hkl] line=${r.line} type=${r.type} value=${valStr} fmt=${(r.formatted||'').substring(0,30)}`);
  }
}
for (const r of results) {
  switch (r.type) {
    case "blank":
    case "comment":
    case "separator":
    case "funcdef":
      // En modo MATLAB no se muestran (igual que MATLAB local).
      // En modo Hekatan Lab los mostramos como info.
      if (mode === "hekatan-lab" && r.formatted) {
        console.log(`%% ${r.formatted}`);
      }
      break;
    case "assign":
      if (r.formatted === undefined) break; // suprimido con ;
      if (mode === "matlab") {
        console.log(`${r.varName} =\n\n  ${formatScalar(r.formatted)}\n`);
      } else {
        console.log(`${r.varName} = ${formatScalar(r.formatted)}`);
      }
      break;
    case "expr":
      if (r.formatted === undefined) break;
      if (mode === "matlab") {
        console.log(`ans =\n\n  ${formatScalar(r.formatted)}\n`);
      } else {
        console.log(formatScalar(r.formatted));
      }
      break;
    case "disp":
      console.log(formatValue(r.value));
      break;
    case "printf":
      // printf/fprintf escriben sin newline final (su contenido ya tiene \n si lo incluyó)
      process.stdout.write(String(r.value ?? ""));
      break;
    case "plot":
      // En CLI no renderizamos plots, solo notificamos
      console.log(`[hkl] (plot omitido — corre la app web para ver gráficos)`);
      break;
    case "error":
      console.error(`Error línea ${r.line}: ${r.error}`);
      exitCode = 1;
      break;
  }
}

if (verbose) {
  console.log(`\n[hkl] Tiempo total: ${dt.toFixed(1)} ms`);
}

process.exit(exitCode);

// ── Helpers de formato ─────────────────────────────────────────────────────
function formatScalar(s) {
  // Si vino ya formateado (string), normalizar saltos
  if (typeof s === "string") return s.replace(/\n/g, "\n  ");
  return String(s);
}
function formatValue(v) {
  if (v === undefined || v === null) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  if (Array.isArray(v)) return "[" + v.map(formatValue).join(", ") + "]";
  if (v && typeof v.toArray === "function") return formatValue(v.toArray());
  return String(v);
}
