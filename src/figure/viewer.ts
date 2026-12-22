// The interactive 3D figure (three.js). Loaded only by Figure3D, in its own chunk.
// Draws only when something changes, so it uses no battery while idle.
import {
  ACESFilmicToneMapping, BufferAttribute, BufferGeometry, CircleGeometry, Color, DirectionalLight, DoubleSide, FrontSide, Group,
  HemisphereLight, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, PCFSoftShadowMap, PerspectiveCamera,
  RingGeometry, Scene, Vector4, WebGLRenderer
} from 'three';
import type { Shape } from '../domain/direction';
import type { FigureData } from './data';

const SKIN = 0xa3a09b;
const FABRIC = 0x2c2d32;
const LIME = new Color(0xc5e86c);
const MORPH_MS = 380;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

interface Loaded {
  shapes: Record<Shape, Float32Array>;
  regions: Uint8Array;
  body: BufferGeometry;
  wear: BufferGeometry;
  position: BufferAttribute;
  glow: BufferAttribute;
  verts: number;
  height: number;
}

/** Unpacks the file: triangle lists, the balanced figure, then each other shape as a difference from it. */
export function unpack({ meta, buffer }: FigureData) {
  let o = 0;
  const u16 = (n: number) => { const a = new Uint16Array(buffer, o, n); o += n * 2; return a; };
  const i16 = (n: number) => { const a = new Int16Array(buffer, o, n); o += n * 2; return a; };
  const n = meta.verts;
  const bodyIndex = u16(meta.bodyIndex);
  const wearIndex = u16(meta.clothIndex);
  const base = i16(n * 3);
  const shapes = {} as Record<Shape, Float32Array>;
  meta.shapes.forEach((key, s) => {
    const out = new Float32Array(n * 3);
    const diff = s === 0 ? null : i16(n * 3);
    for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) out[i * 3 + a] = (base[i * 3 + a]! + (diff ? diff[a * n + i]! : 0)) * meta.scale;
    shapes[key as Shape] = out;
  });
  const regions = new Uint8Array(buffer, o, n * 7);
  if (o + n * 7 !== buffer.byteLength) throw new Error('Figure file has the wrong size');
  return { bodyIndex, wearIndex, shapes, regions };
}

/**
 * Skin or clothing. Clothing is cut per pixel from resting positions, so hems
 * stay smooth in every shape. Skin under the clothing is painted in the fabric colour.
 */
