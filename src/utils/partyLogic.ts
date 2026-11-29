export interface RsvpInput {
  name: string;
  attending: boolean;
  guests?: number;
  note?: string;
}

export interface RsvpRecord {
  id: string;
  name: string;
  attending: boolean;
  guests: number;
  note: string;
  createdAt: string;
}

export interface CardVisualFrame {
  id: string;
  label: string;
  imageSrc: string;
  bgHex: string;
}

export const MAX_INVITED_PEOPLE = 15;

export const EVENT_INFO = {
  title: '35 años con sabor caleño',
  hostName: 'Caleñita',
  age: 35,
  dateDisplay: '12 de diciembre · 7:00 PM',
  venueDisplay: 'San Antonio, Cali',
  themeSummary: 'Salsa, marranitas, champús y alegría caleña · El Gato, Cristo Rey y Chontaduro',
  youtubeVideoId: 'xm9T4PbzTTs',
  salsaPlaylistUrl: 'https://www.youtube.com/watch?v=xm9T4PbzTTs&list=RDxm9T4PbzTTs',
};

export const CARD_VISUALS: CardVisualFrame[] = [
  {
    id: 'chontaduro',
    label: 'Chontaduro · Valle',
    imageSrc: '/assets/aistudio/image_78cd7cc2.png',
    bgHex: '#DF8A9C',
  },
  {
    id: 'gato',
    label: 'El Gato de Tejada',
    imageSrc: '/assets/frames/gato_flores.png',
    bgHex: '#E595AA',
  },
  {
    id: 'cristo-rey',
    label: 'Cristo Rey',
    imageSrc: '/assets/frames/cristo_rey_full.png',
    bgHex: '#3DD0E0',
  },
  {
    id: 'brindis',
    label: 'Belalcázar',
    imageSrc: '/assets/frames/brindis_monumento.png',
    bgHex: '#EEB53F',
  },
  {
    id: 'gata',
    label: 'Las Gatas del Río',
    imageSrc: '/assets/frames/gata_multicolor.png',
    bgHex: '#FFFDF7',
  },
];

export function calculateConfirmedCount(rsvps: RsvpRecord[]): number {
  return rsvps.reduce((sum, item) => (item.attending ? sum + item.guests : sum), 0);
}

export function calculateSpotsRemaining(rsvps: RsvpRecord[], maxSpots = MAX_INVITED_PEOPLE): number {
  const used = calculateConfirmedCount(rsvps);
  return Math.max(0, maxSpots - used);
}

export function validateRsvpInput(raw: unknown):
  | { valid: true; sanitized: { name: string; attending: boolean; guests: number; note: string } }
  | { valid: false; errors: string[] } {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const errors: string[] = [];

  const name = typeof data.name === 'string' ? data.name.trim() : '';
  if (name.length < 2) {
    errors.push('Escribe tu nombre para confirmar.');
  } else if (name.length > 60) {
    errors.push('El nombre es demasiado largo.');
  }

  const attending = typeof data.attending === 'boolean' ? data.attending : true;
  const guestsRaw = data.guests === undefined ? 1 : Number(data.guests);
  const guests = attending ? (Number.isInteger(guestsRaw) ? guestsRaw : NaN) : 0;

  if (attending && (!Number.isInteger(guests) || guests < 1 || guests > 2)) {
    errors.push('Puedes confirmar 1 o 2 cupos.');
  }

  const note = typeof data.note === 'string' ? data.note.trim().slice(0, 120) : '';

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    sanitized: {
      name,
      attending,
      guests,
      note,
    },
  };
}
