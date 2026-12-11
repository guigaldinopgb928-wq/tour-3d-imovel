import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import "./styles.css";

const app = document.querySelector("#app");
app.innerHTML = `
  <canvas id="tourCanvas" aria-label="Tour 3D jogavel do imovel"></canvas>
  <div class="hud">
    <div class="hud__brand">
      <strong>Tour 3D</strong>
      <span id="zoneLabel">Fachada</span>
    </div>
    <div class="hud__keys" aria-hidden="true">
      <span>W</span><span>A</span><span>S</span><span>D</span><span>E</span><span class="wide">SPACE</span>
    </div>
  </div>
  <button class="enter" id="enterButton" type="button">
    <strong>Entrar no tour</strong>
    <span>WASD para andar, mouse para olhar, Espaco pula, E abre portas</span>
  </button>
  <div class="action-hint" id="actionHint" aria-live="polite">E - abrir/fechar porta</div>
  <div class="crosshair" aria-hidden="true"></div>
`;

const canvas = document.querySelector("#tourCanvas");
const enterButton = document.querySelector("#enterButton");
const zoneLabel = document.querySelector("#zoneLabel");
const actionHint = document.querySelector("#actionHint");

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xc5d4dc);
scene.fog = new THREE.Fog(0xc5d4dc, 42, 92);

const camera = new THREE.PerspectiveCamera(
  72,
  window.innerWidth / window.innerHeight,
  0.1,
  130
);
camera.position.set(0.95, 1.65, -15);
camera.rotation.order = "YXZ";

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: "high-performance"
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const clock = new THREE.Clock();
const colliders = [];
const dynamicWater = [];
const interactiveDoors = [];
const clouds = [];
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const zoneBounds = [
  { label: "Fachada", minX: -22, maxX: 22, minZ: -28, maxZ: -6.2 },
  { label: "Sala integrada", minX: -8.8, maxX: 2.2, minZ: -5.9, maxZ: 1.8 },
  { label: "Cozinha gourmet", minX: -8.8, maxX: 2.2, minZ: 1.8, maxZ: 6.8 },
  { label: "Corredor", minX: 2.1, maxX: 4.3, minZ: -4.6, maxZ: 6.5 },
  { label: "Quarto principal", minX: 4.2, maxX: 8.8, minZ: -5.7, maxZ: -0.7 },
  { label: "Banheiro", minX: 4.2, maxX: 8.8, minZ: -0.7, maxZ: 2.2 },
  { label: "Segundo quarto", minX: 4.2, maxX: 8.8, minZ: 2.2, maxZ: 6.5 },
  { label: "Deck e piscina", minX: -11.5, maxX: 3.5, minZ: 6.6, maxZ: 18 }
];

const keys = new Set();
const player = {
  eyeHeight: 1.65,
  radius: 0.34,
  speed: 4.1,
  runSpeed: 6.1,
  gravity: 15,
  jumpPower: 5.3,
  verticalVelocity: 0,
  onGround: true,
  yaw: Math.PI,
  pitch: 0
};
camera.rotation.y = player.yaw;
let jumpQueued = false;

function rand() {
  rand.seed = (rand.seed * 1664525 + 1013904223) >>> 0;
  return rand.seed / 4294967296;
}
rand.seed = 4819;

function canvasTexture(draw, repeatX = 1, repeatY = 1, size = 512) {
  const source = document.createElement("canvas");
  source.width = size;
  source.height = size;
  const ctx = source.getContext("2d");
  draw(ctx, source.width, source.height);
  const tex = new THREE.CanvasTexture(source);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

function noiseFill(ctx, w, h, colors, alpha = 0.55, step = 3) {
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      ctx.globalAlpha = alpha * (0.25 + rand() * 0.75);
      ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
      ctx.fillRect(x, y, step, step);
    }
  }
  ctx.globalAlpha = 1;
}

function stuccoTexture(base = "#deded5", tint = "#f2f1e9", repeat = 4) {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    noiseFill(ctx, w, h, [base, tint, "#bfc1bb", "#ffffff"], 0.35, 2);
    for (let i = 0; i < 160; i += 1) {
      ctx.strokeStyle = "rgba(95, 97, 91, .12)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      const x = rand() * w;
      const y = rand() * h;
      ctx.moveTo(x, y);
      ctx.lineTo(x + 35 - rand() * 70, y + 18 - rand() * 36);
      ctx.stroke();
    }
  }, repeat, repeat);
}

function marbleTexture(base = "#f7f6f0", vein = "rgba(142, 151, 147, .46)", repeat = 6, grid = true) {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 110; i += 1) {
      const x = rand() * w;
      const y = rand() * h;
      ctx.strokeStyle = i % 6 === 0 ? "rgba(78, 83, 80, .22)" : vein;
      ctx.globalAlpha = 0.16 + rand() * 0.36;
      ctx.lineWidth = 0.8 + rand() * 2.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(
        x + 70 - rand() * 140,
        y + 40 - rand() * 80,
        x + 140 - rand() * 280,
        y + 100 - rand() * 200,
        x + 240 - rand() * 480,
        y + 170 - rand() * 340
      );
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (grid) {
      ctx.strokeStyle = "rgba(120, 124, 120, .22)";
      ctx.lineWidth = 2;
      for (let x = 0; x <= w; x += w / 2) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y <= h; y += h / 2) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    }
  }, repeat, repeat);
}

function stackedStoneTexture() {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#3a2c24";
    ctx.fillRect(0, 0, w, h);
    const colors = ["#5b3b2a", "#744a32", "#8a6544", "#2c2723", "#a06d43"];
    const rowH = 34;
    for (let y = 0; y < h + rowH; y += rowH) {
      let x = (Math.floor(y / rowH) % 2) * -42;
      while (x < w) {
        const bw = 46 + rand() * 70;
        ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
        ctx.fillRect(x + 2, y + 2, bw - 4, rowH - 4);
        ctx.strokeStyle = "rgba(0,0,0,.28)";
        ctx.strokeRect(x + 2, y + 2, bw - 4, rowH - 4);
        x += bw;
      }
    }
    noiseFill(ctx, w, h, ["#ffffff", "#000000"], 0.08, 4);
  }, 2, 3);
}

function woodTexture() {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#9b6844";
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 44) {
      ctx.fillStyle = y % 88 === 0 ? "#b47d55" : "#7d5438";
      ctx.fillRect(0, y, w, 31);
      ctx.strokeStyle = "rgba(43, 23, 10, .42)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, y + 35);
      ctx.lineTo(w, y + 35);
      ctx.stroke();
    }
    for (let i = 0; i < 130; i += 1) {
      ctx.strokeStyle = rand() > 0.45 ? "rgba(245, 217, 165, .18)" : "rgba(45, 26, 14, .2)";
      ctx.beginPath();
      const y = rand() * h;
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.3, y + rand() * 28, w * 0.7, y - rand() * 28, w, y);
      ctx.stroke();
    }
  }, 6, 6);
}

function grassTexture() {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#6b9a5f";
    ctx.fillRect(0, 0, w, h);
    noiseFill(ctx, w, h, ["#78ab66", "#5f8c53", "#8dbd75", "#4d7846", "#b4a567"], 0.18, 5);
    for (let i = 0; i < 36; i += 1) {
      const x = rand() * w;
      const y = rand() * h;
      const radiusX = 28 + rand() * 96;
      const radiusY = 12 + rand() * 38;
      ctx.fillStyle = rand() > 0.58 ? "rgba(178, 154, 93, .18)" : "rgba(58, 105, 50, .16)";
      ctx.beginPath();
      ctx.ellipse(x, y, radiusX, radiusY, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 820; i += 1) {
      const tone = rand();
      ctx.strokeStyle =
        tone > 0.72 ? "rgba(223, 211, 145, .26)" : tone > 0.36 ? "rgba(48, 91, 42, .28)" : "rgba(127, 184, 105, .32)";
      ctx.lineWidth = 0.6 + rand() * 1.2;
      ctx.beginPath();
      const x = rand() * w;
      const y = rand() * h;
      ctx.moveTo(x, y + 2);
      ctx.lineTo(x + 18 - rand() * 36, y - 4 - rand() * 10);
      ctx.stroke();
    }
  }, 7, 7, 1024);
}

