export type TimelineAct = 1 | 2 | 3 | 4;

export interface CameraTarget {
  x: number;
  y: number;
  z: number;
  lookX: number;
  lookY: number;
  lookZ: number;
}

export interface TimelineState {
  progress: number;
  act: TimelineAct;
  act1: {
    dropProgress: number;
    dropY: number;
    dropOpacity: number;
    impactPulse: number;
    markScale: number;
  };
  act2: {
    streamStrength: number;
    repaidFlow: number;
    emergencyFlow: number;
    netFlow: number;
    jarOpacity: number;
    jarFill: number;
  };
  act3: {
    houseVisibility: number;
    brickProgresses: number[];
  };
  act4: {
    morph: number;
    flattenZ: number;
    cardPlateOpacity: number;
    groupRotationY: number;
    groupRotationX: number;
    passportGlow: number;
    /** 0..1: how much the HTML credential has replaced the 3D plate. */
    handoff: number;
  };
  camera: CameraTarget;
}

export const BRICK_COUNT = 17;

export function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function easeOutCubic(t: number): number {
  const clamped = clamp01(t);
  return 1 - Math.pow(1 - clamped, 3);
}

export function easeInOutCubic(t: number): number {
  const clamped = clamp01(t);
  return clamped < 0.5
    ? 4 * clamped * clamped * clamped
    : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
}

export function rangeProgress(value: number, start: number, end: number): number {
  if (end <= start) return value >= end ? 1 : 0;
  return clamp01((value - start) / (end - start));
}

export function resolveAct(progress: number): TimelineAct {
  if (progress < 0.24) return 1;
  if (progress < 0.54) return 2;
  if (progress < 0.8) return 3;
  return 4;
}

/**
 * Maps normalized native scroll progress (0..1) to the 4 narrative acts
 * with smooth easing and camera choreography.
 */
export function evaluateTimeline(
  rawProgress: number,
  brickCount: number = BRICK_COUNT,
): TimelineState {
  const p = clamp01(rawProgress);
  const act = resolveAct(p);

  // Act 1: Coral salary droplet descends onto the logo roof apex (-0.22, 0.80, 0).
  const dropPhase = easeInOutCubic(rangeProgress(p, 0.0, 0.24));
  const dropFadeOut = 1 - smoothstep(0.22, 0.3, p);
  const dropY = lerp(1.95, 0.84, dropPhase);
  const impactWindow = rangeProgress(p, 0.2, 0.32);
  const impactPulse = Math.sin(impactWindow * Math.PI);
  const markScale = lerp(0.92, 1.0, easeOutCubic(rangeProgress(p, 0.0, 0.18)));

  // Act 2: Droplet splits into 3 light streams + glass jar fills with coral emergency savings.
  const splitIn = smoothstep(0.22, 0.32, p);
  const splitOut = 1 - smoothstep(0.5, 0.6, p);
  const streamStrength = splitIn * splitOut;

  const repaidFlow = easeOutCubic(rangeProgress(p, 0.24, 0.44)) * splitOut;
  const emergencyFlow = easeOutCubic(rangeProgress(p, 0.26, 0.46)) * splitOut;
  const netFlow = easeOutCubic(rangeProgress(p, 0.28, 0.48)) * splitOut;

  const jarIn = smoothstep(0.22, 0.3, p);
  const jarOut = 1 - smoothstep(0.54, 0.64, p);
  const jarOpacity = jarIn * jarOut;
  const jarFill = easeInOutCubic(rangeProgress(p, 0.29, 0.52));

  // Act 3: Each payment stacks as a rounded block forming the 3D house.
  const houseVisibility = smoothstep(0.49, 0.56, p);
  const brickProgresses: number[] = [];
  const bricksStart = 0.53;
  const bricksSpan = 0.26;
  const staggerWindow = 0.09;

  for (let i = 0; i < brickCount; i++) {
    const ratio = brickCount > 1 ? i / (brickCount - 1) : 0;
    const start = bricksStart + ratio * (bricksSpan - staggerWindow);
    const end = start + staggerWindow;
    brickProgresses.push(easeOutCubic(rangeProgress(p, start, end)));
  }

  // Act 4: Completed house flattens and rotates into the passport credential.
  const morph = easeInOutCubic(rangeProgress(p, 0.78, 0.96));
  const flattenZ = lerp(1.0, 0.16, morph);
  const cardPlateOpacity = smoothstep(0.8, 0.92, p);
  const passportGlow = smoothstep(0.84, 0.98, p);
  const handoff = smoothstep(0.9, 0.985, p);

  // Subtle 3/4 hero angle in Acts 1-3, rotating straight to front credential in Act 4.
  const act2Swing = Math.sin(smoothstep(0.22, 0.56, p) * Math.PI) * 0.12;
  const act3Orbit = smoothstep(0.52, 0.78, p) * 0.18;
  const baseYaw = -0.32 + act2Swing + act3Orbit;
  const groupRotationY = lerp(baseYaw, 0.0, morph);
  const groupRotationX = lerp(0.14, 0.03, morph);

  // Camera keyframes blended smoothly across acts.
  const cam1To2 = smoothstep(0.2, 0.34, p);
  const cam2To3 = smoothstep(0.5, 0.64, p);
  const cam3To4 = smoothstep(0.76, 0.94, p);

  let camX = lerp(0.35, 0.1, cam1To2);
  let camY = lerp(0.45, 0.15, cam1To2);
  let camZ = lerp(6.8, 7.6, cam1To2);
  let lookX = lerp(0.05, 0.15, cam1To2);
  let lookY = lerp(-0.05, -0.25, cam1To2);
  const lookZ = 0;

  camX = lerp(camX, -0.25, cam2To3);
  camY = lerp(camY, 0.32, cam2To3);
  camZ = lerp(camZ, 7.2, cam2To3);
  lookX = lerp(lookX, 0.0, cam2To3);
  lookY = lerp(lookY, -0.22, cam2To3);

  camX = lerp(camX, 0.0, cam3To4);
  camY = lerp(camY, -0.05, cam3To4);
  camZ = lerp(camZ, 6.4, cam3To4);
  lookX = lerp(lookX, 0.0, cam3To4);
  lookY = lerp(lookY, -0.1, cam3To4);

  return {
    progress: p,
    act,
    act1: {
      dropProgress: dropPhase,
      dropY,
      dropOpacity: dropFadeOut,
      impactPulse,
      markScale,
    },
    act2: {
      streamStrength,
      repaidFlow,
      emergencyFlow,
      netFlow,
      jarOpacity,
      jarFill,
    },
    act3: {
      houseVisibility,
      brickProgresses,
    },
    act4: {
      morph,
      flattenZ,
      cardPlateOpacity,
      groupRotationY,
      groupRotationX,
      passportGlow,
      handoff,
    },
    camera: {
      x: camX,
      y: camY,
      z: camZ,
      lookX,
      lookY,
      lookZ,
    },
  };
}
