// ── HékatanLab Plotter — Three.js + Canvas (awatif-ui style) ──
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export interface PlotData {
  type: 'line' | 'scatter' | 'bar' | 'stem' | 'hist' | 'line3d' | 'surf';
  x: number[];
  y: number[];
  z?: number[];           // for 3D
  zGrid?: number[][];     // for surf
  xGrid?: number[];       // for surf
  yGrid?: number[];       // for surf
  title?: string;
  xlabel?: string;
  ylabel?: string;
  zlabel?: string;
  color?: string;
  lineWidth?: number;
}

const COLORS = [0x4fc3f7, 0xff7043, 0x66bb6a, 0xab47bc, 0xffa726, 0xef5350, 0x26c6da, 0xec407a];
const COLORS_LIGHT = [0x1976d2, 0xe64a19, 0x2e7d32, 0x7b1fa2, 0xf57c00, 0xc62828, 0x00838f, 0xad1457];

// ── MATLAB TeX-style interpreter (defaults to 'tex' for title/xlabel/ylabel) ──
// Convierte `\sigma_{xx}`, `\tau_{xy}`, `_{ij}`, `^{2}` a Unicode/subíndices.
// Implementación mínima: cubre los símbolos griegos y subíndices/superíndices
// más comunes en mecánica. Si falta alguno, el texto literal queda visible
// (igual que MATLAB cuando interpreter='none').
const TEX_GREEK: Record<string, string> = {
  '\\alpha': 'α', '\\beta': 'β', '\\gamma': 'γ', '\\delta': 'δ',
  '\\epsilon': 'ε', '\\zeta': 'ζ', '\\eta': 'η', '\\theta': 'θ',
  '\\iota': 'ι', '\\kappa': 'κ', '\\lambda': 'λ', '\\mu': 'μ',
  '\\nu': 'ν', '\\xi': 'ξ', '\\omicron': 'ο', '\\pi': 'π',
  '\\rho': 'ρ', '\\sigma': 'σ', '\\tau': 'τ', '\\upsilon': 'υ',
  '\\phi': 'φ', '\\chi': 'χ', '\\psi': 'ψ', '\\omega': 'ω',
  '\\Gamma': 'Γ', '\\Delta': 'Δ', '\\Theta': 'Θ', '\\Lambda': 'Λ',
  '\\Xi': 'Ξ', '\\Pi': 'Π', '\\Sigma': 'Σ', '\\Upsilon': 'Υ',
  '\\Phi': 'Φ', '\\Psi': 'Ψ', '\\Omega': 'Ω',
  '\\infty': '∞', '\\partial': '∂', '\\nabla': '∇',
  '\\pm': '±', '\\times': '×', '\\cdot': '·', '\\degree': '°',
  '\\leq': '≤', '\\geq': '≥', '\\neq': '≠', '\\approx': '≈',
};
const TEX_SUBS: Record<string, string> = {
  '0':'₀','1':'₁','2':'₂','3':'₃','4':'₄','5':'₅','6':'₆','7':'₇','8':'₈','9':'₉',
  'a':'ₐ','e':'ₑ','h':'ₕ','i':'ᵢ','j':'ⱼ','k':'ₖ','l':'ₗ','m':'ₘ','n':'ₙ',
  'o':'ₒ','p':'ₚ','r':'ᵣ','s':'ₛ','t':'ₜ','u':'ᵤ','v':'ᵥ','x':'ₓ','y':'ᵧ',
  // Uppercase: Unicode no tiene subíndice estándar para A-Z; usamos la
  // versión minúscula cuando existe (más legible que el char literal).
  'A':'ₐ','E':'ₑ','H':'ₕ','I':'ᵢ','J':'ⱼ','K':'ₖ','L':'ₗ','M':'ₘ','N':'ₙ',
  'O':'ₒ','P':'ₚ','R':'ᵣ','S':'ₛ','T':'ₜ','U':'ᵤ','V':'ᵥ','X':'ₓ','Y':'ᵧ',
  '+':'₊','-':'₋','=':'₌','(':'₍',')':'₎',
};
const TEX_SUPS: Record<string, string> = {
  '0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹',
  'a':'ᵃ','b':'ᵇ','c':'ᶜ','d':'ᵈ','e':'ᵉ','f':'ᶠ','g':'ᵍ','h':'ʰ','i':'ⁱ',
  'j':'ʲ','k':'ᵏ','l':'ˡ','m':'ᵐ','n':'ⁿ','o':'ᵒ','p':'ᵖ','r':'ʳ','s':'ˢ',
  't':'ᵗ','u':'ᵘ','v':'ᵛ','w':'ʷ','x':'ˣ','y':'ʸ','z':'ᶻ',
  '+':'⁺','-':'⁻','=':'⁼','(':'⁽',')':'⁾',
};
function texMap(s: string, map: Record<string,string>): string {
  let out = '';
  for (const ch of s) out += map[ch] ?? ch;
  return out;
}
export function renderTeX(s: string | undefined): string {
  if (!s) return '';
  let out = s;
  // 1. Comandos griegos/símbolos
  for (const [k, v] of Object.entries(TEX_GREEK)) {
    out = out.split(k).join(v);
  }
  // 2. Subíndice con llaves: _{xx}
  out = out.replace(/_\{([^}]*)\}/g, (_m, g) => texMap(g, TEX_SUBS));
  // 3. Subíndice de un carácter: _x
  out = out.replace(/_([A-Za-z0-9])/g, (_m, c) => texMap(c, TEX_SUBS));
  // 4. Superíndice con llaves: ^{2}
  out = out.replace(/\^\{([^}]*)\}/g, (_m, g) => texMap(g, TEX_SUPS));
  // 5. Superíndice de un carácter: ^2
  out = out.replace(/\^([A-Za-z0-9])/g, (_m, c) => texMap(c, TEX_SUPS));
  return out;
}

