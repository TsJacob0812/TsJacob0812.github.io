import * as THREE from "three";

const canvas = document.querySelector("#drive-view");
const overlay = document.querySelector("#start-overlay");
const startButton = document.querySelector("#start-button");
const transformFlash = document.querySelector("#transform-flash");
const speedDisplay = document.querySelector("#speed");
const gearDisplay = document.querySelector("#gear");
const districtDisplay = document.querySelector("#district");
const dayPhaseDisplay = document.querySelector("#day-phase");
const message = document.querySelector("#game-message");
const lightsButton = document.querySelector("#lights-toggle");
const lightsLabel = document.querySelector("#lights-label");

const scene = new THREE.Scene();
scene.fog = new THREE.Fog("#9dbbc4", 300, 2400);

const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 2600);
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;

const hemisphere = new THREE.HemisphereLight("#d9e8ef", "#343b35", 1.5);
scene.add(hemisphere);
const ambient = new THREE.AmbientLight("#bacde6", 0.22);
scene.add(ambient);
const sunlight = new THREE.DirectionalLight("#ffe0b0", 2.4);
sunlight.position.set(-180, 260, 100);
sunlight.castShadow = true;
sunlight.shadow.mapSize.set(2048, 2048);
sunlight.shadow.camera.near = 1;
sunlight.shadow.camera.far = 1200;
sunlight.shadow.camera.left = -140;
sunlight.shadow.camera.right = 140;
sunlight.shadow.camera.top = 140;
sunlight.shadow.camera.bottom = -140;
sunlight.shadow.camera.updateProjectionMatrix();
sunlight.shadow.radius = 3;
sunlight.shadow.bias = -0.00015;
sunlight.shadow.normalBias = 0.035;
scene.add(sunlight);
scene.add(sunlight.target);

const skyUniforms = {
  uTop: { value: new THREE.Color("#315b91") },
  uHorizon: { value: new THREE.Color("#eab58e") },
  uSunColor: { value: new THREE.Color("#fff0cf") },
  uSunDirection: { value: new THREE.Vector3(0, 0.45, -1) },
  uNight: { value: 0 },
  uTime: { value: 0 },
};
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(2400, 48, 32),
  new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vDirection;
      void main() {
        vDirection = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDirection;
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uSunColor;
      uniform vec3 uSunDirection;
      uniform float uNight;
      uniform float uTime;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      void main() {
        vec3 direction = normalize(vDirection);
        float height = clamp(direction.y * 0.5 + 0.5, 0.0, 1.0);
        float gradient = pow(height, 0.68);
        vec3 color = mix(uHorizon, uTop, gradient);

        vec2 cloudUv = direction.xz / max(direction.y + 0.42, 0.24);
        float clouds = noise(cloudUv * 4.2 + vec2(uTime * 0.00015, -uTime * 0.00007));
        float cloudMask = smoothstep(0.53, 0.76, clouds) * (1.0 - smoothstep(0.25, 0.82, direction.y));
        vec3 cloudColor = mix(uHorizon * 1.15, vec3(0.92, 0.96, 1.0), smoothstep(0.08, 0.65, direction.y));
        color = mix(color, cloudColor, cloudMask * (0.25 + 0.45 * (1.0 - uNight)));

        float sunDot = max(dot(direction, normalize(uSunDirection)), 0.0);
        float sunDisc = smoothstep(0.99955, 0.99982, sunDot) * (1.0 - uNight * 0.92);
        float sunGlow = pow(sunDot, 28.0) * (0.12 + 0.28 * (1.0 - uNight));
        color += uSunColor * (sunDisc * 2.0 + sunGlow);

        float moonDot = max(dot(direction, -normalize(uSunDirection)), 0.0);
        float moonDisc = smoothstep(0.99955, 0.99982, moonDot) * uNight;
        float moonGlow = pow(moonDot, 24.0) * uNight * 0.42;
        color += vec3(0.62, 0.78, 1.0) * (moonDisc * 1.7 + moonGlow);

        vec3 starCell = floor(direction * 420.0);
        float star = step(0.9988, hash31(starCell)) * smoothstep(0.02, 0.38, direction.y);
        color += vec3(0.72, 0.84, 1.0) * star * uNight * (0.55 + 0.45 * sin(uTime * 0.001 + hash31(starCell + vec3(8.0)) * 6.28));
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  }),
);
sky.frustumCulled = false;
sky.renderOrder = -1;
scene.add(sky);

function surfaceHash(x, y, cells, seed) {
  const wrappedX = ((x % cells) + cells) % cells;
  const wrappedY = ((y % cells) + cells) % cells;
  let value = Math.imul(wrappedX + seed * 1013, 0x45d9f3b);
  value ^= Math.imul(wrappedY + seed * 7919, 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
}

function surfaceNoise(x, y, cells, seed) {
  const gridX = (x / 256) * cells;
  const gridY = (y / 256) * cells;
  const cellX = Math.floor(gridX);
  const cellY = Math.floor(gridY);
  const blendX = THREE.MathUtils.smoothstep(gridX - cellX, 0, 1);
  const blendY = THREE.MathUtils.smoothstep(gridY - cellY, 0, 1);
  const top = THREE.MathUtils.lerp(
    surfaceHash(cellX, cellY, cells, seed),
    surfaceHash(cellX + 1, cellY, cells, seed),
    blendX,
  );
  const bottom = THREE.MathUtils.lerp(
    surfaceHash(cellX, cellY + 1, cells, seed),
    surfaceHash(cellX + 1, cellY + 1, cells, seed),
    blendX,
  );
  return THREE.MathUtils.lerp(top, bottom, blendY);
}

function createSurfaceMaterial(colorHex, {
  tileSize,
  roughness = 0.9,
  metalness = 0,
  bumpScale = 0.12,
  clearcoat = 0,
  seed = 1,
} = {}) {
  const size = 256;
  const baseColor = new THREE.Color(colorHex).getHex(THREE.SRGBColorSpace);
  const baseChannels = [
    (baseColor >> 16) & 255,
    (baseColor >> 8) & 255,
    baseColor & 255,
  ];
  const colorData = new Uint8Array(size * size * 4);
  const bumpData = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const coarse = surfaceNoise(x, y, 8, seed);
      const medium = surfaceNoise(x, y, 32, seed + 3);
      const fine = surfaceNoise(x, y, 96, seed + 7);
      const grain = surfaceNoise(x, y, 256, seed + 11);
      const variation = (coarse - 0.5) * 0.15 +
        (medium - 0.5) * 0.12 +
        (fine - 0.5) * 0.08 +
        (grain - 0.5) * 0.1;
      const bump = THREE.MathUtils.clamp(
        0.5 + (coarse - 0.5) * 0.25 + (medium - 0.5) * 0.3 +
          (fine - 0.5) * 0.42 + (grain - 0.5) * 0.36,
        0,
        1,
      );
      const pixel = (y * size + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        colorData[pixel + channel] = Math.round(
          THREE.MathUtils.clamp(baseChannels[channel] * (1 + variation), 0, 255),
        );
        bumpData[pixel + channel] = Math.round(bump * 255);
      }
      colorData[pixel + 3] = 255;
      bumpData[pixel + 3] = 255;
    }
  }
  const colorMap = new THREE.DataTexture(
    colorData,
    size,
    size,
    THREE.RGBAFormat,
  );
  colorMap.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.DataTexture(
    bumpData,
    size,
    size,
    THREE.RGBAFormat,
  );
  for (const texture of [colorMap, bumpMap]) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
  }
  colorMap.userData.tileSize = tileSize;
  return new THREE.MeshPhysicalMaterial({
    color: "#ffffff",
    map: colorMap,
    bumpMap,
    bumpScale,
    roughness,
    metalness,
    clearcoat,
    clearcoatRoughness: 0.2,
    envMapIntensity: 0.72,
    userData: { tileSize },
  });
}

const materials = {
  grass: createSurfaceMaterial("#52634e", {
    tileSize: 9,
    roughness: 1,
    bumpScale: 0.16,
    seed: 1,
  }),
  asphalt: createSurfaceMaterial("#30363b", {
    tileSize: 3.2,
    roughness: 0.94,
    bumpScale: 0.1,
    clearcoat: 0.16,
    seed: 2,
  }),
  sidewalk: createSurfaceMaterial("#888d88", {
    tileSize: 7,
    roughness: 0.92,
    bumpScale: 0.07,
    seed: 3,
  }),
  line: new THREE.MeshStandardMaterial({ color: "#e8d8a4", roughness: 1 }),
  roadEdge: new THREE.MeshStandardMaterial({
    color: "#d8d1bd",
    roughness: 0.76,
    metalness: 0.08,
    emissive: "#242321",
    emissiveIntensity: 0.14,
  }),
  sand: createSurfaceMaterial("#c5a873", {
    tileSize: 8,
    roughness: 1,
    bumpScale: 0.2,
    seed: 4,
  }),
  water: createSurfaceMaterial("#367f91", {
    tileSize: 28,
    roughness: 0.24,
    metalness: 0.22,
    bumpScale: 0.18,
    clearcoat: 0.62,
    seed: 5,
  }),
  foam: createSurfaceMaterial("#c6e2d7", {
    tileSize: 3.5,
    roughness: 0.78,
    bumpScale: 0.12,
    seed: 6,
  }),
  mountain: ["#58655d", "#68736a", "#77796d", "#4d5a55"].map(
    (color, index) => createSurfaceMaterial(color, {
      tileSize: 18,
      roughness: 1,
      bumpScale: 0.28,
      seed: 7 + index,
    }),
  ),
  concrete: createSurfaceMaterial("#929891", {
    tileSize: 5,
    roughness: 0.88,
    bumpScale: 0.1,
    seed: 11,
  }),
  damDetail: new THREE.MeshStandardMaterial({
    color: "#414a4a",
    roughness: 0.62,
    metalness: 0.2,
  }),
  bridgeSteel: new THREE.MeshStandardMaterial({
    color: "#53636a",
    metalness: 0.74,
    roughness: 0.28,
  }),
  bridgeCable: new THREE.MeshStandardMaterial({
    color: "#c0aa82",
    metalness: 0.78,
    roughness: 0.25,
  }),
  boost: new THREE.MeshStandardMaterial({
    color: "#39d8ef",
    emissive: "#087f9d",
    emissiveIntensity: 1.8,
    metalness: 0.25,
    roughness: 0.32,
  }),
  palmTrunk: new THREE.MeshStandardMaterial({ color: "#72563a", roughness: 1 }),
  palmLeaf: new THREE.MeshStandardMaterial({ color: "#46644a", roughness: 1 }),
  house: ["#c89468", "#d9c7a2", "#718995", "#b7ba9b", "#bb7863"].map(
    (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.92 }),
  ),
  roof: ["#714b3c", "#4c5353", "#8b6042"].map(
    (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.88 }),
  ),
  door: new THREE.MeshStandardMaterial({ color: "#49392e", roughness: 0.92 }),
  lamp: new THREE.MeshStandardMaterial({
    color: "#fff1bd",
    emissive: "#ffcf74",
    emissiveIntensity: 1.4,
  }),
  carTailLamp: new THREE.MeshStandardMaterial({
    color: "#ff4056",
    emissive: "#fa1534",
    emissiveIntensity: 1.8,
    roughness: 0.24,
  }),
  streetBulb: new THREE.MeshStandardMaterial({
    color: "#fff0ce",
    emissive: "#ffbd68",
    emissiveIntensity: 0,
    roughness: 0.2,
  }),
  parkedCar: ["#c9343d", "#d7d2c4", "#397e96", "#d4a547", "#46535c"].map(
    (color) =>
      new THREE.MeshPhysicalMaterial({
        color,
        metalness: 0.58,
        roughness: 0.24,
        clearcoat: 0.88,
        clearcoatRoughness: 0.18,
      }),
  ),
  carGlass: new THREE.MeshPhysicalMaterial({
    color: "#253b45",
    metalness: 0.28,
    roughness: 0.13,
    transparent: true,
    opacity: 0.82,
    clearcoat: 0.85,
  }),
  pedestrianShirts: ["#e07c52", "#4d9b91", "#d0ad51", "#727fc0", "#b86478"].map(
    (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.82 }),
  ),
  pedestrianPants: new THREE.MeshStandardMaterial({ color: "#303947", roughness: 0.9 }),
  pedestrianSkin: new THREE.MeshStandardMaterial({ color: "#b88161", roughness: 0.86 }),
  wave: new THREE.MeshBasicMaterial({
    color: "#d8f6f1",
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  }),
  boostTrail: new THREE.MeshBasicMaterial({
    color: "#ff2638",
    transparent: true,
    opacity: 0.8,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  }),
  rubber: new THREE.MeshStandardMaterial({ color: "#17191b", roughness: 0.86 }),
  building: ["#6b737a", "#827b73", "#a09583", "#646d77", "#8a8580"].map(
    (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.84 }),
  ),
  storefront: ["#d9b795", "#c5d0c5", "#cbb9a7", "#b8c5cb", "#d0b1a3"].map(
    (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.88 }),
  ),
  awning: ["#d65b45", "#397c85", "#d3a13e", "#647d55", "#84638c"].map(
    (color) =>
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.76,
        metalness: 0.04,
      }),
  ),
  glass: new THREE.MeshStandardMaterial({
    color: "#71919c",
    roughness: 0.24,
    metalness: 0.28,
    emissive: "#16252c",
  }),
  tree: new THREE.MeshStandardMaterial({ color: "#31483b", roughness: 1 }),
  trunk: new THREE.MeshStandardMaterial({ color: "#554638", roughness: 1 }),
};

const glareCanvas = document.createElement("canvas");
glareCanvas.width = 128;
glareCanvas.height = 128;
const glareContext = glareCanvas.getContext("2d");
if (!glareContext) throw new Error("Could not create vehicle light glare.");
const glareGradient = glareContext.createRadialGradient(64, 64, 2, 64, 64, 64);
glareGradient.addColorStop(0, "rgba(255,255,255,1)");
glareGradient.addColorStop(0.12, "rgba(255,255,255,0.78)");
glareGradient.addColorStop(0.38, "rgba(255,255,255,0.22)");
glareGradient.addColorStop(1, "rgba(255,255,255,0)");
glareContext.fillStyle = glareGradient;
glareContext.fillRect(0, 0, 128, 128);
const glareTexture = new THREE.CanvasTexture(glareCanvas);
glareTexture.colorSpace = THREE.SRGBColorSpace;

