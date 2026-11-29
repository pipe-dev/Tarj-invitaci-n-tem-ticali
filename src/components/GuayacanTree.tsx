import { memo } from 'react';
import { motion, type MotionValue } from 'motion/react';

export type GuayacanTrunkStyle =
  | 'slender'
  | 'curvedFork'
  | 'gnarledSplit'
  | 'windsweptArch';
export type GuayacanCanopyStyle = 'classic' | 'lushSweeping' | 'tieredParasol';

export interface GuayacanTreeProps {
  variant: 'yellow' | 'pink';
  baseX: number;
  baseY: number;
  scale?: number;
  trunkStyle?: GuayacanTrunkStyle;
  canopyStyle?: GuayacanCanopyStyle;
  opacity: MotionValue<number>;
}

const PALETTES = {
  yellow: {
    shadow: '#D97706',
    deep: '#F59E0B',
    mid: '#FACC15',
    bright: '#FEF08A',
    petal: '#FDE047',
  },
  pink: {
    shadow: '#BE185D',
    deep: '#DB2777',
    mid: '#EC4899',
    bright: '#FBCFE8',
    petal: '#F472B6',
  },
} as const;

type BlossomCluster = {
  cx: number;
  cy: number;
  r: number;
  tone: 'shadow' | 'deep' | 'mid' | 'bright' | 'petal';
};

// Lush yet lightweight flower clusters inspired by the Guayacán painting
const CLASSIC_CLUSTERS: BlossomCluster[] = [
  { cx: -42, cy: -136, r: 9.5, tone: 'deep' },
  { cx: -28, cy: -139, r: 10.5, tone: 'mid' },
  { cx: 22, cy: -136, r: 9.5, tone: 'deep' },
  { cx: 38, cy: -140, r: 11, tone: 'mid' },
  { cx: -48, cy: -154, r: 11, tone: 'mid' },
  { cx: -32, cy: -158, r: 12.5, tone: 'bright' },
  { cx: -14, cy: -153, r: 11.5, tone: 'deep' },
  { cx: 2, cy: -156, r: 12, tone: 'mid' },
  { cx: 18, cy: -154, r: 12, tone: 'bright' },
  { cx: 36, cy: -158, r: 11.5, tone: 'mid' },
  { cx: 48, cy: -150, r: 9.5, tone: 'deep' },
  { cx: -36, cy: -176, r: 11.5, tone: 'deep' },
  { cx: -20, cy: -175, r: 12.5, tone: 'mid' },
  { cx: -4, cy: -178, r: 12.5, tone: 'bright' },
  { cx: 14, cy: -174, r: 12, tone: 'mid' },
  { cx: 30, cy: -177, r: 11, tone: 'bright' },
  { cx: -18, cy: -194, r: 10.5, tone: 'mid' },
  { cx: -4, cy: -197, r: 11.5, tone: 'bright' },
  { cx: 12, cy: -194, r: 10.5, tone: 'mid' },
  { cx: 0, cy: -211, r: 10, tone: 'bright' },
];

// Copa amplia, asimétrica y mucho más tupida con doble lóbulo en cascada
const LUSH_SWEEPING_CLUSTERS: BlossomCluster[] = [
  // Base sombreada y densa que abraza las ramas
  { cx: -52, cy: -136, r: 11.5, tone: 'shadow' },
  { cx: -34, cy: -134, r: 13.5, tone: 'shadow' },
  { cx: -14, cy: -140, r: 14, tone: 'shadow' },
  { cx: 8, cy: -136, r: 14.5, tone: 'shadow' },
  { cx: 30, cy: -138, r: 13.5, tone: 'shadow' },
  { cx: 48, cy: -143, r: 11.5, tone: 'shadow' },

  // Volumen interior profundo (sin huecos)
  { cx: -60, cy: -151, r: 11, tone: 'deep' },
  { cx: -43, cy: -151, r: 14.5, tone: 'deep' },
  { cx: -23, cy: -154, r: 15, tone: 'deep' },
  { cx: -2, cy: -152, r: 15.5, tone: 'deep' },
  { cx: 19, cy: -150, r: 15, tone: 'deep' },
  { cx: 39, cy: -154, r: 14, tone: 'deep' },
  { cx: 56, cy: -157, r: 11, tone: 'deep' },

  // Cuerpo medio frondoso en forma de nube asimétrica
  { cx: -51, cy: -167, r: 12.5, tone: 'mid' },
  { cx: -32, cy: -170, r: 14.5, tone: 'mid' },
  { cx: -12, cy: -169, r: 15, tone: 'petal' },
  { cx: 9, cy: -168, r: 15.5, tone: 'mid' },
  { cx: 29, cy: -170, r: 14.5, tone: 'petal' },
  { cx: 48, cy: -171, r: 12.5, tone: 'mid' },

  // Lóbulo izquierdo cascada + transición alta
  { cx: -40, cy: -183, r: 11, tone: 'petal' },
  { cx: -22, cy: -186, r: 13.5, tone: 'mid' },
  { cx: -1, cy: -187, r: 14.5, tone: 'deep' },
  { cx: 20, cy: -186, r: 14.5, tone: 'mid' },
  { cx: 38, cy: -186, r: 12.5, tone: 'petal' },

  // Cúpula superior desplazada hacia el centro-derecha
  { cx: -12, cy: -201, r: 12, tone: 'mid' },
  { cx: 7, cy: -202, r: 14, tone: 'petal' },
  { cx: 26, cy: -200, r: 12.5, tone: 'mid' },
  { cx: 12, cy: -214, r: 11.5, tone: 'petal' },
  { cx: -3, cy: -212, r: 10, tone: 'bright' },

  // Ramilletes luminosos y bordes orgánicos tupidos
  { cx: -57, cy: -144, r: 7.5, tone: 'petal' },
  { cx: -46, cy: -160, r: 9, tone: 'bright' },
  { cx: -33, cy: -178, r: 9.5, tone: 'bright' },
  { cx: -20, cy: -160, r: 9.5, tone: 'bright' },
  { cx: -14, cy: -195, r: 8.5, tone: 'bright' },
  { cx: 2, cy: -174, r: 10, tone: 'bright' },
  { cx: 12, cy: -196, r: 9.5, tone: 'bright' },
  { cx: 25, cy: -208, r: 8.5, tone: 'bright' },
  { cx: 34, cy: -176, r: 9.5, tone: 'bright' },
  { cx: 47, cy: -162, r: 8.5, tone: 'bright' },
  { cx: 58, cy: -149, r: 7.5, tone: 'petal' },
  { cx: 18, cy: -158, r: 8.5, tone: 'bright' },
  { cx: -39, cy: -144, r: 8, tone: 'mid' },
  { cx: 33, cy: -144, r: 8.5, tone: 'mid' },
];

