import { memo, useEffect, useMemo, useRef } from 'react';
import { motion, type MotionValue } from 'motion/react';

export type GataVariant = 'red' | 'white' | 'sky' | 'gold' | 'black' | 'pinkSquares';

interface GataSpec {
  id: string;
  variant: GataVariant;
  isFast: boolean;
  direction: 1 | -1; // 1 = left -> right, -1 = right -> left
  startY: number;
  endY: number;
  crossesBridge: boolean;
  patrolTurnX: number | null; // Used on wide screens when roaming lower bank without crossing river
  bridgeOffsetY: number;
  waveAmp1: number;
  waveAmp2: number;
  wavePhase1: number;
  wavePhase2: number;
  baseScale: number;
  duration: number;
  initialProgress: number;
  strideLengthPx: number;
  strideAmplitude: number;
  bobAmplitude: number;
  tailAmplitude: number;
  speedWobbleAmp: number;
  speedWobbleFreq: number;
}

// Plump, round, unmistakably feline silhouette (local space: paws rest at y = 0, facing +x)
const TORSO_HEAD_PATH =
  'M -22 -26 ' +
  'C -12 -31.5, 0 -31.5, 11 -29.5 ' +
  'C 15 -30, 17.5 -32.5, 18.5 -36 ' +
  'C 18.8 -40.5, 20 -44.5, 22 -45.5 ' +
  'C 24 -45.5, 25.2 -42, 25.5 -40 ' +
  'C 27 -42, 29 -45.5, 31 -45.8 ' +
  'C 32.8 -45, 33.2 -40.5, 32.5 -38 ' +
  'C 34.5 -36.5, 35.5 -34.2, 35.2 -32.2 ' +
  'C 35.0 -30.2, 33.2 -28.5, 30.2 -28.2 ' +
  'C 28.5 -27.8, 27.5 -26.5, 26.8 -24.5 ' +
  'C 28.2 -20.5, 27.2 -15.5, 24.0 -13.0 ' +
  'C 20.5 -10.8, 14.5 -10.5, 8.0 -10.8 ' +
  'C 0.0 -11.0, -8.5 -11.5, -14.5 -12.5 ' +
  'C -20.5 -13.5, -24.5 -16.5, -25.2 -21.0 ' +
  'C -25.6 -23.8, -24.2 -25.5, -22 -26 Z';

// Plush curved cat tail (pivots around -21, -25)
const TAIL_PATH =
  'M -21 -24 ' +
  'C -29 -28.5, -34 -37, -33 -45.5 ' +
  'C -32 -52, -26.5 -55.5, -21.5 -53.5 ' +
  'C -18.2 -52, -18.5 -48, -21.5 -48 ' +
  'C -23.8 -48, -26 -46.5, -26.5 -42 ' +
  'C -27 -35.5, -22.5 -29, -16.5 -25.5 Z';

// Cozy, shorter plump front leg: upper (shoulder pivot 20.5, -14.5) + paw (wrist pivot 20.5, -7)
const FRONT_UPPER_PATH =
  'M 17.0 -14.5 ' +
  'C 17.0 -17.5, 24.0 -17.5, 24.0 -14.5 ' +
  'C 23.8 -11.2, 23.2 -8.5, 22.8 -6.8 ' +
  'C 22.5 -5.5, 18.5 -5.5, 18.2 -6.8 ' +
  'C 17.8 -8.5, 17.2 -11.2, 17.0 -14.5 Z';

const FRONT_LOWER_PATH =
  'M 18.2 -7.0 ' +
  'C 18.2 -8.8, 22.8 -8.8, 22.8 -7.0 ' +
  'C 22.8 -4.5, 23.0 -2.4, 23.6 -1.1 ' +
  'C 24.2 -0.3, 25.8 -0.1, 25.5 0.1 ' +
  'C 25.0 0.4, 21.2 0.4, 19.4 -0.3 ' +
  'C 18.2 -0.8, 18.1 -3.8, 18.2 -7.0 Z';

// Plump rounded feline thigh (hip pivot -16.5, -14.5) + lower hind leg/paw (hock pivot -19.5, -7.2)
const BACK_UPPER_PATH =
  'M -22.0 -15.5 ' +
  'C -22.5 -19.8, -11.5 -19.8, -11.0 -14.5 ' +
  'C -11.0 -11.2, -14.8 -9.0, -17.5 -7.0 ' +
  'C -18.6 -5.8, -21.5 -6.0, -21.8 -7.5 ' +
  'C -22.2 -10.2, -22.2 -13.0, -22.0 -15.5 Z';

const BACK_LOWER_PATH =
  'M -21.6 -7.2 ' +
  'C -21.6 -9.0, -17.4 -9.0, -17.4 -7.2 ' +
  'C -17.0 -4.8, -16.6 -2.4, -16.0 -1.1 ' +
  'C -15.4 -0.3, -13.8 -0.1, -14.0 0.1 ' +
  'C -14.6 0.4, -18.6 0.4, -20.0 -0.3 ' +
  'C -21.0 -0.8, -21.4 -3.8, -21.6 -7.2 Z';