function addLightGlare(parent, color, position, size) {
  const material = new THREE.SpriteMaterial({
    map: glareTexture,
    color,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.position.set(...position);
  sprite.scale.set(size, size, 1);
  parent.add(sprite);
  return sprite;
}

const worldHalfWidth = 1240;
const northBoundary = 880;
const southBoundary = -1530;
const roadWidth = 26;
const damWallZ = -1450;
const MAX_DISPLAY_SPEED_MPH = 5000;
const MAX_CAR_SPEED_MPH = 5000;
const MAX_FLIGHT_SPEED_MPH = 1500;
const MAX_REGULAR_ROAD_SPEED_MPH = 700;
const SPEED_RUN_MAX_DAY_RATE = 600;
const MAX_CAR_SPEED = MAX_CAR_SPEED_MPH / 2.25;
const MAX_DRIVE_SPEED = MAX_CAR_SPEED;
const MAX_FLIGHT_SPEED = MAX_FLIGHT_SPEED_MPH / 2.25;
const GEARS = 10;
const MPH_PER_GEAR = MAX_DISPLAY_SPEED_MPH / GEARS;
const SHOCKWAVE_START_MPH = 250;
const HIGHWAY_START_X = worldHalfWidth - 80;
const HIGHWAY_CENTER_Z = -50;
const HIGHWAY_HEADING_YAW = -Math.PI / 2;
const HIGHWAY_WIDTH = 64;
const HIGHWAY_SEGMENT_LENGTH = 5000;
const HIGHWAY_SEGMENT_COUNT = 24;
const HIGHWAY_RAMP_END_X = HIGHWAY_START_X + HIGHWAY_SEGMENT_LENGTH;
const HIGHWAY_CRUISE_HEIGHT = 96;
const HIGHWAY_RAMP_SLOPE =
  HIGHWAY_CRUISE_HEIGHT / (HIGHWAY_RAMP_END_X - HIGHWAY_START_X);
const HIGHWAY_REBASE_THRESHOLD = 100000;
const HIGHWAY_REBASE_DISTANCE = 80000;
const HIGHWAY_LANE_LIMIT = HIGHWAY_WIDTH / 2 - 5;
const SPEED_RUN_APPROACH_SPEED = 180;
const SPEED_RUN_CRASH_TIME = 40;
const obstacles = [];
const streetlightFixtures = [];
const bridgeAccentLights = [];
const trafficCars = [];
const pedestrians = [];
const beachWaves = [];
const boostTrails = [];
const boostTrailGeometry = new THREE.BoxGeometry(0.58, 0.12, 1);
let boostFireParticles = [];
const boostFireGeometry = new THREE.ConeGeometry(0.22, 1, 10);
const boostFireOrientation = new THREE.Quaternion().setFromAxisAngle(
  new THREE.Vector3(1, 0, 0),
  Math.PI / 2,
);
const boostExhaustPosition = new THREE.Vector3();
const boostExhaustDirection = new THREE.Vector3();
const boostExhaustSide = new THREE.Vector3();
const boostExhaustVelocity = new THREE.Vector3();
const shockwaveGeometry = new THREE.RingGeometry(0.94, 1, 48);
const shockwaves = Array.from({ length: 5 }, () => {
  const material = new THREE.MeshBasicMaterial({
    color: "#ffffff",
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(shockwaveGeometry, material);
  mesh.visible = false;
  scene.add(mesh);
  return { mesh, material, age: 0, lifetime: 0.42 };
});
let shockwaveIndex = 0;
let boostTrailTimer = 0;
let waveClock = 0;
const DAY_PHASE_SECONDS = 5 * 60;
const DAY_CYCLE_SECONDS = DAY_PHASE_SECONDS * 6;
const dayPhases = [
  {
    name: "MORNING",
    top: "#527aa9",
    horizon: "#f8a879",
    sun: "#ffd0a0",
    sky: "#a9c7e5",
    ground: "#514b43",
    intensity: 1.8,
    elevation: 0.2,
    night: 0,
  },
  {
    name: "LATE MORNING",
    top: "#2786d0",
    horizon: "#c8eaff",
    sun: "#fff2d6",
    sky: "#b5dfff",
    ground: "#607754",
    intensity: 2.8,
    elevation: 0.62,
    night: 0,
  },
  {
    name: "NOON",
    top: "#1678ce",
    horizon: "#d5efff",
    sun: "#fff9e7",
    sky: "#c4e6ff",
    ground: "#70815d",
    intensity: 3.3,
    elevation: 0.94,
    night: 0,
  },
  {
    name: "AFTERNOON",
    top: "#547ca0",
    horizon: "#ffd096",
    sun: "#ffbd79",
    sky: "#c4d1dc",
    ground: "#645747",
    intensity: 2.3,
    elevation: 0.48,
    night: 0,
  },
  {
    name: "EVENING",
    top: "#34385e",
    horizon: "#ef735c",
    sun: "#ff9b61",
    sky: "#77718b",
    ground: "#332d35",
    intensity: 0.52,
    elevation: 0.025,
    night: 0.72,
  },
  {
    name: "NIGHT",
    top: "#010207",
    horizon: "#03050a",
    sun: "#111a2b",
    sky: "#080b12",
    ground: "#030405",
    intensity: 0.002,
    elevation: -0.58,
    night: 1,
  },
];
const dayPalette = dayPhases.map((phase) => ({
  ...phase,
  topColor: new THREE.Color(phase.top),
  horizonColor: new THREE.Color(phase.horizon),
  sunColor: new THREE.Color(phase.sun),
  skyColor: new THREE.Color(phase.sky),
  groundColor: new THREE.Color(phase.ground),
}));
const dayScratch = {
  top: new THREE.Color(),
  horizon: new THREE.Color(),
  sun: new THREE.Color(),
  sky: new THREE.Color(),
  ground: new THREE.Color(),
};

function box(parent, width, height, depth, material, position, options = {}) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    material,
  );
  mesh.position.set(...position);
  mesh.castShadow = options.castShadow ?? false;
  mesh.receiveShadow = options.receiveShadow ?? false;
  parent.add(mesh);
  return mesh;
}

function createGaugeCluster() {
  const gaugeCanvas = document.createElement("canvas");
  gaugeCanvas.width = 512;
  gaugeCanvas.height = 192;
  const context = gaugeCanvas.getContext("2d");
  if (!context) throw new Error("Could not create the dashboard gauges.");

  context.fillStyle = "#10171b";
  context.fillRect(0, 0, gaugeCanvas.width, gaugeCanvas.height);
  for (const centerX of [112, 256, 400]) {
    const radius = centerX === 256 ? 66 : 72;
    context.beginPath();
    context.arc(centerX, 96, radius, 0, Math.PI * 2);
    context.fillStyle = "#080d11";
    context.fill();
    context.lineWidth = 5;
    context.strokeStyle = "#66747b";
    context.stroke();
    for (let tick = 0; tick <= 10; tick += 1) {
      const angle = Math.PI * 0.78 + (Math.PI * 1.44 * tick) / 10;
      const inner = radius - 14;
      const outer = radius - 5;
      context.beginPath();
      context.moveTo(
        centerX + Math.cos(angle) * inner,
        96 + Math.sin(angle) * inner,
      );
      context.lineTo(
        centerX + Math.cos(angle) * outer,
        96 + Math.sin(angle) * outer,
      );
      context.strokeStyle = tick > 8 ? "#ff5864" : "#c4d2d7";
      context.lineWidth = tick % 2 === 0 ? 3 : 1.5;
      context.stroke();
    }
    const needleAngle = centerX === 256 ? -Math.PI * 0.2 : -Math.PI * 0.46;
    context.beginPath();
    context.moveTo(centerX, 96);
    context.lineTo(
      centerX + Math.cos(needleAngle) * (radius - 22),
      96 + Math.sin(needleAngle) * (radius - 22),
    );
    context.strokeStyle = "#ff4357";
    context.lineWidth = 3;
    context.stroke();
    context.beginPath();
    context.arc(centerX, 96, 7, 0, Math.PI * 2);
    context.fillStyle = "#dce4e6";
    context.fill();
  }
  context.font = "700 20px Arial, sans-serif";
  context.textAlign = "center";
  context.fillStyle = "#a9f6f1";
  context.fillText("km/h", 256, 110);
  context.font = "700 13px Arial, sans-serif";
  context.fillStyle = "#bac6cb";
  context.fillText("RPM", 112, 164);
  context.fillText("SPEED", 400, 164);

  const texture = new THREE.CanvasTexture(gaugeCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return new THREE.MeshBasicMaterial({
    map: texture,
    toneMapped: false,
  });
}

function addGround(width, depth, material, x, z, y = -0.08) {
  const geometry = new THREE.PlaneGeometry(width, depth);
  const uv = geometry.attributes.uv;
  const tileSize = material.userData?.tileSize;
  if (tileSize) {
    for (let index = 0; index < uv.count; index += 1) {
      uv.setXY(
        index,
        uv.getX(index) * width / tileSize,
        uv.getY(index) * depth / tileSize,
      );
    }
    uv.needsUpdate = true;
  }
  const ground = new THREE.Mesh(
    geometry,
    material,
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(x, y, z);
  ground.receiveShadow = true;
  scene.add(ground);
}

function addGroundRect(left, right, bottom, top, material, y = -0.08) {
  addGround(
    right - left,
    top - bottom,
    material,
    (left + right) / 2,
    (bottom + top) / 2,
    y,
  );
}

function createRoute() {
  const points = [
    [0, 0, 0],
    [0, 0, -280],
    [150, 0, -420],
    [380, 0, -540],
    [520, 5, -760],
    [520, 18, -1000],
    [360, 34, -1260],
    [220, 52, -1450],
    [-220, 52, -1450],
    [-360, 34, -1260],
    [-520, 18, -1000],
    [-520, 5, -760],
    [-400, 0, -520],
    [-300, 0, -390],
    [-240, 0, -180],
    [-220, 0, 80],
    [-220, 0, 280],
    [-100, 0, 430],
    [140, 0, 450],
    [360, 0, 300],
    [460, 0, 70],
    [360, 0, -160],
    [180, 0, -250],
    [0, 0, 180],
  ].map(([x, y, z]) => new THREE.Vector3(x, y, z));
  return new THREE.CatmullRomCurve3(points, true, "catmullrom", 0.15);
}

function createRibbon(
  curve,
  width,
  material,
  heightOffset,
  segments = 700,
  centerOffset = 0,
) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const textureLength = material.userData?.tileSize ?? 4;
  const curveLength = curve.getLength();
  for (let index = 0; index <= segments; index += 1) {
    const t = index / segments;
    const point = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    const side = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();
    const centerX = point.x + side.x * centerOffset;
    const centerZ = point.z + side.z * centerOffset;
    positions.push(
      centerX + (side.x * width) / 2,
      point.y + heightOffset,
      centerZ + (side.z * width) / 2,
      centerX - (side.x * width) / 2,
      point.y + heightOffset,
      centerZ - (side.z * width) / 2,
    );
    uvs.push(
      (t * curveLength) / textureLength,
      width / textureLength,
      (t * curveLength) / textureLength,
      0,
    );
    if (index < segments) {
      const current = index * 2;
      indices.push(
        current,
        current + 1,
        current + 2,
        current + 1,
        current + 3,
        current + 2,
      );
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const road = new THREE.Mesh(geometry, material);
  road.receiveShadow = true;
  scene.add(road);
  return road;
}

function addHouse(x, z, style = 0) {
  const house = new THREE.Group();
  house.position.set(x, 0, z);
  const width = 29;
  const depth = 26;
  const wallHeight = 12 + (style % 3) * 2;
  const roofHeight = 8;
  box(house, width + 1, 0.35, depth + 1, materials.sidewalk, [0, 0.18, 0]);
  box(
    house,
    width,
    wallHeight,
    depth,
    materials.house[style % materials.house.length],
    [0, wallHeight / 2 + 0.35, 0],
    {
      castShadow: true,
      receiveShadow: true,
    },
  );
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(width * 0.78, roofHeight, 4, 1, true),
    materials.roof[style % materials.roof.length],
  );
  roof.position.y = wallHeight + 0.35 + roofHeight / 2;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  roof.receiveShadow = true;
  house.add(roof);

  for (const side of [-1, 1]) {
    box(house, 4.2, 4.2, 0.2, materials.glass, [
      side * 7,
      wallHeight * 0.62,
      depth / 2 + 0.12,
    ]);
    box(house, 0.2, 4.2, 4.2, materials.glass, [
      side * (width / 2 + 0.12),
      wallHeight * 0.62,
      0,
    ]);
  }
  box(house, 5, 8, 0.24, materials.door, [0, 4.35, depth / 2 + 0.14]);
  box(house, 8, 0.7, 5, materials.roof[style % materials.roof.length], [
    0,
    wallHeight + 0.55,
    depth / 2 + 2.3,
  ]);
  box(house, 8, 0.28, 1.4, materials.sidewalk, [
    0,
    0.5,
    depth / 2 + 3.2,
  ]);
  box(house, 7, 0.25, 7, materials.concrete, [
    style % 2 === 0 ? -9 : 9,
    0.16,
    -depth / 2 - 5,
  ]);
  for (const side of [-1, 1]) {
    const planter = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.9, 2.2),
      materials.palmTrunk,
    );
    planter.position.set(side * 9, 0.56, depth / 2 + 3.8);
    planter.castShadow = true;
    house.add(planter);
    const shrub = new THREE.Mesh(
      new THREE.SphereGeometry(1.25, 8, 6),
      materials.tree,
    );
    shrub.position.set(side * 9, 1.65, depth / 2 + 3.8);
    shrub.scale.set(1.3, 0.8, 0.9);
    shrub.castShadow = true;
    house.add(shrub);
  }
  scene.add(house);
  obstacles.push({ x, z, halfWidth: width / 2 + 1, halfDepth: depth / 2 + 1 });
}

function addBuilding(x, z, style = 0) {
  const width = 42;
  const depth = 36;
  const height = 28 + style * 4;
  box(
    scene,
    width,
    height,
    depth,
    materials.building[style % materials.building.length],
    [x, height / 2, z],
    {
      castShadow: true,
      receiveShadow: true,
    },
  );
  box(scene, width + 5, 0.45, depth + 5, materials.sidewalk, [x, 0.22, z], {
    castShadow: true,
    receiveShadow: true,
  });
  box(scene, width + 2, 0.8, depth + 2, materials.damDetail, [
    x,
    height + 0.4,
    z,
  ]);
  for (let floor = 0; floor < Math.floor(height / 8); floor += 1) {
    const windowY = 5 + floor * 8;
    for (const windowX of [-14, 0, 14]) {
      for (const side of [-1, 1]) {
        box(scene, 6, 4.5, 0.18, materials.glass, [
          x + windowX,
          windowY,
          z + side * (depth / 2 + 0.11),
        ]);
        box(scene, 0.18, 4.5, 5.5, materials.glass, [
          x + side * (width / 2 + 0.11),
          windowY,
          z + windowX * 0.9,
        ]);
      }
    }
  }
  for (const side of [-1, 1]) {
    box(scene, width + 2, 0.38, 0.35, materials.concrete, [
      x,
      height + 0.9,
      z + side * (depth / 2 + 0.1),
    ]);
    box(scene, 0.35, 0.38, depth + 2, materials.concrete, [
      x + side * (width / 2 + 0.1),
      height + 0.9,
      z,
    ]);
  }
  box(scene, 12, 1.2, 8, materials.bridgeSteel, [x, height + 1.4, z], {
    castShadow: true,
  });
  for (const side of [-1, 1]) {
    box(scene, 7, 1.4, 0.25, materials.lamp, [
      x + side * 12,
      2.2,
      z + depth / 2 + 0.25,
    ]);
  }
  obstacles.push({ x, z, halfWidth: width / 2 + 1, halfDepth: depth / 2 + 1 });
}

function addShopSign(parent, title, subtitle, color) {
  const signCanvas = document.createElement("canvas");
  signCanvas.width = 512;
  signCanvas.height = 144;
  const context = signCanvas.getContext("2d");
  if (!context) throw new Error("Could not create storefront sign.");

  context.fillStyle = "#13242a";
  context.fillRect(0, 0, signCanvas.width, signCanvas.height);
  context.fillStyle = color;
  context.fillRect(9, 9, signCanvas.width - 18, signCanvas.height - 18);
  context.fillStyle = "#142127";
  context.fillRect(17, 17, signCanvas.width - 34, signCanvas.height - 34);
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = "#fff4db";
  context.font = "700 50px Arial, sans-serif";
  context.fillText(title, 256, 63, 450);
  context.fillStyle = color;
  context.font = "600 19px Arial, sans-serif";
  context.fillText(subtitle, 256, 108, 450);

  const texture = new THREE.CanvasTexture(signCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(15, 4.2),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
  );
  parent.add(sign);
  return sign;
}

function addStorefront(x, z, roadSide, style) {
  const shop = new THREE.Group();
  shop.position.set(x, 0, z);
  const width = 42;
  const depth = 26;
  const height = 17;
  const faceZ = roadSide * (depth / 2 + 0.12);
  const businesses = [
    ["COAST MART", "GROCERIES · ICE · SUNDRIES"],
    ["TIDE & TIRE", "TIRES · SERVICE · ALIGNMENT"],
    ["PALM MARKET", "FRESH FOOD · OPEN DAILY"],
    ["SAND BAR", "COFFEE · JUICE · BREAKFAST"],
    ["BOARDWALK", "SURF · SKATE · BEACHWEAR"],
    ["SUNSET AUTO", "PARTS · REPAIRS · TOWING"],
    ["CORNER DELI", "SANDWICHES · COLD DRINKS"],
    ["HARBOR SUPPLY", "HARDWARE · MARINE GOODS"],
  ];
  const [title, subtitle] = businesses[style % businesses.length];
  const awningMaterial = materials.awning[style % materials.awning.length];
  box(
    shop,
    width,
    height,
    depth,
    materials.storefront[style % materials.storefront.length],
    [0, height / 2 + 0.25, 0],
    { castShadow: true, receiveShadow: true },
  );
  box(shop, width + 3, 0.45, depth + 3, materials.sidewalk, [0, 0.22, 0], {
    castShadow: true,
    receiveShadow: true,
  });
  box(shop, width + 1, 0.65, depth + 1, materials.damDetail, [
    0,
    height + 0.55,
    0,
  ]);
  box(shop, width + 3, 0.65, 3.2, awningMaterial, [
    0,
    12.6,
    roadSide * (depth / 2 + 1.4),
  ]);
  for (const windowX of [-13, 0, 13]) {
    box(shop, 9, 6.6, 0.3, materials.glass, [
      windowX,
      7.2,
      faceZ,
    ]);
    box(shop, 0.22, 6.8, 0.5, materials.bridgeSteel, [
      windowX - 4.7,
      7.2,
      faceZ,
    ]);
    box(shop, 0.22, 6.8, 0.5, materials.bridgeSteel, [
      windowX + 4.7,
      7.2,
      faceZ,
    ]);
  }
  box(shop, 5.2, 8.5, 0.4, materials.door, [
    0,
    4.8,
    faceZ,
  ]);
  for (const xPost of [-19, 19]) {
    box(shop, 0.9, 11, 0.9, materials.concrete, [
      xPost,
      5.7,
      roadSide * (depth / 2 + 1.2),
    ], { castShadow: true });
  }
  const sign = addShopSign(shop, title, subtitle, ["#e87551", "#57a1a0", "#dfa943", "#768f65"][style % 4]);
  sign.position.set(0, 15.1, roadSide * (depth / 2 + 0.46));
  sign.rotation.y = roadSide < 0 ? Math.PI : 0;
  for (const side of [-1, 1]) {
    box(shop, 0.45, 0.42, depth - 4, materials.concrete, [
      side * (width / 2 + 0.8),
      0.3,
      0,
    ]);
    const planter = new THREE.Mesh(
      new THREE.BoxGeometry(4.5, 0.8, 2.2),
      materials.palmTrunk,
    );
    planter.position.set(side * 14, 0.6, roadSide * (depth / 2 + 4.8));
    planter.castShadow = true;
    shop.add(planter);
    const plant = new THREE.Mesh(
      new THREE.SphereGeometry(1.3, 8, 6),
      materials.tree,
    );
    plant.scale.set(1.35, 0.8, 0.9);
    plant.position.set(side * 14, 1.55, roadSide * (depth / 2 + 4.8));
    plant.castShadow = true;
    shop.add(plant);
  }
  scene.add(shop);
  obstacles.push({
    x,
    z,
    halfWidth: width / 2 + 2,
    halfDepth: depth / 2 + 2,
  });
}

function addCommercialStreets(route) {
  const avenueZs = [70, 235, 400, 565];
  const blockXs = [-720, -480, -240, 0, 240, 480, 720];
  let style = 0;
  for (const avenueZ of avenueZs) {
    const frontageZ = avenueZ + 34;
    for (const x of blockXs) {
      let nearestDistance = Infinity;
      const location = new THREE.Vector3(x, 0, frontageZ);
      for (let sample = 0; sample <= 160; sample += 1) {
        nearestDistance = Math.min(
          nearestDistance,
          location.distanceTo(route.getPointAt(sample / 160)),
        );
      }
      if (nearestDistance > 43) {
        addStorefront(x, frontageZ, -1, style);
        style += 1;
      }
    }
  }
}

function addNeighborhood(route) {
  const houseXs = [];
  for (let x = -900; x <= 900; x += 120) {
    houseXs.push(x);
  }
  let style = 0;
  for (const z of [660, 760]) {
    for (const x of houseXs) {
      let nearestDistance = Infinity;
      const location = new THREE.Vector3(x, 0, z);
      for (let sample = 0; sample <= 120; sample += 1) {
        nearestDistance = Math.min(
          nearestDistance,
          location.distanceTo(route.getPointAt(sample / 120)),
        );
      }
      if (nearestDistance > 48) {
        addHouse(x, z, style);
        style += 1;
      }
    }
  }
}

function addGasStation(x, z) {
  const station = new THREE.Group();
  station.position.set(x, 0, z);
  const storeWidth = 40;
  const storeDepth = 36;
  const storeX = 46;
  box(
    station,
    storeWidth,
    16,
    storeDepth,
    materials.storefront[1],
    [storeX, 8.2, 0],
    { castShadow: true, receiveShadow: true },
  );
  box(station, storeWidth + 3, 0.7, storeDepth + 3, materials.damDetail, [
    storeX,
    16.4,
    0,
  ]);
  box(station, 1, 8, 24, materials.glass, [
    storeX - storeWidth / 2 - 0.54,
    8,
    0,
  ]);
  box(station, 0.5, 8.5, 6, materials.door, [
    storeX - storeWidth / 2 - 0.8,
    4.5,
    11,
  ]);
  const sign = addShopSign(station, "SUNCOAST FUEL", "FUEL · ICE · SNACKS", "#e7a83b");
  sign.position.set(storeX - storeWidth / 2 - 0.8, 12.5, 0);
  sign.rotation.y = -Math.PI / 2;

  box(station, 66, 1.5, 72, materials.concrete, [0, 0.75, 0], {
    castShadow: true,
    receiveShadow: true,
  });
  box(station, 70, 1.1, 76, materials.awning[0], [0, 9.5, 0], {
    castShadow: true,
    receiveShadow: true,
  });
  for (const pumpX of [-24, 0, 24]) {
    for (const pumpZ of [-20, 20]) {
      const pump = new THREE.Group();
      pump.position.set(pumpX, 0, pumpZ);
      box(pump, 4.2, 5.8, 3.2, materials.storefront[3], [0, 3.65, 0], {
        castShadow: true,
        receiveShadow: true,
      });
      box(pump, 3.2, 1.15, 0.15, materials.glass, [0, 5, 1.7]);
      box(pump, 0.55, 1.1, 0.3, materials.bridgeSteel, [1.35, 1.05, 0]);
      const hose = new THREE.Mesh(
        new THREE.TorusGeometry(1.05, 0.09, 8, 16, Math.PI),
        materials.rubber,
      );
      hose.position.set(-1.25, 2.6, 1.65);
      hose.rotation.z = Math.PI;
      pump.add(hose);
      station.add(pump);
      obstacles.push({
        x: x + pumpX,
        z: z + pumpZ,
        halfWidth: 2.7,
        halfDepth: 2.3,
      });
    }
  }
  for (const postX of [-30, 30]) {
    for (const postZ of [-33, 33]) {
      box(station, 1.5, 9, 1.5, materials.bridgeSteel, [
        postX,
        5,
        postZ,
      ], { castShadow: true });
    }
  }
  const pylon = box(
    station,
    2.4,
    22,
    2.4,
    materials.bridgeSteel,
    [-39, 11, 37],
    { castShadow: true },
  );
  const pylonSign = addShopSign(station, "SUNCOAST", "24 HOUR FUEL", "#e7a83b");
  pylonSign.position.set(-39, 22, 37);
  pylonSign.scale.set(11, 3.4, 1);
  pylonSign.rotation.y = -Math.PI / 2;
  scene.add(station);
  obstacles.push({
    x: x + storeX,
    z,
    halfWidth: storeWidth / 2 + 2,
    halfDepth: storeDepth / 2 + 2,
  });
  obstacles.push({ x: x - 39, z: z + 37, halfWidth: 2.5, halfDepth: 2.5 });
  addStreetlight(x - 34, z - 44, 0, -1);
  addStreetlight(x - 34, z + 46, 0, -1);
}

function addSmallPark(x, z) {
  const plaza = new THREE.Mesh(
    new THREE.PlaneGeometry(104, 64),
    materials.grass,
  );
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(x, -0.035, z);
  plaza.receiveShadow = true;
  scene.add(plaza);
  const path = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 64),
    materials.sidewalk,
  );
  path.rotation.x = -Math.PI / 2;
  path.position.set(x, -0.02, z);
  path.receiveShadow = true;
  scene.add(path);

  const basin = new THREE.Mesh(
    new THREE.CylinderGeometry(4.5, 5.2, 1.1, 24),
    materials.concrete,
  );
  basin.position.set(x, 0.5, z);
  basin.castShadow = true;
  basin.receiveShadow = true;
  scene.add(basin);
  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(3.9, 3.9, 0.16, 24),
    materials.water,
  );
  water.position.set(x, 1.08, z);
  scene.add(water);
  const fountain = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65, 0.9, 3.2, 12),
    materials.bridgeSteel,
  );
  fountain.position.set(x, 2.6, z);
  fountain.castShadow = true;
  scene.add(fountain);
  for (const side of [-1, 1]) {
    for (const axis of [-1, 1]) {
      const treeX = x + side * 42;
      const treeZ = z + axis * 26;
      addTree(treeX, treeZ);
    }
  }
  for (const side of [-1, 1]) {
    box(scene, 10, 0.5, 1.4, materials.bridgeSteel, [
      x + side * 24,
      0.9,
      z + 29,
    ]);
    obstacles.push({
      x: x + side * 24,
      z: z + 29,
      halfWidth: 5.5,
      halfDepth: 1.2,
    });
  }
  obstacles.push({ x, z, halfWidth: 5.5, halfDepth: 5.5 });
}

function addCityLots(route) {
  const lotXs = [-720, -480, -240, 0, 240, 480, 720];
  const lotZs = [150, 315, 480];
  let style = 0;
  for (const x of lotXs) {
    for (const z of lotZs) {
      const location = new THREE.Vector3(x, 0, z);
      let nearestDistance = Infinity;
      for (let sample = 0; sample <= 120; sample += 1) {
        nearestDistance = Math.min(
          nearestDistance,
          location.distanceTo(route.getPointAt(sample / 120)),
        );
      }
      if (nearestDistance < 78) addSmallPark(x, z);
      else addBuilding(x, z, style);
      style += 1;
    }
  }
}

function addCityRoads() {
  const verticalXs = [-840, -600, -360, -120, 120, 360, 600, 840];
  const horizontalZs = [70, 235, 400, 565, 710, 810];
  const verticalRoad = materials.asphalt.clone();
  verticalRoad.map = materials.asphalt.map.clone();
  verticalRoad.map.repeat.set(2, 60);
  verticalRoad.map.needsUpdate = true;
  const horizontalRoad = materials.asphalt.clone();
  horizontalRoad.map = materials.asphalt.map.clone();
  horizontalRoad.map.repeat.set(60, 2);
  horizontalRoad.map.needsUpdate = true;

  for (const x of verticalXs) {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(22, 855), verticalRoad);
    road.rotation.x = -Math.PI / 2;
    road.position.set(x, 0.045, 372.5);
    road.receiveShadow = true;
    scene.add(road);
    for (const side of [-1, 1]) {
      const walk = new THREE.Mesh(new THREE.PlaneGeometry(3, 855), materials.sidewalk);
      walk.rotation.x = -Math.PI / 2;
      walk.position.set(x + side * 13, 0.018, 372.5);
      scene.add(walk);
    }
    for (let z = -35; z <= 780; z += 42) {
      box(scene, 0.28, 0.035, 16, materials.line, [x, 0.063, z]);
    }
  }

  for (const z of horizontalZs) {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(1900, 22), horizontalRoad);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.052, z);
    road.receiveShadow = true;
    scene.add(road);
    for (const side of [-1, 1]) {
      const walk = new THREE.Mesh(new THREE.PlaneGeometry(1900, 3), materials.sidewalk);
      walk.rotation.x = -Math.PI / 2;
      walk.position.set(0, 0.022, z + side * 13);
      scene.add(walk);
    }
    for (let x = -940; x <= 940; x += 42) {
      box(scene, 16, 0.035, 0.28, materials.line, [x, 0.07, z]);
    }
  }

  for (const x of [-840, -360, 120, 600]) {
    for (const z of horizontalZs) {
      addStreetlight(x - 15, z - 15, 0, -1);
      addStreetlight(x + 15, z + 15, 0, 1);
    }
  }
}

function addBeachRoads() {
  const beachRoad = materials.asphalt.clone();
  beachRoad.map = materials.asphalt.map.clone();
  beachRoad.map.repeat.set(2, 60);
  beachRoad.map.needsUpdate = true;
  for (const side of [-1, 1]) {
    const x = side * 600;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(22, 690), beachRoad);
    road.rotation.x = -Math.PI / 2;
    road.position.set(x, 0.015, -655);
    road.receiveShadow = true;
    scene.add(road);

    const connector = new THREE.Mesh(new THREE.PlaneGeometry(22, 255), beachRoad);
    connector.rotation.x = -Math.PI / 2;
    connector.position.set(x, 0.045, -182.5);
    connector.receiveShadow = true;
    scene.add(connector);

    for (const sidewalkSide of [-1, 1]) {
      const walk = new THREE.Mesh(new THREE.PlaneGeometry(3, 945), materials.sidewalk);
      walk.rotation.x = -Math.PI / 2;
      walk.position.set(x + sidewalkSide * 13, 0.018, -527.5);
      scene.add(walk);
    }
    for (let z = -990; z <= -55; z += 38) {
      box(scene, 0.28, 0.035, 14, materials.line, [x, 0.033, z]);
    }
    for (const z of [-900, -650, -400, -150]) {
      addStreetlight(x + side * 10, z, 0, side);
    }
  }
}

function addPedestrian(route, progress, side, phase, shirtIndex) {
  const person = new THREE.Group();
  const shirt = materials.pedestrianShirts[shirtIndex % materials.pedestrianShirts.length];
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.3, 0.78, 8),
    shirt,
  );
  torso.position.y = 1.24;
  torso.castShadow = true;
  person.add(torso);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.23, 12, 9),
    materials.pedestrianSkin,
  );
  head.position.y = 1.86;
  head.castShadow = true;
  person.add(head);

  const limbs = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.31, 1.5, 0);
    const armMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.12, 0.58, 7),
      shirt,
    );
    armMesh.position.y = -0.27;
    armMesh.castShadow = true;
    arm.add(armMesh);
    person.add(arm);
    limbs.push({ pivot: arm, phase: side * Math.PI });

    const leg = new THREE.Group();
    leg.position.set(side * 0.14, 0.88, 0);
    const legMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.14, 0.68, 7),
      materials.pedestrianPants,
    );
    legMesh.position.y = -0.28;
    legMesh.castShadow = true;
    leg.add(legMesh);
    person.add(leg);
    limbs.push({ pivot: leg, phase: side === 1 ? 0 : Math.PI });
  }

  const pedestrian = {
    person,
    route,
    progress,
    side,
    pathLength: route.getLength(),
    phase,
    speed: 0.85 + Math.random() * 0.45,
    limbs,
  };
  pedestrians.push(pedestrian);
  scene.add(person);
}

function createPedestrians(route) {
  for (let index = 0; index < 30; index += 1) {
    addPedestrian(
      route,
      (index + 0.35) / 30,
      index % 2 === 0 ? -1 : 1,
      index * 0.8,
      index,
    );
  }
}

function updatePedestrians(delta) {
  for (const pedestrian of pedestrians) {
    pedestrian.progress =
      (pedestrian.progress + (pedestrian.speed * delta) / pedestrian.pathLength) % 1;
    const point = pedestrian.route.getPointAt(pedestrian.progress);
    const tangent = pedestrian.route.getTangentAt(pedestrian.progress);
    const sideX = tangent.z;
    const sideZ = -tangent.x;
    pedestrian.person.position.set(
      point.x + sideX * pedestrian.side * 15,
      point.y + 0.02,
      point.z + sideZ * pedestrian.side * 15,
    );
    pedestrian.person.rotation.y = Math.atan2(tangent.x, tangent.z);
    pedestrian.phase += delta * 3.2;
    for (const limb of pedestrian.limbs) {
      limb.pivot.rotation.x =
        Math.sin(pedestrian.phase + limb.phase) * 0.35;
    }
  }
}

