import {
  ACESFilmicToneMapping,
  AmbientLight,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DirectionalLight,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PMREMGenerator,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  Quaternion,
  SRGBColorSpace,
  Scene,
  Shape,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Material,
  type Texture,
  type WebGLRenderTarget,
} from "three";
import {
  BRICK_COUNT,
  clamp01,
  evaluateTimeline,
  lerp,
  type TimelineAct,
} from "./timeline";

export interface PaymentSplits {
  repaidShare: number;
  emergencyShare: number;
  netShare: number;
}

/** A 3D point projected to canvas CSS pixels, used to pin HTML labels. */
export interface SceneAnchor {
  x: number;
  y: number;
  opacity: number;
}

export interface SceneFrame {
  act: TimelineAct;
  handoff: number;
  anchors: { repaid: SceneAnchor; emergency: SceneAnchor; net: SceneAnchor };
}

export interface HeroSceneController {
  update: (progress: number, elapsedSeconds: number) => SceneFrame;
  resize: (width: number, height: number) => void;
  setSplits: (splits: PaymentSplits) => void;
  /** Pointer position normalized to -1..1 on both axes. */
  setPointer: (x: number, y: number) => void;
  dispose: () => void;
}

const PALETTE = {
  ink: 0x0b1626,
  inkSoft: 0x1b2a40,
  inkStream: 0x2c4466,
  coral: 0xe8715a,
  bone: 0xfaf7f2,
  boneWarm: 0xfffdf8,
  mist: 0xe9e1d3,
  success: 0x12a36b,
} as const;

const MARK_SCALE = 0.01;
const MARK_RADIUS = 22 * MARK_SCALE;
const MARK_CENTER_X = 254;
const MARK_CENTER_Y = 290;

function svgPointToWorld(x: number, y: number, z: number = 0): Vector3 {
  return new Vector3(
    (x - MARK_CENTER_X) * MARK_SCALE,
    -(y - MARK_CENTER_Y) * MARK_SCALE,
    z,
  );
}

function createRoundedRectShape(
  width: number,
  height: number,
  radius: number,
): Shape {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw, hh);
  const shape = new Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

function createSoftParticleTexture(): CanvasTexture {
  const size = 32;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, "rgba(255, 255, 255, 1)");
    grad.addColorStop(0.4, "rgba(255, 255, 255, 0.7)");
    grad.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function buildStudioEnvironment(renderer: WebGLRenderer): WebGLRenderTarget {
  const pmrem = new PMREMGenerator(renderer);
  const envScene = new Scene();
  envScene.background = new Color(PALETTE.bone);

  const panelGeo = new PlaneGeometry(8, 8);
  const warmMat = new MeshBasicMaterial({ color: 0xfff5ec });
  const coralMat = new MeshBasicMaterial({ color: 0xf4a898 });
  const coolMat = new MeshBasicMaterial({ color: 0xd8e4f2 });

  const topPanel = new Mesh(panelGeo, warmMat);
  topPanel.position.set(0, 6, 0);
  topPanel.rotation.x = Math.PI / 2;
  envScene.add(topPanel);

  const leftPanel = new Mesh(panelGeo, coralMat);
  leftPanel.position.set(-6, 1, 2);
  leftPanel.rotation.y = Math.PI / 2;
  envScene.add(leftPanel);

  const rightPanel = new Mesh(panelGeo, coolMat);
  rightPanel.position.set(6, 0, 2);
  rightPanel.rotation.y = -Math.PI / 2;
  envScene.add(rightPanel);

  const envRT = pmrem.fromScene(envScene, 0.04);

  panelGeo.dispose();
  warmMat.dispose();
  coralMat.dispose();
  coolMat.dispose();
  pmrem.dispose();

  return envRT;
}

interface BrickSpec {
  target: Vector3;
  startOffset: Vector3;
  startRotZ: number;
  tone: "coral" | "bone" | "inkSoft";
}

// Running-bond facade that fills the space under the roof stroke of the mark,
// centered on the house (x = -0.30). Rows go bottom-up so they stack in order.
const BRICK_ROWS: ReadonlyArray<{ y: number; xs: readonly number[] }> = [
  { y: -1.2, xs: [-1.23, -0.61, 0.01, 0.63] },
  { y: -0.9, xs: [-0.92, -0.3, 0.32] },
  { y: -0.6, xs: [-1.23, -0.61, 0.01, 0.63] },
  { y: -0.3, xs: [-0.92, -0.3, 0.32] },
  { y: 0.0, xs: [-0.61, 0.01] },
  { y: 0.3, xs: [-0.3] },
];
const BRICK_Z = -0.42;
const CORAL_BRICKS = new Set([5, 11, 16]);

