import { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  motion,
  useMotionValue,
  useMotionValueEvent,
  useSpring,
  useTransform,
} from 'motion/react';
import { GuayacanTree } from './GuayacanTree';
import { GatasDelRioLayer } from './GatasDelRioLayer';
import { CaliFlagController } from './CaliFlagController';

type DeviceOrientationPermissionAPI = {
  requestPermission?: () => Promise<'granted' | 'denied'>;
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

const VOS_FINAL_ROTATE_X = 50;
const VOS_FINAL_RAD = (VOS_FINAL_ROTATE_X * Math.PI) / 180;
const VOS_FINAL_COS = Math.cos(VOS_FINAL_RAD);
const VOS_FINAL_SIN = Math.sin(VOS_FINAL_RAD);

const COPY2_HOLD_START = 0.484;
const COPY2_HOLD_END = 0.558;
const COPY2_HOLD_CAMERA_RISE = 46;

function getCopy2CameraRise(s: number): number {
  if (s <= COPY2_HOLD_START) return 0;
  if (s >= COPY2_HOLD_END) return COPY2_HOLD_CAMERA_RISE;
  const p = (s - COPY2_HOLD_START) / (COPY2_HOLD_END - COPY2_HOLD_START);
  const smooth = p * p * (3 - 2 * p);
  return COPY2_HOLD_CAMERA_RISE * (0.45 * smooth + 0.55 * p);
}

const WHATSAPP_CONFIRM_MESSAGE =
  "¡Mirá ve, contá conmigo pa' tus 35! Voy con buena vibra, buena actitud… y ahí veo si llevo billullo 😂🥳 ¡Nos vemos el 12!";
const WHATSAPP_CONFIRM_URL = `https://wa.me/573009498150?text=${encodeURIComponent(WHATSAPP_CONFIRM_MESSAGE)}`;

// Etapas completas de la invitación: cada enrollada de la bandera reproduce una escena íntegra sin cortar nada
const STORY_STAGES = [
  // 0: Cielo azul con nubes + "Enrolla la bandera"
  { scene: 0, flag: 0, forwardDuration: 0, forwardEase: 'sine.inOut' },
  // 1: Suben sol y cerros + "Q'hubo Ve!" + invitación + "Para que la pasemos sabrocito en mi cumple"
  { scene: 0.172, flag: 0.2, forwardDuration: 3.6, forwardEase: 'sine.inOut' },
  // 2: Zoom 3D "cumple" + atardecer + río + puente + 5 guayacanes + 6 gatas + 2do copy + caída de "y sin vos no es lo mismo."
  { scene: 0.468, flag: 0.4, forwardDuration: 5.8, forwardEase: 'power1.inOut' },
  // 3: Sube cámara + zoom al Cerro de las Tres Cruces + estrella fugaz + 3er copy
  { scene: 0.728, flag: 0.6, forwardDuration: 5.0, forwardEase: 'power1.inOut' },
  // 4: Vuelo en arco por el cielo nocturno hacia Cristo Rey en la montaña derecha
  { scene: 0.828, flag: 0.8, forwardDuration: 3.6, forwardEase: 'sine.inOut' },
  // 5: Subida a la luna + centro + transformación en Gato de Tejada + guiño + copy final y botón WhatsApp
  { scene: 1, flag: 1, forwardDuration: 5.0, forwardEase: 'sine.inOut' },
] as const;

const TOTAL_STORY_STAGES = STORY_STAGES.length - 1;

// Puntos de control cúbicos para transformar directamente el círculo lunar (r=160) en el Gato de Tejada
type BezierSeg = { c1x: number; c1y: number; c2x: number; c2y: number; x: number; y: number };

const CIRCLE_ANGLES_DEG = [-90, -55, -15, 12, 50, 62, 118, 130, 168, 195, 235, 270];

const MOON_CIRCLE_START = { x: 500, y: 415 };
const MOON_CIRCLE_SEGS: BezierSeg[] = (() => {
  const segs: BezierSeg[] = [];
  for (let i = 0; i < CIRCLE_ANGLES_DEG.length - 1; i += 1) {
    const a1 = (CIRCLE_ANGLES_DEG[i] * Math.PI) / 180;
    const a2 = (CIRCLE_ANGLES_DEG[i + 1] * Math.PI) / 180;
    const k = (4 / 3) * Math.tan((a2 - a1) / 4);
    const x1 = 500 + 160 * Math.cos(a1);
    const y1 = 575 + 160 * Math.sin(a1);
    const x2 = 500 + 160 * Math.cos(a2);
    const y2 = 575 + 160 * Math.sin(a2);
    segs.push({
      c1x: x1 - k * 160 * Math.sin(a1),
      c1y: y1 + k * 160 * Math.cos(a1),
      c2x: x2 + k * 160 * Math.sin(a2),
      c2y: y2 - k * 160 * Math.cos(a2),
      x: x2,
      y: y2,
    });
  }
  return segs;
})();

const TEJADA_START = { x: 500, y: 456 };
const TEJADA_SEGS: BezierSeg[] = [
  { c1x: 526, c1y: 434, c2x: 564, c2y: 396, x: 576, y: 391 },
  { c1x: 585, c1y: 389, c2x: 616, c2y: 436, x: 632, y: 476 },
  { c1x: 648, c1y: 514, c2x: 658, c2y: 552, x: 658, y: 590 },
  { c1x: 658, c1y: 638, c2x: 628, c2y: 678, x: 596, y: 694 },
  { c1x: 601, c1y: 708, c2x: 609, c2y: 722, x: 616, y: 734 },
  { c1x: 540, c1y: 748, c2x: 460, c2y: 748, x: 384, y: 734 },
  { c1x: 391, c1y: 722, c2x: 399, c2y: 708, x: 404, y: 694 },
  { c1x: 372, c1y: 678, c2x: 342, c2y: 638, x: 342, y: 590 },
  { c1x: 342, c1y: 552, c2x: 352, c2y: 514, x: 368, y: 476 },
  { c1x: 384, c1y: 436, c2x: 415, c2y: 389, x: 424, y: 391 },
  { c1x: 436, c1y: 396, c2x: 474, c2y: 434, x: 500, y: 456 },
];

function rotatePointAround(
  x: number,
  y: number,
  px: number,
  py: number,
  rad: number,
  liftPx = 0
): { x: number; y: number } {
  const dx = x - px;
  const dy = y - py;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: px + dx * cos - dy * sin,
    y: py + dx * sin + dy * cos + liftPx,
  };
}

function buildMorphedMoonPath(m: number, leftEarWiggle = 0, rightEarWiggle = 0): string {
  const t = clamp(m, 0, 1);
  const lerp = (a: number, b: number) => a + (b - a) * t;
  const earStrength = t * t * t;
  const lRad = -leftEarWiggle * 0.21 * earStrength;
  const rRad = rightEarWiggle * 0.21 * earStrength;
  const lLift = -Math.abs(leftEarWiggle) * 2.4 * earStrength;
  const rLift = -Math.abs(rightEarWiggle) * 2.4 * earStrength;

  const getTejadaSeg = (idx: number): BezierSeg => {
    const base = TEJADA_SEGS[idx];
    if (lRad === 0 && rRad === 0) return base;

    // Oreja derecha en pantalla (segmentos 0 y 1, pivote en base 566, 466)
    if (idx === 0 && rRad !== 0) {
      const c1 = rotatePointAround(base.c1x, base.c1y, 566, 466, rRad * 0.52, rLift * 0.5);
      const c2 = rotatePointAround(base.c2x, base.c2y, 566, 466, rRad, rLift);
      const end = rotatePointAround(base.x, base.y, 566, 466, rRad, rLift);
      return { c1x: c1.x, c1y: c1.y, c2x: c2.x, c2y: c2.y, x: end.x, y: end.y };
    }
    if (idx === 1 && rRad !== 0) {
      const c1 = rotatePointAround(base.c1x, base.c1y, 566, 466, rRad, rLift);
      const c2 = rotatePointAround(base.c2x, base.c2y, 566, 466, rRad * 0.52, rLift * 0.5);
      return { c1x: c1.x, c1y: c1.y, c2x: c2.x, c2y: c2.y, x: base.x, y: base.y };
    }

    // Oreja izquierda en pantalla (segmentos 9 y 10, pivote en base 434, 466)
    if (idx === 9 && lRad !== 0) {
      const c1 = rotatePointAround(base.c1x, base.c1y, 434, 466, lRad * 0.52, lLift * 0.5);
      const c2 = rotatePointAround(base.c2x, base.c2y, 434, 466, lRad, lLift);
      const end = rotatePointAround(base.x, base.y, 434, 466, lRad, lLift);
      return { c1x: c1.x, c1y: c1.y, c2x: c2.x, c2y: c2.y, x: end.x, y: end.y };
    }
    if (idx === 10 && lRad !== 0) {
      const c1 = rotatePointAround(base.c1x, base.c1y, 434, 466, lRad, lLift);
      const c2 = rotatePointAround(base.c2x, base.c2y, 434, 466, lRad * 0.52, lLift * 0.5);
      return { c1x: c1.x, c1y: c1.y, c2x: c2.x, c2y: c2.y, x: base.x, y: base.y };
    }

    return base;
  };

  let d = `M ${lerp(MOON_CIRCLE_START.x, TEJADA_START.x).toFixed(2)} ${lerp(MOON_CIRCLE_START.y, TEJADA_START.y).toFixed(2)}`;
  for (let i = 0; i < MOON_CIRCLE_SEGS.length; i += 1) {
    const a = MOON_CIRCLE_SEGS[i];
    const b = getTejadaSeg(i);
    d += ` C ${lerp(a.c1x, b.c1x).toFixed(2)} ${lerp(a.c1y, b.c1y).toFixed(2)}, ${lerp(a.c2x, b.c2x).toFixed(2)} ${lerp(a.c2y, b.c2y).toFixed(2)}, ${lerp(a.x, b.x).toFixed(2)} ${lerp(a.y, b.y).toFixed(2)}`;
  }
  return `${d} Z`;
}

const INITIAL_MOON_PATH = buildMorphedMoonPath(0);

// Curva sinusoidal C1 suave para que "Para que la pasemos sabrocito en mi cumple" entre serpenteando letra por letra
function buildSnakeWavePath(baseY: number, amp: number, phase: number): string {
  if (Math.abs(amp) < 0.05) {
    return `M -410 ${baseY} L 1410 ${baseY}`;
  }
  const step = 65;
  const h = step / 3;
  const k = (2 * Math.PI) / 260;
  let d = '';
  for (let i = 0; i < 28; i += 1) {
    const x0 = -410 + i * step;
    const x1 = x0 + step;
    const y0 = baseY + amp * Math.sin(k * (x0 - 500) + phase);
    const dy0 = amp * k * Math.cos(k * (x0 - 500) + phase);
    const y1 = baseY + amp * Math.sin(k * (x1 - 500) + phase);
    const dy1 = amp * k * Math.cos(k * (x1 - 500) + phase);
    if (i === 0) {
      d = `M ${x0.toFixed(1)} ${y0.toFixed(2)}`;
    }
    d += ` C ${(x0 + h).toFixed(1)} ${(y0 + dy0 * h).toFixed(2)}, ${(x1 - h).toFixed(1)} ${(y1 - dy1 * h).toFixed(2)}, ${x1.toFixed(1)} ${y1.toFixed(2)}`;
  }
  return d;
}

const INITIAL_SABROCITO_PATH = buildSnakeWavePath(292, 0, 0);
const INITIAL_CUMPLE_PATH = buildSnakeWavePath(320, 0, 0);