function darkStoneTexture() {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#0d0f0f";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 130; i += 1) {
      ctx.strokeStyle = i % 3 === 0 ? "rgba(238,238,232,.42)" : "rgba(110,110,108,.18)";
      ctx.lineWidth = 0.8 + rand() * 2;
      ctx.beginPath();
      const x = rand() * w;
      const y = rand() * h;
      ctx.moveTo(x, y);
      ctx.lineTo(x + 190 - rand() * 380, y + 230 - rand() * 460);
      ctx.stroke();
    }
  }, 3, 2);
}

function paverTexture() {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#d3d0c5";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(92, 95, 87, .35)";
    ctx.lineWidth = 4;
    for (let x = 0; x < w; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 20, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 120) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    noiseFill(ctx, w, h, ["#eeeae0", "#bdb9ae", "#ffffff"], 0.12, 3);
  }, 3, 8);
}

function fabricTexture(color = "#c9c4b8") {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i += 1) {
      ctx.globalAlpha = 0.18 + rand() * 0.18;
      ctx.strokeStyle = rand() > 0.5 ? "#ffffff" : "#2d3330";
      ctx.beginPath();
      const x = rand() * w;
      const y = rand() * h;
      ctx.moveTo(x, y);
      ctx.lineTo(x + 18, y + 1);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }, 2, 2);
}

function cloudTexture() {
  const source = document.createElement("canvas");
  source.width = 512;
  source.height = 256;
  const ctx = source.getContext("2d");
  ctx.clearRect(0, 0, source.width, source.height);
  for (let i = 0; i < 10; i += 1) {
    const x = 40 + rand() * 430;
    const y = 96 + rand() * 74;
    const r = 44 + rand() * 92;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, "rgba(132,145,149,.22)");
    gradient.addColorStop(0.72, "rgba(132,145,149,.11)");
    gradient.addColorStop(1, "rgba(132,145,149,0)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 18; i += 1) {
    const x = 70 + rand() * 360;
    const y = 70 + rand() * 100;
    const r = 34 + rand() * 64;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, "rgba(255,255,255,.9)");
    gradient.addColorStop(0.65, "rgba(255,255,255,.46)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(source);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function skyDomeTexture() {
  const source = document.createElement("canvas");
  source.width = 1024;
  source.height = 512;
  const ctx = source.getContext("2d");
  const gradient = ctx.createLinearGradient(0, 0, 0, source.height);
  gradient.addColorStop(0, "#86abc4");
  gradient.addColorStop(0.42, "#bfcfd5");
  gradient.addColorStop(0.76, "#dce4e1");
  gradient.addColorStop(1, "#eef1e9");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, source.width, source.height);

  const sun = ctx.createRadialGradient(740, 105, 0, 740, 105, 220);
  sun.addColorStop(0, "rgba(255,245,205,.54)");
  sun.addColorStop(0.2, "rgba(255,236,180,.25)");
  sun.addColorStop(1, "rgba(255,236,180,0)");
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, source.width, source.height);

  for (let i = 0; i < 42; i += 1) {
    const x = rand() * source.width;
    const y = 42 + rand() * 260;
    const width = 110 + rand() * 280;
    const height = 28 + rand() * 72;
    const g = ctx.createRadialGradient(x, y, 0, x, y, width * 0.55);
    g.addColorStop(0, rand() > 0.35 ? "rgba(255,255,255,.66)" : "rgba(138,151,157,.22)");
    g.addColorStop(0.55, "rgba(239,243,244,.34)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, width * 0.48, height, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(source);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function waterRippleTexture() {
  return canvasTexture((ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, w, h);
    gradient.addColorStop(0, "#0c6a67");
    gradient.addColorStop(0.52, "#0a837c");
    gradient.addColorStop(1, "#083f42");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 42; i += 1) {
      ctx.strokeStyle = i % 3 === 0 ? "rgba(235,252,255,.32)" : "rgba(4,34,39,.16)";
      ctx.lineWidth = 1 + rand() * 2.2;
      ctx.beginPath();
      const y = rand() * h;
      ctx.moveTo(-30, y);
      for (let x = 0; x <= w + 30; x += 48) {
        ctx.quadraticCurveTo(x + 20, y + Math.sin(x * 0.05 + i) * 12, x + 48, y + rand() * 12 - 6);
      }
      ctx.stroke();
    }
  }, 2.4, 1.4);
}

function softShadowTexture() {
  const source = document.createElement("canvas");
  source.width = 256;
  source.height = 256;
  const ctx = source.getContext("2d");
  const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 124);
  gradient.addColorStop(0, "rgba(0,0,0,.34)");
  gradient.addColorStop(0.62, "rgba(0,0,0,.12)");
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(source);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const materials = {
  interiorWall: new THREE.MeshStandardMaterial({ color: 0xd9d2c6, map: stuccoTexture("#d8d1c5", "#eee8dd", 3), roughness: 0.72 }),
  exteriorWall: new THREE.MeshStandardMaterial({ color: 0xdfdfd5, map: stuccoTexture("#dadad0", "#f1f0e8", 3), roughness: 0.84 }),
  grayStucco: new THREE.MeshStandardMaterial({ color: 0x8f918b, map: stuccoTexture("#878a83", "#b1b3ab", 2), roughness: 0.9 }),
  darkStucco: new THREE.MeshStandardMaterial({ color: 0x2f3430, map: stuccoTexture("#2f3430", "#565d55", 2), roughness: 0.86 }),
  concrete: new THREE.MeshStandardMaterial({ color: 0xb9bab2, roughness: 0.88 }),
  black: new THREE.MeshStandardMaterial({ color: 0x090b0b, roughness: 0.48 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x080b0b, metalness: 0.18, roughness: 0.34 }),
  whiteFrame: new THREE.MeshStandardMaterial({ color: 0xf3f1ea, roughness: 0.55 }),
  floor: new THREE.MeshStandardMaterial({ map: marbleTexture("#f6f5ef", "rgba(132, 138, 134, .48)", 4.5), roughness: 0.32, metalness: 0.02 }),
  bath: new THREE.MeshStandardMaterial({ map: marbleTexture("#d8c9bc", "rgba(80, 58, 43, .48)", 2.3, false), roughness: 0.42 }),
  blackMarble: new THREE.MeshStandardMaterial({ map: darkStoneTexture(), roughness: 0.24, metalness: 0.05 }),
  stoneCladding: new THREE.MeshStandardMaterial({ map: stackedStoneTexture(), roughness: 0.65 }),
  deck: new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.55 }),
  grass: new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 0.92 }),
  road: new THREE.MeshStandardMaterial({ color: 0x5c6061, roughness: 0.94 }),
  driveway: new THREE.MeshStandardMaterial({ map: paverTexture(), roughness: 0.86 }),
  joint: new THREE.MeshStandardMaterial({ color: 0x5f6259, roughness: 0.95 }),
  dryGrass: new THREE.MeshStandardMaterial({ color: 0xb7a262, roughness: 0.95, transparent: true, opacity: 0.48, depthWrite: false }),
  poolInterior: new THREE.MeshStandardMaterial({ color: 0x184946, roughness: 0.78 }),
  water: new THREE.MeshPhysicalMaterial({
    color: 0x0b7670,
    map: waterRippleTexture(),
    roughness: 0.07,
    metalness: 0,
    transparent: true,
    opacity: 0.78,
    transmission: 0.18
  }),
  glass: new THREE.MeshPhysicalMaterial({
    color: 0x95bdc3,
    roughness: 0.04,
    transmission: 0.42,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide
  }),
  sofa: new THREE.MeshStandardMaterial({ map: fabricTexture("#d4d0c5"), roughness: 0.82 }),
  bed: new THREE.MeshStandardMaterial({ map: fabricTexture("#f1eee7"), roughness: 0.82 }),
  accentFabric: new THREE.MeshStandardMaterial({ map: fabricTexture("#30423d"), roughness: 0.86 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x8a5d38, roughness: 0.56 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xaab0ac, metalness: 0.8, roughness: 0.22 }),
  ceramic: new THREE.MeshStandardMaterial({ color: 0xf6f5ee, roughness: 0.36 }),
  mirror: new THREE.MeshStandardMaterial({ color: 0xaec0c6, metalness: 0.5, roughness: 0.08 }),
  foliage: new THREE.MeshStandardMaterial({ color: 0x3e793f, roughness: 0.82 }),
  foliageLight: new THREE.MeshStandardMaterial({ color: 0x78a85a, roughness: 0.86 }),
  foliageDark: new THREE.MeshStandardMaterial({ color: 0x245d34, roughness: 0.88 }),
  palm: new THREE.MeshStandardMaterial({ color: 0x5b9a47, roughness: 0.84 }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x735139, roughness: 0.78 }),
  mulch: new THREE.MeshStandardMaterial({ color: 0x6a4b35, roughness: 0.95 })
};