const BRICK_SPECS: BrickSpec[] = BRICK_ROWS.flatMap((row) =>
  row.xs.map((x) => ({ x, y: row.y })),
).map(({ x, y }, i) => ({
  target: new Vector3(x, y, BRICK_Z),
  startOffset: new Vector3(
    Math.sin(i * 2.3) * 0.45,
    1.55 + (i % 3) * 0.22,
    Math.cos(i * 1.7) * 0.35,
  ),
  startRotZ: Math.sin(i * 3.1) * 0.28,
  tone: CORAL_BRICKS.has(i) ? "coral" : i < 4 ? "inkSoft" : "bone",
}));

export function createHeroScene(
  canvas: HTMLCanvasElement,
  initialSplits: PaymentSplits,
): HeroSceneController {
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const textures: Texture[] = [];
  const renderTargets: WebGLRenderTarget[] = [];

  const trackGeo = <T extends BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  let splits: PaymentSplits = { ...initialSplits };

  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.setClearColor(PALETTE.bone, 0);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  const scene = new Scene();
  const envRT = buildStudioEnvironment(renderer);
  renderTargets.push(envRT);
  scene.environment = envRT.texture;

  const camera = new PerspectiveCamera(
    36,
    Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
    0.1,
    50,
  );
  camera.position.set(0.35, 0.45, 6.8);

  // Lighting matching brand/render_mark.py warmth
  const ambientLight = new AmbientLight(PALETTE.bone, 0.85);
  scene.add(ambientLight);

  const keyLight = new DirectionalLight(0xfff6ec, 2.1);
  keyLight.position.set(-2.8, 4.2, 4.8);
  scene.add(keyLight);

  const fillLight = new DirectionalLight(0xe4ecf8, 0.85);
  fillLight.position.set(4.2, 0.8, 3.8);
  scene.add(fillLight);

  const rimLight = new DirectionalLight(0xffffff, 1.45);
  rimLight.position.set(1.6, 3.8, -3.5);
  scene.add(rimLight);

  const stageGroup = new Group();
  scene.add(stageGroup);

  const houseGroup = new Group();
  stageGroup.add(houseGroup);

  // --- Shared materials ---
  const inkMat = trackMat(
    new MeshStandardMaterial({
      color: PALETTE.ink,
      roughness: 0.3,
      metalness: 0.14,
    }),
  );
  const inkSoftMat = trackMat(
    new MeshStandardMaterial({
      color: PALETTE.inkSoft,
      roughness: 0.36,
      metalness: 0.12,
    }),
  );
  const coralMat = trackMat(
    new MeshStandardMaterial({
      color: PALETTE.coral,
      roughness: 0.38,
      metalness: 0.08,
      emissive: PALETTE.coral,
      emissiveIntensity: 0.12,
    }),
  );
  const boneMat = trackMat(
    new MeshStandardMaterial({
      color: PALETTE.mist,
      roughness: 0.42,
      metalness: 0.04,
    }),
  );

  // --- 1. DomesticPay procedural logo tubes (exact brand/mark.svg geometry) ---
  const markGroup = new Group();
  houseGroup.add(markGroup);

  const unitCylinder = trackGeo(
    new CylinderGeometry(MARK_RADIUS, MARK_RADIUS, 1, 18, 1, false),
  );
  const jointSphere = trackGeo(new SphereGeometry(MARK_RADIUS, 20, 14));
  const upAxis = new Vector3(0, 1, 0);

  const addTubeStroke = (
    points: Vector3[],
    material: Material,
    parent: Group,
  ) => {
    for (let i = 0; i < points.length; i++) {
      const cap = new Mesh(jointSphere, material);
      cap.position.copy(points[i]);
      parent.add(cap);

      if (i < points.length - 1) {
        const a = points[i];
        const b = points[i + 1];
        const delta = new Vector3().subVectors(b, a);
        const len = delta.length();
        const seg = new Mesh(unitCylinder, material);
        seg.position.copy(a).addScaledVector(delta, 0.5);
        seg.scale.set(1, len, 1);
        seg.quaternion.copy(
          new Quaternion().setFromUnitVectors(upAxis, delta.normalize()),
        );
        parent.add(seg);
      }
    }
  };

  const outerPts = [
    svgPointToWorld(112, 330),
    svgPointToWorld(232, 210),
    svgPointToWorld(336, 314),
  ];
  const innerPts = [
    svgPointToWorld(178, 384),
    svgPointToWorld(232, 330),
    svgPointToWorld(286, 384),
  ];
  const accentPts = [
    svgPointToWorld(330, 196, 0.18),
    svgPointToWorld(396, 262, 0.18),
  ];

  addTubeStroke(outerPts, inkMat, markGroup);
  addTubeStroke(innerPts, inkMat, markGroup);
  addTubeStroke(accentPts, coralMat, markGroup);

  // --- 2. Act 1: Coral salary droplet + soft ambient particles ---
  const apexWorld = svgPointToWorld(232, 210, 0.04);

  const dropletGeo = trackGeo(new SphereGeometry(0.16, 24, 18));
  const dropletMat = trackMat(
    new MeshStandardMaterial({
      color: PALETTE.coral,
      emissive: PALETTE.coral,
      emissiveIntensity: 1.1,
      roughness: 0.2,
      transparent: true,
      opacity: 1,
    }),
  );
  const dropletMesh = new Mesh(dropletGeo, dropletMat);
  dropletMesh.position.set(apexWorld.x, 2.5, apexWorld.z);
  stageGroup.add(dropletMesh);

  const haloGeo = trackGeo(new SphereGeometry(0.32, 18, 14));
  const haloMat = trackMat(
    new MeshBasicMaterial({
      color: PALETTE.coral,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    }),
  );
  const dropletHalo = new Mesh(haloGeo, haloMat);
  dropletMesh.add(dropletHalo);

  const dropletLight = new PointLight(PALETTE.coral, 1.5, 4.5);
  dropletMesh.add(dropletLight);

  // Ambient soft particles
  const particleCount = 44;
  const particlePositions = new Float32Array(particleCount * 3);
  const particleBase: Array<{
    x: number;
    y: number;
    z: number;
    phase: number;
    speed: number;
  }> = [];
  for (let i = 0; i < particleCount; i++) {
    const x = Math.sin(i * 1.73) * 2.7;
    const y = Math.cos(i * 2.11) * 1.75;
    const z = Math.sin(i * 3.07) * 1.1;
    particlePositions[i * 3] = x;
    particlePositions[i * 3 + 1] = y;
    particlePositions[i * 3 + 2] = z;
    particleBase.push({
      x,
      y,
      z,
      phase: i * 0.47,
      speed: 0.45 + (i % 5) * 0.14,
    });
  }
  const particleGeo = trackGeo(new BufferGeometry());
  particleGeo.setAttribute(
    "position",
    new Float32BufferAttribute(particlePositions, 3),
  );
  const particleTex = createSoftParticleTexture();
  textures.push(particleTex);
  const particleMat = trackMat(
    new PointsMaterial({
      color: PALETTE.coral,
      map: particleTex,
      size: 0.11,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      sizeAttenuation: true,
    }),
  );
  const particles = new Points(particleGeo, particleMat);
  stageGroup.add(particles);

  // --- 3. Act 2: Three light streams + Glass Jar with transmission ---
  const streamsGroup = new Group();
  stageGroup.add(streamsGroup);

  const repaidCurve = new CatmullRomCurve3([
    apexWorld.clone().setZ(0.3),
    new Vector3(-0.95, 0.72, 0.55),
    new Vector3(-1.7, 0.2, 0.6),
    new Vector3(-2.1, -0.45, 0.5),
  ]);

  const emergencyCurve = new CatmullRomCurve3([
    apexWorld.clone().setZ(0.3),
    new Vector3(0.55, 0.95, 0.6),
    new Vector3(1.3, 0.62, 0.55),
    new Vector3(1.66, 0.02, 0.3),
  ]);

  const netCurve = new CatmullRomCurve3([
    apexWorld.clone().setZ(0.3),
    new Vector3(-0.08, 0.1, 0.7),
    new Vector3(-0.2, -0.7, 0.95),
    new Vector3(-0.3, -1.4, 1.0),
  ]);

  const repaidStreamMat = trackMat(
    new MeshStandardMaterial({
      color: PALETTE.ink,
      emissive: PALETTE.inkStream,
      emissiveIntensity: 0.35,
      roughness: 0.25,
      transparent: true,
      opacity: 0,
    }),
  );
  // Savings are money green; the net keeps the coral of the salary drop.
  const emergencyStreamMat = trackMat(
    new MeshStandardMaterial({
      color: PALETTE.success,
      emissive: PALETTE.success,
      emissiveIntensity: 0.95,
      roughness: 0.2,
      transparent: true,
      opacity: 0,
    }),
  );
  const netStreamMat = trackMat(
    new MeshStandardMaterial({
      color: PALETTE.coral,
      emissive: PALETTE.coral,
      emissiveIntensity: 0.45,
      roughness: 0.18,
      transparent: true,
      opacity: 0,
    }),
  );

  const repaidTube = new Mesh(
    trackGeo(new TubeGeometry(repaidCurve, 48, 0.05, 12, false)),
    repaidStreamMat,
  );
  const emergencyTube = new Mesh(
    trackGeo(new TubeGeometry(emergencyCurve, 48, 0.055, 12, false)),
    emergencyStreamMat,
  );
  const netTube = new Mesh(
    trackGeo(new TubeGeometry(netCurve, 48, 0.065, 12, false)),
    netStreamMat,
  );
  streamsGroup.add(repaidTube, emergencyTube, netTube);

  const beadGeo = trackGeo(new SphereGeometry(0.068, 14, 12));
  interface StreamBead {
    mesh: Mesh;
    curve: CatmullRomCurve3;
    offset: number;
    mat: MeshStandardMaterial;
  }
  const streamBeads: StreamBead[] = [];
  const registerBeads = (
    curve: CatmullRomCurve3,
    mat: MeshStandardMaterial,
    count: number,
  ) => {
    for (let i = 0; i < count; i++) {
      const mesh = new Mesh(beadGeo, mat);
      streamsGroup.add(mesh);
      streamBeads.push({ mesh, curve, offset: i / count, mat });
    }
  };
  registerBeads(repaidCurve, repaidStreamMat, 3);
  registerBeads(emergencyCurve, emergencyStreamMat, 3);
  registerBeads(netCurve, netStreamMat, 3);

  // Glass Jar (LatheGeometry + MeshPhysicalMaterial with transmission)
  const jarGroup = new Group();
  jarGroup.position.set(1.66, -0.68, 0.22);
  stageGroup.add(jarGroup);

  const jarProfile: Vector2[] = [
    new Vector2(0.01, 0.0),
    new Vector2(0.36, 0.0),
    new Vector2(0.44, 0.06),
    new Vector2(0.44, 0.72),
    new Vector2(0.35, 0.86),
    new Vector2(0.35, 0.96),
    new Vector2(0.4, 1.0),
    new Vector2(0.36, 1.02),
  ];
  const jarGeo = trackGeo(new LatheGeometry(jarProfile, 30));
  const jarGlassMat = trackMat(
    new MeshPhysicalMaterial({
      color: PALETTE.bone,
      transmission: 0.92,
      ior: 1.48,
      thickness: 0.36,
      roughness: 0.08,
      metalness: 0.0,
      clearcoat: 0.7,
      clearcoatRoughness: 0.1,
      transparent: true,
      opacity: 0,
    }),
  );
  const jarMesh = new Mesh(jarGeo, jarGlassMat);
  jarGroup.add(jarMesh);

  const liquidHeightMax = 0.68;
  const liquidGeo = trackGeo(
    new CylinderGeometry(0.37, 0.37, liquidHeightMax, 24),
  );
  liquidGeo.translate(0, liquidHeightMax / 2, 0);
  const liquidMat = trackMat(
    new MeshStandardMaterial({
      color: PALETTE.success,
      emissive: PALETTE.success,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      transparent: true,
      opacity: 0,
    }),
  );
  const liquidMesh = new Mesh(liquidGeo, liquidMat);
  liquidMesh.position.y = 0.05;
  liquidMesh.scale.y = 0.02;
  jarGroup.add(liquidMesh);

  const jarLight = new PointLight(PALETTE.success, 0, 2.8);
  jarLight.position.set(0, 0.45, 0.15);
  jarGroup.add(jarLight);

  // --- 4. Act 3: Rounded bricks that stack into the house ---
  const brickShape = createRoundedRectShape(0.54, 0.22, 0.045);
  const brickGeo = trackGeo(
    new ExtrudeGeometry(brickShape, {
      depth: 0.26,
      bevelEnabled: true,
      bevelThickness: 0.032,
      bevelSize: 0.032,
      bevelSegments: 2,
    }),
  );
  brickGeo.center();

  const brickGroup = new Group();
  houseGroup.add(brickGroup);

  const brickMaterialByTone: Record<BrickSpec["tone"], MeshStandardMaterial> = {
    inkSoft: inkSoftMat,
    coral: coralMat,
    bone: boneMat,
  };

  const brickMeshes: Mesh[] = BRICK_SPECS.slice(0, BRICK_COUNT).map((spec) => {
    const mesh = new Mesh(brickGeo, brickMaterialByTone[spec.tone]);
    mesh.position.copy(spec.target);
    mesh.scale.setScalar(0.001);
    mesh.visible = false;
    brickGroup.add(mesh);
    return mesh;
  });

  // --- 5. Act 4: Passport Credential Backing Plate ---
  const cardPlateGroup = new Group();
  cardPlateGroup.position.set(0, -0.16, -0.72);
  houseGroup.add(cardPlateGroup);

  const cardShape = createRoundedRectShape(3.65, 2.38, 0.22);
  const cardPlateGeo = trackGeo(
    new ExtrudeGeometry(cardShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
    }),
  );
  cardPlateGeo.center();

  const cardPlateMat = trackMat(
    new MeshStandardMaterial({
      color: PALETTE.inkSoft,
      roughness: 0.34,
      metalness: 0.18,
      transparent: true,
      opacity: 0,
    }),
  );
  const cardPlateMesh = new Mesh(cardPlateGeo, cardPlateMat);
  cardPlateGroup.add(cardPlateMesh);

  const cardAccentShape = createRoundedRectShape(3.35, 0.08, 0.03);
  const cardAccentGeo = trackGeo(
    new ExtrudeGeometry(cardAccentShape, {
      depth: 0.02,
      bevelEnabled: false,
    }),
  );
  cardAccentGeo.center();
  const cardAccentMat = trackMat(
    new MeshBasicMaterial({
      color: PALETTE.coral,
      transparent: true,
      opacity: 0,
    }),
  );
  const cardAccentMesh = new Mesh(cardAccentGeo, cardAccentMat);
  cardAccentMesh.position.set(0, -0.94, 0.048);
  cardPlateGroup.add(cardAccentMesh);

  const passportRimLight = new PointLight(PALETTE.coral, 0, 6);
  passportRimLight.position.set(0, 0.2, 2.2);
  stageGroup.add(passportRimLight);

  const tempPoint = new Vector3();
  const anchorPoint = new Vector3();
  const inkColor = new Color(PALETTE.ink);
  const boneColor = new Color(PALETTE.bone);
  const mistColor = new Color(PALETTE.mist);
  const repaidEnd = repaidCurve.getPoint(1);
  const netEnd = netCurve.getPoint(1);
  const jarTop = new Vector3(0, 1.12, 0);
  const pointerTarget = new Vector2(0, 0);
  const pointer = new Vector2(0, 0);
  let viewWidth = 1;
  let viewHeight = 1;
  let lastElapsed = 0;
  let disposed = false;

  const project = (
    local: Vector3,
    parent: Group,
    opacity: number,
  ): SceneAnchor => {
    anchorPoint.copy(local).applyMatrix4(parent.matrixWorld).project(camera);
    return {
      x: (anchorPoint.x + 1) * 0.5 * viewWidth,
      y: (1 - anchorPoint.y) * 0.5 * viewHeight,
      opacity: anchorPoint.z < 1 ? opacity : 0,
    };
  };

  const hiddenAnchor: SceneAnchor = { x: 0, y: 0, opacity: 0 };

  const update = (progress: number, elapsedSeconds: number): SceneFrame => {
    if (disposed) {
      return {
        act: 1,
        handoff: 0,
        anchors: {
          repaid: hiddenAnchor,
          emergency: hiddenAnchor,
          net: hiddenAnchor,
        },
      };
    }

    const t = evaluateTimeline(progress, brickMeshes.length);
    const dt = Math.min(0.1, Math.max(0, elapsedSeconds - lastElapsed));
    lastElapsed = elapsedSeconds;
    pointer.lerp(pointerTarget, 1 - Math.exp(-dt * 3.2));

    stageGroup.position.set(0, 0.05, 0);

    // The mark turns bone in act 4 so it reads on the ink section (like mark-light.svg).
    inkMat.color.copy(inkColor).lerp(boneColor, t.act4.morph * 0.9);
    boneMat.color.copy(mistColor).lerp(boneColor, t.act4.morph);

    // Logo reveal & floating idle motion
    const floatY = Math.sin(elapsedSeconds * 1.4) * 0.03 * (1 - t.act4.morph);
    markGroup.scale.setScalar(t.act1.markScale);
    markGroup.position.y = floatY;

    // House + logo rotation and Act 4 credential flattening
    houseGroup.scale.z = t.act4.flattenZ;
    houseGroup.rotation.y =
      t.act4.groupRotationY +
      Math.sin(elapsedSeconds * 0.7) * 0.03 * (1 - t.act4.morph);
    houseGroup.rotation.x =
      t.act4.groupRotationX - pointer.y * 0.06 * (1 - t.act4.morph);
    houseGroup.rotation.y += pointer.x * 0.12 * (1 - t.act4.morph);

    // Act 1: Droplet & ambient particles
    dropletMesh.visible = t.act1.dropOpacity > 0.01;
    if (dropletMesh.visible) {
      const idleBob =
        Math.sin(elapsedSeconds * 2.1) * 0.05 * (1 - t.act1.dropProgress);
      dropletMesh.position.set(
        apexWorld.x,
        t.act1.dropY + idleBob,
        apexWorld.z + 0.05,
      );
      const pulseScale = 1 + t.act1.impactPulse * 0.35;
      dropletMesh.scale.setScalar(pulseScale);
      dropletMat.opacity = t.act1.dropOpacity;
      haloMat.opacity = 0.18 * t.act1.dropOpacity + t.act1.impactPulse * 0.22;
      dropletLight.intensity = 1.4 * t.act1.dropOpacity;
    }

    const posAttr = particleGeo.getAttribute("position");
    for (let i = 0; i < particleCount; i++) {
      const b = particleBase[i];
      posAttr.setXYZ(
        i,
        b.x + Math.sin(elapsedSeconds * b.speed + b.phase) * 0.14,
        b.y + Math.cos(elapsedSeconds * b.speed * 0.8 + b.phase) * 0.16,
        b.z,
      );
    }
    posAttr.needsUpdate = true;
    particleMat.opacity = lerp(0.55, 0.22, t.act4.morph);

    // Act 2: Three light streams proportional to real payment split
    const repaidWeight = 0.65 + clamp01(splits.repaidShare) * 0.9;
    const emergencyWeight = 0.7 + clamp01(splits.emergencyShare) * 1.05;
    const netWeight = 0.8 + clamp01(splits.netShare) * 0.85;

    streamsGroup.visible = t.act2.streamStrength > 0.01;
    if (streamsGroup.visible) {
      repaidStreamMat.opacity = t.act2.repaidFlow * 0.9;
      emergencyStreamMat.opacity = t.act2.emergencyFlow * 0.95;
      netStreamMat.opacity = t.act2.netFlow * 0.92;

      repaidTube.scale.setScalar(1);
      emergencyTube.scale.setScalar(1);
      netTube.scale.setScalar(1);

      for (const bead of streamBeads) {
        const flow =
          bead.curve === repaidCurve
            ? t.act2.repaidFlow
            : bead.curve === emergencyCurve
              ? t.act2.emergencyFlow
              : t.act2.netFlow;
        const speed =
          bead.curve === repaidCurve
            ? 0.45 * repaidWeight
            : bead.curve === emergencyCurve
              ? 0.48 * emergencyWeight
              : 0.52 * netWeight;
        const u = (elapsedSeconds * speed + bead.offset) % 1;
        bead.curve.getPointAt(u, tempPoint);
        bead.mesh.position.copy(tempPoint);
        bead.mesh.visible = flow > 0.05;
        const sizeBoost =
          bead.curve === repaidCurve
            ? repaidWeight
            : bead.curve === emergencyCurve
              ? emergencyWeight
              : netWeight;
        bead.mesh.scale.setScalar(0.85 + 0.35 * sizeBoost);
      }
    }

    // Act 2: Glass jar + emergency liquid level proportional to real emergency ratio
    jarGroup.visible = t.act2.jarOpacity > 0.01;
    if (jarGroup.visible) {
      jarGlassMat.opacity = t.act2.jarOpacity;
      liquidMat.opacity = t.act2.jarOpacity * 0.92;
      const targetFill = clamp01(0.24 + splits.emergencyShare * 1.45);
      const currentFill = Math.max(0.02, targetFill * t.act2.jarFill);
      liquidMesh.scale.y = currentFill;
      jarLight.intensity = t.act2.jarOpacity * currentFill * 1.4;
      jarGroup.rotation.y = Math.sin(elapsedSeconds * 0.6) * 0.08;
    }

    // Act 3: Bricks assemble the 3D house
    brickGroup.visible = t.act3.houseVisibility > 0.01;
    if (brickGroup.visible) {
      for (let i = 0; i < brickMeshes.length; i++) {
        const mesh = brickMeshes[i];
        const spec = BRICK_SPECS[i];
        const bp = t.act3.brickProgresses[i] ?? 0;
        mesh.visible = bp > 0.01;
        if (mesh.visible) {
          mesh.position.set(
            lerp(spec.target.x + spec.startOffset.x, spec.target.x, bp),
            lerp(spec.target.y + spec.startOffset.y, spec.target.y, bp),
            lerp(spec.target.z + spec.startOffset.z, spec.target.z, bp),
          );
          mesh.rotation.z = lerp(spec.startRotZ, 0, bp);
          mesh.scale.setScalar(lerp(0.35, 1.0, bp));
        }
      }
    }

    // Act 4: Credential backing plate & glow
    cardPlateGroup.visible = t.act4.cardPlateOpacity > 0.01;
    if (cardPlateGroup.visible) {
      cardPlateMat.opacity = t.act4.cardPlateOpacity * 0.94;
      cardAccentMat.opacity = t.act4.cardPlateOpacity;
      const plateScale = lerp(0.86, 1.0, t.act4.cardPlateOpacity);
      cardPlateGroup.scale.set(plateScale, plateScale, 1);
    }
    passportRimLight.intensity = t.act4.passportGlow * 1.5;

    // Camera choreography. Narrow (portrait) stages dolly out so the streams fit,
    // and the pointer orbits the camera a little for parallax.
    const halfFov = (camera.fov * Math.PI) / 360;
    const fit = Math.max(1, 2.75 / (Math.tan(halfFov) * camera.aspect * 7.2));
    const orbit = 1 - t.act4.morph * 0.7;
    camera.position.set(
      t.camera.x + pointer.x * 0.45 * orbit,
      t.camera.y - pointer.y * 0.28 * orbit,
      t.camera.z * fit,
    );
    camera.lookAt(t.camera.lookX, t.camera.lookY, t.camera.lookZ);

    renderer.render(scene, camera);

    const labels = streamsGroup.visible;
    return {
      act: t.act,
      handoff: t.act4.handoff,
      anchors: {
        repaid: labels
          ? project(repaidEnd, streamsGroup, t.act2.repaidFlow)
          : hiddenAnchor,
        emergency: jarGroup.visible
          ? project(
              jarTop,
              jarGroup,
              Math.min(t.act2.emergencyFlow, t.act2.jarOpacity),
            )
          : hiddenAnchor,
        net: labels
          ? project(netEnd, streamsGroup, t.act2.netFlow)
          : hiddenAnchor,
      },
    };
  };

  const resize = (width: number, height: number) => {
    if (disposed) return;
    const safeW = Math.max(1, width);
    const safeH = Math.max(1, height);
    viewWidth = safeW;
    viewHeight = safeH;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(safeW, safeH, false);
    camera.aspect = safeW / safeH;
    camera.updateProjectionMatrix();
  };

  const setSplits = (next: PaymentSplits) => {
    splits = { ...next };
  };

  const setPointer = (x: number, y: number) => {
    pointerTarget.set(
      Math.max(-1, Math.min(1, x)),
      Math.max(-1, Math.min(1, y)),
    );
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    for (const geo of geometries) geo.dispose();
    for (const mat of materials) mat.dispose();
    for (const tex of textures) tex.dispose();
    for (const rt of renderTargets) rt.dispose();
    renderer.dispose();
  };

  return { update, resize, setSplits, setPointer, dispose };
}