// Copa ancha tipo parasol escalonado de guayacán de sabana
const TIERED_PARASOL_CLUSTERS: BlossomCluster[] = [
  // Base horizontal amplia y sombreada del parasol
  { cx: -58, cy: -140, r: 9.5, tone: 'shadow' },
  { cx: -40, cy: -138, r: 11.5, tone: 'shadow' },
  { cx: -20, cy: -141, r: 12, tone: 'shadow' },
  { cx: 2, cy: -140, r: 12.5, tone: 'shadow' },
  { cx: 24, cy: -139, r: 12, tone: 'shadow' },
  { cx: 44, cy: -140, r: 11, tone: 'shadow' },
  { cx: 58, cy: -144, r: 8.5, tone: 'shadow' },

  // Gran abanico medio horizontal (de -66 a +64)
  { cx: -65, cy: -149, r: 9, tone: 'deep' },
  { cx: -49, cy: -151, r: 12.5, tone: 'deep' },
  { cx: -30, cy: -153, r: 13.5, tone: 'mid' },
  { cx: -9, cy: -154, r: 14, tone: 'deep' },
  { cx: 12, cy: -152, r: 14, tone: 'mid' },
  { cx: 34, cy: -153, r: 13.5, tone: 'deep' },
  { cx: 53, cy: -153, r: 11.5, tone: 'mid' },
  { cx: 64, cy: -156, r: 8, tone: 'petal' },

  // Borde superior del primer piso
  { cx: -56, cy: -159, r: 9.5, tone: 'petal' },
  { cx: -39, cy: -162, r: 11, tone: 'bright' },
  { cx: -20, cy: -163, r: 11.5, tone: 'petal' },
  { cx: 45, cy: -163, r: 10.5, tone: 'bright' },

  // Segundo piso escalonado hacia el centro-derecha
  { cx: -26, cy: -172, r: 11, tone: 'deep' },
  { cx: -8, cy: -174, r: 13, tone: 'mid' },
  { cx: 12, cy: -172, r: 13.5, tone: 'mid' },
  { cx: 30, cy: -172, r: 12, tone: 'petal' },
  { cx: -16, cy: -183, r: 10, tone: 'petal' },
  { cx: 2, cy: -185, r: 11.5, tone: 'bright' },
  { cx: 20, cy: -183, r: 11, tone: 'petal' },
  { cx: 10, cy: -193, r: 9.5, tone: 'bright' },
  { cx: 27, cy: -190, r: 8.5, tone: 'bright' },
];