function createBeachWaves() {
  const segments = 80;
  const coasts = [
    { type: "inlet", rows: 12 },
    { type: "outer-x", rows: 6 },
    { type: "outer-z", rows: 6 },
  ];
  for (const coast of coasts) {
    for (const side of [-1, 1]) {
      for (let row = 0; row < coast.rows; row += 1) {
        const positions = new Float32Array((segments + 1) * 2 * 3);
        const indices = [];
        for (let index = 0; index < segments; index += 1) {
          const current = index * 2;
          indices.push(
            current,
            current + 1,
            current + 2,
            current + 1,
            current + 3,
            current + 2,
          );
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute(
          "position",
          new THREE.BufferAttribute(positions, 3),
        );
        geometry.setIndex(indices);
        const mesh = new THREE.Mesh(geometry, materials.wave);
        mesh.frustumCulled = false;
        mesh.renderOrder = 1;
        scene.add(mesh);
        beachWaves.push({
          geometry,
          positions,
          side,
          row,
          segments,
          coast: coast.type,
        });
      }
    }
  }
}

function updateBeachWaves(delta) {
  waveClock += delta;
  for (const wave of beachWaves) {
    for (let index = 0; index <= wave.segments; index += 1) {
      const progress = index / wave.segments;
      const along = wave.coast === "inlet"
        ? -1000 + progress * 700
        : wave.coast === "outer-x"
          ? -1532 + progress * 2410
          : -1250 + progress * 2500;
      const phase = along * 0.035 + waveClock * 1.65 + wave.row * 1.15;
      const centerX = wave.coast === "inlet"
        ? wave.side * (716 + wave.row * 18 + Math.sin(phase) * 1.4)
        : wave.coast === "outer-x"
          ? wave.side * (1252 + wave.row * 12 + Math.sin(phase) * 1.4)
          : along;
      const centerZ = wave.coast === "inlet"
        ? along
        : wave.coast === "outer-x"
          ? along
          : wave.side > 0
            ? 906 + wave.row * 12 + Math.sin(phase) * 1.4
            : -1546 - wave.row * 12 - Math.sin(phase) * 1.4;
      const width = 3.2 + Math.sin(phase * 0.72) * 1.1;
      const crest = Math.sin(phase * 1.2 + progress * 8) * 0.3;
      const offset = index * 6;
      wave.positions[offset] =
        wave.coast === "outer-z" ? centerX : centerX - width / 2;
      wave.positions[offset + 1] = -0.018 + crest;
      wave.positions[offset + 2] =
        wave.coast === "outer-z" ? centerZ - width / 2 : centerZ;
      wave.positions[offset + 3] =
        wave.coast === "outer-z" ? centerX : centerX + width / 2;
      wave.positions[offset + 4] = -0.018 + crest * 0.85;
      wave.positions[offset + 5] =
        wave.coast === "outer-z" ? centerZ + width / 2 : centerZ;
    }
    wave.geometry.attributes.position.needsUpdate = true;
  }
}

function createTrafficCar(route, progress, laneOffset, colorIndex) {
  const car = new THREE.Group();
  const paint = materials.parkedCar[colorIndex % materials.parkedCar.length];
  const wheelMetal = materials.bridgeSteel;
  const trim = materials.damDetail;
  const wheels = [];
  const headlightGlares = [];
  box(car, 1.96, 0.28, 4.25, trim, [0, 0.55, 0]);
  box(car, 2.05, 0.66, 4.7, paint, [0, 0.8, 0], {
    castShadow: true,
    receiveShadow: true,
  });
  box(car, 1.74, 0.13, 1.02, paint, [0, 1.22, -1.32]);
  box(car, 1.58, 0.65, 2.3, materials.carGlass, [0, 1.4, -0.05], {
    castShadow: true,
  });
  box(car, 1.62, 0.11, 0.22, trim, [0, 1.72, -0.05]);
  box(car, 1.82, 0.13, 0.18, trim, [0, 0.82, -2.37]);
  box(car, 1.82, 0.1, 0.16, trim, [0, 0.77, 2.38]);
  box(car, 0.78, 0.24, 0.08, trim, [0, 0.91, -2.48]);
  box(car, 0.34, 0.12, 0.08, materials.lamp, [-0.62, 0.94, -2.49]);
  box(car, 0.34, 0.12, 0.08, materials.lamp, [0.62, 0.94, -2.49]);
  box(car, 0.62, 0.08, 0.08, materials.damDetail, [0, 0.92, 2.48]);
  for (const side of [-1, 1]) {
    box(car, 0.06, 0.31, 1.05, materials.carGlass, [
      side * 0.91,
      1.4,
      -0.05,
    ]);
    box(car, 0.08, 0.12, 0.4, trim, [side * 1.05, 1.17, -0.72]);
    box(car, 0.16, 0.09, 0.42, paint, [side * 0.96, 0.74, 0]);
    box(car, 0.12, 0.28, 0.08, materials.damDetail, [
      side * 0.86,
      1.02,
      -0.05,
    ]);
    box(car, 0.42, 0.14, 0.08, materials.carTailLamp, [
      side * 0.62,
      0.96,
      2.45,
    ]);
    for (const axle of [-1, 1]) {
      const wheelGroup = new THREE.Group();
      wheelGroup.position.set(side * 1.02, 0.4, axle * 1.48);
      const tire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.39, 0.39, 0.3, 20),
        materials.rubber,
      );
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      tire.receiveShadow = true;
      wheelGroup.add(tire);
      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.315, 20),
        wheelMetal,
      );
      rim.rotation.z = Math.PI / 2;
      wheelGroup.add(rim);
      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.09, 0.33, 12),
        trim,
      );
      hub.rotation.z = Math.PI / 2;
      wheelGroup.add(hub);
      const spokes = new THREE.Mesh(
        new THREE.BoxGeometry(0.035, 0.34, 0.055),
        materials.concrete,
      );
      for (let spoke = 0; spoke < 5; spoke += 1) {
        const spokePart = spokes.clone();
        spokePart.rotation.x = (spoke / 5) * Math.PI;
        wheelGroup.add(spokePart);
      }
      car.add(wheelGroup);
      wheels.push(wheelGroup);
    }
    headlightGlares.push(
      addLightGlare(car, "#dcecff", [side * 0.65, 0.91, -2.54], 2.8),
    );
    const tailGlare = addLightGlare(
      car,
      "#ff2535",
      [side * 0.65, 0.91, 2.52],
      2.2,
    );
    tailGlare.material.opacity = 0.38;
  }
  const point = route.getPointAt(progress);
  const tangent = route.getTangentAt(progress);
  const yaw = Math.atan2(-tangent.x, -tangent.z);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);
  car.position.set(
    point.x + rightX * laneOffset,
    point.y,
    point.z + rightZ * laneOffset,
  );
  car.rotation.y = yaw;
  scene.add(car);
  return {
    car,
    progress,
    speed: 11 + Math.random() * 8,
    laneOffset,
    baseLaneOffset: laneOffset,
    targetLaneOffset: laneOffset,
    honkCooldown: 0,
    wheels,
    headlightGlares,
  };
}

function createTraffic(route) {
  const trafficCount = 18;
  for (let index = 0; index < trafficCount; index += 1) {
    const laneOffset = index % 2 === 0 ? -4.4 : 4.4;
    trafficCars.push(
      createTrafficCar(
        route,
        (index / trafficCount + 0.008) % 1,
        laneOffset,
        index,
      ),
    );
  }
}

function updateTraffic(route, delta) {
  for (const traffic of trafficCars) {
    traffic.progress =
      (traffic.progress + (traffic.speed * delta) / route.getLength()) % 1;
    traffic.honkCooldown = Math.max(0, traffic.honkCooldown - delta);
    const point = route.getPointAt(traffic.progress);
    const tangent = route.getTangentAt(traffic.progress);
    const yaw = Math.atan2(-tangent.x, -tangent.z);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const relativeX = car.position.x - point.x;
    const relativeZ = car.position.z - point.z;
    const lateralDistance = relativeX * rightX + relativeZ * rightZ;
    const forwardDistance =
      relativeX * -Math.sin(yaw) + relativeZ * -Math.cos(yaw);
    const distance = Math.hypot(relativeX, relativeZ);
    const inPath =
      distance < 23 &&
      Math.abs(forwardDistance) < 19 &&
      Math.abs(lateralDistance - traffic.laneOffset) < 8;

    traffic.targetLaneOffset = inPath
      ? THREE.MathUtils.clamp(
          traffic.laneOffset + (lateralDistance >= traffic.laneOffset ? -6 : 6),
          -9.5,
          9.5,
        )
      : traffic.baseLaneOffset;
    traffic.laneOffset = THREE.MathUtils.damp(
      traffic.laneOffset,
      traffic.targetLaneOffset,
      2.8,
      delta,
    );
    traffic.car.position.set(
      point.x + rightX * traffic.laneOffset,
      point.y,
      point.z + rightZ * traffic.laneOffset,
    );
    traffic.car.rotation.y = yaw;
    for (const wheel of traffic.wheels) {
      wheel.rotation.x -= (traffic.speed * delta) / 0.39;
    }

    if (inPath && distance < 12 && traffic.honkCooldown === 0) {
      traffic.honkCooldown = 6;
      audioSystem?.honk();
    }
  }
}

function addBeam(start, end, radius, material, parent = scene) {
  const direction = new THREE.Vector3().subVectors(end, start);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, direction.length(), 8),
    material,
  );
  beam.position.copy(start).add(end).multiplyScalar(0.5);
  beam.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    direction.normalize(),
  );
  beam.castShadow = true;
  beam.receiveShadow = true;
  parent.add(beam);
  return beam;
}

function addStreetlight(x, z, yaw, roadSide, baseY = 0) {
  const pole = new THREE.Group();
  pole.position.set(x, baseY, z);
  pole.rotation.y = yaw;
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.72, 0.9, 0.65, 12),
    materials.bridgeSteel,
  );
  base.position.y = 0.33;
  base.castShadow = true;
  pole.add(base);

  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.34, 8.6, 12),
    materials.bridgeSteel,
  );
  shaft.position.y = 4.8;
  shaft.castShadow = true;
  pole.add(shaft);

  const armDirection = roadSide > 0 ? -1 : 1;
  addBeam(
    new THREE.Vector3(0, 8.7, 0),
    new THREE.Vector3(armDirection * 2.4, 9.3, 0),
    0.16,
    materials.bridgeSteel,
    pole,
  );

  const housing = box(
    pole,
    1.9,
    0.34,
    0.86,
    materials.bridgeSteel,
    [armDirection * 2.45, 9.23, 0],
    {
      castShadow: true,
    },
  );
  const bulb = box(pole, 1.28, 0.08, 0.52, materials.streetBulb, [
    armDirection * 2.45,
    9.02,
    0,
  ]);
  const lampLight = new THREE.PointLight("#ffd6a0", 0, 42, 2);
  lampLight.position.set(armDirection * 2.45, 8.85, 0);
  lampLight.distance = 56;
  lampLight.intensity = 0;
  pole.add(lampLight);
  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(0.78, 12, 8),
    new THREE.MeshBasicMaterial({
      color: "#ffc978",
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  glow.position.copy(lampLight.position);
  pole.add(glow);
  const glare = addLightGlare(
    pole,
    "#ffd6a0",
    [armDirection * 2.45, 8.85, 0],
    5.2,
  );

  scene.add(pole);
  streetlightFixtures.push({ bulb, housing, light: lampLight, glow, glare });
  obstacles.push({
    x,
    z,
    halfWidth: 1.3,
    halfDepth: 1.3,
    minY: baseY - 1,
    maxY: baseY + 10,
  });
}

function addDamBridge(damZ) {
  const deckTop = 52;
  const deckLength = 460;
  box(scene, 1120, 60, 34, materials.concrete, [0, 15, damZ], {
    castShadow: true,
    receiveShadow: true,
  });
  box(scene, deckLength, 2.4, 44, materials.bridgeSteel, [0, deckTop - 1.2, damZ], {
    castShadow: true,
    receiveShadow: true,
  });

  for (const x of [-200, -70, 70, 200]) {
    box(scene, 12, 49, 12, materials.concrete, [x, 25.5, damZ], {
      castShadow: true,
      receiveShadow: true,
    });
    box(scene, 25, 3, 42, materials.concrete, [x, deckTop - 2, damZ], {
      castShadow: true,
      receiveShadow: true,
    });
  }

  for (const side of [-1, 1]) {
    box(scene, deckLength, 1.5, 1.2, materials.concrete, [0, deckTop + 0.75, damZ + side * 20.8], {
      castShadow: true,
      receiveShadow: true,
    });
    box(scene, deckLength, 0.25, 1.5, materials.bridgeSteel, [0, deckTop + 1.62, damZ + side * 20.8], {
      castShadow: true,
    });
    for (let x = -248; x <= 248; x += 12) {
      box(scene, 0.34, 1.1, 0.35, materials.bridgeSteel, [x, deckTop + 2.2, damZ + side * 20.8]);
    }
    for (let x = -220; x <= 220; x += 55) {
      addStreetlight(x, damZ + side * 24, Math.PI / 2, side, deckTop);
    }
  }
  obstacles.push(
    { x: 0, z: damZ - 20.8, halfWidth: deckLength / 2, halfDepth: 0.85, minY: deckTop - 1, maxY: deckTop + 4 },
    { x: 0, z: damZ + 20.8, halfWidth: deckLength / 2, halfDepth: 0.85, minY: deckTop - 1, maxY: deckTop + 4 },
  );
}

function addApproachBarriers(route, damZ) {
  const samples = 2000;
  for (const side of [-1, 1]) {
    let previous = null;
    for (let index = 0; index <= samples; index += 1) {
      const point = route.getPointAt(index / samples);
      const tangent = route.getTangentAt(index / samples);
      const distanceFromDam = Math.abs(point.z - damZ);
      const onApproach =
        point.y > 4 && distanceFromDam > 55 && distanceFromDam < 340;
      if (!onApproach) {
        previous = null;
        continue;
      }

      const sideX = tangent.z;
      const sideZ = -tangent.x;
      const barrierPoint = new THREE.Vector3(
        point.x + sideX * side * 19,
        point.y,
        point.z + sideZ * side * 19,
      );
      if (previous) {
        const segmentLength = Math.hypot(
          barrierPoint.x - previous.x,
          barrierPoint.z - previous.z,
        );
        if (segmentLength > 0.1) {
          const center = previous.clone().add(barrierPoint).multiplyScalar(0.5);
          const rail = box(
            scene,
            0.48,
            0.9,
            segmentLength + 0.15,
            materials.concrete,
            [center.x, center.y + 0.5, center.z],
            { castShadow: true, receiveShadow: true },
          );
          rail.rotation.y = Math.atan2(tangent.x, tangent.z);
          if (index % 10 === 0) {
            obstacles.push({
              x: center.x,
              z: center.z,
              halfWidth: 1,
              halfDepth: 2.5,
              minY: center.y,
              maxY: center.y + 2,
            });
          }
        }
      }
      previous = barrierPoint;
    }
  }
}

function highwayHeightAt(x) {
  return x < HIGHWAY_RAMP_END_X
    ? Math.max(0, x - HIGHWAY_START_X) * HIGHWAY_RAMP_SLOPE
    : HIGHWAY_CRUISE_HEIGHT;
}

function repeatBoxUV(geometry, width, height, depth, tileSize) {
  const uv = geometry.attributes.uv;
  for (let face = 0; face < 6; face += 1) {
    const scaleU = (face < 2 ? depth : width) / tileSize;
    const scaleV = (face < 2 ? height : face < 4 ? depth : height) / tileSize;
    for (let vertex = face * 4; vertex < face * 4 + 4; vertex += 1) {
      uv.setXY(
        vertex,
        uv.getX(vertex) * scaleU,
        uv.getY(vertex) * scaleV,
      );
    }
  }
  uv.needsUpdate = true;
}

function createHighwaySign() {
  const signGroup = new THREE.Group();
  const signX = HIGHWAY_START_X + 40;
  const signZ = HIGHWAY_CENTER_Z + HIGHWAY_WIDTH / 2 + 12;
  const deckHeight = highwayHeightAt(signX);
  const postHeight = 8;

  for (const offset of [-8, 8]) {
    box(
      signGroup,
      0.7,
      postHeight,
      0.7,
      materials.bridgeSteel,
      [offset, postHeight / 2, 0],
      { castShadow: true },
    );
    box(
      signGroup,
      1.4,
      0.45,
      1.4,
      materials.concrete,
      [offset, 0.22, 0],
    );
  }

  const signCanvas = document.createElement("canvas");
  signCanvas.width = 768;
  signCanvas.height = 256;
  const context = signCanvas.getContext("2d");
  if (!context) throw new Error("Could not create the highway speed sign.");
  context.fillStyle = "#102a31";
  context.fillRect(0, 0, signCanvas.width, signCanvas.height);
  context.strokeStyle = "#56e9e9";
  context.lineWidth = 12;
  context.strokeRect(12, 12, signCanvas.width - 24, signCanvas.height - 24);
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = "#fff4db";
  context.font = "700 62px Arial, sans-serif";
  context.fillText("REACH", signCanvas.width / 2, 82);
  context.fillStyle = "#ffb56b";
  context.font = "700 88px Arial, sans-serif";
  context.fillText("5000 MPH", signCanvas.width / 2, 174);

  const texture = new THREE.CanvasTexture(signCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(19, 6.3),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
  );
  face.position.set(0, 8, 0.42);
  signGroup.add(face);
  signGroup.position.set(signX, deckHeight, signZ);
  signGroup.rotation.y = HIGHWAY_HEADING_YAW;
  scene.add(signGroup);
}

function addHighwayScenery(segment, index, trunkGeometry, canopyGeometry) {
  for (const side of [-1, 1]) {
    for (let buildingIndex = 0; buildingIndex < 3; buildingIndex += 1) {
      const localZ =
        -HIGHWAY_SEGMENT_LENGTH / 2 +
        750 +
        buildingIndex * 1550 +
        (index % 2) * 170;
      const width = 28 + ((index + buildingIndex) % 3) * 7;
      const depth = 44;
      const height = 22 + ((index * 3 + buildingIndex) % 5) * 9;
      const buildingX = side * (145 + (buildingIndex % 2) * 24);
      const building = new THREE.Group();
      building.position.set(buildingX, 0, localZ);
      box(
        building,
        width + 1,
        0.35,
        depth + 1,
        materials.concrete,
        [0, 0.18, 0],
      );
      box(
        building,
        width,
        height,
        depth,
        materials.building[(index + buildingIndex) % materials.building.length],
        [0, height / 2 + 0.35, 0],
      );
      box(
        building,
        width + 4,
        1.2,
        depth + 4,
        materials.roof[(index + buildingIndex) % materials.roof.length],
        [0, height + 0.85, 0],
      );
      box(
        building,
        width - 7,
        height * 0.12,
        0.16,
        materials.glass,
        [0, height * 0.66, depth / 2 + 0.08],
      );
      box(
        building,
        0.16,
        height * 0.12,
        depth - 8,
        materials.glass,
        [side * (width / 2 + 0.08), height * 0.66, 0],
      );
      segment.add(building);
    }

    const treeCount = 8;
    const trunks = new THREE.InstancedMesh(
      trunkGeometry,
      materials.palmTrunk,
      treeCount,
    );
    const canopies = new THREE.InstancedMesh(
      canopyGeometry,
      materials.palmLeaf,
      treeCount,
    );
    const shrubs = new THREE.InstancedMesh(
      canopyGeometry,
      materials.palmLeaf,
      treeCount,
    );
    const transform = new THREE.Object3D();
    for (let treeIndex = 0; treeIndex < treeCount; treeIndex += 1) {
      const localZ =
        -HIGHWAY_SEGMENT_LENGTH / 2 +
        300 +
        treeIndex * 620 +
        (index % 2) * 220;
      transform.position.set(side * (58 + (treeIndex % 2) * 35), 4, localZ);
      transform.scale.set(1, 1, 1);
      transform.updateMatrix();
      trunks.setMatrixAt(treeIndex, transform.matrix);

      transform.position.y = 10;
      transform.scale.setScalar(1 + (treeIndex % 3) * 0.16);
      transform.updateMatrix();
      canopies.setMatrixAt(treeIndex, transform.matrix);

      transform.position.set(side * 102, 2.5, localZ + 95);
      transform.scale.set(1.7, 0.55, 1.35);
      transform.updateMatrix();
      shrubs.setMatrixAt(treeIndex, transform.matrix);
    }
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    shrubs.instanceMatrix.needsUpdate = true;
    segment.add(trunks, canopies, shrubs);
  }
}

function createInfiniteHighway() {
  const segments = [];
  const markGeometry = new THREE.BoxGeometry(0.24, 0.055, 15);
  const markMaterial = materials.line;
  const treeTrunkGeometry = new THREE.CylinderGeometry(0.45, 0.68, 8, 7);
  const treeCanopyGeometry = new THREE.ConeGeometry(4.5, 9, 8);
  createHighwaySign();

  for (let index = 0; index < HIGHWAY_SEGMENT_COUNT; index += 1) {
    const group = new THREE.Group();
    const initialX =
      HIGHWAY_START_X +
      HIGHWAY_SEGMENT_LENGTH / 2 +
      index * HIGHWAY_SEGMENT_LENGTH;

    const groundGeometry = new THREE.PlaneGeometry(
      420,
      HIGHWAY_SEGMENT_LENGTH,
    );
    const grassTileSize = materials.grass.userData.tileSize;
    const groundUv = groundGeometry.attributes.uv;
    for (let vertex = 0; vertex < groundUv.count; vertex += 1) {
      groundUv.setXY(
        vertex,
        groundUv.getX(vertex) * 420 / grassTileSize,
        groundUv.getY(vertex) * HIGHWAY_SEGMENT_LENGTH / grassTileSize,
      );
    }
    groundUv.needsUpdate = true;
    const ground = new THREE.Mesh(groundGeometry, materials.grass);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.18;
    ground.receiveShadow = true;
    group.add(ground);

    const roadGeometry = new THREE.BoxGeometry(
      HIGHWAY_WIDTH,
      0.28,
      HIGHWAY_SEGMENT_LENGTH,
    );
    repeatBoxUV(
      roadGeometry,
      HIGHWAY_WIDTH,
      0.28,
      HIGHWAY_SEGMENT_LENGTH,
      materials.asphalt.userData.tileSize,
    );
    const road = new THREE.Mesh(roadGeometry, materials.asphalt);
    road.position.set(0, 0.08, 0);
    road.receiveShadow = true;
    group.add(road);
    const barrierPosts = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.45, 1.65, 0.6),
      materials.bridgeSteel,
      100,
    );
    const postTransform = new THREE.Object3D();
    let postIndex = 0;
    for (const side of [-1, 1]) {
      box(
        group,
        0.42,
        0.05,
        HIGHWAY_SEGMENT_LENGTH,
        materials.roadEdge,
        [side * 30.7, 0.25, 0],
      );
      const barrierGeometry = new THREE.BoxGeometry(
        0.6,
        1.15,
        HIGHWAY_SEGMENT_LENGTH,
      );
      repeatBoxUV(
        barrierGeometry,
        0.6,
        1.15,
        HIGHWAY_SEGMENT_LENGTH,
        materials.concrete.userData.tileSize,
      );
      const barrier = new THREE.Mesh(barrierGeometry, materials.concrete);
      barrier.position.set(side * 33.2, 0.72, 0);
      barrier.castShadow = true;
      group.add(barrier);
      for (let post = 0; post < 50; post += 1) {
        postTransform.position.set(
          side * 33.2,
          0.82,
          -HIGHWAY_SEGMENT_LENGTH / 2 + 50 + post * 100,
        );
        postTransform.updateMatrix();
        barrierPosts.setMatrixAt(postIndex, postTransform.matrix);
        postIndex += 1;
      }
    }
    barrierPosts.instanceMatrix.needsUpdate = true;
    group.add(barrierPosts);

    const laneMarks = new THREE.InstancedMesh(
      markGeometry,
      markMaterial,
      1000,
    );
    const markTransform = new THREE.Object3D();
    let markIndex = 0;
    for (const laneX of [-22, -8, 8, 22]) {
      for (let dash = 0; dash < 250; dash += 1) {
        markTransform.position.set(
          laneX,
          0.245,
          -2490 + dash * 20,
        );
        markTransform.updateMatrix();
        laneMarks.setMatrixAt(markIndex, markTransform.matrix);
        markIndex += 1;
      }
    }
    laneMarks.instanceMatrix.needsUpdate = true;
    group.add(laneMarks);
    addHighwayScenery(
      group,
      index,
      treeTrunkGeometry,
      treeCanopyGeometry,
    );

    for (const lineX of [-0.5, 0.5]) {
      box(
        group,
        0.18,
        0.045,
        HIGHWAY_SEGMENT_LENGTH,
        materials.roadEdge,
        [lineX, 0.245, 0],
      );
    }
    const rampAngle = Math.atan(HIGHWAY_RAMP_SLOPE);
    group.scale.z =
      initialX < HIGHWAY_RAMP_END_X ? 1 / Math.cos(rampAngle) : 1;
    group.position.set(
      initialX,
      highwayHeightAt(initialX),
      HIGHWAY_CENTER_Z,
    );
    group.rotation.set(
      initialX < HIGHWAY_RAMP_END_X ? rampAngle : 0,
      HIGHWAY_HEADING_YAW,
      0,
    );
    scene.add(group);
    segments.push(group);
  }
  return segments;
}

