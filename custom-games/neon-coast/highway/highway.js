import * as THREE from "three";

const canvas = document.querySelector("#highway-view");
const screen = document.querySelector("#start-screen");
const garage = document.querySelector("#garage");
const driveButton = document.querySelector("#drive-button");
const bankDisplay = document.querySelector("#bank");
const speedDisplay = document.querySelector("#speed");
const distanceDisplay = document.querySelector("#distance");
const earningsDisplay = document.querySelector("#earnings");
const nitroLabel = document.querySelector("#nitro-label");
const nitroFill = document.querySelector("#nitro-fill");
const toast = document.querySelector("#toast");
const crashFlash = document.querySelector("#crash-flash");
const cameraToggle = document.querySelector("#camera-toggle");
const stanceToggle = document.querySelector("#stance-toggle");

const CARS = [
  { id: "starter", name: "Coastline GT", style: "muscle", cost: 0, color: "#f04d69", topSpeed: 155, handling: 1, shape: 1 },
  { id: "viper", name: "Viper S", style: "coupe", cost: 500, color: "#f0bf55", topSpeed: 181, handling: 1.12, shape: 0.92 },
  { id: "specter", name: "Specter EV", style: "electric", cost: 1300, color: "#66e7ed", topSpeed: 208, handling: 1.22, shape: 0.88 },
  { id: "apex", name: "Apex One", style: "hypercar", cost: 2800, color: "#b88aff", topSpeed: 238, handling: 1.32, shape: 0.84 },
  { id: "titan", name: "Titan X SUV", style: "suv", cost: 1100, color: "#64ae86", topSpeed: 172, handling: 0.98, shape: 1.02 },
  { id: "solstice", name: "Solstice Roadster", style: "roadster", cost: 1900, color: "#f08d57", topSpeed: 198, handling: 1.25, shape: 0.9 },
  { id: "rally", name: "Sandstorm R", style: "rally", cost: 2400, color: "#e5dc91", topSpeed: 190, handling: 1.38, shape: 0.96 },
  { id: "pickup", name: "Breakwater 4x4", style: "pickup", cost: 1700, color: "#6d96c9", topSpeed: 165, handling: 0.94, shape: 1.04 },
  { id: "touring", name: "Longshore Touring", style: "wagon", cost: 2250, color: "#cf728d", topSpeed: 184, handling: 1.08, shape: 0.98 },
];
const UPGRADES = [
  { id: "engine", name: "Engine tune", description: "+10 MPH top speed", costs: [350, 750, 1450] },
  { id: "tires", name: "Track tires", description: "Sharper steering response", costs: [300, 650, 1200] },
  { id: "brakes", name: "Race brakes", description: "Brake harder and sooner", costs: [250, 550, 950] },
  { id: "nitro", name: "Nitro system", description: "Hold Space for a speed burst", costs: [450, 850, 1350] },
  { id: "armor", name: "Impact shield", description: "Survive one extra crash per level", costs: [700, 1400] },
];
const ATTACHMENTS = [
  { id: "spoiler", name: "Aero spoiler", description: "Track-ready rear wing", cost: 260 },
  { id: "bullbar", name: "Front bullbar", description: "Brushed alloy bumper guard", cost: 340 },
  { id: "roof-lights", name: "Roof light bar", description: "Four high-output spot lamps", cost: 420 },
  { id: "underglow", name: "Neon underglow", description: "Animated cyan ground glow", cost: 300 },
  { id: "racing-stripes", name: "Coastline stripes", description: "Hand-painted twin stripes", cost: 180 },
  { id: "roof-rack", name: "Touring roof rack", description: "Low-profile cargo rails", cost: 220 },
];
const SAVE_KEY = "neon-coast-highway-garage-v1";
const LANES = [-4.2, 0, 4.2];
const ROAD_HALF_WIDTH = 6.7;

function emptyBuild() {
  return { engine: 0, tires: 0, brakes: 0, nitro: 0, armor: 0, attachments: [], ownedAttachments: [] };
}

function loadGarage() {
  const saved = localStorage.getItem(SAVE_KEY);
  if (!saved) return { bank: 0, owned: ["starter"], selected: "starter", builds: {} };
  const parsed = JSON.parse(saved);
  const validOwned = Array.isArray(parsed.owned)
    ? [...new Set(parsed.owned.filter((id) => CARS.some((car) => car.id === id)))]
    : [];
  const owned = validOwned.includes("starter") ? validOwned : ["starter", ...validOwned];
  const selected = owned.includes(parsed.selected) ? parsed.selected : "starter";
  const savedBuilds = parsed.builds && typeof parsed.builds === "object" ? parsed.builds : {};
  const builds = {};
  for (const car of CARS) {
    const savedBuild = savedBuilds[car.id] ?? {};
    const build = emptyBuild();
    for (const upgrade of UPGRADES) {
      const level = Number(savedBuild[upgrade.id]);
      build[upgrade.id] = Number.isInteger(level) ? THREE.MathUtils.clamp(level, 0, upgrade.costs.length) : 0;
    }
    build.attachments = Array.isArray(savedBuild.attachments)
      ? [...new Set(savedBuild.attachments.filter((id) => ATTACHMENTS.some((attachment) => attachment.id === id)))]
      : [];
    build.ownedAttachments = Array.isArray(savedBuild.ownedAttachments)
      ? [...new Set(savedBuild.ownedAttachments.filter((id) => ATTACHMENTS.some((attachment) => attachment.id === id)))]
      : [...build.attachments];
    builds[car.id] = build;
  }
  return {
    bank: Number.isFinite(parsed.bank) && parsed.bank >= 0 ? Math.floor(parsed.bank) : 0,
    owned,
    selected,
    builds,
  };
}

let profile;
try {
  profile = loadGarage();
} catch (error) {
  console.error("Could not load the Highway Weave garage save.", error);
  profile = { bank: 0, owned: ["starter"], selected: "starter", builds: {} };
}

function saveGarage() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(profile));
  } catch (error) {
    console.error("Could not save the Highway Weave garage.", error);
    showToast("GARAGE SAVE FAILED");
  }
}

const scene = new THREE.Scene();
scene.background = new THREE.Color("#101724");
scene.fog = new THREE.Fog("#101724", 85, 290);

const camera = new THREE.PerspectiveCamera(61, 1, 0.1, 420);
camera.position.set(0, 6.1, 12.5);
camera.lookAt(0, 1, -24);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

scene.add(new THREE.HemisphereLight("#c0e8f4", "#293445", 1.45));
const moonlight = new THREE.DirectionalLight("#b5d7ff", 1.75);
moonlight.position.set(-35, 48, 12);
moonlight.castShadow = true;
moonlight.shadow.mapSize.set(1024, 1024);
moonlight.shadow.camera.left = -35;
moonlight.shadow.camera.right = 35;
moonlight.shadow.camera.top = 40;
moonlight.shadow.camera.bottom = -20;
scene.add(moonlight);
const pinkFill = new THREE.PointLight("#fc4c82", 42, 40, 2);
pinkFill.position.set(-8, 4, 1);
scene.add(pinkFill);
const cyanFill = new THREE.PointLight("#43d9f0", 34, 40, 2);
cyanFill.position.set(8, 4, -15);
scene.add(cyanFill);

