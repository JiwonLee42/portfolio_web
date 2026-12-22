/*
  Water background for the home page (three.js, MIT).
  A pool floor with moving light, floating objects tied to places in the page, and a
  character who follows the reader: she drifts in the side margin and swims
  across to the other side through the open water between two sections.
  1 world unit = 100 CSS px on the z = 0 plane, so page positions map straight to 3D.
  On load she swims in from the left; motion.js waits for "water:swim" to bring in the text.
  With reduced motion the scene is still and only follows the page.
*/
import {
  NeutralToneMapping, CapsuleGeometry, Color, DirectionalLight, Group, HemisphereLight, Mesh,
  MeshPhysicalMaterial, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene,
  InstancedMesh, Matrix4, MeshBasicMaterial, ShaderMaterial, ShadowMaterial, SphereGeometry, TorusGeometry, CylinderGeometry, BufferGeometry,
  Float32BufferAttribute, DoubleSide, Vector3, WebGLRenderer,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const root = document.documentElement;
const sheet = document.querySelector(".sheet");
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const darkQuery = matchMedia("(prefers-color-scheme: dark)");
const isDark = () => (root.dataset.theme ? root.dataset.theme === "dark" : darkQuery.matches);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

let renderer;
try {
  renderer = new WebGLRenderer({ antialias: true, powerPreference: "low-power" });
} catch (e) {
  renderer = null; // the CSS gradient stays
}
if (renderer && sheet) start();

function start() {
  const holder = document.createElement("div");
  holder.className = "water";
  holder.setAttribute("aria-hidden", "true");
  holder.append(renderer.domElement);
  sheet.prepend(holder);

  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;

  const scene = new Scene();
  const camera = new PerspectiveCamera(28, 1, 0.1, 100);
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const sky = new HemisphereLight("#ffffff", "#7cc4f5", 1.2);
  const sun = new DirectionalLight("#fff6e6", 2.2);
  sun.position.set(-5, 7, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 6;
  scene.add(sky, sun);

  // ---------- pool floor ----------
  const RIPPLES = 10;
  const uniforms = {
    uTime: { value: 0 },
    uScroll: { value: 0 },
    uDepth: { value: 0 },
    uRush: { value: 0 },
    uTop: { value: new Color() },
    uDeep: { value: new Color() },
    uLight: { value: new Color() },
    uGain: { value: 1 },
    uRipples: { value: Array.from({ length: RIPPLES }, () => new Vector3(0, 0, -99)) }, // x, page y, start time
  };
  const floor = new Mesh(
    new PlaneGeometry(1, 1),
    new ShaderMaterial({
      uniforms,
      toneMapped: false,
      vertexShader: /* glsl */ `
        varying vec2 vPos;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vPos = w.xy;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec2 vPos;
        uniform float uTime, uScroll, uDepth, uRush, uGain;
        uniform vec3 uTop, uDeep, uLight;
        uniform vec3 uRipples[${RIPPLES}];
        // Tileable water caustics, after Dave Hoskins / joltz0r (shadertoy MdlXz8).
        float caustic(vec2 uv, float t) {
          vec2 p = mod(uv * 6.28318, 6.28318) - 250.0;
          vec2 i = p;
          float c = 1.0;
          for (int n = 0; n < 4; n++) {
            float k = t * (1.0 - 3.5 / float(n + 1));
            i = p + vec2(cos(k - i.x) + sin(k + i.y), sin(k - i.y) + cos(k + i.x));
            c += 1.0 / length(vec2(p.x / (sin(i.x + k) / 0.005), p.y / (cos(i.y + k) / 0.005)));
          }
          c = 1.17 - pow(c / 4.0, 1.4);
          return pow(abs(c), 8.0);
        }
        void main() {
          vec2 p = vPos - vec2(0.0, uScroll);
          float ring = 0.0;
          for (int n = 0; n < ${RIPPLES}; n++) {
            float age = uTime - uRipples[n].z;
            if (age > 2.4) continue;
            vec2 d = p - uRipples[n].xy;
            float r = length(d);
            float w = exp(-pow((r - age * 1.7) * 4.5, 2.0)) * (1.0 - age / 2.4);
            p += normalize(d + 1e-4) * w * 0.22;
            ring += w;
          }
          p += vec2(sin(p.y * 1.3 + uTime * 0.7), cos(p.x * 1.1 + uTime * 0.6)) * (0.05 + uRush * 0.12);
          float c = min(1.0, caustic(p * 0.17, uTime * 0.45 + 23.0)) * 0.75 + min(1.0, caustic(p * 0.1 + 0.37, uTime * 0.3 + 7.0)) * 0.35;
          vec3 col = mix(uTop, uDeep, clamp(uDepth + sin(p.x * 0.4 + p.y * 0.25) * 0.08, 0.0, 1.0));
          col = mix(col, uLight, clamp(c * uGain * (1.0 + uRush * 0.5) + ring * 0.35 * uGain, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    })
  );
  const FLOOR_Z = -2.4;
  floor.position.z = FLOOR_Z;
  const shade = new Mesh(new PlaneGeometry(1, 1), new ShadowMaterial({ color: "#0a4d8c", opacity: 0.26 }));
  shade.position.z = FLOOR_Z + 0.02;
  shade.receiveShadow = true;
  scene.add(floor, shade);

  function paintTheme() {
    const d = isDark();
    uniforms.uTop.value.set(d ? "#0b2a42" : "#bfe7f8");
    uniforms.uDeep.value.set(d ? "#061a2b" : "#6fbfe9");
    uniforms.uLight.value.set(d ? "#4aa8e6" : "#ffffff");
    uniforms.uGain.value = d ? 0.42 : 0.95;
    sky.intensity = d ? 0.5 : 1.0;
    sun.intensity = d ? 1.5 : 2.2;
    scene.environmentIntensity = d ? 0.4 : 0.55;
    shade.material.opacity = d ? 0.5 : 0.26;
    shade.material.color.set(d ? "#00060d" : "#0a4d8c");
  }

  // ---------- objects ----------
  const mats = {};
  const vinyl = (c) =>
    (mats[c] ??= new MeshPhysicalMaterial({ color: c, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.18 }));
  const matte = (c) => (mats["m" + c] ??= new MeshPhysicalMaterial({ color: c, roughness: 0.62, sheen: 0.4 }));
  const add = (parent, geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) => {
    const m = new Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  const ball = new SphereGeometry(1, 40, 28);
  const slab = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 4, r);

  // striped swim ring: arcs of one torus
  function ring(a, b, R = 1, r = 0.34, n = 8) {
    const g = new Group();
    for (let i = 0; i < n; i++) {
      const arc = new Mesh(new TorusGeometry(R, r, 24, 12, (Math.PI * 2) / n), vinyl(i % 2 ? a : b));
      arc.rotation.z = (i * Math.PI * 2) / n;
      arc.castShadow = true;
      g.add(arc);
    }
    return g;
  }
  function beachBall() {
    const g = new Group();
    ["#ff5d6c", "#ffffff", "#ffc93c", "#ffffff", "#2f86ff", "#ffffff"].forEach((c, i) =>
      add(g, new SphereGeometry(1, 12, 28, (i * Math.PI) / 3, Math.PI / 3), vinyl(c))
    );
    add(g, ball, vinyl("#ffffff"), 0, 0.97, 0, 0.17, 0.05, 0.17);
    return g;
  }
  function turtle() {
    const g = new Group();
    const skin = vinyl("#a8e39a");
    add(g, ball, vinyl("#2fa866"), 0, 0, 0.1, 0.88, 0.98, 0.5);
    add(g, ball, vinyl("#d9f5b8"), 0, 0, -0.08, 0.98, 1.08, 0.3);
    [[0, 0.05, 0.32], [0.42, 0.34, 0.2], [-0.42, 0.34, 0.2], [0.42, -0.34, 0.2], [-0.42, -0.34, 0.2], [0, -0.62, 0.17], [0, 0.64, 0.17]].forEach(([x, y, s]) => {
      const z = 0.1 + 0.5 * Math.sqrt(1 - (x / 0.88) ** 2 - (y / 0.98) ** 2);
      add(g, ball, vinyl("#58cc85"), x, y, z - 0.03, s, s, 0.09);
    });
    add(g, ball, skin, 0, 1.28, 0.16, 0.42, 0.44, 0.4);
    [-1, 1].forEach((s) => {
      add(g, ball, vinyl("#1c2430"), s * 0.2, 1.44, 0.46, 0.075, 0.095, 0.06);
      const flip = add(g, ball, skin, s * 1.02, 0.5, -0.05, 0.5, 0.22, 0.12);
      flip.rotation.z = s * 0.6;
      const back = add(g, ball, skin, s * 0.7, -0.86, -0.05, 0.34, 0.18, 0.1);
      back.rotation.z = -s * 0.8;
      g.userData[s < 0 ? "left" : "right"] = flip;
    });
    g.userData.move = (t) => {
      g.userData.left.rotation.z = -0.6 + Math.sin(t * 2.4) * 0.35;
      g.userData.right.rotation.z = 0.6 - Math.sin(t * 2.4) * 0.35;
    };
    return g;
  }
  function book() {
    const g = new Group();
    [-1, 1].forEach((s) => {
      const half = new Group();
      half.rotation.y = -s * 0.42;
      add(half, slab(1.12, 1.6, 0.12, 0.05), vinyl("#2458e6"), s * 0.56, 0, -0.12);
      add(half, slab(1.0, 1.46, 0.2, 0.05), matte("#fffdf6"), s * 0.5, 0, 0.02);
      for (let i = 0; i < 4; i++) add(half, slab(i === 3 ? 0.4 : 0.68, 0.07, 0.03, 0.012), matte(i ? "#b9cdf2" : "#ffc93c"), s * 0.5 - (i === 3 ? 0.14 : 0), 0.42 - i * 0.27, 0.125);
      g.add(half);
    });
    return g;
  }
  function chain() {
    const g = new Group();
    const link = (c, x, rx) => {
      const l = add(g, new TorusGeometry(0.52, 0.19, 24, 48), vinyl(c), x, 0, 0, 1.35, 1, 1);
      l.rotation.x = rx;
    };
    link("#7b4dff", -0.55, 0.35);
    link("#c9b5ff", 0.55, -1.1);
    return g;
  }
  function medal() {
    const g = new Group();
    const gold = new MeshPhysicalMaterial({ color: "#ffbe2e", roughness: 0.22, metalness: 0.55, clearcoat: 0.6 });
    [-1, 1].forEach((s) => (add(g, slab(0.36, 1.1, 0.08, 0.03), vinyl(s < 0 ? "#2f86ff" : "#ff5d6c"), s * 0.28, 0.85, -0.08).rotation.z = -s * 0.42));
    add(g, new CylinderGeometry(0.78, 0.78, 0.2, 48), gold).rotation.x = Math.PI / 2;
    add(g, new TorusGeometry(0.74, 0.1, 20, 56), gold);
    add(g, ball, vinyl("#fff2c4"), 0, 0, 0.1, 0.34, 0.34, 0.1);
    return g;
  }
  function paperBoat() {
    const g = new Group();
    const v = [
      [-1.5, 0.35, 0], [1.5, 0.35, 0], [-0.75, -0.5, 0], [0.75, -0.5, 0], [0, 0.1, 0.55], [0, -0.5, 0.32], [0, 0.1, -0.55], [0, -0.5, -0.32], [0, 1.1, 0], [-0.8, 0.05, 0.05], [0.8, 0.05, 0.05],
    ];
    const f = [[0, 2, 4], [2, 5, 4], [4, 5, 3], [4, 3, 1], [0, 6, 2], [2, 6, 7], [6, 3, 7], [6, 1, 3], [9, 4, 8], [4, 10, 8], [9, 8, 6], [6, 8, 10]];
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(f.flat().flatMap((i) => v[i]), 3));
    geo.computeVertexNormals();
    add(g, geo, new MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.75, side: DoubleSide, flatShading: true }));
    return g;
  }

  // long black hair, brown hoodie, jeans, sneakers
  function person() {
    const g = new Group();
    const body = new Group();
    const head = new Group();
    g.add(body);
    body.add(head);
    body.scale.setScalar(0.86);
    body.position.y = 0.16;
    const HAIR = new MeshPhysicalMaterial({ color: "#17141a", roughness: 0.38, clearcoat: 0.35, clearcoatRoughness: 0.4 });
    const SKIN = matte("#ffd9c4");
    const HOODIE = matte("#8a5a3c");
    const SEAM = matte("#724829");
    const CORD = matte("#f4e6d4");
    const JEANS = matte("#6f97c9");
    // hoodie: body, hem, pocket, hood behind the neck, drawstrings
    add(body, new CapsuleGeometry(0.4, 0.36, 8, 28), HOODIE, 0, 0.04, 0, 1.04, 1, 0.84);
    add(body, new TorusGeometry(0.36, 0.075, 14, 40), SEAM, 0, -0.38, 0, 1.04, 0.86, 1).rotation.x = Math.PI / 2;
    add(body, slab(0.46, 0.24, 0.1, 0.05), SEAM, 0, -0.17, 0.3);
    add(body, new TorusGeometry(0.33, 0.13, 16, 40), HOODIE, 0, 0.5, -0.02, 1.1, 0.95, 0.9).rotation.x = Math.PI / 2 - 0.25;
    [-1, 1].forEach((s) => {
      add(body, new CapsuleGeometry(0.02, 0.24, 4, 10), CORD, s * 0.12, 0.24, 0.37).rotation.z = s * 0.08;
      add(body, ball, CORD, s * 0.13, 0.1, 0.375, 0.034);
    });
    const arms = [-1, 1].map((s) => {
      const a = new Group();
      a.position.set(s * 0.36, 0.32, 0.04);
      add(a, new CapsuleGeometry(0.135, 0.4, 6, 18), HOODIE, s * 0.2, -0.2, 0.06).rotation.z = s * 0.78;
      add(a, ball, SEAM, s * 0.36, -0.36, 0.06, 0.135);
      add(a, ball, SKIN, s * 0.43, -0.43, 0.07, 0.115);
      body.add(a);
      return a;
    });
    const legs = [-1, 1].map((s) => {
      const l = new Group();
      l.position.set(s * 0.19, -0.42, 0);
      add(l, new CapsuleGeometry(0.165, 0.36, 6, 18), JEANS, 0, -0.24, 0);
      add(l, ball, matte("#ffffff"), 0, -0.56, 0.08, 0.18, 0.13, 0.26);
      add(l, ball, matte("#d8e4ee"), 0, -0.63, 0.08, 0.185, 0.06, 0.265);
      body.add(l);
      return l;
    });
    // head
    head.position.y = 1.12;
    add(head, ball, SKIN, 0, 0, 0, 0.64, 0.6, 0.58);
    add(head, ball, HAIR, 0, 0.09, -0.13, 0.73, 0.68, 0.64);
    add(head, new CapsuleGeometry(0.5, 0.75, 8, 28), HAIR, 0, -0.52, -0.3, 1.22, 1, 0.62);
    [-1, 1].forEach((s) => {
      // centre-parted fringe and side locks
      const f = add(head, ball, HAIR, s * 0.3, 0.38, 0.33, 0.36, 0.2, 0.3);
      f.rotation.z = -s * 0.62;
      const lock = add(head, new CapsuleGeometry(0.13, 0.85, 6, 16), HAIR, s * 0.6, -0.32, 0.12, 1, 1, 1.2);
      lock.rotation.z = s * 0.06;
      add(head, ball, matte("#241c22"), s * 0.23, -0.06, 0.535, 0.078, 0.11, 0.05);
      add(head, ball, vinyl("#ffffff"), s * 0.23 + 0.025, -0.02, 0.58, 0.026, 0.032, 0.015);
      add(head, ball, matte("#ffb3ab"), s * 0.36, -0.22, 0.47, 0.09, 0.05, 0.04);
    });
    const smile = add(head, new TorusGeometry(0.075, 0.016, 8, 20, Math.PI), matte("#c4545a"), 0, -0.2, 0.56);
    smile.rotation.z = Math.PI;
    // Drifting when idle; backstroke when busy (we look down at the pool, so her face stays visible).
    g.userData.move = (t, busy) => {
      head.rotation.z = Math.sin(t * 1.1) * 0.05;
      head.rotation.x = 0.04 + Math.sin(t * 0.9) * 0.03;
      arms.forEach((a, i) => {
        const s = i ? 1 : -1;
        a.rotation.z = s * mix(0.42 + Math.sin(t * 1.4 + i * 0.6) * 0.16, 1.15 + Math.sin(t * 8 + i * Math.PI) * 1.15, busy);
      });
      legs.forEach((l, i) => {
        l.rotation.x = mix(Math.sin(t * 1.3 + i * 2) * 0.16, Math.sin(t * 13 + i * Math.PI) * 0.55, busy);
        l.rotation.z = (i ? 1 : -1) * mix(0.14, 0.06, busy);
      });
    };
    return g;
  }

  // Each float belongs to a place in the page: `at` element, offset in px from its top,
  // where it starts and ends across the screen (0..1), size in units, spin per screen.
  const floats = [
    { make: beachBall, at: "#top", dy: 610, from: 0.045, to: 0.09, size: 0.5, spin: 2.4 },
    { make: () => ring("#ffc93c", "#ffffff"), at: "#top", dy: 520, from: 0.955, to: 0.88, size: 0.5, spin: 1.2 },
    { make: turtle, at: "#projects", dy: -130, from: 0.12, to: 0.72, size: 0.5, spin: 0.5 },
    { make: book, at: "#projects", dy: -175, from: 0.5, to: 0.95, size: 0.52, spin: 0.9 },
    { make: chain, at: "#skills", dy: -140, from: 0.88, to: 0.26, size: 0.5, spin: 2.2 },
    { make: beachBall, at: "#skills", dy: 900, from: 0.96, to: 0.95, size: 0.42, spin: 4 },
    { make: () => ring("#43c7a0", "#ffffff"), at: "#activity-row", dy: -140, from: 0.12, to: 0.74, size: 0.42, spin: 2 },
    { make: medal, at: "#awards", dy: -150, from: 0.88, to: 0.26, size: 0.58, spin: 3.14 },
    { make: paperBoat, at: "#blog", dy: -140, from: 0.14, to: 0.74, size: 0.5, spin: 0.6 },
  ]
    .map((f, i) => ({ ...f, i, el: document.querySelector(f.at) }))
    .filter((f) => f.el)
    .map((f) => {
      f.obj = f.make();
      f.obj.scale.setScalar(f.size);
      scene.add(f.obj);
      return f;
    });
  const me = person();
  scene.add(me);
  // splash drops thrown up while she paddles
  const DROPS = 70;
  const spray = new InstancedMesh(new SphereGeometry(1, 10, 8), new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.9 }), DROPS);
  spray.frustumCulled = false;
  scene.add(spray);
  const drops = Array.from({ length: DROPS }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0 }));
  const m4 = new Matrix4();
  let nextDrop = 0;
  function splash(x, y, dir, n) {
    for (let i = 0; i < n; i++) {
      Object.assign(drops[nextDrop++ % DROPS], {
        life: 1, x: x - dir * (0.5 + Math.random() * 0.5), y: y + (Math.random() - 0.5) * 0.7, z: 0.4,
        vx: -dir * (0.8 + Math.random() * 2.2), vy: (Math.random() - 0.35) * 2.6, vz: 1 + Math.random() * 2, r: 0.025 + Math.random() * 0.06,
      });
    }
  }
  function moveDrops(dt) {
    drops.forEach((d, i) => {
      d.life = Math.max(0, d.life - dt * 1.5);
      d.vz -= dt * 5;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      const k = d.r * Math.sin(Math.min(1, d.life * 1.6) * Math.PI * 0.5);
      m4.makeScale(k, k, k).setPosition(d.x, d.y, d.z);
      spray.setMatrixAt(i, m4);
    });
    spray.instanceMatrix.needsUpdate = true;
  }
  const heroGrid = document.querySelector(".hf-grid");
  const photo = document.querySelector(".hf-photo");
  const lines = document.querySelectorAll(".hero-first .display .line");
  const crossings = ["#intro", "#projects", "#skills", "#activity-row", "#awards", "#blog"]
    .map((s) => document.querySelector(s))
    .filter(Boolean);

  // ---------- size ----------
  let w = 1;
  let h = 1;
  let textRight = 0;
  let quality = 1;
  function resize() {
    w = holder.clientWidth;
    h = holder.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5) * quality);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.z = h / 200 / Math.tan((camera.fov * Math.PI) / 360);
    camera.updateProjectionMatrix();
    const grow = ((camera.position.z - FLOOR_Z) / camera.position.z) * 1.12;
    [floor, shade].forEach((m) => m.scale.set((w / 100) * grow, (h / 100) * grow, 1));
    const s = sun.shadow.camera;
    s.left = -w / 170;
    s.right = w / 170;
    s.top = h / 150;
    s.bottom = -h / 150;
    s.far = 40;
    s.updateProjectionMatrix();
    textRight = 0;
    lines.forEach((line) => {
      const r = document.createRange();
      r.selectNodeContents(line);
      textRight = Math.max(textRight, r.getBoundingClientRect().right);
    });
  }

  // ---------- frame ----------
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const pos = { x: 0, y: 0, ready: false };
  let time = 0;
  let rush = 0;
  let lastScroll = scrollY;
  let lastRipple = 0;
  let slot = 0;
  const SWIM = 2.3; // seconds
  let swim = still || scrollY > innerHeight * 0.4 || location.hash.length > 1 ? 1 : 0; // 0..1, done at 1
  let announced = false;
  const FLOOR_SPEED = 0.72; // the floor is further away, so it scrolls slower than the page
  const worldX = (px) => (px - w / 2) / 100;
  const worldY = (px) => (h / 2 - px) / 100;
  function ripple(px, py) {
    const k = (camera.position.z - FLOOR_Z) / camera.position.z;
    uniforms.uRipples.value[slot++ % RIPPLES].set(worldX(px) * k, worldY(py) * k - uniforms.uScroll.value, time);
  }

  function frame(dt) {
    time += dt;
    const y = scrollY;
    const top = holder.getBoundingClientRect().top;
    const v = dt ? (y - lastScroll) / dt / h : 0; // screens per second
    lastScroll = y;
    rush = mix(rush, clamp(v, -3, 3), dt ? 1 - Math.exp(-dt * 6) : 0);
    const speed = Math.min(1, Math.abs(rush));
    pointer.x = mix(pointer.x, pointer.tx, 0.06);
    pointer.y = mix(pointer.y, pointer.ty, 0.06);

    uniforms.uTime.value = time;
    uniforms.uScroll.value = (y * (still ? 1 : FLOOR_SPEED)) / 100;
    uniforms.uDepth.value = clamp(y / Math.max(1, sheet.offsetHeight - h));
    uniforms.uRush.value = speed;

    const small = w < 760;
    for (const f of floats) {
      const sy = f.el.getBoundingClientRect().top - top + f.dy;
      const seen = sy > -260 && sy < h + 260;
      f.obj.visible = seen && !(small && f.at === "#top");
      if (!f.obj.visible) continue;
      const p = still ? 0.5 : clamp(1 - sy / h, -0.3, 1.3); // 0 at the bottom of the screen, 1 at the top
      const k = smooth(0.05, 0.75, p);
      const bob = Math.sin(time * 1.25 + f.i * 1.9);
      f.obj.position.set(worldX(mix(f.from, f.to, k) * w) - pointer.x * 0.12, worldY(sy) + bob * 0.09, -0.9 + Math.sin(p * Math.PI) * 0.4 + bob * 0.06);
      f.obj.scale.setScalar(f.size * (small ? 0.72 : 1) * mix(0.82, 1.12, Math.sin(clamp(p) * Math.PI)));
      f.obj.rotation.set(-0.35 + rush * 0.35 + bob * 0.09, (p - 0.5) * f.spin + pointer.x * 0.25, Math.sin(time * 0.8 + f.i) * 0.12 + (p - 0.5) * 0.5);
      if (f.obj.userData.move) f.obj.userData.move(time);
    }

    // the character
    const gap = small ? 230 : 300; // open water between panels, see water.css
    const margin = Math.max(0, (w - Math.min(w, 1080)) / 2);
    let x;
    let ty;
    let size;
    let busy = 0;
    let face = 0;
    const grid = heroGrid.getBoundingClientRect();
    const pic = photo.getBoundingClientRect();
    const room = pic.left - textRight;
    const wide = room > 190;
    const homeX = wide ? (textRight + pic.left) / 2 + 6 : (pic.right + w) / 2;
    const homeY = wide ? grid.top - top + 162 : pic.top - top + pic.height * 0.62;
    const homeSize = wide ? clamp(room / 250, 0.75, 1.02) : clamp((w - pic.right) / 235, 0.4, 0.7);
    const rideSize = clamp(margin / 245, 0.46, 0.8);
    const sideX = (s) => (s > 0 ? w - Math.max(margin / 2, 34) : Math.max(margin / 2, 34));
    // Leaves the hero for the right margin, then swaps sides in every gap.
    let side = 1;
    const leave = still ? 0 : smooth(0, h * 0.55, y);
    x = mix(homeX, sideX(1), leave);
    ty = mix(homeY + (still ? 0 : y * leave), h * 0.6, leave);
    size = mix(homeSize, rideSize, leave);
    if (!still) {
      crossings.slice(1).forEach((el) => {
        const gy = el.getBoundingClientRect().top - top - gap / 2 + 42;
        const c = smooth(h * 0.95, h * 0.2, gy);
        if (c <= 0) return;
        const arc = Math.sin(c * Math.PI);
        x = mix(sideX(side), sideX(-side), c);
        ty = mix(h * 0.6, gy, Math.min(1, arc * 1.8));
        size = mix(rideSize, small ? 0.72 : 0.95, arc);
        busy = arc;
        face = -side * arc;
        side = -side;
      });
    } else if (y > h) me.visible = false;
    let twirl = 0;
    const swimming = swim < 1;
    if (swimming) {
      swim = Math.min(1, swim + dt / SWIM);
      const p = 1 - (1 - swim) ** 2.4;
      x = mix(-190, x, p);
      ty = mix(h * (wide ? 0.66 : 0.56), ty, wide ? smooth(0, 1, p) : smooth(0.4, 1, swim)) + Math.sin(swim * 13) * 20 * (1 - swim);
      size = mix(homeSize * 1.55, size, smooth(0.2, 1, p));
      busy = 1 - smooth(0.72, 0.95, swim);
      face = busy;
      twirl = smooth(0.62, 1, swim) * Math.PI * 2;
    }
    if (!announced && swim > 0.2) {
      announced = true;
      window.__waterSwim = true;
      dispatchEvent(new Event("water:swim"));
    }
    const ease = swimming || !pos.ready || still ? 1 : 1 - Math.exp(-dt * 9);
    pos.x = mix(pos.x, x, ease);
    pos.y = mix(pos.y, ty, ease);
    pos.ready = true;
    const bob = Math.sin(time * 1.5);
    me.position.set(worldX(pos.x), worldY(pos.y) + bob * 0.08, 1);
    me.scale.setScalar(size);
    me.rotation.set(0.12 + rush * 0.3 - pointer.y * 0.12, face * 0.3 + twirl + pointer.x * 0.4, Math.sin(time * 0.9) * 0.09 - face * 1.15);
    me.userData.move(time, busy);

    if (!still && time - lastRipple > (swimming ? 0.22 : busy > 0.2 ? 0.45 : 1.9)) {
      lastRipple = time;
      ripple(pos.x, pos.y + 40 * size);
    }
    if (busy > 0.35 && dt && Math.random() < dt * 34) splash(me.position.x, me.position.y, Math.sign(face) || 1, swimming ? 3 : 1);
    moveDrops(dt);
    renderer.render(scene, camera);
  }

  // ---------- run ----------
  paintTheme();
  resize();
  const redraw = () => still && frame(0);
  new ResizeObserver(() => {
    resize();
    redraw();
  }).observe(holder);
  if (document.fonts) document.fonts.ready.then(() => (resize(), redraw()));
  new MutationObserver(() => (paintTheme(), redraw())).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  darkQuery.addEventListener("change", () => (paintTheme(), redraw()));

  frame(0);
  holder.classList.add("is-on");
  if (still) {
    addEventListener("scroll", () => ((me.visible = true), redraw()), { passive: true });
    return;
  }

  let lastX = 0;
  let lastY = 0;
  addEventListener(
    "pointermove",
    (e) => {
      pointer.tx = (e.clientX / w) * 2 - 1;
      pointer.ty = 1 - (e.clientY / h) * 2;
      if (Math.hypot(e.clientX - lastX, e.clientY - lastY) < 110) return;
      lastX = e.clientX;
      lastY = e.clientY;
      ripple(e.clientX, e.clientY);
    },
    { passive: true }
  );
  let visible = true;
  new IntersectionObserver(([entry]) => (visible = entry.isIntersecting)).observe(holder);
  let last = 0;
  let slow = 0.016;
  let settle = performance.now() + 3000;
  requestAnimationFrame(function loop(t) {
    const dt = Math.min(0.05, (t - last) / 1000 || 0);
    last = t;
    if (visible) {
      frame(dt);
      // Slow GPU: render fewer pixels rather than dropping frames.
      slow = mix(slow, dt, 0.04);
      if (slow > 0.021 && quality > 0.7 && t > settle) {
        quality -= 0.17;
        slow = 0.016;
        settle = t + 1500;
        resize();
      }
    }
    requestAnimationFrame(loop);
  });
}