function updateInfiniteHighway() {
  const alignedWithHighway =
    Math.abs(car.position.z - HIGHWAY_CENTER_Z) < HIGHWAY_WIDTH / 2 - 3;
  const enteredForward =
    car.position.x >= HIGHWAY_START_X &&
    state.speed >= 0;
  const active = alignedWithHighway &&
    (state.highwayMode ? car.position.x >= HIGHWAY_START_X : enteredForward);

  if (!active) {
    state.highwayMode = false;
    return false;
  }

  if (!state.highwayMode) {
    showMessage("Infinite speedway — hold W and boost to reach 5,000 MPH.");
    state.yaw = HIGHWAY_HEADING_YAW;
    state.lateralSpeed = 0;
  }
  state.highwayMode = true;

  let farthestAheadX = Math.max(
    ...highwaySegments.map((segment) => segment.position.x),
  );
  for (const segment of highwaySegments) {
    if (segment.position.x < car.position.x - HIGHWAY_SEGMENT_LENGTH) {
      segment.position.x = farthestAheadX + HIGHWAY_SEGMENT_LENGTH;
      farthestAheadX = segment.position.x;
    }
    segment.position.y = highwayHeightAt(segment.position.x);
    segment.position.z = HIGHWAY_CENTER_Z;
    segment.rotation.set(
      segment.position.x < HIGHWAY_RAMP_END_X
        ? Math.atan(HIGHWAY_RAMP_SLOPE)
        : 0,
      HIGHWAY_HEADING_YAW,
      0,
    );
    segment.scale.z =
      segment.position.x < HIGHWAY_RAMP_END_X
        ? 1 / Math.cos(Math.atan(HIGHWAY_RAMP_SLOPE))
        : 1;
  }

  if (car.position.x > HIGHWAY_REBASE_THRESHOLD) {
    car.position.x -= HIGHWAY_REBASE_DISTANCE;
    highwayRebaseOffset = -HIGHWAY_REBASE_DISTANCE;
    camera.position.x -= HIGHWAY_REBASE_DISTANCE;
    for (const segment of highwaySegments) {
      segment.position.x -= HIGHWAY_REBASE_DISTANCE;
    }
    for (const trail of boostTrails) {
      if (trail.mesh.visible) trail.mesh.position.x -= HIGHWAY_REBASE_DISTANCE;
    }
    for (const particle of smokeParticles) {
      if (particle.mesh.visible)
        particle.mesh.position.x -= HIGHWAY_REBASE_DISTANCE;
    }
    for (const particle of boostFireParticles) {
      if (!particle.flame.visible) continue;
      particle.flame.position.x -= HIGHWAY_REBASE_DISTANCE;
      particle.core.position.x -= HIGHWAY_REBASE_DISTANCE;
    }
    for (const shockwave of shockwaves) {
      if (shockwave.mesh.visible)
        shockwave.mesh.position.x -= HIGHWAY_REBASE_DISTANCE;
    }
  }
  return true;
}

function buildWorld() {
  const route = createRoute();
  const routeLength = route.getLength();
  addGroundRect(-4000, 4000, -4000, 2000, materials.water, -0.18);
  addGroundRect(-1250, 1250, -290, 900, materials.grass);
  addGroundRect(-1250, 1250, -1540, -1010, materials.grass);
  addGroundRect(-1250, 1250, -2100, -1540, materials.water);
  addGroundRect(-1250, -710, -1010, -290, materials.water);
  addGroundRect(-710, -702, -1010, -290, materials.foam);
  addGroundRect(-702, -170, -1010, -290, materials.sand);
  addGroundRect(-170, 170, -1010, -290, materials.grass);
  addGroundRect(170, 702, -1010, -290, materials.sand);
  addGroundRect(702, 710, -1010, -290, materials.foam);
  addGroundRect(710, 1250, -1010, -290, materials.water);
  for (const [left, right] of [
    [-1250, -1120],
    [1120, 1250],
  ]) {
    addGroundRect(left, right, -1540, -1010, materials.sand, -0.04);
    addGroundRect(left, right, -290, 770, materials.sand, -0.04);
    if (left < 0) {
      addGroundRect(left, left + 8, -1540, -1010, materials.foam, -0.02);
      addGroundRect(left, left + 8, -290, 770, materials.foam, -0.02);
    } else {
      addGroundRect(right - 8, right, -1540, -1010, materials.foam, -0.02);
      addGroundRect(right - 8, right, -290, 770, materials.foam, -0.02);
    }
  }
  addGroundRect(-1250, 1250, 770, 900, materials.sand, -0.04);
  addGroundRect(-1250, 1250, -1540, -1470, materials.sand, -0.04);
  addGroundRect(-1250, 1250, 892, 900, materials.foam, -0.02);
  addGroundRect(-1250, 1250, -1540, -1532, materials.foam, -0.02);
  addCityRoads();
  addCityLots(route);
  addCommercialStreets(route);
  addNeighborhood(route);
  addGasStation(900, 315);
  addBeachRoads();
  createPedestrians(route);
  createBeachWaves();
  createRibbon(route, 34, materials.sidewalk, 0.012, 1500);
  createRibbon(route, roadWidth, materials.asphalt, 0.036, 1500);
  createRibbon(
    route,
    0.22,
    materials.roadEdge,
    0.082,
    1500,
    roadWidth / 2 - 0.55,
  );
  createRibbon(
    route,
    0.22,
    materials.roadEdge,
    0.082,
    1500,
    -roadWidth / 2 + 0.55,
  );

  const dashCount = Math.floor(routeLength / 34);
  const dashes = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.34, 0.045, 10),
    materials.line,
    dashCount,
  );
  const dash = new THREE.Object3D();
  for (let index = 0; index < dashCount; index += 1) {
    const t = (index + 0.5) / dashCount;
    const point = route.getPointAt(t);
    const tangent = route.getTangentAt(t);
    dash.position.set(point.x, point.y + 0.078, point.z);
    dash.rotation.y = Math.atan2(tangent.x, tangent.z);
    dash.updateMatrix();
    dashes.setMatrixAt(index, dash.matrix);
  }
  dashes.instanceMatrix.needsUpdate = true;
  scene.add(dashes);

  for (let index = 0; index < 13; index += 1) {
    addPalm(610 + (index % 2) * 36, -350 - index * 42);
    addPalm(-610 - (index % 2) * 36, -350 - index * 42);
  }

  for (const side of [-1, 1]) {
    for (let peak = 0; peak < 7; peak += 1) {
      const height = 190 + Math.random() * 150;
      const radius = 160 + Math.random() * 35;
      const mountain = new THREE.Mesh(
        new THREE.ConeGeometry(radius, height, 7, 2),
        materials.mountain[
          (peak + (side < 0 ? 1 : 0)) % materials.mountain.length
        ],
      );
      mountain.position.set(
        side * (900 + (peak % 2) * 130),
        height / 2,
        -850 - peak * 145,
      );
      mountain.rotation.y = peak * 0.43;
      mountain.castShadow = true;
      mountain.receiveShadow = true;
      scene.add(mountain);
    }
    for (let rock = 0; rock < 12; rock += 1) {
      const radius = 7 + Math.random() * 8;
      const boulder = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1, 0),
        materials.mountain[rock % materials.mountain.length],
      );
      boulder.scale.set(radius, radius * 0.72, radius);
      boulder.position.set(
        side * (610 + Math.random() * 25),
        radius * 0.72,
        -850 - rock * 48,
      );
      boulder.rotation.set(
        Math.random() * 0.4,
        Math.random() * Math.PI,
        Math.random() * 0.4,
      );
      boulder.castShadow = true;
      boulder.receiveShadow = true;
      scene.add(boulder);
      obstacles.push({
        x: boulder.position.x,
        z: boulder.position.z,
        halfWidth: radius,
        halfDepth: radius,
      });
    }
  }

  for (let peak = 0; peak < 15; peak += 1) {
    const height = 260 + Math.random() * 200;
    const mountain = new THREE.Mesh(
      new THREE.ConeGeometry(250 + Math.random() * 100, height, 8, 2),
      materials.mountain[peak % materials.mountain.length],
    );
    mountain.position.set(-2100 + peak * 300, height / 2 - 20, -2450);
    mountain.rotation.y = peak * 0.37;
    mountain.castShadow = true;
    mountain.receiveShadow = true;
    scene.add(mountain);
  }

  for (const side of [-1, 1]) {
    for (let peak = 0; peak < 10; peak += 1) {
      const height = 190 + Math.random() * 110;
      const mountain = new THREE.Mesh(
        new THREE.ConeGeometry(230 + Math.random() * 50, height, 8, 2),
        materials.mountain[(peak + (side < 0 ? 1 : 0)) % materials.mountain.length],
      );
      mountain.position.set(
        -1900 + peak * 420,
        height / 2 - 20,
        side > 0 ? 1750 : -2350,
      );
      mountain.rotation.y = peak * 0.41;
      mountain.castShadow = true;
      mountain.receiveShadow = true;
      scene.add(mountain);
    }
    for (let peak = 0; peak < 8; peak += 1) {
      const height = 180 + Math.random() * 120;
      const mountain = new THREE.Mesh(
        new THREE.ConeGeometry(220 + Math.random() * 40, height, 8, 2),
        materials.mountain[peak % materials.mountain.length],
      );
      mountain.position.set(
        side * 1850,
        height / 2 - 20,
        -1550 + peak * 300,
      );
      mountain.rotation.y = peak * 0.53;
      mountain.castShadow = true;
      mountain.receiveShadow = true;
      scene.add(mountain);
    }
  }

  const damZ = damWallZ;
  addDamBridge(damZ);
  addApproachBarriers(route, damZ);

  for (let index = 0; index < 32; index += 1) {
    const t = 0.025 + index * 0.03;
    const point = route.getPointAt(t);
    const tangent = route.getTangentAt(t);
    const side = index % 2 === 0 ? 1 : -1;
    const offset = new THREE.Vector3(tangent.z, 0, -tangent.x)
      .normalize()
      .multiplyScalar(22 * side);
    const polePosition = point.clone().add(offset);
    const yaw = Math.atan2(tangent.x, tangent.z);
    addStreetlight(polePosition.x, polePosition.z, yaw, side, point.y);
  }

  for (let index = 0; index <= 90; index += 1) {
    const t = index / 90;
    const point = route.getPointAt(t);
    if (point.y < 7 || Math.abs(point.z - damWallZ) < 125) continue;
    const tangent = route.getTangentAt(t);
    const sideX = tangent.z;
    const sideZ = -tangent.x;
    for (const side of [-1, 1]) {
      const supportX = point.x + sideX * side * 19;
      const supportZ = point.z + sideZ * side * 19;
      box(
        scene,
        2.8,
        point.y - 0.8,
        2.8,
        materials.concrete,
        [supportX, (point.y - 0.8) / 2, supportZ],
        { castShadow: true, receiveShadow: true },
      );
      box(scene, 5.2, 0.8, 5.2, materials.concrete, [supportX, 0.4, supportZ], {
        castShadow: true,
        receiveShadow: true,
      });
      obstacles.push({
        x: supportX,
        z: supportZ,
        halfWidth: 1.8,
        halfDepth: 1.8,
        maxY: point.y + 2,
      });
    }
  }

  createTraffic(route);

  const boostPads = [];
  for (const t of [0.12, 0.29, 0.47, 0.68, 0.86]) {
    const point = route.getPointAt(t);
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(4.5, 4.5, 0.22, 24),
      materials.boost,
    );
    pad.position.set(point.x, point.y + 0.16, point.z);
    pad.castShadow = true;
    scene.add(pad);
    boostPads.push({ x: point.x, z: point.z, cooldown: 0, mesh: pad });
  }

  obstacles.push(
    {
      x: -worldHalfWidth,
      z: (northBoundary + southBoundary) / 2,
      halfWidth: 3,
      halfDepth: (northBoundary - southBoundary) / 2,
    },
    {
      x: worldHalfWidth,
      z: (northBoundary + southBoundary) / 2,
      halfWidth: 3,
      halfDepth: (northBoundary - southBoundary) / 2,
    },
    { x: 0, z: northBoundary, halfWidth: worldHalfWidth, halfDepth: 3 },
    { x: 0, z: southBoundary, halfWidth: worldHalfWidth, halfDepth: 3 },
  );
  return { route, boostPads, highwaySegments: createInfiniteHighway() };
}

function addPalm(x, z) {
  const palm = new THREE.Group();
  palm.position.set(x, 0, z);
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65, 1.05, 12, 7),
    materials.palmTrunk,
  );
  trunk.position.y = 6;
  trunk.rotation.z = -0.09;
  trunk.castShadow = true;
  palm.add(trunk);
  for (let leaf = 0; leaf < 7; leaf += 1) {
    const frond = new THREE.Mesh(
      new THREE.ConeGeometry(1.05, 9, 5),
      materials.palmLeaf,
    );
    frond.position.set(
      Math.sin((leaf / 7) * Math.PI * 2) * 3,
      11.6,
      Math.cos((leaf / 7) * Math.PI * 2) * 3,
    );
    frond.rotation.z = Math.cos((leaf / 7) * Math.PI * 2) * 0.95;
    frond.rotation.x = Math.sin((leaf / 7) * Math.PI * 2) * 0.95;
    frond.castShadow = true;
    palm.add(frond);
  }
  scene.add(palm);
  obstacles.push({ x, z, halfWidth: 2.5, halfDepth: 2.5 });
}

function addTree(x, z) {
  const tree = new THREE.Group();
  tree.position.set(x, 0, z);
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.7, 1, 7, 7),
    materials.trunk,
  );
  trunk.position.y = 3.5;
  trunk.castShadow = true;
  tree.add(trunk);
  const crown = new THREE.Mesh(
    new THREE.SphereGeometry(5, 8, 7),
    materials.tree,
  );
  crown.position.y = 9;
  crown.scale.set(1, 1.3, 1);
  crown.castShadow = true;
  tree.add(crown);
  scene.add(tree);
  obstacles.push({ x, z, halfWidth: 2.5, halfDepth: 2.5 });
}