function TrunkShape({ style }: { style: GuayacanTrunkStyle }) {
  if (style === 'curvedFork') {
    // Tronco curvo bifurcado en Y para uno de los guayacanes amarillos
    return (
      <g>
        <path
          d="M -7 2 C -4 -22, -16 -52, -14 -82 C -12 -106, -24 -126, -30 -144 L -25 -146 C -19 -128, -8 -106, -6 -88 C -2 -108, 10 -128, 16 -148 L 21 -146 C 14 -124, 2 -100, -1 -78 C 0 -50, 4 -22, 7.5 2 Z"
          fill="#1D0815"
        />
        <g stroke="#1D0815" strokeLinecap="round" fill="none">
          <path d="M -27 -144 Q -36 -156 -42 -152" strokeWidth="2.3" />
          <path d="M -23 -140 Q -14 -168 -18 -184" strokeWidth="2.1" />
          <path d="M 16 -144 Q 2 -170 -2 -196" strokeWidth="2.2" />
          <path d="M 18 -146 Q 30 -158 40 -148" strokeWidth="2.2" />
          <path d="M 12 -136 Q 26 -166 28 -178" strokeWidth="1.8" />
        </g>
      </g>
    );
  }

  if (style === 'gnarledSplit') {
    // Tronco sinuoso inclinado a la derecha con rama baja para uno de los guayacanes fucsias
    return (
      <g>
        <path
          d="M -7.5 2 C -2 -20, 12 -44, 14 -72 C 16 -98, 4 -120, -2 -146 L 3.5 -147 C 9 -122, 22 -98, 21 -70 C 20 -40, 6 -18, 8 2 Z"
          fill="#1D0815"
        />
        {/* Brazo lateral bajo característico */}
        <path
          d="M 12 -68 C -4 -84, -18 -108, -28 -140 L -24 -141 C -14 -112, 0 -92, 14 -78 Z"
          fill="#1D0815"
        />
        <g stroke="#1D0815" strokeLinecap="round" fill="none">
          <path d="M -26 -138 Q -38 -150 -44 -144" strokeWidth="2.1" />
          <path d="M -24 -138 Q -22 -166 -28 -176" strokeWidth="1.9" />
          <path d="M 1 -144 Q 18 -154 38 -144" strokeWidth="2.3" />
          <path d="M 0 -146 Q -2 -174 -4 -198" strokeWidth="2.1" />
          <path d="M 4 -142 Q 20 -168 26 -178" strokeWidth="1.8" />
        </g>
      </g>
    );
  }

  if (style === 'windsweptArch') {
    // Tronco arqueado con raíz acampanada y brazo lateral amplio para el guayacán parasol
    return (
      <g>
        <path
          d="M -7 2 C -5 -22, -14 -54, -11 -86 C -8 -114, 4 -134, 16 -154 L 21 -152 C 10 -130, -1 -110, -3 -84 C -5 -54, 2 -22, 6.8 2 Z"
          fill="#1D0815"
        />
        {/* Brazo izquierdo que sostiene el ala amplia del parasol */}
        <path
          d="M -8 -84 C -18 -104, -30 -124, -40 -144 L -35 -146 C -25 -126, -14 -108, -4 -92 Z"
          fill="#1D0815"
        />
        <g stroke="#1D0815" strokeLinecap="round" fill="none">
          <path d="M -38 -144 Q -52 -152 -62 -148" strokeWidth="2.2" />
          <path d="M -36 -144 Q -32 -162 -38 -172" strokeWidth="1.9" />
          <path d="M -28 -134 Q -14 -154 -12 -168" strokeWidth="1.8" />
          <path d="M 17 -152 Q 36 -158 56 -150" strokeWidth="2.3" />
          <path d="M 18 -153 Q 24 -174 16 -186" strokeWidth="2.0" />
          <path d="M 12 -146 Q -4 -166 -8 -180" strokeWidth="1.9" />
        </g>
      </g>
    );
  }

  // Tronco clásico alto y esbelto del guayacán
  return (
    <g>
      <path
        d="M -4.2 2 Q -2.6 -38 -1.8 -78 Q -0.6 -112 -4.8 -144 L -1.2 -145 Q 2.2 -114 1.8 -78 Q 2.6 -38 4.4 2 Z"
        fill="#1D0815"
      />
      <g stroke="#1D0815" strokeLinecap="round" fill="none">
        <path d="M -2.5 -134 Q -18 -146 -36 -144" strokeWidth="2.4" />
        <path d="M -2.2 -140 Q -20 -162 -35 -172" strokeWidth="2.1" />
        <path d="M -1.5 -143 Q 16 -152 38 -148" strokeWidth="2.3" />
        <path d="M -0.8 -144 Q 14 -166 28 -176" strokeWidth="1.9" />
        <path d="M -1.6 -144 Q -4 -176 -2 -198" strokeWidth="2.0" />
      </g>
    </g>
  );
}

export const GuayacanTree = memo(function GuayacanTree({
  variant,
  baseX,
  baseY,
  scale = 1,
  trunkStyle = 'slender',
  canopyStyle = 'classic',
  opacity,
}: GuayacanTreeProps) {
  const palette = PALETTES[variant];
  const clusters =
    canopyStyle === 'lushSweeping'
      ? LUSH_SWEEPING_CLUSTERS
      : canopyStyle === 'tieredParasol'
        ? TIERED_PARASOL_CLUSTERS
        : CLASSIC_CLUSTERS;

  return (
    <motion.g style={{ opacity }}>
      <g transform={`translate(${baseX}, ${baseY}) scale(${scale})`}>
        <TrunkShape style={trunkStyle} />

        {/* Racimos de flores amarillas o rosadas */}
        {clusters.map((c, idx) => (
          <circle key={idx} cx={c.cx} cy={c.cy} r={c.r} fill={palette[c.tone]} opacity="0.98" />
        ))}
      </g>
    </motion.g>
  );
});