// ── SAP2000 contour colormap — replica EXACTA del "Display Deformed Shape →
// Contours" de SAP2000/CSiBridge/ETABS. 14 stops:
//   min(t=0)=magenta → rosa → rojo → naranja → amarillo → verde → cian → azul oscuro(t=1)
// Portado desde hekatan-struct/hekatan-ui/src/color-map/getColorMap.ts
const SAP2000_PALETTE: [number, number, number, number][] = [
  [0.000, 255,   0, 255],  // magenta (min)
  [0.077, 255,   0, 180],  // rosa
  [0.154, 255,   0,   0],  // rojo
  [0.231, 255,  80,   0],  // rojo-naranja
  [0.308, 255, 140,   0],  // naranja
  [0.385, 255, 190,   0],  // amarillo-naranja
  [0.462, 255, 255,   0],  // amarillo
  [0.538, 180, 255,   0],  // amarillo-verde
  [0.615,   0, 255,   0],  // verde
  [0.692,   0, 255, 180],  // verde-cian
  [0.769,   0, 255, 255],  // cian
  [0.846,   0, 180, 255],  // cian-azul
  [0.923,   0,   0, 255],  // azul
  [1.000,   0,   0, 180],  // azul oscuro (max)
];

/** Lookup en la paleta SAP2000 interpolando linealmente entre stops. Devuelve [0..1, 0..1, 0..1]. */
function sap2000Color(t: number): [number, number, number] {
  t = Math.max(0, Math.min(1, t));
  for (let i = 0; i < SAP2000_PALETTE.length - 1; i++) {
    const [t0, r0, g0, b0] = SAP2000_PALETTE[i];
    const [t1, r1, g1, b1] = SAP2000_PALETTE[i + 1];
    if (t <= t1) {
      const f = (t - t0) / (t1 - t0);
      return [
        (r0 + (r1 - r0) * f) / 255,
        (g0 + (g1 - g0) * f) / 255,
        (b0 + (b1 - b0) * f) / 255
      ];
    }
  }
  const last = SAP2000_PALETTE[SAP2000_PALETTE.length - 1];
  return [last[1] / 255, last[2] / 255, last[3] / 255];
}