function createCar() {
  const car = new THREE.Group();
  const shell = new THREE.Group();
  car.add(shell);
  const airplane = new THREE.Group();
  airplane.visible = false;
  airplane.scale.setScalar(0.001);
  car.add(airplane);

  const paint = new THREE.MeshPhysicalMaterial({
    color: "#c9272d",
    metalness: 0.72,
    roughness: 0.2,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
  });
  const trim = new THREE.MeshStandardMaterial({
    color: "#17191c",
    metalness: 0.4,
    roughness: 0.36,
  });
  const glass = new THREE.MeshPhysicalMaterial({
    color: "#172d38",
    metalness: 0.28,
    roughness: 0.14,
    transparent: true,
    opacity: 0.76,
    clearcoat: 0.95,
  });
  const metal = new THREE.MeshStandardMaterial({
    color: "#9da5a5",
    metalness: 0.84,
    roughness: 0.2,
  });
  const headlamp = new THREE.MeshPhysicalMaterial({
    color: "#fff2d6",
    emissive: "#fff0cf",
    emissiveIntensity: 1.7,
    roughness: 0.16,
  });
  const tailLamp = new THREE.MeshStandardMaterial({
    color: "#fc3237",
    emissive: "#dc1019",
    emissiveIntensity: 1.2,
  });
  const aircraftMetal = new THREE.MeshStandardMaterial({
    color: "#aebac2",
    metalness: 0.74,
    roughness: 0.25,
  });
  const aircraftDark = new THREE.MeshStandardMaterial({
    color: "#242a30",
    metalness: 0.38,
    roughness: 0.4,
  });
  const aircraftGlass = new THREE.MeshPhysicalMaterial({
    color: "#58c5dd",
    metalness: 0.28,
    roughness: 0.14,
    transparent: true,
    opacity: 0.85,
    clearcoat: 1,
  });
  const jetNozzleMaterial = new THREE.MeshStandardMaterial({
    color: "#252a30",
    metalness: 0.82,
    roughness: 0.28,
  });
  const jetRimMaterial = new THREE.MeshStandardMaterial({
    color: "#d3d9dc",
    metalness: 0.9,
    roughness: 0.18,
  });
  const jetFlameMaterial = new THREE.MeshBasicMaterial({
    color: "#ff5a16",
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const jetCoreMaterial = new THREE.MeshBasicMaterial({
    color: "#fff3b0",
    transparent: true,
    opacity: 0.94,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const jetFlames = [];
  const wingtipStreaks = [];

  const fuselage = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.52, 6.7, 24),
    paint,
  );
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.set(0, 0.92, 0.05);
  fuselage.castShadow = true;
  airplane.add(fuselage);
  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.43, 1.35, 24),
    paint,
  );
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 0.92, -3.72);
  nose.castShadow = true;
  airplane.add(nose);
  const tailCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.31, 0.88, 20),
    aircraftMetal,
  );
  tailCone.rotation.x = Math.PI / 2;
  tailCone.position.set(0, 0.92, 3.64);
  airplane.add(tailCone);

  const mainWingShape = new THREE.Shape();
  mainWingShape.moveTo(-0.62, 1.7);
  mainWingShape.lineTo(-0.82, -0.95);
  mainWingShape.lineTo(-5.12, -0.36);
  mainWingShape.lineTo(-5.72, 0.18);
  mainWingShape.lineTo(-1.02, 1.46);
  mainWingShape.lineTo(-0.72, 1.76);
  mainWingShape.lineTo(0.72, 1.76);
  mainWingShape.lineTo(1.02, 1.46);
  mainWingShape.lineTo(5.72, 0.18);
  mainWingShape.lineTo(5.12, -0.36);
  mainWingShape.lineTo(0.82, -0.95);
  mainWingShape.lineTo(0.62, 1.7);
  mainWingShape.closePath();
  const wingGeometry = new THREE.ExtrudeGeometry(mainWingShape, {
    depth: 0.13,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.035,
    bevelThickness: 0.025,
  });
  const wings = new THREE.Mesh(wingGeometry, paint);
  wings.rotation.x = -Math.PI / 2;
  wings.position.y = 0.92;
  wings.castShadow = true;
  airplane.add(wings);

  const streakGeometry = new THREE.BufferGeometry();
  streakGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([
      -0.035, 0, 0, 0.035, 0, 0,
      -0.095, 0, 0.18, 0.095, 0, 0.18,
      -0.07, 0, 0.68, 0.07, 0, 0.68,
      0, 0, 1,
    ], 3),
  );
  streakGeometry.setIndex([
    0, 1, 2, 1, 3, 2,
    2, 3, 4, 3, 5, 4,
    4, 5, 6,
  ]);
  streakGeometry.computeVertexNormals();
  for (const side of [-1, 1]) {
    const glow = new THREE.Mesh(
      streakGeometry,
      new THREE.MeshBasicMaterial({
        color: "#a9f5ff",
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    glow.position.set(side * 5.55, 1.02, 0.18);
    glow.visible = false;
    airplane.add(glow);

    const core = new THREE.Mesh(
      streakGeometry,
      new THREE.MeshBasicMaterial({
        color: "#f5fdff",
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    core.position.set(side * 5.55, 1.035, 0.18);
    core.scale.x = 0.32;
    core.visible = false;
    airplane.add(core);
    wingtipStreaks.push({ glow, core });
  }

  const tailWingShape = new THREE.Shape();
  tailWingShape.moveTo(-0.28, 0.72);
  tailWingShape.lineTo(-0.42, -0.62);
  tailWingShape.lineTo(-2.15, -0.14);
  tailWingShape.lineTo(-2.32, 0.24);
  tailWingShape.lineTo(-0.42, 0.77);
  tailWingShape.lineTo(0.42, 0.77);
  tailWingShape.lineTo(2.32, 0.24);
  tailWingShape.lineTo(2.15, -0.14);
  tailWingShape.lineTo(0.42, -0.62);
  tailWingShape.lineTo(0.28, 0.72);
  tailWingShape.closePath();
  const tailWing = new THREE.Mesh(
    new THREE.ExtrudeGeometry(tailWingShape, {
      depth: 0.1,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.025,
      bevelThickness: 0.02,
    }),
    aircraftMetal,
  );
  tailWing.rotation.x = -Math.PI / 2;
  tailWing.position.set(0, 0.95, 2.75);
  tailWing.castShadow = true;
  airplane.add(tailWing);
  box(airplane, 0.15, 0.92, 1.6, paint, [0, 1.35, 2.65], {
    castShadow: true,
  });
  box(airplane, 0.2, 0.16, 1.35, aircraftMetal, [0, 1.86, 2.62]);

  const cockpit = new THREE.Mesh(
    new THREE.SphereGeometry(0.57, 20, 12),
    aircraftGlass,
  );
  cockpit.scale.set(0.72, 0.68, 2.05);
  cockpit.position.set(0, 1.33, -0.85);
  cockpit.castShadow = true;
  airplane.add(cockpit);
  for (const side of [-1, 1]) {
    const engine = new THREE.Mesh(
      new THREE.CylinderGeometry(0.37, 0.48, 2.4, 24),
      aircraftMetal,
    );
    engine.rotation.x = Math.PI / 2;
    engine.position.set(side * 2.25, 0.66, 0.12);
    airplane.add(engine);
    const engineIntake = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.25, 0.06, 18),
      aircraftDark,
    );
    engineIntake.rotation.x = Math.PI / 2;
    engineIntake.position.set(side * 2.25, 0.66, -1.02);
    airplane.add(engineIntake);
    const nozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.39, 0.5, 24, 1, true),
      jetNozzleMaterial,
    );
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(side * 2.25, 0.66, 1.48);
    airplane.add(nozzle);
    const nozzleRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.365, 0.055, 10, 28),
      jetRimMaterial,
    );
    nozzleRim.position.set(side * 2.25, 0.66, 1.74);
    airplane.add(nozzleRim);
    const jetFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.34, 1.7, 18),
      jetFlameMaterial.clone(),
    );
    jetFlame.rotation.x = Math.PI / 2;
    jetFlame.position.set(side * 2.25, 0.66, 2.55);
    airplane.add(jetFlame);
    const jetCore = new THREE.Mesh(
      new THREE.ConeGeometry(0.19, 1.25, 14),
      jetCoreMaterial.clone(),
    );
    jetCore.rotation.x = Math.PI / 2;
    jetCore.position.set(side * 2.25, 0.66, 2.38);
    airplane.add(jetCore);
    const jetGlow = new THREE.PointLight("#ff642b", 2.5, 16, 2);
    jetGlow.position.set(side * 2.25, 0.66, 2.35);
    airplane.add(jetGlow);
    jetFlames.push({ flame: jetFlame, core: jetCore, glow: jetGlow, side });

    const landingGearStrut = box(
      airplane,
      0.08,
      0.67,
      0.08,
      aircraftMetal,
      [side * 2.25, 0.55, 0.55],
    );
    landingGearStrut.rotation.z = side * -0.18;
    const landingWheel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.23, 0.23, 0.14, 16),
      materials.rubber,
    );
    landingWheel.rotation.z = Math.PI / 2;
    landingWheel.position.set(side * 2.25, 0.24, 0.55);
    airplane.add(landingWheel);

    const navLight = new THREE.PointLight(
      side < 0 ? "#ff334d" : "#51edb0",
      2.2,
      9,
      2,
    );
    navLight.position.set(side * 5.4, 0.95, 0.25);
    airplane.add(navLight);
  }
  box(airplane, 0.08, 0.55, 0.08, aircraftMetal, [0, 0.48, -2.7]);
  const noseWheel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.17, 0.12, 16),
    materials.rubber,
  );
  noseWheel.rotation.z = Math.PI / 2;
  noseWheel.position.set(0, 0.19, -2.7);
  airplane.add(noseWheel);
  const bodyWidth = 1.88;
  const sideProfile = new THREE.Shape();
  sideProfile.moveTo(2.5, 0.52);
  sideProfile.lineTo(2.5, 0.78);
  sideProfile.lineTo(2.23, 0.88);
  sideProfile.lineTo(2.03, 0.96);
  sideProfile.lineTo(1.05, 0.96);
  sideProfile.lineTo(0.62, 1.3);
  sideProfile.lineTo(0.3, 1.42);
  sideProfile.lineTo(-0.52, 1.42);
  sideProfile.lineTo(-1.12, 1.08);
  sideProfile.lineTo(-1.35, 0.97);
  sideProfile.lineTo(-2.2, 0.91);
  sideProfile.lineTo(-2.5, 0.78);
  sideProfile.lineTo(-2.5, 0.52);
  sideProfile.lineTo(2.5, 0.52);
  sideProfile.closePath();

  const bodyGeometry = new THREE.ExtrudeGeometry(sideProfile, {
    depth: bodyWidth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.035,
    bevelThickness: 0.035,
  });
  const body = new THREE.Mesh(bodyGeometry, paint);
  body.rotation.y = Math.PI / 2;
  body.position.x = -bodyWidth / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  shell.add(body);

  box(shell, 1.82, 0.16, 1.08, paint, [0, 0.96, -1.52], { castShadow: true });
  box(shell, 1.74, 0.12, 0.72, paint, [0, 0.96, 1.91], { castShadow: true });
  box(shell, 1.68, 0.09, 0.25, trim, [0, 0.55, 0], { castShadow: true });
  box(shell, 1.42, 0.09, 2.7, metal, [0, 0.47, 0]);
  box(shell, 1.04, 0.2, 1.72, trim, [0, 1.03, -0.02]);
  box(shell, 1.92, 0.2, 0.46, trim, [0, 1.02, -1.02]);
  box(shell, 1.94, 0.055, 0.42, metal, [0, 1.12, -1.03]);
  box(shell, 0.82, 0.3, 0.37, trim, [-0.4, 1.28, -1.02]);
  const gaugeFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.78, 0.29),
    createGaugeCluster(),
  );
  gaugeFace.position.set(-0.4, 1.29, -0.825);
  shell.add(gaugeFace);
  box(shell, 0.58, 0.4, 0.34, trim, [0.42, 1.31, -1.03]);
  box(shell, 0.48, 0.25, 0.02, materials.glass, [0.42, 1.33, -0.852]);
  for (const ventX of [-0.83, -0.02, 0.76]) {
    for (let vent = 0; vent < 3; vent += 1) {
      box(
        shell,
        0.18,
        0.018,
        0.02,
        metal,
        [ventX, 1.12 + vent * 0.035, -0.79],
      );
    }
  }
  box(shell, 0.8, 0.58, 0.36, trim, [0.42, 0.83, -0.96]);
  box(shell, 0.62, 0.25, 0.025, materials.glass, [0.42, 0.93, -0.77]);
  for (let dial = 0; dial < 3; dial += 1) {
    const control = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, 0.04, 16),
      metal,
    );
    control.rotation.x = Math.PI / 2;
    control.position.set(0.18 + dial * 0.24, 0.64, -0.76);
    shell.add(control);
  }
  box(shell, 0.2, 0.13, 0.76, materials.door, [0.38, 0.63, -0.18]);
  box(shell, 0.12, 0.5, 0.12, metal, [0.38, 0.85, -0.34]);
  box(shell, 0.3, 0.07, 0.08, materials.rubber, [0.38, 1.08, -0.45]);
  for (const side of [-1, 1]) {
    box(shell, 0.16, 0.48, 1.5, trim, [side * 0.84, 0.91, 0.42]);
    box(shell, 0.18, 0.06, 0.42, metal, [side * 0.83, 1.08, 0.18]);
    box(shell, 0.2, 0.04, 0.5, materials.door, [side * 0.82, 0.72, 0.52]);
  }
  for (const side of [-1, 1]) {
    box(shell, 0.58, 0.16, 0.62, materials.rubber, [
      side * 0.42,
      1.08,
      0.43,
    ]);
    box(shell, 0.58, 0.52, 0.14, trim, [
      side * 0.42,
      1.36,
      0.15,
    ]);
    box(shell, 0.42, 0.2, 0.12, paint, [
      side * 0.42,
      1.65,
      0.19,
    ]);
  }
  box(shell, 1.62, 0.075, 1.4, trim, [0, 1.83, 0.12]);
  box(shell, 1.58, 0.06, 0.11, metal, [0, 1.78, -0.64]);
  for (const side of [-1, 1]) {
    const pillar = box(
      shell,
      0.075,
      0.76,
      0.085,
      trim,
      [side * 0.75, 1.42, -0.71],
    );
    pillar.rotation.z = side * 0.18;
    box(shell, 0.48, 0.055, 0.15, trim, [side * 0.49, 1.73, 0.7]);
  }
  box(shell, 0.4, 0.055, 0.09, metal, [0, 1.73, -0.47]);
  box(shell, 0.34, 0.12, 0.07, materials.carGlass, [0, 1.69, -0.43]);
  box(shell, 1.28, 0.13, 0.28, trim, [0, 1.18, -0.96]);
  const steeringWheel = new THREE.Mesh(
    new THREE.TorusGeometry(0.31, 0.035, 10, 32),
    metal,
  );
  steeringWheel.position.set(-0.4, 1.01, -0.72);
  shell.add(steeringWheel);
  box(shell, 0.075, 0.26, 0.045, metal, [-0.4, 0.89, -0.72]);
  const wheelHub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.075, 0.09, 16),
    trim,
  );
  wheelHub.rotation.x = Math.PI / 2;
  wheelHub.position.set(-0.4, 1.01, -0.72);
  shell.add(wheelHub);
  box(
    shell,
    0.055,
    0.22,
    0.04,
    metal,
    [-0.4, 0.87, -0.72],
  );
  const leftSpoke = box(
    shell,
    0.22,
    0.045,
    0.04,
    metal,
    [-0.49, 1.07, -0.72],
  );
  leftSpoke.rotation.z = -0.35;
  const rightSpoke = box(
    shell,
    0.22,
    0.045,
    0.04,
    metal,
    [-0.31, 1.07, -0.72],
  );
  rightSpoke.rotation.z = 0.35;

  const windshield = box(shell, 1.55, 0.08, 0.61, glass, [0, 1.22, -0.89]);
  windshield.rotation.x = -0.52;
  const rearWindow = box(shell, 1.48, 0.08, 0.56, glass, [0, 1.22, 0.84]);
  rearWindow.rotation.x = 0.56;
  box(shell, 1.34, 0.08, 0.92, trim, [0, 1.405, -0.12], { castShadow: true });

  for (const side of [-1, 1]) {
    const sideWindow = box(shell, 0.045, 0.36, 1.0, glass, [
      side * 0.88,
      1.22,
      -0.02,
    ]);
    sideWindow.rotation.x = -0.05;
    box(shell, 0.045, 0.34, 0.09, trim, [side * 0.91, 1.2, -0.6]);
    box(shell, 0.045, 0.34, 0.09, trim, [side * 0.91, 1.2, 0.53]);
    box(shell, 0.055, 0.46, 0.06, trim, [side * 0.91, 1.08, 0.65]);

    const mirror = new THREE.Group();
    mirror.position.set(side * 0.98, 1.13, -0.8);
    box(mirror, 0.1, 0.1, 0.25, trim, [side * 0.04, 0, 0]);
    const mirrorShell = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 8),
      paint,
    );
    mirrorShell.scale.set(0.68, 0.62, 1);
    mirrorShell.position.set(side * 0.12, 0.03, -0.02);
    mirrorShell.castShadow = true;
    mirror.add(mirrorShell);
    shell.add(mirror);

    box(shell, 0.035, 0.04, 0.6, trim, [side * 0.925, 0.88, 0.04]);
    box(shell, 0.06, 0.045, 0.22, metal, [side * 0.94, 1.04, 0.11]);
  }

  box(shell, 1.82, 0.22, 0.09, trim, [0, 0.67, -2.49]);
  box(shell, 1.77, 0.07, 0.1, metal, [0, 0.53, -2.51]);
  box(shell, 0.62, 0.12, 0.08, trim, [0, 0.68, -2.52]);
  box(shell, 0.66, 0.24, 0.08, materials.rubber, [0, 0.76, -2.56]);
  for (const slatY of [0.7, 0.76, 0.82]) {
    box(shell, 0.48, 0.018, 0.02, metal, [0, slatY, -2.61]);
  }
  box(shell, 1.9, 0.08, 0.38, trim, [0, 0.43, -2.38]);
  for (const side of [-1, 1]) {
    box(shell, 0.28, 0.12, 0.42, materials.rubber, [
      side * 0.63,
      0.61,
      -2.3,
    ]);
    box(shell, 0.06, 0.48, 0.08, metal, [
      side * 0.66,
      1.18,
      2.3,
    ]);
  }
  box(shell, 2.04, 0.12, 0.3, paint, [0, 1.38, 2.19]);
  box(shell, 1.82, 0.11, 0.2, trim, [0, 1.45, 2.18]);
  for (const side of [-1, 1]) {
    for (const offset of [-0.16, 0.16]) {
      const light = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.075, 0.02, 24),
        headlamp,
      );
      light.rotation.x = Math.PI / 2;
      light.position.set(side * 0.65 + offset, 0.67, -2.54);
      light.castShadow = true;
      shell.add(light);
      const bezel = new THREE.Mesh(
        new THREE.TorusGeometry(0.08, 0.008, 8, 24),
        metal,
      );
      bezel.position.set(side * 0.65 + offset, 0.67, -2.54);
      shell.add(bezel);
    }
  }
  box(shell, 1.52, 0.16, 0.08, trim, [0, 0.59, -2.52]);
  box(shell, 1.18, 0.11, 0.09, paint, [0, 0.47, -2.5]);

  for (const side of [-1, 1]) {
    const scoop = box(shell, 0.34, 0.045, 0.56, trim, [
      side * 0.48,
      1.005,
      -1.58,
    ]);
    scoop.rotation.x = -0.04;
    box(shell, 0.24, 0.025, 0.42, metal, [side * 0.48, 1.029, -1.58]);
    box(shell, 0.08, 0.025, 1.1, paint, [side * 0.68, 0.987, -1.48]);
  }

  for (const side of [-1, 1]) {
    box(shell, 0.75, 0.2, 0.1, trim, [side * 0.51, 0.91, 2.49]);
    box(shell, 0.58, 0.12, 0.12, tailLamp, [side * 0.53, 0.94, 2.55]);
    box(shell, 0.13, 0.08, 0.11, metal, [side * 0.51, 1.08, 2.53]);
    box(shell, 0.45, 0.12, 0.1, trim, [side * 0.7, 0.61, 2.48]);
  }
  const wheels = [];
  const exhaustEffects = [];
  const exhaustFlameGeometry = new THREE.ConeGeometry(0.2, 0.9, 10);
  for (const axle of [-1, 1]) {
    for (const side of [-1, 1]) {
      const wheel = new THREE.Group();
      wheel.position.set(side * 0.88, 0.47, axle * 1.58);
      const tire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.47, 0.47, 0.34, 24),
        materials.rubber,
      );
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      tire.receiveShadow = true;
      wheel.add(tire);
      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.29, 0.29, 0.355, 20),
        metal,
      );
      rim.rotation.z = Math.PI / 2;
      rim.castShadow = true;
      wheel.add(rim);
      const brakeDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.205, 0.205, 0.36, 24),
        materials.damDetail,
      );
      brakeDisc.rotation.z = Math.PI / 2;
      wheel.add(brakeDisc);
      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.12, 0.37, 16),
        trim,
      );
      hub.rotation.z = Math.PI / 2;
      wheel.add(hub);
      const tireShoulder = new THREE.Mesh(
        new THREE.TorusGeometry(0.425, 0.022, 5, 28),
        materials.rubber,
      );
      tireShoulder.rotation.y = Math.PI / 2;
      tireShoulder.position.x = side * 0.15;
      wheel.add(tireShoulder);
      const caliper = box(
        wheel,
        0.08,
        0.18,
        0.13,
        materials.lamp,
        [side * 0.19, 0.1, 0.16],
      );
      caliper.castShadow = true;
      for (const face of [-1, 1]) {
        for (let spokeIndex = 0; spokeIndex < 8; spokeIndex += 1) {
          const angle = (spokeIndex / 8) * Math.PI * 2;
          const spoke = box(
            wheel,
            0.055,
            0.07,
            0.22,
            metal,
            [
              face * 0.19,
              Math.sin(angle) * 0.18,
              Math.cos(angle) * 0.18,
            ],
          );
          spoke.rotation.x = -angle;
        }
      }
      shell.add(wheel);
      wheels.push({ group: wheel, front: axle < 0 });
    }
  }
  box(shell, 1.84, 0.09, 0.08, trim, [0, 1.03, 2.34], { castShadow: true });
  box(shell, 1.9, 0.07, 0.14, paint, [0, 1.08, 2.38], { castShadow: true });
  box(shell, 0.06, 0.3, 0.26, trim, [0, 0.67, 2.48]);
  for (const side of [-1, 1]) {
    const exhaust = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, 0.22, 12),
      metal,
    );
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(side * 0.58, 0.48, 2.51);
    shell.add(exhaust);
    box(shell, 0.36, 0.045, 0.025, trim, [side * 0.9, 0.72, 0.04]);

    const flameMaterial = new THREE.MeshBasicMaterial({
      color: "#ff7a22",
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const flame = new THREE.Mesh(exhaustFlameGeometry, flameMaterial);
    flame.rotation.x = Math.PI / 2;
    flame.position.set(side * 0.58, 0.48, 2.88);
    flame.visible = false;
    shell.add(flame);

    const flameCore = new THREE.Mesh(
      exhaustFlameGeometry,
      new THREE.MeshBasicMaterial({
        color: "#fff2a1",
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    flameCore.scale.set(0.54, 0.72, 0.54);
    flameCore.rotation.x = Math.PI / 2;
    flameCore.position.set(side * 0.58, 0.48, 2.9);
    flameCore.visible = false;
    shell.add(flameCore);

    const groundFlash = new THREE.PointLight("#ff6428", 0, 13, 2);
    groundFlash.position.set(side * 0.58, 0.22, 3.05);
    car.add(groundFlash);
    exhaustEffects.push({ flame, flameCore, groundFlash, side });
  }

  const headlightSources = [];
  const taillightSources = [];
  const headlightGlares = [];
  for (const side of [-1, 1]) {
    const beam = new THREE.SpotLight("#d8eaff", 0, 105, 0.38, 0.52, 1.5);
    beam.position.set(side * 0.62, 0.82, -2.48);
    beam.castShadow = false;
    const target = new THREE.Object3D();
    target.position.set(side * 1.2, 0.2, -42);
    car.add(beam, target);
    beam.target = target;
    headlightSources.push({ light: beam, intensity: 95 });

    const headlightGlow = new THREE.PointLight("#bcdcff", 0, 14, 2);
    headlightGlow.position.set(side * 0.65, 0.67, -2.49);
    car.add(headlightGlow);
    headlightSources.push({ light: headlightGlow, intensity: 11 });
    headlightGlares.push(
      addLightGlare(car, "#dcecff", [side * 0.65, 0.67, -2.57], 3.4),
    );

    const aircraftHeadlamp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 0.025, 20),
      headlamp,
    );
    aircraftHeadlamp.rotation.x = Math.PI / 2;
    aircraftHeadlamp.position.set(side * 0.2, 0.93, -4.25);
    airplane.add(aircraftHeadlamp);
    const aircraftBeam = new THREE.SpotLight(
      "#d8eaff",
      0,
      125,
      0.34,
      0.55,
      1.4,
    );
    aircraftBeam.position.set(side * 0.2, 0.93, -4.2);
    const aircraftTarget = new THREE.Object3D();
    aircraftTarget.position.set(side * 0.45, 0.4, -52);
    airplane.add(aircraftBeam, aircraftTarget);
    aircraftBeam.target = aircraftTarget;
    headlightSources.push({ light: aircraftBeam, intensity: 95 });
    const aircraftHeadlightGlow = new THREE.PointLight(
      "#bcdcff",
      0,
      16,
      2,
    );
    aircraftHeadlightGlow.position.copy(aircraftHeadlamp.position);
    airplane.add(aircraftHeadlightGlow);
    headlightSources.push({ light: aircraftHeadlightGlow, intensity: 12 });
    headlightGlares.push(
      addLightGlare(
        airplane,
        "#dcecff",
        [side * 0.2, 0.93, -4.34],
        2.8,
      ),
    );

    const tailGlow = new THREE.PointLight("#ff1426", 0, 9, 2);
    tailGlow.position.set(side * 0.55, 0.94, 2.48);
    car.add(tailGlow);
    taillightSources.push({ light: tailGlow, intensity: 7 });
    const tailGlare = addLightGlare(
      car,
      "#ff2535",
      [side * 0.55, 0.94, 2.58],
      2.5,
    );
    tailGlare.material.opacity = 0.4;
    const aircraftTailLamp = box(
      airplane,
      0.16,
      0.12,
      0.04,
      tailLamp,
      [side * 0.24, 0.94, 3.98],
    );
    aircraftTailLamp.castShadow = false;
    const aircraftTailGlow = new THREE.PointLight("#ff1426", 0, 9, 2);
    aircraftTailGlow.position.set(side * 0.24, 0.94, 4.02);
    airplane.add(aircraftTailGlow);
    taillightSources.push({ light: aircraftTailGlow, intensity: 7 });
    const aircraftTailGlare = addLightGlare(
      airplane,
      "#ff2535",
      [side * 0.24, 0.94, 4.1],
      2,
    );
    aircraftTailGlare.material.opacity = 0.4;
  }

  car.traverse((object) => {
    if (!object.isMesh) return;
    const meshMaterials = Array.isArray(object.material)
      ? object.material
      : [object.material];
    object.castShadow = !meshMaterials.some((material) => material.transparent);
    object.receiveShadow = true;
  });
  car.position.set(0, 0.04, 2);
  scene.add(car);
  return {
    car,
    shell,
    airplane,
    jetFlames,
    wingtipStreaks,
    wheels,
    exhaustEffects,
    headlightSources,
    taillightSources,
    headlightGlares,
    headlamp,
    tailLamp,
  };
}

const { route, boostPads, highwaySegments } = buildWorld();
const trackSamples = Array.from({ length: 1601 }, (_, index) => {
  const t = index / 1600;
  return {
    t,
    point: route.getPointAt(t),
    tangent: route.getTangentAt(t),
  };
});
const SPATIAL_CELL_SIZE = 64;
const TRACK_SEARCH_MARGIN = roadWidth / 2 + 20;

function spatialCellKey(x, z) {
  const cellX = Math.floor(x / SPATIAL_CELL_SIZE);
  const cellZ = Math.floor(z / SPATIAL_CELL_SIZE);
  return `${cellX},${cellZ}`;
}

const trackSpatialIndex = new Map();
for (let index = 0; index < trackSamples.length - 1; index += 1) {
  const start = trackSamples[index].point;
  const end = trackSamples[index + 1].point;
  const minCellX = Math.floor(
    (Math.min(start.x, end.x) - TRACK_SEARCH_MARGIN) / SPATIAL_CELL_SIZE,
  );
  const maxCellX = Math.floor(
    (Math.max(start.x, end.x) + TRACK_SEARCH_MARGIN) / SPATIAL_CELL_SIZE,
  );
  const minCellZ = Math.floor(
    (Math.min(start.z, end.z) - TRACK_SEARCH_MARGIN) / SPATIAL_CELL_SIZE,
  );
  const maxCellZ = Math.floor(
    (Math.max(start.z, end.z) + TRACK_SEARCH_MARGIN) / SPATIAL_CELL_SIZE,
  );
  for (let cellX = minCellX; cellX <= maxCellX; cellX += 1) {
    for (let cellZ = minCellZ; cellZ <= maxCellZ; cellZ += 1) {
      const key = `${cellX},${cellZ}`;
      const segments = trackSpatialIndex.get(key) ?? [];
      segments.push(index);
      trackSpatialIndex.set(key, segments);
    }
  }
}

function createObstacleSpatialIndex(sourceObstacles) {
  const cells = new Map();
  const wideObstacles = [];
  for (const obstacle of sourceObstacles) {
    const minCellX = Math.floor(
      (obstacle.x - obstacle.halfWidth - 2.5) / SPATIAL_CELL_SIZE,
    );
    const maxCellX = Math.floor(
      (obstacle.x + obstacle.halfWidth + 2.5) / SPATIAL_CELL_SIZE,
    );
    const minCellZ = Math.floor(
      (obstacle.z - obstacle.halfDepth - 2.5) / SPATIAL_CELL_SIZE,
    );
    const maxCellZ = Math.floor(
      (obstacle.z + obstacle.halfDepth + 2.5) / SPATIAL_CELL_SIZE,
    );
    if ((maxCellX - minCellX + 1) * (maxCellZ - minCellZ + 1) > 64) {
      wideObstacles.push(obstacle);
      continue;
    }
    for (let cellX = minCellX; cellX <= maxCellX; cellX += 1) {
      for (let cellZ = minCellZ; cellZ <= maxCellZ; cellZ += 1) {
        const key = `${cellX},${cellZ}`;
        const candidates = cells.get(key) ?? [];
        candidates.push(obstacle);
        cells.set(key, candidates);
      }
    }
  }
  return { cells, wideObstacles };
}

const obstacleSpatialIndex = createObstacleSpatialIndex(obstacles);

function isGroundDetailBlocked(x, z, radius) {
  const isBlocked = (obstacle) => {
    if (obstacle.minY !== undefined && 0.04 < obstacle.minY) return false;
    if (obstacle.maxY !== undefined && 0.04 > obstacle.maxY) return false;
    return (
      Math.abs(x - obstacle.x) < obstacle.halfWidth + radius &&
      Math.abs(z - obstacle.z) < obstacle.halfDepth + radius
    );
  };
  const nearby = obstacleSpatialIndex.cells.get(spatialCellKey(x, z)) ?? [];
  return (
    obstacleSpatialIndex.wideObstacles.some(isBlocked) ||
    nearby.some(isBlocked)
  );
}

function createGrassDetails(route) {
  const verticalRoads = [-840, -600, -360, -120, 120, 360, 600, 840];
  const horizontalRoads = [70, 235, 400, 565, 710, 810];
  const bladePositions = [];
  const bladeWidth = 0.075;
  for (const angle of [0, Math.PI / 3, (Math.PI * 2) / 3]) {
    const sideX = Math.cos(angle) * bladeWidth;
    const sideZ = Math.sin(angle) * bladeWidth;
    const leanX = Math.cos(angle + 1.1) * 0.13;
    const leanZ = Math.sin(angle + 1.1) * 0.13;
    bladePositions.push(
      -sideX, 0, -sideZ,
      sideX, 0, sideZ,
      leanX, 1, leanZ,
    );
  }
  const bladeGeometry = new THREE.BufferGeometry();
  bladeGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(bladePositions, 3),
  );
  bladeGeometry.computeVertexNormals();
  const bladeMaterial = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    vertexColors: true,
    roughness: 1,
    side: THREE.DoubleSide,
  });
  const desiredTufts = 1100;
  const grass = new THREE.InstancedMesh(bladeGeometry, bladeMaterial, desiredTufts);
  const instance = new THREE.Object3D();
  const tuftColor = new THREE.Color();
  let placed = 0;
  let attempts = 0;
  while (placed < desiredTufts && attempts < desiredTufts * 12) {
    attempts += 1;
    const progress = Math.random();
    const point = route.getPointAt(progress);
    const tangent = route.getTangentAt(progress);
    const side = Math.random() < 0.5 ? -1 : 1;
    const lateral = 24 + Math.random() * 58;
    const longitudinal = (Math.random() - 0.5) * 16;
    const x = point.x + tangent.z * side * lateral - tangent.x * longitudinal;
    const z = point.z - tangent.x * side * lateral - tangent.z * longitudinal;
    const onGrass = Math.abs(x) < 1240 && (
      (z > -290 && z < 770) ||
      (z > -1540 && z < -1010) ||
      (Math.abs(x) < 170 && z > -1010 && z < -290)
    );
    if (!onGrass || isGroundDetailBlocked(x, z, 1.2)) continue;
    if (
      (z > -35 && z < 810 &&
        verticalRoads.some((roadX) => Math.abs(x - roadX) < 18)) ||
      horizontalRoads.some((roadZ) => Math.abs(z - roadZ) < 18) ||
      (z > -990 && z < 290 &&
        (Math.abs(x - 600) < 18 || Math.abs(x + 600) < 18))
    ) {
      continue;
    }

    instance.position.set(x, -0.055, z);
    instance.rotation.y = Math.random() * Math.PI * 2;
    const height = 0.12 + Math.random() * 0.2;
    instance.scale.set(
      0.65 + Math.random() * 0.8,
      height,
      0.65 + Math.random() * 0.8,
    );
    instance.updateMatrix();
    grass.setMatrixAt(placed, instance.matrix);
    tuftColor.setHSL(
      0.22 + Math.random() * 0.08,
      0.28 + Math.random() * 0.32,
      0.2 + Math.random() * 0.18,
    );
    grass.setColorAt(placed, tuftColor);
    placed += 1;
  }
  grass.count = placed;
  grass.instanceMatrix.needsUpdate = true;
  if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
  grass.castShadow = false;
  grass.receiveShadow = false;
  grass.userData.skipGlobalShadows = true;
  grass.frustumCulled = false;
  scene.add(grass);

  const duneGeometry = new THREE.SphereGeometry(1, 10, 6);
  const duneMaterial = materials.sand.clone();
  duneMaterial.color.set("#d7c18e");
  const duneCount = 220;
  const dunes = new THREE.InstancedMesh(duneGeometry, duneMaterial, duneCount);
  let duneIndex = 0;
  let duneAttempts = 0;
  while (duneIndex < duneCount && duneAttempts < duneCount * 8) {
    duneAttempts += 1;
    const side = Math.random() < 0.5 ? -1 : 1;
    const x = side * (190 + Math.random() * 480);
    const z = -300 - Math.random() * 690;
    if (
      Math.abs(Math.abs(x) - 600) < 24 ||
      nearestTrackPoint(x, z).distance < 30 ||
      isGroundDetailBlocked(x, z, 4)
    ) {
      continue;
    }
    instance.position.set(x, -0.015, z);
    instance.rotation.set(0, Math.random() * Math.PI, 0);
    instance.scale.set(6 + Math.random() * 12, 0.045 + Math.random() * 0.05, 0.7 + Math.random() * 1.3);
    instance.updateMatrix();
    dunes.setMatrixAt(duneIndex, instance.matrix);
    duneIndex += 1;
  }
  dunes.count = duneIndex;
  dunes.instanceMatrix.needsUpdate = true;
  dunes.castShadow = false;
  dunes.receiveShadow = false;
  dunes.userData.skipGlobalShadows = true;
  dunes.frustumCulled = false;
  scene.add(dunes);
}

