/**
 * hkl-bootstrap.mjs — Registra los loaders necesarios y luego ejecuta hkl.mjs
 *   1. tsx (TypeScript en Node) — usa su propia API register()
 *   2. hkl-loader.mjs (stubs Vite) — encadenado con node:module register
 */
import { register as tsxRegister } from "tsx/esm/api";
import { register as nodeRegister } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));

// 1) tsx primero — usa su propia API para no chocar con node:module register
tsxRegister();
// 2) Luego nuestro loader que stubea Vite-specific imports
nodeRegister("./hkl-loader.mjs", pathToFileURL(resolve(here, "./") + "/"));
