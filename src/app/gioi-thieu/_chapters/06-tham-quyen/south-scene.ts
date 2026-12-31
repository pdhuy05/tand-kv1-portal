import * as THREE from "three";
import { SOUTH, COURT } from "@/app/gioi-thieu/_core/south-data";

/**
 * BẢN ĐỒ 3D PHÍA NAM (Đà Nẵng → Cà Mau) cho mục "Thẩm quyền đặc biệt".
 *
 * - 14 tỉnh, thành (đơn vị MỚI sau sáp nhập) được đùn khối từ ranh giới thật (xem south-data.ts), cao thấp theo lĩnh vực thẩm quyền.
 * - Tòa án Khu vực 1 (TP.HCM) là tâm: tia sáng dọc, sóng lan trên mặt đất và các cung ánh sáng nối tới mọi tỉnh trong tầm xét xử.
 * - Bộ lọc (Tất cả / Phá sản / Sở hữu trí tuệ) làm tỉnh ngoài phạm vi lún xuống, mờ đi; cung ánh sáng tắt theo.
 * - Chữ (tên tỉnh) là nút HTML thật nằm trên canvas, scene chỉ cập nhật vị trí → dùng được bằng bàn phím và trình đọc màn hình.
 * - Hoàng Sa (Đà Nẵng) và Trường Sa (Khánh Hòa) được thu gần về phía biển để vừa khung, có ghi chú.
 */

export type Kind = "both" | "ip" | "bk";
export type Filter = "all" | "bk" | "ip";

export type SouthOpts = {
  kinds: Record<string, Kind>;
  home: string;
  labels: Record<string, HTMLElement | null>;
  isles: { hs: HTMLElement | null; ts: HTMLElement | null };
  reduce: boolean;
  mobile: boolean;
  maxDpr: number;
  getCb: () => { pick(name: string | null): void; hover(name: string | null): void };
  onAzimuth?: (rad: number) => void;
  onLost: () => void;
};

export type SouthApi = {
  setFilter(f: Filter): void;
  setSelected(name: string | null): void;
  setHover(name: string | null): void;
  setTopDown(on: boolean): void;
  resetView(): void;
  setWideLayout(on: boolean): void;
  play(): void;
  setActive(on: boolean): void;
  resize(): void;
  dispose(): void;
};

const LON0 = 106.6, LAT0 = 12.3, KX = Math.cos((LAT0 * Math.PI) / 180);
const px = (lon: number) => (lon - LON0) * KX;
const pz = (lat: number) => -(lat - LAT0);

const COLOR: Record<Kind, number> = { both: 0xc9a14f, ip: 0x3f8fd2, bk: 0xe2733f };
const HEIGHT: Record<Kind, number> = { both: 0.95, ip: 0.6, bk: 0.6 };
const HOME_H = 1.35;
const FLAT_H = 0.08;
const DIM = new THREE.Color(0xdcd8cd);
const WHITE = new THREE.Color(0x23304f);

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const damp = (cur: number, to: number, k: number, dt: number) => cur + (to - cur) * (1 - Math.exp(-k * dt));
const ease = (t: number) => 1 - Math.pow(1 - clamp(t), 3);

type Prov = {
  name: string; kind: Kind; home: boolean; order: number;
  group: THREE.Group; meshes: THREE.Mesh[]; lines: THREE.Object3D[]; part: number[];
  top: THREE.MeshStandardMaterial; side: THREE.MeshStandardMaterial;
  base: THREE.Color; anchor: THREE.Vector3;
  a: number; at: number; h: number; sel: number; hov: number; arc: ArcObj | null;
};
type ArcObj = { mesh: THREE.Mesh; mat: THREE.ShaderMaterial };

