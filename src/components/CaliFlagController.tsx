import { useEffect, useRef, useState } from 'react';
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

export function CaliFlagController({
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

  // Tirón suave y repetitivo de la punta enrollada hacia arriba para mostrar la acción de forma totalmente intuitiva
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

    return () => {
      tl.kill();
      idleTug.set(0);
    };
  }, [showUpCue, idleTug]);

  // Altura de la tela colgante que se va recogiendo etapa por etapa (y se acorta al instante con cada tirón)
  const ribbonHeight = useTransform([flagProgress, idleTug], ([p, tug]: number[]) => {
    const rem = clamp(1 - p, 0, 1);
    return `calc(16px + ${rem.toFixed(4)} * (100dvh - 44px) - ${tug.toFixed(1)}px)`;
  });

  // Posición vertical del rollo cilíndrico (tira hacia arriba en sincronía con la punta de la bandera)
  const rollTop = useTransform([flagProgress, idleTug], ([p, tug]: number[]) => {
    const rem = clamp(1 - p, 0, 1);
    return `calc(8px + ${rem.toFixed(4)} * (100dvh - 48px) - ${tug.toFixed(1)}px)`;
  });

  // El rollo engrosa ligeramente a medida que acumula más tela enrollada (y al jalar hacia arriba)
  const rollHeight = useTransform(
    [flagProgress, idleTug],
    ([p, tug]: number[]) => 26 + clamp(p, 0, 1) * 14 + (tug / 26) * 2.4
  );

  // Textura interna de la bandera girando al enrollarse alrededor del cilindro (también gira en el tirón)
  const rollSpinPosY = useTransform(
    [flagProgress, idleTug],
    ([p, tug]: number[]) => `${(p * 620 + tug * 2.4).toFixed(1)}px`
  );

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
    >
      {/* Tira vertical de la bandera de Cali cubriendo de arriba a abajo */}
      <motion.div
        style={{
          height: ribbonHeight,
          backgroundImage: "url('/assets/aistudio/IMG_4354_d3af8aab.jpeg')",
          backgroundSize: '100% 100dvh',
          backgroundPosition: 'top center',
          backgroundRepeat: 'no-repeat',
        }}
        className="pointer-events-none absolute top-0 right-0 w-[44px] sm:w-[54px] overflow-hidden shadow-[-6px_0_22px_rgba(9,6,23,0.38)]"
      >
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

      {/* Rollo cilíndrico 3D en el borde inferior que crece y gira al enrollar etapa por etapa */}
      <motion.div
        style={{
          top: rollTop,
          height: rollHeight,
        }}
        animate={{ scale: isDragging ? 1.06 : 1 }}
        transition={{ duration: 0.16, ease: 'easeOut' }}
        className="pointer-events-none absolute right-0 w-[52px] sm:w-[64px] rounded-l-full rounded-r-[4px] overflow-hidden shadow-[-4px_8px_20px_rgba(9,6,23,0.52),0_2px_6px_rgba(9,6,23,0.45)] border-l border-white/35"
      >
        {/* Franjas de la bandera enrollándose en el cilindro */}
        <motion.div
          style={{
            backgroundImage: "url('/assets/aistudio/IMG_4354_d3af8aab.jpeg')",
            backgroundSize: '100% 110px',
            backgroundRepeat: 'repeat-y',
            backgroundPositionX: 'center',
            backgroundPositionY: rollSpinPosY,
          }}
          className="absolute inset-0"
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

      {/* Flecha amarilla grande y notable junto al rollo acompañando el tirón hacia arriba */}
      {showUpCue && (
        <motion.div
          style={{ top: rollTop }}
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3 }}
          className="pointer-events-none absolute right-[58px] sm:right-[72px] -mt-10 flex flex-col items-center"
          aria-hidden="true"
        >
          <svg
            width="42"
            height="62"
            viewBox="0 0 42 62"
            fill="none"
            className="drop-shadow-[0_4px_14px_rgba(9,6,23,0.78)]"
          >
            {/* Contorno oscuro sutil para máxima visibilidad sobre cielo claro u oscuro */}
            <path
              d="M21 56V11M21 11L9 23M21 11L33 23"
              stroke="rgba(9, 6, 23, 0.55)"
              strokeWidth="8.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Flecha principal amarilla brillante con punta súper visible */}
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
}