createGrassDetails(route);
const {
  car,
  shell,
  airplane,
  jetFlames,
  wingtipStreaks,
  wheels,
  exhaustEffects,
  headlightSources,
  taillightSources,
  headlightGlares,
  headlamp,
  tailLamp,
} = createCar();
const speedBlurGhost = shell.clone(true);
const speedBlurMaterials = [];
speedBlurGhost.traverse((object) => {
  if (!object.isMesh) return;
  object.castShadow = false;
  object.receiveShadow = false;
  const sourceMaterials = Array.isArray(object.material)
    ? object.material
    : [object.material];
  const translucentMaterials = sourceMaterials.map((sourceMaterial) => {
    const material = sourceMaterial.clone();
    const baseOpacity = sourceMaterial.transparent
      ? sourceMaterial.opacity
      : 0.52;
    material.transparent = true;
    material.opacity = 0;
    material.depthWrite = false;
    speedBlurMaterials.push({ material, baseOpacity });
    return material;
  });
  object.material = Array.isArray(object.material)
    ? translucentMaterials
    : translucentMaterials[0];
});
speedBlurGhost.visible = false;
scene.add(speedBlurGhost);
for (let index = 0; index < 48; index += 1) {
  const material = materials.boostTrail.clone();
  const mesh = new THREE.Mesh(boostTrailGeometry, material);
  mesh.visible = false;
  scene.add(mesh);
  boostTrails.push({
    mesh,
    material,
    age: 0,
    lifetime: 0.38,
    velocity: new THREE.Vector3(),
  });
}
const smokeGeometry = new THREE.SphereGeometry(0.55, 7, 6);
const smokeParticles = Array.from({ length: 128 }, () => {
  const material = new THREE.MeshBasicMaterial({
    color: "#d1d6d5",
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(smokeGeometry, material);
  mesh.visible = false;
  scene.add(mesh);
  return { mesh, material, age: 0, lifetime: 1, velocity: new THREE.Vector3() };
});
boostFireParticles = Array.from({ length: 128 }, () => {
  const flameMaterial = new THREE.MeshBasicMaterial({
    color: "#ff5a16",
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const coreMaterial = new THREE.MeshBasicMaterial({
    color: "#fff2a1",
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const flame = new THREE.Mesh(boostFireGeometry, flameMaterial);
  const core = new THREE.Mesh(boostFireGeometry, coreMaterial);
  flame.visible = false;
  core.visible = false;
  scene.add(flame, core);
  return {
    flame,
    core,
    age: 0,
    lifetime: 0.32,
    velocity: new THREE.Vector3(),
  };
});

scene.traverse((object) => {
  if (!object.isMesh || object === sky) return;
  if (object.userData.skipGlobalShadows) {
    object.castShadow = false;
    object.receiveShadow = false;
    return;
  }
  const materialsForMesh = Array.isArray(object.material)
    ? object.material
    : [object.material];
  object.castShadow = !materialsForMesh.some((material) => material.transparent);
  object.receiveShadow = true;
});

const state = {
  speed: 0,
  highwayMode: false,
  speedRunActive: false,
  speedRunComplete: false,
  speedRunElapsed: 0,
  speedRunLaneZ: HIGHWAY_CENTER_Z,
  speedRunStartFov: 62,
  boostFlameStrength: 0,
  flightSpeed: 0,
  flightMode: false,
  flightLanding: false,
  flightPitch: 0,
  flightRoll: 0,
  flightVerticalVelocity: 0,
  flightTargetAltitude: 0,
  flightBlend: 0,
  gear: 0,
  shiftTimer: 0,
  lastShockwaveGear: 0,
  lateralSpeed: 0,
  drift: 0,
  boostTimer: 0,
  lightsOn: false,
  manualLights: false,
  dayElapsed: 0,
  lookYaw: 0,
  lookPitch: 0.38,
  lookDragging: false,
  lookPointerId: null,
  pointerX: 0,
  pointerY: 0,
  yaw: 0,
  started: false,
  falling: false,
  crashed: false,
  fallVelocityX: 0,
  fallVelocityY: 0,
  fallVelocityZ: 0,
  fallSpinX: 0,
  fallSpinZ: 0,
  fallBounces: 0,
  pitch: 0,
  bodyPitch: 0,
  cameraBank: 0,
  boosting: false,
  backfireTimer: 0,
  backfireQuickPops: 0,
  backfireQuickTimer: 0,
  backfireLongTimer: 0,
  backfireLongPlayed: false,
  wasDecelerating: false,
  distance: 0,
  wasBoosting: false,
  wasDrifting: false,
};
const flightForward = new THREE.Vector3();
const flightCameraTarget = new THREE.Vector3();
const flightWorldUp = new THREE.Vector3(0, 1, 0);
const speedRunCameraStartPosition = new THREE.Vector3();
const speedRunCameraLocalPosition = new THREE.Vector3();
const speedRunCameraStartRotation = new THREE.Quaternion();
const speedRunCameraLocalRotation = new THREE.Quaternion();
const speedRunCameraTargetPosition = new THREE.Vector3(-0.4, 1.58, 0.24);
const speedRunCameraTargetRotation = new THREE.Quaternion();
const speedRunCameraForward = new THREE.Vector3();
const speedRunCameraFrontOffset = new THREE.Vector3(0, 7, 0);
const boostRearDirection = new THREE.Vector3();
const boostSideDirection = new THREE.Vector3();
const keys = new Set();
const touchControls = new Set();
let messageTimeout;
let smokeTimer = 0;
let smokeIndex = 0;
let boostFireIndex = 0;
let boostTrailIndex = 0;
let highwayRebaseOffset = 0;
let audioSystem = null;
const speedRunFade = document.createElement("div");
speedRunFade.className = "speedrun-fade";
document.querySelector(".game-frame").append(speedRunFade);

function createCinematicCar(police, index) {
  const vehicle = new THREE.Group();
  const bodyMaterial = police
    ? materials.parkedCar[1]
    : materials.parkedCar[(index + 2) % materials.parkedCar.length];
  box(vehicle, 2.2, 0.55, 4.6, bodyMaterial, [0, 0.72, 0], {
    castShadow: true,
  });
  box(vehicle, 1.72, 0.62, 2.1, materials.carGlass, [0, 1.22, -0.12], {
    castShadow: true,
  });
  box(vehicle, 2.28, 0.14, 0.32, materials.bridgeSteel, [0, 0.48, -2.28]);
  box(vehicle, 2.28, 0.14, 0.32, materials.bridgeSteel, [0, 0.48, 2.28]);
  const wheels = [];
  for (const side of [-1, 1]) {
    for (const axle of [-1, 1]) {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.38, 0.26, 12),
        materials.rubber,
      );
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * 1.06, 0.38, axle * 1.48);
      vehicle.add(wheel);
      wheels.push(wheel);
    }
  }
  const redMaterial = new THREE.MeshBasicMaterial({
    color: "#ff2438",
    toneMapped: false,
  });
  const blueMaterial = new THREE.MeshBasicMaterial({
    color: "#39cfff",
    toneMapped: false,
  });
  const lightbar = new THREE.Mesh(
    new THREE.BoxGeometry(1.42, 0.16, 0.28),
    materials.damDetail,
  );
  lightbar.position.set(0, 1.62, -0.1);
  vehicle.add(lightbar);
  const redLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.14, 0.24),
    redMaterial,
  );
  redLight.position.set(-0.36, 1.72, -0.1);
  vehicle.add(redLight);
  const blueLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.14, 0.24),
    blueMaterial,
  );
  blueLight.position.set(0.36, 1.72, -0.1);
  vehicle.add(blueLight);
  vehicle.visible = false;
  scene.add(vehicle);
  return { vehicle, redLight, blueLight, wheels, police };
}

function createCinematicHelicopter() {
  const helicopter = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(1, 12, 8),
    materials.bridgeSteel,
  );
  body.scale.set(1.2, 0.82, 2.8);
  helicopter.add(body);
  const cockpit = new THREE.Mesh(
    new THREE.SphereGeometry(1, 12, 8),
    materials.carGlass,
  );
  cockpit.scale.set(1, 0.62, 1.15);
  cockpit.position.set(0, 0.18, -1.7);
  helicopter.add(cockpit);
  box(helicopter, 0.24, 0.24, 6.8, materials.bridgeSteel, [0, 0, 4.3]);
  box(helicopter, 2.4, 0.12, 0.2, materials.bridgeSteel, [0, 0, 7.5]);
  box(helicopter, 0.12, 2.2, 0.2, materials.bridgeSteel, [0, 0, 7.5]);
  const rotor = new THREE.Group();
  rotor.position.y = 1.05;
  for (const angle of [0, Math.PI / 2]) {
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.1, 17),
      materials.damDetail,
    );
    blade.rotation.y = angle;
    blade.position.y = 0.08;
    rotor.add(blade);
  }
  helicopter.add(rotor);
  const spotlight = new THREE.SpotLight("#fff5c8", 150, 100, 0.55, 0.4, 1.5);
  spotlight.position.set(0, -0.2, -1);
  spotlight.target.position.set(0, -28, -10);
  helicopter.add(spotlight, spotlight.target);
  helicopter.visible = false;
  scene.add(helicopter);
  return { helicopter, rotor };
}

const speedRunChaseCars = Array.from({ length: 5 }, (_, index) =>
  createCinematicCar(true, index),
);
const speedRunTrafficCars = Array.from({ length: 3 }, (_, index) =>
  createCinematicCar(false, index),
);
const speedRunRoadblockCars = Array.from({ length: 11 }, (_, index) =>
  createCinematicCar(true, index + 5),
);
const speedRunHelicopter = createCinematicHelicopter();

function createAudioSystem() {
  const AudioContextClass = window.AudioContext;
  if (!AudioContextClass) return null;
  const context = new AudioContextClass();
  const master = context.createGain();
  master.gain.value = 0.48;
  master.connect(context.destination);

  const engineOscillators = [1, 1.5, 2.98].map((harmonic, index) => {
    const oscillator = context.createOscillator();
    const harmonicGain = context.createGain();
    oscillator.type = index === 1 ? "triangle" : "sawtooth";
    oscillator.detune.value = index === 2 ? 3 : 0;
    harmonicGain.gain.value = [0.58, 0.26, 0.12][index];
    oscillator.connect(harmonicGain);
    return { oscillator, harmonic, harmonicGain };
  });
  const engineFilter = context.createBiquadFilter();
  const engineGain = context.createGain();
  engineFilter.type = "lowpass";
  engineFilter.frequency.value = 560;
  engineFilter.Q.value = 0.75;
  engineGain.gain.value = 0.0001;
  for (const { oscillator, harmonicGain } of engineOscillators) {
    harmonicGain.connect(engineFilter);
    oscillator.start();
  }
  engineFilter.connect(engineGain).connect(master);

  const accelerationOscillator = context.createOscillator();
  const accelerationFilter = context.createBiquadFilter();
  const accelerationGain = context.createGain();
  accelerationOscillator.type = "sawtooth";
  accelerationFilter.type = "lowpass";
  accelerationFilter.frequency.value = 900;
  accelerationFilter.Q.value = 1.1;
  accelerationGain.gain.value = 0.0001;
  accelerationOscillator.connect(accelerationFilter)
    .connect(accelerationGain)
    .connect(master);
  accelerationOscillator.start();

  const driftBuffer = context.createBuffer(
    1,
    context.sampleRate,
    context.sampleRate,
  );
  const driftData = driftBuffer.getChannelData(0);
  for (let index = 0; index < driftData.length; index += 1) {
    driftData[index] = Math.random() * 2 - 1;
  }
  const driftNoise = context.createBufferSource();
  const driftFilter = context.createBiquadFilter();
  const driftGain = context.createGain();
  driftNoise.buffer = driftBuffer;
  driftNoise.loop = true;
  driftFilter.type = "bandpass";
  driftFilter.frequency.value = 1250;
  driftFilter.Q.value = 0.65;
  driftGain.gain.value = 0;
  driftNoise.connect(driftFilter).connect(driftGain).connect(master);
  driftNoise.start();
  context.resume().catch(() => {});

  function tone(frequency, endFrequency, duration, volume, type = "sine") {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(
      Math.max(1, endFrequency),
      now + duration,
    );
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain).connect(master);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  return {
    update(speed, accelerating, boosting, drifting, gearProgress, shiftAmount) {
      const now = context.currentTime;
      const speedRatio = Math.min(
        Math.abs(speed) / MAX_DRIVE_SPEED,
        1,
      );
      const completedGears = Math.max(0, state.gear - 1);
      const gearPitchRange = 1 + completedGears * 0.04;
      const gearAudioProgress =
        0.75 * (completedGears + 0.04 * completedGears * (completedGears - 1) / 2) +
        gearProgress * gearPitchRange;
      const rpmTone =
        48 + gearAudioProgress * 85 + (accelerating ? 18 : 0);
      const shiftDip = 1 - shiftAmount * 0.08;
      for (const { oscillator, harmonic } of engineOscillators) {
        oscillator.frequency.setTargetAtTime(
          rpmTone * harmonic * shiftDip,
          now,
          accelerating ? 0.09 : 0.22,
        );
      }
      engineFilter.frequency.setTargetAtTime(
        360 + gearAudioProgress * 190 + (accelerating ? 240 : 0),
        now,
        accelerating ? 0.12 : 0.28,
      );
      engineGain.gain.setTargetAtTime(
        (0.052 + speedRatio * 0.065 + (accelerating ? 0.025 : 0)) *
          (1 - shiftAmount * 0.12),
        now,
        accelerating ? 0.1 : 0.22,
      );
      accelerationOscillator.frequency.setTargetAtTime(
        rpmTone * 2.05 * shiftDip + (boosting ? 90 : 0),
        now,
        accelerating ? 0.09 : 0.22,
      );
      accelerationFilter.frequency.setTargetAtTime(
        800 + gearAudioProgress * 220 + (boosting ? 300 : 0),
        now,
        accelerating ? 0.12 : 0.25,
      );
      accelerationGain.gain.setTargetAtTime(
        accelerating ? 0.028 + speedRatio * 0.042 : 0.0001,
        now,
        accelerating ? 0.36 : 0.62,
      );
      driftGain.gain.setTargetAtTime(
        drifting ? 0.035 + speedRatio * 0.12 : 0.0001,
        now,
        0.1,
      );
      driftFilter.frequency.setTargetAtTime(750 + speedRatio * 1050, now, 0.12);
    },
    boost() {
      tone(185, 720, 0.48, 0.22, "triangle");
    },
    backfire() {
      tone(118, 46, 0.16, 0.17, "sawtooth");
      tone(640, 125, 0.11, 0.055, "square");
    },
    shift() {
      tone(220, 92, 0.12, 0.14, "sawtooth");
      tone(720, 180, 0.075, 0.075, "square");
    },
    driftStart() {
      tone(680, 330, 0.28, 0.1, "sawtooth");
    },
    honk() {
      tone(420, 405, 0.32, 0.2, "square");
      tone(510, 490, 0.32, 0.15, "square");
    },
  };
}

camera.position.set(0, 8, 16);
camera.lookAt(0, 1, -8);

function showMessage(text) {
  message.textContent = text;
  message.classList.add("visible");
  window.clearTimeout(messageTimeout);
  messageTimeout = window.setTimeout(
    () => message.classList.remove("visible"),
    1800,
  );
}

function startSpeedRunCutscene() {
  state.speedRunActive = true;
  state.speedRunComplete = false;
  state.speedRunElapsed = 0;
  state.speedRunLaneZ = car.position.z;
  state.speedRunStartFov = camera.fov;
  speedRunCameraForward.set(0, 0, -1).applyQuaternion(car.quaternion);
  camera.position
    .copy(car.position)
    .addScaledVector(speedRunCameraForward, 42)
    .add(speedRunCameraFrontOffset);
  camera.lookAt(car.position.x, car.position.y + 1, car.position.z);
  speedRunCameraStartPosition
    .copy(camera.position)
    .sub(car.position)
    .applyQuaternion(car.quaternion.clone().invert());
  speedRunCameraStartRotation
    .copy(car.quaternion)
    .invert()
    .multiply(camera.quaternion);
  showMessage("5,000 MPH — PURSUIT INBOUND");
}

function updateSpeedRunCamera() {
  const elapsed = state.speedRunElapsed;
  const progress = THREE.MathUtils.clamp((elapsed - 3.2) / 3.2, 0, 1);
  const easedProgress = THREE.MathUtils.smoothstep(progress, 0, 1);
  speedRunCameraLocalPosition
    .copy(speedRunCameraStartPosition)
    .lerp(speedRunCameraTargetPosition, easedProgress)
    .applyQuaternion(car.quaternion);
  camera.position.copy(car.position).add(speedRunCameraLocalPosition);
  speedRunCameraLocalRotation
    .copy(speedRunCameraStartRotation)
    .slerp(speedRunCameraTargetRotation, easedProgress);
  camera.quaternion
    .copy(car.quaternion)
    .multiply(speedRunCameraLocalRotation);
  camera.fov = THREE.MathUtils.lerp(
    82,
    78,
    easedProgress,
  );
  camera.updateProjectionMatrix();
}

function placeCinematicCar(
  actor,
  offsetX,
  offsetZ,
  time,
  delta,
  yaw = HIGHWAY_HEADING_YAW,
  lightsEnabled = true,
) {
  const x = car.position.x + offsetX;
  actor.vehicle.visible = true;
  actor.vehicle.position.set(
    x,
    highwayHeightAt(x) + 0.35,
    HIGHWAY_CENTER_Z + offsetZ,
  );
  actor.vehicle.rotation.set(0, yaw, 0);
  const flash = Math.sin(time * 17 + actor.vehicle.id) > 0;
  actor.redLight.visible = actor.police && lightsEnabled && flash;
  actor.blueLight.visible = actor.police && lightsEnabled && !flash;
  for (const wheel of actor.wheels) wheel.rotation.x -= delta * 6;
}

function updateSpeedRunCutscene(delta) {
  if (!state.speedRunActive || state.speedRunComplete) return;
  state.speedRunElapsed += delta;
  const time = state.speedRunElapsed;

  if (time < 3.2) {
    placeCinematicCar(
      speedRunChaseCars[0],
      THREE.MathUtils.lerp(92, -30, time / 3.2),
      20,
      time,
      delta,
      HIGHWAY_HEADING_YAW,
      time >= 0.9,
    );
    for (let index = 1; index < speedRunChaseCars.length; index += 1) {
      speedRunChaseCars[index].vehicle.visible = false;
    }
  } else {
    speedRunChaseCars.forEach((police, index) => {
      const offsetX = -55 - index * 64 + Math.sin(time * 0.5 + index) * 8;
      const offsetZ = [-18, 18, -9, 9, 0][index];
      placeCinematicCar(police, offsetX, offsetZ, time, delta);
    });
  }

  const trafficActive = time >= 8 && time < 24;
  speedRunTrafficCars.forEach((traffic, index) => {
    if (!trafficActive) {
      traffic.vehicle.visible = false;
      return;
    }
    const weave = Math.sin(time * 1.8 + index * 2.2) * 14;
    placeCinematicCar(
      traffic,
      110 + index * 75,
      weave + (index - 1) * 5,
      time,
      delta,
    );
  });

  const helicopterActive = time >= 18;
  speedRunHelicopter.helicopter.visible = helicopterActive;
  if (helicopterActive) {
    const approach = THREE.MathUtils.clamp((time - 18) / 5, 0, 1);
    speedRunHelicopter.helicopter.position.set(
      car.position.x + THREE.MathUtils.lerp(80, 20, approach),
      car.position.y + 32 + Math.sin(time * 2.2) * 2.5,
      HIGHWAY_CENTER_Z + 48 + Math.sin(time * 0.7) * 12,
    );
    speedRunHelicopter.helicopter.rotation.y = HIGHWAY_HEADING_YAW;
    speedRunHelicopter.rotor.rotation.y += delta * 28;
  }

  const roadblockActive = time >= 29;
  const blockOffset = Math.max(
    3.2,
    (SPEED_RUN_CRASH_TIME - time) * SPEED_RUN_APPROACH_SPEED,
  );
  speedRunRoadblockCars.forEach((blocker, index) => {
    if (!roadblockActive) {
      blocker.vehicle.visible = false;
      return;
    }
    const laneOffset = -25 + index * 5;
    placeCinematicCar(
      blocker,
      blockOffset,
      laneOffset,
      time,
      delta,
      0,
    );
  });

  if (time >= 3.2) updateSpeedRunCamera();
  else {
    speedRunCameraForward.set(0, 0, -1).applyQuaternion(car.quaternion);
    camera.position
      .copy(car.position)
      .addScaledVector(speedRunCameraForward, 42)
      .add(speedRunCameraFrontOffset);
    camera.lookAt(car.position.x, car.position.y + 1, car.position.z);
    camera.fov = THREE.MathUtils.lerp(
      state.speedRunStartFov,
      82,
      THREE.MathUtils.smoothstep(time / 3.2, 0, 1),
    );
    camera.updateProjectionMatrix();
  }

  if (time > SPEED_RUN_CRASH_TIME - 0.5) {
    camera.position.x += (Math.random() - 0.5) * 0.35;
    camera.position.y += (Math.random() - 0.5) * 0.3;
    car.rotation.z = Math.sin(time * 50) * 0.08;
  }
  if (time >= SPEED_RUN_CRASH_TIME) {
    state.speedRunComplete = true;
    state.speed = 0;
    car.rotation.z = -0.16;
    speedRunRoadblockCars.forEach((blocker, index) => {
      placeCinematicCar(
        blocker,
        3.2,
        -25 + index * 5,
        time,
        delta,
        0,
      );
    });
    speedRunFade.classList.add("active");
    showMessage("PURSUIT ENDED");
  }
}

function updateDayCycle(delta, time) {
  const dayRate = state.speedRunActive
    ? Math.min(
        SPEED_RUN_MAX_DAY_RATE,
        Math.exp(
          Math.min(
            state.speedRunElapsed * 0.55,
            Math.log(SPEED_RUN_MAX_DAY_RATE),
          ),
        ),
      )
    : 1;
  state.dayElapsed =
    (state.dayElapsed + delta * dayRate) % DAY_CYCLE_SECONDS;
  const phasePosition = state.dayElapsed / DAY_PHASE_SECONDS;
  const phaseIndex = Math.floor(phasePosition);
  const phaseProgress = phasePosition - phaseIndex;
  const blend = THREE.MathUtils.smoothstep(phaseProgress, 0.55, 1);
  const current = dayPalette[phaseIndex];
  const next = dayPalette[(phaseIndex + 1) % dayPalette.length];
  const interpolateColor = (target, from, to) =>
    target.copy(from).lerp(to, blend);

  interpolateColor(dayScratch.top, current.topColor, next.topColor);
  interpolateColor(dayScratch.horizon, current.horizonColor, next.horizonColor);
  interpolateColor(dayScratch.sun, current.sunColor, next.sunColor);
  interpolateColor(dayScratch.sky, current.skyColor, next.skyColor);
  interpolateColor(dayScratch.ground, current.groundColor, next.groundColor);
  const intensity = THREE.MathUtils.lerp(
    current.intensity,
    next.intensity,
    blend,
  );
  const elevation = THREE.MathUtils.lerp(
    current.elevation,
    next.elevation,
    blend,
  );
  const night = THREE.MathUtils.lerp(current.night, next.night, blend);
  const azimuth =
    (state.dayElapsed / DAY_CYCLE_SECONDS) * Math.PI * 2 - Math.PI / 2;
  const horizontal = Math.cos(elevation);
  const sunDirection = new THREE.Vector3(
    Math.cos(azimuth) * horizontal,
    Math.sin(elevation),
    Math.sin(azimuth) * horizontal,
  ).normalize();

  skyUniforms.uTop.value.copy(dayScratch.top);
  skyUniforms.uHorizon.value.copy(dayScratch.horizon);
  skyUniforms.uSunColor.value.copy(dayScratch.sun);
  skyUniforms.uSunDirection.value.copy(sunDirection);
  skyUniforms.uNight.value = night;
  skyUniforms.uTime.value = time;
  sky.position.copy(camera.position);

  scene.fog.color.copy(dayScratch.horizon);
  hemisphere.color.copy(dayScratch.sky);
  hemisphere.groundColor.copy(dayScratch.ground);
  hemisphere.intensity = THREE.MathUtils.lerp(0.004, 1.5, 1 - night);
  ambient.color.copy(dayScratch.sun);
  ambient.intensity = THREE.MathUtils.lerp(0.002, 0.4, 1 - night);
  sunlight.color.copy(dayScratch.sun);
  sunlight.intensity = intensity;
  sunlight.position.copy(car.position).addScaledVector(sunDirection, 650);
  sunlight.target.position.copy(car.position);
  renderer.toneMappingExposure = THREE.MathUtils.lerp(0.55, 1.32, 1 - night);
  scene.fog.near = state.speedRunActive
    ? 100
    : THREE.MathUtils.lerp(45, 260, 1 - night);
  scene.fog.far = state.speedRunActive
    ? 3200
    : THREE.MathUtils.lerp(520, 2400, 1 - night);

  const nightLamp = THREE.MathUtils.smoothstep(night, 0.12, 0.48);
  materials.streetBulb.emissiveIntensity = nightLamp * 5.5;
  for (const fixture of streetlightFixtures) {
    fixture.light.intensity = nightLamp * 18;
    fixture.glow.material.opacity = nightLamp * 0.23;
    fixture.glare.material.opacity = nightLamp * 0.82;
    fixture.bulb.visible = nightLamp > 0.01;
  }
  for (const light of bridgeAccentLights) light.intensity = nightLamp * 7;
  for (const traffic of trafficCars) {
    for (const glare of traffic.headlightGlares) {
      glare.material.opacity = nightLamp * 0.78;
    }
  }

  if (!state.manualLights) {
    const shouldUseHeadlights = night > 0.16;
    if (state.lightsOn !== shouldUseHeadlights)
      setHeadlights(shouldUseHeadlights);
  }

  const secondsLeft = Math.ceil(
    DAY_PHASE_SECONDS - (phasePosition % 1) * DAY_PHASE_SECONDS,
  );
  const minutes = Math.floor(secondsLeft / 60)
    .toString()
    .padStart(2, "0");
  const seconds = (secondsLeft % 60).toString().padStart(2, "0");
  dayPhaseDisplay.textContent = state.speedRunActive
    ? `${current.name} · ×${Math.round(dayRate)} TIME`
    : `${current.name} · ${minutes}:${seconds}`;
}