for (const [material, scale] of [
  [materials.interiorWall, 0.045],
  [materials.exteriorWall, 0.055],
  [materials.grayStucco, 0.06],
  [materials.darkStucco, 0.04],
  [materials.floor, 0.018],
  [materials.bath, 0.022],
  [materials.blackMarble, 0.02],
  [materials.stoneCladding, 0.065],
  [materials.deck, 0.035],
  [materials.grass, 0.025],
  [materials.driveway, 0.02],
  [materials.water, 0.018]
]) {
  if (material.map) {
    material.bumpMap = material.map;
    material.bumpScale = scale;
    material.needsUpdate = true;
  }
}

materials.contactShadow = new THREE.MeshBasicMaterial({
  map: softShadowTexture(),
  transparent: true,
  opacity: 0.42,
  depthWrite: false
});
materials.palm.side = THREE.DoubleSide;
materials.water.clearcoat = 1;
materials.water.clearcoatRoughness = 0.18;

const stoneReliefMaterials = [
  new THREE.MeshStandardMaterial({ color: 0x3d2f28, roughness: 0.78 }),
  new THREE.MeshStandardMaterial({ color: 0x70472f, roughness: 0.72 }),
  new THREE.MeshStandardMaterial({ color: 0x9a6b45, roughness: 0.68 }),
  new THREE.MeshStandardMaterial({ color: 0x282521, roughness: 0.82 }),
  new THREE.MeshStandardMaterial({ color: 0x815936, roughness: 0.74 })
];

function box({ size, pos, mat, rot = [0, 0, 0], cast = true, receive = true, collider = false, name = "" }) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  mesh.name = name;
  scene.add(mesh);
  if (collider) {
    const half = { x: size[0] / 2, z: size[2] / 2 };
    colliders.push({
      minX: pos[0] - half.x,
      maxX: pos[0] + half.x,
      minZ: pos[2] - half.z,
      maxZ: pos[2] + half.z
    });
  }
  return mesh;
}

function roundedBox({ size, pos, mat, radius = 0.06, segments = 3, rot = [0, 0, 0], cast = true, receive = true, collider = false, name = "" }) {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(size[0], size[1], size[2], segments, radius), mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  mesh.name = name;
  scene.add(mesh);
  if (collider) {
    const half = { x: size[0] / 2, z: size[2] / 2 };
    colliders.push({
      minX: pos[0] - half.x,
      maxX: pos[0] + half.x,
      minZ: pos[2] - half.z,
      maxZ: pos[2] + half.z
    });
  }
  return mesh;
}

function cylinder({ radiusTop, radiusBottom = radiusTop, height, pos, mat, segments = 16, rot = [0, 0, 0], cast = true, receive = true, collider = false }) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  scene.add(mesh);
  if (collider) {
    colliders.push({
      minX: pos[0] - radiusTop,
      maxX: pos[0] + radiusTop,
      minZ: pos[2] - radiusTop,
      maxZ: pos[2] + radiusTop
    });
  }
  return mesh;
}

function sphere({ radius, pos, mat, scale = [1, 1, 1], cast = true, receive = true }) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 18, 14), mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  scene.add(mesh);
  return mesh;
}

function plane({ size, pos, rot = [-Math.PI / 2, 0, 0], mat, receive = true }) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size[0], size[1]), mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.receiveShadow = receive;
  scene.add(mesh);
  return mesh;
}

function disc({ radius, pos, mat, scale = [1, 1, 1], rot = [-Math.PI / 2, 0, 0], receive = true }) {
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 32), mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.receiveShadow = receive;
  scene.add(mesh);
  return mesh;
}

function palmLeafGeometry(width, length) {
  const geometry = new THREE.BufferGeometry();
  const positions = [];
  const indices = [];
  const segments = 8;
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const half = width * Math.sin(t * Math.PI) * (1 - t * 0.25);
    const y = 0.055 * Math.sin(t * Math.PI) - 0.14 * t * t;
    const z = -length * t;
    positions.push(-half, y, z, 0, y + 0.022, z, half, y, z);
    if (i < segments) {
      const base = i * 3;
      const next = base + 3;
      indices.push(base, next, base + 1, base + 1, next, next + 1, base + 1, next + 1, base + 2, base + 2, next + 1, next + 2);
    }
  }
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function addContactShadow(x, z, width, depth, opacity = 0.35) {
  const mat = materials.contactShadow.clone();
  mat.opacity = opacity;
  const mesh = plane({
    size: [width, depth],
    pos: [x, 0.055, z],
    mat,
    receive: false
  });
  mesh.renderOrder = 1;
  return mesh;
}

function addStoneReliefPanel(x, z, width, height, y = 1.52) {
  const rowHeight = 0.18;
  const startY = y - height / 2 + rowHeight / 2;
  const startX = x - width / 2;
  for (let row = 0; row < Math.floor(height / rowHeight); row += 1) {
    let cursor = startX - (row % 2) * 0.14;
    const brickY = startY + row * rowHeight;
    while (cursor < x + width / 2) {
      const brickWidth = Math.min(0.18 + rand() * 0.34, x + width / 2 - cursor);
      if (brickWidth > 0.08) {
        const matIndex = Math.abs(row * 7 + Math.floor((cursor - startX) * 10)) % stoneReliefMaterials.length;
        const mat = stoneReliefMaterials[matIndex];
        box({
          size: [brickWidth * 0.92, rowHeight * 0.78, 0.055 + rand() * 0.035],
          pos: [cursor + brickWidth / 2, brickY, z - 0.08],
          mat,
          cast: true,
          receive: true
        });
      }
      cursor += brickWidth + 0.02;
    }
  }
}

function addDrivewayJoints() {
  for (let z = -22.5; z <= -6.4; z += 2.12) {
    box({ size: [5.35, 0.018, 0.038], pos: [5.75, 0.055, z], mat: materials.joint, cast: false, receive: true });
  }
  for (let x = 3.32; x <= 8.25; x += 1.22) {
    box({ size: [0.038, 0.018, 16.2], pos: [x, 0.057, -14.38], mat: materials.joint, cast: false, receive: true });
  }
  for (const [x, z, s] of [
    [4.0, -17.7, 0.42],
    [6.5, -14.15, 0.36],
    [8.05, -9.9, 0.34],
    [3.65, -8.1, 0.26]
  ]) {
    disc({ radius: s, pos: [x, 0.062, z], mat: materials.grass, scale: [1.45, 0.45, 1] });
  }
}

function addLawnPatches() {
  for (const [x, z, sx, sz, rot] of [
    [-7.4, -14.7, 1.45, 0.55, 0.25],
    [-2.8, -13.25, 1.1, 0.38, -0.16],
    [2.0, -15.4, 1.25, 0.48, 0.08],
    [-8.6, -10.6, 0.82, 0.34, 0.44],
    [1.1, -9.45, 0.75, 0.3, -0.3],
    [7.9, -12.25, 0.95, 0.32, 0.2]
  ]) {
    const patch = disc({ radius: 1, pos: [x, 0.058, z], mat: materials.dryGrass, scale: [sx, sz, 1] });
    patch.rotation.z = rot;
  }
}