// Decorative squares placed along the chubby coat (clipped cleanly to TORSO_HEAD_PATH)
const PINK_SQUARES: Array<{ x: number; y: number; size: number; rot: number; shade: string }> = [
  { x: -21, y: -24, size: 3.6, rot: 14, shade: '#9D174D' },
  { x: -13, y: -27, size: 3.6, rot: -16, shade: '#831843' },
  { x: -4, y: -26, size: 3.9, rot: 22, shade: '#9D174D' },
  { x: 5, y: -27, size: 3.7, rot: -10, shade: '#831843' },
  { x: 14, y: -26, size: 3.7, rot: 16, shade: '#9D174D' },
  { x: -19, y: -17, size: 3.6, rot: -20, shade: '#831843' },
  { x: -10, y: -18, size: 3.8, rot: 10, shade: '#9D174D' },
  { x: 0, y: -17, size: 3.8, rot: 26, shade: '#831843' },
  { x: 10, y: -17, size: 3.7, rot: -12, shade: '#9D174D' },
  { x: 19, y: -19, size: 3.5, rot: 18, shade: '#831843' },
  { x: 22, y: -33, size: 2.9, rot: 14, shade: '#9D174D' },
];

const GATA_APPEARANCE: Record<
  GataVariant,
  { fill: string; farFill: string; stroke: string; strokeOpacity: number; eye: string }
> = {
  red: {
    fill: '#EF4444',
    farFill: '#B91C1C',
    stroke: '#FCA5A5',
    strokeOpacity: 0.45,
    eye: '#FEF08A',
  },
  white: {
    fill: '#FFFDF9',
    farFill: '#F3E8EE',
    stroke: '#FBCFE8',
    strokeOpacity: 0.55,
    eye: '#DB2777',
  },
  sky: {
    fill: '#1E3A8A',
    farFill: '#172554',
    stroke: '#93C5FD',
    strokeOpacity: 0.55,
    eye: '#FEF08A',
  },
  gold: {
    fill: 'url(#gataGoldGrad)',
    farFill: '#B45309',
    stroke: '#FEF08A',
    strokeOpacity: 0.6,
    eye: '#580D31',
  },
  black: {
    fill: '#110712',
    farFill: '#241126',
    stroke: '#F472B6',
    strokeOpacity: 0.58,
    eye: '#FACC15',
  },
  pinkSquares: {
    fill: '#F472B6',
    farFill: '#DB2777',
    stroke: '#FBCFE8',
    strokeOpacity: 0.45,
    eye: '#831843',
  },
};

// Distinct size tiers from petite kittens to big chonky cats
const SIZE_TIERS = [0.6, 0.72, 0.82, 0.92, 1.04, 1.16];

function rand(min: number, max: number) {
  return min + Math.random() * (max - min);
}

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface LowerThirdBounds {
  minX: number;
  maxX: number;
  safeMinY: number;
  safeMaxY: number;
}

/**
 * Computes the exact SVG coordinates of the lower third of the screen,
 * accounting for preserveAspectRatio="xMidYMid slice" on viewBox="0 0 1000 900".
 */
function getLowerThirdBounds(): LowerThirdBounds {
  if (typeof window === 'undefined') {
    return { minX: -95, maxX: 1095, safeMinY: 654, safeMaxY: 890 };
  }

  const vw = Math.max(window.innerWidth, 1);
  const vh = Math.max(window.innerHeight, 1);
  const scale = Math.max(vw / 1000, vh / 900);
  const visibleW = vw / scale;
  const visibleH = vh / scale;

  const minVisX = 500 - visibleW / 2;
  const maxVisX = 500 + visibleW / 2;
  const minVisY = 450 - visibleH / 2;
  const maxVisY = 450 + visibleH / 2;

  // Lower third of the actual visible screen
  const lowerThirdTop = minVisY + (maxVisY - minVisY) * (2 / 3);
  const lowerThirdBottom = maxVisY;

  // Reserve ~56 SVG units above paws so ears and plush tails stay inside the lower third
  const safeMinY = Math.min(lowerThirdTop + 56, lowerThirdBottom - 28);
  const safeMaxY = lowerThirdBottom - 8;

  return {
    minX: minVisX - 85,
    maxX: maxVisX + 85,
    safeMinY,
    safeMaxY,
  };
}

// Larger arched bridge deck spans x = 406 .. 654
const BRIDGE_LEFT_X = 406;
const BRIDGE_RIGHT_X = 654;

// Sample points matching the SVG river path in CaliAnimatedStage.tsx
const RIVER_PROFILE: Array<{ x: number; topY: number; bottomY: number }> = [
  { x: -80, topY: 422, bottomY: 444 },
  { x: 115, topY: 468, bottomY: 496 },
  { x: 240, topY: 512, bottomY: 546 },
  { x: 358, topY: 564, bottomY: 608 },
  { x: 406, topY: 589, bottomY: 636 },
  { x: 470, topY: 621, bottomY: 674 },
  { x: 530, topY: 646, bottomY: 706 },
  { x: 580, topY: 666, bottomY: 728 },
  { x: 654, topY: 694, bottomY: 762 },
  { x: 716, topY: 718, bottomY: 788 },
  { x: 848, topY: 766, bottomY: 840 },
  { x: 1000, topY: 805, bottomY: 888 },
  { x: 1090, topY: 822, bottomY: 912 },
];