function isLightTheme(): boolean { return document.body.classList.contains('light'); }
function getBg(): number { return isLightTheme() ? 0xf0f0f0 : 0x111118; }
function getBgHex(): string { return isLightTheme() ? '#f0f0f0' : '#111118'; }
function getTextColor(alpha = 0.6): string { return isLightTheme() ? `rgba(0,0,0,${alpha})` : `rgba(255,255,255,${alpha})`; }
function getGridColor(): string { return isLightTheme() ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)'; }
function getBorderColor(): string { return isLightTheme() ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.2)'; }
function getPlotColor(idx = 0): string {
  const c = isLightTheme() ? COLORS_LIGHT : COLORS;
  const hex = c[idx % c.length].toString(16).padStart(6, '0');
  return '#' + hex;
}

// ── Main render function ──
export function renderPlot(data: PlotData, width = 560, height = 400): HTMLDivElement {
  const is3D = data.type === 'line3d' || data.type === 'surf';

  if (!is3D) {
    // 2D plots use Canvas (cleaner for charts)
    const wrapper = document.createElement('div');
    wrapper.style.margin = '8px auto';
    const canvas = render2DCanvas(data, width, height);
    wrapper.appendChild(canvas);
    return wrapper;
  }

  // 3D plots use Three.js with orbit controls (awatif-ui style)
  return render3DScene(data, width, height);
}

// ══════════════════════════════════════════
// 3D Plots — Three.js with orbit controls
// ══════════════════════════════════════════

function render3DScene(data: PlotData, W: number, H: number): HTMLDivElement {
  // Z-up (engineering convention, like awatif) — MUST be set BEFORE creating
  // the camera and OrbitControls so the initial up vector is (0,0,1).
  // Otherwise Three.js defaults to Y-up and the Y/Z axes appear swapped.
  THREE.Object3D.DEFAULT_UP = new THREE.Vector3(0, 0, 1);

  const container = document.createElement('div');
  container.style.width = W + 'px';
  container.style.height = H + 'px';
  container.style.margin = '8px auto';
  container.style.borderRadius = '6px';
  container.style.overflow = 'hidden';
  container.style.position = 'relative';

  // Scene
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(getBg());

  // Camera (inherits DEFAULT_UP = (0,0,1))
  const camera = new THREE.PerspectiveCamera(50, W / H, 0.1, 1000);
  camera.up.set(0, 0, 1);

  // Renderer
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(W, H);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.appendChild(renderer.domElement);

  // Controls (read camera.up at construction — must already be Z-up)
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.1;

  // Build geometry
  let bounds: { min: THREE.Vector3; max: THREE.Vector3 };

  if (data.type === 'surf') {
    bounds = addSurf(scene, data);
  } else {
    bounds = addLine3D(scene, data);
  }

  // Grid and axes
  const center = new THREE.Vector3().addVectors(bounds.min, bounds.max).multiplyScalar(0.5);
  const size = new THREE.Vector3().subVectors(bounds.max, bounds.min);
  const gridSize = Math.max(size.x, size.y, size.z) * 1.5 || 10;

  addGrid(scene, gridSize, center);
  addAxes(scene, gridSize * 0.4, center);

  // Camera position: detectar si el surf es "plano" (typical FEM displacement
  // field — el rango Z es mucho menor que el rango X/Y). En ese caso, usar
  // vista top-down (igual a MATLAB `view(2)` automatico) — el usuario ve un
  // contorno 2D limpio. Sino, usar perspectiva 3D estandar.
  const dist = gridSize * 1.8;
  const xyExtent = Math.max(size.x, size.y);
  const zExtent = size.z;
  const isFlat = xyExtent > 0 && zExtent / xyExtent < 0.1;
  if (isFlat) {
    // Vista top-down (mirando hacia abajo desde +Z) — Y vertical en pantalla.
    camera.position.set(center.x, center.y, center.z + dist * 1.2);
    camera.up.set(0, 1, 0);            // Y arriba en la vista
  } else {
    // Vista 3D perspectiva con Z-up
    camera.position.set(center.x + dist * 0.7, center.y - dist * 0.7, center.z + dist * 0.5);
    camera.up.set(0, 0, 1);
  }
  controls.target.copy(center);
  controls.update();

  // Title
  if (data.title) {
    const titleDiv = document.createElement('div');
    titleDiv.textContent = renderTeX(data.title);
    const titleColor = isLightTheme() ? 'rgba(0,0,0,0.85)' : 'rgba(255,255,255,0.85)';
    titleDiv.style.cssText = `position:absolute;top:8px;left:0;right:0;text-align:center;color:${titleColor};font:bold 13px sans-serif;pointer-events:none;`;
    container.appendChild(titleDiv);
  }

  // Animation loop
  let animId = 0;
  const animate = () => {
    animId = requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
  };
  animate();

  // Cleanup when removed from DOM
  const observer = new MutationObserver(() => {
    if (!document.contains(container)) {
      cancelAnimationFrame(animId);
      renderer.dispose();
      controls.dispose();
      observer.disconnect();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });

  return container;
}

function addLine3D(scene: THREE.Scene, data: PlotData): { min: THREE.Vector3; max: THREE.Vector3 } {
  const { x, y, z } = data;
  if (!x.length || !y.length || !z?.length) return { min: new THREE.Vector3(), max: new THREE.Vector3() };

  const points: THREE.Vector3[] = [];
  const min = new THREE.Vector3(Infinity, Infinity, Infinity);
  const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);

  for (let i = 0; i < x.length; i++) {
    const p = new THREE.Vector3(x[i], y[i], z[i]);
    points.push(p);
    min.min(p);
    max.max(p);
  }

  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const material = new THREE.LineBasicMaterial({ color: data.color ? new THREE.Color(data.color) : COLORS[0] });
  scene.add(new THREE.Line(geometry, material));

  return { min, max };
}

