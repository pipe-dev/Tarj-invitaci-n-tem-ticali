import { memo, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { motion, useMotionValue, useTransform, type MotionValue } from 'motion/react';

interface CaliFlagControllerProps {
  /** Posición visual del rollo de la bandera (0 = desplegada completa, 1 = totalmente enrollada) */
  flagProgress: MotionValue<number>;
  currentStage: number;
  totalStages: number;
  isTransitioning: boolean;
  onAdvanceStage: () => void;
  onRewindStage: () => void;
  onPreviewOffset: (deltaFlag: number) => void;
  onDragStateChange: (dragging: boolean) => void;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

const SWIPE_TRIGGER_PX = 28;
const MAX_PREVIEW_FLAG_DELTA = 0.085;
const FLAG_ROLL_TILE_H = 110;

export const CaliFlagController = memo(function CaliFlagController({
  flagProgress,
  currentStage,
  totalStages,
  isTransitioning,
  onAdvanceStage,
  onRewindStage,
  onPreviewOffset,
  onDragStateChange,
}: CaliFlagControllerProps) {
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startY: number;
    moved: boolean;
    triggered: boolean;
  }>({
    active: false,
    pointerId: null,
    startY: 0,
    moved: false,
    triggered: false,
  });

  const [isDragging, setIsDragging] = useState(false);

  const canAdvance = currentStage < totalStages && !isTransitioning;
  const canRewind = currentStage > 0;
  const showUpCue = canAdvance && !isDragging;

  // Altura del viewport en MotionValue para animar TODO 100% con transform GPU (0 reflows de layout)
  const viewportH = useMotionValue(typeof window !== 'undefined' ? window.innerHeight : 760);

  useEffect(() => {
    const syncViewportH = () => {
      viewportH.set(Math.max(window.innerHeight, 320));
    };
    syncViewportH();
    window.addEventListener('resize', syncViewportH, { passive: true });
    return () => window.removeEventListener('resize', syncViewportH);
  }, [viewportH]);

  // Tirón suave y repetitivo de la punta enrollada hacia arriba (pausado si la pestaña está oculta)
  const idleTug = useMotionValue(0);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!showUpCue || prefersReduced) {
      const resetProxy = { v: idleTug.get() };
      const resetTween = gsap.to(resetProxy, {
        v: 0,
        duration: 0.14,
        ease: 'power2.out',
        onUpdate: () => idleTug.set(resetProxy.v),
      });
      return () => {
        resetTween.kill();
      };
    }

    const proxy = { v: 0 };
    const sync = () => idleTug.set(proxy.v);
    const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.75, delay: 0.45 });
    tl.to(proxy, { v: 26, duration: 0.44, ease: 'power2.out', onUpdate: sync })
      .to(proxy, { v: 7, duration: 0.22, ease: 'sine.inOut', onUpdate: sync })
      .to(proxy, { v: 18, duration: 0.24, ease: 'power2.out', onUpdate: sync })
      .to(proxy, { v: 0, duration: 0.4, ease: 'power2.inOut', onUpdate: sync });

    const onVisibility = () => {
      if (document.hidden) tl.pause();
      else tl.play();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      tl.kill();
      idleTug.set(0);
    };
  }, [showUpCue, idleTug]);

  // Desplazamiento GPU puro (en px) de cuánta bandera está enrollada desde abajo hacia arriba
  const rolledPx = useTransform([flagProgress, idleTug, viewportH], ([p, tug, vh]: number[]) => {
    const travel = Math.max(vh - 48, 220);
    return clamp(clamp(p, 0, 1) * travel + tug, 0, travel + 26);
  });

  // Máscara GPU sin cambiar height: contenedor sube -rolledPx y la tela interna compensa +rolledPx
  const ribbonMaskY = useTransform(rolledPx, (r) => -r);
  const ribbonInnerCounterY = useTransform(rolledPx, (r) => r);

  // Posición Y del rollo cilíndrico 3D (anclado a top: 8px, movido 100% por transform translateY)
  const rollY = useTransform([rolledPx, viewportH], ([r, vh]: number[]) => {
    const travel = Math.max(vh - 48, 220);
    return Math.max(0, travel - r);
  });

  // Grosor del rollo por scaleY GPU (sin reflow de height)
  const rollScaleY = useTransform(
    [flagProgress, idleTug],
    ([p, tug]: number[]) => 0.78 + clamp(p, 0, 1) * 0.4 + (tug / 26) * 0.07
  );

  // Giro continuo de las franjas dentro del cilindro movido 100% por transform translateY (0 repaints)
  const rollSpinY = useTransform([flagProgress, idleTug], ([p, tug]: number[]) => {
    const offset = (p * 620 + tug * 2.4) % FLAG_ROLL_TILE_H;
    return -FLAG_ROLL_TILE_H + offset;
  });

  const arrowY = useTransform(rollY, (y) => y - 40);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startY: e.clientY,
      moved: false,
      triggered: false,
    };
    setIsDragging(true);
    onDragStateChange(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state.active || state.pointerId !== e.pointerId || state.triggered) return;
    e.stopPropagation();

    // Positivo = deslizar hacia arriba (enrollar a la siguiente escena)
    const deltaY = state.startY - e.clientY;
    if (Math.abs(deltaY) > 7) {
      state.moved = true;
    }

    // Resistencia elástica sutil bajo el dedo antes de disparar el paso de etapa
    if (deltaY > 0 && canAdvance) {
      const preview = clamp((deltaY / 260) * MAX_PREVIEW_FLAG_DELTA, 0, MAX_PREVIEW_FLAG_DELTA);
      onPreviewOffset(preview);
    } else if (deltaY < 0 && canRewind) {
      const preview = -clamp((-deltaY / 260) * MAX_PREVIEW_FLAG_DELTA, 0, MAX_PREVIEW_FLAG_DELTA);
      onPreviewOffset(preview);
    }

    // Al superar el gesto claro hacia arriba o abajo, dispara la escena completa de inmediato sin cortes
    if (deltaY >= SWIPE_TRIGGER_PX && canAdvance) {
      state.triggered = true;
      onPreviewOffset(0);
      onAdvanceStage();
    } else if (deltaY <= -SWIPE_TRIGGER_PX && canRewind) {
      state.triggered = true;
      onPreviewOffset(0);
      onRewindStage();
    }
  };

  const finishPointer = (e: React.PointerEvent<HTMLDivElement>, allowTap: boolean) => {
    const state = dragStateRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;
    e.stopPropagation();

    const wasTap = allowTap && !state.moved && !state.triggered;
    dragStateRef.current.active = false;
    dragStateRef.current.pointerId = null;
    dragStateRef.current.triggered = false;
    setIsDragging(false);
    onDragStateChange(false);
    onPreviewOffset(0);

    if (wasTap && canAdvance) {
      onAdvanceStage();
    }
  };

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Bandera de Cali: desliza hacia arriba o toca para enrollar a la siguiente escena"
      aria-orientation="vertical"
      aria-valuemin={0}
      aria-valuemax={totalStages}
      aria-valuenow={currentStage}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishPointer(e, true)}
      onPointerCancel={(e) => finishPointer(e, false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp' || e.key === 'ArrowRight' || e.key === ' ') {
          e.preventDefault();
          if (canAdvance) onAdvanceStage();
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
          e.preventDefault();
          if (canRewind) onRewindStage();
        }
      }}
      className="fixed top-0 right-0 bottom-0 z-30 w-[76px] sm:w-[88px] touch-none select-none cursor-grab active:cursor-grabbing focus:outline-none"
      style={{ contain: 'layout style' }}
    >
      {/* Tira vertical de la bandera de Cali movida 100% por GPU transform sin reflows */}
      <motion.div
        style={{ y: ribbonMaskY, willChange: 'transform' }}
        className="pointer-events-none absolute top-0 right-0 h-[calc(100dvh-28px)] w-[44px] sm:w-[54px] overflow-hidden shadow-[-4px_0_16px_rgba(9,6,23,0.36)]"
      >
        <motion.div
          style={{
            y: ribbonInnerCounterY,
            willChange: 'transform',
            backgroundImage: "url('/assets/aistudio/IMG_4354_d3af8aab.jpeg')",
            backgroundSize: '100% 100%',
            backgroundPosition: 'top center',
            backgroundRepeat: 'no-repeat',
          }}
          className="absolute top-0 left-0 right-0 h-dvh"
        />
        {/* Sombreado textil sutil para darle volumen de tela real */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(0,0,0,0.22) 0%, rgba(255,255,255,0.14) 36%, rgba(0,0,0,0.04) 70%, rgba(0,0,0,0.24) 100%)',
          }}
        />
        {/* Sombra suave proyectada justo encima del rollo */}
        <div
          className="absolute inset-x-0 bottom-0 h-5"
          style={{
            background: 'linear-gradient(180deg, rgba(9,6,23,0) 0%, rgba(9,6,23,0.34) 100%)',
          }}
        />
      </motion.div>

      {/* Rollo cilíndrico 3D movido 100% con GPU translateY + scaleY */}
      <motion.div
        style={{
          y: rollY,
          scaleY: rollScaleY,
          willChange: 'transform',
          transformOrigin: '50% 50%',
        }}
        animate={{ scaleX: isDragging ? 1.06 : 1 }}
        transition={{ duration: 0.14, ease: 'easeOut' }}
        className="pointer-events-none absolute top-[8px] right-0 h-[34px] w-[52px] sm:w-[64px] rounded-l-full rounded-r-[4px] overflow-hidden shadow-[-3px_6px_14px_rgba(9,6,23,0.48)] border-l border-white/35"
      >
        {/* Franjas girando por GPU transform en lugar de backgroundPositionY */}
        <motion.div
          style={{
            y: rollSpinY,
            willChange: 'transform',
            backgroundImage: "url('/assets/aistudio/IMG_4354_d3af8aab.jpeg')",
            backgroundSize: `100% ${FLAG_ROLL_TILE_H}px`,
            backgroundRepeat: 'repeat-y',
            backgroundPosition: 'top center',
          }}
          className="absolute top-0 left-0 right-0 h-[260px]"
        />

        {/* Volumen cilíndrico 3D (brillo superior + sombra curva inferior) */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(0,0,0,0.34) 0%, rgba(255,255,255,0.34) 24%, rgba(255,255,255,0.08) 48%, rgba(0,0,0,0.22) 72%, rgba(0,0,0,0.52) 100%)',
          }}
        />

        {/* Líneas finas de tela doblada alrededor del rollo */}
        <div
          className="absolute inset-x-0 top-[34%] h-[1px] bg-white/30"
          aria-hidden="true"
        />
        <div
          className="absolute inset-x-0 bottom-[26%] h-[1px] bg-black/25"
          aria-hidden="true"
        />
      </motion.div>

      {/* Flecha amarilla grande y notable junto al rollo (sin filter: drop-shadow para 60fps en gama baja) */}
      {showUpCue && (
        <motion.div
          style={{ y: arrowY, willChange: 'transform' }}
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.25 }}
          className="pointer-events-none absolute top-[8px] right-[58px] sm:right-[72px] flex flex-col items-center"
          aria-hidden="true"
        >
          <svg width="42" height="62" viewBox="0 0 42 62" fill="none">
            {/* Sombra vectorial nativa (10x más rápida que CSS filter: drop-shadow en Android) */}
            <path
              d="M21 58V13M21 13L9 25M21 13L33 25"
              stroke="rgba(9, 6, 23, 0.42)"
              strokeWidth="9.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M21 56V11M21 11L9 23M21 11L33 23"
              stroke="rgba(9, 6, 23, 0.6)"
              strokeWidth="8.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Flecha principal amarilla brillante */}
            <path
              d="M21 56V11M21 11L9 23M21 11L33 23"
              stroke="#FDE047"
              strokeWidth="4.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </motion.div>
      )}
    </div>
  );
});