function getRiverBoundsAtX(x: number): { topY: number; bottomY: number } {
  if (x <= RIVER_PROFILE[0].x) return RIVER_PROFILE[0];
  const last = RIVER_PROFILE[RIVER_PROFILE.length - 1];
  if (x >= last.x) return last;

  for (let i = 0; i < RIVER_PROFILE.length - 1; i += 1) {
    const a = RIVER_PROFILE[i];
    const b = RIVER_PROFILE[i + 1];
    if (x >= a.x && x <= b.x) {
      const t = (x - a.x) / (b.x - a.x);
      return {
        topY: a.topY + (b.topY - a.topY) * t,
        bottomY: a.bottomY + (b.bottomY - a.bottomY) * t,
      };
    }
  }
  return last;
}

// Exact walking surface of the larger bridge deck across x = 406..654
function getBridgeDeckY(x: number): number {
  const t = clamp((x - BRIDGE_LEFT_X) / (BRIDGE_RIGHT_X - BRIDGE_LEFT_X), 0, 1);
  // Quadratic Bézier matching bridgeDeckGrad roadway: (406, 674) -> ctrl (530, 646) -> (654, 662)
  const omt = 1 - t;
  return omt * omt * 674 + 2 * omt * t * 646 + t * t * 662;
}

function findMaxLowerBankX(bounds: LowerThirdBounds): number {
  let maxSafeX = bounds.minX;
  for (let x = bounds.minX; x <= bounds.maxX; x += 10) {
    const river = getRiverBoundsAtX(x);
    if (river.bottomY + 18 <= bounds.safeMaxY) {
      maxSafeX = x;
    }
  }
  return maxSafeX;
}

function pickDuration(isFast: boolean): number {
  // 2 cats stay at the current brisk speed (~9-11.8s), 4 cats walk noticeably slower (~19-26s)
  return isFast
    ? Number(rand(9.0, 11.8).toFixed(2))
    : Number(rand(19.0, 26.5).toFixed(2));
}

function createRandomRoute(
  bounds: LowerThirdBounds,
  isFast: boolean,
  existingScale?: number,
  existingDirection?: 1 | -1
): Omit<GataSpec, 'id' | 'variant' | 'initialProgress'> {
  const direction = existingDirection ?? (Math.random() < 0.5 ? 1 : -1);
  const spanY = Math.max(bounds.safeMaxY - bounds.safeMinY, 16);
  const waveMargin = spanY * 0.2;
  const innerMinY = bounds.safeMinY + waveMargin;
  const innerMaxY = bounds.safeMaxY - waveMargin;

  // Check if the bridge deck fits inside the visible lower third
  const canUseBridge = 674 >= bounds.safeMinY && 657 <= bounds.safeMaxY;
  const crossesBridge = canUseBridge && Math.random() < 0.6;

  const maxLowerBankX = findMaxLowerBankX(bounds);
  const needsPatrolTurn = !crossesBridge && maxLowerBankX < bounds.maxX - 24;
  const patrolTurnX = needsPatrolTurn
    ? clamp(rand(Math.max(bounds.minX + 240, 340), maxLowerBankX - 18), bounds.minX + 180, maxLowerBankX)
    : null;

  const startY = crossesBridge
    ? clamp(rand(Math.max(innerMinY, 652), Math.min(innerMaxY, 712)), bounds.safeMinY, bounds.safeMaxY)
    : rand(Math.max(innerMinY, bounds.safeMinY + spanY * 0.34), innerMaxY);
  const endY = crossesBridge
    ? clamp(rand(innerMinY, Math.min(innerMaxY, 682)), bounds.safeMinY, bounds.safeMaxY)
    : rand(Math.max(innerMinY, bounds.safeMinY + spanY * 0.34), innerMaxY);

  return {
    isFast,
    direction,
    startY,
    endY,
    crossesBridge,
    patrolTurnX,
    bridgeOffsetY: rand(-1, 3),
    waveAmp1: rand(spanY * 0.05, spanY * 0.12),
    waveAmp2: rand(spanY * 0.02, spanY * 0.05),
    wavePhase1: rand(0, Math.PI * 2),
    wavePhase2: rand(0, Math.PI * 2),
    baseScale: existingScale ?? Number(rand(0.6, 1.16).toFixed(2)),
    duration: pickDuration(isFast),
    strideLengthPx: rand(34, 52),
    strideAmplitude: rand(0.82, 1.14),
    bobAmplitude: rand(0.9, 1.7),
    tailAmplitude: rand(3.5, 6.8),
    speedWobbleAmp: rand(0.05, 0.14),
    speedWobbleFreq: rand(1.2, 2.4),
  };
}