function addSurf(scene: THREE.Scene, data: PlotData): { min: THREE.Vector3; max: THREE.Vector3 } {
  const { xGrid, yGrid, zGrid } = data;
  if (!xGrid || !yGrid || !zGrid) return { min: new THREE.Vector3(), max: new THREE.Vector3() };

  const nx = xGrid.length, ny = yGrid.length;
  const min = new THREE.Vector3(Infinity, Infinity, Infinity);
  const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);

  // Find Z range for coloring
  let zMin = Infinity, zMax = -Infinity;
  for (const row of zGrid) for (const v of row) {
    if (v < zMin) zMin = v;
    if (v > zMax) zMax = v;
  }
  if (zMin === zMax) { zMin -= 1; zMax += 1; }

  // Build mesh geometry (quads → triangles)
  const vertices: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const z = zGrid[i]?.[j] ?? 0;
      vertices.push(xGrid[i], yGrid[j], z);
      min.min(new THREE.Vector3(xGrid[i], yGrid[j], z));
      max.max(new THREE.Vector3(xGrid[i], yGrid[j], z));

      // Color by Z height — paleta SAP2000 (igual a Hekatan Struct shellResults)
      // Convencion SAP2000: t=0 (MIN) = magenta; t=1 (MAX) = azul oscuro.
      const t = (z - zMin) / (zMax - zMin);
      const [r, g, b] = sap2000Color(t);
      colors.push(r, g, b);
    }
  }

  for (let i = 0; i < nx - 1; i++) {
    for (let j = 0; j < ny - 1; j++) {
      const a = i * ny + j;
      const b = a + 1;
      const c = (i + 1) * ny + j;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Solid mesh with vertex colors
  const mat = new THREE.MeshPhongMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    shininess: 30,
    transparent: true,
    opacity: 0.85,
  });
  scene.add(new THREE.Mesh(geo, mat));

  // Wireframe overlay
  const wireMat = new THREE.LineBasicMaterial({ color: 0xffffff, opacity: 0.15, transparent: true });
  scene.add(new THREE.LineSegments(new THREE.WireframeGeometry(geo), wireMat));

  // Lighting for Phong
  scene.add(new THREE.AmbientLight(0x404040, 2));
  const dirLight = new THREE.DirectionalLight(0xffffff, 1.5);
  dirLight.position.set(5, -5, 10);
  scene.add(dirLight);
  const dirLight2 = new THREE.DirectionalLight(0xffffff, 0.5);
  dirLight2.position.set(-5, 5, -5);
  scene.add(dirLight2);

  return { min, max };
}