function material(meta: FigureData['meta'], wear: boolean) {
  const m = new MeshStandardMaterial({ color: wear ? FABRIC : SKIN, roughness: wear ? 0.88 : 0.6, side: wear ? DoubleSide : FrontSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uJoints = { value: new Vector4(meta.shoulder[0], meta.shoulder[1], meta.hip, meta.knee) };
    s.uniforms.uLime = { value: LIME };
    s.uniforms.uFront = { value: meta.frontZ };
    s.vertexShader = 'attribute vec3 rest;\nattribute float glow;\nvarying vec3 vRest;\nvarying float vGlow;\n'
      + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = rest; vGlow = glow;');
    s.fragmentShader = 'varying vec3 vRest;\nvarying float vGlow;\nuniform vec4 uJoints;\nuniform vec3 uLime;\nuniform float uFront;\n'
      + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float ax = abs(vRest.x);
        float shoulder = uJoints.y;
        float hem = uJoints.w + (uJoints.z - uJoints.w) * .48;
        ${wear ? `
        float waist = uJoints.z + .105;
        float up = clamp((vRest.y - (shoulder - .105)) / .145, 0., 1.);
        float drop = mix(-.005, .055, smoothstep(uFront - .012, uFront + .012, vRest.z));
        float neckline = shoulder - drop + pow(ax / (uJoints.x * .43), 4.) * .09;
        if (vRest.y < hem || vRest.y > neckline) discard;
        if (vRest.y > shoulder - .105 && ax > mix(uJoints.x + .02, uJoints.x * .66, sqrt(up))) discard;
        if (vRest.y < waist) diffuseColor.rgb *= .62;
        if (abs(vRest.y - waist) < .0025 || abs(vRest.y - hem) < .003) diffuseColor.rgb *= .56;` : `
        if (vRest.y > hem + .012 && vRest.y < shoulder - .2 && ax < uJoints.x * 1.02) diffuseColor.rgb = vec3(.016);`}
        diffuseColor.rgb = mix(diffuseColor.rgb, uLime * ${wear ? '.62' : '.95'}, smoothstep(.25, .75, vGlow) * ${wear ? '.7' : '.85'});`);
  };
  m.customProgramCacheKey = () => (wear ? 'forme-wear' : 'forme-skin');
  return m;
}

export interface Viewer {
  setFigure(data: FigureData, shape: Shape): void;
  setShape(shape: Shape): void;
  /** Region numbers to light up, from 0 in REGIONS order. */
  highlight(regions: number[]): void;
  turnTo(angle: number): void;
  rotate(dx: number, dy?: number): void;
  fling(speed: number): void;
  zoomBy(factor: number): void;
  resize(): void;
  dispose(): void;
}

/** Throws when the device has no WebGL. */
export function createViewer(host: HTMLElement): Viewer {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = document.createElement('canvas');
  canvas.className = 'block h-full w-full';
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  host.append(canvas);
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;

  const scene = new Scene();
  const camera = new PerspectiveCamera(26, 1, 0.1, 20);
  const light = (color: number, power: number, x: number, y: number, z: number) => { const l = new DirectionalLight(color, power); l.position.set(x, y, z); scene.add(l); return l; };
  scene.add(new HemisphereLight(0xdfe6ee, 0x17171a, 0.75));
  const key = light(0xfff4e8, 2.5, -1.9, 2.6, 2.1);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -1.1, right: 1.1, top: 1.2, bottom: -1.1, near: 0.5, far: 8 });
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 0.012;
  key.shadow.radius = 5;
  light(0xbfd0ff, 0.55, 2.4, 0.8, 1.6);
  light(0xf2f6ff, 1.6, 1.5, 1.9, -2.4);
  light(0xffffff, 1, -2, 1.2, -2);

  const floor = new Mesh(new CircleGeometry(0.5, 64), new MeshLambertMaterial({ color: 0x1a1a1d }));
  floor.receiveShadow = true;
  const ring = new Mesh(new RingGeometry(0.498, 0.502, 96), new MeshBasicMaterial({ color: 0x3a3a40 }));
  ring.position.y = 0.001;
  for (const m of [floor, ring]) { m.rotation.x = -Math.PI / 2; scene.add(m); }
  const root = new Group();
  scene.add(root);

  let fig: Loaded | null = null;
  let from: Float32Array | null = null;
  let to: Float32Array | null = null;
  let morph = 1;
  let lit: number[] = [];
  let yaw = -0.45;
  let aim: number | null = null;
  let pitch = 0.06;
  let zoom = 1;
  let speed = 0;
  let frame = 0;
  let last = 0;

  const refresh = () => { fig!.position.needsUpdate = true; fig!.body.computeVertexNormals(); fig!.wear.computeVertexNormals(); };
  const clear = () => {
    for (const c of [...root.children] as Mesh<BufferGeometry, MeshStandardMaterial>[]) { c.geometry.dispose(); c.material.dispose(); root.remove(c); }
  };
  function paint() {
    if (!fig) return;
    const g = fig.glow.array as Float32Array;
    g.fill(0);
    for (const r of lit) for (let i = 0; i < fig.verts; i++) g[i] = Math.max(g[i]!, fig.regions[r * fig.verts + i]! / 15);
    fig.glow.needsUpdate = true;
  }
  function draw() {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h || !fig) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const far = (Math.max((fig.height * 0.56) / half, 0.52 / (half * camera.aspect)) * 1.04) / zoom;
    const y = fig.height * (0.49 + (zoom - 1) * 0.18);
    camera.position.set(0, y + Math.sin(pitch) * far, Math.cos(pitch) * far);
    camera.lookAt(0, y, 0);
    camera.updateProjectionMatrix();
    root.rotation.y = yaw;
    renderer.render(scene, camera);
  }
  const wake = () => { if (!frame) { last = 0; frame = requestAnimationFrame(tick); } };
  function tick(now: number) {
    const dt = last ? Math.min(50, now - last) : 16;
    last = now;
    let more = false;
    if (morph < 1 && fig && from && to) {
      morph = Math.min(1, morph + dt / MORPH_MS);
      const e = morph * morph * (3 - 2 * morph);
      const p = fig.position.array as Float32Array;
      for (let i = 0; i < p.length; i++) p[i] = from[i]! + (to[i]! - from[i]!) * e;
      refresh();
      more = morph < 1;
    }
    if (aim !== null) {
      const d = Math.atan2(Math.sin(aim - yaw), Math.cos(aim - yaw));
      if (Math.abs(d) < 0.004) { yaw = aim; aim = null; } else { yaw += d * (1 - Math.exp(-dt / 110)); more = true; }
    }
    if (Math.abs(speed) > 0.0004) { yaw += speed * (dt / 16); speed *= Math.exp(-dt / 260); more = true; }
    draw();
    frame = more ? requestAnimationFrame(tick) : 0;
  }
  canvas.addEventListener('webglcontextrestored', wake);

  return {
    setFigure(data, shape) {
      const first = !fig;
      const { bodyIndex, wearIndex, shapes, regions } = unpack(data);
      clear();
      const position = new BufferAttribute(shapes[shape].slice(), 3);
      const glow = new BufferAttribute(new Float32Array(data.meta.verts), 1);
      const rest = new BufferAttribute(shapes.balanced, 3);
      // Clothing is its own mesh: the parts that are cut away must not cast shadows.
      const [body, wear] = [bodyIndex, wearIndex].map((index) => {
        const g = new BufferGeometry();
        g.setAttribute('position', position);
        g.setAttribute('normal', new BufferAttribute(new Float32Array(data.meta.verts * 3), 3));
        g.setAttribute('rest', rest);
        g.setAttribute('glow', glow);
        g.setIndex(new BufferAttribute(index, 1));
        return g;
      }) as [BufferGeometry, BufferGeometry];
      let height = 0;
      for (let i = 1; i < data.meta.bodyVerts * 3; i += 3) height = Math.max(height, shapes.balanced[i]!);
      fig = { shapes, regions, body, wear, position, glow, verts: data.meta.verts, height };
      [new Mesh(body, material(data.meta, false)), new Mesh(wear, material(data.meta, true))].forEach((m, i) => {
        m.castShadow = i === 0;
        m.receiveShadow = true;
        m.frustumCulled = false;
        root.add(m);
      });
      morph = 1;
      refresh();
      paint();
      if (first && !still) { yaw = -1.5; aim = -0.45; }
      wake();
    },
    setShape(shape) {
      if (!fig) return;
      from = (fig.position.array as Float32Array).slice();
      to = fig.shapes[shape];
      morph = still ? 0.9999 : 0;
      wake();
    },
    highlight(regions) { lit = regions; paint(); wake(); },
    turnTo(angle) { speed = 0; if (still) { yaw = angle; aim = null; } else aim = angle; wake(); },
    rotate(dx, dy = 0) { aim = null; speed = 0; yaw += dx; pitch = clamp(pitch + dy, -0.15, 0.5); wake(); },
    fling(v) { if (still) return; speed = clamp(v, -0.12, 0.12); wake(); },
    zoomBy(f) { zoom = clamp(zoom * f, 1, 2.4); wake(); },
    resize: draw,
    dispose() {
      cancelAnimationFrame(frame);
      clear();
      for (const m of [floor, ring]) { m.geometry.dispose(); m.material.dispose(); }
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    }
  };
}
