/**
 * hkl-loader.mjs — Node loader hook para correr engine.ts (Vite) en Node.js puro
 *
 * Stubea imports específicos de Vite que tsx no entiende:
 *   - `*.wasm`        → módulo vacío (los hot-paths WASM no se usan en CLI)
 *   - `*?raw`         → string vacío
 *   - `*?url`         → string vacío
 *   - `*.css`         → módulo vacío (KaTeX CSS no se usa en CLI)
 */
export async function resolve(specifier, context, defaultResolve) {
  // Vite-specific suffixes
  if (
    specifier.endsWith(".wasm") ||
    specifier.endsWith(".css") ||
    specifier.includes("?raw") ||
    specifier.includes("?url") ||
    specifier.includes("?inline")
  ) {
    return {
      url: "data:text/javascript,export default ''",
      format: "module",
      shortCircuit: true,
    };
  }
  // Stubs para módulos DOM-only que el CLI no necesita renderizar
  if (
    specifier.endsWith("./viewer3d") ||
    specifier.endsWith("/viewer3d.ts") ||
    specifier.endsWith("./plotter") ||
    specifier.endsWith("/plotter.ts")
  ) {
    return {
      url:
        "data:text/javascript," +
        encodeURIComponent(
          "export class PlotCommand { constructor(d){this.data=d} }" +
          "export class ViewCommand { constructor(d){this.data=d} }" +
          "export function renderPlot(){ return null; }" +
          "export function renderStructure(){ return null; }"
        ),
      format: "module",
      shortCircuit: true,
    };
  }
  return defaultResolve(specifier, context);
}