function addGrid(scene: THREE.Scene, size: number, center: THREE.Vector3) {
  const divisions = 10;
  const gc1 = isLightTheme() ? 0xbbbbcc : 0x333344;
  const gc2 = isLightTheme() ? 0xccccdd : 0x222233;
  const grid = new THREE.GridHelper(size, divisions, gc1, gc2);
  grid.rotation.x = Math.PI / 2; // Z-up
  grid.position.set(center.x, center.y, center.z - (center.z > 0 ? center.z : 0));
  scene.add(grid);
}

function addAxes(scene: THREE.Scene, length: number, center: THREE.Vector3) {
  const origin = new THREE.Vector3(
    center.x - length * 0.5,
    center.y - length * 0.5,
    center.z - length * 0.5
  );

  // X axis (red)
  const xDir = new THREE.Vector3(1, 0, 0);
  scene.add(new THREE.ArrowHelper(xDir, origin, length, 0xff4444, length * 0.08, length * 0.04));

  // Y axis (green)
  const yDir = new THREE.Vector3(0, 1, 0);
  scene.add(new THREE.ArrowHelper(yDir, origin, length, 0x44ff44, length * 0.08, length * 0.04));

  // Z axis (blue)
  const zDir = new THREE.Vector3(0, 0, 1);
  scene.add(new THREE.ArrowHelper(zDir, origin, length, 0x4488ff, length * 0.08, length * 0.04));
}

// ══════════════════════════════════════════
// 2D Plots — Canvas (clean charts)
// ══════════════════════════════════════════