function sampleRoutePoint(spec: GataSpec, progress: number, bounds: LowerThirdBounds) {
  let x: number;
  let effectiveDirection: 1 | -1 = spec.direction;

  if (spec.patrolTurnX !== null) {
    // Walk smoothly out onto the dry left-center bank, turn around before the river, and walk back
    const turnX = spec.patrolTurnX;
    if (progress <= 0.5) {
      const t = progress / 0.5;
      // Ease smoothly near turn-around
      const eased = 0.5 - 0.5 * Math.cos(t * Math.PI);
      x = bounds.minX + (turnX - bounds.minX) * eased;
      effectiveDirection = 1;
    } else {
      const t = (progress - 0.5) / 0.5;
      const eased = 0.5 - 0.5 * Math.cos(t * Math.PI);
      x = turnX + (bounds.minX - turnX) * eased;
      effectiveDirection = -1;
    }
  } else {
    const startX = spec.direction === 1 ? bounds.minX : bounds.maxX;
    const endX = spec.direction === 1 ? bounds.maxX : bounds.minX;
    x = startX + (endX - startX) * progress;
  }

  const baseLineY = spec.startY + (spec.endY - spec.startY) * progress;
  const wave1 = spec.waveAmp1 * Math.sin(progress * Math.PI * 2 + spec.wavePhase1);
  const wave2 = spec.waveAmp2 * Math.sin(progress * Math.PI * 4 + spec.wavePhase2);
  let rawY = baseLineY + wave1 + wave2;

  const river = getRiverBoundsAtX(x);

  if (spec.crossesBridge) {
    if (x >= BRIDGE_LEFT_X && x <= BRIDGE_RIGHT_X) {
      // Strictly on the arched bridge deck across the entire water span
      rawY = getBridgeDeckY(x) + spec.bridgeOffsetY;
    } else if (x < BRIDGE_LEFT_X) {
      // Lower-left bank approach: smoothly transition from dry lower bank to bridge entrance (674)
      const dist = clamp((BRIDGE_LEFT_X - x) / 100, 0, 1);
      const bankMinY = Math.max(bounds.safeMinY, river.bottomY + 18);
      const clampedBankY = clamp(rawY, bankMinY, bounds.safeMaxY);
      const entranceY = clamp(674 + spec.bridgeOffsetY, bankMinY, bounds.safeMaxY);
      rawY = entranceY * (1 - dist) + clampedBankY * dist;
    } else {
      // Upper-right bank exit: smoothly transition from bridge exit (662) to dry upper bank
      const dist = clamp((x - BRIDGE_RIGHT_X) / 100, 0, 1);
      const bankMaxY = Math.min(bounds.safeMaxY, river.topY - 18);
      const clampedBankY = clamp(rawY, bounds.safeMinY, Math.max(bounds.safeMinY, bankMaxY));
      const exitY = clamp(662 + spec.bridgeOffsetY, bounds.safeMinY, Math.max(bounds.safeMinY, bankMaxY));
      rawY = exitY * (1 - dist) + clampedBankY * dist;
    }
  } else {
    // Non-bridge cats always stay strictly on solid lower bank below the river
    const lowerBankTop = Math.max(bounds.safeMinY, river.bottomY + 18);
    rawY = clamp(rawY, Math.min(lowerBankTop, bounds.safeMaxY), bounds.safeMaxY);
  }

  const y = clamp(rawY, bounds.safeMinY, bounds.safeMaxY);
  return { x, y, effectiveDirection };
}

/**
 * Computes realistic feline leg joint angles for a given phase [0, 1):
 * - 0.00 -> 0.56: stance phase (paw plants forward and pushes smoothly backward)
 * - 0.56 -> 1.00: swing phase (paw lifts, bends wrist/hock, and reaches forward)
 */
function computeLegKinematics(phase: number, amplitude: number, isFront: boolean) {
  const p = ((phase % 1) + 1) % 1;
  const stanceEnd = 0.56;

  if (p < stanceEnd) {
    // Stance: linear-ish push back with smooth cosine easing at transitions
    const t = p / stanceEnd;
    const sweep = Math.cos(t * Math.PI); // +1 (forward) -> -1 (backward)
    // Remember SVG +rotate swings leg BACKWARD (-x), -rotate swings leg FORWARD (+x)
    const upperDeg = -sweep * (isFront ? 19 : 18) * amplitude;
    const lowerDeg = isFront
      ? Math.max(0, -sweep) * 5 * amplitude // slight ankle flex near push-off
      : sweep * -6 * amplitude;
    const liftY = 0;
    return { upperDeg, lowerDeg, liftY };
  }

  // Swing: recover forward while flexing the lower joint so the paw clears the ground
  const t = (p - stanceEnd) / (1 - stanceEnd); // 0 -> 1
  const sweep = -Math.cos(t * Math.PI); // -1 (backward) -> +1 (forward)
  const swingArc = Math.sin(t * Math.PI); // 0 -> 1 -> 0 peak mid-swing

  const upperDeg = -sweep * (isFront ? 19 : 18) * amplitude;
  const lowerDeg = isFront
    ? swingArc * 34 * amplitude // bends forepaw neatly backward/upward while reaching forward
    : swingArc * 28 * amplitude; // folds hind paw gracefully during recovery
  const liftY = -swingArc * 1.9 * amplitude;

  return { upperDeg, lowerDeg, liftY };
}

export interface GatasDelRioLayerProps {
  opacity: MotionValue<number>;
  x?: MotionValue<number>;
  y?: MotionValue<number>;
  active?: boolean;
}

