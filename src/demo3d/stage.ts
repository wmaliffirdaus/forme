// Draws the moving figure and its equipment. Loaded on demand (three.js).
import {
  ACESFilmicToneMapping, Bone, BufferAttribute, BufferGeometry, CatmullRomCurve3, CircleGeometry, Color, DirectionalLight, DoubleSide, FrontSide, Group, HemisphereLight,
  Matrix4, Mesh as Mesh3, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, PCFSoftShadowMap, PerspectiveCamera, RingGeometry, Scene, Skeleton, SkinnedMesh, TubeGeometry, Vector4, WebGLRenderer
} from 'three';
import { D, V, clamp, makeRig, solve, unpack, type Joints, type Mesh, type Rig, type RigMeta, type Vec } from './body';
import { makeGear, type Gear } from './gear';
import { MOVES, poseOf } from './moves';

export { loadBody } from './data';
export { MOVES };

const LIME = new Color(0xc5e86c);

/** Skin or training clothes. The clothes are cut per pixel from the relaxed body, so edges stay clean while it moves. */
function material(cut: RigMeta['cut'], wear: boolean) {
  const m = new MeshStandardMaterial({ color: wear ? 0x35363c : 0xa3a09b, roughness: wear ? 0.88 : 0.6, side: wear ? DoubleSide : FrontSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uJoints = { value: new Vector4(cut.shoulder[0], cut.shoulder[1], cut.hip, cut.knee) };
    s.uniforms.uLime = { value: LIME };
    s.uniforms.uFront = { value: cut.frontZ };
    s.vertexShader = 'attribute vec3 relaxed; attribute float glow; varying vec3 vRest; varying float vGlow;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = relaxed; vGlow = glow;');
    s.fragmentShader = 'varying vec3 vRest; varying float vGlow; uniform vec4 uJoints; uniform vec3 uLime; uniform float uFront;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float ax = abs(vRest.x), sh = uJoints.y, hem = uJoints.w + (uJoints.z - uJoints.w) * .48;
      ${wear ? `float waist = uJoints.z + .105, up = clamp((vRest.y - (sh - .105)) / .145, 0., 1.);
      float neck = sh - mix(-.005, .055, smoothstep(uFront - .012, uFront + .012, vRest.z)) + pow(ax / (uJoints.x * .43), 4.) * .09;
      if (vRest.y < hem || vRest.y > neck) discard;
      if (vRest.y > sh - .105 && ax > mix(uJoints.x + .02, uJoints.x * .66, sqrt(up))) discard;
      if (vRest.y < waist) diffuseColor.rgb *= .62;
      if (abs(vRest.y - waist) < .0025 || abs(vRest.y - hem) < .003) diffuseColor.rgb *= .56;`
      : 'if (vRest.y > hem + .012 && vRest.y < sh - .2 && ax < uJoints.x * 1.02) diffuseColor.rgb = vec3(.016);'}
      float most = smoothstep(.62, .82, vGlow), some = smoothstep(.2, .4, vGlow) * (1. - most);
      diffuseColor.rgb = mix(diffuseColor.rgb, uLime * ${wear ? '.8' : '.86'}, most * .92 + some * ${wear ? '.3' : '.42'});`);
  };
  m.customProgramCacheKey = () => `demo-${wear}`;
  return m;
}

/** `lift` leaves room for buttons at the top, as a part of the height. */
export interface View { yaw: number; pitch: number; zoom: number; size: number; at: Vec; lift: number }
export interface Stage {
  view: View;
  /** The usual camera for this exercise. */
  home: { yaw: number; pitch?: number; at: [number, number, number]; size: number };
  joints: () => Joints;
  /** The middle of a body part. */
  centre: (part: 'feet' | 'hands' | 'knees' | 'chest' | 'hips' | 'head') => Vec;
  /** A camera on one side of the body, also when it lies down (0 = its front, 180 = its back). */
  facing: (degrees: number) => { yaw: number; pitch: number };
  setFigure: (m: RigMeta, buffer: ArrayBuffer) => void;
  setMove: (slug: string) => void;
  muscles: (main: string[], helping: string[]) => void;
  light: (part: string | null) => void;
  path: (show: boolean) => void;
  pose: (t: number, bad: string | null) => void;
  draw: () => void;
  /** Where a joint is on screen, in pixels. */
  project: (p: Vec) => [number, number];
  quality: (ratio: number) => void;
  dispose: () => void;
}

/** Throws where WebGL is not available. */
export function createStage(host: HTMLElement): Stage {
  const canvas = document.createElement('canvas');
  canvas.className = 'block h-full w-full';
  const r = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  host.append(canvas);
  let ratio = Math.min(2, devicePixelRatio || 1);
  r.toneMapping = ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
  r.shadowMap.enabled = true; r.shadowMap.type = PCFSoftShadowMap;
  const scene = new Scene(), cam = new PerspectiveCamera(26, 1, 0.1, 30), lights = new Group();
  scene.add(lights, new HemisphereLight(0xdfe6ee, 0x2a2a2e, 1.25));
  const lamp = (c: number, i: number, x: number, y: number, z: number) => { const l = new DirectionalLight(c, i); l.position.set(x, y, z); lights.add(l, l.target); return l; };
  const key = lamp(0xfff4e8, 2.5, -1.9, 3.2, 2.1);
  lamp(0xbfd0ff, 0.55, 2.4, 0.8, 1.6); lamp(0xf2f6ff, 1.6, 1.5, 1.9, -2.4); lamp(0xffffff, 1, -2, 1.2, -2);
  const under = lamp(0xffffff, 0, -0.9, -2.2, 1.4);
  key.castShadow = true; key.shadow.mapSize.set(1536, 1536); key.shadow.bias = -0.0008; key.shadow.normalBias = 0.014; key.shadow.radius = 4;
  Object.assign(key.shadow.camera, { left: -1.6, right: 1.6, top: 2.2, bottom: -1.6, near: 0.5, far: 9 });
  const flat = (geo: CircleGeometry | RingGeometry, m: MeshLambertMaterial | MeshBasicMaterial, y: number) => { const x = new Mesh3(geo, m); x.rotation.x = -Math.PI / 2; x.position.y = y; x.receiveShadow = true; scene.add(x); return x; };
  const floor = flat(new CircleGeometry(1.35, 72), new MeshLambertMaterial({ color: 0x1a1a1d }), -0.012), ring = flat(new RingGeometry(1.347, 1.352, 96), new MeshBasicMaterial({ color: 0x36363c }), -0.011);

  let fig: { m: RigMeta; mesh: Mesh; rig: Rig; parts: SkinnedMesh[]; bones: Bone[]; glow: BufferAttribute } | null = null;
  let gear: Gear | null = null, slug = '', joints: Joints, start: Joints | null = null, trail: Mesh3 | null = null, lit: [string[], string[]] = [[], []];
  const view: View = { yaw: 0, pitch: 6, zoom: 1, size: 2, at: V(0, 0.9, 0), lift: 0 };
  const dropTrail = () => { if (trail) { scene.remove(trail); trail.geometry.dispose(); (trail.material as MeshBasicMaterial).dispose(); trail = null; } };
  const dropFigure = () => { for (const x of fig?.parts ?? []) { scene.remove(x); x.geometry.dispose(); (x.material as MeshStandardMaterial).dispose(); } };
  const at = (t: number) => solve(fig!.rig, poseOf(slug, t, null, fig!.rig)).J;

  const stage: Stage = {
    view, home: { yaw: 0, at: [0, 0.9, 0], size: 2 }, joints: () => joints,
    centre(part) {
      const two = (n: string) => joints.at[n + 'L']!.clone().add(joints.at[n + 'R']!).multiplyScalar(0.5);
      return part === 'feet' ? two('foot') : part === 'hands' ? two('wrist') : part === 'knees' ? two('knee').lerp(joints.hips, 0.4) : part === 'chest' ? joints.chest.point(0, -0.15, 0.05) : part === 'hips' ? joints.hips.clone() : joints.head.clone();
    },
    facing(deg) {
      const d = joints.chest.dir(Math.sin(deg * D), 0, Math.cos(deg * D)), flat = Math.hypot(d.x, d.z);
      // Face down: look from low at the side instead of through the floor.
      if (d.y < -0.5) return { yaw: -35, pitch: 1 };
      return { yaw: flat > 0.5 ? Math.atan2(d.x, d.z) / D : stage.home.yaw, pitch: clamp(Math.asin(clamp(d.y, -1, 1)) / D, 2, 52) };
    },
    setFigure(m, buffer) {
      dropFigure();
      const mesh = unpack(m, buffer), bones = m.bones.map(() => { const b = new Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; });
      const skeleton = new Skeleton(bones, bones.map(() => new Matrix4())), glow = new BufferAttribute(new Float32Array(m.verts), 1);
      const shared = { position: new BufferAttribute(mesh.position, 3), relaxed: new BufferAttribute(mesh.relaxed, 3), skinIndex: new BufferAttribute(mesh.skinIndex, 4), skinWeight: new BufferAttribute(mesh.skinWeight, 4, true), glow };
      const parts = [mesh.bodyIndex, mesh.wearIndex].map((index, i) => {
        const g = new BufferGeometry();
        for (const [k, a] of Object.entries(shared)) g.setAttribute(k, a);
        g.setIndex(new BufferAttribute(index, 1));
        g.computeVertexNormals();
        const x = new SkinnedMesh(g, material(m.cut, i === 1));
        x.bind(skeleton, new Matrix4());
        x.frustumCulled = false; x.castShadow = i === 0; x.receiveShadow = true;
        scene.add(x);
        return x;
      });
      fig = { m, mesh, rig: makeRig(m), parts, bones, glow };
      start = null;
      stage.muscles(...lit);
    },
    setMove(s) {
      if (gear) { scene.remove(gear.group); gear.dispose(); }
      slug = s; start = null; dropTrail();
      gear = makeGear(s);
      scene.add(gear.group);
      const v = (stage.home = MOVES[s]!.view);
      floor.position.x = ring.position.x = v.at[0]; floor.position.z = ring.position.z = v.at[2];
      const k = Math.max(1, v.size / 2.05);
      floor.scale.setScalar(k); ring.scale.setScalar(k);
    },
    muscles(main, helping) {
      lit = [main, helping];
      if (!fig) return;
      const n = fig.m.verts, g = fig.glow.array as Float32Array;
      g.fill(0);
      const put = (zone: string, k: number) => { const o = fig!.m.zones.indexOf(zone) * n; if (o >= 0) for (let i = 0; i < n; i++) g[i] = Math.max(g[i]!, (fig!.mesh.zones[o + i]! / 31) * k); };
      helping.forEach((z) => put(z, 0.5)); main.forEach((z) => put(z, 1));
      fig.glow.needsUpdate = true;
    },
    light: (n) => gear?.light(n),
    path(show) {
      dropTrail();
      const joint = MOVES[slug]?.trace;
      if (!show || !joint || !fig) return;
      const pts = Array.from({ length: 17 }, (_, i) => { const j = at(i / 16); return joint === 'chest' ? j.chest.point(0, -0.1, 0) : j.at[joint]!; });
      trail = new Mesh3(new TubeGeometry(new CatmullRomCurve3(pts), 40, 0.0035, 6), new MeshBasicMaterial({ color: LIME, transparent: true, opacity: 0.6, depthTest: joint.startsWith('hand') }));
      scene.add(trail);
    },
    pose(t, bad) {
      if (!fig || !gear) return;
      const s = solve(fig.rig, poseOf(slug, t, bad, fig.rig));
      joints = s.J;
      fig.m.bones.forEach((b, i) => fig!.bones[i]!.matrixWorld.copy(s.M[b]!));
      gear.update(joints, (start ??= at(0)));
    },
    draw() {
      const w = host.clientWidth, h = host.clientHeight;
      if (!w || !h) return;
      if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio)) { r.setPixelRatio(ratio); r.setSize(w, h, false); }
      cam.aspect = w / h;
      const far = (view.size / 2 / Math.tan((cam.fov * D) / 2)) * Math.max(1, 0.82 / cam.aspect) / view.zoom, y = view.yaw * D, p = clamp(view.pitch, -60, 80) * D;
      // From underneath, the floor and mat are out of the way and a light comes from below.
      under.intensity = view.pitch < -6 ? 2 : 0;
      gear?.mat(view.pitch >= -6);
      cam.position.set(Math.sin(y) * Math.cos(p) * far, Math.sin(p) * far, Math.cos(y) * Math.cos(p) * far).add(view.at);
      cam.lookAt(view.at);
      if (view.lift) cam.setViewOffset(w, h, 0, -h * view.lift, w, h); else cam.clearViewOffset();
      cam.updateProjectionMatrix();
      lights.rotation.y = y; lights.position.set(view.at.x, 0, view.at.z);
      r.render(scene, cam);
    },
    project(p) { const q = p.clone().project(cam); return [((q.x + 1) / 2) * host.clientWidth, ((1 - q.y) / 2) * host.clientHeight]; },
    quality(k) { ratio = k; },
    dispose() { dropTrail(); dropFigure(); gear?.dispose(); floor.geometry.dispose(); ring.geometry.dispose(); r.dispose(); r.forceContextLoss(); canvas.remove(); }
  };
  return stage;
}