export function CaliAnimatedStage() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const isDraggingFlagRef = useRef(false);
  const stageSwipeRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    triggered: boolean;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    triggered: false,
  });
  const stageIndexRef = useRef(0);
  const isTransitioningRef = useRef(false);
  const glideTweenRef = useRef<gsap.core.Tween | null>(null);
  const [currentStage, setCurrentStage] = useState(0);
  const [isStageTransitioning, setIsStageTransitioning] = useState(false);
  const sunburstRef = useRef<SVGGElement | null>(null);
  const sunDiscRef = useRef<SVGGElement | null>(null);
  const dayCloudsRef = useRef<SVGGElement | null>(null);
  const riverFlowRef = useRef<SVGGElement | null>(null);
  const cameraGroupRef = useRef<SVGGElement | null>(null);
  const frontCameraGroupRef = useRef<SVGGElement | null>(null);
  const controlledStarRef = useRef<SVGGElement | null>(null);
  const shootingStarRef = useRef<SVGGElement | null>(null);
  const moonClipPathRef = useRef<SVGPathElement | null>(null);
  const moonBodyBaseRef = useRef<SVGPathElement | null>(null);
  const moonBodyShadeRef = useRef<SVGPathElement | null>(null);
  const moonBodyTintRef = useRef<SVGPathElement | null>(null);
  const moonBodyRimRef = useRef<SVGPathElement | null>(null);
  const moonCratersRef = useRef<SVGGElement | null>(null);
  const catEyeLeftRef = useRef<SVGGElement | null>(null);
  const catEyeRightRef = useRef<SVGGElement | null>(null);
  const catLeftEyeOpenRef = useRef<SVGGElement | null>(null);
  const catRightEyeOpenRef = useRef<SVGGElement | null>(null);
  const catLeftEyeWinkRef = useRef<SVGPathElement | null>(null);
  const catLeftEyeBlinkRef = useRef<SVGPathElement | null>(null);
  const catRightEyeBlinkRef = useRef<SVGPathElement | null>(null);
  const catNoseRef = useRef<SVGGElement | null>(null);
  const catMouthRef = useRef<SVGGElement | null>(null);
  const catWhiskersGroupRef = useRef<SVGGElement | null>(null);
  const catRightWhiskerSpiralRef = useRef<SVGPathElement | null>(null);
  const sabrocitoPathRef = useRef<SVGPathElement | null>(null);
  const sabrocitoTextPathRef = useRef<SVGTextPathElement | null>(null);
  const sabrocitoGroupRef = useRef<SVGGElement | null>(null);
  const cumplePathRef = useRef<SVGPathElement | null>(null);
  const cumpleTextPathRef = useRef<SVGTextPathElement | null>(null);
  const cumpleGroupRef = useRef<SVGGElement | null>(null);
  const cumpleWordSpanRef = useRef<SVGTSpanElement | null>(null);
  const cumple3DGroupRef = useRef<SVGGElement | null>(null);
  const cumple3DWrapRef = useRef<SVGGElement | null>(null);
  const cumple3DTextRef = useRef<SVGTextElement | null>(null);
  const cumple3DEchoRef = useRef<SVGTextElement | null>(null);
  const cumpleMeasureFullRef = useRef<SVGTextElement | null>(null);
  const cumpleMeasureWordRef = useRef<SVGTextElement | null>(null);
  const cumpleCenterXRef = useRef(534);
  const vosTextRef = useRef<HTMLDivElement | null>(null);
  const vosTiltRef = useRef({ deg: 0 });
  const vosFallTriggeredRef = useRef(false);
  const [isVosFallTriggered, setIsVosFallTriggered] = useState(false);

  const applyVosTilt = (deg: number) => {
    const el = vosTextRef.current;
    if (!el) return;
    if (Math.abs(deg - VOS_FINAL_ROTATE_X) < 0.001) {
      el.style.transform = `rotateX(${VOS_FINAL_ROTATE_X}deg)`;
      return;
    }
    const h = el.offsetHeight || 80;
    // Bisagra exacta en el borde inferior (100%) respecto a transformOrigin (24%) para aterrizar en la posición final exacta
    const d = h * 0.76;
    const rad = (deg * Math.PI) / 180;
    const dy = d * (VOS_FINAL_COS - Math.cos(rad));
    const dz = d * (VOS_FINAL_SIN - Math.sin(rad));
    el.style.transform = `translate3d(0px, ${dy.toFixed(2)}px, ${dz.toFixed(2)}px) rotateX(${deg.toFixed(2)}deg)`;
  };

  // Progreso maestro por escenas (GSAP lo anima con easing suave) y posición visual de la bandera (5 tramos iguales de 20%)
  const smoothScroll = useMotionValue(0);
  const rawFlagBase = useMotionValue(0);
  const rawFlagPreview = useMotionValue(0);
  const smoothFlagPreview = useSpring(rawFlagPreview, {
    stiffness: 260,
    damping: 26,
    restDelta: 0.0005,
  });
  const flagProgress = useTransform(
    [rawFlagBase, smoothFlagPreview],
    ([base, preview]: number[]) => clamp(base + preview, 0, 1)
  );

  const goToStage = useCallback(
    (targetIdx: number) => {
      const clampedIdx = clamp(targetIdx, 0, TOTAL_STORY_STAGES);
      const currentIdx = stageIndexRef.current;
      if (clampedIdx === currentIdx) return;

      const isForward = clampedIdx > currentIdx;
      // Al avanzar, nunca interrumpir una escena en curso para que no se corte ningún elemento ni texto
      if (isForward && isTransitioningRef.current) return;

      if (glideTweenRef.current) {
        glideTweenRef.current.kill();
        glideTweenRef.current = null;
      }

      const target = STORY_STAGES[clampedIdx];
      const startScene = smoothScroll.get();
      const startFlag = rawFlagBase.get();
      const baseDur = isForward
        ? target.forwardDuration
        : clamp(STORY_STAGES[currentIdx].forwardDuration * 0.52, 1.5, 2.7);
      const ease = isForward ? target.forwardEase : 'power1.inOut';

      stageIndexRef.current = clampedIdx;
      setCurrentStage(clampedIdx);
      isTransitioningRef.current = true;
      setIsStageTransitioning(true);
      rawFlagPreview.set(0);

      const proxy = { scene: startScene, flag: startFlag };
      glideTweenRef.current = gsap.to(proxy, {
        scene: target.scene,
        flag: target.flag,
        duration: baseDur,
        ease,
        onUpdate: () => {
          smoothScroll.set(proxy.scene);
          rawFlagBase.set(proxy.flag);
        },
        onComplete: () => {
          smoothScroll.set(target.scene);
          rawFlagBase.set(target.flag);
          glideTweenRef.current = null;
          isTransitioningRef.current = false;
          setIsStageTransitioning(false);
        },
      });
    },
    [rawFlagBase, rawFlagPreview, smoothScroll]
  );

  const handleAdvanceStage = useCallback(() => {
    goToStage(stageIndexRef.current + 1);
  }, [goToStage]);

  const handleRewindStage = useCallback(() => {
    goToStage(stageIndexRef.current - 1);
  }, [goToStage]);

  const handleFlagPreviewOffset = useCallback(
    (deltaFlag: number) => {
      rawFlagPreview.set(deltaFlag);
    },
    [rawFlagPreview]
  );

  const handleFlagDragState = useCallback((dragging: boolean) => {
    isDraggingFlagRef.current = dragging;
  }, []);

  // Respaldo intuitivo: deslizar hacia arriba o abajo en cualquier parte de la pantalla también enrolla/desenrolla la bandera
  const handleStagePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('a, button')) return;

    stageSwipeRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      triggered: false,
    };
  }, []);

  const handleStagePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const state = stageSwipeRef.current;
      if (!state.active || state.pointerId !== e.pointerId || state.triggered) return;

      const deltaY = state.startY - e.clientY;
      const deltaX = Math.abs(e.clientX - state.startX);

      // Solo activar cuando el gesto es claramente vertical
      if (Math.abs(deltaY) < 10 || Math.abs(deltaY) < deltaX * 1.15) return;

      isDraggingFlagRef.current = true;

      const canAdvance =
        stageIndexRef.current < TOTAL_STORY_STAGES && !isTransitioningRef.current;
      const canRewind = stageIndexRef.current > 0;

      if (deltaY > 0 && canAdvance) {
        handleFlagPreviewOffset(clamp((deltaY / 260) * 0.085, 0, 0.085));
      } else if (deltaY < 0 && canRewind) {
        handleFlagPreviewOffset(-clamp((-deltaY / 260) * 0.085, 0, 0.085));
      }

      if (deltaY >= 34 && canAdvance) {
        state.triggered = true;
        handleFlagPreviewOffset(0);
        handleAdvanceStage();
      } else if (deltaY <= -34 && canRewind) {
        state.triggered = true;
        handleFlagPreviewOffset(0);
        handleRewindStage();
      }
    },
    [handleAdvanceStage, handleFlagPreviewOffset, handleRewindStage]
  );

  const handleStagePointerEnd = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const state = stageSwipeRef.current;
      if (!state.active || state.pointerId !== e.pointerId) return;

      stageSwipeRef.current.active = false;
      stageSwipeRef.current.pointerId = null;
      stageSwipeRef.current.triggered = false;
      isDraggingFlagRef.current = false;
      handleFlagPreviewOffset(0);
    },
    [handleFlagPreviewOffset]
  );

  // Soporte de rueda/trackpad en escritorio: avanza o retrocede 1 escena completa por gesto sin saltarse nada
  useEffect(() => {
    let lastWheelTrigger = 0;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (Math.abs(event.deltaY) < 18) return;
      const now = performance.now();
      if (now - lastWheelTrigger < 650) return;

      if (event.deltaY > 0) {
        if (!isTransitioningRef.current && stageIndexRef.current < TOTAL_STORY_STAGES) {
          lastWheelTrigger = now;
          handleAdvanceStage();
        }
      } else if (stageIndexRef.current > 0) {
        lastWheelTrigger = now;
        handleRewindStage();
      }
    };

    window.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      window.removeEventListener('wheel', handleWheel);
      glideTweenRef.current?.kill();
    };
  }, [handleAdvanceStage, handleRewindStage]);

  // Mobile-only device movement tilt parallax (-1 .. 1)
  const rawTiltX = useMotionValue(0);
  const rawTiltY = useMotionValue(0);

  const smoothTiltX = useSpring(rawTiltX, {
    stiffness: 70,
    damping: 18,
    mass: 0.85,
  });

  const smoothTiltY = useSpring(rawTiltY, {
    stiffness: 70,
    damping: 18,
    mass: 0.85,
  });

  // Exact SVG coordinates of the top-right screen corner (handles any mobile aspect ratio)
  const cornerX = useMotionValue(708);
  const cornerY = useMotionValue(0);

  useEffect(() => {
    const updateCorner = () => {
      const vw = Math.max(window.innerWidth, 1);
      const vh = Math.max(window.innerHeight, 1);
      const scale = Math.max(vw / 1000, vh / 900);
      const visibleW = vw / scale;
      const visibleH = vh / scale;
      cornerX.set(500 + visibleW / 2);
      cornerY.set(450 - visibleH / 2);
    };
    updateCorner();
    window.addEventListener('resize', updateCorner, { passive: true });
    return () => window.removeEventListener('resize', updateCorner);
  }, [cornerX, cornerY]);

  // 1. Mobile-only smartphone tilt & touch parallax listeners
  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const checkIsMobile = () =>
      window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 768;

    let isMobile = checkIsMobile();
    let hasGyroData = false;
    let permissionRequested = false;

    const handleOrientation = (event: DeviceOrientationEvent) => {
      if (!isMobile) return;
      if (event.gamma === null && event.beta === null) return;

      hasGyroData = true;
      const gamma = event.gamma ?? 0;
      const beta = event.beta ?? 45;

      rawTiltX.set(clamp(gamma / 28, -1, 1));
      rawTiltY.set(clamp((beta - 45) / 28, -1, 1));
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (!isMobile || hasGyroData || isDraggingFlagRef.current) return;
      const touch = event.touches[0];
      if (!touch) return;

      const nx = (touch.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      const ny = (touch.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
      rawTiltX.set(clamp(nx, -1, 1));
      rawTiltY.set(clamp(ny, -1, 1));
    };

    const handleTouchEnd = () => {
      if (!isMobile || hasGyroData) return;
      rawTiltX.set(0);
      rawTiltY.set(0);
    };

    const maybeRequestIOSGyro = async () => {
      if (!isMobile || permissionRequested) return;
      permissionRequested = true;
      const devOrient = window.DeviceOrientationEvent as unknown as
        | DeviceOrientationPermissionAPI
        | undefined;
      if (devOrient && typeof devOrient.requestPermission === 'function') {
        try {
          const status = await devOrient.requestPermission();
          if (status === 'granted') {
            window.addEventListener('deviceorientation', handleOrientation, {
              passive: true,
            });
          }
        } catch {
          // Fallback to touch parallax seamlessly
        }
      }
    };

    const handleResize = () => {
      isMobile = checkIsMobile();
      if (!isMobile) {
        rawTiltX.set(0);
        rawTiltY.set(0);
      }
    };

    window.addEventListener('deviceorientation', handleOrientation, { passive: true });
    window.addEventListener('touchstart', maybeRequestIOSGyro, { passive: true, once: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });

    return () => {
      window.removeEventListener('deviceorientation', handleOrientation);
      window.removeEventListener('touchstart', maybeRequestIOSGyro);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('resize', handleResize);
    };
  }, [rawTiltX, rawTiltY]);

  // Refs de rendimiento para pausar tweens invisibles y cachear nodos SVG en gama baja
  const sunburstTweenRef = useRef<gsap.core.Tween | null>(null);
  const cloudsTweensRef = useRef<gsap.core.Tween[]>([]);
  const riverTweensRef = useRef<gsap.core.Tween[]>([]);
  const catWhiskerPathsRef = useRef<SVGPathElement[] | null>(null);
  const moonMorphDirtyRef = useRef(true);
  const [isValleyActive, setIsValleyActive] = useState(false);
  const valleyActiveRef = useRef(false);

  const syncBackgroundTweens = (s: number) => {
    const hidden = document.hidden;
    const sunburstShouldRun = !hidden && s > 0.001 && s < 0.355;
    if (sunburstTweenRef.current) {
      if (sunburstShouldRun && sunburstTweenRef.current.paused()) {
        sunburstTweenRef.current.play();
      } else if (!sunburstShouldRun && !sunburstTweenRef.current.paused()) {
        sunburstTweenRef.current.pause();
      }
    }

    const cloudsShouldRun = !hidden && s < 0.27;
    const cloudTweens = cloudsTweensRef.current;
    for (let i = 0; i < cloudTweens.length; i += 1) {
      const tw = cloudTweens[i];
      if (cloudsShouldRun && tw.paused()) tw.play();
      else if (!cloudsShouldRun && !tw.paused()) tw.pause();
    }

    const riverShouldRun = !hidden && s >= 0.215 && s <= 0.635;
    const riverTweens = riverTweensRef.current;
    for (let i = 0; i < riverTweens.length; i += 1) {
      const tw = riverTweens[i];
      if (riverShouldRun && tw.paused()) tw.play();
      else if (!riverShouldRun && !tw.paused()) tw.pause();
    }
  };

  // 2. GSAP continuous sunburst rotation, initial sun rise & river currents (pausados automáticamente fuera de escena)
  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !stageRef.current) return;

    const ctx = gsap.context(() => {
      if (sunburstRef.current) {
        sunburstTweenRef.current = gsap.to(sunburstRef.current, {
          rotation: 360,
          duration: 42,
          repeat: -1,
          ease: 'none',
          svgOrigin: '500 580',
          paused: true,
        });
      }

      if (dayCloudsRef.current) {
        const clouds = dayCloudsRef.current.querySelectorAll<SVGGElement>('.day-cloud');
        const initialProgresses = [0.26, 0.62, 0.42, 0.14, 0.78, 0.51, 0.84, 0.31];
        const durations = [32, 38, 28, 44, 35, 36, 41, 30];
        const list: gsap.core.Tween[] = [];
        clouds.forEach((cloud, index) => {
          const tween = gsap.fromTo(
            cloud,
            { x: 70 },
            {
              x: 920,
              duration: durations[index % durations.length],
              repeat: -1,
              ease: 'none',
            }
          );
          tween.progress(initialProgresses[index % initialProgresses.length]);
          list.push(tween);
        });
        cloudsTweensRef.current = list;
      }

      if (riverFlowRef.current) {
        const streams = riverFlowRef.current.querySelectorAll('.river-stream');
        const list: gsap.core.Tween[] = [];
        streams.forEach((stream, index) => {
          const tween = gsap.fromTo(
            stream,
            { strokeDashoffset: 0 },
            {
              strokeDashoffset: -190,
              duration: 3.4 + index * 0.65,
              repeat: -1,
              ease: 'none',
              paused: true,
            }
          );
          list.push(tween);
        });
        riverTweensRef.current = list;
      }
    }, stageRef);

    const handleVisibility = () => {
      syncBackgroundTweens(smoothScroll.get());
    };
    document.addEventListener('visibilitychange', handleVisibility);
    syncBackgroundTweens(smoothScroll.get());

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      sunburstTweenRef.current = null;
      cloudsTweensRef.current = [];
      riverTweensRef.current = [];
      ctx.revert();
    };
  }, [smoothScroll]);

  // Fase 0 (0 -> 0.213 del scroll): 100% de día puro (primer copy y zoom 3D de "cumple" terminan antes del atardecer)
  // Fase 1 (0.213 -> 0.362 del scroll): atardecer completo y recorrido total del río (termina en 0.332);
  //   pausa de scroll antes del botón central (0.389 -> 0.454) y pausa larga con toda la escena lista (0.454 -> 0.53)
  const sceneScroll = useTransform(smoothScroll, [0.213, 0.362], [0, 1], { clamp: true });
  // Amortigua el parallax de inclinación durante los zooms a Tres Cruces y Cristo Rey y lo suaviza en el cielo
  const tiltDamp = useTransform(smoothScroll, [0.558, 0.614, 0.84, 0.888], [1, 0.2, 0.2, 0.45], {
    clamp: true,
  });
  const shootingStarsOpacity = useTransform(
    smoothScroll,
    [0.646, 0.659, 0.742, 0.762],
    [0, 1, 1, 0],
    { clamp: true }
  );

  const [isAtCerro, setIsAtCerro] = useState(false);
  const atCerroRef = useRef(false);
  const [isCatWinkReady, setIsCatWinkReady] = useState(false);
  const catWinkReadyRef = useRef(false);
  const moonMorphProgressRef = useRef(0);
  const earWiggleRef = useRef({ left: 0, right: 0 });

  const syncMoonMorphPaths = () => {
    const m = moonMorphProgressRef.current;
    const { left, right } = earWiggleRef.current;
    const morphedD =
      m === 0 && left === 0 && right === 0
        ? INITIAL_MOON_PATH
        : buildMorphedMoonPath(m, left, right);
    if (moonClipPathRef.current) moonClipPathRef.current.setAttribute('d', morphedD);
    if (moonBodyBaseRef.current) moonBodyBaseRef.current.setAttribute('d', morphedD);
    if (moonBodyShadeRef.current) moonBodyShadeRef.current.setAttribute('d', morphedD);
    if (moonBodyTintRef.current) moonBodyTintRef.current.setAttribute('d', morphedD);
    if (moonBodyRimRef.current) moonBodyRimRef.current.setAttribute('d', morphedD);
  };

  // Fase 2 (0.558 -> 0.614): zoom-in al Cerro de las Tres Cruces
  // Pausa fija en el cerro (0.614 -> 0.75):
  //   - 0.622 -> 0.653: primera estrella fugaz controlada con el scroll
  //   - 0.652 -> 0.766: 3er copy sobre el cielo estrellado encima de las Tres Cruces
  // Fase 3A (0.75 -> 0.808): vuelo en arco por el cielo estrellado desde las Tres Cruces hacia Cristo Rey en la montaña derecha
  // Pausa viva en Cristo Rey (0.808 -> 0.840): ligero acercamiento contemplando el monumento
  // Fase 3B (0.840 -> 0.888): subida al cielo nocturno hacia la luna en la esquina (2x)
  // Fase 4 (0.894 -> 0.930): la luna se mueve hacia el centro de la pantalla para verse completa
  // Fase 5 secuencial (0.935 -> 0.988):
  //   1. Ojos -> 2. Nariz -> 3. Boca y bigotes -> 4. El círculo lunar se transforma en la silueta del gato
  const applyCameraTransform = (s: number) => {
    const group = cameraGroupRef.current;
    const frontGroup = frontCameraGroupRef.current;
    if (group || frontGroup) {
      let nextTransform: string | null = null;
      if (s > COPY2_HOLD_START && s <= COPY2_HOLD_END) {
        const cy = 450 - getCopy2CameraRise(s);
        nextTransform = `translate(500 450) translate(-500 ${(-cy).toFixed(2)})`;
      } else if (s > COPY2_HOLD_END && s < 0.75) {
        const p2 = clamp((s - COPY2_HOLD_END) / 0.056, 0, 1);
        const zoomEase = p2 < 0.5 ? 2 * p2 * p2 : 1 - Math.pow(-2 * p2 + 2, 2) / 2;
        const panEase = 1 - Math.pow(1 - p2, 2.35);
        const zoom = Math.pow(4.5, zoomEase);
        const cx = 500 + (332 - 500) * panEase;
        const startCy = 450 - COPY2_HOLD_CAMERA_RISE;
        const cy = startCy + (306 - startCy) * panEase;
        nextTransform = `translate(500 450) scale(${zoom.toFixed(4)}) translate(${(-cx).toFixed(2)} ${(-cy).toFixed(2)})`;
      } else if (s >= 0.75 && s < 0.808) {
        // Vuelo en arco por el cielo nocturno desde el Cerro de las Tres Cruces hasta Cristo Rey
        const p3a = clamp((s - 0.75) / 0.058, 0, 1);
        const e3a = p3a < 0.5 ? 2 * p3a * p3a : 1 - Math.pow(-2 * p3a + 2, 2) / 2;
        const skyArc = Math.sin(Math.PI * p3a);
        const zoom = 4.5 * Math.pow(3.1 / 4.5, e3a) * Math.pow(0.68, skyArc);
        const cx = 332 + (928 - 332) * e3a;
        const cy = 306 + (258 - 306) * e3a - 72 * skyArc;
        nextTransform = `translate(500 450) scale(${zoom.toFixed(4)}) translate(${(-cx).toFixed(2)} ${(-cy).toFixed(2)})`;
      } else if (s >= 0.808 && s < 0.84) {
        // Breve pausa viva contemplando a Cristo Rey en la cima de la montaña derecha
        const pHoldC = clamp((s - 0.808) / 0.032, 0, 1);
        const holdEaseC = pHoldC * pHoldC * (3 - 2 * pHoldC);
        const zoom = 3.1 + 0.16 * holdEaseC;
        const cx = 928;
        const cy = 258 - 4 * holdEaseC;
        nextTransform = `translate(500 450) scale(${zoom.toFixed(4)}) translate(${(-cx).toFixed(2)} ${(-cy).toFixed(2)})`;
      } else if (s >= 0.84) {
        const p3b = clamp((s - 0.84) / 0.048, 0, 1);
        const ease3b = p3b < 0.5 ? 2 * p3b * p3b : 1 - Math.pow(-2 * p3b + 2, 2) / 2;
        const p4 = clamp((s - 0.894) / 0.036, 0, 1);
        const ease4 = p4 < 0.5 ? 2 * p4 * p4 : 1 - Math.pow(-2 * p4 + 2, 2) / 2;

        const curCornerX = cornerX.get();
        const curCornerY = cornerY.get();
        const visW = Math.max(2 * (curCornerX - 500), 300);
        const visH = Math.max(2 * (450 - curCornerY), 500);
        const endZoom = 2;
        const baseCx = curCornerX - 0.5 * (visW / endZoom);
        const baseCy = curCornerY + 0.5 * (visH / endZoom);
        const desktopUpLift = clamp((baseCy - 235) * 1.15, 0, 95);
        const endCx = baseCx;
        const endCy = baseCy - desktopUpLift * ease4;

        const zoom = 3.26 * Math.pow(endZoom / 3.26, ease3b);
        const cx = 928 + (endCx - 928) * ease3b;
        const cy = 254 + (endCy - 254) * ease3b;
        nextTransform = `translate(500 450) scale(${zoom.toFixed(4)}) translate(${(-cx).toFixed(2)} ${(-cy).toFixed(2)})`;
      }

      if (nextTransform === null) {
        group?.removeAttribute('transform');
        frontGroup?.removeAttribute('transform');
      } else {
        group?.setAttribute('transform', nextTransform);
        frontGroup?.setAttribute('transform', nextTransform);
      }
    }

    // Primera estrella fugaz controlada directamente con el scroll sobre el Cerro
    const controlledStar = controlledStarRef.current;
    if (controlledStar) {
      if (s <= 0.622 || s >= 0.653) {
        controlledStar.setAttribute('opacity', '0');
      } else {
        const t = (s - 0.622) / 0.031;
        const moveEase = 1 - Math.pow(1 - t, 1.35);
        const sx = 374 + (296 - 374) * moveEase;
        const sy = 246 + (286 - 246) * moveEase;
        const starOpacity = t < 0.14 ? t / 0.14 : t > 0.72 ? (1 - t) / 0.28 : 1;
        const starScale = 0.8 + Math.sin(Math.PI * t) * 0.34;
        controlledStar.setAttribute(
          'transform',
          `translate(${sx.toFixed(2)} ${sy.toFixed(2)}) rotate(152.85) scale(${starScale.toFixed(3)})`
        );
        controlledStar.setAttribute('opacity', starOpacity.toFixed(3));
      }
    }

    const inCerroWindow = s >= 0.653 && s <= 0.758;
    if (!atCerroRef.current && inCerroWindow) {
      atCerroRef.current = true;
      setIsAtCerro(true);
    } else if (atCerroRef.current && (s < 0.64 || s > 0.772)) {
      atCerroRef.current = false;
      setIsAtCerro(false);
    }

    if (!vosFallTriggeredRef.current && s >= 0.436) {
      vosFallTriggeredRef.current = true;
      setIsVosFallTriggered(true);
    } else if (vosFallTriggeredRef.current && s < 0.412) {
      vosFallTriggeredRef.current = false;
      setIsVosFallTriggered(false);
    }

    // Pausar/reanudar animaciones de fondo invisibles y ciclo de las 6 gatas del río
    syncBackgroundTweens(s);
    const inValleyWindow = s >= 0.215 && s <= 0.635;
    if (valleyActiveRef.current !== inValleyWindow) {
      valleyActiveRef.current = inValleyWindow;
      setIsValleyActive(inValleyWindow);
    }

    // Fase 5 secuencial (0.935 -> 0.988):
    // 1) Ojos (0.00 -> 0.25), 2) Nariz (0.25 -> 0.46), 3) Boca y bigotes (0.46 -> 0.72), 4) Silueta (0.72 -> 1.00)
    // En gama baja evitamos reconstruir paths Bezier y tocar DOM cuando la luna aún no está mutando (s < 0.934)
    if (s >= 0.934 || moonMorphDirtyRef.current) {
      const seq = clamp((s - 0.935) / 0.053, 0, 1);

      // 1. Ojos
      const eyeProgress = clamp(seq / 0.25, 0, 1);
      const eyeEase = 1 - Math.pow(1 - eyeProgress, 2.2);
      const eyeScale = 0.2 + 0.8 * eyeEase;
      if (catEyeLeftRef.current) {
        catEyeLeftRef.current.setAttribute('opacity', eyeEase.toFixed(3));
        catEyeLeftRef.current.setAttribute(
          'transform',
          `translate(423 532) scale(${eyeScale.toFixed(3)}) translate(-423 -532)`
        );
      }
      if (catEyeRightRef.current) {
        catEyeRightRef.current.setAttribute('opacity', eyeEase.toFixed(3));
        catEyeRightRef.current.setAttribute(
          'transform',
          `translate(577 532) scale(${eyeScale.toFixed(3)}) translate(-577 -532)`
        );
      }

      // 2. Nariz
      const noseProgress = clamp((seq - 0.25) / 0.21, 0, 1);
      const noseEase = 1 - Math.pow(1 - noseProgress, 2.2);
      if (catNoseRef.current) {
        catNoseRef.current.setAttribute('opacity', noseEase.toFixed(3));
        catNoseRef.current.setAttribute(
          'transform',
          `translate(500 546) scale(${(0.45 + 0.55 * noseEase).toFixed(3)}) translate(-500 -546)`
        );
      }

      // 3. Boca y bigotes en espiral
      const mouthProgress = clamp((seq - 0.46) / 0.15, 0, 1);
      const mouthEase = 1 - Math.pow(1 - mouthProgress, 2.1);
      if (catMouthRef.current) {
        catMouthRef.current.setAttribute('opacity', mouthEase.toFixed(3));
        catMouthRef.current.setAttribute(
          'transform',
          `translate(500 636) scale(${(0.45 + 0.55 * mouthEase).toFixed(3)}) translate(-500 -636)`
        );
      }

      const whiskerProgress = clamp((seq - 0.52) / 0.2, 0, 1);
      const whiskerEase = whiskerProgress < 0.5
        ? 2 * whiskerProgress * whiskerProgress
        : 1 - Math.pow(-2 * whiskerProgress + 2, 2) / 2;
      if (catWhiskersGroupRef.current) {
        const whiskerOpacity = clamp(whiskerProgress / 0.16, 0, 1);
        catWhiskersGroupRef.current.setAttribute('opacity', whiskerOpacity.toFixed(3));
        const dashOffset = (1 - whiskerEase) * 100;
        if (!catWhiskerPathsRef.current) {
          catWhiskerPathsRef.current = Array.from(
            catWhiskersGroupRef.current.querySelectorAll('path')
          );
        }
        const paths = catWhiskerPathsRef.current;
        const dashStr = dashOffset.toFixed(2);
        for (let i = 0; i < paths.length; i += 1) {
          paths[i].setAttribute('stroke-dashoffset', dashStr);
        }
      }

      // 4. Finalmente, el círculo de la luna se transforma en la silueta del Gato de Tejada
      const rawMorph = clamp((seq - 0.72) / 0.28, 0, 1);
      const m = rawMorph < 0.5 ? 2 * rawMorph * rawMorph : 1 - Math.pow(-2 * rawMorph + 2, 2) / 2;
      moonMorphProgressRef.current = m;
      syncMoonMorphPaths();

      const tintTone = clamp(seq / 0.72, 0, 1) * 0.62 + m * 0.24;
      if (moonBodyTintRef.current) {
        moonBodyTintRef.current.setAttribute('opacity', tintTone.toFixed(3));
      }
      if (moonBodyRimRef.current) {
        moonBodyRimRef.current.setAttribute('stroke-opacity', (m * 0.42).toFixed(3));
      }
      if (moonCratersRef.current) {
        moonCratersRef.current.setAttribute(
          'opacity',
          (1 - clamp(seq / 0.85, 0, 1) * 0.62).toFixed(3)
        );
      }

      moonMorphDirtyRef.current = s >= 0.934;
    }

    if (!catWinkReadyRef.current && s >= 0.988) {
      catWinkReadyRef.current = true;
      setIsCatWinkReady(true);
    } else if (catWinkReadyRef.current && s < 0.975) {
      catWinkReadyRef.current = false;
      setIsCatWinkReady(false);
    }

    // Entrada serpenteante letra por letra desde la izquierda con recorrido lento y amplio en puro día
    const updateSnakeLine = (
      startS: number,
      baseY: number,
      pathEl: SVGPathElement | null,
      tpEl: SVGTextPathElement | null,
      groupEl: SVGGElement | null
    ) => {
      if (!pathEl || !tpEl || !groupEl) return;
      const p = clamp((s - startS) / 0.106, 0, 1);
      const enter = clamp(p / 0.14, 0, 1);
      const exit = 1 - clamp((s - 0.179) / 0.023, 0, 1);
      const opacity = enter * exit;
      const exitY = clamp((s - 0.179) / 0.026, 0, 1) * -26;

      if (opacity <= 0.002) {
        groupEl.setAttribute('opacity', '0');
        return;
      }

      const smoothP = p * p * (3 - 2 * p);
      const travelEase = 0.45 * p + 0.55 * smoothP;
      const offsetPct = 22 + 28 * travelEase;
      const settle = clamp((p - 0.68) / 0.32, 0, 1);
      const smoothSettle = settle * settle * (3 - 2 * settle);
      const amp = 23 * (1 - smoothSettle);
      const phase = p * Math.PI * 6.4;

      pathEl.setAttribute('d', buildSnakeWavePath(baseY, amp, phase));
      tpEl.setAttribute('startOffset', `${offsetPct.toFixed(2)}%`);
      groupEl.setAttribute('opacity', opacity.toFixed(3));
      groupEl.setAttribute('transform', exitY === 0 ? '' : `translate(0 ${exitY.toFixed(2)})`);
    };

    updateSnakeLine(
      0.052,
      292,
      sabrocitoPathRef.current,
      sabrocitoTextPathRef.current,
      sabrocitoGroupRef.current
    );
    updateSnakeLine(
      0.066,
      320,
      cumplePathRef.current,
      cumpleTextPathRef.current,
      cumpleGroupRef.current
    );

    // Solo la palabra "cumple" sale volando en un zoom 3D grande atravesando la pantalla al desaparecer
    const wordSpan = cumpleWordSpanRef.current;
    const zoomGroup = cumple3DGroupRef.current;
    const zoomWrap = cumple3DWrapRef.current;
    const zoomText = cumple3DTextRef.current;
    const zoomEcho = cumple3DEchoRef.current;
    if (wordSpan && zoomGroup && zoomWrap && zoomText && zoomEcho) {
      if (s < 0.182 || s >= 0.213) {
        wordSpan.setAttribute('fill-opacity', s < 0.182 ? '1' : '0');
        zoomGroup.setAttribute('opacity', '0');
      } else {
        wordSpan.setAttribute('fill-opacity', '0');
        const zt = clamp((s - 0.182) / 0.031, 0, 1);
        const cx = cumpleCenterXRef.current;
        const cxStr = cx.toFixed(2);
        zoomText.setAttribute('x', cxStr);
        zoomEcho.setAttribute('x', cxStr);

        // Proyección perspectiva 1 / (1 - z) para atravesar el lente hacia el frente
        const zDepth = Math.pow(zt, 1.42);
        const sc = 1 / Math.max(0.04, 1 - 0.96 * zDepth);
        const sy = sc * (1 - 0.1 * Math.sin(Math.PI * zt));
        const rot = -4.5 * Math.sin(Math.PI * Math.min(1, zt * 1.15));
        const tx = cx + (500 - cx) * Math.min(1, zt * 1.35);
        const ty = 320 + (445 - 320) * Math.pow(zt, 0.85);
        const zoomOpacity = 1 - Math.pow(clamp((zt - 0.66) / 0.34, 0, 1), 1.3);

        zoomGroup.setAttribute('opacity', zoomOpacity.toFixed(3));
        zoomWrap.setAttribute(
          'transform',
          `translate(${tx.toFixed(2)} ${ty.toFixed(2)}) rotate(${rot.toFixed(2)}) scale(${sc.toFixed(3)} ${sy.toFixed(3)}) translate(${(-cx).toFixed(2)} -320)`
        );
        zoomEcho.setAttribute('opacity', (0.28 * Math.sin(Math.PI * zt)).toFixed(3));
        zoomEcho.setAttribute(
          'transform',
          `translate(${cxStr} 312) scale(0.88) translate(-${cxStr} -312)`
        );
      }
    }
  };

  useMotionValueEvent(smoothScroll, 'change', applyCameraTransform);
  useMotionValueEvent(cornerX, 'change', () => applyCameraTransform(smoothScroll.get()));
  useMotionValueEvent(cornerY, 'change', () => applyCameraTransform(smoothScroll.get()));

  useEffect(() => {
    const measureCumpleCenter = () => {
      if (cumpleMeasureFullRef.current && cumpleMeasureWordRef.current) {
        const fullW = cumpleMeasureFullRef.current.getComputedTextLength();
        const wordW = cumpleMeasureWordRef.current.getComputedTextLength();
        if (fullW > 0 && wordW > 0) {
          cumpleCenterXRef.current = 500 + (fullW - wordW) / 2;
        }
      }
    };

    measureCumpleCenter();
    applyCameraTransform(smoothScroll.get());
    let active = true;
    document.fonts?.ready.then(() => {
      if (active) {
        measureCumpleCenter();
        applyCameraTransform(smoothScroll.get());
      }
    });
    window.addEventListener('resize', measureCumpleCenter, { passive: true });
    return () => {
      active = false;
      window.removeEventListener('resize', measureCumpleCenter);
    };
  }, [smoothScroll]);

  // Estrellas fugaces ocasionales y aleatorias solo al estar enfocando el cerro
  useEffect(() => {
    if (!isAtCerro) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let timerId: number | null = null;
    let activeTween: gsap.core.Timeline | null = null;
    let cancelled = false;

    const launchShootingStar = () => {
      if (cancelled) return;
      const star = shootingStarRef.current;
      if (star) {
        const fromRight = Math.random() > 0.32;
        const startX = fromRight ? 352 + Math.random() * 40 : 276 + Math.random() * 34;
        const startY = 208 + Math.random() * 54;
        const travelDist = 34 + Math.random() * 28;
        const angleDeg = fromRight ? 148 + Math.random() * 22 : 12 + Math.random() * 22;
        const rad = (angleDeg * Math.PI) / 180;
        const endX = startX + Math.cos(rad) * travelDist;
        const endY = startY + Math.sin(rad) * travelDist;
        const duration = 0.65 + Math.random() * 0.42;
        const scale = 0.75 + Math.random() * 0.5;

        activeTween?.kill();
        gsap.set(star, {
          x: startX,
          y: startY,
          rotation: angleDeg,
          scale,
          opacity: 0,
          svgOrigin: '0 0',
        });

        activeTween = gsap
          .timeline()
          .to(star, { opacity: 1, duration: duration * 0.16, ease: 'power1.out' }, 0)
          .to(star, { x: endX, y: endY, duration, ease: 'power1.out' }, 0)
          .to(
            star,
            { opacity: 0, duration: duration * 0.44, ease: 'power2.in' },
            duration * 0.56
          );
      }

      const nextDelayMs = 3200 + Math.random() * 5800;
      timerId = window.setTimeout(launchShootingStar, nextDelayMs);
    };

    const firstDelayMs = 2400 + Math.random() * 2800;
    timerId = window.setTimeout(launchShootingStar, firstDelayMs);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      activeTween?.kill();
      if (shootingStarRef.current) {
        gsap.set(shootingStarRef.current, { opacity: 0 });
      }
    };
  }, [isAtCerro]);

  // Al terminar la transformación final: 1) guiña ojo izquierdo -> 2) mueve orejitas -> 3) rebota bigote espiral -> 4) parpadeo natural y aleatorio
  useEffect(() => {
    const openLeftEye = catLeftEyeOpenRef.current;
    const openRightEye = catRightEyeOpenRef.current;
    const winkEye = catLeftEyeWinkRef.current;
    const blinkLeftLid = catLeftEyeBlinkRef.current;
    const blinkRightLid = catRightEyeBlinkRef.current;
    const rightWhisker = catRightWhiskerSpiralRef.current;

    const resetEyesAndReaction = () => {
      earWiggleRef.current.left = 0;
      earWiggleRef.current.right = 0;
      syncMoonMorphPaths();
      if (openLeftEye) gsap.set(openLeftEye, { scaleY: 1, opacity: 1, svgOrigin: '423 532' });
      if (openRightEye) gsap.set(openRightEye, { scaleY: 1, opacity: 1, svgOrigin: '577 532' });
      if (winkEye) gsap.set(winkEye, { scaleY: 0.7, opacity: 0, svgOrigin: '423 532' });
      if (blinkLeftLid) gsap.set(blinkLeftLid, { opacity: 0, svgOrigin: '423 532' });
      if (blinkRightLid) gsap.set(blinkRightLid, { opacity: 0, svgOrigin: '577 532' });
      if (rightWhisker) gsap.set(rightWhisker, { rotation: 0, scaleX: 1, scaleY: 1, svgOrigin: '566 652' });
    };

    if (!isCatWinkReady) {
      resetEyesAndReaction();
      return;
    }

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (
      prefersReduced ||
      !openLeftEye ||
      !openRightEye ||
      !winkEye ||
      !blinkLeftLid ||
      !blinkRightLid ||
      !rightWhisker
    ) {
      return;
    }

    let timerId: number | null = null;
    let blinkTimerId: number | null = null;
    let activeReaction: gsap.core.Timeline | null = null;
    let activeBlink: gsap.core.Timeline | null = null;
    let cancelled = false;

    const scheduleNextBlink = (minDelayMs = 3400, maxDelayMs = 8800) => {
      if (cancelled) return;
      const baseDelay = minDelayMs + Math.random() * (maxDelayMs - minDelayMs);
      const calmExtra = Math.random() < 0.28 ? 1800 + Math.random() * 2800 : 0;
      blinkTimerId = window.setTimeout(runNaturalBlink, baseDelay + calmExtra);
    };

    const addSingleBlink = (
      tl: gsap.core.Timeline,
      atTime: number,
      closeDur: number,
      holdDur: number,
      openDur: number
    ) => {
      tl.to(
        [openLeftEye, openRightEye],
        { scaleY: 0.06, opacity: 0.1, duration: closeDur, ease: 'power2.in' },
        atTime
      )
        .to(
          [blinkLeftLid, blinkRightLid],
          { opacity: 0.95, duration: closeDur * 0.75, ease: 'power1.out' },
          atTime + closeDur * 0.35
        )
        .to(
          [blinkLeftLid, blinkRightLid],
          { opacity: 0, duration: openDur * 0.7, ease: 'power1.in' },
          atTime + closeDur + holdDur
        )
        .to(
          [openLeftEye, openRightEye],
          { scaleY: 1, opacity: 1, duration: openDur, ease: 'power2.out' },
          atTime + closeDur + holdDur
        );
    };

    const runNaturalBlink = () => {
      if (cancelled) return;
      activeBlink?.kill();

      const roll = Math.random();
      const tl = gsap.timeline({
        onComplete: () => {
          scheduleNextBlink();
        },
      });

      if (roll < 0.16) {
        // Parpadeo doble rápido y natural
        addSingleBlink(tl, 0, 0.08, 0.025, 0.1);
        addSingleBlink(tl, 0.34, 0.085, 0.03, 0.115);
      } else if (roll < 0.28) {
        // Parpadeo lento y relajado tipo "guiño tierno de gato"
        addSingleBlink(tl, 0, 0.15, 0.1, 0.18);
      } else {
        // Parpadeo sencillo con ligera variación orgánica de ritmo
        const speedJitter = 0.88 + Math.random() * 0.28;
        addSingleBlink(tl, 0, 0.09 * speedJitter, 0.035 * speedJitter, 0.125 * speedJitter);
      }

      activeBlink = tl;
    };

    const triggerFinalReaction = () => {
      if (cancelled) return;
      activeReaction?.kill();
      activeBlink?.kill();

      resetEyesAndReaction();

      activeReaction = gsap
        .timeline({
          onUpdate: syncMoonMorphPaths,
          onComplete: () => {
            scheduleNextBlink(2600, 5400);
          },
        })
        // 1. Primero: guiño del ojo izquierdo
        .to(openLeftEye, { scaleY: 0.08, opacity: 0, duration: 0.13, ease: 'power2.in' }, 0)
        .to(winkEye, { scaleY: 1, opacity: 1, duration: 0.12, ease: 'power2.out' }, 0.08)
        .to(winkEye, { scaleY: 0.75, opacity: 0, duration: 0.11, ease: 'power2.in' }, 0.42)
        .to(openLeftEye, { scaleY: 1, opacity: 1, duration: 0.18, ease: 'back.out(1.6)' }, 0.46)
        // 2. Después del guiño: meneo tierno y emocionado de las dos orejitas
        .to(earWiggleRef.current, { left: 1.05, right: 1.05, duration: 0.12, ease: 'power2.out' }, 0.68)
        .to(earWiggleRef.current, { left: -0.4, right: -0.4, duration: 0.12, ease: 'power2.inOut' }, 0.8)
        .to(earWiggleRef.current, { left: 0.95, right: -0.22, duration: 0.13, ease: 'power2.inOut' }, 0.92)
        .to(earWiggleRef.current, { left: -0.22, right: 0.95, duration: 0.13, ease: 'power2.inOut' }, 1.05)
        .to(earWiggleRef.current, { left: 0.92, right: 0.92, duration: 0.12, ease: 'power2.out' }, 1.18)
        .to(earWiggleRef.current, { left: 0, right: 0, duration: 0.24, ease: 'back.out(1.9)' }, 1.3)
        // 3. Finalmente: rebote elástico en el bigote espiral del lado derecho
        .to(rightWhisker, { rotation: -15, scaleX: 1.08, scaleY: 0.93, duration: 0.12, ease: 'power2.out' }, 1.56)
        .to(rightWhisker, { rotation: 0, scaleX: 1, scaleY: 1, duration: 0.78, ease: 'elastic.out(1.25, 0.34)' }, 1.68);
    };

    timerId = window.setTimeout(triggerFinalReaction, 380);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      if (blinkTimerId !== null) window.clearTimeout(blinkTimerId);
      activeReaction?.kill();
      activeBlink?.kill();
      resetEyesAndReaction();
    };
  }, [isCatWinkReady]);

  // "y sin vos no es lo mismo.": aparece derecho al frente, tiembla adelante y atrás dos veces, y cae hacia atrás al piso
  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const syncCurrent = () => applyVosTilt(vosTiltRef.current.deg);

    if (prefersReduced) {
      vosTiltRef.current.deg = VOS_FINAL_ROTATE_X;
      syncCurrent();
      return;
    }

    if (!isVosFallTriggered) {
      vosTiltRef.current.deg = 0;
      syncCurrent();
      window.addEventListener('resize', syncCurrent, { passive: true });
      let active = true;
      document.fonts?.ready.then(() => {
        if (active) syncCurrent();
      });
      return () => {
        active = false;
        window.removeEventListener('resize', syncCurrent);
      };
    }

    vosTiltRef.current.deg = 0;
    syncCurrent();

    const tl = gsap
      .timeline({ onUpdate: syncCurrent })
      // Breve pausa erguido al frente para leerlo derecho antes de perder el equilibrio
      .to(vosTiltRef.current, { deg: -13, duration: 0.16, ease: 'sine.inOut' }, 0.24)
      // 1ra oscilación: adelante -> atrás
      .to(vosTiltRef.current, { deg: 16, duration: 0.18, ease: 'sine.inOut' })
      // 2da oscilación: adelante -> atrás (pierde el equilibrio)
      .to(vosTiltRef.current, { deg: -10, duration: 0.16, ease: 'sine.inOut' })
      .to(vosTiltRef.current, { deg: 22, duration: 0.21, ease: 'power1.out' })
      // Caída hacia atrás al piso acelerada por gravedad
      .to(vosTiltRef.current, { deg: VOS_FINAL_ROTATE_X, duration: 0.24, ease: 'power2.in' })
      // Rebote natural sobre el piso hasta quedar en su posición definitiva final (50deg)
      .to(vosTiltRef.current, { deg: 44.5, duration: 0.09, ease: 'power2.out' })
      .to(vosTiltRef.current, { deg: VOS_FINAL_ROTATE_X, duration: 0.08, ease: 'power2.in' })
      .to(vosTiltRef.current, { deg: 48.2, duration: 0.06, ease: 'power2.out' })
      .to(vosTiltRef.current, { deg: VOS_FINAL_ROTATE_X, duration: 0.06, ease: 'power2.in' });

    window.addEventListener('resize', syncCurrent, { passive: true });
    return () => {
      tl.kill();
      window.removeEventListener('resize', syncCurrent);
    };
  }, [isVosFallTriggered]);

  // Sky & mountain transition: bright daytime -> golden sunset -> deep twilight ocaso
  const dayCloudsOpacity = useTransform(sceneScroll, [0, 0.14, 0.32], [0.92, 0.62, 0]);
  const dayMountainsOpacity = useTransform(sceneScroll, [0, 0.16, 0.48], [0.94, 0.72, 0]);
  const cloudsTiltX = useTransform(smoothTiltX, (tx) => tx * -6);
  const goldenSkyOpacity = useTransform(sceneScroll, [0.06, 0.45, 0.88], [0, 0.92, 0.25]);
  const ocasoSkyOpacity = useTransform(sceneScroll, [0.28, 0.95], [0, 0.96]);
  const nightAmbianceOpacity = useTransform(sceneScroll, [0.46, 0.94], [0, 1]);

  // Camino de luces que se enciende solo, lento y progresivo al llegar el ocaso
  const [isPathLit, setIsPathLit] = useState(false);
  const pathLitRef = useRef(false);

  useMotionValueEvent(sceneScroll, 'change', (latest) => {
    if (!pathLitRef.current && latest >= 0.5) {
      pathLitRef.current = true;
      setIsPathLit(true);
    } else if (pathLitRef.current && latest < 0.42) {
      pathLitRef.current = false;
      setIsPathLit(false);
    }
  });

  useEffect(() => {
    if (sceneScroll.get() >= 0.5 && !pathLitRef.current) {
      pathLitRef.current = true;
      setIsPathLit(true);
    }
  }, [sceneScroll]);

  // Apertura limpia: en progreso 0 solo se ve el cielo azul con nubes; al empezar a enrollar suben el sol y los cerros
  const worldRevealOpacity = useTransform(smoothScroll, [0.002, 0.028], [0, 1], { clamp: true });
  const worldSunRiseY = useTransform(smoothScroll, [0.002, 0.044], [290, 0], { clamp: true });
  const worldMtnRiseY = useTransform(smoothScroll, [0.003, 0.046], [430, 0], { clamp: true });
  const introExtraCloudsOpacity = useTransform(smoothScroll, [0.004, 0.04], [0.92, 0], {
    clamp: true,
  });
  const enrollPromptOpacity = useTransform(smoothScroll, [0, 0.022], [1, 0], { clamp: true });
  const enrollPromptY = useTransform(smoothScroll, [0, 0.026], [0, -34], { clamp: true });

  const sunX = useTransform(
    [sceneScroll, smoothScroll, smoothTiltX, cornerX],
    ([s, fullS, tx, cx]: number[]) => {
      const p = clamp(s / 0.94, 0, 1);
      const targetDx = cx - 500;
      const arcOffsetX = targetDx * p - 145 * Math.sin(Math.PI * p);

      const p4 = clamp((fullS - 0.894) / 0.036, 0, 1);
      const ease4 = p4 < 0.5 ? 2 * p4 * p4 : 1 - Math.pow(-2 * p4 + 2, 2) / 2;
      const visW = Math.max(2 * (cx - 500), 300);
      const centerMoonX = cx - 0.5 * (visW / 2);
      const centerShiftX = (centerMoonX - cx) * ease4;

      return arcOffsetX + centerShiftX + tx * -10 * (1 - p * 0.75) * (1 - ease4);
    }
  );
  const sunScrollY = useTransform(
    [sceneScroll, smoothScroll, cornerY, worldSunRiseY],
    ([s, fullS, cy, riseY]: number[]) => {
      const p = clamp(s / 0.94, 0, 1);
      const targetDy = cy - 575;
      const arcOffsetY = targetDy * p - 44 * Math.sin(Math.PI * p);

      const p4 = clamp((fullS - 0.894) / 0.036, 0, 1);
      const ease4 = p4 < 0.5 ? 2 * p4 * p4 : 1 - Math.pow(-2 * p4 + 2, 2) / 2;
      const visH = Math.max(2 * (450 - cy), 500);
      const baseCy = cy + 0.5 * (visH / 2);
      const desktopUpLift = clamp((baseCy - 235) * 1.15, 0, 95);
      const centerMoonY = baseCy - desktopUpLift;
      const centerShiftY = (centerMoonY - cy) * ease4;

      return arcOffsetY + centerShiftY + riseY;
    }
  );
  const sunScale = useTransform(sceneScroll, [0, 0.94], [1, 0.46]);
  const baseRaysOpacity = useTransform(sceneScroll, [0, 0.4, 0.72, 0.88], [0.46, 0.24, 0.06, 0]);
  const raysOpacity = useTransform(
    [baseRaysOpacity, worldRevealOpacity],
    ([base, rev]: number[]) => base * rev
  );
  const baseSunScrollOpacity = useTransform(sceneScroll, [0, 0.52, 0.78, 0.94], [1, 0.88, 0.82, 0.95]);
  const sunScrollOpacity = useTransform(
    [baseSunScrollOpacity, worldRevealOpacity],
    ([base, rev]: number[]) => base * rev
  );
  const sunOcasoOpacity = useTransform(sceneScroll, [0.22, 0.62, 0.85], [0, 0.85, 0]);
  const sunOrbOpacity = useTransform(sceneScroll, [0.56, 0.86], [1, 0]);
  const moonOpacity = useTransform(sceneScroll, [0.58, 0.9], [0, 1]);

  // Fase 5 paso 4 (0.973 -> 0.988): expansión suave del halo lunar cuando el círculo muta en gato
  const moonHaloScale = useTransform(smoothScroll, [0.973, 0.988], [1, 1.12], { clamp: true });

  const leftMountainX = useTransform(
    [sceneScroll, smoothTiltX, tiltDamp],
    ([s, tx, damp]: number[]) => s * -16 + tx * 24 * damp
  );
  const leftMountainY = useTransform(
    [sceneScroll, smoothTiltY, tiltDamp, worldMtnRiseY],
    ([s, ty, damp, riseY]: number[]) => s * -68 + ty * 11 * damp + riseY
  );

  const rightMountainX = useTransform(
    [sceneScroll, smoothTiltX, tiltDamp],
    ([s, tx, damp]: number[]) => s * 16 + tx * 36 * damp
  );
  const rightMountainY = useTransform(
    [sceneScroll, smoothTiltY, tiltDamp, worldMtnRiseY],
    ([s, ty, damp, riseY]: number[]) => s * -58 + ty * 16 * damp + riseY
  );

  const valleyOpacity = useTransform(sceneScroll, [0.1, 0.55], [0, 1]);
  const valleyY = useTransform(
    [sceneScroll, smoothTiltY],
    ([s, ty]: number[]) => (1 - clamp((s - 0.08) / 0.55, 0, 1)) * 90 + ty * 8
  );
  const valleyX = useTransform(smoothTiltX, (tx) => tx * 16);

  // Shared upper-bank parallax & rise for the 3 upper Guayacanes
  const upperTreesY = useTransform(
    [sceneScroll, smoothTiltY],
    ([s, ty]: number[]) => (1 - clamp((s - 0.06) / 0.36, 0, 1)) * 34 + ty * 10
  );
  const upperTreesX = useTransform(smoothTiltX, (tx) => tx * 20);

  // River with 2 curves (se oscurece al bajar y caer la noche)
  const riverOpacity = useTransform(sceneScroll, [0.12, 0.42], [0, 1]);
  const riverSweepWidth = useTransform(sceneScroll, [0.12, 0.8], [0, 1200]);
  const riverNightOpacity = useTransform(sceneScroll, [0.42, 0.92], [0, 0.94]);
  const riverStreamNightDim = useTransform(sceneScroll, [0.42, 0.92], [1, 0.26]);
  const riverParallaxX = useTransform(smoothTiltX, (tx) => tx * 24);
  const riverParallaxY = useTransform(
    [sceneScroll, smoothTiltY],
    ([s, ty]: number[]) => (1 - clamp((s - 0.1) / 0.6, 0, 1)) * 32 + ty * 12
  );

  // Shared lower-bank parallax & rise for the 2 foreground Guayacanes
  const lowerTreesY = useTransform(
    [sceneScroll, smoothTiltY],
    ([s, ty]: number[]) => (1 - clamp((s - 0.22) / 0.34, 0, 1)) * 42 + ty * 14
  );
  const lowerTreesX = useTransform(smoothTiltX, (tx) => tx * 30);

  // Staggered opacity reveal for the 5 Guayacanes (2 yellow + 3 pink)
  const tree1Opacity = useTransform(sceneScroll, [0.06, 0.26], [0, 1]);
  const tree2Opacity = useTransform(sceneScroll, [0.12, 0.32], [0, 1]);
  const tree3Opacity = useTransform(sceneScroll, [0.18, 0.38], [0, 1]);
  const tree4Opacity = useTransform(sceneScroll, [0.24, 0.44], [0, 1]);
  const tree5Opacity = useTransform(sceneScroll, [0.3, 0.5], [0, 1]);

  // 6 Gatas del Río silhouettes roaming across the landscape
  const gatasOpacity = useTransform(sceneScroll, [0.08, 0.3], [0, 1]);

  const introTitleY = useTransform(smoothScroll, [0.014, 0.052, 0.179, 0.205], [430, 0, 0, -26], {
    clamp: true,
  });
  const introTitleOpacity = useTransform(
    smoothScroll,
    [0.014, 0.02, 0.026, 0.179, 0.201],
    [0, 0.85, 1, 1, 0],
    { clamp: true }
  );
  const introSubtitleY = useTransform(smoothScroll, [0.038, 0.064, 0.179, 0.205], [26, 0, 0, -26], {
    clamp: true,
  });
  const introSubtitleOpacity = useTransform(
    smoothScroll,
    [0.038, 0.064, 0.179, 0.201],
    [0, 1, 1, 0],
    { clamp: true }
  );

  // Visibilidad estricta por ventana de escena (evita copies fantasma y ahorra rasterización SVG en gama baja)
  const enrollPromptVisibility = useTransform(smoothScroll, (s) =>
    s < 0.026 ? 'visible' : 'hidden'
  );
  const starsVisibility = useTransform(smoothScroll, (s) => (s >= 0.278 ? 'visible' : 'hidden'));
  const dayCloudsVisibility = useTransform(smoothScroll, (s) => (s < 0.27 ? 'visible' : 'hidden'));
  const sunburstVisibility = useTransform(smoothScroll, (s) =>
    s > 0.001 && s < 0.355 ? 'visible' : 'hidden'
  );
  const frontLayerVisibility = useTransform(smoothScroll, (s) =>
    s >= 0.215 && s <= 0.635 ? 'visible' : 'hidden'
  );
  const copy1Visibility = useTransform(smoothScroll, (s) =>
    s >= 0.012 && s <= 0.214 ? 'visible' : 'hidden'
  );
  const copy2Visibility = useTransform(smoothScroll, (s) =>
    s >= 0.22 && s <= 0.546 ? 'visible' : 'hidden'
  );
  const copy2GroupOpacity = useTransform(
    smoothScroll,
    [0.22, 0.23, 0.506, 0.542],
    [0, 1, 1, 0],
    { clamp: true }
  );
  const copy2VosVisibility = useTransform(smoothScroll, (s) =>
    s >= 0.416 && s <= 0.548 ? 'visible' : 'hidden'
  );
  const copy3Visibility = useTransform(smoothScroll, (s) =>
    s >= 0.648 && s <= 0.77 ? 'visible' : 'hidden'
  );
  const copy4Visibility = useTransform(smoothScroll, (s) =>
    s >= 0.798 && s <= 0.858 ? 'visible' : 'hidden'
  );

  // Segundo copy: aparece en el atardecer y desaparece por completo antes del zoom al Cerro de las Tres Cruces (0.558)
  const copy2DriftY = useTransform(smoothScroll, (s) => {
    const ratio = getCopy2CameraRise(s) / COPY2_HOLD_CAMERA_RISE;
    return ratio * 58;
  });
  const copy2KickerY = useTransform(smoothScroll, [0.224, 0.251, 0.506, 0.542], [18, 0, 0, 12], {
    clamp: true,
  });
  const copy2KickerOpacity = useTransform(
    smoothScroll,
    [0.224, 0.249, 0.506, 0.54],
    [0, 1, 1, 0],
    { clamp: true }
  );
  const copy2TitleY = useTransform(smoothScroll, [0.231, 0.261, 0.506, 0.542], [26, 0, 0, 14], {
    clamp: true,
  });
  const copy2TitleScale = useTransform(smoothScroll, [0.231, 0.261], [0.88, 1], { clamp: true });
  const copy2TitleOpacity = useTransform(
    smoothScroll,
    [0.231, 0.258, 0.506, 0.54],
    [0, 1, 1, 0],
    { clamp: true }
  );
  const copy2DateY = useTransform(smoothScroll, [0.389, 0.418, 0.506, 0.542], [22, 0, 0, 12], {
    clamp: true,
  });
  const copy2DateOpacity = useTransform(
    smoothScroll,
    [0.389, 0.417, 0.506, 0.54],
    [0, 1, 1, 0],
    { clamp: true }
  );
  const copy2TardeY = useTransform(smoothScroll, [0.403, 0.433, 0.506, 0.542], [22, 0, 0, 12], {
    clamp: true,
  });
  const copy2TardeOpacity = useTransform(
    smoothScroll,
    [0.403, 0.431, 0.506, 0.54],
    [0, 1, 1, 0],
    { clamp: true }
  );
  const copy2VosY = useTransform(smoothScroll, [0.42, 0.438, 0.506, 0.544], [20, 0, 0, 14], {
    clamp: true,
  });
  const copy2VosOpacity = useTransform(
    smoothScroll,
    [0.42, 0.438, 0.506, 0.542],
    [0, 1, 1, 0],
    { clamp: true }
  );
  const vosTopPct = useTransform([cornerY, smoothScroll], ([cy, s]: number[]) => {
    const visH = Math.max(2 * (450 - cy), 500);
    const maxVisY = 900 - cy;
    const targetY = Math.min(785, maxVisY - 82) + getCopy2CameraRise(s);
    return `${(((targetY - cy) / visH) * 100).toFixed(2)}%`;
  });

  // Tercer copy: sobre el cielo nocturno encima del Cerro de las Tres Cruces tras la estrella fugaz (0.652 -> 0.766)
  const copy3TitleY = useTransform(smoothScroll, [0.652, 0.68, 0.744, 0.768], [22, 0, 0, -24], {
    clamp: true,
  });
  const copy3TitleOpacity = useTransform(
    smoothScroll,
    [0.652, 0.678, 0.744, 0.766],
    [0, 1, 1, 0],
    { clamp: true }
  );
  const copy3BodyY = useTransform(smoothScroll, [0.668, 0.698, 0.744, 0.768], [24, 0, 0, -24], {
    clamp: true,
  });
  const copy3BodyScale = useTransform(smoothScroll, [0.668, 0.698], [0.93, 1], { clamp: true });
  const copy3BodyOpacity = useTransform(
    smoothScroll,
    [0.668, 0.696, 0.744, 0.766],
    [0, 1, 1, 0],
    { clamp: true }
  );
  const copy3JokeY = useTransform(smoothScroll, [0.688, 0.716, 0.744, 0.768], [20, 0, 0, -20], {
    clamp: true,
  });
  const copy3JokeScale = useTransform(smoothScroll, [0.688, 0.716], [0.88, 1], { clamp: true });
  const copy3JokeOpacity = useTransform(
    smoothScroll,
    [0.688, 0.714, 0.744, 0.766],
    [0, 1, 1, 0],
    { clamp: true }
  );

  // Cuarto copy: sobre el cielo estrellado encima de Cristo Rey (0.800 -> 0.854, reposo en 0.828)
  const copy4TitleY = useTransform(smoothScroll, [0.8, 0.816, 0.838, 0.854], [20, 0, 0, -22], {
    clamp: true,
  });
  const copy4TitleOpacity = useTransform(
    smoothScroll,
    [0.8, 0.815, 0.838, 0.852],
    [0, 1, 1, 0],
    { clamp: true }
  );
  const copy4PlaceY = useTransform(smoothScroll, [0.808, 0.822, 0.838, 0.854], [22, 0, 0, -22], {
    clamp: true,
  });
  const copy4PlaceScale = useTransform(smoothScroll, [0.808, 0.822], [0.93, 1], { clamp: true });
  const copy4PlaceOpacity = useTransform(
    smoothScroll,
    [0.808, 0.821, 0.838, 0.852],
    [0, 1, 1, 0],
    { clamp: true }
  );
  const copy4DetailsY = useTransform(smoothScroll, [0.814, 0.826, 0.838, 0.854], [18, 0, 0, -20], {
    clamp: true,
  });
  const copy4DetailsOpacity = useTransform(
    smoothScroll,
    [0.814, 0.825, 0.838, 0.852],
    [0, 1, 1, 0],
    { clamp: true }
  );

  return (
    <div
      ref={stageRef}
      onPointerDown={handleStagePointerDown}
      onPointerMove={handleStagePointerMove}
      onPointerUp={handleStagePointerEnd}
      onPointerCancel={handleStagePointerEnd}
      style={{ contain: 'layout style paint' }}
      className="relative w-full h-dvh overflow-hidden select-none touch-none bg-[#090617]"
      aria-label="Paisaje caleño interactivo controlado con la bandera vertical de Cali o deslizando hacia arriba"
    >
        <svg
          viewBox="0 0 1000 900"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full block"
          role="img"
          aria-label="Paisaje caleño del día al ocaso con el Cerro de las Tres Cruces, río, cinco guayacanes y seis siluetas de gatas"
        >
          <defs>
            <linearGradient id="skyDaytime" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0369A1" />
              <stop offset="32%" stopColor="#0284C7" />
              <stop offset="62%" stopColor="#38BDF8" />
              <stop offset="84%" stopColor="#BAE6FD" />
              <stop offset="100%" stopColor="#FEF3C7" />
            </linearGradient>

            <linearGradient id="skyGoldenSunset" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6D28D9" />
              <stop offset="26%" stopColor="#DB2777" />
              <stop offset="52%" stopColor="#F97316" />
              <stop offset="78%" stopColor="#FACC15" />
              <stop offset="100%" stopColor="#FDE047" />
            </linearGradient>

            <linearGradient id="skyOcaso" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#090617" />
              <stop offset="28%" stopColor="#1E1038" />
              <stop offset="56%" stopColor="#4A0D3F" />
              <stop offset="78%" stopColor="#831843" />
              <stop offset="93%" stopColor="#B45309" />
              <stop offset="100%" stopColor="#2A1022" />
            </linearGradient>

            <linearGradient id="dayCloudGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
              <stop offset="68%" stopColor="#F0F9FF" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#BAE6FD" stopOpacity="0.82" />
            </linearGradient>

            <radialGradient id="sunGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFFBEB" />
              <stop offset="52%" stopColor="#FEF08A" />
              <stop offset="100%" stopColor="#FACC15" />
            </radialGradient>

            <radialGradient id="sunOcasoGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FDBA74" />
              <stop offset="55%" stopColor="#F97316" />
              <stop offset="100%" stopColor="#BE123C" />
            </radialGradient>

            <radialGradient id="sunHalo" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.6" />
              <stop offset="60%" stopColor="#FACC15" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#F97316" stopOpacity="0" />
            </radialGradient>

            <radialGradient id="moonHalo" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#F8FAFC" stopOpacity="0.44" />
              <stop offset="55%" stopColor="#CBD5E1" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#94A3B8" stopOpacity="0" />
            </radialGradient>

            <radialGradient id="moonDiscGrad" gradientUnits="userSpaceOnUse" cx="445" cy="520" r="200">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="38%" stopColor="#E2E8F0" />
              <stop offset="74%" stopColor="#CBD5E1" />
              <stop offset="100%" stopColor="#94A3B8" />
            </radialGradient>

            <radialGradient id="moonLimbShade" gradientUnits="userSpaceOnUse" cx="545" cy="620" r="190">
              <stop offset="0%" stopColor="#CBD5E1" stopOpacity="0" />
              <stop offset="65%" stopColor="#64748B" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#475569" stopOpacity="0.48" />
            </radialGradient>

            <radialGradient id="tejadaSilverGrad" gradientUnits="userSpaceOnUse" cx="445" cy="510" r="225">
              <stop offset="0%" stopColor="#E2E8F0" />
              <stop offset="40%" stopColor="#CBD5E1" />
              <stop offset="76%" stopColor="#94A3B8" />
              <stop offset="100%" stopColor="#64748B" />
            </radialGradient>

            <linearGradient id="tejadaFeatureSilverGrad" gradientUnits="userSpaceOnUse" x1="370" y1="485" x2="630" y2="680">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="55%" stopColor="#F1F5F9" />
              <stop offset="100%" stopColor="#E2E8F0" />
            </linearGradient>

            <clipPath id="moonMorphClip" clipPathUnits="userSpaceOnUse">
              <path ref={moonClipPathRef} d={INITIAL_MOON_PATH} />
            </clipPath>

            <path id="sabrocitoSnakePath" ref={sabrocitoPathRef} d={INITIAL_SABROCITO_PATH} />
            <path id="cumpleSnakePath" ref={cumplePathRef} d={INITIAL_CUMPLE_PATH} />

            <linearGradient
              id="mountainLeft"
              gradientUnits="userSpaceOnUse"
              x1="290"
              y1="390"
              x2="360"
              y2="885"
            >
              <stop offset="0%" stopColor="#9D174D" />
              <stop offset="52%" stopColor="#6B103B" />
              <stop offset="84%" stopColor="#320E23" />
              <stop offset="100%" stopColor="#220C1B" />
            </linearGradient>

            <linearGradient id="mountainLeftDay" x1="0.2" y1="0" x2="0.4" y2="1">
              <stop offset="0%" stopColor="#2E7D5B" />
              <stop offset="48%" stopColor="#1B5E42" />
              <stop offset="100%" stopColor="#0F3A2B" />
            </linearGradient>

            <linearGradient
              id="mountainRight"
              gradientUnits="userSpaceOnUse"
              x1="760"
              y1="370"
              x2="650"
              y2="885"
            >
              <stop offset="0%" stopColor="#831843" />
              <stop offset="52%" stopColor="#580D31" />
              <stop offset="84%" stopColor="#300E22" />
              <stop offset="100%" stopColor="#220C1B" />
            </linearGradient>

            <linearGradient id="mountainRightDay" x1="0.8" y1="0" x2="0.6" y2="1">
              <stop offset="0%" stopColor="#266D52" />
              <stop offset="50%" stopColor="#164E39" />
              <stop offset="100%" stopColor="#0B2E22" />
            </linearGradient>

            <linearGradient
              id="valleyRidge"
              gradientUnits="userSpaceOnUse"
              x1="360"
              y1="505"
              x2="430"
              y2="885"
            >
              <stop offset="0%" stopColor="#7A1241" />
              <stop offset="46%" stopColor="#580D31" />
              <stop offset="82%" stopColor="#320E23" />
              <stop offset="100%" stopColor="#220C1B" />
            </linearGradient>

            <linearGradient id="valleyRidgeDay" x1="0" y1="0" x2="0.3" y2="1">
              <stop offset="0%" stopColor="#1F6649" />
              <stop offset="52%" stopColor="#144834" />
              <stop offset="100%" stopColor="#0B2A1F" />
            </linearGradient>

            {/* Gradientes 3D acelerados por hardware (sin filtros blur pesados para móviles de gama baja) */}
            <radialGradient id="mtnLeftDayLight" gradientUnits="userSpaceOnUse" cx="410" cy="485" r="205">
              <stop offset="0%" stopColor="#86EFAC" stopOpacity="0.44" />
              <stop offset="42%" stopColor="#4ADE80" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#22C55E" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="mtnLeftDayShadow" gradientUnits="userSpaceOnUse" cx="268" cy="645" r="230">
              <stop offset="0%" stopColor="#052217" stopOpacity="0.62" />
              <stop offset="55%" stopColor="#0B3524" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#0B3524" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="mtnLeftNightLight" gradientUnits="userSpaceOnUse" cx="432" cy="495" r="215">
              <stop offset="0%" stopColor="#F472B6" stopOpacity="0.36" />
              <stop offset="48%" stopColor="#C026D3" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#831843" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="mtnLeftNightShadow" gradientUnits="userSpaceOnUse" cx="272" cy="610" r="215">
              <stop offset="0%" stopColor="#0D0312" stopOpacity="0.6" />
              <stop offset="55%" stopColor="#1A0618" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#1A0618" stopOpacity="0" />
            </radialGradient>

            <radialGradient id="mtnRightDayLight" gradientUnits="userSpaceOnUse" cx="615" cy="505" r="215">
              <stop offset="0%" stopColor="#86EFAC" stopOpacity="0.4" />
              <stop offset="46%" stopColor="#34D399" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="mtnRightDayShadow" gradientUnits="userSpaceOnUse" cx="735" cy="695" r="240">
              <stop offset="0%" stopColor="#041E14" stopOpacity="0.64" />
              <stop offset="56%" stopColor="#0A2E20" stopOpacity="0.26" />
              <stop offset="100%" stopColor="#0A2E20" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="mtnRightNightLight" gradientUnits="userSpaceOnUse" cx="618" cy="512" r="220">
              <stop offset="0%" stopColor="#F472B6" stopOpacity="0.34" />
              <stop offset="50%" stopColor="#9D174D" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#831843" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="mtnRightNightShadow" gradientUnits="userSpaceOnUse" cx="725" cy="640" r="215">
              <stop offset="0%" stopColor="#09020E" stopOpacity="0.62" />
              <stop offset="56%" stopColor="#180515" stopOpacity="0.26" />
              <stop offset="100%" stopColor="#180515" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="cristoReyHalo" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#BAE6FD" stopOpacity="0.32" />
              <stop offset="48%" stopColor="#7DD3FC" stopOpacity="0.11" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
            </radialGradient>

            <radialGradient id="valleyDayLight" gradientUnits="userSpaceOnUse" cx="385" cy="585" r="230">
              <stop offset="0%" stopColor="#6EE7B7" stopOpacity="0.3" />
              <stop offset="52%" stopColor="#34D399" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="valleyNightGlow" gradientUnits="userSpaceOnUse" cx="465" cy="595" r="250">
              <stop offset="0%" stopColor="#BE185D" stopOpacity="0.26" />
              <stop offset="55%" stopColor="#831843" stopOpacity="0.1" />
              <stop offset="100%" stopColor="#220C1B" stopOpacity="0" />
            </radialGradient>

            <linearGradient
              id="riverWaterGrad"
              gradientUnits="userSpaceOnUse"
              x1="220"
              y1="490"
              x2="770"
              y2="800"
            >
              <stop offset="0%" stopColor="#7DD3FC" />
              <stop offset="32%" stopColor="#38BDF8" />
              <stop offset="68%" stopColor="#0EA5E9" />
              <stop offset="100%" stopColor="#0369A1" />
            </linearGradient>

            <linearGradient
              id="riverInnerCore"
              gradientUnits="userSpaceOnUse"
              x1="260"
              y1="510"
              x2="740"
              y2="780"
            >
              <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.62" />
              <stop offset="48%" stopColor="#7DD3FC" stopOpacity="0.46" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.34" />
            </linearGradient>

            <linearGradient
              id="riverBankGlow"
              gradientUnits="userSpaceOnUse"
              x1="220"
              y1="490"
              x2="770"
              y2="800"
            >
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.28" />
              <stop offset="55%" stopColor="#0EA5E9" stopOpacity="0.26" />
              <stop offset="100%" stopColor="#0284C7" stopOpacity="0.24" />
            </linearGradient>

            <linearGradient
              id="riverNightWaterGrad"
              gradientUnits="userSpaceOnUse"
              x1="220"
              y1="490"
              x2="770"
              y2="800"
            >
              <stop offset="0%" stopColor="#1E3A5F" />
              <stop offset="35%" stopColor="#0F2544" />
              <stop offset="72%" stopColor="#09152E" />
              <stop offset="100%" stopColor="#040917" />
            </linearGradient>

            <linearGradient
              id="riverNightInnerCore"
              gradientUnits="userSpaceOnUse"
              x1="260"
              y1="510"
              x2="740"
              y2="780"
            >
              <stop offset="0%" stopColor="#475569" stopOpacity="0.34" />
              <stop offset="48%" stopColor="#1E3A8A" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#0F172A" stopOpacity="0.22" />
            </linearGradient>

            <linearGradient
              id="riverNightBankGlow"
              gradientUnits="userSpaceOnUse"
              x1="220"
              y1="490"
              x2="770"
              y2="800"
            >
              <stop offset="0%" stopColor="#0F172A" stopOpacity="0.45" />
              <stop offset="60%" stopColor="#090D1F" stopOpacity="0.52" />
              <stop offset="100%" stopColor="#030712" stopOpacity="0.58" />
            </linearGradient>

            <linearGradient id="bridgeDeckGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#9A3412" />
              <stop offset="50%" stopColor="#D97706" />
              <stop offset="100%" stopColor="#9A3412" />
            </linearGradient>

            <linearGradient id="bridgeStoneGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7C2D12" />
              <stop offset="100%" stopColor="#431407" />
            </linearGradient>

            <linearGradient
              id="shootingStarTail"
              gradientUnits="userSpaceOnUse"
              x1="-36"
              y1="0"
              x2="0"
              y2="0"
            >
              <stop offset="0%" stopColor="#BAE6FD" stopOpacity="0" />
              <stop offset="55%" stopColor="#FEF9C3" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.98" />
            </linearGradient>

            <clipPath id="riverRevealClip" clipPathUnits="userSpaceOnUse">
              <motion.rect
                x="-90"
                y="0"
                height="1100"
                style={{ width: riverSweepWidth }}
              />
            </clipPath>
          </defs>

          {/* Contenedor principal de cámara para paneo y zoom-in al Cerro de las Tres Cruces */}
          <g ref={cameraGroupRef}>

          {/* Extensión superior del cielo nocturno profundo para el paneo hacia la luna */}
          <rect x="-300" y="-650" width="1700" height="585" fill="#090617" />

          {/* 1. Cielo de día claro al inicio del scroll */}
          <rect x="-250" y="-80" width="1500" height="1100" fill="url(#skyDaytime)" />

          {/* 1b. Transición intermedia a hora dorada / atardecer */}
          <motion.rect
            x="-250"
            y="-80"
            width="1500"
            height="1100"
            fill="url(#skyGoldenSunset)"
            style={{ opacity: goldenSkyOpacity }}
          />

          {/* 1c. Ocaso profundo (última luz del día al completar el recorrido del sol) */}
          <motion.rect
            x="-250"
            y="-80"
            width="1500"
            height="1100"
            fill="url(#skyOcaso)"
            style={{ opacity: ocasoSkyOpacity }}
          />

          {/* 1d. Estrellas que prenden y apagan en momentos aleatorios durante la noche */}
          <motion.g style={{ opacity: nightAmbianceOpacity, visibility: starsVisibility }}>
            {[
              { cx: 258, cy: 52, r: 1.3, anim: 'starBlinkA', dur: '5.7s', delay: '-1.3s' },
              { cx: 304, cy: 96, r: 1.0, anim: 'starBlinkB', dur: '7.9s', delay: '-4.2s' },
              { cx: 342, cy: 38, r: 1.6, anim: 'starBlinkC', dur: '6.3s', delay: '-2.6s' },
              { cx: 388, cy: 118, r: 1.1, anim: 'starBlinkA', dur: '8.7s', delay: '-5.8s' },
              { cx: 422, cy: 66, r: 1.5, anim: 'starBlinkB', dur: '5.1s', delay: '-0.9s' },
              { cx: 468, cy: 34, r: 1.2, anim: 'starBlinkC', dur: '7.1s', delay: '-3.7s' },
              { cx: 492, cy: 142, r: 1.0, anim: 'starBlinkA', dur: '9.3s', delay: '-6.4s' },
              { cx: 528, cy: 78, r: 1.6, anim: 'starBlinkB', dur: '6.7s', delay: '-2.1s' },
              { cx: 564, cy: 44, r: 1.1, anim: 'starBlinkC', dur: '4.7s', delay: '-3.1s' },
              { cx: 598, cy: 162, r: 1.2, anim: 'starBlinkA', dur: '8.3s', delay: '-1.7s' },
              { cx: 312, cy: 186, r: 1.3, anim: 'starBlinkB', dur: '5.9s', delay: '-4.8s' },
              { cx: 444, cy: 204, r: 1.1, anim: 'starBlinkC', dur: '7.5s', delay: '-5.2s' },
              { cx: 642, cy: 198, r: 1.0, anim: 'starBlinkA', dur: '6.9s', delay: '-0.5s' },
              { cx: 274, cy: 228, r: 1.2, anim: 'starBlinkB', dur: '9.1s', delay: '-7.3s' },
              { cx: 298, cy: 224, r: 0.75, anim: 'starBlinkC', dur: '6.1s', delay: '-1.9s' },
              { cx: 326, cy: 214, r: 0.9, anim: 'starBlinkA', dur: '7.4s', delay: '-3.5s' },
              { cx: 356, cy: 228, r: 0.7, anim: 'starBlinkB', dur: '5.4s', delay: '-2.8s' },
              { cx: 374, cy: 252, r: 0.8, anim: 'starBlinkC', dur: '8.1s', delay: '-4.6s' },
              { cx: 286, cy: 262, r: 0.65, anim: 'starBlinkA', dur: '6.5s', delay: '-0.4s' },
              // Estrellas en el tercio superior derecho para la toma final con la luna cortada en aumento
              { cx: 518, cy: 28, r: 1.3, anim: 'starBlinkC', dur: '6.8s', delay: '-1.1s' },
              { cx: 582, cy: 112, r: 1.1, anim: 'starBlinkA', dur: '9.0s', delay: '-4.7s' },
              { cx: 616, cy: 76, r: 1.4, anim: 'starBlinkB', dur: '5.3s', delay: '-3.3s' },
              { cx: 678, cy: 138, r: 1.2, anim: 'starBlinkC', dur: '7.6s', delay: '-0.8s' },
              { cx: 734, cy: 164, r: 1.5, anim: 'starBlinkA', dur: '6.1s', delay: '-5.5s' },
              { cx: 786, cy: 196, r: 1.1, anim: 'starBlinkB', dur: '8.2s', delay: '-2.4s' },
              { cx: 852, cy: 168, r: 1.3, anim: 'starBlinkC', dur: '5.6s', delay: '-4.1s' },
              { cx: 896, cy: 214, r: 1.2, anim: 'starBlinkB', dur: '6.9s', delay: '-1.8s' },
              { cx: 938, cy: 248, r: 1.0, anim: 'starBlinkA', dur: '7.7s', delay: '-3.4s' },
              { cx: 758, cy: 238, r: 1.2, anim: 'starBlinkA', dur: '7.0s', delay: '-1.6s' },
              { cx: 694, cy: 256, r: 1.3, anim: 'starBlinkB', dur: '6.5s', delay: '-3.8s' },
              { cx: 554, cy: 236, r: 1.1, anim: 'starBlinkC', dur: '8.5s', delay: '-6.6s' },
              { cx: 614, cy: 288, r: 1.0, anim: 'starBlinkA', dur: '5.9s', delay: '-2.0s' },
              { cx: 816, cy: 268, r: 1.2, anim: 'starBlinkB', dur: '7.4s', delay: '-4.9s' },
              { cx: 526, cy: 336, r: 1.1, anim: 'starBlinkC', dur: '6.6s', delay: '-2.7s' },
              { cx: 578, cy: 368, r: 1.2, anim: 'starBlinkA', dur: '8.1s', delay: '-4.3s' },
              { cx: 646, cy: 344, r: 1.0, anim: 'starBlinkB', dur: '7.2s', delay: '-1.5s' },
              { cx: 688, cy: 318, r: 1.1, anim: 'starBlinkC', dur: '5.8s', delay: '-3.6s' },
              { cx: 706, cy: 84, r: 1.2, anim: 'starBlinkA', dur: '6.9s', delay: '-2.2s' },
              { cx: 844, cy: 92, r: 1.3, anim: 'starBlinkB', dur: '7.7s', delay: '-5.0s' },
              { cx: 912, cy: 118, r: 1.1, anim: 'starBlinkC', dur: '6.3s', delay: '-1.2s' },
              { cx: 956, cy: 158, r: 1.2, anim: 'starBlinkA', dur: '8.4s', delay: '-3.9s' },
              // Estrellas a lo largo del vuelo nocturno y alrededor del monumento a Cristo Rey
              { cx: 472, cy: 178, r: 1.1, anim: 'starBlinkB', dur: '6.4s', delay: '-2.3s' },
              { cx: 538, cy: 148, r: 1.3, anim: 'starBlinkC', dur: '7.8s', delay: '-4.5s' },
              { cx: 618, cy: 162, r: 1.0, anim: 'starBlinkA', dur: '5.6s', delay: '-1.4s' },
              { cx: 682, cy: 184, r: 1.2, anim: 'starBlinkB', dur: '8.1s', delay: '-3.1s' },
              { cx: 746, cy: 132, r: 1.1, anim: 'starBlinkC', dur: '6.7s', delay: '-5.6s' },
              { cx: 814, cy: 144, r: 1.3, anim: 'starBlinkA', dur: '7.2s', delay: '-0.7s' },
              { cx: 874, cy: 186, r: 0.9, anim: 'starBlinkB', dur: '5.8s', delay: '-2.9s' },
              { cx: 904, cy: 164, r: 0.85, anim: 'starBlinkC', dur: '6.9s', delay: '-4.2s' },
              { cx: 948, cy: 194, r: 0.95, anim: 'starBlinkA', dur: '7.5s', delay: '-1.8s' },
              { cx: 984, cy: 176, r: 1.1, anim: 'starBlinkB', dur: '6.2s', delay: '-3.7s' },
              { cx: 998, cy: 224, r: 0.9, anim: 'starBlinkC', dur: '8.0s', delay: '-5.1s' },
              { cx: 1028, cy: 152, r: 1.2, anim: 'starBlinkA', dur: '6.6s', delay: '-2.0s' },
              { cx: 1054, cy: 204, r: 1.0, anim: 'starBlinkB', dur: '7.4s', delay: '-4.6s' },
              { cx: 868, cy: 244, r: 0.8, anim: 'starBlinkC', dur: '6.1s', delay: '-1.1s' },
            ].map((star, idx) => (
              <circle
                key={idx}
                cx={star.cx}
                cy={star.cy}
                r={star.r}
                fill="#FEF9C3"
                style={{
                  animation: `${star.anim} ${star.dur} ease-in-out ${star.delay} infinite`,
                }}
              />
            ))}
          </motion.g>

          {/* 1e. Primera estrella fugaz controlada con el scroll y estrellas fugaces ocasionales al permanecer en el cerro */}
          <g ref={controlledStarRef} opacity="0">
            <polygon points="-36,0 -2,-0.42 0,0 -2,0.42" fill="url(#shootingStarTail)" />
            <circle cx="0" cy="0" r="0.65" fill="#FFFFFF" />
          </g>
          <motion.g style={{ opacity: shootingStarsOpacity }}>
            <g ref={shootingStarRef} opacity="0">
              <polygon points="-36,0 -2,-0.42 0,0 -2,0.42" fill="url(#shootingStarTail)" />
              <circle cx="0" cy="0" r="0.65" fill="#FFFFFF" />
            </g>
          </motion.g>

          {/* 2. Rayas del sol ancladas al centro del sol (recorte optimizado para gama baja) */}
          <motion.g style={{ x: sunX, y: sunScrollY, opacity: raysOpacity, visibility: sunburstVisibility }}>
            <g transform="translate(500 575)">
              <motion.g style={{ scale: sunScale }}>
                <g transform="translate(-500 -575)">
                  <g ref={sunburstRef}>
                    {Array.from({ length: 20 }).map((_, idx) => (
                      <polygon
                        key={idx}
                        points="500,580 428,-1800 572,-1800"
                        fill="#FFFBEB"
                        transform={`rotate(${idx * 18} 500 580)`}
                      />
                    ))}
                  </g>
                </g>
              </motion.g>
            </g>
          </motion.g>

          {/* 3. Sol que al anochecer se transforma en luna plateada con manchas lunares */}
          <motion.g style={{ x: sunX, y: sunScrollY, opacity: sunScrollOpacity }}>
            <g transform="translate(500 575)">
              <motion.g style={{ scale: sunScale }}>
                <g transform="translate(-500 -575)">
                  <g ref={sunDiscRef}>
                    {/* Disco y halo solar (se desvanecen al llegar la noche) */}
                    <motion.g style={{ opacity: sunOrbOpacity }}>
                      <circle cx="500" cy="575" r="245" fill="url(#sunHalo)" />
                      <circle cx="500" cy="575" r="160" fill="url(#sunGlow)" />
                      <motion.circle
                        cx="500"
                        cy="575"
                        r="160"
                        fill="url(#sunOcasoGlow)"
                        style={{ opacity: sunOcasoOpacity }}
                      />
                    </motion.g>

                    {/* Luna plateada cuya misma silueta se transforma en el Gato de Tejada */}
                    <motion.g style={{ opacity: moonOpacity }}>
                      <g transform="translate(500 575)">
                        <motion.g style={{ scale: moonHaloScale }}>
                          <g transform="translate(-500 -575)">
                            <circle cx="500" cy="575" r="245" fill="url(#moonHalo)" />
                          </g>
                        </motion.g>
                      </g>

                      {/* Única silueta lunar que se deforma suavemente de círculo a Gato de Tejada */}
                      <path ref={moonBodyBaseRef} d={INITIAL_MOON_PATH} fill="url(#moonDiscGrad)" />
                      <path ref={moonBodyShadeRef} d={INITIAL_MOON_PATH} fill="url(#moonLimbShade)" />
                      <path
                        ref={moonBodyTintRef}
                        d={INITIAL_MOON_PATH}
                        fill="url(#tejadaSilverGrad)"
                        opacity="0"
                      />
                      <path
                        ref={moonBodyRimRef}
                        d={INITIAL_MOON_PATH}
                        fill="none"
                        stroke="#F8FAFC"
                        strokeOpacity="0"
                        strokeWidth="1.5"
                        strokeLinejoin="round"
                      />

                      {/* Cráteres y mares lunares reales recortados dentro de la silueta mutante */}
                      <g ref={moonCratersRef} clipPath="url(#moonMorphClip)" opacity="1">
                        <ellipse
                          cx="415"
                          cy="635"
                          rx="38"
                          ry="24"
                          transform="rotate(-24 415 635)"
                          fill="#94A3B8"
                          opacity="0.46"
                        />
                        <ellipse
                          cx="392"
                          cy="598"
                          rx="26"
                          ry="17"
                          transform="rotate(16 392 598)"
                          fill="#64748B"
                          opacity="0.34"
                        />
                        <ellipse
                          cx="468"
                          cy="668"
                          rx="29"
                          ry="20"
                          transform="rotate(12 468 668)"
                          fill="#94A3B8"
                          opacity="0.4"
                        />
                        <ellipse
                          cx="432"
                          cy="530"
                          rx="34"
                          ry="21"
                          transform="rotate(-18 432 530)"
                          fill="#94A3B8"
                          opacity="0.35"
                        />
                        <ellipse
                          cx="542"
                          cy="522"
                          rx="35"
                          ry="22"
                          transform="rotate(20 542 522)"
                          fill="#64748B"
                          opacity="0.3"
                        />
                        <ellipse
                          cx="482"
                          cy="608"
                          rx="22"
                          ry="15"
                          transform="rotate(-14 482 608)"
                          fill="#64748B"
                          opacity="0.28"
                        />
                        <ellipse
                          cx="578"
                          cy="570"
                          rx="30"
                          ry="20"
                          transform="rotate(-18 578 570)"
                          fill="#94A3B8"
                          opacity="0.34"
                        />
                        <ellipse
                          cx="538"
                          cy="636"
                          rx="24"
                          ry="16"
                          transform="rotate(24 538 636)"
                          fill="#64748B"
                          opacity="0.32"
                        />

                        {/* Cráteres lunares sutiles con luz en el borde */}
                        <circle cx="438" cy="672" r="12" fill="#64748B" opacity="0.38" />
                        <circle cx="436" cy="670" r="9.5" fill="#CBD5E1" opacity="0.26" />
                        <circle cx="386" cy="638" r="9" fill="#64748B" opacity="0.36" />
                        <circle cx="385" cy="637" r="6.5" fill="#E2E8F0" opacity="0.25" />
                        <circle cx="456" cy="616" r="7.5" fill="#64748B" opacity="0.34" />
                        <circle cx="416" cy="578" r="10" fill="#94A3B8" opacity="0.4" />
                        <circle cx="464" cy="646" r="4.5" fill="#64748B" opacity="0.36" />
                        <circle cx="404" cy="658" r="5.5" fill="#64748B" opacity="0.32" />
                        <circle cx="488" cy="692" r="5" fill="#64748B" opacity="0.32" />
                        <circle cx="594" cy="512" r="9" fill="#64748B" opacity="0.32" />
                        <circle cx="592" cy="510" r="6.5" fill="#E2E8F0" opacity="0.22" />
                        <circle cx="566" cy="654" r="8" fill="#64748B" opacity="0.34" />
                        <circle cx="604" cy="608" r="6" fill="#64748B" opacity="0.3" />
                      </g>

                      {/* Rasgos del Gato de Tejada brotando secuencialmente en la luna: 1) Ojos -> 2) Nariz -> 3) Boca y bigotes */}
                      <g ref={catEyeLeftRef} opacity="0">
                        <g ref={catLeftEyeOpenRef}>
                          <circle
                            cx="423"
                            cy="532"
                            r="38"
                            fill="url(#tejadaFeatureSilverGrad)"
                            stroke="#64748B"
                            strokeOpacity="0.32"
                            strokeWidth="1.2"
                          />
                          <g stroke="#CBD5E1" strokeWidth="1.2" opacity="0.34">
                            {Array.from({ length: 16 }).map((_, idx) => {
                              const a = (idx * Math.PI * 2) / 16;
                              return (
                                <line
                                  key={`el-${idx}`}
                                  x1={423 + Math.cos(a) * 14}
                                  y1={532 + Math.sin(a) * 14}
                                  x2={423 + Math.cos(a) * 35}
                                  y2={532 + Math.sin(a) * 35}
                                />
                              );
                            })}
                          </g>
                          <circle cx="423" cy="532" r="10.5" fill="#334155" />
                        </g>
                        <path
                          ref={catLeftEyeWinkRef}
                          d="M 387 537 Q 423 509 459 537"
                          fill="none"
                          stroke="url(#tejadaFeatureSilverGrad)"
                          strokeWidth="9"
                          strokeLinecap="round"
                          opacity="0"
                        />
                        <path
                          ref={catLeftEyeBlinkRef}
                          d="M 389 533 Q 423 543 457 533"
                          fill="none"
                          stroke="url(#tejadaFeatureSilverGrad)"
                          strokeWidth="6.5"
                          strokeLinecap="round"
                          opacity="0"
                        />
                      </g>

                      <g ref={catEyeRightRef} opacity="0">
                        <g ref={catRightEyeOpenRef}>
                          <circle
                            cx="577"
                            cy="532"
                            r="38"
                            fill="url(#tejadaFeatureSilverGrad)"
                            stroke="#64748B"
                            strokeOpacity="0.32"
                            strokeWidth="1.2"
                          />
                          <g stroke="#CBD5E1" strokeWidth="1.2" opacity="0.34">
                            {Array.from({ length: 16 }).map((_, idx) => {
                              const a = (idx * Math.PI * 2) / 16;
                              return (
                                <line
                                  key={`er-${idx}`}
                                  x1={577 + Math.cos(a) * 14}
                                  y1={532 + Math.sin(a) * 14}
                                  x2={577 + Math.cos(a) * 35}
                                  y2={532 + Math.sin(a) * 35}
                                />
                              );
                            })}
                          </g>
                          <circle cx="577" cy="532" r="10.5" fill="#334155" />
                        </g>
                        <path
                          ref={catRightEyeBlinkRef}
                          d="M 543 533 Q 577 543 611 533"
                          fill="none"
                          stroke="url(#tejadaFeatureSilverGrad)"
                          strokeWidth="6.5"
                          strokeLinecap="round"
                          opacity="0"
                        />
                      </g>

                      <g ref={catNoseRef} opacity="0">
                        <polygon
                          points="488,495 512,495 540,598 460,598"
                          fill="url(#tejadaFeatureSilverGrad)"
                          stroke="#64748B"
                          strokeOpacity="0.3"
                          strokeWidth="1.2"
                          strokeLinejoin="round"
                        />
                      </g>

                      <g ref={catMouthRef} opacity="0">
                        <path
                          d="M 497 610 Q 500 605 503 610 L 529 660 Q 500 676 471 660 Z"
                          fill="url(#tejadaFeatureSilverGrad)"
                          stroke="#64748B"
                          strokeOpacity="0.3"
                          strokeWidth="1.2"
                          strokeLinejoin="round"
                        />
                      </g>

                      <g
                        ref={catWhiskersGroupRef}
                        opacity="0"
                        fill="none"
                        stroke="url(#tejadaFeatureSilverGrad)"
                        strokeWidth="8.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path
                          pathLength={100}
                          strokeDasharray="100 100"
                          strokeDashoffset={100}
                          d="M 476 656 Q 452 673 431 651 L 439 640"
                        />
                        <path
                          pathLength={100}
                          strokeDasharray="100 100"
                          strokeDashoffset={100}
                          d="M 434 652 C 414 674, 384 670, 372 644 C 360 618, 375 591, 401 591 C 422 591, 434 607, 430 624 C 426 638, 412 644, 401 638 C 392 633, 391 620, 400 615 C 406 612, 412 616, 411 622"
                        />
                        <path
                          pathLength={100}
                          strokeDasharray="100 100"
                          strokeDashoffset={100}
                          d="M 524 656 Q 548 673 569 651 L 561 640"
                        />
                        <path
                          ref={catRightWhiskerSpiralRef}
                          pathLength={100}
                          strokeDasharray="100 100"
                          strokeDashoffset={100}
                          d="M 566 652 C 586 674, 616 670, 628 644 C 640 618, 625 591, 599 591 C 578 591, 566 607, 570 624 C 574 638, 588 644, 599 638 C 608 633, 609 620, 600 615 C 594 612, 588 616, 589 622"
                        />
                      </g>
                    </motion.g>
                  </g>
                </g>
              </motion.g>
            </g>
          </motion.g>

          {/* 3b. Nubes suaves solo de día (pasan junto a las crestas y el horizonte para dejar el cielo superior limpio al copy) */}
          <motion.g style={{ opacity: dayCloudsOpacity, x: cloudsTiltX, visibility: dayCloudsVisibility }}>
            <g ref={dayCloudsRef}>
              {/* Nube 1: amplia izquierda */}
              <g className="day-cloud" transform="translate(290 0)">
                <g transform="translate(0 338) scale(0.84)">
                  <path
                    d="M -46 14 C -58 14, -64 4, -58 -5 C -53 -13, -42 -13, -36 -8 C -30 -22, -14 -28, 0 -22 C 10 -31, 29 -28, 34 -14 C 46 -16, 56 -7, 54 4 C 52 12, 44 15, 34 15 L -46 14 Z"
                    fill="url(#dayCloudGrad)"
                  />
                </g>
              </g>

              {/* Nube 2: esponjosa derecha */}
              <g className="day-cloud" transform="translate(590 0)">
                <g transform="translate(0 362) scale(0.92)">
                  <path
                    d="M -52 15 C -64 15, -69 4, -62 -5 C -57 -12, -45 -12, -39 -7 C -33 -23, -15 -29, 2 -21 C 14 -30, 32 -25, 37 -12 C 50 -14, 60 -4, 57 7 C 54 14, 45 16, 35 16 L -52 15 Z"
                    fill="url(#dayCloudGrad)"
                  />
                </g>
              </g>

              {/* Nube 3: mediana sobre el valle */}
              <g className="day-cloud" transform="translate(430 0)">
                <g transform="translate(0 382) scale(0.76)">
                  <path
                    d="M -42 12 C -52 12, -57 3, -51 -5 C -46 -11, -36 -11, -31 -6 C -24 -19, -8 -23, 5 -17 C 16 -24, 31 -20, 35 -9 C 45 -10, 52 -1, 49 7 C 47 12, 40 13, 31 13 L -42 12 Z"
                    fill="url(#dayCloudGrad)"
                  />
                </g>
              </g>

              {/* Nube 4: alargada baja sobre el valle */}
              <g className="day-cloud" transform="translate(190 0)">
                <g transform="translate(0 398) scale(0.82)">
                  <path
                    d="M -50 13 C -61 13, -65 4, -58 -4 C -53 -10, -43 -10, -37 -5 C -29 -17, -14 -20, -2 -14 C 9 -21, 25 -18, 31 -8 C 43 -9, 53 -1, 50 7 C 48 12, 40 14, 30 14 L -50 13 Z"
                    fill="url(#dayCloudGrad)"
                  />
                </g>
              </g>

              {/* Nube 5: pequeña en el horizonte */}
              <g className="day-cloud" transform="translate(720 0)">
                <g transform="translate(0 348) scale(0.64)">
                  <path
                    d="M -38 11 C -47 11, -51 3, -46 -4 C -41 -10, -32 -10, -27 -5 C -20 -17, -5 -20, 7 -14 C 17 -20, 30 -16, 33 -7 C 42 -8, 48 0, 45 7 C 43 11, 36 12, 28 12 L -38 11 Z"
                    fill="url(#dayCloudGrad)"
                  />
                </g>
              </g>

              {/* Nubes adicionales que visten todo el cielo azul inicial antes de subir los cerros */}
              <motion.g style={{ opacity: introExtraCloudsOpacity }}>
                <g className="day-cloud" transform="translate(360 0)">
                  <g transform="translate(0 212) scale(0.96)">
                    <path
                      d="M -52 15 C -64 15, -69 4, -62 -5 C -57 -12, -45 -12, -39 -7 C -33 -23, -15 -29, 2 -21 C 14 -30, 32 -25, 37 -12 C 50 -14, 60 -4, 57 7 C 54 14, 45 16, 35 16 L -52 15 Z"
                      fill="url(#dayCloudGrad)"
                    />
                  </g>
                </g>
                <g className="day-cloud" transform="translate(520 0)">
                  <g transform="translate(0 585) scale(1.18)">
                    <path
                      d="M -52 15 C -64 15, -69 4, -62 -5 C -57 -12, -45 -12, -39 -7 C -33 -23, -15 -29, 2 -21 C 14 -30, 32 -25, 37 -12 C 50 -14, 60 -4, 57 7 C 54 14, 45 16, 35 16 L -52 15 Z"
                      fill="url(#dayCloudGrad)"
                    />
                  </g>
                </g>
                <g className="day-cloud" transform="translate(240 0)">
                  <g transform="translate(0 708) scale(1.04)">
                    <path
                      d="M -46 14 C -58 14, -64 4, -58 -5 C -53 -13, -42 -13, -36 -8 C -30 -22, -14 -28, 0 -22 C 10 -31, 29 -28, 34 -14 C 46 -16, 56 -7, 54 4 C 52 12, 44 15, 34 15 L -46 14 Z"
                      fill="url(#dayCloudGrad)"
                    />
                  </g>
                </g>
              </motion.g>
            </g>
          </motion.g>

          {/* 3c. Primer copy delante del sol y nubes, saliendo detrás de las montañas con el scroll mientras está de día */}
          <motion.g style={{ visibility: copy1Visibility }}>
            <motion.text
              style={{ y: introTitleY, opacity: introTitleOpacity }}
              x="500"
              y="224"
              textAnchor="middle"
              fill="#FFFDF7"
              fontSize="82"
              fontFamily="'Bagel Fat One', system-ui, sans-serif"
              letterSpacing="-0.04em"
            >
              Q&apos;hubo Ve!
            </motion.text>
            <motion.text
              style={{ y: introSubtitleY, opacity: introSubtitleOpacity }}
              x="500"
              y="260"
              textAnchor="middle"
              fill="#FEF9E7"
              fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
              fontWeight="800"
              fontSize="24"
              letterSpacing="-0.02em"
            >
              Esta es una invitación para vos
            </motion.text>
            <g ref={sabrocitoGroupRef} opacity="0">
              <text
                textAnchor="middle"
                fill="#FEF9E7"
                fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
                fontWeight="800"
                fontSize="24"
                letterSpacing="-0.02em"
              >
                <textPath ref={sabrocitoTextPathRef} href="#sabrocitoSnakePath" startOffset="12%">
                  Para que la pasemos sabrocito
                </textPath>
              </text>
            </g>
            <g ref={cumpleGroupRef} opacity="0">
              <text
                textAnchor="middle"
                fill="#FEF9E7"
                fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
                fontWeight="800"
                fontSize="24"
                letterSpacing="-0.02em"
              >
                <textPath ref={cumpleTextPathRef} href="#cumpleSnakePath" startOffset="22%">
                  en mi <tspan ref={cumpleWordSpanRef}>cumple</tspan>
                </textPath>
              </text>
            </g>
            {/* Medidores invisibles para calcular el centro exacto de "cumple" */}
            <g opacity="0" pointerEvents="none" aria-hidden="true">
              <text
                ref={cumpleMeasureFullRef}
                x="-2000"
                y="320"
                fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
                fontWeight="800"
                fontSize="24"
                letterSpacing="-0.02em"
              >
                en mi cumple
              </text>
              <text
                ref={cumpleMeasureWordRef}
                x="-2000"
                y="320"
                fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
                fontWeight="800"
                fontSize="24"
                letterSpacing="-0.02em"
              >
                cumple
              </text>
            </g>
            {/* Solo "cumple" despega en un zoom 3D grande atravesando la pantalla */}
            <g ref={cumple3DGroupRef} opacity="0" pointerEvents="none">
              <g ref={cumple3DWrapRef}>
                <text
                  ref={cumple3DEchoRef}
                  x="534"
                  y="320"
                  textAnchor="middle"
                  fill="#BAE6FD"
                  opacity="0"
                  fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
                  fontWeight="800"
                  fontSize="24"
                  letterSpacing="-0.02em"
                >
                  cumple
                </text>
                <text
                  ref={cumple3DTextRef}
                  x="534"
                  y="320"
                  textAnchor="middle"
                  fill="#FEF9E7"
                  fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
                  fontWeight="800"
                  fontSize="24"
                  letterSpacing="-0.02em"
                >
                  cumple
                </text>
              </g>
            </g>
          </motion.g>

          {/* 4. Montaña izquierda con el Cerro de las Tres Cruces */}
          <motion.g style={{ x: leftMountainX, y: leftMountainY, opacity: worldRevealOpacity }}>
            {/* Cerro de las Tres Cruces caleñas en la cima izquierda */}
            <g aria-label="Cerro de las Tres Cruces">
              {/* Base / mirador en la cima del cerro */}
              <path
                d="M 319 403 L 323 394 L 373 394 L 377 403 Z"
                fill="#580D31"
              />
              <motion.path
                d="M 319 403 L 323 394 L 373 394 L 377 403 Z"
                fill="#1B5E42"
                style={{ opacity: dayMountainsOpacity }}
              />
              <path
                d="M 323 394 L 373 394"
                stroke="#FDBA74"
                strokeOpacity="0.48"
                strokeWidth="1.2"
              />

              {/* Cruz izquierda (blanco crema) */}
              <g>
                <polygon points="326,396 332,396 331.2,390 326.8,390" fill="#EAE0CC" />
                <polygon points="327.2,390 330.8,390 330.3,355 327.7,355" fill="#FBF4E4" />
                <rect x="319.5" y="365" width="19" height="3.2" rx="0.6" fill="#FBF4E4" />
                <path
                  d="M 327.7 355 L 327.2 390 M 319.5 367.8 L 338.5 367.8"
                  stroke="#DDD0B8"
                  strokeOpacity="0.65"
                  strokeWidth="0.7"
                  strokeLinecap="round"
                />
                {/* Luz cálida sutil en el borde derecho */}
                <path
                  d="M 330.3 355 L 330.8 390 M 331 365 L 338.5 365"
                  stroke="#FFFDF7"
                  strokeOpacity="0.88"
                  strokeWidth="0.9"
                  strokeLinecap="round"
                />
              </g>

              {/* Cruz central (blanco crema, la más alta e imponente) */}
              <g>
                <polygon points="344,395 352,395 351,387 345,387" fill="#EAE0CC" />
                <polygon points="345.8,387 350.2,387 349.6,337 346.4,337" fill="#FCF6E8" />
                <rect x="335" y="351.5" width="26" height="4" rx="0.8" fill="#FCF6E8" />
                <path
                  d="M 346.4 337 L 345.8 387 M 335 355 L 361 355"
                  stroke="#DDD0B8"
                  strokeOpacity="0.65"
                  strokeWidth="0.85"
                  strokeLinecap="round"
                />
                {/* Luz cálida sutil en el borde derecho */}
                <path
                  d="M 349.6 337 L 350.2 387 M 350 351.5 L 361 351.5"
                  stroke="#FFFDF7"
                  strokeOpacity="0.92"
                  strokeWidth="1.1"
                  strokeLinecap="round"
                />
              </g>

              {/* Cruz derecha (blanco crema) */}
              <g>
                <polygon points="364,396 370,396 369.2,390 364.8,390" fill="#EAE0CC" />
                <polygon points="365.2,390 368.8,390 368.3,357 365.7,357" fill="#FBF4E4" />
                <rect x="358" y="366.5" width="18" height="3.1" rx="0.6" fill="#FBF4E4" />
                <path
                  d="M 365.7 357 L 365.2 390 M 358 369.2 L 376 369.2"
                  stroke="#DDD0B8"
                  strokeOpacity="0.65"
                  strokeWidth="0.7"
                  strokeLinecap="round"
                />
                {/* Luz cálida sutil en el borde derecho */}
                <path
                  d="M 368.3 357 L 368.8 390 M 368.8 366.5 L 376 366.5"
                  stroke="#FFFDF7"
                  strokeOpacity="0.88"
                  strokeWidth="0.9"
                  strokeLinecap="round"
                />
              </g>
            </g>

            {/* Base atardecer/ocaso con volumen 3D por gradientes radiales nativos (ultra fluido) */}
            <path
              d="M -90 1120 L -90 436 Q 75 398 194 416 Q 264 426 315 402 Q 348 386 381 404 Q 460 476 575 685 L 575 1120 Z"
              fill="url(#mountainLeft)"
            />
            <path
              d="M -90 1120 L -90 436 Q 75 398 194 416 Q 264 426 315 402 Q 348 386 381 404 Q 460 476 575 685 L 575 1120 Z"
              fill="url(#mtnLeftNightLight)"
            />
            <path
              d="M -90 1120 L -90 436 Q 75 398 194 416 Q 264 426 315 402 Q 348 386 381 404 Q 460 476 575 685 L 575 1120 Z"
              fill="url(#mtnLeftNightShadow)"
            />

            {/* Volumen 3D verde suave de día con gradientes radiales sin blur pesado */}
            <motion.g style={{ opacity: dayMountainsOpacity }}>
              <path
                d="M -90 1120 L -90 436 Q 75 398 194 416 Q 264 426 315 402 Q 348 386 381 404 Q 460 476 575 685 L 575 1120 Z"
                fill="url(#mountainLeftDay)"
              />
              <path
                d="M -90 1120 L -90 436 Q 75 398 194 416 Q 264 426 315 402 Q 348 386 381 404 Q 460 476 575 685 L 575 1120 Z"
                fill="url(#mtnLeftDayLight)"
              />
              <path
                d="M -90 1120 L -90 436 Q 75 398 194 416 Q 264 426 315 402 Q 348 386 381 404 Q 460 476 575 685 L 575 1120 Z"
                fill="url(#mtnLeftDayShadow)"
              />
            </motion.g>
          </motion.g>

          {/* 5. Montaña derecha con el Cerro de Cristo Rey */}
          <motion.g style={{ x: rightMountainX, y: rightMountainY, opacity: worldRevealOpacity }}>
            {/* Monumento a Cristo Rey en la cima de la montaña derecha */}
            <g aria-label="Monumento a Cristo Rey" transform="translate(912 358)">
              {/* Halo luminoso suave y rayos celestiales sutiles al caer la noche */}
              <motion.g style={{ opacity: nightAmbianceOpacity }}>
                <circle cx="0" cy="-42" r="76" fill="url(#cristoReyHalo)" />
                <g opacity="0.11" fill="#BAE6FD">
                  {[0, 24, 48, 72, 96, 120, 144, 168, 192, 216, 240, 264, 288, 312, 336].map(
                    (deg) => (
                      <polygon
                        key={`cr-ray-${deg}`}
                        points="0,-36 -4.6,-104 4.6,-104"
                        transform={`rotate(${deg} 0 -36)`}
                      />
                    )
                  )}
                </g>
              </motion.g>

              {/* Cabeza redondeada arriba con base recta y separación limpia del torso */}
              <path
                d="M -6.2 -67.5 L -6.2 -77.8 A 6.2 6.2 0 0 1 6.2 -77.8 L 6.2 -67.5 Z"
                fill="#FFFDF7"
              />

              {/* Manto superior esbelto con brazos abiertos, mangas inclinadas y corte diagonal característico */}
              <path
                d="M -29.0 -65.0 L 29.0 -65.0 L 21.8 -48.2 L 12.4 -48.2 L 9.8 -11.8 L -9.8 -28.0 L -12.4 -48.2 L -21.8 -48.2 Z"
                fill="#FFFDF7"
              />

              {/* Columna inferior esbelta del manto paralela al corte diagonal */}
              <path d="M -8.8 -24.2 L 8.8 -9.6 L 8.8 4.5 L -8.8 4.5 Z" fill="#FFFDF7" />

              {/* Mano izquierda separada por la ranura diagonal de la manga */}
              <path
                d="M -31.0 -65.0 L -33.2 -65.0 A 2.3 2.3 0 0 0 -33.2 -60.4 L -29.0 -60.4 Z"
                fill="#FFFDF7"
              />

              {/* Mano derecha separada de la manga, limpia y abierta */}
              <path
                d="M 31.0 -65.0 L 33.2 -65.0 A 2.3 2.3 0 0 1 33.2 -60.4 L 29.0 -60.4 Z"
                fill="#FFFDF7"
              />

              {/* Pedestal rocoso oscuro orgánico en la base del monumento */}
              <path
                d="M -16.2 11 C -16.2 1.8 -13.4 -0.8 -8.8 -0.6 C -5.0 -0.4 -2.8 -3.5 0.9 -3.0 C 4.6 -2.5 7.4 -0.8 11.4 -1.0 C 14.8 -1.2 16.2 2.0 16.2 11 Z"
                fill="#2A161C"
              />
            </g>

            <path
              d="M 405 1120 L 455 675 Q 620 530 770 405 Q 845 362 880 364 Q 912 354 944 366 Q 1020 396 1260 478 L 1260 1120 Z"
              fill="url(#mountainRight)"
            />
            <path
              d="M 405 1120 L 455 675 Q 620 530 770 405 Q 845 362 880 364 Q 912 354 944 366 Q 1020 396 1260 478 L 1260 1120 Z"
              fill="url(#mtnRightNightLight)"
            />
            <path
              d="M 405 1120 L 455 675 Q 620 530 770 405 Q 845 362 880 364 Q 912 354 944 366 Q 1020 396 1260 478 L 1260 1120 Z"
              fill="url(#mtnRightNightShadow)"
            />

            <motion.g style={{ opacity: dayMountainsOpacity }}>
              <path
                d="M 405 1120 L 455 675 Q 620 530 770 405 Q 845 362 880 364 Q 912 354 944 366 Q 1020 396 1260 478 L 1260 1120 Z"
                fill="url(#mountainRightDay)"
              />
              <path
                d="M 405 1120 L 455 675 Q 620 530 770 405 Q 845 362 880 364 Q 912 354 944 366 Q 1020 396 1260 478 L 1260 1120 Z"
                fill="url(#mtnRightDayLight)"
              />
              <path
                d="M 405 1120 L 455 675 Q 620 530 770 405 Q 845 362 880 364 Q 912 354 944 366 Q 1020 396 1260 478 L 1260 1120 Z"
                fill="url(#mtnRightDayShadow)"
              />
            </motion.g>
          </motion.g>

          {/* 6. Ladera y valle con luz 3D suave y lucecitas de Cali al anochecer */}
          <motion.g style={{ x: valleyX, y: valleyY, opacity: valleyOpacity }}>
            <path
              d="M -90 1120 L -90 505 Q 200 475 435 555 Q 680 650 1090 650 L 1090 1120 Z"
              fill="url(#valleyRidge)"
            />
            <path
              d="M -90 1120 L -90 505 Q 200 475 435 555 Q 680 650 1090 650 L 1090 1120 Z"
              fill="url(#valleyNightGlow)"
            />

            <motion.g style={{ opacity: dayMountainsOpacity }}>
              <path
                d="M -90 1120 L -90 505 Q 200 475 435 555 Q 680 650 1090 650 L 1090 1120 Z"
                fill="url(#valleyRidgeDay)"
              />
              <path
                d="M -90 1120 L -90 505 Q 200 475 435 555 Q 680 650 1090 650 L 1090 1120 Z"
                fill="url(#valleyDayLight)"
              />
            </motion.g>

            {/* Camino de luces cálidas de Cali que se encienden solas, lento y una por una al anochecer */}
            <g>
              {[
                { x: 265, y: 534, r: 1.2 },
                { x: 288, y: 544, r: 1.4 },
                { x: 318, y: 538, r: 1.1 },
                { x: 365, y: 554, r: 1.3 },
                { x: 408, y: 562, r: 1.5 },
                { x: 446, y: 572, r: 1.2 },
                { x: 488, y: 584, r: 1.4 },
                { x: 526, y: 592, r: 1.1 },
                { x: 568, y: 604, r: 1.5 },
                { x: 608, y: 618, r: 1.2 },
                { x: 652, y: 632, r: 1.4 },
                { x: 696, y: 648, r: 1.2 },
              ].map((light, idx, arr) => (
                <g
                  key={idx}
                  style={{
                    opacity: isPathLit ? 1 : 0,
                    transitionProperty: 'opacity',
                    transitionDuration: isPathLit ? '1.8s' : '0.45s',
                    transitionTimingFunction: 'ease-in-out',
                    transitionDelay: isPathLit
                      ? `${idx * 0.48}s`
                      : `${(arr.length - 1 - idx) * 0.05}s`,
                  }}
                >
                  <circle cx={light.x} cy={light.y} r={light.r * 3.4} fill="#F97316" opacity="0.22" />
                  <circle cx={light.x} cy={light.y} r={light.r} fill="#FEF08A" opacity="0.92" />
                </g>
              ))}
            </g>
          </motion.g>

          {/* 7. Río azul agua cruzando de izquierda a derecha */}
          <motion.g
            clipPath="url(#riverRevealClip)"
            style={{
              x: riverParallaxX,
              y: riverParallaxY,
              opacity: riverOpacity,
            }}
          >
            <path
              d="M -80 412 C 110 452, 235 496, 355 556 C 468 614, 578 656, 718 708 C 850 756, 960 784, 1090 806 L 1090 932 C 940 890, 815 848, 682 790 C 542 728, 438 674, 332 606 C 228 538, 110 494, -80 454 Z"
              fill="url(#riverBankGlow)"
            />

            <path
              d="M -80 422 C 115 460, 240 505, 358 564 C 470 622, 580 666, 716 718 C 848 768, 958 796, 1090 822 L 1090 912 C 942 872, 816 830, 684 774 C 544 714, 440 662, 336 596 C 232 528, 112 486, -80 444 Z"
              fill="url(#riverWaterGrad)"
            />

            <path
              d="M -80 429 C 118 468, 244 514, 356 575 C 466 634, 578 680, 710 734 C 844 786, 956 818, 1090 848 L 1090 886 C 948 850, 822 812, 692 758 C 554 700, 452 652, 344 586 C 238 522, 114 480, -80 438 Z"
              fill="url(#riverInnerCore)"
            />

            {/* Oscurecimiento nocturno progresivo del agua al bajar el río y caer la noche */}
            <motion.g style={{ opacity: riverNightOpacity }}>
              <path
                d="M -80 412 C 110 452, 235 496, 355 556 C 468 614, 578 656, 718 708 C 850 756, 960 784, 1090 806 L 1090 932 C 940 890, 815 848, 682 790 C 542 728, 438 674, 332 606 C 228 538, 110 494, -80 454 Z"
                fill="url(#riverNightBankGlow)"
              />
              <path
                d="M -80 422 C 115 460, 240 505, 358 564 C 470 622, 580 666, 716 718 C 848 768, 958 796, 1090 822 L 1090 912 C 942 872, 816 830, 684 774 C 544 714, 440 662, 336 596 C 232 528, 112 486, -80 444 Z"
                fill="url(#riverNightWaterGrad)"
              />
              <path
                d="M -80 429 C 118 468, 244 514, 356 575 C 466 634, 578 680, 710 734 C 844 786, 956 818, 1090 848 L 1090 886 C 948 850, 822 812, 692 758 C 554 700, 452 652, 344 586 C 238 522, 114 480, -80 438 Z"
                fill="url(#riverNightInnerCore)"
              />
            </motion.g>

            <motion.g style={{ opacity: riverStreamNightDim }}>
              <g ref={riverFlowRef} fill="none" strokeLinecap="round">
                <path
                  className="river-stream"
                  d="M -60 431 C 95 456, 200 502, 315 562 C 425 618, 530 656, 650 714 C 770 772, 910 810, 1070 848"
                  stroke="#F0F9FF"
                  strokeOpacity="0.55"
                  strokeWidth="2.5"
                  strokeDasharray="65 115"
                />
                <path
                  className="river-stream"
                  d="M -40 438 C 125 480, 235 512, 350 582 C 465 650, 565 692, 695 752 C 825 810, 950 842, 1082 878"
                  stroke="#BAE6FD"
                  strokeOpacity="0.48"
                  strokeWidth="2.2"
                  strokeDasharray="48 132"
                />
                <path
                  className="river-stream"
                  d="M -20 427 C 140 470, 270 526, 385 578 C 495 628, 600 682, 735 734 C 865 784, 975 820, 1088 855"
                  stroke="#7DD3FC"
                  strokeOpacity="0.42"
                  strokeWidth="2"
                  strokeDasharray="52 128"
                />
              </g>
            </motion.g>
          </motion.g>

          {/* 8a. Puente amplio arqueado sobre el río (estructura trasera y calzada) */}
          <motion.g
            style={{
              x: riverParallaxX,
              y: riverParallaxY,
              opacity: riverOpacity,
            }}
          >
            {/* Sombra suave del puente sobre el agua */}
            <path
              d="M 424 694 Q 530 672 636 688 L 630 708 Q 530 692 430 714 Z"
              fill="#020617"
              opacity="0.28"
            />

            {/* Baranda trasera */}
            <g stroke="#431407" strokeLinecap="round">
              <line x1="414" y1="672" x2="414" y2="657" strokeWidth="2.3" />
              <line x1="444" y1="666" x2="444" y2="651" strokeWidth="2.3" />
              <line x1="476" y1="661" x2="476" y2="646" strokeWidth="2.3" />
              <line x1="510" y1="658" x2="510" y2="643" strokeWidth="2.3" />
              <line x1="546" y1="657" x2="546" y2="642" strokeWidth="2.3" />
              <line x1="582" y1="657" x2="582" y2="642" strokeWidth="2.3" />
              <line x1="616" y1="659" x2="616" y2="644" strokeWidth="2.3" />
              <line x1="646" y1="662" x2="646" y2="647" strokeWidth="2.3" />
            </g>
            {/* Farolitos cálidos del puente al caer la noche */}
            <motion.g style={{ opacity: nightAmbianceOpacity }}>
              <circle cx="414" cy="655" r="7" fill="#F97316" opacity="0.28" />
              <circle cx="414" cy="655" r="2.1" fill="#FEF08A" opacity="0.96" />
              <circle cx="646" cy="645" r="7" fill="#F97316" opacity="0.28" />
              <circle cx="646" cy="645" r="2.1" fill="#FEF08A" opacity="0.96" />
            </motion.g>
            <path
              d="M 404 658 Q 530 630 656 646"
              fill="none"
              stroke="#7C2D12"
              strokeWidth="2.8"
              strokeLinecap="round"
            />

            {/* Arco y estribos de piedra cálida anclados en ambas orillas secas */}
            <path
              d="M 404 676 Q 530 648 656 664 L 656 692 L 634 696 Q 618 672 530 670 Q 442 672 426 704 L 404 702 Z"
              fill="url(#bridgeStoneGrad)"
            />

            {/* Calzada / tablero amplio donde caminan las gatas */}
            <path
              d="M 402 675 Q 530 646 658 662 L 656 672 Q 530 656 404 684 Z"
              fill="url(#bridgeDeckGrad)"
            />
          </motion.g>

          </g>
        </svg>

        {/* Frase sobre el piso en perspectiva 3D (debajo de las gatas y los árboles) */}
        <motion.div
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 -translate-y-1/2 text-center"
          style={{ top: vosTopPct, visibility: copy2VosVisibility }}
          aria-hidden="true"
        >
          <motion.div
            style={{
              y: copy2VosY,
              opacity: copy2VosOpacity,
              perspective: 210,
              perspectiveOrigin: '50% 28%',
            }}
          >
            <div
              ref={vosTextRef}
              style={{
                transformOrigin: '50% 24%',
                willChange: 'transform',
                fontFamily: "'Bricolage Grotesque', system-ui, sans-serif",
                fontWeight: 800,
                lineHeight: 0.9,
                letterSpacing: '-0.025em',
                fontSize: 'clamp(1.85rem, 6.4vw, 3.55rem)',
                color: '#FFFDF7',
                textShadow:
                  '0 2px 0 rgba(190, 24, 93, 0.82), 0 4px 0 rgba(131, 24, 67, 0.78), 0 6px 0 rgba(74, 13, 63, 0.74), 0 12px 24px rgba(9, 6, 23, 0.75)',
              }}
              className="uppercase whitespace-nowrap"
            >
              <span className="inline-block -translate-x-[28px] text-[0.82em] tracking-[-0.015em]">
                y <span style={{ color: '#FDE047' }}>sin vos</span>
              </span>
              <br />
              <span className="inline-block text-[1.12em]">
                no es lo <span style={{ color: '#FBCFE8' }}>mismo.</span>
              </span>
            </div>
          </motion.div>
        </motion.div>

        {/* Capa frontal SVG: gatas, baranda frontal del puente y guayacanes pasan por encima de la frase del piso */}
        <motion.svg
          viewBox="0 0 1000 900"
          preserveAspectRatio="xMidYMid slice"
          style={{ visibility: frontLayerVisibility }}
          className="pointer-events-none absolute inset-0 w-full h-full block"
          aria-hidden="true"
        >
          <g ref={frontCameraGroupRef}>
            {/* 9. Gatas caminando en el tercio inferior (cruzan por el puente, sobre la frase del piso y detrás de los árboles) */}
            <GatasDelRioLayer
              opacity={gatasOpacity}
              x={riverParallaxX}
              y={riverParallaxY}
              active={isValleyActive}
            />

            {/* 8b. Bordillo frontal sutil del puente */}
            <motion.g
              style={{
                x: riverParallaxX,
                y: riverParallaxY,
                opacity: riverOpacity,
              }}
            >
              <path
                d="M 404 681 Q 530 653 656 669"
                fill="none"
                stroke="#FDBA74"
                strokeOpacity="0.68"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </motion.g>

            {/* 10a. Tres guayacanes en la ribera superior (proporcionados para móvil) */}
            <motion.g style={{ x: upperTreesX, y: upperTreesY }}>
              <GuayacanTree
                variant="pink"
                baseX={342}
                baseY={548}
                scale={0.84}
                opacity={tree1Opacity}
              />
              <GuayacanTree
                variant="yellow"
                baseX={472}
                baseY={612}
                scale={0.96}
                trunkStyle="windsweptArch"
                canopyStyle="tieredParasol"
                opacity={tree2Opacity}
              />
              <GuayacanTree
                variant="pink"
                baseX={646}
                baseY={686}
                scale={0.86}
                trunkStyle="gnarledSplit"
                canopyStyle="lushSweeping"
                opacity={tree3Opacity}
              />
            </motion.g>

            {/* 10b. Dos guayacanes en primer plano (por delante de las gatas y de la frase del piso) */}
            <motion.g style={{ x: lowerTreesX, y: lowerTreesY }}>
              <GuayacanTree
                variant="yellow"
                baseX={355}
                baseY={872}
                scale={0.92}
                trunkStyle="curvedFork"
                opacity={tree4Opacity}
              />
              <GuayacanTree
                variant="pink"
                baseX={585}
                baseY={896}
                scale={0.74}
                opacity={tree5Opacity}
              />
            </motion.g>
          </g>
        </motion.svg>

        {/* Segundo copy: encabezado y bloque central sobre el cielo */}
        <motion.div
          style={{ y: copy2DriftY, opacity: copy2GroupOpacity, visibility: copy2Visibility }}
          className="pointer-events-none absolute inset-0 flex flex-col items-center pl-4 pr-[56px] sm:px-16 pt-[8dvh] pb-[5dvh] sm:pt-[7dvh] sm:pb-[6dvh] text-center"
          aria-hidden="true"
        >
          {/* Bloque superior en el cielo */}
          <div className="flex flex-col items-center">
            <motion.p
              style={{ y: copy2KickerY, opacity: copy2KickerOpacity }}
              className="text-[clamp(1.9rem,5.8vw,2.9rem)] leading-none -rotate-3 mb-1"
            >
              <span
                style={{
                  fontFamily: "'Kaushan Script', cursive",
                  color: '#FDE047',
                  textShadow: '0 3px 18px rgba(9, 6, 23, 0.42)',
                }}
              >
                Mirá ve:
              </span>
            </motion.p>

            <motion.div
              style={{ y: copy2TitleY, scale: copy2TitleScale, opacity: copy2TitleOpacity }}
              className="flex flex-col items-center"
            >
              <div
                className="leading-[0.88] tracking-[-0.04em]"
                style={{
                  fontFamily: "'Bagel Fat One', system-ui, sans-serif",
                  fontSize: 'clamp(3.15rem, 11.2vw, 5.25rem)',
                  color: '#FFFDF7',
                  textShadow: '0 4px 22px rgba(9, 6, 23, 0.36)',
                }}
              >
                Caleñita
              </div>
              <div
                className="flex items-baseline justify-center gap-3.5 sm:gap-4 leading-[0.92] tracking-[-0.035em] mt-1.5"
                style={{ fontFamily: "'Bagel Fat One', system-ui, sans-serif" }}
              >
                <span
                  style={{
                    fontSize: 'clamp(2.45rem, 8.5vw, 4rem)',
                    color: '#FFFDF7',
                    textShadow: '0 4px 20px rgba(9, 6, 23, 0.5)',
                  }}
                >
                  cumple
                </span>
                <span
                  style={{
                    fontSize: 'clamp(3.35rem, 11.8vw, 5.65rem)',
                    color: '#FDE047',
                    textShadow: '0 4px 22px rgba(9, 6, 23, 0.48)',
                  }}
                >
                  35
                </span>
              </div>
            </motion.div>
          </div>

          {/* Bloque central oscuro despegado suavemente debajo de la primera frase */}
          <div className="flex flex-col items-center justify-center w-full max-w-[575px] mt-[19px] mb-auto">
            <motion.div
              className="flex flex-col items-center gap-2 sm:gap-3 px-6 pt-3.5 pb-5 rounded-[44%]"
              style={{
                opacity: copy2DateOpacity,
                background:
                  'radial-gradient(ellipse 88% 78% at 50% 50%, rgba(9, 4, 21, 0.92) 0%, rgba(9, 4, 21, 0.74) 52%, rgba(9, 4, 21, 0.34) 78%, rgba(9, 4, 21, 0) 100%)',
              }}
            >
              <motion.div
                style={{ y: copy2DateY, opacity: copy2DateOpacity }}
                className="flex flex-col items-center px-1"
              >
                <span
                  className="uppercase tracking-[0.22em] font-bold mb-0.5"
                  style={{
                    fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
                    fontSize: 'clamp(0.64rem, 2vw, 0.8rem)',
                    color: '#FBCFE8',
                    textShadow: '0 2px 12px rgba(9, 6, 23, 0.85)',
                  }}
                >
                  Separáte el
                </span>
                <div
                  className="leading-[0.98] tracking-[-0.02em]"
                  style={{
                    fontFamily: "'Bricolage Grotesque', system-ui, sans-serif",
                    fontWeight: 800,
                    fontSize: 'clamp(1.4rem, 4.8vw, 2.35rem)',
                    color: '#FFFDF7',
                    textShadow: '0 3px 18px rgba(9, 6, 23, 0.85)',
                  }}
                >
                  12 de diciembre
                </div>
                <div className="flex items-baseline justify-center gap-1.5 mt-0.5">
                  <span
                    style={{
                      fontFamily: "'Kaushan Script', cursive",
                      fontSize: 'clamp(1.04rem, 3.35vw, 1.54rem)',
                      color: '#FBCFE8',
                      textShadow: '0 2px 14px rgba(9, 6, 23, 0.85)',
                    }}
                  >
                    a las
                  </span>
                  <span
                    style={{
                      fontFamily: "'Bagel Fat One', system-ui, sans-serif",
                      fontSize: 'clamp(1.44rem, 4.7vw, 2.25rem)',
                      color: '#FDE047',
                      letterSpacing: '-0.02em',
                      textShadow: '0 3px 18px rgba(9, 6, 23, 0.85)',
                    }}
                  >
                    4pm,
                  </span>
                </div>
              </motion.div>

              <motion.div
                style={{ y: copy2TardeY, opacity: copy2TardeOpacity }}
                className="leading-[1.06] px-1"
              >
                <div
                  className="font-semibold"
                  style={{
                    fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
                    fontSize: 'clamp(0.83rem, 2.6vw, 1.16rem)',
                    color: '#FEF9E7',
                    textShadow: '0 2px 14px rgba(9, 6, 23, 0.85)',
                  }}
                >
                  que ya se armó la
                </div>
                <div
                  className="-rotate-1"
                  style={{
                    fontFamily: "'Kaushan Script', cursive",
                    fontSize: 'clamp(1.78rem, 6.1vw, 2.95rem)',
                    color: '#F9A8D4',
                    lineHeight: 1.04,
                    textShadow: '0 4px 20px rgba(9, 6, 23, 0.85)',
                  }}
                >
                  tarde caleña
                </div>
              </motion.div>
            </motion.div>
          </div>

        </motion.div>

        {/* Tercer copy: sobre el cielo nocturno encima del Cerro de las Tres Cruces */}
        <motion.div
          style={{ visibility: copy3Visibility }}
          className="pointer-events-none absolute inset-x-0 top-[7dvh] sm:top-[8dvh] flex flex-col items-center pl-4 pr-[56px] sm:px-16 text-center"
          aria-hidden="true"
        >
          <div className="flex flex-col items-center max-w-[660px] gap-3 sm:gap-4">
            <motion.p
              style={{ y: copy3TitleY, opacity: copy3TitleOpacity }}
              className="-rotate-2 leading-[1.05]"
            >
              <span
                style={{
                  fontFamily: "'Kaushan Script', cursive",
                  fontSize: 'clamp(1.8rem, 6vw, 2.85rem)',
                  color: '#FDE047',
                  textShadow: '0 3px 20px rgba(9, 6, 23, 0.85)',
                }}
              >
                ¿Qué necesitás traer?
              </span>
            </motion.p>

            <motion.div
              style={{ y: copy3BodyY, scale: copy3BodyScale, opacity: copy3BodyOpacity }}
              className="flex flex-col items-center leading-[1.08]"
            >
              <div
                style={{
                  fontFamily: "'Bricolage Grotesque', system-ui, sans-serif",
                  fontWeight: 800,
                  fontSize: 'clamp(1.45rem, 5vw, 2.45rem)',
                  letterSpacing: '-0.02em',
                  color: '#FFFDF7',
                  textShadow: '0 3px 18px rgba(9, 6, 23, 0.88)',
                }}
              >
                Cero afán,{' '}
                <span style={{ color: '#F9A8D4' }}>buena actitud</span>
              </div>
              <div className="flex items-baseline justify-center gap-2 mt-1">
                <span
                  style={{
                    fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
                    fontWeight: 600,
                    fontSize: 'clamp(1.05rem, 3.4vw, 1.5rem)',
                    color: '#FEF9E7',
                    textShadow: '0 2px 14px rgba(9, 6, 23, 0.88)',
                  }}
                >
                  y
                </span>
                <span
                  className="-rotate-1 inline-block"
                  style={{
                    fontFamily: "'Bagel Fat One', system-ui, sans-serif",
                    fontSize: 'clamp(2.05rem, 7vw, 3.35rem)',
                    color: '#FDE047',
                    letterSpacing: '-0.025em',
                    textShadow:
                      '0 2px 0 rgba(190, 24, 93, 0.72), 0 6px 22px rgba(9, 6, 23, 0.88)',
                  }}
                >
                  paso salsero.
                </span>
              </div>
            </motion.div>

            <motion.p
              style={{ y: copy3JokeY, scale: copy3JokeScale, opacity: copy3JokeOpacity }}
              className="mt-1 px-2 leading-snug"
            >
              <span
                className="italic font-medium"
                style={{
                  fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
                  fontSize: 'clamp(0.95rem, 3.2vw, 1.32rem)',
                  color: '#FBCFE8',
                  textShadow: '0 2px 14px rgba(9, 6, 23, 0.9)',
                }}
              >
                (O si querés traer algo,{' '}
              </span>
              <span
                style={{
                  fontFamily: "'Bricolage Grotesque', system-ui, sans-serif",
                  fontWeight: 800,
                  fontSize: 'clamp(1.05rem, 3.5vw, 1.45rem)',
                  color: '#6EE7B7',
                  textShadow:
                    '0 0 18px rgba(110, 231, 183, 0.36), 0 3px 16px rgba(9, 6, 23, 0.92)',
                }}
              >
                traé billullo)
              </span>
            </motion.p>
          </div>
        </motion.div>

        {/* Cuarto copy: sobre el cielo estrellado encima de Cristo Rey */}
        <motion.div
          style={{ visibility: copy4Visibility }}
          className="pointer-events-none absolute inset-x-0 top-[6.5dvh] sm:top-[7.5dvh] flex flex-col items-center pl-4 pr-[56px] sm:px-16 text-center"
          aria-hidden="true"
        >
          <div className="flex flex-col items-center max-w-[660px] gap-2 sm:gap-2.5">
            <motion.p
              style={{ y: copy4TitleY, opacity: copy4TitleOpacity }}
              className="-rotate-2 leading-[1.05]"
            >
              <span
                style={{
                  fontFamily: "'Kaushan Script', cursive",
                  fontSize: 'clamp(1.85rem, 6.2vw, 2.95rem)',
                  color: '#FDE047',
                  textShadow: '0 3px 20px rgba(9, 6, 23, 0.88)',
                }}
              >
                No te olvidés:
              </span>
            </motion.p>

            <motion.div
              style={{ y: copy4PlaceY, scale: copy4PlaceScale, opacity: copy4PlaceOpacity }}
              className="leading-[1.02]"
            >
              <span
                style={{
                  fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
                  fontWeight: 700,
                  fontSize: 'clamp(1.1rem, 3.6vw, 1.55rem)',
                  color: '#FBCFE8',
                  textShadow: '0 2px 14px rgba(9, 6, 23, 0.9)',
                }}
              >
                Lugar{' '}
              </span>
              <span
                className="inline-block -rotate-1"
                style={{
                  fontFamily: "'Bagel Fat One', system-ui, sans-serif",
                  fontSize: 'clamp(2.1rem, 7.2vw, 3.45rem)',
                  letterSpacing: '-0.025em',
                  color: '#FFFDF7',
                  textShadow:
                    '0 2px 0 rgba(190, 24, 93, 0.72), 0 6px 22px rgba(9, 6, 23, 0.9)',
                }}
              >
                Rio Blanco
              </span>
            </motion.div>

            <motion.p
              style={{ y: copy4DetailsY, opacity: copy4DetailsOpacity }}
              className="flex flex-wrap items-baseline justify-center gap-x-2 gap-y-0.5 leading-tight"
            >
              <span
                style={{
                  fontFamily: "'Bagel Fat One', system-ui, sans-serif",
                  fontSize: 'clamp(1.5rem, 5.2vw, 2.35rem)',
                  color: '#FDE047',
                  letterSpacing: '-0.02em',
                  textShadow: '0 3px 18px rgba(9, 6, 23, 0.9)',
                }}
              >
                4PM
              </span>
              <span
                style={{
                  fontFamily: "'Bricolage Grotesque', system-ui, sans-serif",
                  fontWeight: 800,
                  fontSize: 'clamp(1.25rem, 4.2vw, 1.9rem)',
                  color: '#F9A8D4',
                  textShadow: '0 2px 14px rgba(9, 6, 23, 0.9)',
                }}
              >
                -
              </span>
              <span
                style={{
                  fontFamily: "'Bricolage Grotesque', system-ui, sans-serif",
                  fontWeight: 800,
                  fontSize: 'clamp(1.35rem, 4.6vw, 2.15rem)',
                  letterSpacing: '-0.02em',
                  color: '#FFFDF7',
                  textShadow: '0 3px 18px rgba(9, 6, 23, 0.9)',
                }}
              >
                12 de diciembre
              </span>
            </motion.p>
          </div>
        </motion.div>

        {/* Copy final de cierre y botón verde de confirmación a WhatsApp (aparece al completar el Gato de Tejada) */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-[calc(5.5dvh+20px)] sm:bottom-[calc(4.5dvh+20px)] z-40 flex flex-col items-center px-6 text-center"
          aria-hidden={!isCatWinkReady}
        >
          <motion.div
            initial={false}
            animate={
              isCatWinkReady
                ? { opacity: 1, y: 0 }
                : { opacity: 0, y: 18 }
            }
            transition={{
              duration: 0.55,
              delay: isCatWinkReady ? 0.42 : 0,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="flex flex-col items-center gap-3.5 sm:gap-4 max-w-[340px] sm:max-w-[480px]"
          >
            <p className="leading-[1.14]">
              <span
                className="block"
                style={{
                  fontFamily: "'Bricolage Grotesque', system-ui, sans-serif",
                  fontWeight: 800,
                  fontSize: 'clamp(1.22rem, 4.4vw, 1.85rem)',
                  letterSpacing: '-0.02em',
                  color: '#FFFDF7',
                  textShadow: '0 3px 18px rgba(9, 6, 23, 0.92)',
                }}
              >
                Confirmáme si venís o no
              </span>
              <span
                className="block mt-0.5"
                style={{
                  fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
                  fontWeight: 600,
                  fontSize: 'clamp(0.95rem, 3.2vw, 1.24rem)',
                  color: '#FBCFE8',
                  textShadow: '0 2px 14px rgba(9, 6, 23, 0.92)',
                }}
              >
                porque son{' '}
                <span style={{ color: '#FDE047', fontWeight: 800 }}>
                  cupos limitados.
                </span>
              </span>
            </p>

            <motion.a
              href={WHATSAPP_CONFIRM_URL}
              target="_blank"
              rel="noopener noreferrer"
              tabIndex={isCatWinkReady ? 0 : -1}
              initial={false}
              animate={
                isCatWinkReady
                  ? { opacity: 1, y: 0, scale: 1 }
                  : { opacity: 0, y: 14, scale: 0.92 }
              }
              transition={{
                duration: 0.5,
                delay: isCatWinkReady ? 0.68 : 0,
                ease: [0.22, 1, 0.36, 1],
              }}
              whileHover={{ scale: 1.04, y: -1 }}
              whileTap={{ scale: 0.97 }}
              className={`${
                isCatWinkReady ? 'pointer-events-auto' : 'pointer-events-none'
              } inline-flex items-center justify-center gap-2.5 px-7 py-3 sm:px-8 sm:py-3.5 rounded-full font-extrabold tracking-tight text-white shadow-[0_10px_28px_rgba(37,211,102,0.4),0_2px_0_rgba(21,128,61,0.92)] transition-shadow hover:shadow-[0_14px_36px_rgba(37,211,102,0.55),0_2px_0_rgba(21,128,61,0.95)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#86EFAC] focus-visible:ring-offset-2 focus-visible:ring-offset-[#090617]`}
              style={{
                background: 'linear-gradient(180deg, #25D366 0%, #16A34A 100%)',
                fontFamily: "'Bricolage Grotesque', system-ui, sans-serif",
                fontSize: 'clamp(1.04rem, 3.6vw, 1.24rem)',
              }}
            >
              <svg
                width="21"
                height="21"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
                className="shrink-0"
              >
                <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.14 1.6 5.95L0 24l6.33-1.66a11.86 11.86 0 0 0 5.73 1.46h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.45-8.42ZM12.07 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.76.99 1-3.66-.24-.38a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 7 2.9a9.84 9.84 0 0 1 2.9 7c0 5.46-4.44 9.89-9.89 9.89Zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.21 5.09 4.5.71.31 1.27.49 1.7.63.72.23 1.37.2 1.88.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z" />
              </svg>
              <span>Confirmar</span>
            </motion.a>
          </motion.div>
        </div>

        <div className="sr-only">
          <h1>Q&apos;hubo Ve!</h1>
          <p>Esta es una invitación para vos. Para que la pasemos sabrocito en mi cumple.</p>
          <h2>Mirá ve: Caleñita cumple 35</h2>
          <p>
            Separáte el 12 de diciembre a las 4pm, que ya se armó la tarde caleña y sin vos no
            es lo mismo.
          </p>
          <h2>¿Qué necesitás traer?</h2>
          <p>
            Cero afán, buena actitud y paso salsero. (O si querés traer algo, traé billullo)
          </p>
          <h2>No te olvidés:</h2>
          <p>Lugar Rio Blanco - 4PM - 12 de diciembre</p>
          <p>Confirmáme si venís o no porque son cupos limitados.</p>
        </div>

        {/* Mensaje inicial en el cielo azul invitando a enrollar la bandera de Cali hasta arriba */}
        <motion.div
          style={{
            opacity: enrollPromptOpacity,
            y: enrollPromptY,
            visibility: enrollPromptVisibility,
          }}
          className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-center px-6 pr-[76px] sm:pr-[94px] text-center"
        >
          <p
            className="text-[#FFFDF7] leading-[1.02] tracking-[-0.025em]"
            style={{
              fontFamily: "'Bagel Fat One', system-ui, sans-serif",
              fontSize: 'clamp(2.2rem, 8.2vw, 3.9rem)',
              textShadow: '0 4px 16px rgba(3, 105, 161, 0.58), 0 2px 0 rgba(3, 69, 115, 0.45)',
            }}
          >
            Enrolla la bandera
            <span
              className="block mt-1 text-[#FDE047]"
              style={{
                fontSize: 'clamp(1.95rem, 7.2vw, 3.35rem)',
                textShadow: '0 4px 14px rgba(3, 105, 161, 0.65), 0 2px 0 rgba(120, 53, 15, 0.48)',
              }}
            >
              hasta arriba
            </span>
          </p>

          {/* Flecha grande y muy notable señalando hacia la bandera y el gesto hacia arriba */}
          <motion.div
            animate={currentStage === 0 ? { x: [0, 11, 0], y: [3, -6, 3] } : { x: 0, y: 0 }}
            transition={
              currentStage === 0
                ? { duration: 1.55, repeat: Infinity, ease: 'easeInOut' }
                : { duration: 0.2 }
            }
            className="mt-5 flex items-center justify-center"
            style={{ willChange: currentStage === 0 ? 'transform' : 'auto' }}
            aria-hidden="true"
          >
            <svg width="118" height="58" viewBox="0 0 118 58" fill="none">
              <path
                d="M10 44 C 42 48, 76 40, 102 14"
                stroke="#034573"
                strokeOpacity="0.48"
                strokeWidth="7.5"
                strokeLinecap="round"
                strokeDasharray="10 8"
              />
              <path
                d="M10 42 C 42 46, 76 38, 102 12"
                stroke="#FDE047"
                strokeWidth="5.2"
                strokeLinecap="round"
                strokeDasharray="10 8"
              />
              <path
                d="M84 12 L 105 11 L 102 32"
                stroke="#034573"
                strokeOpacity="0.52"
                strokeWidth="8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M84 10 L 105 9 L 102 30"
                stroke="#FFFDF7"
                strokeWidth="5.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M84 10 L 105 9 L 102 30"
                stroke="#FDE047"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </motion.div>
        </motion.div>

        {/* Bandera vertical de Cali a la derecha: enrolla escena por escena para disfrutar cada detalle sin cortes */}
        <CaliFlagController
          flagProgress={flagProgress}
          currentStage={currentStage}
          totalStages={TOTAL_STORY_STAGES}
          isTransitioning={isStageTransitioning}
          onAdvanceStage={handleAdvanceStage}
          onRewindStage={handleRewindStage}
          onPreviewOffset={handleFlagPreviewOffset}
          onDragStateChange={handleFlagDragState}
        />
    </div>
  );
}
