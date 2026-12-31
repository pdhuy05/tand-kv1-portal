import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { ui } from "@/app/gioi-thieu/_core/store";

/**
 * MỘT THẾ GIỚI 3D LIÊN TỤC cho cả trang /gioi-thieu.
 *
 * - Một canvas cố định, một camera, một ánh sáng. Cuộn trang = đưa camera đi dọc một hành trình duy nhất:
 *   công trình → hành lang lịch sử → địa hình địa bàn → các cơ sở → khung dây tổ chức → sân khấu cuối.
 * - Biến số hành trình `s` chạy 0 → 7 (mỗi chương một đơn vị), do World.tsx tính từ vị trí cuộn. Cuộn ngược = camera đi ngược.
 * - Công trình dùng đúng các lớp ảnh gốc (trời / mặt tiền / sảnh cột / cổng) đặt ở các độ sâu khác nhau, KHÔNG dựng mô hình khác.
 * - Chữ và nội dung luôn là HTML thật nằm phía trên; cảnh 3D chỉ là sân khấu.
 */

export type WorldOpts = {
  mobile: boolean;
  maxDpr: number;
  particles: number;
  counts: { milestones: number; deputies: number; courts: number; ways: number; docs?: number; sites: number };
};
export type WorldInput = { s: number; mx: number; my: number; t: number };
export type World = { resize(): void; render(i: WorldInput): void; dispose(): void };

const BASE = "/images/gioi-thieu/";
const IMG_W = 1456, IMG_H = 819;
const UH = 10, UW = (UH * IMG_W) / IMG_H;
const CAM0 = 2.0; // chiều cao camera chuẩn của cảnh mở đầu (các lớp ảnh được căn theo điểm nhìn này)
const DREF = 29; // khoảng cách camera chuẩn của cảnh mở đầu: mỗi lớp được co theo đó để khớp ảnh gốc
const BG = 0xf4f2ed; // nền sáng ngà; trong GLSL (không gian tuyến tính) tương ứng:
const BGL = "vec3(.905,.888,.846)";
const NAVY = 0x23304f, GOLD = 0xc9a14f;

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const win = (s: number, a: number, b: number, f: number) => sm(a, a + f, s) * (1 - sm(b - f, b, s));
const damp = (cur: number, to: number, k: number, dt: number) => cur + (to - cur) * (1 - Math.exp(-k * dt));

/* ------------------------------------------------------------------ đường đi của camera */
type Key = { s: number; v: number[] }; // [px,py,pz, lx,ly,lz, fov, dịch ngang]
const K = (s: number, p: number[], l: number[], f = 34, sh = 0): Key => ({ s, v: [...p, ...l, f, sh] });

const Z_PANEL0 = -16, Z_STEP = -11, PANEL_X = 4.8;
const CH3_Z = -78; // chương 03 (địa bàn): camera lướt qua sàn trống, nội dung là sơ đồ phẳng HTML
const FAC = { c: new THREE.Vector3(0, 3.7, -114), r: 14, ang: [-0.9, 0, 0.9] };
const ORG = { c: new THREE.Vector3(0, 5, -172), r: 6, courts: new THREE.Vector3(15.5, 4, -176) };
const FIL = { z: -236, x: 4.4 }; // x: vị trí bộ hồ sơ ở chương cuối (lệch phải để chừa chỗ cho cột chữ bên trái)

function buildKeys(n: number): Key[] {
  const k: Key[] = [
    K(0, [0, CAM0, 29], [0, 3.55, 0], 34),
    K(0.14, [0, CAM0, 29], [0, 3.55, 0], 34),
    K(0.45, [0, 2.8, 15], [0, 3.6, 0], 34),
    K(0.72, [0, 2.7, 7.5], [0, 3.2, -4], 34),
    K(0.93, [0, 3.0, -1], [0, 3.2, -14], 34),
  ];
  for (let i = 0; i < n; i++) {
    const sign = i % 2 === 0 ? -1 : 1;
    const z = Z_PANEL0 + Z_STEP * i;
    k.push(K(1 + (i + 0.5) / n, [-sign * 0.8, 3.4 + (i % 2) * 0.2, z + 8.5], [sign * 2.0, 3.4 + (i % 2) * 0.2, z], 36));
  }
  k.push(
    K(2.0, [0, 22, -48], [0, 0, CH3_Z], 38, -0.14),
    K(2.5, [0, 20, -50], [0, 0, CH3_Z - 2], 38, -0.16),
    K(2.82, [0, 10, -72], [0, 1, -94], 36, -0.08),
    K(3.0, [FAC.c.x, FAC.c.y, FAC.c.z], [0, 3.8, -125], 42),
    K(3.85, [FAC.c.x, FAC.c.y, FAC.c.z], [0, 3.8, -125], 42),
    K(3.93, [0, 7.6, -124], [0, 5, -150], 40),
    K(4.0, [0, 10, -132], [0, 5, ORG.c.z], 38, 0.22),
    K(4.5, [-3, 7.5, -142], [4, 5, ORG.c.z], 40, 0.25),
    K(4.8, [11, 6, -158], [3, 5, -176], 38, 0.1),
    K(4.93, [9.5, 5.5, -172], [0, 4.6, -190], 38, 0.04),
    K(5.0, [5, 5, -190], [0, 4.5, -205], 36, 0),
    K(5.5, [0, 4.5, -197], [0, 4, -216], 36, 0),
    K(6.0, [0, 3.6, -212], [0, 2.6, FIL.z], 36, 0),
    K(6.4, [0, 3.8, -212], [0, 2.4, FIL.z], 34, 0.22),
    K(7.0, [0, 4.0, -211], [0, 2.6, FIL.z], 34, 0.22),
  );
  return k;
}

function sample(keys: Key[], s: number, out: number[]) {
  const n = keys.length;
  if (s <= keys[0].s) { for (let c = 0; c < out.length; c++) out[c] = keys[0].v[c]; return; }
  if (s >= keys[n - 1].s) { for (let c = 0; c < out.length; c++) out[c] = keys[n - 1].v[c]; return; }
  let i = 0;
  while (i < n - 2 && s >= keys[i + 1].s) i++;
  const a = keys[i], b = keys[i + 1], h = b.s - a.s, t = (s - a.s) / h;
  const p = keys[i - 1], q = keys[i + 2];
  const t2 = t * t, t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
  for (let c = 0; c < out.length; c++) {
    const m0 = p ? (b.v[c] - p.v[c]) / (b.s - p.s) : 0;
    const m1 = q ? (q.v[c] - a.v[c]) / (q.s - a.s) : 0;
    out[c] = h00 * a.v[c] + h10 * h * m0 + h01 * b.v[c] + h11 * h * m1;
  }
}