function addSpikyPlant(x, z, scale = 1, mat = materials.foliageLight) {
  disc({ radius: 0.52 * scale, pos: [x, 0.03, z], mat: materials.mulch, scale: [1.2, 0.85, 1] });
  for (let i = 0; i < 14; i += 1) {
    const angle = (i / 14) * Math.PI * 2;
    const leaf = new THREE.Mesh(palmLeafGeometry(0.18 * scale, 0.85 * scale), i % 3 === 0 ? materials.foliageDark : mat);
    leaf.position.set(x, 0.24 * scale, z);
    leaf.rotation.set(0.58 + rand() * 0.28, angle, -0.15 + rand() * 0.3);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    scene.add(leaf);
  }
}

function addSky() {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(92, 48, 24),
    new THREE.MeshBasicMaterial({
      map: skyDomeTexture(),
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false
    })
  );
  sky.renderOrder = -100;
  scene.add(sky);
}

function addWall(x, z, width, depth, mat = materials.interiorWall, height = 3) {
  return box({ size: [width, height, depth], pos: [x, height / 2, z], mat, collider: true, name: "wall" });
}

function addFacadePanel(x, z, width, height, mat, y = 1.5) {
  return box({ size: [width, height, 0.08], pos: [x, y, z], mat, cast: true, receive: true });
}

function addRecessedLight(pos, horizontal = true) {
  box({
    size: horizontal ? [0.58, 0.025, 0.42] : [0.42, 0.025, 0.58],
    pos: [pos[0], pos[1] + 0.012, pos[2]],
    mat: materials.frame,
    cast: false,
    receive: false
  });
  box({
    size: horizontal ? [0.44, 0.035, 0.28] : [0.28, 0.035, 0.44],
    pos,
    mat: new THREE.MeshStandardMaterial({ color: 0xf4f0dc, emissive: 0xffedb0, emissiveIntensity: 0.75, roughness: 0.35 }),
    cast: false
  });
  const light = new THREE.PointLight(0xfff4d2, 0.34, 7.5, 2);
  light.position.set(pos[0], pos[1] - 0.25, pos[2]);
  scene.add(light);
}

function addGlassPane(x, y, z, width, height, horizontal = true) {
  return box({
    size: horizontal ? [width, height, 0.035] : [0.035, height, width],
    pos: [x, y, z],
    mat: materials.glass,
    cast: false,
    receive: false
  });
}

function addWindow(x, z, width, height, horizontal = true, sillY = 1.5, slats = false) {
  addGlassPane(x, sillY, z, width, height, horizontal);
  const depth = 0.08;
  const topY = sillY + height / 2 + 0.06;
  const bottomY = sillY - height / 2 - 0.06;
  box({
    size: horizontal ? [width + 0.18, 0.08, depth] : [depth, 0.08, width + 0.18],
    pos: [x, topY, z],
    mat: materials.frame
  });
  box({
    size: horizontal ? [width + 0.18, 0.08, depth] : [depth, 0.08, width + 0.18],
    pos: [x, bottomY, z],
    mat: materials.frame
  });
  const sideOffset = width / 2 + 0.08;
  if (horizontal) {
    box({ size: [0.08, height + 0.2, depth], pos: [x - sideOffset, sillY, z], mat: materials.frame });
    box({ size: [0.08, height + 0.2, depth], pos: [x + sideOffset, sillY, z], mat: materials.frame });
  } else {
    box({ size: [depth, height + 0.2, 0.08], pos: [x, sillY, z - sideOffset], mat: materials.frame });
    box({ size: [depth, height + 0.2, 0.08], pos: [x, sillY, z + sideOffset], mat: materials.frame });
  }
  if (slats) {
    for (let i = 0; i < 6; i += 1) {
      const y = sillY - height / 2 + 0.22 + i * 0.19;
      box({
        size: horizontal ? [width, 0.045, 0.05] : [0.05, 0.045, width],
        pos: [x, y, z + (horizontal ? -0.045 : 0)],
        mat: materials.frame
      });
    }
  }
}

function addSlidingDoor(x, z, width, height, horizontal = true) {
  const side = width * 0.35;
  const gap = width * 0.22;
  if (horizontal) {
    addGlassPane(x - width * 0.24, 1.35, z, side, height, true);
    addGlassPane(x + width * 0.24, 1.35, z + 0.025, side, height, true);
    box({ size: [width + 0.22, 0.09, 0.08], pos: [x, 2.45, z], mat: materials.frame });
    box({ size: [width + 0.22, 0.09, 0.08], pos: [x, 0.3, z], mat: materials.frame });
    box({ size: [0.08, height + 0.25, 0.08], pos: [x - width / 2, 1.35, z], mat: materials.frame });
    box({ size: [0.08, height + 0.25, 0.08], pos: [x + width / 2, 1.35, z], mat: materials.frame });
    box({ size: [0.05, height, 0.08], pos: [x - gap / 2, 1.35, z], mat: materials.frame });
    box({ size: [0.05, height, 0.08], pos: [x + gap / 2, 1.35, z], mat: materials.frame });
  } else {
    addGlassPane(x, 1.35, z - width * 0.24, side, height, false);
    addGlassPane(x + 0.025, 1.35, z + width * 0.24, side, height, false);
    box({ size: [0.08, 0.09, width + 0.22], pos: [x, 2.45, z], mat: materials.frame });
    box({ size: [0.08, 0.09, width + 0.22], pos: [x, 0.3, z], mat: materials.frame });
  }
}

function addDoor(x, z, width, height, horizontal = true, mat = materials.frame) {
  box({
    size: horizontal ? [width, height, 0.08] : [0.08, height, width],
    pos: [x, height / 2, z],
    mat,
    cast: true,
    receive: true
  });
  cylinder({
    radiusTop: 0.035,
    height: 0.08,
    pos: horizontal ? [x + width * 0.32, 1.05, z - 0.06] : [x - 0.06, 1.05, z + width * 0.32],
    mat: materials.metal,
    segments: 12,
    rot: [Math.PI / 2, 0, 0],
    cast: false
  });
}

function addOpenDoor(x, z, width, height, horizontal = true, mat = materials.frame, swing = 1) {
  const group = new THREE.Group();
  const hingeX = horizontal ? x - swing * width * 0.5 : x;
  const hingeZ = horizontal ? z : z - swing * width * 0.5;
  group.position.set(hingeX, height / 2, hingeZ);
  scene.add(group);

  const leaf = new THREE.Mesh(
    new RoundedBoxGeometry(
      horizontal ? width : 0.08,
      height,
      horizontal ? 0.08 : width,
      3,
      0.025
    ),
    mat
  );
  leaf.position.set(horizontal ? swing * width * 0.5 : 0, 0, horizontal ? 0 : swing * width * 0.5);
  leaf.castShadow = true;
  leaf.receiveShadow = true;
  group.add(leaf);

  const handle = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 10), materials.metal);
  handle.position.set(horizontal ? swing * width * 0.82 : 0.06, -0.15, horizontal ? -0.075 : swing * width * 0.82);
  handle.castShadow = true;
  group.add(handle);

  const door = {
    group,
    center: new THREE.Vector2(x, z),
    width,
    horizontal,
    openAngle: swing * 1.18,
    openAmount: 1,
    targetOpen: true
  };
  group.rotation.y = door.openAngle;
  interactiveDoors.push(door);
  return group;
}

function addCable(start, end, mat) {
  const a = new THREE.Vector3(...start);
  const b = new THREE.Vector3(...end);
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const dir = b.clone().sub(a);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, dir.length(), 8), mat);
  mesh.position.copy(mid);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = false;
  scene.add(mesh);
}