function render2DCanvas(data: PlotData, W: number, H: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  canvas.style.borderRadius = '6px';
  canvas.style.display = 'block';
  canvas.style.margin = '0 auto';

  const ctx = canvas.getContext('2d')!;
  const pad = { top: 40, right: 30, bottom: 55, left: 70 };
  const pw = W - pad.left - pad.right;
  const ph = H - pad.top - pad.bottom;

  const { x, y } = data;
  if (!x.length || !y.length) return canvas;

  let xMin = Math.min(...x), xMax = Math.max(...x);
  let yMin = Math.min(...y), yMax = Math.max(...y);
  if (xMin === xMax) { xMin -= 1; xMax += 1; }
  if (yMin === yMax) { yMin -= 1; yMax += 1; }

  const yPad = (yMax - yMin) * 0.05;
  yMin -= yPad; yMax += yPad;

  const toX = (v: number) => pad.left + ((v - xMin) / (xMax - xMin)) * pw;
  const toY = (v: number) => pad.top + ph - ((v - yMin) / (yMax - yMin)) * ph;

  // Background
  ctx.fillStyle = getBgHex();
  ctx.fillRect(0, 0, W, H);

  // Grid
  const xTicks = niceTicks(xMin, xMax, 6);
  const yTicks = niceTicks(yMin, yMax, 5);
  ctx.strokeStyle = getGridColor();
  ctx.lineWidth = 1;
  for (const v of yTicks) {
    const yy = toY(v);
    ctx.beginPath(); ctx.moveTo(pad.left, yy); ctx.lineTo(pad.left + pw, yy); ctx.stroke();
  }
  for (const v of xTicks) {
    const xx = toX(v);
    ctx.beginPath(); ctx.moveTo(xx, pad.top); ctx.lineTo(xx, pad.top + ph); ctx.stroke();
  }

  // Axes border
  ctx.strokeStyle = getBorderColor();
  ctx.strokeRect(pad.left, pad.top, pw, ph);

  // Tick labels
  ctx.fillStyle = getTextColor(0.55);
  ctx.font = '11px monospace';
  ctx.textAlign = 'center';
  for (const v of xTicks) {
    const xx = toX(v);
    if (xx >= pad.left && xx <= pad.left + pw) ctx.fillText(fmtTick(v), xx, pad.top + ph + 18);
  }
  ctx.textAlign = 'right';
  for (const v of yTicks) {
    const yy = toY(v);
    if (yy >= pad.top && yy <= pad.top + ph) ctx.fillText(fmtTick(v), pad.left - 8, yy + 4);
  }

  const hexColor = data.color || getPlotColor(0);

  if (data.type === 'bar') {
    const barW = Math.max(2, pw / x.length * 0.7);
    ctx.fillStyle = hexColor;
    const y0 = toY(Math.max(0, yMin));
    for (let i = 0; i < x.length; i++) {
      const bx = toX(x[i]) - barW / 2, by = toY(y[i]);
      ctx.fillRect(bx, by, barW, y0 - by);
    }
  } else if (data.type === 'stem') {
    ctx.strokeStyle = hexColor;
    ctx.lineWidth = 1.5;
    const y0 = toY(Math.max(0, yMin));
    for (let i = 0; i < x.length; i++) {
      const px = toX(x[i]), py = toY(y[i]);
      ctx.beginPath(); ctx.moveTo(px, y0); ctx.lineTo(px, py); ctx.stroke();
      ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2);
      ctx.fillStyle = hexColor; ctx.fill();
    }
  } else if (data.type === 'hist') {
    ctx.fillStyle = hexColor;
    const y0 = toY(0);
    for (let i = 0; i < x.length - 1; i++) {
      const bx1 = toX(x[i]), bx2 = toX(x[i + 1]), by = toY(y[i]);
      ctx.fillRect(bx1, by, bx2 - bx1 - 1, y0 - by);
    }
  } else if (data.type === 'scatter') {
    ctx.fillStyle = hexColor;
    for (let i = 0; i < x.length; i++) {
      ctx.beginPath(); ctx.arc(toX(x[i]), toY(y[i]), 4, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    // Line plot with markers
    ctx.strokeStyle = hexColor;
    ctx.lineWidth = data.lineWidth || 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < x.length; i++) {
      const px = toX(x[i]), py = toY(y[i]);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    // Draw circle markers at each data point (like MATLAB)
    if (x.length <= 100) {
      ctx.fillStyle = hexColor;
      for (let i = 0; i < x.length; i++) {
        const px = toX(x[i]), py = toY(y[i]);
        ctx.beginPath(); ctx.arc(px, py, 3.5, 0, Math.PI * 2); ctx.fill();
        // White outline for visibility
        ctx.strokeStyle = getBgHex();
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.strokeStyle = hexColor;
        ctx.lineWidth = data.lineWidth || 2;
      }
    }
  }

  // Title
  if (data.title) {
    ctx.fillStyle = getTextColor(0.85);
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(renderTeX(data.title), W / 2, 22);
  }
  // Axis labels
  if (data.xlabel) {
    ctx.fillStyle = getTextColor(0.55);
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(renderTeX(data.xlabel), pad.left + pw / 2, H - 8);
  }
  if (data.ylabel) {
    ctx.save();
    ctx.fillStyle = getTextColor(0.55);
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.translate(14, pad.top + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(renderTeX(data.ylabel), 0, 0);
    ctx.restore();
  }

  return canvas;
}

// ── Utilities ──

function niceTicks(min: number, max: number, targetCount: number): number[] {
  const range = max - min;
  if (range === 0) return [min];
  const rawStep = range / targetCount;
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  let step: number;
  if (norm <= 1.5) step = mag;
  else if (norm <= 3.5) step = 2 * mag;
  else if (norm <= 7.5) step = 5 * mag;
  else step = 10 * mag;
  const start = Math.ceil(min / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + step * 0.01; v += step) {
    ticks.push(parseFloat(v.toPrecision(10)));
  }
  return ticks;
}

function fmtTick(v: number): string {
  if (Math.abs(v) < 1e-10) return '0';
  if (Number.isInteger(v) && Math.abs(v) < 1e6) return v.toString();
  if (Math.abs(v) >= 1e4 || Math.abs(v) < 0.01) return v.toExponential(1);
  const s = v.toFixed(2).replace(/\.?0+$/, '');
  return s === '-0' ? '0' : s;
}

// ── Sentinel class to identify plot commands in engine results ──
export class PlotCommand {
  constructor(public data: PlotData) {}
}