/* ------------------------------------------------------------------ vật liệu dựng bằng GLSL */
const LAYER_VS = /* glsl */ `
varying vec2 vUv; varying vec3 vW;
void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const LAYER_FS = /* glsl */ `
#define BGL_ vec3(.905,.888,.846)
uniform sampler2D uMap; uniform float uOpacity,uExposure,uMirror,uFog,uDesat,uSky; uniform vec3 uCam; uniform vec2 uSpot; uniform float uSpotI;
varying vec2 vUv; varying vec3 vW;
void main(){
  vec4 c=texture2D(uMap,vUv);
  vec3 col=c.rgb; float a=c.a*uOpacity;
  float l=dot(col,vec3(.299,.587,.114));
  col=mix(col,vec3(l),uDesat);
  float h=clamp(vW.y/10.,0.,1.);
  float light=mix(.92,1.03,h);
  vec2 d=vUv-uSpot; float sp=exp(-dot(d,d)*9.)*uSpotI;
  col*=uExposure*(light+sp*.55);
  float ex=abs(vUv.x-.5)*2.;
  if(uSky>.5){
    // trời: thay cho dải khói tối bằng quầng sáng ấm sau công trình, tan dần ra mọi phía
    vec2 p=(vUv-vec2(.5,.45))*vec2(1.,1.4); float g=exp(-dot(p,p)*6.5)*(1.-smoothstep(.55,1.,ex))*smoothstep(0.,.3,vUv.y)*(1.-smoothstep(.7,1.,vUv.y));
    col=mix(vec3(.62,.78,.95),vec3(1.,.96,.88),g); a=g*.85*uOpacity;
  } else {
    // ánh đèn rọi: công trình mờ dần về hai bên, không còn cạnh vuông
    float edgeA=1.-smoothstep(.80,1.,ex);
    a*=edgeA;
    if(uMirror<.5) a*=smoothstep(0.,.08,vUv.y);
  }
  if(uMirror>.5){ a*=exp(-abs(vW.y)*.7)*.34*(1.-smoothstep(.35,.9,ex)); col=mix(col,BGL_,.25); }
  float dist=distance(vW,uCam); float f=1.-exp(-dist*dist*uFog*uFog);
  col=mix(col,BGL_,clamp(f,0.,1.));
  gl_FragColor=vec4(col,a);
  #include <colorspace_fragment>
}`;

const FLOOR_FS = /* glsl */ `
uniform vec4 uPool[16]; uniform float uTime; uniform vec3 uCam;
varying vec3 vW;
float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
void main(){
  float g=0.;
  for(int i=0;i<16;i++){ vec4 p=uPool[i]; float d=length(vW.xz-p.xy)/max(p.z,.001); g+=p.w*exp(-d*d*1.5); }
  float n=vn(vec2(vW.x*.7,vW.z*.09+uTime*.015))*.6+vn(vW.xz*.35)*.4;
  vec2 q=vW.xz/3.; vec2 gp=abs(fract(q-.5)-.5)/max(fwidth(q),vec2(.0001)); float grid=1.-min(min(gp.x,gp.y),1.);
  float dc=distance(vW.xz,uCam.xz); float fade=exp(-dc*.016);
  float a=(g*(.05+.11*n)+grid*g*.20)*fade;
  vec3 col=mix(vec3(.80,.62,.28),vec3(.10,.15,.30),clamp(grid*2.,0.,1.));
  gl_FragColor=vec4(col,clamp(a,0.,.6));
  #include <colorspace_fragment>
}`;

const PANEL_FS = /* glsl */ `
#define BGL_ vec3(.905,.888,.846)
uniform sampler2D uMap; uniform vec4 uRect; uniform float uLit,uDesat,uFlip; uniform vec3 uCam; uniform float uFog;
varying vec2 vUv; varying vec3 vW;
void main(){
  vec2 uv=vec2(mix(vUv.x,1.-vUv.x,uFlip),vUv.y);
  vec3 col=texture2D(uMap,uv*uRect.zw+uRect.xy).rgb;
  float l=dot(col,vec3(.299,.587,.114));
  col=mix(col,vec3(l),uDesat);
  vec2 e=abs(vUv-.5)*2.; float vig=1.-.55*pow(max(e.x,e.y),3.);
  col*=vig*(.86+.2*vUv.y);
  col=mix(BGL_,col,clamp(uLit*1.15,0.,1.));
  float dist=distance(vW,uCam); float f=1.-exp(-dist*dist*uFog*uFog);
  col=mix(col,BGL_,clamp(f,0.,1.));
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
}`;

/* ------------------------------------------------------------------ tiện ích dựng hình */
function softSprite(): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.4, "rgba(255,255,255,.35)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Bản vẽ mặt đứng bằng nét mảnh (chỉ là họa tiết nền cho tấm cơ sở không có ảnh riêng). */
function elevationTexture(kind: number): THREE.CanvasTexture {
  const W = 1024, H = 640, c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#fbf9f4"); bg.addColorStop(1, "#e8e2d4");
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.strokeStyle = "rgba(35,48,79,.82)"; g.lineWidth = 1.6;
  const base = H - 90;
  g.beginPath(); g.moveTo(40, base); g.lineTo(W - 40, base); g.stroke();
  const cols = kind === 1 ? 7 : 5, left = 120, right = W - 120, cw = (right - left) / cols;
  g.strokeRect(left - 20, 150, right - left + 40, base - 150);
  g.beginPath(); g.moveTo(left - 50, 150); g.lineTo(W / 2, 70); g.lineTo(right + 50, 150); g.stroke();
  for (let i = 0; i < cols; i++) {
    const x = left + i * cw + cw * 0.18, w = cw * 0.64;
    for (let r = 0; r < 2; r++) {
      const y = 190 + r * 150, h = 110;
      if (kind === 1) { g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + 30); g.quadraticCurveTo(x + w / 2, y - 30, x + w, y + 30); g.lineTo(x + w, y + h); g.closePath(); g.stroke(); }
      else { g.strokeRect(x, y, w, h); g.beginPath(); g.moveTo(x + w / 2, y); g.lineTo(x + w / 2, y + h); g.stroke(); }
    }
  }
  g.strokeStyle = "rgba(35,48,79,.3)";
  for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(40, base + 8 + i * 6); g.lineTo(W - 40, base + 8 + i * 6); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/* ------------------------------------------------------------------ dựng thế giới */
export function createWorld(canvas: HTMLCanvasElement, opt: WorldOpts, onReady: () => void, onError: () => void): World {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !opt.mobile, alpha: false, powerPreference: "high-performance" });
  renderer.setClearColor(BG, 1);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.toneMappingExposure = 1.0;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG);
  scene.fog = new THREE.FogExp2(BG, 0.011);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 420);

  const geos: THREE.BufferGeometry[] = [], mats: THREE.Material[] = [], texs: THREE.Texture[] = [];
  const own = <T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(x: T): T => {
    if ((x as THREE.BufferGeometry).isBufferGeometry) geos.push(x as THREE.BufferGeometry);
    else if ((x as THREE.Material).isMaterial) mats.push(x as THREE.Material);
    else texs.push(x as THREE.Texture);
    return x;
  };

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.85;

  const camPos = new THREE.Vector3();
  const sprite = own(softSprite());
  const loader = new THREE.TextureLoader();
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const { milestones: NM, deputies: ND, courts: NC, sites: NS } = opt.counts;
  let disposed = false, failed = false, readyFired = false;
  const need = 5; let got = 0;
  const loadTex = (name: string, cb: (t: THREE.Texture) => void) => {
    loader.load(BASE + name, (t) => {
      if (disposed) { t.dispose(); return; }
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; texs.push(t); cb(t);
      if (++got === need && !readyFired) { readyFired = true; onReady(); }
    }, undefined, () => { if (!failed) { failed = true; onError(); } });
  };

  /* ---------- ánh sáng ---------- */
  const key = new THREE.DirectionalLight(0xffe9c8, 1.6); scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0x9fb4d8, 0.9); scene.add(rim, rim.target);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d2c2, 0.95));

  /* ---------- 01 · công trình (lớp ảnh gốc, có bóng phản chiếu trên nền ướt) ---------- */
  const hero = new THREE.Group(); scene.add(hero);
  const planeGeo = own(new THREE.PlaneGeometry(UW, UH));
  const LAYERS = [
    { name: "sky.webp", z: -9, sky: true },
    { name: "facade-cut.webp", z: 0, sky: false },
    { name: "portico-cut.webp", z: 3.5, sky: false },
    { name: "gate.webp", z: 7, sky: false },
  ] as const;
  const camU = { value: camPos };
  const layers = LAYERS.map((L, i) => {
    const mk = (mirror: boolean) => {
      const m = own(new THREE.ShaderMaterial({
        vertexShader: LAYER_VS, fragmentShader: LAYER_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: {
          uMap: { value: null }, uOpacity: { value: 1 }, uExposure: { value: 1 }, uMirror: { value: mirror ? 1 : 0 }, uFog: { value: 0.0042 },
          uDesat: { value: 0.12 }, uSky: { value: L.sky ? 1 : 0 }, uCam: camU, uSpot: { value: new THREE.Vector2(0.5, 0.5) }, uSpotI: { value: 0 },
        },
      }));
      const mesh = new THREE.Mesh(planeGeo, m);
      mesh.renderOrder = i + (mirror ? 0 : 10);
      mesh.visible = false;
      // Căn theo điểm nhìn chuẩn (0, CAM0, DREF): mỗi lớp co về phía tâm nhìn để ảnh ghép khớp ảnh gốc; mặt phản chiếu lấy đáy lớp làm mặt gương
      const sc = (DREF - L.z) / DREF, yc = CAM0 + (UH / 2 - CAM0) * sc, bl = yc - (UH / 2) * sc;
      mesh.scale.set(sc, mirror ? -sc : sc, 1);
      mesh.position.set(0, mirror ? 2 * bl - yc : yc, L.z);
      hero.add(mesh);
      return { mesh, mat: m };
    };
    const front = mk(false), mirror = L.sky ? null : mk(true);
    loadTex(L.name, (t) => {
      for (const x of [front, mirror]) if (x) { x.mat.uniforms.uMap.value = t; x.mesh.visible = true; }
    });
    return { name: L.name as string, front, mirror };
  });

  /* vệt sáng chân trời dưới công trình: đường ánh vàng mảnh, thay cho mép vuông của ảnh */
  const horizonMat = own(new THREE.ShaderMaterial({
    vertexShader: LAYER_VS, transparent: true, depthWrite: false, uniforms: { uOp: { value: 0 } },
    fragmentShader: `uniform float uOp; varying vec2 vUv; varying vec3 vW; void main(){ float ex=abs(vUv.x-.5)*2.; float ey=abs(vUv.y-.5)*2.; float core=pow(1.-ey,10.); float halo=pow(1.-ey,2.2)*.18; float side=pow(1.-ex,1.3); gl_FragColor=vec4(vec3(.80,.60,.24),clamp((core*.8+halo)*side*uOp,0.,1.));\n#include <colorspace_fragment>\n}`,
  }));
  const horizon = new THREE.Mesh(own(new THREE.PlaneGeometry(UW * 1.5, 1.6)), horizonMat);
  horizon.position.set(0, 0.05, 3); horizon.renderOrder = 7; horizon.frustumCulled = false; hero.add(horizon);

  /* ---------- nền ướt phản chiếu: vũng sáng theo từng chương ---------- */
  type Pool = { x: number; z: number; r: number; i: number; ch: number };
  const pools: Pool[] = [{ x: 0, z: 4, r: 17, i: 1.0, ch: 0 }];
  for (let i = 0; i < NM; i++) pools.push({ x: (i % 2 ? 1 : -1) * PANEL_X, z: Z_PANEL0 + Z_STEP * i, r: 8, i: 0.8, ch: 1 });
  pools.push({ x: 0, z: CH3_Z, r: 18, i: 0.45, ch: 2 });
  pools.push({ x: 0, z: FAC.c.z - 6, r: 18, i: 0.9, ch: 3 }, { x: ORG.c.x, z: ORG.c.z, r: 14, i: 0.8, ch: 4 }, { x: ORG.courts.x, z: ORG.courts.z, r: 8, i: 0.6, ch: 4 },
    { x: 0, z: -205, r: 13, i: 0.5, ch: 5 }, { x: 0, z: FIL.z, r: 15, i: 1.1, ch: 6 });
  const poolU = Array.from({ length: 16 }, () => new THREE.Vector4(0, 0, 1, 0));
  const floorMat = own(new THREE.ShaderMaterial({
    vertexShader: LAYER_VS, fragmentShader: FLOOR_FS, transparent: true, depthWrite: false,
    uniforms: { uPool: { value: poolU }, uTime: { value: 0 }, uCam: camU },
  }));
  const floor = new THREE.Mesh(own(new THREE.PlaneGeometry(520, 520)), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.renderOrder = 5; floor.frustumCulled = false; scene.add(floor);

  /* ---------- 02 · dải phim cong: các tấm kính treo dọc hành lang ---------- */
  const history = new THREE.Group(); scene.add(history);
  const panelMats: THREE.ShaderMaterial[] = [];
  const panels: { g: THREE.Group; mat: THREE.ShaderMaterial; edge: THREE.LineBasicMaterial; base: THREE.Vector3; main: boolean }[] = [];
  const CROPS: number[][] = [[0.02, 0.15, 0.3, 0.74], [0.36, 0.2, 0.3, 0.74], [0.36, 0.0, 0.3, 0.74], [0.68, 0.15, 0.3, 0.74]];
  const slabGeo = own(new THREE.BoxGeometry(3.7, 5.1, 0.12));
  const imgGeo = own(new THREE.PlaneGeometry(3.4, 4.76));
  const edgeGeo = own(new THREE.EdgesGeometry(new THREE.PlaneGeometry(3.7, 5.1)));
  const glassGeo = own(new THREE.PlaneGeometry(3.7, 5.1));
  const slabMat = own(new THREE.MeshPhysicalMaterial({ color: 0xfaf8f3, metalness: 0.1, roughness: 0.38, envMapIntensity: 0.6 }));
  const glassMat = own(new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.04, transparent: true, opacity: 0.07, envMapIntensity: 2.2, depthWrite: false }));
  const addPanel = (k: number, x: number, y: number, z: number, ry: number, sc: number, main: boolean) => {
    const g = new THREE.Group();
    g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(sc);
    g.add(new THREE.Mesh(slabGeo, slabMat));
    const mat = own(new THREE.ShaderMaterial({
      vertexShader: LAYER_VS, fragmentShader: PANEL_FS,
      uniforms: { uMap: { value: null }, uRect: { value: new THREE.Vector4(...CROPS[k % 4]) }, uLit: { value: 0.3 }, uDesat: { value: 0.9 }, uFlip: { value: 0 }, uCam: camU, uFog: { value: 0.012 } },
    }));
    panelMats.push(mat);
    const img = new THREE.Mesh(imgGeo, mat); img.position.z = 0.07; g.add(img);
    const gl = new THREE.Mesh(glassGeo, glassMat); gl.position.z = 0.09; gl.renderOrder = 30; g.add(gl);
    const edge = own(new THREE.LineBasicMaterial({ color: NAVY, transparent: true, opacity: 0.35 }));
    const ln = new THREE.LineSegments(edgeGeo, edge); ln.position.z = 0.1; g.add(ln);
    history.add(g);
    panels.push({ g, mat, edge, base: g.position.clone(), main });
  };
  for (let i = 0; i < NM; i++) {
    const sign = i % 2 === 0 ? -1 : 1, z = Z_PANEL0 + Z_STEP * i;
    addPanel(i, sign * PANEL_X, 3.3 + (i % 2) * 0.2, z, -sign * 0.3, 1, true);
    // các tấm phụ: làm đường cong của dải phim, mờ hơn
    addPanel(i + 1, -sign * 12.5, 4.1, z - 3.5, sign * 0.62, 0.78, false);
    addPanel(i + 2, sign * 11.8, 2.9, z + 3, -sign * 0.7, 0.62, false);
  }

  /* ---------- 04 · phòng trưng bày cong: mỗi cơ sở là một tấm cong riêng ---------- */
  const fac = new THREE.Group(); scene.add(fac);
  const facs: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; edge: THREE.LineBasicMaterial }[] = [];
  for (let i = 0; i < NS; i++) {
    const th = FAC.ang[i] ?? 0, tl = 0.7 + (i === 1 ? 0.18 : 0);
    // hướng camera nhìn: (sinφ, -cosφ). Xi-lanh three.js đặt điểm tại (sinθ, cosθ) nên tâm cung nằm ở θ = π − φ
    const geo = own(new THREE.CylinderGeometry(FAC.r, FAC.r, 4.6 + (i === 1 ? 0.8 : 0), 56, 1, true, Math.PI - th - tl / 2, tl));
    const mat = own(new THREE.ShaderMaterial({
      vertexShader: LAYER_VS, fragmentShader: PANEL_FS, side: THREE.BackSide,
      uniforms: { uMap: { value: null }, uRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uLit: { value: 0.3 }, uDesat: { value: i === 0 ? 0.55 : 0 }, uFlip: { value: 1 }, uCam: camU, uFog: { value: 0.006 } },
    }));
    const mesh = new THREE.Mesh(geo, mat); mesh.position.set(FAC.c.x, FAC.c.y + 0.1, FAC.c.z);
    fac.add(mesh);
    const edge = own(new THREE.LineBasicMaterial({ color: NAVY, transparent: true, opacity: 0.3 }));
    const eln = new THREE.LineSegments(own(new THREE.EdgesGeometry(geo, 30)), edge); eln.position.copy(mesh.position); fac.add(eln);
    facs.push({ mesh, mat, edge });
    if (i > 0) mat.uniforms.uMap.value = own(elevationTexture(i));
  }

  /* ---------- 05 · khung dây tổ chức ---------- */
  const org = new THREE.Group(); scene.add(org);
  const wireMat = own(new THREE.LineBasicMaterial({ color: NAVY, transparent: true, opacity: 0.5, depthWrite: false }));
  const wireHot = own(new THREE.LineBasicMaterial({ color: GOLD, transparent: true, opacity: 0.95, depthWrite: false }));
  const nodeEdge = own(new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.34)));
  const chief = new THREE.Group(); chief.position.copy(ORG.c); org.add(chief);
  const ico = new THREE.LineSegments(own(new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(1.5, 1))), wireMat); chief.add(ico);
  const core = new THREE.Mesh(own(new THREE.OctahedronGeometry(0.55)), own(new THREE.MeshStandardMaterial({ color: 0xd6ae62, metalness: 0.85, roughness: 0.22, emissive: 0x3a2a08 })));
  chief.add(core); chief.add(new THREE.LineSegments(own(new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.62))), wireHot));
  const deps: { g: THREE.Group; line: THREE.Line; hot: number; mat: THREE.LineBasicMaterial }[] = [];
  const tilt = new THREE.Group(); tilt.position.copy(ORG.c); tilt.rotation.x = 0.35; tilt.rotation.z = -0.1; org.add(tilt);
  for (let i = 0; i < ND; i++) {
    const a = (i / ND) * Math.PI * 2 + 0.3, p = new THREE.Vector3(Math.cos(a) * ORG.r, Math.sin(i * 1.7) * 0.9, Math.sin(a) * ORG.r);
    const g = new THREE.Group(); g.position.copy(p);
    const nm = own(new THREE.LineBasicMaterial({ color: NAVY, transparent: true, opacity: 0.6, depthWrite: false }));
    g.add(new THREE.LineSegments(nodeEdge, nm));
    const lg = own(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), p.clone()]));
    const line = new THREE.Line(lg, own(new THREE.LineBasicMaterial({ color: NAVY, transparent: true, opacity: 0.38, depthWrite: false })));
    tilt.add(line, g);
    deps.push({ g, line, hot: 0, mat: nm });
  }
  const orbit = new THREE.LineLoop(own(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 96 }, (_, i) => new THREE.Vector3(Math.cos((i / 96) * Math.PI * 2) * ORG.r * 0.55, 0, Math.sin((i / 96) * Math.PI * 2) * ORG.r * 0.55)))), own(new THREE.LineBasicMaterial({ color: NAVY, transparent: true, opacity: 0.16 })));
  tilt.add(orbit);
  // nhóm các tòa chuyên trách: tách riêng, chỉ có trục nối nội bộ
  const cg = new THREE.Group(); cg.position.copy(ORG.courts); org.add(cg);
  cg.add(new THREE.LineSegments(own(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.7, 0.7, 0.7))), wireMat));
  const courts: { g: THREE.Group; hot: number; mat: THREE.LineBasicMaterial }[] = [];
  const courtEdge = own(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.42, 0.42, 0.42)));
  for (let i = 0; i < NC; i++) {
    const a = (i / NC) * Math.PI * 2, p = new THREE.Vector3(Math.cos(a) * 3.8, Math.sin(i * 2.3) * 0.7, Math.sin(a) * 3.8);
    const g = new THREE.Group(); g.position.copy(p);
    const cm = own(new THREE.LineBasicMaterial({ color: NAVY, transparent: true, opacity: 0.6, depthWrite: false }));
    g.add(new THREE.LineSegments(courtEdge, cm));
    cg.add(g, new THREE.Line(own(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), p.clone()])), own(new THREE.LineBasicMaterial({ color: NAVY, transparent: true, opacity: 0.22 }))));
    courts.push({ g, hot: 0, mat: cm });
  }
  const ring2 = new THREE.LineLoop(own(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 80 }, (_, i) => new THREE.Vector3(Math.cos((i / 80) * Math.PI * 2) * 3.8, 0, Math.sin((i / 80) * Math.PI * 2) * 3.8)))), own(new THREE.LineDashedMaterial({ color: NAVY, transparent: true, opacity: 0.18, dashSize: 0.2, gapSize: 0.2 })));
  ring2.computeLineDistances(); cg.add(ring2);

  /* ---------- 06 · khoảng lặng: vòng mảnh + mảnh kính trôi chậm ---------- */
  const calm = new THREE.Group(); scene.add(calm);
  const calmItems: { m: THREE.Object3D; sp: number }[] = [];
  const ringMat = own(new THREE.MeshStandardMaterial({ color: 0xd6ae62, metalness: 0.9, roughness: 0.25 }));
  ([[-8.5, 5.2, -204, 2.4, 0.07], [9.5, 3.4, -209, 1.7, 0.06], [-11, 2.2, -214, 1.1, 0.05]] as number[][]).forEach(([x, y, z, r, tube], i) => {
    const m = new THREE.Mesh(own(new THREE.TorusGeometry(r, tube, 24, 120)), ringMat);
    m.position.set(x, y, z); m.rotation.set(0.8 + i, 0.3 * i, 0.2); calm.add(m); calmItems.push({ m, sp: 0.1 + i * 0.04 });
  });
  const shardMat = own(new THREE.MeshPhysicalMaterial({ color: 0x9db4d6, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.3, envMapIntensity: 2.4, side: THREE.DoubleSide, depthWrite: false }));
  ([[7, 6, -203, 1.8], [-6, 1.8, -208, 1.2], [3, 7.2, -212, 1.0]] as number[][]).forEach(([x, y, z, s], i) => {
    const m = new THREE.Mesh(own(new THREE.TetrahedronGeometry(s)), shardMat); m.position.set(x, y, z); calm.add(m); calmItems.push({ m, sp: -0.12 - i * 0.03 });
  });

  /* ---------- 07 · sân khấu cuối: bộ hồ sơ lơ lửng trên bệ ----------
     Hồ sơ mở ra như một cuốn sổ đặt chính giữa bệ:
       · trang trái = PHIẾU TỰ KIỂM TRA: mỗi giấy tờ một ô, đánh dấu ở danh sách HTML thì ô được tick vàng;
       · bìa phải = nơi xếp giấy, có đường khâu vàng sáng dần theo tiến độ;
       · mỗi giấy tờ là một tờ có số + tên, lơ lửng thành hình quạt phía trên; đánh dấu thì tờ đó bay vào bìa.
     Đủ giấy tờ → bìa gập lại, nhãn "HỒ SƠ" hiện ra, dấu sáp đóng xuống, một vòng sóng lan ra. */
  const fin = new THREE.Group(); scene.add(fin);
  const finG = new THREE.Group(); fin.add(finG); finG.position.set(FIL.x, 0, FIL.z);
  const navy = own(new THREE.MeshPhysicalMaterial({ color: 0x23304f, metalness: 0.45, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 1.1 }));
  const gold = own(new THREE.MeshPhysicalMaterial({ color: 0xd6ae62, metalness: 0.9, roughness: 0.24, envMapIntensity: 1.3 }));
  const goldHot = own(new THREE.MeshPhysicalMaterial({ color: 0xe3c27a, metalness: 0.8, roughness: 0.2, emissive: 0xc9a14f, emissiveIntensity: 0.75, envMapIntensity: 1.3 }));
  const stitch = own(new THREE.MeshStandardMaterial({ color: 0x5a6890, roughness: 0.6, metalness: 0.2 }));
  const paper = own(new THREE.MeshStandardMaterial({ color: 0xf1ecde, roughness: 0.88, metalness: 0 }));
  const wax = own(new THREE.MeshPhysicalMaterial({ color: 0x9b2c26, metalness: 0.2, roughness: 0.34, clearcoat: 0.8, clearcoatRoughness: 0.2, emissive: 0x4a0f0c, emissiveIntensity: 0.5 }));
  const part = (geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(own(geo), mat); m.position.set(x, y, z); return m; };

  /* --- chữ vẽ lên giấy bằng canvas (dùng đúng phông của trang; vẽ lại khi phông tải xong hoặc khi danh sách đổi) --- */
  const fam = (v: string, fb: string) => {
    let f = "";
    try { f = getComputedStyle(document.documentElement).getPropertyValue(v).trim(); } catch { /* dùng phông dự phòng */ }
    return f ? `${f}, ${fb}` : fb;
  };
  const SERIF = () => fam("--font-nunito", "'Nunito Sans', system-ui, sans-serif");
  const SANS = () => fam("--font-nunito", "'Nunito Sans', system-ui, sans-serif");
  const mkCanvas = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  const canvasTex = (c: HTMLCanvasElement) => { const t = own(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; };
  /* giấy có chữ dùng vật liệu KHÔNG đổ sáng: đèn + môi trường làm "cháy" giấy và chữ mờ đi; màu đúng như đã vẽ */
  const texMat = (t: THREE.Texture) => own(new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
  const wrap = (g: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number) => {
    const out: string[] = []; let cur = "";
    for (const w of text.split(/\s+/)) {
      const t = cur ? `${cur} ${w}` : w;
      if (cur && g.measureText(t).width > maxW) { out.push(cur); cur = w; } else cur = t;
    }
    if (cur) out.push(cur);
    if (out.length > maxLines) { out.length = maxLines; out[maxLines - 1] += "…"; }
    return out;
  };
  /* ui.docs có thể chưa có (store.ts cũ) hoặc chưa được Filing điền: luôn có phương án dự phòng, không để lỗi lan sang các chương khác */
  const docsOf = (): string[] => (ui as unknown as { docs?: string[] }).docs ?? [];
  const docTitle = (i: number) => docsOf()[i] || `Giấy tờ ${i + 1}`;

  const NDOC = Math.max(1, opt.counts.docs ?? opt.counts.ways);
  const PW = 2.6, PH = 3.4;

  /* Mọi canvas chữ vẽ ở độ phân giải gấp đôi (setTransform 2x) để chữ sắc nét khi nhìn nghiêng; nét đậm hơn, màu mực đậm hơn */
  const hi = (c: HTMLCanvasElement) => { const g = c.getContext("2d")!; g.setTransform(2, 0, 0, 2, 0, 0); g.textBaseline = "alphabetic"; return g; };
  const INK = "#0d1220", INK2 = "#2b3446", GOLDINK = "#8a6512";

  /* tờ giấy: số lớn + tên giấy tờ + vài dòng chữ mờ (320×436 đơn vị vẽ, canvas thật 640×872) */
  const drawSheet = (c: HTMLCanvasElement, i: number) => {
    const g = hi(c), w = 320, h = 436;
    g.fillStyle = "#f7f3e8"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "#d9cdb0"; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2);
    g.fillStyle = "#c9a14f"; g.fillRect(0, 0, w, 16);
    g.fillStyle = GOLDINK; g.font = `700 120px ${SANS()}`; g.fillText(String(i + 1), 28, 152);
    g.fillStyle = "#c9a14f"; g.fillRect(32, 174, 64, 5);
    g.fillStyle = INK; g.font = `700 31px ${SANS()}`;
    wrap(g, docTitle(i), w - 60, 4).forEach((t, k) => g.fillText(t, 30, 224 + k * 38));
    g.fillStyle = "#cfd3dc";
    for (let k = 0; k < 3; k++) g.fillRect(30, h - 92 + k * 26, k === 2 ? w * 0.4 : w - 60 - (k % 2) * 36, 8);
  };
  const sheets: { g: THREE.Group; t: number; c: HTMLCanvasElement; tex: THREE.CanvasTexture; f: { x: number; y: number; ry: number; rz: number }; o: { x: number; y: number; rz: number } }[] = [];

  /* phiếu tự kiểm tra ở mặt trong bìa trái (512×683 đơn vị vẽ, canvas thật 1024×1366) */
  const listC = mkCanvas(1024, 1366), listTex = canvasTex(listC);
  const drawList = () => {
    const g = hi(listC), w = 512, h = 683;
    const doneN = ui.done.filter(Boolean).length, all = doneN === NDOC;
    g.fillStyle = "#f6f1e4"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(201,161,79,.9)"; g.lineWidth = 3; g.strokeRect(20, 20, w - 40, h - 40);
    g.fillStyle = INK2; g.font = `700 20px ${SANS()}`;
    try { (g as unknown as { letterSpacing: string }).letterSpacing = "3px"; } catch { /* không hỗ trợ */ }
    g.fillText("PHIẾU TỰ KIỂM TRA", 48, 78);
    try { (g as unknown as { letterSpacing: string }).letterSpacing = "0px"; } catch { /* không hỗ trợ */ }
    g.fillStyle = INK; g.font = `600 44px ${SERIF()}`; g.fillText("Giấy tờ cần có", 48, 134);
    g.textAlign = "right"; g.fillStyle = GOLDINK; g.font = `700 34px ${SANS()}`; g.fillText(`${doneN}/${NDOC}`, w - 48, 134); g.textAlign = "left";
    const y0 = 170, rowH = Math.min(112, (h - y0 - 150) / NDOC);
    for (let i = 0; i < NDOC; i++) {
      const y = y0 + i * rowH, on = !!ui.done[i];
      g.strokeStyle = "rgba(21,26,38,.38)"; g.lineWidth = 2; g.setLineDash([6, 6]); g.beginPath(); g.moveTo(48, y); g.lineTo(w - 48, y); g.stroke(); g.setLineDash([]);
      const bx = 52, by = y + rowH / 2 - 22;
      g.fillStyle = on ? "#c9a14f" : "#fff"; g.fillRect(bx, by, 44, 44);
      g.strokeStyle = on ? "#a8812f" : INK2; g.lineWidth = 3.5; g.strokeRect(bx, by, 44, 44);
      if (on) { g.strokeStyle = INK; g.lineWidth = 6; g.lineCap = "round"; g.lineJoin = "round"; g.beginPath(); g.moveTo(bx + 9, by + 23); g.lineTo(bx + 19, by + 33); g.lineTo(bx + 35, by + 12); g.stroke(); }
      g.fillStyle = on ? INK : INK2; g.font = `${on ? 700 : 600} 27px ${SANS()}`;
      const ls = wrap(g, docTitle(i), w - 48 - 120, 2);
      ls.forEach((t, k) => g.fillText(t, 118, y + rowH / 2 + 9 - ((ls.length - 1) * 31) / 2 + k * 31));
    }
    const py = h - 112, seg = (w - 96 - (NDOC - 1) * 8) / NDOC;
    for (let i = 0; i < NDOC; i++) { g.fillStyle = ui.done[i] ? "#c9a14f" : "rgba(21,26,38,.2)"; g.fillRect(48 + i * (seg + 8), py, seg, 12); }
    if (all) { g.fillStyle = "#9b2c26"; g.font = `700 28px ${SANS()}`; g.fillText("ĐỦ GIẤY TỜ", 48, py + 56); }
    else { g.fillStyle = INK2; g.font = `600 22px ${SANS()}`; g.fillText("Đánh dấu từng giấy tờ trong danh sách.", 48, py + 54); }
    listTex.needsUpdate = true;
  };

  /* nhãn mặt ngoài bìa (640×440 đơn vị vẽ, canvas thật 1280×880) */
  const labelC = mkCanvas(1280, 880), labelTex = canvasTex(labelC);
  const drawLabel = () => {
    const g = hi(labelC), w = 640, h = 440;
    g.fillStyle = "#f6f1e3"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "#c9a14f"; g.lineWidth = 6; g.strokeRect(14, 14, w - 28, h - 28); g.lineWidth = 2; g.strokeRect(30, 30, w - 60, h - 60);
    g.textAlign = "center";
    g.fillStyle = INK; g.font = `600 140px ${SERIF()}`; g.fillText("HỒ SƠ", w / 2, 226);
    g.fillStyle = "#c9a14f"; g.fillRect(w / 2 - 50, 262, 100, 5);
    g.fillStyle = INK2; g.font = `700 25px ${SANS()}`; g.fillText("TÒA ÁN NHÂN DÂN KHU VỰC 1", w / 2, 322);
    g.font = `600 22px ${SANS()}`; g.fillText("Thành phố Hồ Chí Minh", w / 2, 360);
    labelTex.needsUpdate = true;
  };

  /* hai nửa của cuốn sổ: bìa phải (cố định) + nắp trái có bản lề ở gáy; book đặt sao cho tâm cuốn sổ luôn ở giữa bệ */
  const rig = new THREE.Group(); finG.add(rig);
  const book = new THREE.Group(); rig.add(book);
  book.add(part(new THREE.BoxGeometry(PW, PH, 0.06), navy), part(new THREE.BoxGeometry(0.1, PH, 0.14), gold, -PW / 2, 0, 0.02));
  /* bốn góc bọc vàng + đường khâu quanh mép bìa phải (đi từ góc dưới trái, lên, sang phải, xuống, về — sáng dần theo tiến độ) */
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const cx = sx * (PW / 2 - 0.1), cy = sy * (PH / 2 - 0.1);
    book.add(part(new THREE.BoxGeometry(0.3, 0.05, 0.02), gold, cx - sx * 0.05, cy + sy * 0.075, 0.04), part(new THREE.BoxGeometry(0.05, 0.3, 0.02), gold, cx + sx * 0.075, cy - sy * 0.05, 0.04));
  }
  const dashes: THREE.Mesh[] = [];
  {
    const ix = PW / 2 - 0.2, iy = PH / 2 - 0.2, step = 0.24;
    const edges: [number, number, number, number][] = [[-ix, -iy, -ix, iy], [-ix, iy, ix, iy], [ix, iy, ix, -iy], [ix, -iy, -ix, -iy]];
    for (const [x0, y0, x1, y1] of edges) {
      const len = Math.hypot(x1 - x0, y1 - y0), n = Math.round(len / step), horiz = Math.abs(y1 - y0) < 1e-6;
      for (let k = 0; k < n; k++) {
        const u = (k + 0.5) / n;
        const d = part(new THREE.BoxGeometry(horiz ? 0.15 : 0.035, horiz ? 0.035 : 0.15, 0.02), stitch, x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, 0.036);
        book.add(d); dashes.push(d);
      }
    }
  }
  /* các tờ giấy: một tờ cho mỗi giấy tờ; vị trí lơ lửng là hình quạt phía trên cuốn sổ, vị trí đã xếp là chồng giấy trên bìa phải */
  for (let i = 0; i < NDOC; i++) {
    const c = mkCanvas(640, 872), tex = canvasTex(c);
    const front = texMat(tex);
    const g = new THREE.Group();
    g.add(part(new THREE.BoxGeometry(2.2, 3.0, 0.012), [paper, paper, paper, paper, front, paper]));
    book.add(g);
    const mid = (NDOC - 1) / 2, u = i - mid;
    sheets.push({ g, t: 0, c, tex, f: { x: -PW / 2 + u * 1.2, y: 3.05 - Math.abs(u) * 0.12, ry: -0.18 + u * 0.06, rz: u * -0.08 }, o: { x: u * 0.05, y: -u * 0.035, rz: u * -0.02 } });
  }
  const lid = new THREE.Group(); book.add(lid); lid.position.set(-PW / 2, 0, 0.2);
  lid.add(part(new THREE.BoxGeometry(PW, PH, 0.06), navy, PW / 2, 0, 0), part(new THREE.BoxGeometry(PW - 0.2, PH - 0.2, 0.01), paper, PW / 2, 0, -0.04));
  const listPlane = part(new THREE.PlaneGeometry(PW - 0.26, PH - 0.26), texMat(listTex), PW / 2, 0, -0.0475); listPlane.rotation.y = Math.PI; lid.add(listPlane);
  lid.add(part(new THREE.BoxGeometry(PW, 0.12, 0.02), gold, PW / 2, 0, 0.045));
  for (const [w, h, x, y] of [[PW - 0.24, 0.03, 0, PH / 2 - 0.12], [PW - 0.24, 0.03, 0, -PH / 2 + 0.12], [0.03, PH - 0.24, -PW / 2 + 0.12, 0], [0.03, PH - 0.24, PW / 2 - 0.12, 0]] as number[][]) lid.add(part(new THREE.BoxGeometry(w, h, 0.016), gold, PW / 2 + x, y, 0.04));
  lid.add(part(new THREE.PlaneGeometry(1.7, 1.17), texMat(labelTex), PW / 2, 0.92, 0.0535));
  const seal = new THREE.Group(); seal.position.set(PW / 2, -0.55, 0.07); lid.add(seal);
  { const disc = part(new THREE.CylinderGeometry(0.46, 0.5, 0.1, 56), wax); disc.rotation.x = Math.PI / 2; seal.add(disc);
    const rim = part(new THREE.TorusGeometry(0.34, 0.03, 12, 56), gold, 0, 0, 0.055); seal.add(rim);
    const t1 = part(new THREE.BoxGeometry(0.16, 0.06, 0.03), gold, -0.1, -0.04, 0.07); t1.rotation.z = -Math.PI / 4;
    const t2 = part(new THREE.BoxGeometry(0.38, 0.06, 0.03), gold, 0.07, 0.03, 0.07); t2.rotation.z = Math.PI / 4; seal.add(t1, t2); }
  seal.visible = false;
  const waveMat = own(new THREE.MeshBasicMaterial({ color: 0xd6ae62, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  const ring = part(new THREE.RingGeometry(0.9, 1.0, 72), waveMat, 0, 0, 0.3); ring.visible = false; rig.add(ring);
  /* bệ + bóng */
  const plinth = part(new THREE.CylinderGeometry(3.4, 3.6, 0.14, 72), own(new THREE.MeshPhysicalMaterial({ color: 0xe4dece, metalness: 0.15, roughness: 0.4, envMapIntensity: 0.6 })), 0, 0.07, 0);
  const plinthRing = part(new THREE.TorusGeometry(3.05, 0.022, 8, 96), gold, 0, 0.15, 0); plinthRing.rotation.x = Math.PI / 2;
  const shadow = part(new THREE.PlaneGeometry(8.2, 8.2), own(new THREE.MeshBasicMaterial({ map: sprite, color: 0x3a3220, transparent: true, opacity: 0.32, depthWrite: false })), 0, 0.17, 0); shadow.rotation.x = -Math.PI / 2;
  finG.add(plinth, plinthRing, shadow);
  const LID_OPEN = -2.85;
  const fx = { lit: 0, lid: LID_OPEN, seal: 0, ring: 1, kick: 0, stamped: false };
  /* vẽ lại chữ trên giấy khi danh sách, trạng thái đánh dấu hoặc phông chữ thay đổi */
  let paintKey = "";
  const finKey = () => `${docsOf().join("|")}#${ui.done.map((d) => (d ? 1 : 0)).join("")}`;
  const paintFin = () => { sheets.forEach((sh, i) => { drawSheet(sh.c, i); sh.tex.needsUpdate = true; }); drawList(); drawLabel(); };
  try { void document.fonts?.ready.then(() => { paintKey = ""; }); } catch { /* bỏ qua */ }

  /* ---------- sương mù thấp + bụi sáng ---------- */
  const mist = new THREE.Group(); scene.add(mist);
  const mistMat = own(new THREE.MeshBasicMaterial({ map: sprite, color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }));
  const mistGeo = own(new THREE.PlaneGeometry(34, 6));
  const mistItems: { m: THREE.Mesh; v: number; x0: number }[] = [];
  ([[-6, 1.2, 12], [8, 1.6, 4], [-3, 2.2, -2], [4, 1.4, -30], [-5, 1.5, -62], [0, 1.6, -118], [3, 1.4, -176], [0, 1.5, -228]] as number[][]).forEach(([x, y, z], i) => {
    const m = new THREE.Mesh(mistGeo, mistMat); m.position.set(x, y, z); m.renderOrder = 4; mist.add(m); mistItems.push({ m, v: 0.18 + (i % 3) * 0.06, x0: x });
  });
  const N = opt.particles;
  const pg = own(new THREE.BufferGeometry());
  const seeds = new Float32Array(N * 4), pArr = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { seeds[i * 4] = (Math.random() - 0.5) * 60; seeds[i * 4 + 1] = Math.random() * 16; seeds[i * 4 + 2] = 40 - Math.random() * 290; seeds[i * 4 + 3] = 0.1 + Math.random() * 0.3; }
  pg.setAttribute("position", new THREE.BufferAttribute(pArr, 3));
  const pm = own(new THREE.PointsMaterial({ map: sprite, size: 0.16, sizeAttenuation: true, transparent: true, opacity: 0.6, depthWrite: false, color: 0xc9a14f }));
  const dust = new THREE.Points(pg, pm); dust.frustumCulled = false; scene.add(dust);

  /* ---------- ảnh phối cảnh cho các tấm (dùng chung một texture) ---------- */
  loadTex("poster.jpg", (t) => {
    for (const m of panelMats) m.uniforms.uMap.value = t;
    if (facs[0]) { facs[0].mat.uniforms.uMap.value = t; facs[0].mat.uniforms.uRect.value.set(0.04, 0.06, 0.92, 0.9); }
  });

  /* ------------------------------------------------------------------ vòng vẽ */
  const keys = buildKeys(NM);
  const cur = new Array(8).fill(0);
  const st = { s: 0, theta: 0, fy: 0, shf: 0, fx: 0, init: false };
  let W = 1, H = 1, last = -1, avg = 16, slow = 0, dpr = Math.min(window.devicePixelRatio || 1, opt.maxDpr);
  const tmpL = new THREE.Vector3();

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    W = w; H = h;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
  }
  resize();

  function render(inp: WorldInput) {
    if (disposed || got < need) return;
    const now = inp.t / 1000, dt = last < 0 ? 0.016 : Math.min(0.1, (inp.t - last) / 1000); last = inp.t;
    // chất lượng tự thích ứng: máy chậm → hạ độ phân giải
    avg = avg * 0.95 + dt * 1000 * 0.05;
    if (avg > 26 && dpr > 1) { if (++slow > 40) { dpr = Math.max(1, dpr - 0.25); slow = 0; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); avg = 16; } } else slow = 0;

    if (!st.init) { st.s = inp.s; st.init = true; }
    st.s = damp(st.s, inp.s, 7, dt); // quán tính điện ảnh: camera đuổi theo vị trí cuộn
    const s = st.s;
    const aspect = W / H;

    sample(keys, s, cur);
    let px = cur[0], py = cur[1], pz = cur[2], lx = cur[3], ly = cur[4], lz = cur[5];
    const fov = cur[6];
    let sh = opt.mobile || aspect < 1 ? 0 : cur[7];

    /* cơ sở: camera đứng tâm vòng cung, xoay hướng về tấm đang xem */
    const wF = win(s, 3, 4, 0.12);
    const th = FAC.ang[ui.fac] ?? 0;
    st.theta = damp(st.theta, th, 2.6, dt);
    st.fy = damp(st.fy, ui.fac === 2 ? -1.7 : 0, 3, dt);
    const shT = aspect < 1 || opt.mobile ? 0 : ui.fac === 1 ? -0.2 : 0.21;
    st.shf = damp(st.shf, shT, 3, dt);
    lx = lerp(lx, FAC.c.x + Math.sin(st.theta) * FAC.r, wF);
    lz = lerp(lz, FAC.c.z - Math.cos(st.theta) * FAC.r, wF);
    ly = lerp(ly, FAC.c.y + 0.1 + st.fy, wF);
    sh = lerp(sh, st.shf, wF);

    /* thị sai theo con trỏ */
    const heroW = 1 - sm(0.3, 0.8, s);
    px += inp.mx * (0.25 + 0.5 * heroW); py += -inp.my * (0.12 + 0.2 * heroW);

    // màn hình dọc / hẹp: nới góc nhìn để công trình vẫn lọt khung
    let tan = Math.tan(THREE.MathUtils.degToRad(fov) / 2) * Math.max(1, 0.95 / aspect);
    if (s < 1) tan = Math.max(tan, 0.343 / aspect);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tan));
    camera.position.set(px, py, pz);
    camera.lookAt(lx, ly, lz);
    if (Math.abs(sh) > 0.001) camera.setViewOffset(W, H, -sh * W, 0, W, H); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    camPos.copy(camera.position);

    /* ánh sáng bám camera */
    tmpL.set(lx, ly, lz);
    key.position.set(px - 7, py + 9, pz + 6); key.target.position.copy(tmpL);
    rim.position.set(lx + 8, ly + 6, lz - 10); rim.target.position.copy(tmpL);
    key.intensity = lerp(1.7, 1.1, sm(0.5, 2, s));

    /* nền ướt */
    floor.position.set(px, 0, pz); floorMat.uniforms.uTime.value = now;
    for (let i = 0; i < pools.length; i++) {
      const p = pools[i], w = win(s, p.ch - 0.35, p.ch + 1.35, 0.5);
      poolU[i].set(p.x, p.z, p.r, p.i * (p.ch === 0 ? 1 - sm(0.6, 1, s) * 0.7 : w));
    }

    /* 01 · công trình: bay vào, các lớp lần lượt tan để camera xuyên qua cổng */
    const fade: Record<string, number> = { "sky.webp": 1 - sm(0.84, 0.99, s), "facade-cut.webp": 1 - sm(0.86, 0.97, s), "portico-cut.webp": 1 - sm(0.68, 0.84, s), "gate.webp": 1 - sm(0.44, 0.62, s) };
    const reveal = sm(0, 0.18, now); // mở màn: công trình hiện dần khỏi bóng tối
    const spot = clamp(1 - sm(0.2, 0.5, s));
    hero.visible = s < 1.05;
    horizonMat.uniforms.uOp.value = (fade["facade-cut.webp"] ?? 1) * reveal * 0.85;
    for (const L of layers) {
      const o = (fade[L.name] ?? 1) * reveal;
      for (const x of [L.front, L.mirror]) if (x) {
        const u = x.mat.uniforms; u.uOpacity.value = o; x.mesh.visible = o > 0.003 && !!u.uMap.value;
        u.uExposure.value = lerp(1.0, 0.82, sm(0.4, 0.9, s)); u.uSpot.value.set(0.5 + inp.mx * 0.35, 0.5 - inp.my * 0.35); u.uSpotI.value = spot * 0.6;
      }
    }

    /* 02 · các tấm kính: sáng lên khi camera tới, tối lại khi đi qua */
    history.visible = s > 0.7 && s < 3.4;
    if (history.visible) panels.forEach((p) => {
      const d = Math.abs(camPos.z - p.base.z), near = 1 - sm(7, 22, d);
      const act = p.main ? 1 : 0.55;
      p.mat.uniforms.uLit.value = lerp(0.16, p.main ? 1.15 : 0.7, near) * act + 0.04;
      p.mat.uniforms.uDesat.value = lerp(0.95, p.main ? 0.35 : 0.8, near);
      p.edge.opacity = lerp(0.12, 0.7, near);
      p.g.position.y = p.base.y + Math.sin(now * 0.5 + p.base.z) * 0.08;
    });

    /* 04 · các tấm cong */
    fac.visible = s > 2.6 && s < 4.2;
    if (fac.visible) {
      const appear = sm(2.85, 3.05, s) * (1 - sm(3.85, 4.0, s));
      facs.forEach((f, i) => {
        const on = ui.fac === i ? 1 : 0;
        f.mat.uniforms.uLit.value = (0.28 + 0.9 * on) * appear; f.edge.opacity = (0.15 + 0.6 * on) * appear;
        f.mesh.position.y = FAC.c.y + 0.1 + Math.sin(now * 0.6 + i * 2) * 0.06;
      });
    }

    /* 05 · khung dây */
    org.visible = s > 3.6 && s < 5.4;
    if (org.visible) {
      const appear = sm(3.8, 4.15, s) * (1 - sm(4.95, 5.25, s));
      wireMat.opacity = 0.5 * appear; wireHot.opacity = 0.95 * appear;
      ico.rotation.y = now * 0.25; ico.rotation.x = now * 0.1; core.rotation.y = -now * 0.5;
      tilt.rotation.y = now * 0.06; cg.rotation.y = -now * 0.08;
      ico.scale.setScalar(1 + 0.18 * (ui.chief ? 1 : 0));
      deps.forEach((d, i) => {
        d.hot = damp(d.hot, ui.dep === i ? 1 : 0, 6, dt);
        d.g.scale.setScalar(1 + 1.3 * d.hot); d.g.rotation.y = now * 0.4 + i;
        (d.line.material as THREE.LineBasicMaterial).opacity = (0.32 + 0.6 * d.hot) * appear;
        d.mat.opacity = (0.55 + 0.45 * d.hot) * appear;
      });
      (orbit.material as THREE.LineBasicMaterial).opacity = 0.16 * appear;
      courts.forEach((c, i) => {
        c.hot = damp(c.hot, ui.court === i ? 1 : 0, 6, dt);
        c.g.scale.setScalar(1 + 1.1 * c.hot); c.g.rotation.set(now * 0.3 + i, now * 0.4, 0);
        c.mat.opacity = (0.5 + 0.5 * c.hot) * appear;
      });
    }

    /* 06 · khoảng lặng */
    calm.visible = s > 4.6 && s < 6.6;
    if (calm.visible) calmItems.forEach((c, i) => { c.m.rotation.y += c.sp * dt; c.m.rotation.x += c.sp * 0.5 * dt; c.m.position.y += Math.sin(now * 0.4 + i) * 0.002; });

    /* 07 · sân khấu cuối: hồ sơ phản ứng theo danh sách giấy tờ bên HTML */
    const finIn = sm(5.85, 6.25, s);
    fin.visible = finIn > 0.002;
    if (fin.visible) {
      const doneN = ui.done.filter(Boolean).length, complete = doneN === NDOC;
      const key = finKey(); if (key !== paintKey) { paintKey = key; try { paintFin(); } catch { /* chữ trên giấy hỏng thì vẫn giữ cảnh 3D */ } }
      finG.scale.setScalar(Math.max(0.001, finIn) * 1.2);
      finG.position.x = damp(finG.position.x, aspect < 1.15 || opt.mobile ? 0.8 : FIL.x, 3, dt);
      const open = clamp(fx.lid / LID_OPEN);
      book.position.x = 1.245 * open; // tâm cuốn sổ luôn nằm giữa bệ, mở hay đóng
      rig.rotation.set(-0.3 + Math.sin(now * 0.5) * 0.025, -0.34 + Math.sin(now * 0.35) * 0.14, 0);
      rig.position.y = 2.75 + Math.sin(now * 0.8) * 0.1 - fx.kick * 0.14;
      fx.kick = damp(fx.kick, 0, 5, dt);

      fx.lit = damp(fx.lit, (doneN / NDOC) * dashes.length, 3.2, dt);
      for (let j = 0; j < dashes.length; j++) dashes[j].material = j < fx.lit - 0.2 ? (complete ? goldHot : gold) : stitch;
      plinthRing.material = complete ? goldHot : gold;

      sheets.forEach((sh, i) => {
        sh.t = damp(sh.t, ui.done[i] ? 1 : 0, 4.5, dt);
        const e = sh.t * sh.t * (3 - 2 * sh.t), arc = Math.sin(Math.PI * e);
        sh.g.position.set(lerp(sh.f.x, sh.o.x, e), lerp(sh.f.y, sh.o.y, e) + arc * 0.9 + Math.sin(now * 1.1 + i * 1.7) * 0.08 * (1 - e), lerp(0.9, 0.05 + i * 0.02, e) + arc * 1.0);
        sh.g.rotation.set(0, lerp(sh.f.ry, 0, e), lerp(sh.f.rz, sh.o.rz, e));
        sh.g.scale.setScalar(lerp(0.72, 1, e));
      });

      fx.lid = damp(fx.lid, complete ? 0 : LID_OPEN, 3.2, dt);
      lid.rotation.y = fx.lid;
      fx.seal = damp(fx.seal, complete && fx.lid > -0.45 ? 1 : 0, 7, dt);
      seal.visible = fx.seal > 0.01;
      if (seal.visible) { const e = 1 - Math.pow(1 - fx.seal, 3); seal.scale.setScalar(1 + (1 - e) * 1.6); seal.position.z = 0.07 + (1 - e) * 1.2; }
      if (fx.seal > 0.9 && !fx.stamped) { fx.stamped = true; fx.ring = 0; fx.kick = 1; }
      if (!complete) fx.stamped = false;
      if (fx.ring < 1) { fx.ring = Math.min(1, fx.ring + dt * 1.1); ring.scale.setScalar(1 + fx.ring * 2.5); waveMat.opacity = (1 - fx.ring) * 0.6; }
      ring.visible = fx.ring < 1;
    }

    /* sương và bụi */
    mistItems.forEach((m, i) => { m.m.position.x = m.x0 + Math.sin(now * 0.05 * m.v * 10 + i) * 3; m.m.lookAt(camPos.x, m.m.position.y, camPos.z); });
    for (let i = 0; i < N; i++) {
      pArr[i * 3] = seeds[i * 4] + Math.sin(now * 0.3 + i) * 0.3; pArr[i * 3 + 1] = (seeds[i * 4 + 1] + now * seeds[i * 4 + 3]) % 16; pArr[i * 3 + 2] = seeds[i * 4 + 2];
    }
    (pg.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    renderer.render(scene, camera);
  }

  function dispose() {
    disposed = true;
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
    for (const t of texs) t.dispose();
    envTex.dispose(); pmrem.dispose();
    renderer.dispose(); renderer.forceContextLoss();
  }

  return { resize, render, dispose };
}