function addPalmTree(x, z, scale = 1) {
  cylinder({
    radiusTop: 0.13 * scale,
    radiusBottom: 0.22 * scale,
    height: 2.4 * scale,
    pos: [x, 1.2 * scale, z],
    mat: materials.trunk,
    segments: 10
  });
  const topY = 2.55 * scale;
  for (let i = 0; i < 10; i += 1) {
    const angle = (i / 10) * Math.PI * 2;
    const leaf = new THREE.Mesh(palmLeafGeometry(0.72 * scale, 2.25 * scale), materials.palm);
    leaf.position.set(x + Math.sin(angle) * 0.2 * scale, topY + 0.08 * scale, z + Math.cos(angle) * 0.2 * scale);
    leaf.rotation.set(0.82 + 0.14 * Math.sin(angle), angle, 0.14 * Math.cos(angle));
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    scene.add(leaf);
  }
  sphere({ radius: 0.28 * scale, pos: [x, topY, z], mat: materials.palm, scale: [1.1, 0.75, 1.1] });
  plane({ size: [1.25 * scale, 1.25 * scale], pos: [x, 0.025, z], mat: materials.mulch });
  addContactShadow(x, z, 1.7 * scale, 1.2 * scale, 0.28);
}

function addEucalyptus(x, z, scale = 1) {
  cylinder({
    radiusTop: 0.08 * scale,
    radiusBottom: 0.16 * scale,
    height: 4.2 * scale,
    pos: [x, 2.1 * scale, z],
    mat: materials.trunk,
    segments: 9
  });
  sphere({ radius: 1.05 * scale, pos: [x, 4.15 * scale, z], mat: materials.foliage, scale: [0.85, 1.25, 0.75] });
  sphere({ radius: 0.8 * scale, pos: [x + 0.55 * scale, 3.6 * scale, z - 0.25 * scale], mat: materials.foliage, scale: [0.8, 1.15, 0.7] });
}

function addShrub(x, z, scale = 1, mat = materials.foliage) {
  sphere({ radius: 0.42 * scale, pos: [x, 0.34 * scale, z], mat, scale: [1.4, 0.7, 1] });
}

function addBed(x, z) {
  addContactShadow(x, z, 2.75, 2.15, 0.22);
  roundedBox({ size: [2.25, 0.34, 1.72], pos: [x, 0.3, z], mat: materials.wood, radius: 0.08, collider: true });
  roundedBox({ size: [2.12, 0.32, 1.58], pos: [x, 0.63, z], mat: materials.bed, radius: 0.12 });
  roundedBox({ size: [0.96, 0.15, 0.46], pos: [x - 0.55, 0.89, z - 0.52], mat: materials.accentFabric, radius: 0.08 });
  roundedBox({ size: [0.96, 0.15, 0.46], pos: [x + 0.55, 0.89, z - 0.52], mat: materials.bed, radius: 0.08 });
  roundedBox({ size: [2.34, 1.0, 0.13], pos: [x, 0.9, z - 0.92], mat: materials.wood, radius: 0.05 });
  roundedBox({ size: [0.65, 0.08, 1.45], pos: [x, 0.87, z + 0.05], mat: new THREE.MeshStandardMaterial({ color: 0x6d8078, roughness: 0.86 }), radius: 0.05 });
}

function addSofa(x, z) {
  addContactShadow(x, z, 4.0, 1.45, 0.22);
  roundedBox({ size: [3.2, 0.42, 0.92], pos: [x, 0.44, z], mat: materials.sofa, radius: 0.14, collider: true });
  roundedBox({ size: [3.15, 0.72, 0.22], pos: [x, 0.78, z + 0.46], mat: materials.sofa, radius: 0.12 });
  roundedBox({ size: [0.22, 0.58, 0.92], pos: [x - 1.72, 0.68, z], mat: materials.sofa, radius: 0.1 });
  roundedBox({ size: [0.22, 0.58, 0.92], pos: [x + 1.72, 0.68, z], mat: materials.sofa, radius: 0.1 });
  roundedBox({ size: [0.7, 0.2, 0.42], pos: [x - 0.65, 0.76, z - 0.1], mat: materials.accentFabric, radius: 0.08 });
  roundedBox({ size: [0.7, 0.2, 0.42], pos: [x + 0.65, 0.76, z - 0.1], mat: materials.bed, radius: 0.08 });
}

function addDiningSet(x, z) {
  addContactShadow(x, z, 2.6, 2.3, 0.18);
  roundedBox({ size: [1.7, 0.12, 0.92], pos: [x, 0.78, z], mat: materials.wood, radius: 0.08, collider: true });
  for (const dx of [-0.62, 0.62]) {
    for (const dz of [-0.66, 0.66]) {
      roundedBox({ size: [0.45, 0.1, 0.45], pos: [x + dx, 0.48, z + dz], mat: materials.accentFabric, radius: 0.06, collider: true });
      roundedBox({ size: [0.45, 0.66, 0.08], pos: [x + dx, 0.82, z + dz + Math.sign(dz) * 0.25], mat: materials.accentFabric, radius: 0.04 });
    }
  }
  for (const dx of [-0.74, 0.74]) {
    for (const dz of [-0.34, 0.34]) {
      cylinder({ radiusTop: 0.035, radiusBottom: 0.035, height: 0.72, pos: [x + dx, 0.36, z + dz], mat: materials.frame, segments: 8 });
    }
  }
}

function addKitchenDetails() {
  addContactShadow(-3.65, 2.8, 4.1, 1.7, 0.24);
  roundedBox({ size: [3.25, 0.92, 1.16], pos: [-3.65, 0.5, 2.8], mat: materials.blackMarble, radius: 0.055, collider: true });
  roundedBox({ size: [3.48, 0.06, 1.28], pos: [-3.65, 0.99, 2.8], mat: materials.blackMarble, radius: 0.045 });
  for (const x of [-4.5, -3.65, -2.8]) {
    box({ size: [0.035, 0.68, 1.18], pos: [x, 0.55, 2.8], mat: materials.frame });
  }
  box({ size: [1.0, 0.03, 0.62], pos: [-4.25, 1.035, 2.8], mat: materials.metal });
  cylinder({ radiusTop: 0.055, radiusBottom: 0.055, height: 0.62, pos: [-3.9, 1.22, 2.55], mat: materials.metal, segments: 12 });
  cylinder({ radiusTop: 0.14, radiusBottom: 0.14, height: 0.05, pos: [-3.9, 1.54, 2.55], mat: materials.metal, segments: 16 });

  box({ size: [5.0, 1.72, 0.16], pos: [-8.72, 1.1, 3.22], mat: materials.blackMarble });
  roundedBox({ size: [4.65, 0.75, 0.68], pos: [-8.32, 0.42, 3.86], mat: materials.blackMarble, radius: 0.045, collider: true });
  for (let i = 0; i < 5; i += 1) {
    box({ size: [0.04, 0.52, 0.72], pos: [-10.1 + i * 0.85, 0.45, 3.82], mat: materials.frame });
  }
  box({ size: [1.1, 0.08, 0.5], pos: [-8.18, 0.84, 3.7], mat: materials.metal });
  box({ size: [1.25, 1.42, 0.45], pos: [-8.47, 0.82, 4.95], mat: materials.black, collider: true });
  box({ size: [0.8, 0.18, 0.42], pos: [-8.22, 1.68, 4.7], mat: materials.frame });
  cylinder({ radiusTop: 0.24, radiusBottom: 0.16, height: 1.5, pos: [-3.2, 1.9, 2.2], mat: materials.black, segments: 18 });
  cylinder({ radiusTop: 0.42, radiusBottom: 0.2, height: 0.55, pos: [-3.2, 1.02, 2.2], mat: new THREE.MeshStandardMaterial({ color: 0xdedbd2, transparent: true, opacity: 0.48, roughness: 0.28 }), segments: 18 });
  box({ size: [1.7, 0.06, 1.2], pos: [-3.2, 0.82, 2.2], mat: materials.metal });

  const broomMat = new THREE.MeshStandardMaterial({ color: 0x3aa657, roughness: 0.45 });
  cylinder({ radiusTop: 0.02, radiusBottom: 0.02, height: 1.6, pos: [-8.15, 0.92, 5.55], mat: materials.metal, segments: 8, rot: [0.28, 0, -0.12] });
  box({ size: [0.5, 0.08, 0.16], pos: [-8.1, 0.18, 5.7], mat: broomMat });
}