function setHeadlights(enabled) {
  state.lightsOn = enabled;
  for (const { light, intensity } of headlightSources)
    light.intensity = enabled ? intensity : 0;
  for (const { light, intensity } of taillightSources)
    light.intensity = enabled ? intensity : 0;
  for (const glare of headlightGlares) {
    glare.material.opacity = enabled ? 0.95 : 0;
  }
  headlamp.emissiveIntensity = enabled ? 7 : 0.45;
  tailLamp.emissiveIntensity = enabled ? 5 : 1.2;
  lightsButton.setAttribute("aria-pressed", String(enabled));
  lightsLabel.textContent = enabled ? "Lights on" : "Lights off";
  lightsButton.title = enabled
    ? "Turn headlights off (L)"
    : "Turn headlights on (L)";
}

function isPressed(...controls) {
  return controls.some(
    (control) => keys.has(control) || touchControls.has(control),
  );
}

function playTransformFlash() {
  transformFlash.classList.remove("active");
  void transformFlash.offsetWidth;
  transformFlash.classList.add("active");
}

function toggleFlightMode() {
  if (!state.started || state.falling || state.speedRunActive) return;
  playTransformFlash();
  if (!state.flightMode) {
    state.flightMode = true;
    state.flightLanding = false;
    state.flightSpeed = Math.max(Math.abs(state.speed), 58);
    state.flightPitch = 0;
    state.flightRoll = 0;
    state.flightVerticalVelocity = 3;
    state.flightTargetAltitude = Math.max(
      car.position.y + 32,
      groundHeightAt(car.position.x, car.position.z) + 36,
    );
    state.speed = 0;
    state.gear = 0;
    state.lastShockwaveGear = 0;
    state.crashed = false;
    car.position.y = Math.max(
      car.position.y,
      groundHeightAt(car.position.x, car.position.z) + 4,
    );
    showMessage("Aircraft mode — F to begin landing.");
  } else {
    state.flightLanding = !state.flightLanding;
    showMessage(
      state.flightLanding
        ? "Landing sequence engaged."
        : "Landing cancelled.",
    );
  }
}

function collides(x, z, height = car.position.y) {
  const isObstacleHit = (obstacle) => {
    if (obstacle.minY !== undefined && height < obstacle.minY) return false;
    if (obstacle.maxY !== undefined && height > obstacle.maxY) return false;
    const nearestX = THREE.MathUtils.clamp(
      x,
      obstacle.x - obstacle.halfWidth,
      obstacle.x + obstacle.halfWidth,
    );
    const nearestZ = THREE.MathUtils.clamp(
      z,
      obstacle.z - obstacle.halfDepth,
      obstacle.z + obstacle.halfDepth,
    );
    const dx = x - nearestX;
    const dz = z - nearestZ;
    return dx * dx + dz * dz < 2.5 * 2.5;
  };
  const candidates =
    obstacleSpatialIndex.cells.get(spatialCellKey(x, z)) ?? [];
  if (
    obstacleSpatialIndex.wideObstacles.some(isObstacleHit) ||
    candidates.some(isObstacleHit)
  ) {
    return true;
  }

  const hitsTraffic = trafficCars.some((traffic) => {
    if (Math.abs(height - traffic.car.position.y) > 2.5) return false;
    const dx = x - traffic.car.position.x;
    const dz = z - traffic.car.position.z;
    const yaw = traffic.car.rotation.y;
    const lateral = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    const forward = -dx * Math.sin(yaw) - dz * Math.cos(yaw);
    return Math.abs(lateral) < 2.7 && Math.abs(forward) < 4.4;
  });
  if (hitsTraffic) return true;

  return pedestrians.some(
    (pedestrian) =>
      Math.abs(height - pedestrian.person.position.y) < 2 &&
      Math.hypot(
        x - pedestrian.person.position.x,
        z - pedestrian.person.position.z,
      ) < 2.2,
  );
}

function nearestTrackPoint(x, z) {
  const candidates = trackSpatialIndex.get(spatialCellKey(x, z));
  if (!candidates?.length) {
    return {
      point: new THREE.Vector3(x, 0, z),
      t: 0,
      tangent: new THREE.Vector3(0, 0, -1),
      distance: Infinity,
    };
  }
  let nearestDistanceSquared = Infinity;
  let nearestIndex = -1;
  let nearestProgress = 0;
  for (const index of candidates) {
    const start = trackSamples[index];
    const end = trackSamples[index + 1];
    const segmentX = end.point.x - start.point.x;
    const segmentZ = end.point.z - start.point.z;
    const lengthSquared = segmentX * segmentX + segmentZ * segmentZ;
    const progress = lengthSquared === 0
      ? 0
      : THREE.MathUtils.clamp(
          ((x - start.point.x) * segmentX + (z - start.point.z) * segmentZ) / lengthSquared,
          0,
          1,
        );
    const projectedX = start.point.x + segmentX * progress;
    const projectedZ = start.point.z + segmentZ * progress;
    const dx = x - projectedX;
    const dz = z - projectedZ;
    const distanceSquared = dx * dx + dz * dz;
    if (distanceSquared < nearestDistanceSquared) {
      nearestDistanceSquared = distanceSquared;
      nearestIndex = index;
      nearestProgress = progress;
    }
  }
  const start = trackSamples[nearestIndex];
  const end = trackSamples[nearestIndex + 1];
  return {
    point: new THREE.Vector3(
      THREE.MathUtils.lerp(start.point.x, end.point.x, nearestProgress),
      THREE.MathUtils.lerp(start.point.y, end.point.y, nearestProgress),
      THREE.MathUtils.lerp(start.point.z, end.point.z, nearestProgress),
    ),
    t: THREE.MathUtils.lerp(start.t, end.t, nearestProgress),
    tangent: start.tangent.clone().lerp(end.tangent, nearestProgress).normalize(),
    distance: Math.sqrt(nearestDistanceSquared),
  };
}

function groundHeightAt(x, z) {
  return Math.abs(x) < 560 && Math.abs(z - damWallZ) < 17 ? 45 : 0;
}

function startFall(velocityX, velocityZ) {
  state.falling = true;
  state.fallBounces = 0;
  state.fallVelocityX = velocityX;
  state.fallVelocityY = Math.max(1.5, Math.abs(state.speed) * 0.045);
  state.fallVelocityZ = velocityZ;
  state.fallSpinX = 2.3;
  state.fallSpinZ = (Math.random() - 0.5) * 3.5;
  showMessage("Off the road! Brace for impact.");
}

function updateFalling(delta) {
  state.fallVelocityY -= 24 * delta;
  state.fallVelocityX *= Math.exp(-0.3 * delta);
  state.fallVelocityZ *= Math.exp(-0.3 * delta);
  car.position.x += state.fallVelocityX * delta;
  car.position.y += state.fallVelocityY * delta;
  car.position.z += state.fallVelocityZ * delta;
  car.rotation.x += state.fallSpinX * delta;
  car.rotation.z += state.fallSpinZ * delta;

  const groundHeight = groundHeightAt(car.position.x, car.position.z);
  if (car.position.y <= groundHeight + 0.04) {
    car.position.y = groundHeight + 0.04;
    const impact = Math.abs(state.fallVelocityY);
    if (state.fallBounces < 2 && impact > 4) {
      state.fallVelocityY = impact * (state.fallBounces === 0 ? 0.32 : 0.16);
      state.fallSpinX *= 0.58;
      state.fallSpinZ *= 0.58;
      state.fallBounces += 1;
    } else {
      state.falling = false;
      state.crashed = true;
      state.speed = 0;
      state.gear = 0;
      state.shiftTimer = 0;
      state.lastShockwaveGear = 0;
      state.lateralSpeed = 0;
      speedDisplay.textContent = "000";
      gearDisplay.textContent = "P";
      showMessage("Wrecked! Press R to flip the car where it landed.");
    }
  }
}

function recoverCar() {
  if (state.speedRunActive) return;
  const groundHeight = groundHeightAt(car.position.x, car.position.z);
  car.position.y = groundHeight + 0.04;
  car.rotation.set(0, state.yaw, 0);
  shell.rotation.set(0, 0, 0);
  shell.position.set(0, 0, 0);
  state.pitch = 0;
  state.bodyPitch = 0;
  state.cameraBank = 0;
  state.speed = 0;
  state.gear = 0;
  state.shiftTimer = 0;
  state.lastShockwaveGear = 0;
  state.lateralSpeed = 0;
  state.boostTimer = 0;
  state.drift = 0;
  state.wasBoosting = false;
  state.wasDrifting = false;
  state.falling = false;
  state.crashed = false;
  showMessage("Back on the road.");
}

function updateChaseCamera(delta, speedRatio) {
  if (state.flightMode) {
    const forward = flightForward;
    const back = boostRearDirection.set(0, 0, 1).applyQuaternion(car.quaternion);
    const localUp = boostSideDirection
      .set(0, 1, 0)
      .applyQuaternion(car.quaternion);
    const targetCamera = flightCameraTarget
      .copy(car.position)
      .addScaledVector(back, 16)
      .addScaledVector(flightWorldUp, 4.5);
    camera.position.lerp(targetCamera, 1 - Math.exp(-3.2 * delta));
    camera.up.copy(flightWorldUp).lerp(localUp, 0.28).normalize();
    camera.lookAt(
      car.position.x + forward.x * 8,
      car.position.y + forward.y * 8,
      car.position.z + forward.z * 8,
    );
    return;
  }
  const speedFeel = THREE.MathUtils.clamp(
    ((state.flightMode ? state.flightSpeed : Math.abs(state.speed)) * 2.25) /
      60,
    0,
    1,
  );
  const cameraDistance = 14 - speedFeel * 1.8;
  const cameraYaw = state.yaw + state.lookYaw;
  const horizontalDistance = Math.cos(state.lookPitch) * cameraDistance;
  const targetCamera = new THREE.Vector3(
    car.position.x + Math.sin(cameraYaw) * horizontalDistance,
    car.position.y +
      1.1 +
      Math.sin(state.lookPitch) * cameraDistance +
      speedFeel * 1.35,
    car.position.z + Math.cos(cameraYaw) * horizontalDistance,
  );
  camera.position.lerp(targetCamera, 1 - Math.exp(-4.2 * delta));
  camera.lookAt(car.position.x, car.position.y + 0.95, car.position.z);
  camera.rotation.z += state.cameraBank;
}

function spawnSmoke(x, z, direction) {
  const particle = smokeParticles[smokeIndex];
  smokeIndex = (smokeIndex + 1) % smokeParticles.length;
  particle.age = 0;
  particle.lifetime = 1.15 + Math.random() * 0.55;
  particle.mesh.visible = true;
  particle.mesh.position.set(x, car.position.y + 0.45, z);
  particle.mesh.scale.setScalar(0.65 + Math.random() * 0.3);
  particle.material.opacity = 0.38;
  particle.velocity.set(
    -direction.x * 0.12 + (Math.random() - 0.5) * 1.3,
    0.8 + Math.random() * 0.7,
    -direction.z * 0.12 + (Math.random() - 0.5) * 1.3,
  );
}

function spawnBoostExhaust(side) {
  const speed = state.flightMode ? state.flightSpeed : Math.abs(state.speed);
  boostExhaustPosition.set(
    state.flightMode ? side * 2.25 : side * 0.58,
    state.flightMode ? 0.66 : 0.48,
    state.flightMode ? 1.92 : 2.72,
  );
  boostExhaustPosition
    .applyQuaternion(car.quaternion)
    .add(car.position);
  boostExhaustDirection
    .set(0, 0, 1)
    .applyQuaternion(car.quaternion)
    .normalize();

  const smoke = smokeParticles[smokeIndex];
  smokeIndex = (smokeIndex + 1) % smokeParticles.length;
  smoke.age = 0;
  smoke.lifetime = 0.9 + Math.random() * 0.65;
  smoke.mesh.visible = true;
  smoke.mesh.position
    .copy(boostExhaustPosition)
    .addScaledVector(boostExhaustDirection, 0.35);
  smoke.mesh.scale.setScalar(0.48 + Math.random() * 0.28);
  smoke.material.opacity = 0.56;
  boostExhaustVelocity
    .copy(boostExhaustDirection)
    .multiplyScalar(7 + Math.min(speed, 1200) * 0.025)
    .add(
      new THREE.Vector3(
        (Math.random() - 0.5) * 1.5,
        Math.random() * 1.2,
        (Math.random() - 0.5) * 1.5,
      ),
    );
  smoke.velocity.copy(boostExhaustVelocity);

  const fire = boostFireParticles[boostFireIndex];
  boostFireIndex = (boostFireIndex + 1) % boostFireParticles.length;
  fire.age = 0;
  fire.lifetime = 0.3 + Math.random() * 0.22;
  fire.length = 1.25 + Math.random() * 0.9;
  fire.flame.visible = true;
  fire.core.visible = true;
  fire.flame.position
    .copy(boostExhaustPosition)
    .addScaledVector(boostExhaustDirection, 0.32);
  fire.core.position.copy(fire.flame.position);
  fire.flame.quaternion
    .copy(car.quaternion)
    .multiply(boostFireOrientation);
  fire.core.quaternion.copy(fire.flame.quaternion);
  fire.flame.scale.set(0.68, fire.length, 0.68);
  fire.core.scale.set(0.32, fire.length * 0.72, 0.32);
  fire.flame.material.opacity = 0.94;
  fire.core.material.opacity = 1;
  fire.velocity
    .copy(boostExhaustDirection)
    .multiplyScalar(12 + Math.min(speed, 1200) * 0.04)
    .add(
      new THREE.Vector3(
        (Math.random() - 0.5) * 2.2,
        (Math.random() - 0.5) * 2.2,
        (Math.random() - 0.5) * 2.2,
      ),
    );
}

function updateSmoke(delta) {
  for (const particle of smokeParticles) {
    if (!particle.mesh.visible) continue;
    particle.age += delta;
    if (particle.age >= particle.lifetime) {
      particle.mesh.visible = false;
      continue;
    }
    particle.mesh.position.addScaledVector(particle.velocity, delta);
    particle.mesh.scale.setScalar(0.65 + particle.age * 2.15);
    particle.material.opacity = 0.38 * (1 - particle.age / particle.lifetime);
  }
}

function updateBoostFireParticles(delta) {
  for (const particle of boostFireParticles) {
    if (!particle.flame.visible) continue;
    particle.age += delta;
    if (particle.age >= particle.lifetime) {
      particle.flame.visible = false;
      particle.core.visible = false;
      continue;
    }
    const fade = 1 - particle.age / particle.lifetime;
    particle.flame.position.addScaledVector(particle.velocity, delta);
    particle.core.position.copy(particle.flame.position);
    particle.flame.scale.y = particle.length * fade;
    particle.core.scale.y = particle.length * 0.72 * fade;
    particle.flame.material.opacity = fade * 0.94;
    particle.core.material.opacity = fade;
  }
}

function spawnBoostTrail(side) {
  const trail = boostTrails[boostTrailIndex];
  boostTrailIndex = (boostTrailIndex + 1) % boostTrails.length;
  const speed = state.flightMode ? state.flightSpeed : Math.abs(state.speed);
  const length = 2.4 + Math.min(
    speed * 2.25,
    MAX_DISPLAY_SPEED_MPH,
  ) * 0.004;
  trail.age = 0;
  trail.lifetime = 0.28 + Math.random() * 0.16;
  trail.mesh.visible = true;
  if (state.flightMode) {
    boostRearDirection
      .set(0, 0, 1)
      .applyQuaternion(car.quaternion);
    boostSideDirection
      .set(1, 0, 0)
      .applyQuaternion(car.quaternion);
    trail.mesh.position
      .copy(car.position)
      .addScaledVector(boostRearDirection, 2.8 + length * 0.5)
      .addScaledVector(boostSideDirection, side * 2.25);
    trail.mesh.quaternion.copy(car.quaternion);
  } else {
    const rearX =
      Math.sin(state.yaw) * 2.55 + Math.cos(state.yaw) * side * 0.53;
    const rearZ =
      Math.cos(state.yaw) * 2.55 - Math.sin(state.yaw) * side * 0.53;
    const backX = Math.sin(state.yaw);
    const backZ = Math.cos(state.yaw);
    trail.mesh.position.set(
      car.position.x + rearX + backX * length * 0.5,
      car.position.y + 0.94,
      car.position.z + rearZ + backZ * length * 0.5,
    );
    trail.mesh.rotation.set(0, state.yaw, Math.sin(state.yaw) * 0.05, "YXZ");
  }
  trail.mesh.scale.set(1, 1, length);
  trail.material.opacity = 0.82;
  trail.velocity.set(
    (state.flightMode ? boostRearDirection.x : Math.sin(state.yaw)) *
      (8 + speed * 0.12),
    (state.flightMode ? boostRearDirection.y : 0) * (8 + speed * 0.12),
    (state.flightMode ? boostRearDirection.z : Math.cos(state.yaw)) *
      (8 + speed * 0.12),
  );
}

function updateBoostTrails(delta) {
  const speed = state.flightMode ? state.flightSpeed : Math.abs(state.speed);
  if (state.boosting && !state.falling && !state.crashed && speed > 15) {
    boostTrailTimer -= delta;
    while (boostTrailTimer <= 0) {
      spawnBoostTrail(-1);
      spawnBoostExhaust(-1);
      spawnBoostTrail(1);
      spawnBoostExhaust(1);
      boostTrailTimer += 0.025;
    }
  } else {
    boostTrailTimer = 0;
  }

  for (const trail of boostTrails) {
    if (!trail.mesh.visible) continue;
    trail.age += delta;
    if (trail.age >= trail.lifetime) {
      trail.mesh.visible = false;
      continue;
    }
    trail.mesh.position.addScaledVector(trail.velocity, delta);
    const fade = 1 - trail.age / trail.lifetime;
    trail.material.opacity = fade * 0.82;
  }
}

function spawnShockwave() {
  const shockwave = shockwaves[shockwaveIndex];
  shockwaveIndex = (shockwaveIndex + 1) % shockwaves.length;
  shockwave.age = 0;
  shockwave.mesh.visible = true;
  shockwave.mesh.position.set(
    car.position.x,
    car.position.y + 1,
    car.position.z,
  );
  shockwave.mesh.rotation.set(0, state.yaw, 0);
  shockwave.mesh.scale.setScalar(0.45);
  shockwave.material.opacity = 0.82;
}

function updateShockwaves(delta) {
  for (const shockwave of shockwaves) {
    if (!shockwave.mesh.visible) continue;
    shockwave.age += delta;
    const progress = shockwave.age / shockwave.lifetime;
    if (progress >= 1) {
      shockwave.mesh.visible = false;
      continue;
    }
    shockwave.mesh.scale.setScalar(0.45 + progress * 8);
    shockwave.material.opacity = 0.82 * (1 - progress) ** 1.6;
  }
}

function updateSpeedBlur(delta) {
  const mph =
    (state.flightMode ? state.flightSpeed : Math.abs(state.speed)) * 2.25;
  const progress = THREE.MathUtils.clamp(
    (mph - SHOCKWAVE_START_MPH) /
      (MAX_DISPLAY_SPEED_MPH - SHOCKWAVE_START_MPH),
    0,
    1,
  );
  const visible = state.started &&
    mph >= SHOCKWAVE_START_MPH &&
    !state.falling &&
    !state.crashed;
  const wingtipSpeedLinesVisible =
    state.flightMode && !state.flightLanding && mph >= SHOCKWAVE_START_MPH;
  const wingtipLineLength = 28 + progress * 92;
  for (const streak of wingtipStreaks) {
    streak.glow.visible = wingtipSpeedLinesVisible;
    streak.core.visible = wingtipSpeedLinesVisible;
    streak.glow.scale.z = wingtipLineLength;
    streak.core.scale.z = wingtipLineLength;
    streak.glow.material.opacity = 0.18 + progress * 0.16;
    streak.core.material.opacity = 0.76 + progress * 0.2;
  }
  if (mph < SHOCKWAVE_START_MPH) {
    state.lastShockwaveGear = 0;
  }
  if (
    visible &&
    (state.lastShockwaveGear === 0 || state.gear > state.lastShockwaveGear)
  ) {
    spawnShockwave();
    state.lastShockwaveGear = state.gear;
  }
  updateShockwaves(delta);

  const blurVisible = visible && !state.flightMode;
  const opacity = blurVisible ? 0.2 + progress * 0.34 : 0;
  speedBlurGhost.visible = blurVisible;
  if (!blurVisible) return;
  const backX = Math.sin(state.yaw);
  const backZ = Math.cos(state.yaw);
  const blurDistance = 2.2 * (1 + progress * 2.5);
  speedBlurGhost.position.set(
    car.position.x + backX * blurDistance,
    car.position.y,
    car.position.z + backZ * blurDistance,
  );
  speedBlurGhost.rotation.copy(car.rotation);
  speedBlurGhost.rotation.z += shell.rotation.z;
  speedBlurGhost.scale.set(1, 1, 1 + progress * 0.4);
  for (const { material, baseOpacity } of speedBlurMaterials) {
    material.opacity = baseOpacity * opacity;
  }
}

function updateBackfireEffects(delta) {
  state.backfireTimer = Math.max(0, state.backfireTimer - delta);
  const fade = state.backfireTimer / 0.18;
  const boosting =
    !state.flightMode && state.boosting && Math.abs(state.speed) > 15;
  state.boostFlameStrength = THREE.MathUtils.damp(
    state.boostFlameStrength,
    boosting ? 1 : 0,
    boosting ? 5.5 : 3.2,
    delta,
  );
  for (const effect of exhaustEffects) {
    const flameStrength = Math.max(fade, state.boostFlameStrength * 0.96);
    const active = flameStrength > 0;
    effect.flame.visible = active;
    effect.flameCore.visible = active;
    if (!active) {
      effect.groundFlash.intensity = 0;
      continue;
    }

    const flicker =
      0.94 + Math.sin(performance.now() * 0.012 + effect.side) * 0.06;
    effect.flame.material.opacity = flameStrength * flicker;
    effect.flameCore.material.opacity = flameStrength * 0.96;
    effect.flame.scale.set(
      0.72 + flameStrength * 0.9,
      0.62 + flameStrength * 2.2,
      0.72 + flameStrength * 0.9,
    );
    effect.flameCore.scale.set(
      0.36 + flameStrength * 0.45,
      0.46 + flameStrength * 1.1,
      0.36 + flameStrength * 0.45,
    );
    effect.groundFlash.intensity = flameStrength * 26 * flicker;
  }
}