export const GatasDelRioLayer = memo(function GatasDelRioLayer({
  opacity,
  x,
  y,
  active = true,
}: GatasDelRioLayerProps) {
  const layerRef = useRef<SVGGElement | null>(null);
  const activeRef = useRef(active);
  const syncLoopRef = useRef<(() => void) | null>(null);
  activeRef.current = active;

  // Build 6 randomized cat crossings: 2 keep brisk speed, 4 stroll noticeably slower
  const initialSpecs = useMemo<GataSpec[]>(() => {
    const bounds = getLowerThirdBounds();
    const variants: GataVariant[] = shuffleArray([
      'red',
      'white',
      'sky',
      'gold',
      'black',
      'pinkSquares',
    ]);
    const directions = shuffleArray<1 | -1>([1, 1, 1, -1, -1, -1]);
    const sizeTiers = shuffleArray(SIZE_TIERS);
    const speedFlags = shuffleArray([true, true, false, false, false, false]);
    const bridgeFlags = shuffleArray([true, true, true, true, false, false]);
    const initialOffsets = shuffleArray([0.08, 0.24, 0.4, 0.56, 0.72, 0.88]);

    const spanY = Math.max(bounds.safeMaxY - bounds.safeMinY, 16);
    const waveMargin = spanY * 0.2;
    const innerMinY = bounds.safeMinY + waveMargin;
    const innerMaxY = bounds.safeMaxY - waveMargin;
    const canUseBridge = 674 >= bounds.safeMinY && 657 <= bounds.safeMaxY;
    const maxLowerBankX = findMaxLowerBankX(bounds);
    const needsPatrolTurnBase = maxLowerBankX < bounds.maxX - 24;

    return variants.map((variant, idx) => {
      const isFast = speedFlags[idx];
      const crossesBridge = canUseBridge && bridgeFlags[idx];
      const patrolTurnX =
        !crossesBridge && needsPatrolTurnBase
          ? clamp(rand(Math.max(bounds.minX + 240, 340), maxLowerBankX - 18), bounds.minX + 180, maxLowerBankX)
          : null;

      const startY = crossesBridge
        ? clamp(rand(Math.max(innerMinY, 652), Math.min(innerMaxY, 712)), bounds.safeMinY, bounds.safeMaxY)
        : rand(Math.max(innerMinY, bounds.safeMinY + spanY * 0.34), innerMaxY);
      const endY = crossesBridge
        ? clamp(rand(innerMinY, Math.min(innerMaxY, 682)), bounds.safeMinY, bounds.safeMaxY)
        : rand(Math.max(innerMinY, bounds.safeMinY + spanY * 0.34), innerMaxY);

      return {
        id: `gata-${variant}`,
        variant,
        isFast,
        direction: directions[idx],
        startY,
        endY,
        crossesBridge,
        patrolTurnX,
        bridgeOffsetY: rand(-1, 3),
        waveAmp1: rand(spanY * 0.05, spanY * 0.12),
        waveAmp2: rand(spanY * 0.02, spanY * 0.05),
        wavePhase1: rand(0, Math.PI * 2),
        wavePhase2: rand(0, Math.PI * 2),
        baseScale: sizeTiers[idx],
        duration: pickDuration(isFast),
        initialProgress: initialOffsets[idx],
        strideLengthPx: rand(34, 52),
        strideAmplitude: rand(0.84, 1.14),
        bobAmplitude: rand(0.9, 1.7),
        tailAmplitude: rand(3.5, 6.8),
        speedWobbleAmp: rand(0.05, 0.14),
        speedWobbleFreq: rand(1.2, 2.4),
      };
    });
  }, []);

  useEffect(() => {
    const root = layerRef.current;
    if (!root) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let bounds = getLowerThirdBounds();

    // Live mutable state per cat so routes, speeds, and gaits re-randomize smoothly every crossing
    const states = initialSpecs.map((spec) => {
      const runner = root.querySelector<SVGGElement>(`[data-gata-id="${spec.id}"]`);
      const walker = root.querySelector<SVGGElement>(`[data-gata-walk="${spec.id}"]`);
      const torso = root.querySelector<SVGGElement>(`[data-gata-torso="${spec.id}"]`);
      const tail = root.querySelector<SVGPathElement>(`[data-gata-tail="${spec.id}"]`);

      const flUpper = root.querySelector<SVGGElement>(`[data-gata-fl-u="${spec.id}"]`);
      const flLower = root.querySelector<SVGPathElement>(`[data-gata-fl-l="${spec.id}"]`);
      const frUpper = root.querySelector<SVGGElement>(`[data-gata-fr-u="${spec.id}"]`);
      const frLower = root.querySelector<SVGPathElement>(`[data-gata-fr-l="${spec.id}"]`);
      const blUpper = root.querySelector<SVGGElement>(`[data-gata-bl-u="${spec.id}"]`);
      const blLower = root.querySelector<SVGPathElement>(`[data-gata-bl-l="${spec.id}"]`);
      const brUpper = root.querySelector<SVGGElement>(`[data-gata-br-u="${spec.id}"]`);
      const brLower = root.querySelector<SVGPathElement>(`[data-gata-br-l="${spec.id}"]`);

      return {
        spec: { ...spec },
        progress: spec.initialProgress,
        stridePhase: Math.random(),
        elapsed: rand(0, 10),
        runner,
        walker,
        torso,
        tail,
        flUpper,
        flLower,
        frUpper,
        frLower,
        blUpper,
        blLower,
        brUpper,
        brLower,
      };
    });

    const handleResize = () => {
      bounds = getLowerThirdBounds();
      for (let i = 0; i < states.length; i += 1) {
        const s = states[i];
        const nextRoute = createRandomRoute(bounds, s.spec.isFast, s.spec.baseScale, s.spec.direction);
        s.spec = { ...s.spec, ...nextRoute };
      }
    };
    window.addEventListener('resize', handleResize, { passive: true });

    const applyPose = (
      s: (typeof states)[number],
      pos: { x: number; y: number; effectiveDirection: 1 | -1 },
      slopeDeg: number
    ) => {
      const depthFactor = clamp(
        (pos.y - bounds.safeMinY) / Math.max(bounds.safeMaxY - bounds.safeMinY, 1),
        0,
        1
      );
      const scale = s.spec.baseScale * (0.88 + depthFactor * 0.2);
      const sx = pos.effectiveDirection === 1 ? scale : -scale;

      if (s.runner) {
        s.runner.setAttribute(
          'transform',
          `translate(${pos.x.toFixed(2)} ${pos.y.toFixed(2)}) rotate(${slopeDeg.toFixed(2)}) scale(${sx.toFixed(3)} ${scale.toFixed(3)})`
        );
      }

      // Diagonal gait coupling:
      // Pair A = Front-Left (fl) + Back-Right (br) -> same phase
      // Pair B = Front-Right (fr) + Back-Left (bl) -> opposite phase (+0.5)
      const phaseA = s.stridePhase;
      const phaseB = (s.stridePhase + 0.5) % 1;

      const fl = computeLegKinematics(phaseA, s.spec.strideAmplitude, true);
      const br = computeLegKinematics(phaseA, s.spec.strideAmplitude, false);
      const fr = computeLegKinematics(phaseB, s.spec.strideAmplitude, true);
      const bl = computeLegKinematics(phaseB, s.spec.strideAmplitude, false);

      if (s.flUpper && s.flLower) {
        s.flUpper.setAttribute(
          'transform',
          `translate(0 ${fl.liftY.toFixed(2)}) rotate(${fl.upperDeg.toFixed(2)} 20.5 -14.5)`
        );
        s.flLower.setAttribute('transform', `rotate(${fl.lowerDeg.toFixed(2)} 20.5 -7.0)`);
      }
      if (s.frUpper && s.frLower) {
        s.frUpper.setAttribute(
          'transform',
          `translate(0 ${fr.liftY.toFixed(2)}) rotate(${fr.upperDeg.toFixed(2)} 20.5 -14.5)`
        );
        s.frLower.setAttribute('transform', `rotate(${fr.lowerDeg.toFixed(2)} 20.5 -7.0)`);
      }
      if (s.blUpper && s.blLower) {
        s.blUpper.setAttribute(
          'transform',
          `translate(0 ${bl.liftY.toFixed(2)}) rotate(${bl.upperDeg.toFixed(2)} -16.5 -14.5)`
        );
        s.blLower.setAttribute('transform', `rotate(${bl.lowerDeg.toFixed(2)} -19.5 -7.2)`);
      }
      if (s.brUpper && s.brLower) {
        s.brUpper.setAttribute(
          'transform',
          `translate(0 ${br.liftY.toFixed(2)}) rotate(${br.upperDeg.toFixed(2)} -16.5 -14.5)`
        );
        s.brLower.setAttribute('transform', `rotate(${br.lowerDeg.toFixed(2)} -19.5 -7.2)`);
      }

      // Double-frequency subtle body bob synced to each step + slight torso pitch & tail swish
      const bounce = -Math.abs(Math.sin(s.stridePhase * Math.PI * 2)) * s.spec.bobAmplitude;
      const bodyPitch = Math.sin(s.stridePhase * Math.PI * 2) * 1.15;
      const tailRot = Math.sin(s.stridePhase * Math.PI * 2 + 0.6) * s.spec.tailAmplitude;

      if (s.walker) {
        s.walker.setAttribute('transform', `translate(0 ${bounce.toFixed(2)})`);
      }
      if (s.torso) {
        s.torso.setAttribute('transform', `rotate(${bodyPitch.toFixed(2)} 2 -20)`);
      }
      if (s.tail) {
        s.tail.setAttribute('transform', `rotate(${tailRot.toFixed(2)} -21 -25)`);
      }
    };

    // Posicionar las 6 gatas una vez al montar para que estén listas al aparecer
    states.forEach((s) => {
      const pos = sampleRoutePoint(s.spec, s.progress, bounds);
      applyPose(s, pos, 0);
    });

    if (prefersReduced) {
      return () => {
        window.removeEventListener('resize', handleResize);
      };
    }

    let rafId = 0;
    let lastTime = performance.now();
    let isRunning = false;

    const shouldRun = () => !document.hidden && activeRef.current && opacity.get() > 0.015;

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      isRunning = false;
    };

    const tick = (now: number) => {
      if (!shouldRun()) {
        stopLoop();
        return;
      }

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const pathSpanX = Math.max(bounds.maxX - bounds.minX, 1);

      for (let i = 0; i < states.length; i += 1) {
        const s = states[i];
        s.elapsed += dt;

        // Subtle organic speed modulation so cats speed up / slow down naturally mid-prowl
        const speedFactor =
          1 + s.spec.speedWobbleAmp * Math.sin(s.elapsed * s.spec.speedWobbleFreq);
        const progressDelta = (dt / s.spec.duration) * speedFactor;

        const prevPos = sampleRoutePoint(s.spec, s.progress, bounds);
        s.progress += progressDelta;

        if (s.progress >= 1) {
          s.progress -= 1;
          const nextRoute = createRandomRoute(bounds, s.spec.isFast, s.spec.baseScale);
          s.spec = { ...s.spec, ...nextRoute };
        }

        const nextPos = sampleRoutePoint(s.spec, s.progress, bounds);

        // Couple leg stride frequency to actual distance traveled across the landscape
        const dx = nextPos.x - prevPos.x;
        const dy = nextPos.y - prevPos.y;
        const dist = Math.hypot(dx, dy);
        // Clamp distance spike when wrapping around
        if (dist < pathSpanX * 0.25) {
          const depthFactor = clamp(
            (nextPos.y - bounds.safeMinY) / Math.max(bounds.safeMaxY - bounds.safeMinY, 1),
            0,
            1
          );
          const depthScale = s.spec.baseScale * (0.88 + depthFactor * 0.2);
          const effectiveStride = s.spec.strideLengthPx * depthScale;
          s.stridePhase = (s.stridePhase + dist / Math.max(effectiveStride, 24)) % 1;
        }

        // Compute tangent slope for uphill/downhill lean
        const lookAhead = sampleRoutePoint(s.spec, Math.min(1, s.progress + 0.008), bounds);
        const tdx = lookAhead.x - nextPos.x;
        const tdy = lookAhead.y - nextPos.y;
        const rawSlopeDeg =
          Math.atan2(nextPos.effectiveDirection === 1 ? tdy : -tdy, Math.max(Math.abs(tdx), 0.001)) *
          (180 / Math.PI);
        const slopeDeg = clamp(rawSlopeDeg, -11, 11);

        applyPose(s, nextPos, slopeDeg);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const syncLoopState = () => {
      if (shouldRun()) {
        if (!isRunning) {
          isRunning = true;
          lastTime = performance.now();
          rafId = window.requestAnimationFrame(tick);
        }
      } else {
        stopLoop();
      }
    };

    syncLoopRef.current = syncLoopState;
    const unsubOpacity = opacity.on('change', syncLoopState);
    document.addEventListener('visibilitychange', syncLoopState);
    syncLoopState();

    return () => {
      syncLoopRef.current = null;
      unsubOpacity();
      document.removeEventListener('visibilitychange', syncLoopState);
      window.removeEventListener('resize', handleResize);
      stopLoop();
    };
  }, [initialSpecs, opacity]);

  // Despertar o pausar el loop al cambiar el prop active sin recrear las 6 gatas
  useEffect(() => {
    activeRef.current = active;
    syncLoopRef.current?.();
  }, [active]);

  return (
    <motion.g ref={layerRef} style={{ opacity, x, y }}>
      <defs>
        <linearGradient id="gataGoldGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="45%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <clipPath id="gataTorsoClip">
          <path d={TORSO_HEAD_PATH} />
        </clipPath>
      </defs>

      {initialSpecs.map((gata) => {
        const style = GATA_APPEARANCE[gata.variant];

        return (
          <g key={gata.id} data-gata-id={gata.id}>
            <g data-gata-walk={gata.id}>
              {/* 1. Far-side legs: Back-Left (paired with Front-Right) & Front-Left (paired with Back-Right) */}
              <g data-gata-bl-u={gata.id}>
                <path
                  d={BACK_UPPER_PATH}
                  fill={style.farFill}
                  stroke={style.stroke}
                  strokeOpacity={style.strokeOpacity * 0.75}
                  strokeWidth="0.8"
                  strokeLinejoin="round"
                />
                <path
                  data-gata-bl-l={gata.id}
                  d={BACK_LOWER_PATH}
                  fill={style.farFill}
                  stroke={style.stroke}
                  strokeOpacity={style.strokeOpacity * 0.75}
                  strokeWidth="0.8"
                  strokeLinejoin="round"
                />
              </g>

              <g data-gata-fl-u={gata.id}>
                <path
                  d={FRONT_UPPER_PATH}
                  fill={style.farFill}
                  stroke={style.stroke}
                  strokeOpacity={style.strokeOpacity * 0.75}
                  strokeWidth="0.8"
                  strokeLinejoin="round"
                />
                <path
                  data-gata-fl-l={gata.id}
                  d={FRONT_LOWER_PATH}
                  fill={style.farFill}
                  stroke={style.stroke}
                  strokeOpacity={style.strokeOpacity * 0.75}
                  strokeWidth="0.8"
                  strokeLinejoin="round"
                />
              </g>

              {/* 2. Tail + Torso/Neck/Head */}
              <path
                data-gata-tail={gata.id}
                d={TAIL_PATH}
                fill={style.fill}
                stroke={style.stroke}
                strokeOpacity={style.strokeOpacity}
                strokeWidth="0.9"
                strokeLinejoin="round"
              />

              <g data-gata-torso={gata.id}>
                <path
                  d={TORSO_HEAD_PATH}
                  fill={style.fill}
                  stroke={style.stroke}
                  strokeOpacity={style.strokeOpacity}
                  strokeWidth="0.95"
                  strokeLinejoin="round"
                />

                {gata.variant === 'pinkSquares' && (
                  <g clipPath="url(#gataTorsoClip)">
                    {PINK_SQUARES.map((sq, idx) => (
                      <rect
                        key={idx}
                        x={sq.x}
                        y={sq.y}
                        width={sq.size}
                        height={sq.size}
                        rx="0.7"
                        fill={sq.shade}
                        opacity="0.9"
                        transform={`rotate(${sq.rot} ${sq.x + sq.size / 2} ${sq.y + sq.size / 2})`}
                      />
                    ))}
                  </g>
                )}

                {gata.variant === 'black' && (
                  <g clipPath="url(#gataTorsoClip)">
                    {/* Triángulos dorados */}
                    <polygon points="-21,-25 -15,-29 -14,-22" fill="#FACC15" opacity="0.96" />
                    <polygon points="-10,-13.5 -5,-19 -2.5,-12.5" fill="#FDE047" opacity="0.95" />
                    <polygon points="1,-28.5 7.5,-26 3,-21" fill="#F59E0B" opacity="0.96" />
                    <polygon points="14,-18 21,-17 17,-12" fill="#FACC15" opacity="0.95" />
                    <polygon points="20,-28 24,-24.5 19.5,-23" fill="#FDE047" opacity="0.94" />

                    {/* Espirales rojos */}
                    <path
                      d="M -17 -17 c 0.8 -0.7 1.9 -0.2 1.9 0.8 c 0 1.4 -1.6 2.3 -3.0 1.7 c -1.7 -0.7 -2.2 -2.8 -1.3 -4.3 c 1.1 -1.8 3.5 -2.2 5.2 -1.0"
                      fill="none"
                      stroke="#EF4444"
                      strokeWidth="1.25"
                      strokeLinecap="round"
                    />
                    <path
                      d="M -6 -24.5 c 0.8 -0.7 1.8 -0.2 1.8 0.7 c 0 1.3 -1.5 2.1 -2.8 1.6 c -1.6 -0.7 -2.1 -2.6 -1.2 -4.0 c 1.0 -1.7 3.3 -2.0 4.9 -0.9"
                      fill="none"
                      stroke="#F87171"
                      strokeWidth="1.2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 4.5 -17 c 0.9 -0.7 2.0 -0.2 2.0 0.8 c 0 1.5 -1.7 2.4 -3.2 1.8 c -1.8 -0.7 -2.4 -2.9 -1.4 -4.5 c 1.2 -1.9 3.7 -2.3 5.5 -1.1"
                      fill="none"
                      stroke="#EF4444"
                      strokeWidth="1.3"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 14.5 -24 c 0.7 -0.6 1.7 -0.2 1.7 0.7 c 0 1.2 -1.4 2.0 -2.6 1.5 c -1.5 -0.6 -1.9 -2.4 -1.1 -3.7 c 0.9 -1.5 3.0 -1.9 4.5 -0.9"
                      fill="none"
                      stroke="#EF4444"
                      strokeWidth="1.2"
                      strokeLinecap="round"
                    />
                  </g>
                )}

                {gata.variant === 'sky' && (
                  <g clipPath="url(#gataTorsoClip)">
                    {/* Rayas azul claras sobre el pelaje azul oscuro */}
                    <path
                      d="M -14 -31 Q -12 -24 -15 -19 M -5 -32 Q -3 -24 -6 -18 M 4 -31 Q 6 -24 3 -18 M 13 -30 Q 15 -24 12 -18"
                      fill="none"
                      stroke="#7DD3FC"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      opacity="0.9"
                    />
                    <path
                      d="M 19 -36 Q 23 -35 25 -32"
                      fill="none"
                      stroke="#7DD3FC"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                      opacity="0.85"
                    />
                    {/* Manchas fucsia */}
                    <ellipse cx="-18" cy="-21" rx="2.6" ry="2.1" fill="#EC4899" opacity="0.95" />
                    <ellipse cx="-9" cy="-15" rx="2.8" ry="2.1" fill="#DB2777" opacity="0.95" />
                    <ellipse cx="0" cy="-23" rx="2.4" ry="2.0" fill="#EC4899" opacity="0.95" />
                    <ellipse cx="8" cy="-15" rx="2.7" ry="2.0" fill="#EC4899" opacity="0.95" />
                    <ellipse cx="17" cy="-21" rx="2.5" ry="2.2" fill="#DB2777" opacity="0.95" />
                    <circle cx="22" cy="-28" r="1.8" fill="#EC4899" opacity="0.92" />
                  </g>
                )}

                {/* Ojo almendrado felino */}
                <path
                  d="M 27.6 -34.6 Q 29.8 -35.6 31.8 -33.8 Q 29.6 -33.0 27.6 -34.6 Z"
                  fill={style.eye}
                />
              </g>

              {/* 3. Near-side legs: Back-Right (paired with Front-Left) & Front-Right (paired with Back-Left) */}
              <g data-gata-br-u={gata.id}>
                <path
                  d={BACK_UPPER_PATH}
                  fill={style.fill}
                  stroke={style.stroke}
                  strokeOpacity={style.strokeOpacity}
                  strokeWidth="0.9"
                  strokeLinejoin="round"
                />
                <path
                  data-gata-br-l={gata.id}
                  d={BACK_LOWER_PATH}
                  fill={style.fill}
                  stroke={style.stroke}
                  strokeOpacity={style.strokeOpacity}
                  strokeWidth="0.9"
                  strokeLinejoin="round"
                />
              </g>

              <g data-gata-fr-u={gata.id}>
                <path
                  d={FRONT_UPPER_PATH}
                  fill={style.fill}
                  stroke={style.stroke}
                  strokeOpacity={style.strokeOpacity}
                  strokeWidth="0.9"
                  strokeLinejoin="round"
                />
                <path
                  data-gata-fr-l={gata.id}
                  d={FRONT_LOWER_PATH}
                  fill={style.fill}
                  stroke={style.stroke}
                  strokeOpacity={style.strokeOpacity}
                  strokeWidth="0.9"
                  strokeLinejoin="round"
                />
              </g>
            </g>
          </g>
        );
      })}
    </motion.g>
  );
});