function addBathroomDetails() {
  box({ size: [2.15, 1.9, 0.08], pos: [8.75, 1.3, 0.9], mat: materials.bath });
  addContactShadow(6.65, 1.1, 3.1, 2.0, 0.18);
  roundedBox({ size: [2.1, 0.62, 0.72], pos: [6.48, 0.42, 0.78], mat: materials.bath, radius: 0.05, collider: true });
  cylinder({ radiusTop: 0.32, radiusBottom: 0.22, height: 0.16, pos: [6.15, 0.8, 0.55], mat: materials.ceramic, segments: 24 });
  roundedBox({ size: [1.42, 0.78, 0.06], pos: [6.18, 1.55, 0.42], mat: materials.mirror, radius: 0.035 });
  cylinder({ radiusTop: 0.28, radiusBottom: 0.36, height: 0.38, pos: [7.65, 0.46, 1.45], mat: materials.ceramic, segments: 24, collider: true });
  cylinder({ radiusTop: 0.3, radiusBottom: 0.25, height: 0.12, pos: [7.65, 0.72, 1.45], mat: materials.ceramic, segments: 24 });
  box({ size: [1.05, 1.95, 0.045], pos: [5.02, 1.15, 2.26], mat: materials.glass, cast: false, receive: false });
  box({ size: [0.95, 0.08, 0.08], pos: [5.02, 2.16, 2.24], mat: materials.frame });
}

function addExteriorDetails() {
  addFacadePanel(-6.65, -6.03, 4.4, 1.1, materials.exteriorWall, 1.5);
  addFacadePanel(-2.55, -6.06, 1.25, 2.8, materials.stoneCladding, 1.52);
  addFacadePanel(2.45, -6.06, 1.0, 2.8, materials.darkStucco, 1.52);
  addStoneReliefPanel(-2.55, -6.15, 1.28, 2.62, 1.52);
  box({ size: [8.9, 0.68, 0.34], pos: [-4.84, 3.66, -6.17], mat: materials.grayStucco, cast: true, receive: true });
  box({ size: [9.1, 0.08, 0.42], pos: [-4.84, 4.04, -6.24], mat: materials.black, cast: true, receive: true });
  box({ size: [1.42, 2.92, 0.1], pos: [2.42, 1.53, -6.17], mat: materials.darkStucco, cast: true, receive: true });
  box({ size: [0.08, 2.72, 0.09], pos: [-3.31, 1.5, -6.23], mat: materials.frame });
  box({ size: [0.08, 2.72, 0.09], pos: [-1.79, 1.5, -6.23], mat: materials.frame });
  box({ size: [1.62, 0.08, 0.09], pos: [-2.55, 2.88, -6.23], mat: materials.frame });
  box({ size: [1.62, 0.08, 0.09], pos: [-2.55, 0.16, -6.23], mat: materials.frame });
  for (const x of [-8.3, -7.25, -6.2, -5.15, -4.1]) {
    box({ size: [0.018, 2.35, 0.028], pos: [x, 1.48, -6.22], mat: materials.whiteFrame, cast: false, receive: true });
  }
  addWindow(-6.6, -6.12, 0.75, 0.48, true, 1.55, false);
  addWindow(-5.0, -6.12, 0.75, 0.48, true, 1.55, false);
  addWindow(-2.55, -6.14, 1.35, 2.25, true, 1.52, false);
  addOpenDoor(0.95, -5.9, 0.95, 2.35, true, materials.frame, -1);
  box({ size: [1.16, 0.09, 0.09], pos: [0.95, 2.47, -6.22], mat: materials.frame });
  box({ size: [0.09, 2.35, 0.09], pos: [0.38, 1.24, -6.22], mat: materials.frame });
  box({ size: [0.09, 2.35, 0.09], pos: [1.52, 1.24, -6.22], mat: materials.frame });
  box({ size: [0.055, 2.52, 0.055], pos: [-1.63, 1.24, -6.28], mat: materials.frame, cast: true, receive: true });
  box({ size: [2.8, 1.0, 0.14], pos: [-7.0, 0.58, -6.16], mat: materials.frame });
  for (let i = 0; i < 6; i += 1) {
    box({ size: [2.65, 0.045, 0.08], pos: [-7.0, 0.23 + i * 0.14, -6.26], mat: materials.darkStucco });
  }

  box({ size: [19.6, 0.5, 13.7], pos: [0, 3.22, 0.35], mat: materials.exteriorWall });
  box({ size: [20.4, 0.32, 14.4], pos: [0, 3.55, 0.35], mat: materials.grayStucco });
  box({ size: [20.85, 0.16, 14.85], pos: [0, 3.82, 0.35], mat: materials.black });
  box({ size: [7.8, 0.34, 7.0], pos: [6.0, 3.1, -7.2], mat: materials.grayStucco });
  box({ size: [8.2, 0.14, 7.35], pos: [6.0, 3.38, -7.2], mat: materials.black });
  box({ size: [7.9, 0.46, 0.34], pos: [6.0, 3.34, -10.65], mat: materials.grayStucco, cast: true, receive: true });
  box({ size: [8.25, 0.08, 0.42], pos: [6.0, 3.62, -10.78], mat: materials.black, cast: true, receive: true });
  box({ size: [0.3, 2.85, 0.3], pos: [3.1, 1.42, -9.95], mat: materials.concrete, collider: true });
  box({ size: [0.3, 2.85, 0.3], pos: [8.55, 1.42, -9.95], mat: materials.concrete, collider: true });
  box({ size: [0.14, 2.6, 0.14], pos: [3.1, 1.3, -9.95], mat: materials.darkStucco });
  box({ size: [0.14, 2.6, 0.14], pos: [8.55, 1.3, -9.95], mat: materials.darkStucco });
  box({ size: [4.7, 2.2, 0.12], pos: [8.78, 1.1, -6.9], mat: materials.darkStucco });
  box({ size: [1.0, 1.8, 0.1], pos: [7.4, 0.92, -6.96], mat: materials.frame });
  for (let i = 0; i < 8; i += 1) {
    box({ size: [0.86, 0.04, 0.08], pos: [7.4, 0.22 + i * 0.2, -7.04], mat: materials.darkStucco, cast: false, receive: true });
  }
  addContactShadow(0.15, -6.7, 9.7, 1.5, 0.22);
  addContactShadow(6.0, -10.15, 6.6, 1.2, 0.2);

  addRecessedLight([-4.8, 3.02, -6.1], true);
  addRecessedLight([-2.1, 3.02, -6.1], true);
  addRecessedLight([5.3, 2.95, -8.7], true);
  addRecessedLight([7.6, 2.95, -8.7], true);
}

function addLandscape() {
  plane({ size: [100, 100], pos: [0, 0, 0], mat: materials.grass });
  plane({ size: [100, 7], pos: [0, 0.012, -25], mat: materials.road });
  plane({ size: [5.3, 18.5], pos: [5.75, 0.018, -14.3], mat: materials.driveway });
  plane({ size: [19.2, 12.9], pos: [0, 0.035, 0.35], mat: materials.floor });
  plane({ size: [15.9, 9.4], pos: [-5.1, 0.045, 10.55], mat: materials.deck });
  addDrivewayJoints();
  addLawnPatches();

  box({ size: [19.5, 0.55, 0.22], pos: [0, 0.28, -18.6], mat: materials.darkStucco, collider: true });
  box({ size: [0.24, 0.62, 10.5], pos: [-12.4, 0.31, -10.8], mat: materials.darkStucco, collider: true });
  box({ size: [0.24, 0.62, 19.0], pos: [11.6, 0.31, -8.5], mat: materials.darkStucco, collider: true });
  addPalmTree(4.2, -12.2, 0.48);
  addSpikyPlant(-4.2, -7.42, 0.6);
  addSpikyPlant(-3.35, -7.48, 0.5, materials.palm);
  addSpikyPlant(-1.72, -7.36, 0.46, materials.foliageDark);
  addSpikyPlant(2.9, -7.85, 0.58, materials.foliageLight);
  addShrub(-6.9, -7.35, 0.75);
  addShrub(-5.85, -7.25, 0.62);
  addShrub(-3.4, -7.55, 0.55, materials.palm);
  addShrub(9.2, -8.1, 0.68, new THREE.MeshStandardMaterial({ color: 0x7a2632, roughness: 0.82 }));

  for (let i = 0; i < 18; i += 1) {
    addEucalyptus(-18 + i * 2.3 + rand() * 0.8, 18 + rand() * 5, 0.75 + rand() * 0.65);
  }
  for (let i = 0; i < 10; i += 1) {
    addEucalyptus(-24 + rand() * 8, -12 + rand() * 22, 0.65 + rand() * 0.45);
  }

  box({ size: [5.2, 2.7, 5.6], pos: [18, 1.35, -7], mat: materials.exteriorWall });
  box({ size: [5.6, 0.28, 6.0], pos: [18, 2.86, -7], mat: materials.grayStucco });
  addWindow(15.2, -7, 0.9, 0.9, false, 1.5);
  cylinder({ radiusTop: 0.08, radiusBottom: 0.12, height: 7.2, pos: [14.3, 3.6, -19.2], mat: materials.frame, segments: 10 });
  const wireMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.5 });
  addCable([14.3, 6.8, -19.2], [4.6, 4.5, -7.0], wireMat);
  addCable([14.3, 6.5, -19.2], [12.5, 5.0, -2.0], wireMat);
}