const ARC_VS = /* glsl */ `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const ARC_FS = /* glsl */ `
uniform vec3 uColor; uniform float uTime,uOp; varying vec2 vUv;
void main(){
  float d=fract(vUv.x*1.0-uTime*.32);
  float glow=exp(-d*6.5);
  float ends=pow(sin(3.14159*vUv.x),.45);
  float a=(.30+1.7*glow)*ends*uOp;
  gl_FragColor=vec4(uColor*(.72+glow*.25),clamp(a,0.,1.));
}`;
const GROUND_VS = /* glsl */ `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const GROUND_FS = /* glsl */ `
uniform float uTime; uniform vec2 uCourt; uniform vec2 uCenter; uniform float uPulse;
varying vec3 vW;
const float KX=${KX.toFixed(5)}; const float LON0=${LON0.toFixed(3)}; const float LAT0=${LAT0.toFixed(3)};
void main(){
  vec2 q=vec2(vW.x/KX+LON0, LAT0-vW.z);
  vec2 f=abs(fract(q+.5)-.5)/max(fwidth(q),vec2(.0001));
  float grid=1.-min(min(f.x,f.y),1.);
  vec2 q5=q*2.; vec2 f5=abs(fract(q5+.5)-.5)/max(fwidth(q5),vec2(.0001));
  float grid5=(1.-min(min(f5.x,f5.y),1.))*.35;
  float r=length(vW.xz-uCenter);
  float vig=smoothstep(10.5,3.2,r);
  float d=length(vW.xz-uCourt);
  float w=fract(d*.42-uTime*.11);
  float ring=smoothstep(0.,.02,w)*(1.-smoothstep(.02,.09,w))*exp(-d*.42)*uPulse;
  float core=exp(-d*d*1.4)*.28;
  vec3 gold=vec3(.80,.62,.26);
  vec3 col=mix(vec3(.972,.962,.935),vec3(.14,.20,.34),clamp((grid+grid5)*.11,0.,1.));
  col=mix(col,gold,clamp(ring*.55+core*.7,0.,1.));
  gl_FragColor=vec4(col,vig*(.94+ring*.06));
}`;
const BEAM_FS = /* glsl */ `
uniform float uOp,uTime; varying vec2 vUv;
void main(){ float a=pow(1.-vUv.y,1.7)*.62*uOp*(.85+.15*sin(uTime*2.4)); gl_FragColor=vec4(vec3(.80,.60,.24),a); }`;
const BEAM_VS = ARC_VS;

function radialTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,236,190,1)"); r.addColorStop(0.25, "rgba(240,200,120,.55)"); r.addColorStop(1, "rgba(214,174,98,0)");
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Thu gần hai quần đảo về phía biển để vừa khung (chỉ để minh họa) */
function isleXY(lon: number, lat: number): [number, number] {
  const hs = lat > 14;
  const f = hs ? 0.34 : 0.3, ancLon = 109.5, ancLat = hs ? 15.6 : 11.0;
  const sLat = hs ? 0.55 : 0.34;
  const L = ancLon + (lon - ancLon) * f, T = ancLat + (lat - ancLat) * sLat;
  return [px(L + 0.35), pz(T)];
}

