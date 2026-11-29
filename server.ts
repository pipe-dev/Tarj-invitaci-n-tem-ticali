import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import {
  calculateSpotsRemaining,
  MAX_INVITED_PEOPLE,
  validateRsvpInput,
  type RsvpRecord,
} from './src/utils/partyLogic';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, 'data');
const RSVP_FILE = path.join(DATA_DIR, 'rsvps.json');

const SEED_RSVPS: RsvpRecord[] = [
  {
    id: 'seed-1',
    name: 'Valentina Ríos',
    attending: true,
    guests: 1,
    note: '¡Allá nos vemos con toda la salsa!',
    createdAt: '2026-11-28T18:00:00.000Z',
  },
];

function readRsvps(): RsvpRecord[] {
  try {
    if (!fs.existsSync(RSVP_FILE)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(RSVP_FILE, JSON.stringify(SEED_RSVPS, null, 2), 'utf-8');
      return SEED_RSVPS;
    }
    const raw = fs.readFileSync(RSVP_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : SEED_RSVPS;
  } catch {
    return SEED_RSVPS;
  }
}

function writeRsvps(records: RsvpRecord[]): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(RSVP_FILE, JSON.stringify(records, null, 2), 'utf-8');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/rsvps', (_req, res) => {
    const rsvps = readRsvps();
    res.json({ rsvps, maxGuests: MAX_INVITED_PEOPLE });
  });

  app.post('/api/rsvps', (req, res) => {
    const validation = validateRsvpInput(req.body);
    if (!validation.valid) {
      res.status(400).json({ error: validation.errors[0] });
      return;
    }

    const rsvps = readRsvps();
    const remaining = calculateSpotsRemaining(rsvps, MAX_INVITED_PEOPLE);
    if (validation.sanitized.attending && validation.sanitized.guests > remaining) {
      res.status(400).json({
        error:
          remaining === 0
            ? 'Ya se completaron los 15 cupos.'
            : `Solo queda ${remaining} cupo disponible.`,
      });
      return;
    }

    const newEntry: RsvpRecord = {
      id: `rsvp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: validation.sanitized.name,
      attending: validation.sanitized.attending,
      guests: validation.sanitized.guests,
      note: validation.sanitized.note,
      createdAt: new Date().toISOString(),
    };

    const updated = [newEntry, ...rsvps];
    writeRsvps(updated);
    res.status(201).json({ rsvp: newEntry, rsvps: updated });
  });

  const httpServer = http.createServer(app);
  const isProd = process.env.NODE_ENV === 'production';
  const disableHmr = process.env.DISABLE_HMR === 'true';

  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: disableHmr ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