function addPoolAndDeck() {
  box({ size: [7.35, 0.08, 3.55], pos: [-5.9, -0.02, 10.55], mat: materials.poolInterior, cast: false, receive: true });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(7.35, 3.55, 28, 14), materials.water);
  water.position.set(-5.9, 0.13, 10.55);
  water.rotation.x = -Math.PI / 2;
  water.receiveShadow = true;
  scene.add(water);
  dynamicWater.push(water);
  box({ size: [7.95, 0.28, 0.22], pos: [-5.9, 0.17, 8.63], mat: materials.whiteFrame, collider: true });
  box({ size: [7.95, 0.28, 0.22], pos: [-5.9, 0.17, 12.47], mat: materials.whiteFrame, collider: true });
  box({ size: [0.22, 0.28, 3.85], pos: [-10.0, 0.17, 10.55], mat: materials.whiteFrame, collider: true });
  box({ size: [0.22, 0.28, 3.85], pos: [-1.8, 0.17, 10.55], mat: materials.whiteFrame, collider: true });
  for (const [x, z] of [[-9.7, 8.1], [-7.4, 8.1], [-5.1, 8.1], [-2.6, 8.1], [-9.7, 12.95], [-7.4, 12.95], [-5.1, 12.95], [-2.6, 12.95]]) {
    cylinder({ radiusTop: 0.04, radiusBottom: 0.05, height: 0.78, pos: [x, 0.42, z], mat: materials.metal, segments: 10 });
  }
  addSlidingDoor(-3.35, 6.68, 3.75, 2.1, true);
  addOpenDoor(-7.55, 6.65, 0.9, 2.15, true, materials.frame, 1);
  for (let i = 0; i < 6; i += 1) {
    box({ size: [0.8, 0.045, 0.06], pos: [-7.55, 0.5 + i * 0.23, 6.56], mat: materials.darkStucco });
  }
}

function addRoomShell() {
  addWall(-6.6, -6.0, 4.7, 0.24, materials.exteriorWall);
  addWall(-2.65, -6.0, 1.25, 0.24, materials.exteriorWall);
  addWall(4.95, -6.0, 6.0, 0.24, materials.exteriorWall);
  addWall(-9.0, 0.35, 0.24, 12.7, materials.exteriorWall);
  addWall(9.0, 0.35, 0.24, 12.7, materials.exteriorWall);
  addWall(-8.25, 6.65, 1.25, 0.24, materials.exteriorWall);
  addWall(-5.65, 6.65, 0.85, 0.24, materials.exteriorWall);
  addWall(0.8, 6.65, 2.0, 0.24, materials.exteriorWall);
  addWall(5.85, 6.65, 6.1, 0.24, materials.exteriorWall);

  addWall(2.05, -3.0, 0.22, 5.6, materials.interiorWall);
  addWall(2.05, 4.75, 0.22, 3.35, materials.interiorWall);
  addWall(5.55, -0.65, 6.75, 0.22, materials.interiorWall);
  addWall(5.55, 2.36, 6.75, 0.22, materials.interiorWall);
  addWall(4.15, -3.3, 0.22, 1.9, materials.interiorWall);
  addWall(4.15, 4.62, 0.22, 1.85, materials.interiorWall);

  box({ size: [18.9, 0.09, 12.85], pos: [0, 3.03, 0.35], mat: new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.7 }), cast: false, receive: true });
  for (const pos of [[-6.6, 2.98, -2.8], [-3.3, 2.98, -2.5], [-0.2, 2.98, -1.8], [-5.8, 2.98, 2.3], [-2.6, 2.98, 2.35], [-6.8, 2.98, 5.0], [5.9, 2.98, -3.6], [5.9, 2.98, 4.8]]) {
    addRecessedLight(pos, true);
  }
  addSlidingDoor(-3.4, -6.11, 1.75, 2.15, true);
  addWindow(7.3, -6.12, 1.6, 1.35, true, 1.5, false);
  addWindow(-9.12, 1.8, 2.55, 1.45, false, 1.5, false);
  addWindow(9.12, -3.6, 2.1, 1.28, false, 1.45, true);
  addWindow(9.12, 4.4, 2.0, 1.28, false, 1.45, true);

  const woodDoor = new THREE.MeshStandardMaterial({ color: 0x7a4d2e, roughness: 0.58 });
  addOpenDoor(2.12, 0.95, 1.0, 2.1, false, woodDoor, 1);
  addOpenDoor(4.08, -2.15, 1.0, 2.1, false, woodDoor, -1);
  addOpenDoor(4.08, 1.48, 1.0, 2.1, false, woodDoor, 1);
  addOpenDoor(4.08, 3.7, 1.0, 2.1, false, woodDoor, -1);

  box({ size: [12.7, 0.12, 0.08], pos: [-2.6, 0.13, -5.75], mat: materials.wood });
  box({ size: [12.7, 0.12, 0.08], pos: [-2.6, 0.13, 6.38], mat: materials.wood });
  box({ size: [0.08, 0.12, 11.6], pos: [-8.76, 0.13, 0.35], mat: materials.wood });
  box({ size: [0.08, 0.12, 11.6], pos: [8.76, 0.13, 0.35], mat: materials.wood });
}

function addFurnitureAndFixtures() {
  addSofa(-5.45, -1.05);
  box({ size: [1.2, 0.12, 0.78], pos: [-4.2, 0.42, -2.6], mat: materials.wood, collider: true });
  plane({ size: [3.2, 2.2], pos: [-4.45, 0.052, -2.0], mat: new THREE.MeshStandardMaterial({ color: 0x30423d, roughness: 0.78 }) });
  box({ size: [2.4, 1.18, 0.12], pos: [-8.84, 1.25, -1.35], mat: materials.frame });
  box({ size: [2.0, 0.08, 0.12], pos: [-8.78, 2.0, -1.35], mat: materials.wood });
  addDiningSet(-1.25, 4.78);
  addKitchenDetails();
  addBed(6.55, -3.7);
  addBed(6.55, 4.55);
  box({ size: [1.1, 1.9, 0.52], pos: [8.5, 1.0, -4.65], mat: new THREE.MeshStandardMaterial({ color: 0xebe3d8, roughness: 0.62 }), collider: true });
  box({ size: [1.1, 1.9, 0.52], pos: [8.5, 1.0, 5.5], mat: new THREE.MeshStandardMaterial({ color: 0xebe3d8, roughness: 0.62 }), collider: true });
  addBathroomDetails();
}