const sky = new THREE.Mesh(
  new THREE.SphereGeometry(380, 40, 24),
  new THREE.ShaderMaterial({
    vertexShader: `
      varying vec3 vDirection;
      void main() {
        vDirection = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDirection;

      float hash(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      void main() {
        vec3 direction = normalize(vDirection);
        float height = smoothstep(-0.14, 0.78, direction.y);
        vec3 color = mix(vec3(0.35, 0.13, 0.27), vec3(0.025, 0.055, 0.11), pow(height, 0.72));
        float horizonGlow = exp(-pow((direction.y - 0.015) / 0.11, 2.0));
        color += vec3(0.34, 0.095, 0.16) * horizonGlow;
        vec3 cell = floor(direction * 460.0);
        float star = step(0.9988, hash(cell)) * smoothstep(0.1, 0.42, direction.y);
        color += vec3(0.62, 0.82, 1.0) * star * 0.78;
        gl_FragColor = vec4(color, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
  }),
);
sky.frustumCulled = false;
sky.renderOrder = -1;
scene.add(sky);

const asphaltCanvas = document.createElement("canvas");
asphaltCanvas.width = 256;
asphaltCanvas.height = 256;
const asphaltContext = asphaltCanvas.getContext("2d");
asphaltContext.fillStyle = "#242b34";
asphaltContext.fillRect(0, 0, 256, 256);
for (let i = 0; i < 5200; i += 1) {
  const shade = Math.floor(55 + Math.random() * 45);
  asphaltContext.fillStyle = `rgba(${shade}, ${shade + 4}, ${shade + 9}, ${Math.random() * 0.2})`;
  asphaltContext.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1);
}
const asphaltTexture = new THREE.CanvasTexture(asphaltCanvas);
asphaltTexture.colorSpace = THREE.SRGBColorSpace;
asphaltTexture.wrapS = THREE.RepeatWrapping;
asphaltTexture.wrapT = THREE.RepeatWrapping;
asphaltTexture.repeat.set(3, 110);

const materials = {
  asphalt: new THREE.MeshStandardMaterial({ color: "#d3d5d8", map: asphaltTexture, roughness: 0.9 }),
  ground: new THREE.MeshStandardMaterial({ color: "#142631", roughness: 1 }),
  water: new THREE.MeshStandardMaterial({ color: "#123d50", emissive: "#092634", emissiveIntensity: 0.48, metalness: 0.28, roughness: 0.3 }),
  waterline: new THREE.MeshBasicMaterial({ color: "#57cfd0", transparent: true, opacity: 0.22 }),
  edge: new THREE.MeshStandardMaterial({ color: "#a7e8e7", emissive: "#286d76", emissiveIntensity: 0.6 }),
  stripe: new THREE.MeshStandardMaterial({ color: "#e8d8a6", emissive: "#9b7940", emissiveIntensity: 0.16 }),
  rail: new THREE.MeshStandardMaterial({ color: "#596d79", metalness: 0.72, roughness: 0.32 }),
  trunk: new THREE.MeshStandardMaterial({ color: "#503c3c", roughness: 0.95 }),
  leaves: new THREE.MeshStandardMaterial({ color: "#174941", roughness: 0.9 }),
  building: new THREE.MeshStandardMaterial({ color: "#263347", roughness: 0.86 }),
};

function addBox(parent, dimensions, material, position, options = {}) {
  const key = dimensions.map((dimension) => dimension.toFixed(3)).join(":");
  let geometry = boxGeometries.get(key);
  if (!geometry) {
    geometry = new THREE.BoxGeometry(...dimensions);
    boxGeometries.set(key, geometry);
  }
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.castShadow = options.castShadow ?? true;
  mesh.receiveShadow = options.receiveShadow ?? false;
  parent.add(mesh);
  return mesh;
}

const boxGeometries = new Map();

function addCylinder(parent, radiusTop, radiusBottom, height, material, position, segments = 8) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), material);
  mesh.position.set(...position);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function makeCar(colorHex, scale = 1, traffic = false, shape = 1, style = "coupe", attachments = []) {
  const root = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    metalness: 0.58,
    roughness: 0.26,
    clearcoat: 0.95,
    clearcoatRoughness: 0.16,
  });
  const trim = new THREE.MeshStandardMaterial({ color: "#111720", metalness: 0.5, roughness: 0.3 });
  const rubber = new THREE.MeshStandardMaterial({ color: "#101317", roughness: 0.88 });
  const alloy = new THREE.MeshStandardMaterial({ color: "#9eafb7", metalness: 0.86, roughness: 0.22 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: "#8bbbc8",
    metalness: 0.12,
    roughness: 0.12,
    transparent: true,
    opacity: 0.3,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const headlight = new THREE.MeshBasicMaterial({ color: traffic ? "#fff0bc" : "#d9ffff" });
  const tailLight = new THREE.MeshStandardMaterial({
    color: "#ff294e",
    emissive: "#c50026",
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });
  const indicatorHousing = new THREE.MeshStandardMaterial({ color: "#462514", emissive: "#291204" });
  const indicatorGlow = new THREE.MeshBasicMaterial({ color: "#ffae43" });
  const wheels = [];
  const blinkers = { left: [], right: [] };
  const brakeLights = [];
  const brakeCaliperMaterial = traffic
    ? null
    : new THREE.MeshStandardMaterial({ color: "#b43f55", metalness: 0.52, roughness: 0.34 });
  const lugGeometry = traffic ? null : new THREE.SphereGeometry(0.024 * scale, 8, 6);

  addBox(root, [1.96 * scale, 0.2 * scale, 3.6 * scale], trim, [0, 0.48 * scale, 0]);
  addBox(root, [2.05 * scale, 0.43 * scale, 3.85 * scale], paint, [0, 0.65 * scale, 0]);
  addBox(root, [1.86 * scale, 0.12 * scale, 1.2 * scale], paint, [0, 0.9 * scale, -1.1 * scale]);
  addBox(root, [1.82 * scale, 0.1 * scale, 0.62 * scale], paint, [0, 0.9 * scale, 1.34 * scale]);
  if (style !== "roadster") {
    const roofLength = style === "wagon" || style === "suv" ? 1.52 : 1.06;
    const roofHeight = style === "suv" ? 1.58 : 1.43;
    addBox(root, [1.42 * scale, 0.12 * scale, roofLength * scale], paint, [0, roofHeight * scale, style === "wagon" ? 0.02 * scale : -0.16 * scale]);
  }

  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.34 * scale, 0.47 * scale), glass);
  windshield.position.set(0, 1.16 * scale, -0.9 * scale);
  windshield.rotation.x = -0.27;
  root.add(windshield);
  if (style !== "roadster" && style !== "pickup") {
    const rearWindow = new THREE.Mesh(new THREE.PlaneGeometry(1.2 * scale, 0.4 * scale), glass);
    rearWindow.position.set(0, 1.15 * scale, 0.62 * scale);
    rearWindow.rotation.x = 0.27;
    root.add(rearWindow);
  }
  addBox(root, [0.42 * scale, 0.035 * scale, 0.06 * scale], trim, [0, 1.34 * scale, -0.5 * scale], { castShadow: false });
  for (const side of [-1, 1]) {
    const pillarPositions = style === "roadster" ? [-0.75] : [-0.75, 0.43];
    for (const z of pillarPositions) {
      const pillar = addBox(root, [0.09 * scale, 0.62 * scale, 0.11 * scale], paint, [side * 0.68 * scale, 1.12 * scale, z * scale]);
      pillar.rotation.x = z < 0 ? -0.22 : 0.22;
    }
    if (style !== "roadster") {
      const sideWindow = new THREE.Mesh(new THREE.PlaneGeometry(0.77 * scale, 0.39 * scale), glass);
      sideWindow.position.set(side * 0.707 * scale, 1.16 * scale, -0.16 * scale);
      sideWindow.rotation.y = side * Math.PI / 2;
      root.add(sideWindow);
    }
  }

  if (!traffic) {
    const dashboard = addBox(root, [1.55 * scale, 0.18 * scale, 0.52 * scale], trim, [0, 0.9 * scale, -0.67 * scale]);
    dashboard.castShadow = false;
    const instrumentPanel = new THREE.MeshBasicMaterial({ color: "#54e8df" });
    const upholstery = new THREE.MeshStandardMaterial({ color: "#1d2933", roughness: 0.82 });
    const seatInsert = new THREE.MeshStandardMaterial({ color: "#33444f", roughness: 0.76 });
    addBox(root, [0.3 * scale, 0.09 * scale, 0.02 * scale], instrumentPanel, [-0.36 * scale, 1.01 * scale, -0.92 * scale], { castShadow: false });
    addBox(root, [0.16 * scale, 0.3 * scale, 0.12 * scale], trim, [0, 0.72 * scale, -0.2 * scale]);
    addBox(root, [0.34 * scale, 0.12 * scale, 0.2 * scale], trim, [0.35 * scale, 0.86 * scale, -0.35 * scale], { castShadow: false });
    addBox(root, [0.12 * scale, 0.09 * scale, 0.04 * scale], instrumentPanel, [0.35 * scale, 0.96 * scale, -0.46 * scale], { castShadow: false });
    const gearShift = addCylinder(root, 0.026 * scale, 0.026 * scale, 0.17 * scale, alloy, [0.24 * scale, 0.82 * scale, 0.02 * scale], 10);
    const shiftKnob = new THREE.Mesh(new THREE.SphereGeometry(0.055 * scale, 10, 8), trim);
    shiftKnob.position.set(0.24 * scale, 0.92 * scale, 0.02 * scale);
    root.add(shiftKnob);
    gearShift.castShadow = false;
    for (const side of [-1, 1]) {
      addBox(root, [0.48 * scale, 0.18 * scale, 0.5 * scale], upholstery, [side * 0.43 * scale, 0.48 * scale, 0.47 * scale]);
      addBox(root, [0.48 * scale, 0.55 * scale, 0.17 * scale], upholstery, [side * 0.43 * scale, 0.78 * scale, 0.65 * scale]);
      addBox(root, [0.3 * scale, 0.19 * scale, 0.15 * scale], upholstery, [side * 0.43 * scale, 1.13 * scale, 0.72 * scale]);
      addBox(root, [0.27 * scale, 0.025 * scale, 0.025 * scale], seatInsert, [side * 0.43 * scale, 0.79 * scale, 0.55 * scale], { castShadow: false });
      addBox(root, [0.25 * scale, 0.025 * scale, 0.025 * scale], seatInsert, [side * 0.43 * scale, 0.5 * scale, 0.43 * scale], { castShadow: false });
      addBox(root, [0.09 * scale, 0.23 * scale, 0.04 * scale], alloy, [side * 0.86 * scale, 0.91 * scale, 0.06 * scale], { castShadow: false });
      addBox(root, [0.11 * scale, 0.025 * scale, 0.1 * scale], alloy, [side * 0.84 * scale, 0.98 * scale, -0.3 * scale], { castShadow: false });
      addBox(root, [0.11 * scale, 0.14 * scale, 0.15 * scale], paint, [side * 0.98 * scale, 1.14 * scale, -0.62 * scale]);
      addBox(root, [0.12 * scale, 0.08 * scale, 0.09 * scale], trim, [side * 0.72 * scale, 0.96 * scale, 0.28 * scale], { castShadow: false });
      addBox(root, [0.16 * scale, 0.06 * scale, 0.05 * scale], trim, [side * 0.53 * scale, 0.96 * scale, -0.1 * scale], { castShadow: false });
    }

  }

  addBox(root, [0.8 * scale, 0.23 * scale, 0.08 * scale], trim, [0, 0.62 * scale, -1.96 * scale]);
  addBox(root, [0.78 * scale, 0.23 * scale, 0.08 * scale], trim, [0, 0.61 * scale, 1.94 * scale]);
  addBox(root, [0.72 * scale, 0.2 * scale, 0.07 * scale], trim, [0, 0.66 * scale, -1.985 * scale], { castShadow: false });
  const licensePlate = new THREE.Mesh(new THREE.PlaneGeometry(0.58 * scale, 0.16 * scale), plateMaterial);
  licensePlate.position.set(0, 0.62 * scale, 1.99 * scale);
  root.add(licensePlate);
  for (let grille = 0; grille < 4; grille += 1) {
    addBox(root, [0.57 * scale, 0.018 * scale, 0.015 * scale], alloy, [0, (0.59 + grille * 0.045) * scale, -2.02 * scale], { castShadow: false });
  }
  for (const side of [-1, 1]) {
    addBox(root, [0.13 * scale, 0.025 * scale, 0.42 * scale], trim, [side * 0.53 * scale, 0.97 * scale, -1.14 * scale], { castShadow: false });
    addBox(root, [0.42 * scale, 0.16 * scale, 0.1 * scale], alloy, [side * 0.67 * scale, 0.79 * scale, -1.94 * scale], { castShadow: false });
    addBox(root, [0.36 * scale, 0.11 * scale, 0.045 * scale], headlight, [side * 0.67 * scale, 0.79 * scale, -2.01 * scale], { castShadow: false });
    const rearLamp = addBox(root, [0.66 * scale, 0.2 * scale, 0.08 * scale], tailLight, [side * 0.63 * scale, 0.78 * scale, 1.94 * scale], { castShadow: false });
    brakeLights.push(rearLamp);
    for (const z of [-1.97, 1.96]) {
      addBox(root, [0.2 * scale, 0.1 * scale, 0.055 * scale], indicatorHousing, [side * 0.87 * scale, 0.78 * scale, z], { castShadow: false });
      const indicator = addBox(root, [0.13 * scale, 0.055 * scale, 0.025 * scale], indicatorGlow, [side * 0.87 * scale, 0.78 * scale, z + (z < 0 ? -0.035 : 0.035)], { castShadow: false });
      indicator.visible = false;
      blinkers[side < 0 ? "left" : "right"].push(indicator);
    }
    for (const z of [-1.25, 1.25]) {
      const wheelAssembly = new THREE.Group();
      wheelAssembly.position.set(side * 0.91 * scale, 0.42 * scale, z * scale);
      wheelAssembly.userData.rideHeight = 0.42 * scale;
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.39 * scale, 0.39 * scale, 0.26 * scale, 24), rubber);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      wheelAssembly.add(tire);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.26 * scale, 0.26 * scale, 0.04 * scale, 20), alloy);
      disc.rotation.z = Math.PI / 2;
      disc.position.x = side * 0.12 * scale;
      wheelAssembly.add(disc);
      const spokeInstances = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.035 * scale, 0.22 * scale, 0.055 * scale),
        alloy,
        7,
      );
      const spokeTransform = new THREE.Object3D();
      for (let spokeIndex = 0; spokeIndex < 7; spokeIndex += 1) {
        const angle = (spokeIndex / 7) * Math.PI * 2;
        spokeTransform.position.set(
          side * 0.145 * scale,
          Math.cos(angle) * 0.11 * scale,
          Math.sin(angle) * 0.11 * scale,
        );
        spokeTransform.rotation.set(angle, 0, 0);
        spokeTransform.updateMatrix();
        spokeInstances.setMatrixAt(spokeIndex, spokeTransform.matrix);
      }
      spokeInstances.instanceMatrix.needsUpdate = true;
      wheelAssembly.add(spokeInstances);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.075 * scale, 0.075 * scale, 0.05 * scale, 12), trim);
      hub.rotation.z = Math.PI / 2;
      hub.position.x = side * 0.16 * scale;
      wheelAssembly.add(hub);
      if (!traffic) {
        addBox(wheelAssembly, [0.07 * scale, 0.2 * scale, 0.12 * scale], brakeCaliperMaterial, [
          side * 0.15 * scale,
          0.13 * scale,
          0.08 * scale,
        ], { castShadow: false });
        for (let lugIndex = 0; lugIndex < 5; lugIndex += 1) {
          const angle = (lugIndex / 5) * Math.PI * 2;
          const lug = new THREE.Mesh(lugGeometry, alloy);
          lug.position.set(
            side * 0.19 * scale,
            Math.cos(angle) * 0.105 * scale,
            Math.sin(angle) * 0.105 * scale,
          );
          wheelAssembly.add(lug);
        }
      }
      wheelAssembly.castShadow = true;
      root.add(wheelAssembly);
      wheels.push(wheelAssembly);
    }
  }

  addBox(root, [1.62 * scale, 0.08 * scale, 0.1 * scale], paint, [0, 1.04 * scale, 1.67 * scale]);
  addBox(root, [1.2 * scale, 0.08 * scale, 0.08 * scale], trim, [0, 1.02 * scale, 1.76 * scale]);
  const centerBrakeLight = addBox(root, [0.26 * scale, 0.055 * scale, 0.025 * scale], tailLight, [0, 1.02 * scale, 1.81 * scale], { castShadow: false });
  brakeLights.push(centerBrakeLight);
  for (const side of [-1, 1]) {
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.075 * scale, 0.075 * scale, 0.18 * scale, 12), alloy);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(side * 0.52 * scale, 0.45 * scale, 2.02 * scale);
    root.add(exhaust);
  }

  const accentColor = style === "muscle" ? "#f5ead2" : style === "electric" ? "#75fff0" : "#121923";
  const accent = new THREE.MeshStandardMaterial({ color: accentColor, metalness: 0.48, roughness: 0.35 });
  if (style === "muscle") {
    for (const x of [-0.28, 0.28]) {
      addBox(root, [0.1 * scale, 0.025 * scale, 1.25 * scale], accent, [x * scale, 0.97 * scale, -1.08 * scale], { castShadow: false });
      addBox(root, [0.1 * scale, 0.025 * scale, 0.55 * scale], accent, [x * scale, 0.96 * scale, 1.34 * scale], { castShadow: false });
    }
    addBox(root, [0.62 * scale, 0.13 * scale, 0.34 * scale], trim, [0, 0.99 * scale, -1.26 * scale], { castShadow: false });
  } else if (style === "electric") {
    addBox(root, [1.15 * scale, 0.035 * scale, 0.025 * scale], headlight, [0, 0.81 * scale, -2.04 * scale], { castShadow: false });
    addBox(root, [0.08 * scale, 0.08 * scale, 1.4 * scale], accent, [1.01 * scale, 0.7 * scale, 0], { castShadow: false });
    addBox(root, [0.08 * scale, 0.08 * scale, 1.4 * scale], accent, [-1.01 * scale, 0.7 * scale, 0], { castShadow: false });
  } else if (style === "hypercar") {
    addBox(root, [1.74 * scale, 0.1 * scale, 0.14 * scale], trim, [0, 0.43 * scale, -1.98 * scale], { castShadow: false });
    addBox(root, [1.48 * scale, 0.08 * scale, 0.12 * scale], paint, [0, 1.28 * scale, 1.76 * scale]);
    for (const side of [-1, 1]) {
      addBox(root, [0.2 * scale, 0.16 * scale, 0.72 * scale], accent, [side * 0.94 * scale, 0.58 * scale, 0.45 * scale], { castShadow: false });
    }
  } else if (style === "suv") {
    addBox(root, [1.65 * scale, 0.66 * scale, 1.35 * scale], paint, [0, 1.2 * scale, 0.35 * scale]);
    for (const side of [-1, 1]) {
      addBox(root, [0.08 * scale, 0.06 * scale, 1.7 * scale], trim, [side * 0.58 * scale, 1.67 * scale, 0.18 * scale], { castShadow: false });
    }
    addBox(root, [1.82 * scale, 0.14 * scale, 0.22 * scale], trim, [0, 0.38 * scale, 1.82 * scale], { castShadow: false });
  } else if (style === "roadster") {
    for (const side of [-1, 1]) {
      addBox(root, [0.1 * scale, 0.5 * scale, 0.1 * scale], alloy, [side * 0.56 * scale, 1.28 * scale, 0.52 * scale], { castShadow: false });
    }
    addBox(root, [1.3 * scale, 0.09 * scale, 0.16 * scale], paint, [0, 1.48 * scale, 0.52 * scale]);
  } else if (style === "rally") {
    addBox(root, [1.5 * scale, 0.12 * scale, 0.14 * scale], trim, [0, 1.28 * scale, 1.78 * scale]);
    addBox(root, [1.62 * scale, 0.09 * scale, 0.1 * scale], accent, [0, 1.42 * scale, -0.16 * scale], { castShadow: false });
    for (const x of [-0.48, -0.16, 0.16, 0.48]) {
      addCylinder(root, 0.08 * scale, 0.08 * scale, 0.1 * scale, headlight, [x * scale, 1.52 * scale, -0.16 * scale], 8);
    }
  } else if (style === "pickup") {
    addBox(root, [1.55 * scale, 0.12 * scale, 1.1 * scale], trim, [0, 0.91 * scale, 1.28 * scale]);
    for (const side of [-1, 1]) {
      addBox(root, [0.1 * scale, 0.34 * scale, 1.25 * scale], paint, [side * 0.82 * scale, 1.08 * scale, 1.28 * scale]);
    }
    addBox(root, [1.64 * scale, 0.3 * scale, 0.1 * scale], paint, [0, 1.05 * scale, 1.84 * scale]);
  } else if (style === "wagon") {
    addBox(root, [1.42 * scale, 0.09 * scale, 0.72 * scale], paint, [0, 1.42 * scale, 0.86 * scale]);
    addBox(root, [1.7 * scale, 0.07 * scale, 0.1 * scale], trim, [0, 1.56 * scale, -0.05 * scale], { castShadow: false });
    for (const side of [-1, 1]) {
      addBox(root, [0.055 * scale, 0.06 * scale, 1.8 * scale], alloy, [side * 0.59 * scale, 1.62 * scale, 0.1 * scale], { castShadow: false });
    }
  }

  if (!traffic) {
    const mirrorGlass = new THREE.MeshStandardMaterial({
      color: "#9bcbd3",
      emissive: "#173440",
      metalness: 0.72,
      roughness: 0.18,
    });
    const detailPaint = new THREE.MeshStandardMaterial({ color: "#d8e4e6", metalness: 0.74, roughness: 0.28 });
    for (const side of [-1, 1]) {
      addBox(root, [0.09 * scale, 0.15 * scale, 2.15 * scale], trim, [side * 1.01 * scale, 0.4 * scale, 0.02 * scale]);
      addBox(root, [0.022 * scale, 0.4 * scale, 0.025 * scale], trim, [side * 1.035 * scale, 0.72 * scale, 0.12 * scale], { castShadow: false });
      addBox(root, [0.025 * scale, 0.05 * scale, 0.18 * scale], detailPaint, [side * 1.045 * scale, 0.95 * scale, 0.24 * scale], { castShadow: false });
      addBox(root, [0.1 * scale, 0.045 * scale, 0.34 * scale], trim, [side * 1.04 * scale, 0.82 * scale, -1.13 * scale], { castShadow: false });
      addBox(root, [0.045 * scale, 0.035 * scale, 0.27 * scale], alloy, [side * 1.06 * scale, 0.83 * scale, -1.13 * scale], { castShadow: false });
      addBox(root, [0.045 * scale, 0.18 * scale, 0.27 * scale], indicatorGlow, [side * 1.045 * scale, 0.72 * scale, -1.65 * scale], { castShadow: false });
      addBox(root, [0.11 * scale, 0.035 * scale, 0.24 * scale], trim, [side * 1.06 * scale, 1.06 * scale, -0.82 * scale], { castShadow: false });
      addBox(root, [0.2 * scale, 0.14 * scale, 0.28 * scale], paint, [side * 1.13 * scale, 1.15 * scale, -0.83 * scale]);
      addBox(root, [0.018 * scale, 0.075 * scale, 0.19 * scale], mirrorGlass, [side * 1.235 * scale, 1.16 * scale, -0.84 * scale], { castShadow: false });
    }

    addBox(root, [1.1 * scale, 0.17 * scale, 0.035 * scale], trim, [0, 0.48 * scale, -2.04 * scale], { castShadow: false });
    for (let grilleLine = 0; grilleLine < 4; grilleLine += 1) {
      addBox(root, [0.88 * scale, 0.014 * scale, 0.02 * scale], alloy, [0, (0.425 + grilleLine * 0.035) * scale, -2.065 * scale], { castShadow: false });
    }
    const badge = new THREE.Mesh(new THREE.SphereGeometry(0.055 * scale, 12, 8), detailPaint);
    badge.position.set(0, 0.73 * scale, -2.045 * scale);
    root.add(badge);
    for (const side of [-1, 1]) {
      const fogHousing = addCylinder(root, 0.075 * scale, 0.075 * scale, 0.05 * scale, trim, [side * 0.78 * scale, 0.57 * scale, -2.045 * scale], 12);
      fogHousing.rotation.x = Math.PI / 2;
      const fogLamp = addCylinder(root, 0.047 * scale, 0.047 * scale, 0.055 * scale, headlight, [side * 0.78 * scale, 0.57 * scale, -2.08 * scale], 12);
      fogLamp.rotation.x = Math.PI / 2;
      addBox(root, [0.09 * scale, 0.025 * scale, 0.43 * scale], trim, [side * 0.53 * scale, 0.9 * scale, -1.31 * scale], { castShadow: false });
      addBox(root, [0.045 * scale, 0.025 * scale, 0.31 * scale], alloy, [side * 0.53 * scale, 0.92 * scale, -1.31 * scale], { castShadow: false });
    }
    addBox(root, [0.5 * scale, 0.025 * scale, 0.035 * scale], trim, [-0.28 * scale, 1.01 * scale, -1.1 * scale], { castShadow: false });
    addBox(root, [0.5 * scale, 0.025 * scale, 0.035 * scale], trim, [0.28 * scale, 1.01 * scale, -1.1 * scale], { castShadow: false });
    addBox(root, [1.2 * scale, 0.11 * scale, 0.13 * scale], trim, [0, 0.36 * scale, 1.98 * scale], { castShadow: false });
    for (const finX of [-0.42, -0.14, 0.14, 0.42]) {
      addBox(root, [0.035 * scale, 0.13 * scale, 0.22 * scale], alloy, [finX * scale, 0.34 * scale, 1.94 * scale], { castShadow: false });
    }
    const rearBadge = new THREE.Mesh(new THREE.SphereGeometry(0.045 * scale, 10, 8), detailPaint);
    rearBadge.position.set(0, 0.91 * scale, 2.015 * scale);
    root.add(rearBadge);
  }

  for (const attachment of attachments) {
    if (attachment === "spoiler") {
      addBox(root, [1.52 * scale, 0.08 * scale, 0.13 * scale], accent, [0, 1.27 * scale, 1.82 * scale]);
      for (const side of [-1, 1]) addBox(root, [0.08 * scale, 0.22 * scale, 0.08 * scale], alloy, [side * 0.48 * scale, 1.14 * scale, 1.78 * scale], { castShadow: false });
    } else if (attachment === "bullbar") {
      addBox(root, [2.12 * scale, 0.12 * scale, 0.14 * scale], alloy, [0, 0.42 * scale, -2.05 * scale]);
      for (const side of [-1, 1]) addBox(root, [0.1 * scale, 0.38 * scale, 0.12 * scale], alloy, [side * 0.91 * scale, 0.56 * scale, -2 * scale], { castShadow: false });
    } else if (attachment === "roof-lights") {
      for (const x of [-0.48, -0.16, 0.16, 0.48]) {
        addBox(root, [0.13 * scale, 0.12 * scale, 0.1 * scale], headlight, [x * scale, 1.58 * scale, -0.16 * scale], { castShadow: false });
      }
    } else if (attachment === "underglow") {
      for (const side of [-1, 1]) {
        const glow = new THREE.PointLight("#55f5ed", 4, 9, 2);
        glow.position.set(side * 0.78 * scale, 0.16 * scale, 0);
        root.add(glow);
      }
    } else if (attachment === "racing-stripes") {
      for (const x of [-0.36, 0.36]) {
        addBox(root, [0.09 * scale, 0.025 * scale, 3.1 * scale], accent, [x * scale, 0.94 * scale, 0], { castShadow: false });
      }
    } else if (attachment === "roof-rack") {
      for (const side of [-1, 1]) {
        addBox(root, [0.06 * scale, 0.12 * scale, 1.5 * scale], alloy, [side * 0.56 * scale, 1.55 * scale, -0.08 * scale], { castShadow: false });
      }
      for (const z of [-0.55, 0.4]) addBox(root, [1.2 * scale, 0.08 * scale, 0.08 * scale], alloy, [0, 1.56 * scale, z * scale], { castShadow: false });
    }
  }

  if (!traffic) {
    const glow = new THREE.PointLight(colorHex, 3.5, 8, 2);
    glow.position.set(0, 0.25, 0.9);
    root.add(glow);
    for (const x of [-0.62, 0.62]) {
      const beam = new THREE.SpotLight("#c8ffff", 34, 88, Math.PI / 7, 0.58, 1.5);
      beam.position.set(x, 0.76, -1.7);
      beam.target.position.set(x * 1.15, 0.08, -52);
      beam.castShadow = false;
      root.add(beam, beam.target);
    }
  }
  root.scale.set(shape, 1, 1 + (1 - shape) * 0.45);
  root.userData.wheels = wheels;
  root.userData.blinkers = blinkers;
  root.userData.brakeLights = brakeLights;
  root.userData.tailLightMaterial = tailLight;
  root.userData.bounds = {
    width: 2.2 * scale * shape,
    length: 4.22 * scale * (1 + (1 - shape) * 0.45),
  };
  return root;
}

function addHeavyWheel(parent, x, y, z, radius, axleWidth, rubber, alloy) {
  const wheel = new THREE.Group();
  wheel.position.set(x, y, z);
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, axleWidth, 20), rubber);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  wheel.add(tire);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.48, radius * 0.48, axleWidth + 0.02, 16), alloy);
  hub.rotation.z = Math.PI / 2;
  hub.position.x = Math.sign(x) * axleWidth * 0.12;
  wheel.add(hub);
  parent.add(wheel);
  return wheel;
}

function makeHeavyVehicle(kind, colorHex) {
  const root = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ color: colorHex, metalness: 0.36, roughness: 0.32, clearcoat: 0.55 });
  const trim = new THREE.MeshStandardMaterial({ color: "#18232b", metalness: 0.46, roughness: 0.36 });
  const rubber = new THREE.MeshStandardMaterial({ color: "#111416", roughness: 0.91 });
  const alloy = new THREE.MeshStandardMaterial({ color: "#a9b5b6", metalness: 0.78, roughness: 0.24 });
  const glass = new THREE.MeshStandardMaterial({ color: "#183b4b", metalness: 0.26, roughness: 0.18, emissive: "#071820" });
  const headlight = new THREE.MeshBasicMaterial({ color: "#fff1bd" });
  const tailLight = new THREE.MeshStandardMaterial({ color: "#ff294e", emissive: "#ce092a", emissiveIntensity: 1.1 });
  const indicatorHousing = new THREE.MeshStandardMaterial({ color: "#482819", emissive: "#301607" });
  const indicatorGlow = new THREE.MeshBasicMaterial({ color: "#ffb34e" });
  const wheels = [];
  const blinkers = { left: [], right: [] };
  const brakeLights = [];

  function addSignal(side, z, y, size = 0.13) {
    const key = side < 0 ? "left" : "right";
    addBox(root, [size * 1.45, size, 0.08], indicatorHousing, [side, y, z], { castShadow: false });
    const bulb = addBox(root, [size, size * 0.62, 0.035], indicatorGlow, [side, y, z + Math.sign(z) * 0.045], { castShadow: false });
    bulb.visible = false;
    blinkers[key].push(bulb);
  }

  if (kind === "bus") {
    const bodyWidth = 2.85;
    const bodyLength = 10.9;
    addBox(root, [2.7, 0.5, 10.55], trim, [0, 0.43, 0]);
    addBox(root, [bodyWidth, 3.05, bodyLength], paint, [0, 2.03, 0]);
    addBox(root, [2.48, 0.22, 0.18], trim, [0, 0.62, -5.36]);
    addBox(root, [2.48, 0.22, 0.18], trim, [0, 0.62, 5.34]);
    addBox(root, [2.35, 1.12, 0.045], glass, [0, 2.54, -5.47], { castShadow: false });
    addBox(root, [2.35, 1.12, 0.045], glass, [0, 2.53, 5.47], { castShadow: false });
    addBox(root, [2.5, 0.28, 0.08], trim, [0, 3.22, -5.48], { castShadow: false });
    const destination = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.17), new THREE.MeshBasicMaterial({ color: "#7affdc" }));
    destination.position.set(0, 3.22, -5.53);
    destination.rotation.y = Math.PI;
    root.add(destination);
    addBox(root, [2.95, 0.2, 1.8], trim, [0, 3.68, 0.35]);
    for (const side of [-1, 1]) {
      for (let index = 0; index < 8; index += 1) {
        const z = -4.25 + index * 1.2;
        addBox(root, [0.05, 0.92, 0.82], glass, [side * 1.44, 2.62, z], { castShadow: false });
        addBox(root, [0.055, 0.06, 0.9], trim, [side * 1.46, 3.12, z], { castShadow: false });
      }
      addBox(root, [0.07, 0.16, 10.35], trim, [side * 1.46, 1.3, 0], { castShadow: false });
      addBox(root, [0.07, 0.11, 10.35], new THREE.MeshBasicMaterial({ color: colorHex }), [side * 1.47, 1.16, 0], { castShadow: false });
    }
    for (const side of [-1, 1]) {
      for (const z of [-3.65, 0, 3.65]) {
        wheels.push(addHeavyWheel(root, side * 1.24, 0.48, z, 0.47, 0.32, rubber, alloy));
      }
      addBox(root, [0.5, 0.3, 0.12], headlight, [side * 0.91, 0.95, -5.48], { castShadow: false });
      const rear = addBox(root, [0.22, 0.68, 0.12], tailLight, [side * 1.12, 1.05, 5.48], { castShadow: false });
      brakeLights.push(rear);
      addSignal(side * 1.08, -5.48, 0.8, 0.16);
      addSignal(side * 1.08, 5.48, 0.8, 0.16);
    }
    addBox(root, [0.72, 0.18, 0.1], trim, [0, 0.92, 5.48], { castShadow: false });
    const bounds = { width: 3, length: 11.1 };
    root.userData.bounds = bounds;
  } else {
    addBox(root, [3.05, 0.48, 11.55], trim, [0, 0.48, 0.34]);
    addBox(root, [2.82, 3.55, 8.82], paint, [0, 2.4, 1.8]);
    addBox(root, [2.35, 2.75, 3.35], paint, [0, 1.9, -3.82]);
    addBox(root, [2.42, 0.26, 0.2], trim, [0, 0.59, -5.52]);
    addBox(root, [2.5, 1.08, 0.05], glass, [0, 2.58, -5.51], { castShadow: false });
    addBox(root, [1.9, 0.16, 0.08], trim, [0, 1.1, -5.55], { castShadow: false });
    addBox(root, [2.76, 0.14, 8.7], alloy, [0, 0.95, 1.8], { castShadow: false });
    for (const side of [-1, 1]) {
      addBox(root, [0.045, 3.1, 8.55], alloy, [side * 1.43, 2.42, 1.8], { castShadow: false });
      for (let index = 0; index < 9; index += 1) {
        const z = -1.95 + index * 0.92;
        addBox(root, [0.055, 3.3, 0.045], trim, [side * 1.43, 2.42, z], { castShadow: false });
        if (index % 2 === 0) addBox(root, [0.08, 0.14, 0.2], indicatorGlow, [side * 1.45, 1.15, z], { castShadow: false });
      }
      addBox(root, [0.11, 0.48, 0.12], paint, [side * 1.23, 2.08, -4.85]);
      addBox(root, [0.44, 0.27, 0.12], headlight, [side * 0.84, 0.92, -5.52], { castShadow: false });
      const rear = addBox(root, [0.24, 0.62, 0.12], tailLight, [side * 1.16, 0.95, 6.24], { castShadow: false });
      brakeLights.push(rear);
      addSignal(side * 1.2, -5.52, 0.78, 0.16);
      addSignal(side * 1.2, 6.25, 0.78, 0.16);
    }
    for (const side of [-1, 1]) {
      wheels.push(addHeavyWheel(root, side * 1.16, 0.5, -4.55, 0.48, 0.32, rubber, alloy));
      for (const z of [4.45, 5.35, 6.15]) {
        wheels.push(addHeavyWheel(root, side * 1.18, 0.5, z, 0.49, 0.34, rubber, alloy));
      }
    }
    for (const z of [-2.4, -1.2, 0, 1.2, 2.4, 3.6, 4.8]) {
      addBox(root, [0.05, 3.3, 0.05], alloy, [-1.445, 2.4, z], { castShadow: false });
      addBox(root, [0.05, 3.3, 0.05], alloy, [1.445, 2.4, z], { castShadow: false });
    }
    addBox(root, [2.55, 3.32, 0.12], trim, [0, 2.4, 6.27]);
    for (const x of [-0.88, 0, 0.88]) addBox(root, [0.06, 3.15, 0.1], alloy, [x, 2.4, 6.35], { castShadow: false });
    const bounds = { width: 3, length: 12.1 };
    root.userData.bounds = bounds;
  }

  root.userData.wheels = wheels;
  root.userData.blinkers = blinkers;
  root.userData.brakeLights = brakeLights;
  root.userData.tailLightMaterial = tailLight;
  return root;
}

const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 500), materials.ground);
ground.rotation.x = -Math.PI / 2;
ground.position.set(0, -0.12, -120);
ground.receiveShadow = true;
scene.add(ground);

const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2, 480), materials.asphalt);
road.rotation.x = -Math.PI / 2;
road.position.set(0, -0.04, -110);
road.receiveShadow = true;
scene.add(road);

for (const side of [-1, 1]) {
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(150, 480), materials.water);
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(side * 82, -0.105, -110);
  sea.receiveShadow = true;
  scene.add(sea);
}

for (const x of [-ROAD_HALF_WIDTH, ROAD_HALF_WIDTH]) {
  const edge = addBox(scene, [0.12, 0.025, 480], materials.edge, [x, 0.015, -110], { castShadow: false });
  edge.receiveShadow = false;
}

const dashGroups = [];
for (const x of [-1.4, 1.4]) {
  for (let i = 0; i < 16; i += 1) {
    const dash = addBox(scene, [0.075, 0.025, 4.1], materials.stripe, [x, 0.017, -220 + i * 15], { castShadow: false });
    dashGroups.push(dash);
  }
}

const railSegments = [];
for (const side of [-1, 1]) {
  for (let i = 0; i < 20; i += 1) {
    const group = new THREE.Group();
    group.position.set(side * 7.5, 0, -220 + i * 13);
    addBox(group, [0.22, 0.85, 12.7], materials.rail, [0, 0.55, 0]);
    for (const z of [-5.7, 5.7]) addBox(group, [0.34, 0.55, 0.34], materials.rail, [0, 0.27, z]);
    scene.add(group);
    railSegments.push(group);
  }
}

const scenery = [];
const windowMaterials = [
  new THREE.MeshStandardMaterial({ color: "#2b3b50", emissive: "#ee9b77", emissiveIntensity: 0.28 }),
  new THREE.MeshStandardMaterial({ color: "#334258", emissive: "#61b6d2", emissiveIntensity: 0.18 }),
];
const buildingWindowGeometry = new THREE.BoxGeometry(0.7, 0.9, 0.06);

function makeSignTexture(width, height, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d"), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const guideSignTextures = [
  { route: "EXIT 09", destination: "BEACH DISTRICT", detail: "Oceanfront · 2 miles", arrow: "right" },
  { route: "NORTH · ROUTE 1", destination: "HARBOR / DOWNTOWN", detail: "Next exit · 1 mile", arrow: "straight" },
  { route: "SOUTH · ROUTE 6", destination: "COASTAL AIRPORT", detail: "4 miles", arrow: "straight" },
].map((sign) => makeSignTexture(900, 320, (context) => {
  context.fillStyle = "#087044";
  context.fillRect(0, 0, 900, 320);
  context.strokeStyle = "#f4f6e8";
  context.lineWidth = 12;
  context.strokeRect(10, 10, 880, 300);
  context.fillStyle = "#f7f8ec";
  context.font = "700 42px Arial, sans-serif";
  context.fillText(sign.route, 48, 76);
  context.font = "800 66px Arial, sans-serif";
  context.fillText(sign.destination, 48, 166, 690);
  context.font = "600 38px Arial, sans-serif";
  context.fillText(sign.detail, 48, 240);
  context.strokeStyle = "#f7f8ec";
  context.fillStyle = "#f7f8ec";
  context.lineWidth = 20;
  context.lineCap = "square";
  context.beginPath();
  if (sign.arrow === "right") {
    context.moveTo(820, 72);
    context.lineTo(820, 214);
    context.moveTo(770, 164);
    context.lineTo(820, 214);
    context.lineTo(870, 164);
  } else {
    context.moveTo(820, 244);
    context.lineTo(820, 90);
    context.moveTo(770, 140);
    context.lineTo(820, 90);
    context.lineTo(870, 140);
  }
  context.stroke();
}));

const advertisements = [
  { brand: "SEABREEZE", headline: "OCEANFRONT HOTEL", footer: "SUNSET CHECK-IN · EXIT 09", colors: ["#102b53", "#e77971"], motif: "sunset" },
  { brand: "VOLTLINE", headline: "CHARGE & GO", footer: "FAST CHARGING · NEXT EXIT", colors: ["#082f3d", "#18b8a7"], motif: "bolt" },
  { brand: "MOONLIT PIER", headline: "LIVE TONIGHT", footer: "MUSIC · FOOD · BOARDWALK", colors: ["#241b4b", "#d34b83"], motif: "moon" },
  { brand: "COASTLINE COFFEE", headline: "OPEN ALL NIGHT", footer: "FRESH ROAST · MILE 12", colors: ["#422417", "#d28b43"], motif: "coffee" },
];

const advertisementTextures = advertisements.map((ad) => makeSignTexture(1024, 384, (context, width, height) => {
  const gradient = context.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, ad.colors[0]);
  gradient.addColorStop(1, ad.colors[1]);
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);
  context.fillStyle = "rgba(255,255,255,0.07)";
  for (let stripe = -height; stripe < width; stripe += 92) {
    context.save();
    context.translate(stripe, 0);
    context.rotate(-0.45);
    context.fillRect(0, 0, 34, height * 2);
    context.restore();
  }
  context.fillStyle = "#fff3d4";
  context.globalAlpha = 0.16;
  context.beginPath();
  context.arc(810, 166, 124, 0, Math.PI * 2);
  context.fill();
  context.globalAlpha = 1;
  if (ad.motif === "sunset") {
    context.fillStyle = "#ffd589";
    context.beginPath();
    context.arc(810, 154, 76, Math.PI, 0);
    context.fill();
    context.fillStyle = "rgba(255,230,177,0.55)";
    for (let wave = 0; wave < 4; wave += 1) context.fillRect(724, 163 + wave * 20, 172, 5);
  } else if (ad.motif === "bolt") {
    context.fillStyle = "#c8fff2";
    context.beginPath();
    context.moveTo(828, 57);
    context.lineTo(756, 183);
    context.lineTo(814, 183);
    context.lineTo(779, 291);
    context.lineTo(879, 146);
    context.lineTo(820, 146);
    context.closePath();
    context.fill();
  } else if (ad.motif === "moon") {
    context.fillStyle = "#ffe1a3";
    context.beginPath();
    context.arc(813, 157, 73, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = ad.colors[0];
    context.beginPath();
    context.arc(846, 129, 68, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = "#ffadc2";
    context.lineWidth = 8;
    for (let wave = 0; wave < 3; wave += 1) {
      context.beginPath();
      context.moveTo(716, 245 + wave * 23);
      context.quadraticCurveTo(805, 220 + wave * 23, 908, 246 + wave * 23);
      context.stroke();
    }
  } else {
    context.fillStyle = "#f8d59b";
    context.beginPath();
    context.ellipse(812, 183, 74, 59, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#75421f";
    context.beginPath();
    context.ellipse(812, 180, 51, 36, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#f8d59b";
    context.fillRect(778, 225, 70, 18);
  }
  context.fillStyle = "#fff9ee";
  context.font = "700 30px Arial, sans-serif";
  context.fillText("NEON COAST  /  LOCAL FAVORITE", 48, 62);
  context.font = "900 70px Arial, sans-serif";
  context.fillText(ad.brand, 48, 163, 650);
  context.font = "800 46px Arial, sans-serif";
  context.fillText(ad.headline, 48, 229, 660);
  context.fillStyle = "#fff3c9";
  context.font = "700 27px Arial, sans-serif";
  context.fillText(ad.footer, 50, 315, 680);
  context.strokeStyle = "rgba(255,255,255,0.82)";
  context.lineWidth = 8;
  context.strokeRect(10, 10, width - 20, height - 20);
}));
const guideBackingMaterial = new THREE.MeshStandardMaterial({ color: "#075638", roughness: 0.72 });
const guideLampMaterial = new THREE.MeshBasicMaterial({ color: "#fff2c9" });

const plateCanvas = document.createElement("canvas");
plateCanvas.width = 256;
plateCanvas.height = 72;
const plateContext = plateCanvas.getContext("2d");
plateContext.fillStyle = "#b8d5d8";
plateContext.fillRect(0, 0, 256, 72);
plateContext.strokeStyle = "#132b38";
plateContext.lineWidth = 7;
plateContext.strokeRect(4, 4, 248, 64);
plateContext.fillStyle = "#122b3a";
plateContext.font = "800 42px Arial, sans-serif";
plateContext.textAlign = "center";
plateContext.fillText("NC · 09", 128, 51);
const plateTexture = new THREE.CanvasTexture(plateCanvas);
plateTexture.colorSpace = THREE.SRGBColorSpace;
const plateMaterial = new THREE.MeshBasicMaterial({ map: plateTexture });

function makePalm(side, z) {
  const group = new THREE.Group();
  group.position.set(side * (10.4 + Math.random() * 5), 0, z);
  const trunk = addCylinder(group, 0.12, 0.25, 4.1, materials.trunk, [0, 2.05, 0], 7);
  trunk.rotation.z = side * -0.1;
  const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, 1), materials.leaves);
  crown.position.set(side * -0.25, 4.05, 0);
  crown.scale.set(1.12, 0.65, 1.05);
  crown.castShadow = true;
  group.add(crown);
  for (let i = 0; i < 5; i += 1) {
    const frond = addBox(group, [0.13, 0.08, 2.1], materials.leaves, [side * -0.25, 3.8, 0], { castShadow: false });
    frond.rotation.y = (i / 5) * Math.PI * 2;
    frond.rotation.x = -0.18;
  }
  scene.add(group);
  scenery.push(group);
}

function makeStreetLight(side, z) {
  const group = new THREE.Group();
  group.position.set(side * 8.6, 0, z);
  addCylinder(group, 0.07, 0.11, 5, materials.rail, [0, 2.5, 0], 7);
  const arm = addBox(group, [1.1, 0.08, 0.08], materials.rail, [-side * 0.45, 4.88, 0]);
  const lampMat = new THREE.MeshBasicMaterial({ color: "#ffd6ad" });
  addBox(group, [0.34, 0.11, 0.32], lampMat, [-side * 0.92, 4.82, 0], { castShadow: false });
  const light = new THREE.PointLight("#ffb994", 5, 18, 2);
  light.position.set(-side * 0.92, 4.6, 0);
  group.add(light);
  scene.add(group);
  scenery.push(group);
  return arm;
}

function makeBuilding(side, z) {
  const group = new THREE.Group();
  const height = 8 + Math.random() * 17;
  const width = 5 + Math.random() * 6;
  const depth = 5 + Math.random() * 5;
  group.position.set(side * (21 + Math.random() * 20), height / 2 - 0.1, z);
  const body = addBox(group, [width, height, depth], materials.building, [0, 0, 0]);
  body.castShadow = false;
  const columns = Math.max(2, Math.floor(width / 1.8));
  const rows = Math.max(2, Math.floor(height / 2.7));
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const window = new THREE.Mesh(buildingWindowGeometry, windowMaterials[(row + column) % windowMaterials.length]);
      window.position.set(
        -width / 2 + (column + 0.5) * (width / columns),
        -height / 2 + 1.5 + row * 2.5,
        depth / 2 + 0.04,
      );
      group.add(window);
    }
  }
  scene.add(group);
  scenery.push(group);
}

function makeBillboard(side, z, adIndex) {
  const group = new THREE.Group();
  group.position.set(side * 15, 0, z);
  for (const x of [-2.1, 2.1]) addCylinder(group, 0.1, 0.14, 5.3, materials.rail, [x, 2.65, 0], 6);
  addBox(group, [5.8, 2.25, 0.16], materials.building, [0, 5.3, 0]);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.5, 2.05),
    new THREE.MeshBasicMaterial({ map: advertisementTextures[adIndex % advertisementTextures.length], toneMapped: false }),
  );
  sign.position.set(0, 5.3, 0.1);
  group.add(sign);
  const glow = new THREE.PointLight(advertisements[adIndex % advertisements.length].colors[1], 4, 24, 2);
  glow.position.set(0, 5.2, 1.1);
  group.add(glow);
  scene.add(group);
  scenery.push(group);
}

function makeGantry(z) {
  const group = new THREE.Group();
  group.position.z = z;
  for (const x of [-8.15, 8.15]) {
    addBox(group, [0.28, 5.7, 0.35], materials.rail, [x, 2.85, 0]);
    const marker = new THREE.MeshBasicMaterial({ color: x < 0 ? "#64e9e3" : "#ff6480" });
    addBox(group, [0.36, 0.24, 0.12], marker, [x, 5.2, 0.2], { castShadow: false });
  }
  addBox(group, [16.4, 0.3, 0.4], materials.rail, [0, 5.55, 0]);
  addBox(group, [16, 0.07, 0.1], materials.edge, [0, 5.72, 0.22], { castShadow: false });
  for (let index = 0; index < guideSignTextures.length; index += 1) {
    const x = (index - 1) * 5.1;
    const signIndex = [1, 2, 0][index];
    addBox(group, [4.72, 1.66, 0.14], guideBackingMaterial, [x, 4.53, 0.08]);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.58, 1.53),
      new THREE.MeshBasicMaterial({ map: guideSignTextures[signIndex], toneMapped: false }),
    );
    sign.position.set(x, 4.53, 0.16);
    group.add(sign);
    addBox(group, [0.16, 0.1, 0.22], guideLampMaterial, [x, 5.42, 0.16], { castShadow: false });
  }
  const glow = new THREE.PointLight("#fff1cc", 5, 28, 2);
  glow.position.set(0, 5.25, 1.2);
  group.add(glow);
  scene.add(group);
  scenery.push(group);
}

for (let i = 0; i < 38; i += 1) {
  const ripple = new THREE.Group();
  const side = i % 2 ? 1 : -1;
  ripple.position.set(side * (18 + Math.random() * 62), -0.088, -270 + i * 14);
  const line = new THREE.Mesh(new THREE.BoxGeometry(3 + Math.random() * 11, 0.012, 0.025), materials.waterline);
  line.position.x = Math.random() * 5 * side;
  ripple.add(line);
  scene.add(ripple);
  scenery.push(ripple);
}

const mountainMaterial = new THREE.MeshStandardMaterial({ color: "#283248", roughness: 1, flatShading: true });
for (let i = 0; i < 10; i += 1) {
  const side = i % 2 ? 1 : -1;
  const mountain = new THREE.Mesh(
    new THREE.ConeGeometry(20 + Math.random() * 22, 38 + Math.random() * 32, 5),
    mountainMaterial,
  );
  mountain.position.set(side * (45 + Math.random() * 75), 15, -230 - i * 19);
  mountain.rotation.y = Math.random() * Math.PI;
  mountain.castShadow = false;
  scene.add(mountain);
}

for (let i = 0; i < 34; i += 1) {
  const side = i % 2 ? 1 : -1;
  const reflector = new THREE.Group();
  reflector.position.set(side * 6.95, 0.16, -275 + i * 11);
  const color = i % 3 === 0 ? "#65e8df" : "#ff667f";
  addBox(
    reflector,
    [0.12, 0.3, 0.2],
    new THREE.MeshBasicMaterial({ color }),
    [0, 0, 0],
    { castShadow: false },
  );
  scene.add(reflector);
  scenery.push(reflector);
}

for (let i = 0; i < 24; i += 1) {
  const z = -280 + i * 15;
  makePalm(i % 2 ? 1 : -1, z);
  if (i % 2 === 0) makeStreetLight(i % 4 === 0 ? 1 : -1, z - 7);
  if (i % 3 === 0) makeBuilding(i % 2 ? 1 : -1, z - 22);
  if (i % 6 === 0) makeBillboard(i % 12 === 0 ? -1 : 1, z - 3, i / 6);
  if (i % 8 === 0) makeGantry(z - 38);
}

const sun = new THREE.Mesh(
  new THREE.SphereGeometry(9, 24, 16),
  new THREE.MeshBasicMaterial({ color: "#ff927f", fog: false }),
);
sun.position.set(-48, 41, -190);
scene.add(sun);

const player = new THREE.Group();
scene.add(player);
let playerCar;

const traffic = [];
const TRAFFIC_SPECS = [
  { kind: "car", style: "muscle", color: "#b54462", minSpeed: 82, maxSpeed: 112 },
  { kind: "car", style: "coupe", color: "#62b9c9", minSpeed: 88, maxSpeed: 120 },
  { kind: "car", style: "electric", color: "#74bc91", minSpeed: 78, maxSpeed: 108 },
  { kind: "car", style: "hypercar", color: "#ddb34e", minSpeed: 100, maxSpeed: 132 },
  { kind: "car", style: "suv", color: "#8173ad", minSpeed: 68, maxSpeed: 98 },
  { kind: "car", style: "roadster", color: "#ee8359", minSpeed: 86, maxSpeed: 118 },
  { kind: "car", style: "rally", color: "#ece2b2", minSpeed: 76, maxSpeed: 106 },
  { kind: "car", style: "pickup", color: "#557da7", minSpeed: 64, maxSpeed: 94 },
  { kind: "car", style: "wagon", color: "#c56d81", minSpeed: 72, maxSpeed: 102 },
  { kind: "bus", color: "#e6a14e", minSpeed: 52, maxSpeed: 80 },
  { kind: "bus", color: "#53a7a4", minSpeed: 56, maxSpeed: 84 },
  { kind: "semi", color: "#5c7fbe", minSpeed: 48, maxSpeed: 76 },
  { kind: "semi", color: "#c65c62", minSpeed: 50, maxSpeed: 78 },
];

for (let index = 0; index < TRAFFIC_SPECS.length; index += 1) {
  const spec = TRAFFIC_SPECS[index];
  const mesh = spec.kind === "car"
    ? makeCar(spec.color, 0.88, true, 1, spec.style)
    : makeHeavyVehicle(spec.kind, spec.color);
  mesh.visible = false;
  scene.add(mesh);
  traffic.push({
    mesh,
    kind: spec.kind,
    minSpeed: spec.minSpeed,
    maxSpeed: spec.maxSpeed,
    lane: index % LANES.length,
    x: LANES[index % LANES.length],
    z: -55 - index * 23,
    speed: spec.minSpeed + Math.random() * (spec.maxSpeed - spec.minSpeed),
    laneChangeTimer: 2 + Math.random() * 4,
    laneChangeRate: spec.kind === "car" ? 0.78 : spec.kind === "bus" ? 0.48 : 0.38,
    laneChangeDuration: spec.kind === "car" ? 2.4 : spec.kind === "bus" ? 3.8 : 4.6,
    signalDuration: spec.kind === "car" ? 0.8 : 1.2,
    laneChangeState: "idle",
    targetLane: index % LANES.length,
    signalSide: 0,
    signalTimer: 0,
    scrapeCooldown: 0,
    active: false,
  });
}

const input = { left: false, right: false, brake: false, boost: false };
let playerX = 0;
let playerVelocityX = 0;
let running = false;
let runTime = 0;
let distance = 0;
let nearMisses = 0;
let lastMilestone = 0;
let speed = 0;
let cameraMode = "chase";
let runStats = null;
let nitroFuel = 0;
let shieldCharges = 0;
let lowrideActive = false;
let lowrideSparkTimer = 0;
const crashSparkGeometry = new THREE.OctahedronGeometry(0.1, 0);
const sparkGlowCanvas = document.createElement("canvas");
sparkGlowCanvas.width = 64;
sparkGlowCanvas.height = 64;
const sparkGlowContext = sparkGlowCanvas.getContext("2d");
const sparkGlowGradient = sparkGlowContext.createRadialGradient(32, 32, 1, 32, 32, 32);
sparkGlowGradient.addColorStop(0, "rgba(255,255,255,1)");
sparkGlowGradient.addColorStop(0.16, "rgba(255,242,184,0.96)");
sparkGlowGradient.addColorStop(0.46, "rgba(255,140,38,0.48)");
sparkGlowGradient.addColorStop(1, "rgba(255,73,30,0)");
sparkGlowContext.fillStyle = sparkGlowGradient;
sparkGlowContext.fillRect(0, 0, 64, 64);
const sparkGlowTexture = new THREE.CanvasTexture(sparkGlowCanvas);
sparkGlowTexture.colorSpace = THREE.SRGBColorSpace;
const sparkGlowMaterials = ["#ffad38", "#fff1b0", "#ff5736"].map((color) => new THREE.SpriteMaterial({
  map: sparkGlowTexture,
  color,
  blending: THREE.AdditiveBlending,
  transparent: true,
  depthWrite: false,
  toneMapped: false,
}));
const crashSparkMaterials = [
  new THREE.MeshBasicMaterial({ color: "#ffb84f", blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }),
  new THREE.MeshBasicMaterial({ color: "#fff1bd", blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }),
  new THREE.MeshBasicMaterial({ color: "#ff5d43", blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }),
];
const crashParticles = [];
let crashShakeTime = 0;
let toastTimer;
let lastFrame = 0;

function currentCar() {
  return CARS.find((car) => car.id === profile.selected) ?? CARS[0];
}

function bankText(amount) {
  return `$${Math.floor(amount).toLocaleString("en-US")}`;
}

function currentBuild() {
  profile.builds ??= {};
  profile.builds[profile.selected] ??= emptyBuild();
  return profile.builds[profile.selected];
}

function currentStats() {
  const car = currentCar();
  const build = currentBuild();
  return {
    topSpeed: car.topSpeed + build.engine * 10,
    handling: car.handling + build.tires * 0.13,
    brakeSpeed: Math.max(34, 68 - build.brakes * 10),
    nitroCapacity: build.nitro * 2.5,
    nitroBoost: 10 + build.nitro * 5,
    armor: build.armor,
  };
}

let activeShopTab = "cars";

function showShopTab(tab) {
  activeShopTab = tab;
  for (const button of document.querySelectorAll("[data-shop-tab]")) {
    const active = button.dataset.shopTab === tab;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
  }
  for (const panel of document.querySelectorAll(".shop-panel")) {
    panel.hidden = panel.id !== `garage-panel-${tab}`;
  }
}

function renderUpgradeShop() {
  const build = currentBuild();
  const stats = currentStats();
  const selectedCar = currentCar();
  document.querySelector("#build-summary").innerHTML =
    `<span>${selectedCar.name} · ${selectedCar.style.toUpperCase()}</span><strong>${stats.topSpeed} MPH · ${Math.round(stats.handling * 100)}% GRIP</strong>`;
  const upgradeShop = document.querySelector("#upgrade-shop");
  upgradeShop.replaceChildren();
  for (const upgrade of UPGRADES) {
    const level = build[upgrade.id];
    const maxed = level >= upgrade.costs.length;
    const cost = upgrade.costs[level];
    const item = document.createElement("button");
    item.type = "button";
    item.className = "shop-item";
    item.disabled = maxed;
    item.innerHTML =
      `<strong>${upgrade.name} <small>LV ${level}/${upgrade.costs.length}</small></strong>` +
      `<small>${upgrade.description}</small>` +
      `<span class="shop-action${!maxed && profile.bank >= cost ? " affordable" : ""}">${maxed ? "MAXED" : bankText(cost)}</span>`;
    item.addEventListener("click", () => {
      if (profile.bank < cost) {
        showToast(`NEED ${bankText(cost - profile.bank)} MORE`);
        return;
      }
      profile.bank -= cost;
      build[upgrade.id] += 1;
      saveGarage();
      showToast(`${upgrade.name.toUpperCase()} INSTALLED`);
      renderGarage();
    });
    upgradeShop.append(item);
  }

  const attachmentShop = document.querySelector("#attachment-shop");
  attachmentShop.replaceChildren();
  for (const attachment of ATTACHMENTS) {
    const owned = build.ownedAttachments.includes(attachment.id);
    const equipped = build.attachments.includes(attachment.id);
    const item = document.createElement("button");
    item.type = "button";
    item.className = "shop-item";
    item.innerHTML =
      `<strong>${attachment.name}</strong>` +
      `<small>${attachment.description}</small>` +
      `<span class="shop-action${equipped ? " equipped" : owned || profile.bank >= attachment.cost ? " affordable" : ""}">${equipped ? "REMOVE" : owned ? "EQUIP" : bankText(attachment.cost)}</span>`;
    item.addEventListener("click", () => {
      if (owned) {
        if (equipped) {
          build.attachments = build.attachments.filter((id) => id !== attachment.id);
        } else {
          build.attachments.push(attachment.id);
        }
      } else {
        if (profile.bank < attachment.cost) {
          showToast(`NEED ${bankText(attachment.cost - profile.bank)} MORE`);
          return;
        }
        profile.bank -= attachment.cost;
        build.ownedAttachments.push(attachment.id);
        build.attachments.push(attachment.id);
        showToast(`${attachment.name.toUpperCase()} PURCHASED`);
      }
      saveGarage();
      renderGarage();
    });
    attachmentShop.append(item);
  }
}

function renderGarage() {
  garage.replaceChildren();
  let ownedCount = 0;
  for (const car of CARS) {
    const owned = profile.owned.includes(car.id);
    const build = profile.builds[car.id] ?? emptyBuild();
    if (owned) ownedCount += 1;
    const option = document.createElement("button");
    option.type = "button";
    option.className = `car-option${car.id === profile.selected ? " selected" : ""}${owned ? "" : " locked"}`;
    option.setAttribute("aria-pressed", String(car.id === profile.selected));
    option.innerHTML = `<span class="car-swatch" style="background:${car.color};color:${car.color}"></span><span class="car-copy"><strong>${car.name}</strong><small>${car.style.toUpperCase()} · ${car.topSpeed + build.engine * 10} MPH</small></span><span class="car-action">${owned ? (car.id === profile.selected ? "SELECTED" : "SELECT") : bankText(car.cost)}</span>`;
    option.addEventListener("click", () => {
      if (owned) {
        profile.selected = car.id;
        saveGarage();
      } else if (profile.bank >= car.cost) {
        profile.bank -= car.cost;
        profile.owned.push(car.id);
        profile.selected = car.id;
        saveGarage();
        showToast(`${car.name.toUpperCase()} UNLOCKED`);
      } else {
        showToast(`NEED ${bankText(car.cost - profile.bank)} MORE`);
      }
      renderGarage();
    });
    garage.append(option);
  }
  document.querySelector("#garage-count").textContent = `${ownedCount} / ${CARS.length} CARS`;
  bankDisplay.textContent = bankText(profile.bank);
  renderUpgradeShop();
}

function showToast(text) {
  toast.textContent = text;
  toast.classList.add("visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 1700);
}

function spawnSparks(position, count, velocityFactory, options = {}) {
  const { lifetimeMin = 0.35, lifetimeMax = 0.8, spread = [0.4, 0.25, 0.4] } = options;
  for (let index = 0; index < count; index += 1) {
    const spark = new THREE.Mesh(
      crashSparkGeometry,
      crashSparkMaterials[index % crashSparkMaterials.length],
    );
    const glow = new THREE.Sprite(sparkGlowMaterials[index % sparkGlowMaterials.length]);
    glow.scale.setScalar(1 + Math.random() * 0.7);
    spark.add(glow);
    spark.position.copy(position);
    spark.position.x += (Math.random() - 0.5) * spread[0];
    spark.position.y += (Math.random() - 0.5) * spread[1];
    spark.position.z += (Math.random() - 0.5) * spread[2];
    const lifetime = lifetimeMin + Math.random() * (lifetimeMax - lifetimeMin);
    spark.userData.velocity = velocityFactory();
    spark.userData.spin = (Math.random() - 0.5) * 14;
    spark.userData.lifetime = lifetime;
    spark.userData.remaining = lifetime;
    scene.add(spark);
    crashParticles.push(spark);
  }
}

function triggerCrashEffect(trafficCar) {
  const impactPosition = new THREE.Vector3(
    (playerX + trafficCar.x) / 2,
    0.8,
    (player.position.z + trafficCar.z) / 2,
  );
  spawnSparks(
    impactPosition,
    48,
    () => new THREE.Vector3((Math.random() - 0.5) * 10, 1.5 + Math.random() * 5, (Math.random() - 0.5) * 8),
    { lifetimeMin: 0.45, lifetimeMax: 0.9, spread: [1.5, 0.9, 1.2] },
  );
  crashShakeTime = 0.8;
  crashFlash.classList.remove("active");
  void crashFlash.offsetWidth;
  crashFlash.classList.add("active");
}

function triggerScrapeSparks(trafficCar, side) {
  const contact = new THREE.Vector3(
    playerX - side * 0.95,
    0.3,
    (player.position.z + trafficCar.z) / 2,
  );
  spawnSparks(
    contact,
    14,
    () => new THREE.Vector3(side * (1.2 + Math.random() * 3.2), 0.4 + Math.random() * 2.4, (Math.random() - 0.5) * 4),
    { lifetimeMin: 0.28, lifetimeMax: 0.56, spread: [0.12, 0.16, 0.32] },
  );
}

function triggerLowrideSparks() {
  const side = Math.random() < 0.5 ? -1 : 1;
  const contact = new THREE.Vector3(
    playerX + side * (0.75 + Math.random() * 0.2),
    0.08,
    player.position.z + 0.35,
  );
  spawnSparks(
    contact,
    10,
    () => new THREE.Vector3((Math.random() - 0.5) * 2.4, 0.35 + Math.random() * 1.6, 2.2 + Math.random() * 3.5),
    { lifetimeMin: 0.22, lifetimeMax: 0.48, spread: [0.2, 0.08, 0.15] },
  );
}

function updateSparksAndShake(delta) {
  crashShakeTime = Math.max(0, crashShakeTime - delta);
  for (let index = crashParticles.length - 1; index >= 0; index -= 1) {
    const spark = crashParticles[index];
    spark.userData.remaining -= delta;
    spark.userData.velocity.y -= 9 * delta;
    spark.position.addScaledVector(spark.userData.velocity, delta);
    spark.rotation.x += spark.userData.spin * delta;
    spark.rotation.y += spark.userData.spin * delta * 0.7;
    spark.scale.setScalar(Math.max(0, spark.userData.remaining / spark.userData.lifetime));
    if (spark.userData.remaining <= 0) {
      scene.remove(spark);
      crashParticles.splice(index, 1);
    }
  }
}

function disposeVehicle(vehicle) {
  if (!vehicle) return;
  const sharedGeometries = new Set(boxGeometries.values());
  const geometries = new Set();
  const materialsToDispose = new Set();
  vehicle.traverse((object) => {
    if (object.geometry && !sharedGeometries.has(object.geometry)) geometries.add(object.geometry);
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (material && material !== plateMaterial) materialsToDispose.add(material);
    }
  });
  geometries.forEach((geometry) => geometry.dispose());
  materialsToDispose.forEach((material) => material.dispose());
  vehicle.removeFromParent();
}

function resetTraffic() {
  traffic.forEach((car, index) => {
    car.lane = (index + Math.floor(Math.random() * 3)) % LANES.length;
    car.x = LANES[car.lane];
    car.z = -55 - index * 23;
    car.speed = car.minSpeed + Math.random() * (car.maxSpeed - car.minSpeed);
    car.laneChangeTimer = 2 + Math.random() * 4;
    car.laneChangeState = "idle";
    car.targetLane = car.lane;
    car.signalSide = 0;
    car.signalTimer = 0;
    car.scrapeCooldown = 0;
    car.active = true;
    car.mesh.position.set(car.x, 0, car.z);
    car.mesh.rotation.set(0, 0, 0);
    car.mesh.visible = true;
  });
}

function beginRun() {
  for (const spark of crashParticles) scene.remove(spark);
  crashParticles.length = 0;
  crashShakeTime = 0;
  crashFlash.classList.remove("active");
  playerX = 0;
  playerVelocityX = 0;
  input.left = false;
  input.right = false;
  input.brake = false;
  input.boost = false;
  player.position.set(0, 0, 5);
  player.rotation.set(0, 0, 0);
  disposeVehicle(playerCar);
  playerCar = null;
  player.clear();
  const selectedCar = currentCar();
  const build = currentBuild();
  runStats = currentStats();
  playerCar = makeCar(selectedCar.color, 1, false, selectedCar.shape, selectedCar.style, build.attachments);
  player.add(playerCar);
  setLowride(false);
  distance = 0;
  runTime = 0;
  nearMisses = 0;
  lastMilestone = 0;
  nitroFuel = runStats.nitroCapacity;
  shieldCharges = runStats.armor;
  speed = 88;
  resetTraffic();
  distanceDisplay.textContent = "0.00";
  earningsDisplay.textContent = "$0";
  nitroFill.style.transform = `scaleX(${runStats.nitroCapacity > 0 ? 1 : 0})`;
  nitroLabel.textContent = runStats.nitroCapacity > 0 ? "READY" : "OFF";
  screen.hidden = true;
  screen.classList.remove("is-ending");
  document.body.classList.add("running");
  running = true;
  lastFrame = performance.now();
}

function calculatePayout() {
  const milestones = Math.floor(distance / 0.5);
  return Math.floor(distance * 180) + milestones * 35 + nearMisses * 12;
}

function finishRun() {
  if (!running) return;
  running = false;
  input.left = false;
  input.right = false;
  input.brake = false;
  input.boost = false;
  setLowride(false);
  document.body.classList.remove("running");
  const payout = calculatePayout();
  profile.bank += payout;
  saveGarage();
  bankDisplay.textContent = bankText(profile.bank);
  screen.hidden = false;
  screen.classList.add("is-ending");
  document.querySelector(".eyebrow").textContent = "RUN ENDED · COLLISION";
  document.querySelector("#game-title").innerHTML = `You crashed<br /><em>on the coast.</em>`;
  document.querySelector(".intro-copy").textContent =
    `${distance.toFixed(2)} miles · ${nearMisses} close ${nearMisses === 1 ? "call" : "calls"} · ${bankText(payout)} added to your garage.`;
  driveButton.innerHTML = `DRIVE AGAIN <span aria-hidden="true">→</span>`;
  renderGarage();
}

function toggleCamera() {
  cameraMode = cameraMode === "chase" ? "cockpit" : "chase";
  const isCockpit = cameraMode === "cockpit";
  cameraToggle.setAttribute("aria-pressed", String(isCockpit));
  cameraToggle.setAttribute(
    "aria-label",
    isCockpit ? "Switch to chase camera" : "Switch to first-person camera",
  );
  cameraToggle.innerHTML = `${isCockpit ? "DRIVER CAM" : "CHASE CAM"} <span aria-hidden="true">◉</span>`;
}

function updateBlinkers(vehicle, side, time) {
  const flashing = side !== 0 && Math.sin(time * Math.PI * 2.7) > 0;
  vehicle.userData.blinkers.left.forEach((lamp) => {
    lamp.visible = side < 0 && flashing;
  });
  vehicle.userData.blinkers.right.forEach((lamp) => {
    lamp.visible = side > 0 && flashing;
  });
}

function setLowride(active) {
  lowrideActive = active;
  lowrideSparkTimer = 0;
  if (playerCar) {
    playerCar.position.y = active ? -0.1 : 0;
    for (const wheel of playerCar.userData.wheels) {
      wheel.position.y = wheel.userData.rideHeight + (active ? 0.07 : 0);
    }
  }
  stanceToggle.classList.toggle("active", active);
  stanceToggle.setAttribute("aria-pressed", String(active));
  stanceToggle.setAttribute(
    "aria-label",
    active ? "Raise the car suspension" : "Lower the car and enable scrape sparks",
  );
}

function toggleLowride() {
  if (!running) return;
  setLowride(!lowrideActive);
  showToast(lowrideActive ? "LOWRIDE ON · SPARKS LIVE" : "SUSPENSION RAISED");
}

function recycleTrafficCar(car, minZ, maxZ) {
  car.z = minZ + Math.random() * (maxZ - minZ);
  car.lane = Math.floor(Math.random() * LANES.length);
  car.x = LANES[car.lane];
  car.speed = car.minSpeed + Math.random() * (car.maxSpeed - car.minSpeed);
  car.laneChangeTimer = 3 + Math.random() * 5;
  car.laneChangeState = "idle";
  car.targetLane = car.lane;
  car.signalSide = 0;
  car.signalTimer = 0;
  car.scrapeCooldown = 0;
  car.mesh.position.set(car.x, 0, car.z);
}

function handleKey(event, pressed) {
  const key = event.key.toLowerCase();
  if (["arrowleft", "arrowright", "arrowdown", " "].includes(key)) event.preventDefault();
  if (key === "v" && pressed && !event.repeat) toggleCamera();
  if (key === "l" && pressed && !event.repeat) toggleLowride();
  if (key === "arrowleft" || key === "a") input.left = pressed;
  if (key === "arrowright" || key === "d") input.right = pressed;
  if (key === "arrowdown" || key === "s") input.brake = pressed;
  if (key === " ") input.boost = pressed;
}

window.addEventListener("keydown", (event) => handleKey(event, true));
window.addEventListener("keyup", (event) => handleKey(event, false));
window.addEventListener("blur", () => {
  input.left = false;
  input.right = false;
  input.brake = false;
  input.boost = false;
});

for (const button of document.querySelectorAll("[data-steer]")) {
  const steer = (event, pressed) => {
    event.preventDefault();
    const direction = Number(button.dataset.steer);
    if (direction < 0) input.left = pressed;
    if (direction > 0) input.right = pressed;
  };
  button.addEventListener("pointerdown", (event) => {
    button.setPointerCapture(event.pointerId);
    steer(event, true);
  });
  button.addEventListener("pointerup", (event) => steer(event, false));
  button.addEventListener("pointercancel", (event) => steer(event, false));
  button.addEventListener("contextmenu", (event) => event.preventDefault());
}

const boostButton = document.querySelector("[data-boost]");
boostButton.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  boostButton.setPointerCapture(event.pointerId);
  input.boost = true;
});
for (const eventName of ["pointerup", "pointercancel"]) {
  boostButton.addEventListener(eventName, (event) => {
    event.preventDefault();
    input.boost = false;
  });
}
boostButton.addEventListener("contextmenu", (event) => event.preventDefault());

for (const button of document.querySelectorAll("[data-shop-tab]")) {
  button.addEventListener("click", () => showShopTab(button.dataset.shopTab));
}
showShopTab(activeShopTab);
cameraToggle.addEventListener("click", toggleCamera);
stanceToggle.addEventListener("click", toggleLowride);
driveButton.addEventListener("click", beginRun);
renderGarage();

function updateWorld(delta, travel) {
  for (const dash of dashGroups) {
    dash.position.z += travel;
    if (dash.position.z > 18) dash.position.z -= 240;
  }
  for (const rail of railSegments) {
    rail.position.z += travel;
    if (rail.position.z > 18) rail.position.z -= 260;
  }
  for (const object of scenery) {
    object.position.z += travel;
    if (object.position.z > 28) object.position.z -= 360;
  }
  for (const car of traffic) {
    if (!car.active) continue;
    car.scrapeCooldown = Math.max(0, car.scrapeCooldown - delta);
    const trafficTravel = car.speed * delta * 0.17;
    car.z += travel - trafficTravel;
    if (car.laneChangeState === "idle") {
      car.laneChangeTimer -= delta;
      if (car.laneChangeTimer <= 0) {
        const otherLanes = LANES.map((_, index) => index).filter((index) => index !== car.lane);
        if (Math.random() < 0.48) {
          car.targetLane = otherLanes[Math.floor(Math.random() * otherLanes.length)];
          car.signalSide = Math.sign(LANES[car.targetLane] - car.x);
          car.signalTimer = car.signalDuration;
          car.laneChangeState = "signaling";
        } else {
          car.laneChangeTimer = 2.5 + Math.random() * 4;
        }
      }
    } else {
      car.signalTimer -= delta;
      if (car.laneChangeState === "signaling" && car.signalTimer <= 0) {
        car.lane = car.targetLane;
        car.laneChangeState = "changing";
        car.signalTimer = car.laneChangeDuration;
      } else if (car.laneChangeState === "changing" && car.signalTimer <= 0) {
        car.laneChangeState = "idle";
        car.signalSide = 0;
        car.laneChangeTimer = 2.5 + Math.random() * 4;
      }
    }
    const previousX = car.x;
    car.x = THREE.MathUtils.damp(car.x, LANES[car.lane], car.laneChangeRate, delta);
    car.mesh.position.set(car.x, 0, car.z);
    const lateralSpeed = delta > 0 ? (car.x - previousX) / delta : 0;
    car.mesh.rotation.y = THREE.MathUtils.damp(car.mesh.rotation.y, -lateralSpeed * 0.025, 5, delta);
    for (const wheel of car.mesh.userData.wheels) wheel.rotation.x += trafficTravel / 0.39;
    car.mesh.position.y = Math.sin(runTime * 5 + car.lane) * 0.012;
    updateBlinkers(
      car.mesh,
      car.laneChangeState === "idle" ? 0 : car.signalSide,
      runTime,
    );
    if (car.z < -340) {
      recycleTrafficCar(car, -290, -210);
      continue;
    }

    const playerBounds = playerCar.userData.bounds;
    const trafficBounds = car.mesh.userData.bounds;
    const xDistance = Math.abs(car.x - playerX);
    const zDistance = Math.abs(car.z - player.position.z);
    const combinedWidth = (playerBounds.width + trafficBounds.width) / 2;
    const combinedLength = (playerBounds.length + trafficBounds.length) / 2;
    if (xDistance < combinedWidth && zDistance < combinedLength) {
      const xRatio = xDistance / combinedWidth;
      const zRatio = zDistance / combinedLength;
      if (xRatio > 0.5 && xRatio > zRatio) {
        const side = Math.sign(playerX - car.x) || 1;
        if (car.scrapeCooldown === 0) {
          triggerScrapeSparks(car, side);
          car.scrapeCooldown = 0.16;
        }
        if (playerVelocityX * side < 0) playerVelocityX *= 0.65;
        playerVelocityX += side * delta * 1.8;
        continue;
      }
      triggerCrashEffect(car);
      if (shieldCharges > 0) {
        shieldCharges -= 1;
        showToast(`IMPACT SHIELD  ${shieldCharges} LEFT`);
        recycleTrafficCar(car, -260, -145);
        continue;
      }
      finishRun();
      return;
    }
    if (car.z > player.position.z + combinedLength) {
      if (xDistance < combinedWidth + 1.1) {
        nearMisses += 1;
        showToast("CLOSE CALL  +$12");
      }
      recycleTrafficCar(car, -260, -145);
    }
  }
}

function renderFrame(now) {
  requestAnimationFrame(renderFrame);
  const delta = Math.min((now - lastFrame) / 1000 || 0, 0.05);
  lastFrame = now;
  if (running) {
    runTime += delta;
    const nitroActive = input.boost && !input.brake && nitroFuel > 0 && runStats.nitroCapacity > 0;
    if (nitroActive) nitroFuel = Math.max(0, nitroFuel - delta);
    else nitroFuel = Math.min(runStats.nitroCapacity, nitroFuel + delta * 0.22);
    const targetSpeed = nitroActive
      ? runStats.topSpeed + runStats.nitroBoost
      : input.brake ? runStats.brakeSpeed : runStats.topSpeed;
    speed = THREE.MathUtils.damp(speed, targetSpeed, input.brake ? 1.8 : nitroActive ? 1.35 : 0.55, delta);
    nitroFill.style.transform = `scaleX(${runStats.nitroCapacity > 0 ? nitroFuel / runStats.nitroCapacity : 0})`;
    nitroLabel.textContent = runStats.nitroCapacity > 0
      ? nitroActive ? "BOOST" : `${Math.ceil((nitroFuel / runStats.nitroCapacity) * 100)}%`
      : "OFF";
    distance += speed * delta / 3600;
    const steering = Number(input.right) - Number(input.left);
    const targetLateralSpeed = steering * 7.4 * runStats.handling;
    playerVelocityX = THREE.MathUtils.damp(
      playerVelocityX,
      targetLateralSpeed,
      steering ? 4.5 : 3.2,
      delta,
    );
    const maxX = ROAD_HALF_WIDTH - playerCar.userData.bounds.width / 2 - 0.25;
    playerX = THREE.MathUtils.clamp(playerX + playerVelocityX * delta, -maxX, maxX);
    if ((playerX === -maxX && playerVelocityX < 0) || (playerX === maxX && playerVelocityX > 0)) {
      playerVelocityX = 0;
    }
    player.position.x = playerX;
    player.rotation.z = THREE.MathUtils.damp(player.rotation.z, -steering * 0.065, 7, delta);
    player.rotation.y = THREE.MathUtils.damp(
      player.rotation.y,
      -steering * 0.1 - playerVelocityX * 0.025,
      5,
      delta,
    );
    playerCar.userData.tailLightMaterial.emissiveIntensity = input.brake ? 2.8 : 0.9;
    updateBlinkers(playerCar, steering, runTime);
    const roadTravel = speed * delta * 0.17;
    for (const wheel of playerCar.userData.wheels) wheel.rotation.x += roadTravel / 0.39;
    if (lowrideActive && speed > 25) {
      lowrideSparkTimer -= delta;
      if (lowrideSparkTimer <= 0) {
        triggerLowrideSparks();
        lowrideSparkTimer = 0.14;
      }
    }
    updateWorld(delta, roadTravel);
    speedDisplay.textContent = String(Math.round(speed)).padStart(3, "0");
    distanceDisplay.textContent = distance.toFixed(2);
    earningsDisplay.textContent = bankText(calculatePayout());
    const milestone = Math.floor(distance / 0.5);
    if (milestone > lastMilestone) {
      lastMilestone = milestone;
      showToast(`HALF MILE BONUS  +$35`);
    }
  }

  updateSparksAndShake(delta);
  const sway = running ? Math.sin(runTime * 1.35) * 0.16 : 0;
  const cockpit = cameraMode === "cockpit";
  if (cockpit) {
    camera.position.x = playerX - 0.35 + playerVelocityX * 0.025;
    camera.position.y = THREE.MathUtils.damp(camera.position.y, 1.16, 9, delta);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, player.position.z + 0.25, 9, delta);
    camera.lookAt(playerX - 0.35 + playerVelocityX * 0.07, 1.1, -38);
  } else {
    camera.position.x = player.position.x * 0.65 + sway;
    camera.position.y = THREE.MathUtils.damp(camera.position.y, 6.1, 2.3, delta);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, player.position.z + 7.5, 2.3, delta);
    camera.lookAt(player.position.x * 0.5, 0.8, player.position.z - 8);
  }
  const desiredFov = cockpit ? 100 : 61;
  const nextFov = THREE.MathUtils.damp(camera.fov, desiredFov, 4, delta);
  if (nextFov !== camera.fov) {
    camera.fov = nextFov;
    camera.updateProjectionMatrix();
  }
  if (crashShakeTime > 0) {
    const shake = (crashShakeTime / 0.8) * 0.34;
    camera.position.x += Math.sin(now * 0.09) * shake;
    camera.position.y += Math.cos(now * 0.12) * shake * 0.65;
  }
  pinkFill.position.z = 2 + Math.sin(now * 0.0004) * 2;
  renderer.render(scene, camera);
}

function resize() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}

window.addEventListener("resize", resize);
resize();
requestAnimationFrame(renderFrame);