export function createSouthMap(canvas: HTMLCanvasElement, opt: SouthOpts): SouthApi {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opt.maxDpr));
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 120);

  /* ---------- ánh sáng ---------- */
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcfc8b8, 1.25));
  const key = new THREE.DirectionalLight(0xfff0d8, 2.0); key.position.set(-6, 9, 7); scene.add(key);
  const rim = new THREE.DirectionalLight(0xbcd2ff, 0.7); rim.position.set(7, 4, -8); scene.add(rim);

  /* ---------- mặt đất ---------- */
  const groundU = {
    uTime: { value: 0 }, uPulse: { value: 1 },
    uCourt: { value: new THREE.Vector2(px(COURT[0]), pz(COURT[1])) }, uCenter: { value: new THREE.Vector2(0, 0) },
  };
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.ShaderMaterial({ uniforms: groundU, vertexShader: GROUND_VS, fragmentShader: GROUND_FS, transparent: true, depthWrite: false }),
  );
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.002; ground.renderOrder = -2; scene.add(ground);

  /* ---------- 14 tỉnh, thành ---------- */
  const world = new THREE.Group(); scene.add(world);
  const provs: Prov[] = [];
  const byName = new Map<string, Prov>();
  const mk = () => ({ x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 });
  const bbox = mk(), land = mk();
  const growB = (b: ReturnType<typeof mk>, x: number, z: number) => { b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.z0 = Math.min(b.z0, z); b.z1 = Math.max(b.z1, z); };
  const grow = (x: number, z: number) => growB(bbox, x, z);

  const sideMat = () => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.18 });
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying float vZ;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvZ=position.z;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vZ;").replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb*=mix(.62,1.,clamp(vZ,0.,1.));");
    };
    return m;
  };
  const disposables: { dispose(): void }[] = [];

  const sorted = [...SOUTH.provinces].sort((a, b) => b.c[1] - a.c[1]);
  sorted.forEach((P, order) => {
    const kind = opt.kinds[P.name] ?? "ip";
    const group = new THREE.Group();
    const top = new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.22 });
    const side = sideMat();
    const meshes: THREE.Mesh[] = [], lines: THREE.Object3D[] = [], part: number[] = [];
    const lineMat = new THREE.LineBasicMaterial({ color: COLOR[kind], transparent: true, opacity: 0.95 });
    disposables.push(top, side, lineMat);
    for (const poly of P.polys) {
      const ring = (r: [number, number][]) => r.map(([lo, la]) => new THREE.Vector2(px(lo), la - LAT0));
      const shape = new THREE.Shape(ring(poly[0]));
      for (let i = 1; i < poly.length; i++) shape.holes.push(new THREE.Path(ring(poly[i])));
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false, curveSegments: 1 });
      disposables.push(geo);
      const mesh = new THREE.Mesh(geo, [top, side]);
      mesh.rotation.x = -Math.PI / 2; mesh.userData.name = P.name;
      group.add(mesh); meshes.push(mesh); part.push(poly[0].length > 60 ? 1 : 0.45);
      const pts: THREE.Vector3[] = [];
      for (const [lo, la] of poly[0]) { pts.push(new THREE.Vector3(px(lo), 0, pz(la))); grow(px(lo), pz(la)); growB(land, px(lo), pz(la)); }
      const lg = new THREE.BufferGeometry().setFromPoints(pts); disposables.push(lg);
      const line = new THREE.LineLoop(lg, lineMat); group.add(line); lines.push(line);
    }
    world.add(group);
    const p: Prov = {
      name: P.name, kind, home: P.name === opt.home, order, group, meshes, lines, part, top, side,
      base: new THREE.Color(COLOR[kind]), anchor: new THREE.Vector3(px(P.c[0]), 0, pz(P.c[1])),
      a: 1, at: 1, h: FLAT_H, sel: 0, hov: 0, arc: null,
    };
    if (p.home) p.anchor.set(px(COURT[0]), 0, pz(COURT[1]));
    provs.push(p); byName.set(P.name, p);
  });

  /* ---------- hai quần đảo ---------- */
  const isleGroup = new THREE.Group(); world.add(isleGroup);
  const glowTex = radialTexture(); disposables.push(glowTex);
  const isleAnch: Record<"hs" | "ts", THREE.Vector3> = { hs: new THREE.Vector3(), ts: new THREE.Vector3() };
  {
    const acc = { hs: [0, 0, 0], ts: [0, 0, 0] };
    const geo = new THREE.SphereGeometry(0.035, 8, 6); disposables.push(geo);
    for (const I of SOUTH.islands) {
      const [x, z] = isleXY(I.p[0], I.p[1]); grow(x, z);
      const k: "hs" | "ts" = I.p[1] > 14 ? "hs" : "ts";
      const kind = opt.kinds[I.of] ?? "ip";
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: COLOR[kind] })); disposables.push(m.material as THREE.Material);
      m.position.set(x, 0.05, z); isleGroup.add(m);
      acc[k][0] += x; acc[k][1] += z; acc[k][2]++;
    }
    (["hs", "ts"] as const).forEach((k) => { const [sx, sz, n] = acc[k]; if (n) isleAnch[k].set(sx / n, 0.12, sz / n); });
  }

  /* ---------- Tòa án: tia sáng, vòng, hào quang ---------- */
  const court = new THREE.Vector3(px(COURT[0]), 0, pz(COURT[1]));
  const beamU = { uOp: { value: 0 }, uTime: { value: 0 } };
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 2.6, 20, 1, true),
    new THREE.ShaderMaterial({ uniforms: beamU, vertexShader: BEAM_VS, fragmentShader: BEAM_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  );
  scene.add(beam);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, opacity: 0 }));
  scene.add(halo);
  const ringGeo = new THREE.RingGeometry(0.16, 0.185, 64); disposables.push(ringGeo);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xb98a2e, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(ringGeo, ringMat); ring.rotation.x = -Math.PI / 2; scene.add(ring);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), new THREE.MeshBasicMaterial({ color: 0xb98a2e })); scene.add(gem);

  /* ---------- cung ánh sáng từ Tòa tới từng tỉnh ---------- */
  const home = byName.get(opt.home) ?? null;
  const topY = (p: Prov) => (p.home ? HOME_H : HEIGHT[p.kind]) + 0.04;
  for (const p of provs) {
    if (p.home) continue;
    const a = new THREE.Vector3(court.x, topY(home ?? p), court.z), b = new THREE.Vector3(p.anchor.x, topY(p), p.anchor.z);
    const dist = a.distanceTo(b);
    const mid = a.clone().lerp(b, 0.5); mid.y += 0.5 + dist * 0.26;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const geo = new THREE.TubeGeometry(curve, 56, 0.02, 6, false); disposables.push(geo);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(COLOR[p.kind]) }, uTime: { value: 0 }, uOp: { value: 0 } },
      vertexShader: ARC_VS, fragmentShader: ARC_FS, transparent: true, depthWrite: false,
    });
    disposables.push(mat);
    const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 3; scene.add(mesh);
    p.arc = { mesh, mat };
  }

  /* ---------- khung hình, camera ---------- */
  const centerWide = new THREE.Vector3(((land.x0 + land.x1) / 2) * 0.62 + ((bbox.x0 + bbox.x1) / 2) * 0.38, 0.3, (land.z0 + land.z1) / 2 - 0.3);
  const centerNarrow = new THREE.Vector3((land.x0 + land.x1) / 2, 0.3, (land.z0 + land.z1) / 2);
  const center = centerWide.clone();
  groundU.uCenter.value.set(center.x, center.z);
  const spanWideW = 2 * Math.max(Math.abs(bbox.x1 - centerWide.x), Math.abs(centerWide.x - bbox.x0)) + 0.6, spanD = bbox.z1 - bbox.z0 + 0.4;
  const spanNarrowW = land.x1 - land.x0 + 0.9, spanNarrowD = land.z1 - land.z0 + 0.6;

  const V = { narrow: false, az: 0, azT: 0, pol: 0.98, polT: 0.98, rad: 14, radT: 14, tx: 0, tz: 0, drag: false, idle: 0, topDown: false, wide: true };
  const DEFAULT = { az: -0.28, pol: 0.98 };
  V.az = V.azT = DEFAULT.az;
  const defPol = () => (V.narrow ? 0.6 : 0.98);
  let W = 1, H = 1, intro = opt.reduce ? 1 : 0, played = opt.reduce, introT0 = 0;
  let filter: Filter = "all", selected: string | null = null, hovered: string | null = null;
  let active = false, raf = 0, last = 0, tAcc = 0, lost = false, sized = false;

  const fitRadius = (pol: number) => {
    const tan = Math.tan((cam.fov * Math.PI) / 360);
    const fitFrac = V.wide ? 0.64 : 1;
    const sD = V.narrow ? spanNarrowD : spanD, sW = V.narrow ? spanNarrowW : spanWideW;
    const hp = sD * Math.cos(pol) + 2.0 * Math.sin(pol);
    const dw = (sW / 2) / (tan * (W / H) * fitFrac);
    const dh = (hp / 2) / tan;
    return Math.max(dw * 1.04, dh * (V.narrow ? 0.92 : 0.8), 6);
  };
  const refit = () => { V.radT = fitRadius(V.polT); };

  function resize() {
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    renderer.setSize(W, H, false);
    cam.aspect = W / H;
    const nar = W / H < 1;
    if (nar !== V.narrow) { V.narrow = nar; center.copy(nar ? centerNarrow : centerWide); if (!V.topDown) { V.polT = defPol(); } }
    if (!sized) { V.pol = V.polT = defPol(); }
    if (V.wide && W / H > 1.25) { const shift = (1 - 0.64) * W / 2; cam.setViewOffset(W, H, shift, 0, W, H); } else cam.clearViewOffset();
    cam.updateProjectionMatrix();
    refit();
    if (!sized || !played) { V.rad = V.radT; sized = true; }
  }

  /* ---------- tương tác ---------- */
  const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2(); let ptrIn = false, ptrDirty = false;
  let down: { x: number; y: number; az: number; pol: number } | null = null, moved = 0;
  const meshList = provs.flatMap((p) => p.meshes);
  const pickAt = (): string | null => {
    ray.setFromCamera(ndc, cam);
    const hit = ray.intersectObjects(meshList, false)[0];
    return hit ? (hit.object.userData.name as string) : null;
  };
  const setNdc = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
  const onDown = (e: PointerEvent) => {
    down = { x: e.clientX, y: e.clientY, az: V.azT, pol: V.polT }; moved = 0; V.drag = true; V.idle = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* bỏ qua */ }
    canvas.style.cursor = "grabbing";
  };
  const onMove = (e: PointerEvent) => {
    setNdc(e); ptrIn = true; ptrDirty = true;
    if (!down) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y; moved = Math.max(moved, Math.hypot(dx, dy));
    V.azT = down.az - dx * 0.0072;
    if (e.pointerType === "mouse") V.polT = clamp(down.pol - dy * 0.0055, 0.22, 1.28);
    V.idle = 0;
  };
  const onUp = (e: PointerEvent) => {
    if (!down) return;
    const wasClick = moved < 6; down = null; V.drag = false; canvas.style.cursor = "";
    try { canvas.releasePointerCapture(e.pointerId); } catch { /* bỏ qua */ }
    if (wasClick) { setNdc(e); opt.getCb().pick(pickAt()); }
    refit();
  };
  const onLeave = () => { ptrIn = false; ptrDirty = true; };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("pointerleave", onLeave);
  const lostH = (e: Event) => { e.preventDefault(); lost = true; stop(); opt.onLost(); };
  canvas.addEventListener("webglcontextlost", lostH);

  /* ---------- vẽ từng khung hình ---------- */
  const tmp = new THREE.Vector3(), tc = new THREE.Color(), campos = new THREE.Vector3();
  type Q = { el: HTMLElement; x: number; y: number; vis: number; pr: number; mode: 0 | 1 | 2 };
  const queue: Q[] = [];
  const size = new Map<HTMLElement, [number, number]>();
  const measure = () => { size.clear(); const all = [...Object.values(opt.labels), opt.isles.hs, opt.isles.ts]; for (const el of all) if (el) size.set(el, [el.offsetWidth, el.offsetHeight]); };
  const place = (el: HTMLElement | null, v: THREE.Vector3, vis: number, pr: number, mode: 0 | 1 | 2 = 0) => {
    if (!el) return;
    tmp.copy(v).project(cam);
    queue.push({ el, x: (tmp.x * 0.5 + 0.5) * W, y: (-tmp.y * 0.5 + 0.5) * H, vis, pr, mode });
  };
  /** Xếp nhãn theo ưu tiên, nhãn nào đè lên nhãn đã đặt thì mờ đi (vẫn bấm/focus được bằng bàn phím) */
  const flush = () => {
    queue.sort((a, b) => b.pr - a.pr);
    const taken: [number, number, number, number][] = [];
    for (const q of queue) {
      const [w, h] = size.get(q.el) ?? [80, 26];
      const rx = q.mode === 1 ? q.x + 26 : q.x - w / 2, ry = q.mode === 1 ? q.y - h / 2 : q.mode === 2 ? q.y - h / 2 : q.y - h - 8;
      let ok = q.vis > 0.02;
      if (ok && q.pr < 100) for (const t of taken) if (rx < t[0] + t[2] + 3 && rx + w + 3 > t[0] && ry < t[1] + t[3] + 2 && ry + h + 2 > t[1]) { ok = false; break; }
      if (ok) taken.push([rx, ry, w, h]);
      const el = q.el;
      el.style.transform = `translate3d(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px,0)`;
      el.style.opacity = (ok ? q.vis : 0).toFixed(2);
      el.style.visibility = q.vis < 0.02 ? "hidden" : "visible";
      el.style.pointerEvents = ok ? "auto" : "none";
    }
    queue.length = 0;
  };

  function frame(now: number) {
    if (!active || lost) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    if (!opt.reduce) tAcc += dt;

    // dạo đầu
    if (played && intro < 1) intro = clamp((now - introT0) / 2600);
    const ie = ease(intro);

    // camera
    V.idle += dt;
    if (!V.drag && !opt.reduce && V.idle > 3.5 && !selected) V.azT = DEFAULT.az + Math.sin(tAcc * 0.22) * 0.34;
    const k = opt.reduce ? 40 : 5;
    V.az = damp(V.az, V.azT, k, dt); V.pol = damp(V.pol, V.polT, k, dt); V.rad = damp(V.rad, V.radT, 3.4, dt);
    const sp = selected ? byName.get(selected) : null;
    V.tx = damp(V.tx, sp ? sp.anchor.x - center.x : 0, 3, dt); V.tz = damp(V.tz, sp ? sp.anchor.z - center.z : 0, 3, dt);
    const polI = V.pol + (1 - ie) * -0.55, azI = V.az + (1 - ie) * -0.5, radI = V.rad * (1 + (1 - ie) * 0.3);
    const tx = center.x + V.tx * 0.45, tz = center.z + V.tz * 0.45;
    campos.set(tx + radI * Math.sin(polI) * Math.sin(azI), center.y + radI * Math.cos(polI), tz + radI * Math.sin(polI) * Math.cos(azI));
    cam.position.copy(campos); cam.lookAt(tx, center.y, tz); cam.updateMatrixWorld();
    opt.onAzimuth?.(azI);

    // hover bằng con trỏ
    if (ptrDirty && !V.drag) {
      ptrDirty = false;
      const h = ptrIn && intro > 0.6 ? pickAt() : null;
      if (h !== hovered) { hovered = h; opt.getCb().hover(h); }
      canvas.style.cursor = h ? "pointer" : "";
    }

    // tỉnh
    for (const p of provs) {
      const inF = filter === "all" || p.kind === "both" || p.kind === filter;
      p.at = inF ? 1 : 0;
      p.a = damp(p.a, p.at, 5, dt);
      p.sel = damp(p.sel, selected === p.name ? 1 : 0, 8, dt);
      p.hov = damp(p.hov, hovered === p.name ? 1 : 0, 10, dt);
      const hmax = p.home ? HOME_H : HEIGHT[p.kind];
      const local = ease(clamp(intro * 1.7 - p.order * 0.055));
      const target = (FLAT_H + (hmax - FLAT_H) * p.a) + p.sel * 0.2 + p.hov * 0.07;
      p.h = damp(p.h, target, 7, dt);
      const hh = Math.max(0.004, p.h * local);
      p.meshes.forEach((m, i) => { m.scale.z = Math.max(0.004, hh * p.part[i]); });
      p.lines.forEach((l, i) => { l.position.y = hh * p.part[i] + 0.004; });
      tc.copy(DIM).lerp(p.base, p.a * 0.92 + 0.0);
      p.top.color.copy(tc);
      p.side.color.copy(tc).multiplyScalar(0.8);
      const em = (0.07 * p.a + 0.3 * p.sel + 0.14 * p.hov) * local;
      p.top.emissive.copy(p.base).multiplyScalar(em); p.side.emissive.copy(p.base).multiplyScalar(em * 0.5);
      if (p.lines[0]) ((p.lines[0] as THREE.LineLoop).material as THREE.LineBasicMaterial).color.copy(tc).lerp(WHITE, 0.25 + p.sel * 0.6);
      if (p.arc) {
        const emph = selected ? (selected === p.name ? 1.7 : 0.4) : 1;
        p.arc.mat.uniforms.uOp.value = p.a * clamp((intro - 0.55) * 3) * emph * (0.6 + 0.4 * p.hov + 0.2);
        p.arc.mat.uniforms.uTime.value = tAcc;
      }
      const lab = opt.labels[p.name];
      tmp.set(p.anchor.x, hh + 0.06, p.anchor.z);
      place(lab ?? null, tmp, clamp((local - 0.25) * 2) * (0.35 + 0.65 * p.a), selected === p.name ? 110 : hovered === p.name ? 100 : p.home ? 80 : (p.kind === "both" ? 40 : 30) * p.a + 5 - p.order * 0.1, p.home ? 1 : 0);
    }

    // Tòa án
    const hy = (home ? home.h : HOME_H) * ease(clamp(intro * 1.7));
    const op = clamp((intro - 0.35) * 2.5);
    beam.position.set(court.x, hy + 1.3, court.z); beamU.uOp.value = op * (home ? 0.5 + 0.5 * home.a : 1); beamU.uTime.value = tAcc;
    halo.position.set(court.x, hy + 0.12, court.z); halo.scale.setScalar(1.05 + Math.sin(tAcc * 2.2) * 0.1); (halo.material as THREE.SpriteMaterial).opacity = op * 0.9;
    const rs = 1 + ((tAcc * 0.55) % 1) * 2.4; ring.position.set(court.x, hy + 0.01, court.z); ring.scale.setScalar(rs); ringMat.opacity = op * (1 - ((tAcc * 0.55) % 1)) * 0.9;
    gem.position.set(court.x, hy + 0.2 + Math.sin(tAcc * 1.6) * 0.03, court.z); gem.rotation.y = tAcc * 0.8; gem.scale.setScalar(op);
    groundU.uTime.value = tAcc;

    // nhãn hai quần đảo
    const ia = (n: string) => 0.3 + 0.7 * (byName.get(n)?.a ?? 1);
    if (!V.narrow) { place(opt.isles.hs, isleAnch.hs, clamp((intro - 0.5) * 2) * ia("Đà Nẵng"), 20, 2); place(opt.isles.ts, isleAnch.ts, clamp((intro - 0.5) * 2) * ia("Khánh Hòa"), 20, 2); }
    flush();

    renderer.render(scene, cam);
  }
  function start() { if (active || lost) return; active = true; last = performance.now(); raf = requestAnimationFrame(frame); }
  function stop() { active = false; cancelAnimationFrame(raf); }

  resize(); measure();
  // một khung hình tĩnh để có chữ/nhãn ngay cả khi chưa cuộn tới
  active = true; frame(performance.now()); active = false; cancelAnimationFrame(raf);

  return {
    setFilter(f) { filter = f; },
    setSelected(n) { selected = n; V.idle = 0; },
    setHover(n) { hovered = n; },
    setTopDown(on) { V.topDown = on; V.polT = on ? 0.16 : defPol(); V.azT = on ? 0 : DEFAULT.az; V.idle = 0; refit(); },
    resetView() { V.topDown = false; V.polT = defPol(); V.azT = DEFAULT.az; V.idle = 0; refit(); },
    setWideLayout(on) { if (V.wide !== on) { V.wide = on; resize(); } },
    play() { if (played) return; played = true; introT0 = performance.now(); },
    setActive(on) { if (on) start(); else stop(); },
    resize() { resize(); measure(); },
    dispose() {
      stop();
      canvas.removeEventListener("pointerdown", onDown); canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp); canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("pointerleave", onLeave); canvas.removeEventListener("webglcontextlost", lostH);
      for (const d of disposables) d.dispose();
      ground.geometry.dispose(); (ground.material as THREE.Material).dispose();
      beam.geometry.dispose(); (beam.material as THREE.Material).dispose();
      gem.geometry.dispose(); (gem.material as THREE.Material).dispose();
      (halo.material as THREE.Material).dispose(); ringMat.dispose();
      renderer.dispose(); renderer.forceContextLoss();
    },
  };
}