function triggerBackfire() {
  state.backfireTimer = 0.18;
  audioSystem?.backfire();
}

function updateVehicleTransform(delta) {
  state.flightBlend = THREE.MathUtils.damp(
    state.flightBlend,
    state.flightMode ? 1 : 0,
    state.flightMode ? 2.8 : 3.2,
    delta,
  );
  shell.scale.setScalar(Math.max(0.001, 1 - state.flightBlend));
  airplane.visible = state.flightBlend > 0.001;
  airplane.scale.setScalar(Math.max(0.001, state.flightBlend));
  airplane.position.y = state.flightBlend * 0.18;
  updateJetEffects();
}

function updateJetEffects() {
  const active = state.flightMode || state.flightBlend > 0.72;
  const boostAmount = state.flightMode && state.boosting ? 1 : 0;
  const flicker = 0.88 + Math.sin(performance.now() * 0.042) * 0.12;
  for (const { flame, core, glow } of jetFlames) {
    flame.visible = active;
    core.visible = active;
    const flameLength = (0.78 + boostAmount * 2.3) * flicker;
    const coreLength = (0.82 + boostAmount * 1.65) * flicker;
    flame.scale.set(
      0.8 + boostAmount * 0.85,
      flameLength,
      0.8 + boostAmount * 0.85,
    );
    core.scale.set(
      0.72 + boostAmount * 0.44,
      coreLength,
      0.72 + boostAmount * 0.44,
    );
    flame.position.z = 1.74 + (1.7 * flameLength) / 2;
    core.position.z = 1.74 + (1.25 * coreLength) / 2;
    flame.material.opacity = active ? 0.78 + boostAmount * 0.2 : 0;
    core.material.opacity = active ? 0.9 + boostAmount * 0.1 : 0;
    glow.intensity = active ? 2.4 + boostAmount * 18 : 0;
  }
}

function updateFlight(delta) {
  state.boostTimer = Math.max(0, state.boostTimer - delta);
  const accelerating = isPressed("w", "accelerate");
  const braking = isPressed("s", "brake");
  const pitchInput =
    Number(isPressed("arrowup", "climb")) -
    Number(isPressed("arrowdown", "dive"));
  const steering =
    Number(isPressed("a", "arrowleft", "left")) -
    Number(isPressed("d", "arrowright", "right"));
  const boost = isPressed("shift") || state.boostTimer > 0;
  if (boost && !state.wasBoosting) audioSystem?.boost();
  state.wasBoosting = boost;
  state.boosting = boost && state.flightSpeed > 15;

  state.flightSpeed +=
    (Number(accelerating) * 12 +
      Number(boost) * 24 -
      Number(braking || state.flightLanding) *
        (state.flightLanding ? 7 : 22)) *
    delta;
  if (!accelerating && !boost && !braking && !state.flightLanding) {
    state.flightSpeed = THREE.MathUtils.damp(
      state.flightSpeed,
      72,
      0.6,
      delta,
    );
  }
  state.flightSpeed = THREE.MathUtils.clamp(
    state.flightSpeed,
    0,
    MAX_FLIGHT_SPEED,
  );

  state.flightPitch = THREE.MathUtils.damp(
    state.flightPitch,
    state.flightLanding ? 0 : pitchInput * 1.52,
    pitchInput ? 2.4 : 1.15,
    delta,
  );
  state.flightRoll = THREE.MathUtils.damp(
    state.flightRoll,
    state.flightLanding ? 0 : steering * 0.82,
    2.8,
    delta,
  );
  state.yaw +=
    Math.sin(state.flightRoll) *
    THREE.MathUtils.clamp(state.flightSpeed / 48, 0, 2.1) *
    delta;
  car.rotation.set(state.flightPitch, state.yaw, state.flightRoll, "YXZ");
  flightForward.set(0, 0, -1).applyQuaternion(car.quaternion);
  car.position.addScaledVector(
    flightForward,
    state.flightSpeed * delta,
  );

  const lift = Math.min(
    18,
    state.flightSpeed * state.flightSpeed * 0.00292,
  );
  state.flightVerticalVelocity += (lift - 9.81) * delta;
  const groundHeight = groundHeightAt(car.position.x, car.position.z);
  state.flightTargetAltitude = Math.max(
    state.flightTargetAltitude,
    groundHeight + 30,
  );
  if (state.flightLanding) {
    state.flightVerticalVelocity = THREE.MathUtils.damp(
      state.flightVerticalVelocity,
      -5.5,
      1.25,
      delta,
    );
  } else {
    const altitudeError = state.flightTargetAltitude - car.position.y;
    const targetVerticalSpeed = THREE.MathUtils.clamp(
      altitudeError * 0.8,
      -8,
      8,
    );
    state.flightVerticalVelocity = THREE.MathUtils.damp(
      state.flightVerticalVelocity,
      targetVerticalSpeed,
      8,
      delta,
    );
  }
  car.position.y +=
    (flightForward.y * state.flightSpeed + state.flightVerticalVelocity) *
    delta;

  car.position.x = THREE.MathUtils.clamp(
    car.position.x,
    -worldHalfWidth + 3,
    worldHalfWidth - 3,
  );
  car.position.z = THREE.MathUtils.clamp(
    car.position.z,
    southBoundary + 4,
    northBoundary - 4,
  );
  if (car.position.y <= groundHeight + 1.55) {
    if (state.flightLanding) {
      car.position.y = groundHeight + 0.04;
      state.flightMode = false;
      state.flightLanding = false;
      state.flightPitch = 0;
      state.flightRoll = 0;
      state.flightVerticalVelocity = 0;
      state.flightSpeed = 0;
      state.speed = 0;
      state.gear = 0;
      state.lastShockwaveGear = 0;
      state.yaw = car.rotation.y;
      car.rotation.set(0, state.yaw, 0);
      showMessage("Landed. Press F to take off again.");
      playTransformFlash();
    } else {
      car.position.y = groundHeight + 1.55;
      state.flightVerticalVelocity = Math.max(
        0,
        state.flightVerticalVelocity,
      );
    }
  }

  const speedMph = Math.round(
    Math.min(state.flightSpeed * 2.25, MAX_FLIGHT_SPEED_MPH),
  );
  state.gear = Math.min(
    GEARS,
    Math.max(0, Math.ceil(speedMph / MPH_PER_GEAR)),
  );
  speedDisplay.textContent = String(speedMph).padStart(3, "0");
  gearDisplay.textContent = "AIR";
  const gearProgress =
    state.gear > 0
      ? (speedMph - (state.gear - 1) * MPH_PER_GEAR) / MPH_PER_GEAR
      : 0;
  audioSystem?.update(
    state.flightSpeed,
    accelerating,
    boost,
    false,
    gearProgress,
    0,
  );
  state.distance += state.flightSpeed * delta;
  updateChaseCamera(
    delta,
    THREE.MathUtils.clamp(state.flightSpeed / 18, 0, 1),
  );
  districtDisplay.textContent =
    car.position.z < -1350 && Math.abs(car.position.x) < 300
      ? "THE DAM"
      : car.position.z < -800
        ? "MOUNTAIN PASS"
        : car.position.z < -320 && car.position.x > 40
          ? "SUNSET BEACH"
          : car.position.z < -320 && car.position.x < -250
            ? "WEST BEACH"
            : "NEON COAST";
}

function updateDriving(delta) {
  if (!state.started) return;
  if (state.speedRunComplete) return;
  if (state.flightMode) {
    updateFlight(delta);
    return;
  }
  if (state.falling) {
    updateFalling(delta);
    updateChaseCamera(delta, Math.min(Math.abs(state.speed) / 18, 1));
    audioSystem?.update(0, false, false, false);
    return;
  }
  if (state.crashed) {
    updateChaseCamera(delta, 0);
    return;
  }
  highwayRebaseOffset = 0;
  const frameStartX = car.position.x;
  if (state.speedRunActive) {
    car.position.z = state.speedRunLaneZ;
    state.yaw = HIGHWAY_HEADING_YAW;
    state.lateralSpeed = 0;
  }
  const onInfiniteHighway = updateInfiniteHighway();
  const accelerating =
    state.speedRunActive || isPressed("w", "arrowup", "accelerate");
  const braking =
    !state.speedRunActive && isPressed("s", "arrowdown", "brake");
  const steering = state.speedRunActive
    ? 0
    : Number(isPressed("a", "arrowleft", "left")) -
      Number(isPressed("d", "arrowright", "right"));
  const handbrake = !state.speedRunActive && isPressed(" ", "space");
  const speedBeforeThrottle = state.speed;
  state.boostTimer = Math.max(0, state.boostTimer - delta);
  const boost =
    state.speedRunActive || isPressed("shift") || state.boostTimer > 0;
  const maxSpeed =
    (onInfiniteHighway ? MAX_CAR_SPEED_MPH : MAX_REGULAR_ROAD_SPEED_MPH) /
    2.25;
  state.boosting = boost && Math.abs(state.speed) > 15;
  if (boost && !state.wasBoosting) audioSystem?.boost();
  state.wasBoosting = boost;

  if (accelerating) {
    const speedFraction = Math.min(Math.max(state.speed, 0) / maxSpeed, 1);
    state.speed +=
      13.8 * (1 - speedFraction * 0.22) * (boost ? 1.16 : 1) * delta;
  } else if (braking) {
    state.speed -= (state.speed > 1 ? 46 : 17) * delta;
  } else {
    state.speed *= Math.exp(-0.54 * delta);
  }

  if (state.speedRunActive) {
    state.speed = MAX_CAR_SPEED;
  } else if (!onInfiniteHighway && state.speed > maxSpeed) {
    state.speed = THREE.MathUtils.damp(state.speed, maxSpeed, 1.6, delta);
  } else {
    state.speed = THREE.MathUtils.clamp(state.speed, -16, maxSpeed);
  }
  if (handbrake) state.speed *= Math.exp(-0.32 * delta);
  const decelerating =
    !accelerating &&
    speedBeforeThrottle > 8 &&
    state.speed > 5 &&
    state.speed < speedBeforeThrottle - 0.035;
  if (decelerating && !state.wasDecelerating) {
    state.backfireQuickPops = 2;
    state.backfireQuickTimer = 0;
    state.backfireLongTimer = 1.15;
    state.backfireLongPlayed = false;
  }
  if (decelerating) {
    state.backfireQuickTimer -= delta;
    state.backfireLongTimer -= delta;
    if (state.backfireQuickPops > 0 && state.backfireQuickTimer <= 0) {
      triggerBackfire();
      state.backfireQuickPops -= 1;
      state.backfireQuickTimer = 0.16;
    } else if (
      state.backfireQuickPops === 0 &&
      !state.backfireLongPlayed &&
      state.backfireLongTimer <= 0
    ) {
      triggerBackfire();
      state.backfireLongPlayed = true;
    }
  } else {
    state.backfireQuickPops = 0;
    state.backfireQuickTimer = 0;
    state.backfireLongTimer = 0;
    state.backfireLongPlayed = false;
  }
  if (accelerating) state.backfireTimer = 0;
  state.wasDecelerating = decelerating;

  const speedRatio = Math.min(Math.abs(state.speed) / 18, 1);
  state.drift = THREE.MathUtils.damp(
    state.drift,
    handbrake && speedRatio > 0.25 ? 1 : 0,
    3.2,
    delta,
  );
  if (state.drift > 0.25 && !state.wasDrifting) audioSystem?.driftStart();
  state.wasDrifting = state.drift > 0.25;
  if (onInfiniteHighway && state.speed > 0) {
    if (steering !== 0) {
      state.yaw += steering * speedRatio * delta * (handbrake ? 1.35 : 1.1);
      const headingOffset = Math.atan2(
        Math.sin(state.yaw - HIGHWAY_HEADING_YAW),
        Math.cos(state.yaw - HIGHWAY_HEADING_YAW),
      );
      state.yaw =
        HIGHWAY_HEADING_YAW + THREE.MathUtils.clamp(headingOffset, -0.95, 0.95);
    } else {
      const headingOffset = Math.atan2(
        Math.sin(state.yaw - HIGHWAY_HEADING_YAW),
        Math.cos(state.yaw - HIGHWAY_HEADING_YAW),
      );
      state.yaw -= headingOffset * (1 - Math.exp(-7 * delta));
    }
  } else if (Math.abs(state.speed) > 0.6) {
    state.yaw +=
      steering *
      speedRatio *
      delta *
      (handbrake ? 2.05 : 1.65) *
      Math.sign(state.speed);
  }
  if (Math.abs(state.speed) > 1) {
    state.lateralSpeed +=
      -steering *
      speedRatio *
      (onInfiniteHighway ? (handbrake ? 18 : 8) : handbrake ? 58 : 24) *
      delta *
      Math.sign(state.speed);
  }
  for (const wheel of wheels) {
    wheel.group.rotation.x -= (state.speed * delta) / 0.47;
    wheel.group.rotation.y = wheel.front ? steering * 0.42 : 0;
  }
  state.lateralSpeed *= Math.exp(-(handbrake ? 0.8 : 3.2) * delta);
  state.lateralSpeed = THREE.MathUtils.clamp(state.lateralSpeed, -30, 30);

  const previousX = car.position.x;
  const previousZ = car.position.z;
  const previousTrack = nearestTrackPoint(previousX, previousZ);
  const previousGroundHeight = groundHeightAt(previousX, previousZ);
  const carWasAboveGround = car.position.y > previousGroundHeight + 2;
  const wasOnElevatedRoad =
    carWasAboveGround &&
    previousTrack.distance < roadWidth / 2 + 20 &&
    previousTrack.point.y > previousGroundHeight + 2;
  const forwardX = -Math.sin(state.yaw);
  const forwardZ = -Math.cos(state.yaw);
  const rightX = Math.cos(state.yaw);
  const rightZ = -Math.sin(state.yaw);
  const velocityX = forwardX * state.speed + rightX * state.lateralSpeed;
  const velocityZ = forwardZ * state.speed + rightZ * state.lateralSpeed;
  car.position.x += velocityX * delta;
  car.position.z += velocityZ * delta;
  if (state.highwayMode || car.position.x >= HIGHWAY_START_X) {
    const laneOffset = car.position.z - HIGHWAY_CENTER_Z;
    if (Math.abs(laneOffset) > HIGHWAY_LANE_LIMIT) {
      car.position.z =
        HIGHWAY_CENTER_Z + Math.sign(laneOffset) * HIGHWAY_LANE_LIMIT;
      state.lateralSpeed = 0;
    }
  }
  const onInfiniteHighwayAfterMove = updateInfiniteHighway();
  const groundHeight = groundHeightAt(car.position.x, car.position.z);
  const nearestTrack = nearestTrackPoint(car.position.x, car.position.z);
  const roadHeight = nearestTrack.point.y;
  const speedMph = Math.abs(state.speed) * 2.25;
  const followingGroundRamp =
    previousTrack.distance < roadWidth / 2 + 1.5 &&
    previousTrack.point.y <= previousGroundHeight + 2 &&
    roadHeight - previousTrack.point.y < 5 &&
    Math.abs(car.position.y - previousTrack.point.y) < 3;
  const roadHeightMatchesCar =
    roadHeight <= groundHeight + 2 ||
    followingGroundRamp ||
    ((car.position.y > groundHeight + 2 || wasOnElevatedRoad) &&
      Math.abs(car.position.y - roadHeight) < 28);
  const onRoad = onInfiniteHighwayAfterMove ||
    (nearestTrack.distance < roadWidth / 2 + 1.5 && roadHeightMatchesCar);
  const leftElevatedRoad =
    !onRoad &&
    car.position.y > groundHeight + 2 &&
    roadHeight > groundHeight + 2 &&
    (nearestTrack.distance < roadWidth / 2 + 16 || wasOnElevatedRoad);

  if (leftElevatedRoad) {
    startFall(velocityX, velocityZ);
    updateChaseCamera(delta, speedRatio);
    audioSystem?.update(0, false, false, false);
    return;
  }

  const targetHeight = onInfiniteHighwayAfterMove
    ? highwayHeightAt(car.position.x) + 0.22
    : onRoad
      ? roadHeight
      : groundHeight;
  if (
    !onInfiniteHighwayAfterMove &&
    collides(car.position.x, car.position.z, targetHeight + 0.04)
  ) {
    car.position.x = previousX;
    car.position.z = previousZ;
    state.speed *= -0.16;
    state.lateralSpeed *= -0.2;
    showMessage("Easy there — watch the edge of the road.");
  }
  if (!onRoad) {
    state.lateralSpeed *= Math.exp(-1.6 * delta);
  }

  for (const pad of boostPads) {
    pad.cooldown = Math.max(0, pad.cooldown - delta);
    if (
      pad.cooldown === 0 &&
      Math.hypot(car.position.x - pad.x, car.position.z - pad.z) < 8
    ) {
      state.boostTimer = 2.2;
      state.speed = Math.min(maxSpeed, state.speed + 14);
      pad.cooldown = 7;
      audioSystem?.boost();
      showMessage("BOOST!");
    }
  }

  state.shiftTimer = Math.max(0, state.shiftTimer - delta);
  const nextGear = speedMph < 0.5
    ? 0
    : Math.min(GEARS, Math.max(1, Math.ceil(speedMph / MPH_PER_GEAR)));
  if (nextGear !== state.gear) {
    if (nextGear > state.gear && state.gear > 0 && accelerating) {
      state.shiftTimer = 0.24;
      audioSystem?.shift();
    }
    state.gear = nextGear;
  }
  const gearProgress = state.gear > 0
    ? THREE.MathUtils.clamp(
        (speedMph - (state.gear - 1) * MPH_PER_GEAR) / MPH_PER_GEAR,
        0,
        1,
      )
    : 0;

  car.position.y = onRoad
    ? targetHeight + (onInfiniteHighwayAfterMove ? 0 : 0.04)
    : THREE.MathUtils.damp(car.position.y, targetHeight + 0.04, 14, delta);
  audioSystem?.update(
    state.speed,
    accelerating,
    boost,
    state.drift > 0.2,
    gearProgress,
    state.shiftTimer / 0.24,
  );

  state.distance += Math.hypot(
    car.position.x - frameStartX - highwayRebaseOffset,
    car.position.z - previousZ,
  );
  const tangent = onRoad ? nearestTrack.tangent : null;
  const roadPitch = onInfiniteHighwayAfterMove
    ? car.position.x < HIGHWAY_RAMP_END_X
      ? Math.atan(HIGHWAY_RAMP_SLOPE)
      : 0
    : tangent
      ? Math.atan2(tangent.y, Math.hypot(tangent.x, tangent.z)) *
        (state.speed < -0.5 ? -1 : 1)
      : 0;
  state.pitch = THREE.MathUtils.damp(state.pitch, roadPitch, 7, delta);
  state.bodyPitch = THREE.MathUtils.damp(
    state.bodyPitch,
    accelerating ? 0.055 : braking ? -0.075 : 0,
    4.5,
    delta,
  );
  state.cameraBank = THREE.MathUtils.damp(
    state.cameraBank,
    -steering * (0.012 + speedRatio * 0.026 + state.drift * 0.025) -
      state.lateralSpeed * 0.0008,
    4,
    delta,
  );
  car.rotation.set(state.pitch, state.yaw, 0, "YXZ");
  shell.rotation.z = THREE.MathUtils.damp(
    shell.rotation.z,
    -steering * (0.07 + speedRatio * 0.09 + state.drift * 0.18),
    5.5,
    delta,
  );
  shell.rotation.x = state.bodyPitch;
  shell.position.y = 0;
  if (handbrake && steering !== 0 && Math.abs(state.speed) > 8) {
    smokeTimer -= delta;
    while (smokeTimer <= 0) {
      for (const side of [-1, 1]) {
        const rearX =
          car.position.x +
          Math.sin(state.yaw) * 1.475 +
          Math.cos(state.yaw) * side * 0.87;
        const rearZ =
          car.position.z +
          Math.cos(state.yaw) * 1.475 -
          Math.sin(state.yaw) * side * 0.87;
        spawnSmoke(rearX, rearZ, { x: velocityX, z: velocityZ });
      }
      smokeTimer += 0.075;
    }
  } else {
    smokeTimer = 0;
  }

  if (!state.speedRunActive) {
    updateChaseCamera(delta, speedRatio);
  }
  if (
    onInfiniteHighwayAfterMove &&
    speedMph >= MAX_CAR_SPEED_MPH - 0.01 &&
    !state.speedRunActive
  ) {
    startSpeedRunCutscene();
  }
  const mph = Math.round(
    Math.min(
      Math.abs(state.speed) * 2.25,
      MAX_DISPLAY_SPEED_MPH,
    ),
  );
  speedDisplay.textContent = String(mph).padStart(3, "0");
  gearDisplay.textContent =
    state.speed < -0.5
      ? "R"
      : state.gear > 0
        ? String(state.gear)
        : "P";

  districtDisplay.textContent = state.highwayMode
    ? "INFINITE SPEEDWAY"
    : car.position.z < -1350 && Math.abs(car.position.x) < 300
      ? "THE DAM"
      : car.position.z < -800
        ? "MOUNTAIN PASS"
        : car.position.z < -320 && car.position.x > 40
          ? "SUNSET BEACH"
          : car.position.z < -320 && car.position.x < -250
            ? "WEST BEACH"
            : "NEON COAST";
}

let previousTime = 0;
function frame(time) {
  const delta = Math.min((time - previousTime) / 1000 || 0, 0.05);
  previousTime = time;
  updateDriving(delta);
  updateSpeedRunCutscene(delta);
  updateVehicleTransform(delta);
  updateSpeedBlur(delta);
  if (state.started) updateTraffic(route, delta);
  updatePedestrians(delta);
  updateBeachWaves(delta);
  updateBoostTrails(delta);
  updateBoostFireParticles(delta);
  updateBackfireEffects(delta);
  updateDayCycle(delta, time);
  updateSmoke(delta);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

function resize() {
  const bounds = canvas.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  camera.aspect = bounds.width / bounds.height;
  camera.updateProjectionMatrix();
  renderer.setSize(bounds.width, bounds.height, false);
}

startButton.addEventListener("click", () => {
  state.started = true;
  audioSystem = createAudioSystem();
  overlay.hidden = true;
  canvas.focus();
  if (document.fullscreenEnabled && !document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => {
      showMessage("Fullscreen unavailable — playing in the browser window.");
    });
  }
});

lightsButton.addEventListener("click", () => {
  state.manualLights = true;
  setHeadlights(!state.lightsOn);
});
setHeadlights(false);

canvas.addEventListener("pointerdown", (event) => {
  if (!state.started || state.lookDragging || event.button !== 0) return;
  event.preventDefault();
  state.lookDragging = true;
  state.lookPointerId = event.pointerId;
  state.pointerX = event.clientX;
  state.pointerY = event.clientY;
  canvas.classList.add("is-looking");
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener("pointermove", (event) => {
  if (!state.lookDragging || event.pointerId !== state.lookPointerId) return;
  state.lookYaw -= (event.clientX - state.pointerX) * 0.008;
  state.lookPitch = THREE.MathUtils.clamp(
    state.lookPitch - (event.clientY - state.pointerY) * 0.006,
    -0.05,
    1.05,
  );
  state.pointerX = event.clientX;
  state.pointerY = event.clientY;
});
function stopFreeLook(event) {
  if (event && event.pointerId !== state.lookPointerId) return;
  state.lookDragging = false;
  state.lookPointerId = null;
  state.lookYaw = 0;
  state.lookPitch = 0.38;
  canvas.classList.remove("is-looking");
}
canvas.addEventListener("pointerup", stopFreeLook);
canvas.addEventListener("pointercancel", stopFreeLook);
canvas.addEventListener("lostpointercapture", stopFreeLook);

document.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
    event.preventDefault();
  }
  if (key === "l" && !event.repeat) {
    state.manualLights = true;
    setHeadlights(!state.lightsOn);
  }
  if (key === "f" && !event.repeat) toggleFlightMode();
  if (key === "r" && !event.repeat && state.crashed) recoverCar();
  keys.add(key);
});
document.addEventListener("keyup", (event) =>
  keys.delete(event.key.toLowerCase()),
);
window.addEventListener("blur", () => {
  keys.clear();
  touchControls.clear();
  stopFreeLook();
});

for (const button of document.querySelectorAll("[data-control]")) {
  const control = button.dataset.control;
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    if (control === "flight-toggle") {
      toggleFlightMode();
      return;
    }
    touchControls.add(control);
    button.setPointerCapture(event.pointerId);
  });
  for (const eventName of [
    "pointerup",
    "pointercancel",
    "lostpointercapture",
  ]) {
    button.addEventListener(eventName, () => touchControls.delete(control));
  }
}

window.addEventListener("resize", resize);
document.addEventListener("fullscreenchange", resize);
resize();
requestAnimationFrame(frame);