function buildScene() {
  addSky();

  const hemi = new THREE.HemisphereLight(0xf7fbff, 0x6e7669, 1.05);
  scene.add(hemi);

  const ambient = new THREE.AmbientLight(0xfff6e8, 0.24);
  scene.add(ambient);

  const sun = new THREE.DirectionalLight(0xfff1d2, 3.25);
  sun.position.set(-16, 24, -17);
  sun.target.position.set(-1.5, 0, 1.5);
  scene.add(sun.target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 88;
  sun.shadow.camera.left = -32;
  sun.shadow.camera.right = 32;
  sun.shadow.camera.top = 32;
  sun.shadow.camera.bottom = -32;
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.035;
  scene.add(sun);

  const fill = new THREE.DirectionalLight(0xc8ddff, 0.72);
  fill.position.set(12, 9, 12);
  scene.add(fill);

  const entryWash = new THREE.SpotLight(0xfff0c8, 1.2, 15, Math.PI / 4.5, 0.45, 1.3);
  entryWash.position.set(0.8, 2.65, -4.8);
  entryWash.target.position.set(0.5, 1.1, -7.5);
  entryWash.castShadow = true;
  entryWash.shadow.mapSize.set(1024, 1024);
  scene.add(entryWash);
  scene.add(entryWash.target);

  addLandscape();
  addPoolAndDeck();
  addRoomShell();
  addExteriorDetails();
  addFurnitureAndFixtures();

  colliders.push(
    { minX: -24, maxX: 24, minZ: -30, maxZ: -29.4 },
    { minX: -24, maxX: 24, minZ: 21, maxZ: 21.6 },
    { minX: -24, maxX: -23.4, minZ: -30, maxZ: 21.6 },
    { minX: 23.4, maxX: 24, minZ: -30, maxZ: 21.6 }
  );
}

function isBlocked(x, z) {
  const blockedByStatic = colliders.some(
    (c) =>
      x + player.radius > c.minX &&
      x - player.radius < c.maxX &&
      z + player.radius > c.minZ &&
      z - player.radius < c.maxZ
  );
  if (blockedByStatic) return true;

  return interactiveDoors.some((door) => {
    if (door.openAmount > 0.32) return false;
    const thickness = 0.16;
    const c = door.horizontal
      ? {
          minX: door.center.x - door.width / 2,
          maxX: door.center.x + door.width / 2,
          minZ: door.center.y - thickness,
          maxZ: door.center.y + thickness
        }
      : {
          minX: door.center.x - thickness,
          maxX: door.center.x + thickness,
          minZ: door.center.y - door.width / 2,
          maxZ: door.center.y + door.width / 2
        };
    return (
      x + player.radius > c.minX &&
      x - player.radius < c.maxX &&
      z + player.radius > c.minZ &&
      z - player.radius < c.maxZ
    );
  });
}

function movePlayer(dx, dz) {
  const nextX = camera.position.x + dx;
  const nextZ = camera.position.z + dz;
  if (!isBlocked(nextX, camera.position.z)) camera.position.x = nextX;
  if (!isBlocked(camera.position.x, nextZ)) camera.position.z = nextZ;
}

function updateZone() {
  const zone = zoneBounds.find(
    (z) =>
      camera.position.x >= z.minX &&
      camera.position.x <= z.maxX &&
      camera.position.z >= z.minZ &&
      camera.position.z <= z.maxZ
  );
  zoneLabel.textContent = zone ? zone.label : "Terreno";
}

function getNearestDoor(maxDistance = 2.65) {
  let nearest = null;
  let best = maxDistance;
  for (const door of interactiveDoors) {
    const distance = Math.hypot(camera.position.x - door.center.x, camera.position.z - door.center.y);
    if (distance < best) {
      best = distance;
      nearest = door;
    }
  }
  return nearest;
}

function toggleNearestDoor() {
  const door = getNearestDoor();
  if (!door) return false;
  door.targetOpen = !door.targetOpen;
  return true;
}

function animateDoors(delta) {
  for (const door of interactiveDoors) {
    const target = door.targetOpen ? 1 : 0;
    const step = Math.min(1, delta * 6.5);
    door.openAmount += (target - door.openAmount) * step;
    const eased = door.openAmount * door.openAmount * (3 - 2 * door.openAmount);
    door.group.rotation.y = door.openAngle * eased;
  }
}

function updateActionHint() {
  const door = getNearestDoor();
  actionHint.classList.toggle("is-visible", Boolean(door));
  if (door) {
    actionHint.textContent = door.targetOpen ? "E - fechar porta" : "E - abrir porta";
  }
}

function animateWater(elapsed) {
  if (reduceMotion) return;
  dynamicWater.forEach((mesh) => {
    mesh.position.y = 0.13 + Math.sin(elapsed * 1.7) * 0.012;
    mesh.rotation.z = Math.sin(elapsed * 0.7) * 0.002;
    const position = mesh.geometry?.attributes?.position;
    if (position) {
      for (let i = 0; i < position.count; i += 1) {
        const x = position.getX(i);
        const y = position.getY(i);
        position.setZ(i, Math.sin(x * 2.2 + elapsed * 1.8) * 0.014 + Math.cos(y * 2.8 + elapsed * 1.2) * 0.01);
      }
      position.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
    }
  });
  clouds.forEach((cloud, index) => {
    cloud.position.x += Math.sin(elapsed * 0.08 + index) * 0.0015;
  });
}

function tick() {
  const delta = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;
  const forward = Number(keys.has("KeyW") || keys.has("ArrowUp")) - Number(keys.has("KeyS") || keys.has("ArrowDown"));
  const strafe = Number(keys.has("KeyD") || keys.has("ArrowRight")) - Number(keys.has("KeyA") || keys.has("ArrowLeft"));
  const speed = (keys.has("ShiftLeft") || keys.has("ShiftRight") ? player.runSpeed : player.speed) * delta;

  if (jumpQueued && player.onGround) {
    player.verticalVelocity = player.jumpPower;
    player.onGround = false;
  }
  jumpQueued = false;
  player.verticalVelocity -= player.gravity * delta;
  camera.position.y += player.verticalVelocity * delta;
  if (camera.position.y <= player.eyeHeight) {
    camera.position.y = player.eyeHeight;
    player.verticalVelocity = 0;
    player.onGround = true;
  }

  if (forward || strafe) {
    const length = Math.hypot(strafe, forward) || 1;
    const sin = Math.sin(player.yaw);
    const cos = Math.cos(player.yaw);
    const dx = ((strafe / length) * cos - (forward / length) * sin) * speed;
    const dz = (-(strafe / length) * sin - (forward / length) * cos) * speed;
    movePlayer(dx, dz);
  }

  animateDoors(delta);
  animateWater(elapsed);
  updateZone();
  updateActionHint();
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}

function lockPointer() {
  canvas.requestPointerLock?.();
  enterButton.classList.add("is-hidden");
  canvas.focus();
}

document.addEventListener("pointerlockchange", () => {
  if (document.pointerLockElement !== canvas) {
    enterButton.classList.remove("is-hidden");
  }
});

document.addEventListener("mousemove", (event) => {
  if (document.pointerLockElement !== canvas) return;
  player.yaw -= event.movementX * 0.00225;
  player.pitch -= event.movementY * 0.00225;
  player.pitch = Math.max(-1.25, Math.min(1.15, player.pitch));
  camera.rotation.y = player.yaw;
  camera.rotation.x = player.pitch;
});

document.addEventListener("keydown", (event) => {
  keys.add(event.code);
  if (["KeyW", "KeyA", "KeyS", "KeyD", "KeyE", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) {
    event.preventDefault();
  }
  if (event.code === "Space" && !event.repeat) jumpQueued = true;
  if (event.code === "KeyE" && !event.repeat) toggleNearestDoor();
  if (event.code === "Enter") lockPointer();
});

document.addEventListener("keyup", (event) => {
  keys.delete(event.code);
});

enterButton.addEventListener("click", lockPointer);
canvas.addEventListener("click", lockPointer);

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

buildScene();
window.__tourDebug = {
  camera,
  scene,
  colliders,
  doors: interactiveDoors,
  toggleNearestDoor,
  queueJump: () => {
    jumpQueued = true;
  },
  getPosition: () => ({
    x: camera.position.x,
    y: camera.position.y,
    z: camera.position.z
  }),
  getDoorStates: () => interactiveDoors.map((door) => ({
    x: door.center.x,
    z: door.center.y,
    openAmount: door.openAmount,
    targetOpen: door.targetOpen
  }))
};
tick();
