const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DIST = path.join(__dirname, 'dist');
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const GOOGLE_MAPS_KEY = (process.env.GOOGLE_MAPS_API_KEY || '').trim();
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);
const PAGE_RATE_MAX = Number(process.env.RATE_LIMIT_MAX) || 600;
const PAGE_RATE_WINDOW_MS = Number(process.env.RATE_LIMIT_WINDOW_MS) || 60_000;

// Detrás de Render/Railway/Vercel el protocolo real llega en X-Forwarded-Proto.
app.set('trust proxy', 1);
app.disable('x-powered-by');

/* ---------------------------------------------------------------------------
 * Rate limiting en memoria (sin dependencias). Suficiente para una instancia;
 * si se escala horizontalmente, mover el contador a Redis.
 * ------------------------------------------------------------------------- */
const buckets = new Map();
function rateLimit({ windowMs, max, key = 'global' }) {
  return (req, res, next) => {
    const now = Date.now();
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const id = `${key}:${ip}`;
    const current = buckets.get(id);
    if (!current || current.reset <= now) {
      buckets.set(id, { count: 1, reset: now + windowMs });
      return next();
    }
    current.count += 1;
    if (current.count > max) {
      res.set('Retry-After', String(Math.ceil((current.reset - now) / 1000)));
      return res.status(429).type('text/plain').send('Demasiadas solicitudes. Inténtalo en unos minutos.');
    }
    return next();
  };
}
// Limpieza periódica para que el Map no crezca sin límite.
setInterval(() => {
  const now = Date.now();
  for (const [id, value] of buckets) if (value.reset <= now) buckets.delete(id);
}, 5 * 60 * 1000).unref();

/* ---------------------------------------------------------------------------
 * HTTPS obligatorio + cabeceras de seguridad
 * ------------------------------------------------------------------------- */
app.use((req, res, next) => {
  const forwarded = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const insecure = forwarded ? forwarded !== 'https' : (IS_PRODUCTION && !req.secure);
  if (insecure && req.path !== '/healthz') {
    // El Host llega del proxy; se valida el formato para no reflejar cabeceras
    // malformadas en un redirect.
    const host = String(req.headers.host || '');
    if (!/^[a-z0-9.-]+(?::\d+)?$/i.test(host)) {
      return res.status(400).type('text/plain').send('Host inválido.');
    }
    return res.redirect(308, `https://${host}${req.originalUrl}`);
  }
  return next();
});

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self), microphone=(), payment=(), usb=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  if (IS_PRODUCTION) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  }
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      "media-src 'self' data: blob:",
      "worker-src 'self' blob:",
      "frame-src 'self' blob: data: https://supabase.ecopillco.com",
      "connect-src 'self' blob: data: https://supabase.ecopillco.com wss://supabase.ecopillco.com https://tile.openstreetmap.org https://tile.googleapis.com https://exp.host https://api.expo.dev",
      'upgrade-insecure-requests',
    ].join('; '),
  );
  return next();
});

/* ---------------------------------------------------------------------------
 * CORS restringido: solo orígenes explícitamente permitidos o el mismo host.
 * No se usa "*" en ningún caso.
 * ------------------------------------------------------------------------- */
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    const host = `${req.protocol}://${req.headers.host}`;
    const allowed = origin === host || ALLOWED_ORIGINS.includes(origin);
    if (!allowed) {
      // La API (teselas) no se comparte con otros orígenes. Los estáticos se
      // siguen sirviendo, pero sin cabecera CORS: el navegador no deja leerlos.
      if (req.path.startsWith('/api/')) {
        return res.status(403).type('text/plain').send('Origen no permitido.');
      }
      return next();
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Max-Age', '600');
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  return next();
});

app.use(rateLimit({ windowMs: PAGE_RATE_WINDOW_MS, max: PAGE_RATE_MAX, key: 'page' }));

app.get('/healthz', (req, res) => res.type('text/plain').send('ok'));

/* ---------------------------------------------------------------------------
 * Proxy de teselas: la clave de Google queda solo en el servidor.
 * Actívalo con GOOGLE_MAPS_API_KEY y EXPO_PUBLIC_MAP_TILES_PROXY_URL.
 * ------------------------------------------------------------------------- */
let tileSession = { type: '', session: '', expires: 0 };

async function createTileSession(type) {
  if (tileSession.session && tileSession.type === type && tileSession.expires > Date.now()) {
    return tileSession.session;
  }
  const response = await fetch(
    `https://tile.googleapis.com/v1/createSession?key=${encodeURIComponent(GOOGLE_MAPS_KEY)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mapType: type, language: 'es-419', region: 'PE' }),
    },
  );
  if (!response.ok) throw new Error(`createSession HTTP ${response.status}`);
  const data = await response.json();
  if (!data || typeof data.session !== 'string' || !data.session) throw new Error('createSession sin token');
  tileSession = { type, session: data.session, expires: Date.now() + 50 * 60 * 1000 };
  return data.session;
}

app.get(
  '/api/map-tiles/:z/:x/:y',
  rateLimit({ windowMs: 60_000, max: 240, key: 'tiles' }),
  async (req, res) => {
    if (!GOOGLE_MAPS_KEY) return res.status(404).type('text/plain').send('No configurado.');
    const z = Number(req.params.z);
    const x = Number(req.params.x);
    const y = Number(req.params.y);
    if (!Number.isInteger(z) || !Number.isInteger(x) || !Number.isInteger(y)
      || z < 0 || z > 22 || x < 0 || y < 0) {
      return res.status(400).type('text/plain').send('Tesela inválida.');
    }
    try {
      const type = req.query.type === 'satellite' ? 'satellite' : 'roadmap';
      const session = await createTileSession(type);
      const upstream = await fetch(
        `https://tile.googleapis.com/v1/2dtiles/${z}/${x}/${y}?session=${encodeURIComponent(session)}&key=${encodeURIComponent(GOOGLE_MAPS_KEY)}`,
        { headers: { Accept: 'image/*' } },
      );
      if (!upstream.ok) return res.status(502).type('text/plain').send('Tesela no disponible.');
      const buffer = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', upstream.headers.get('content-type') || 'image/jpeg');
      res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.send(buffer);
    } catch {
      return res.status(502).type('text/plain').send('Tesela no disponible.');
    }
  },
);

/* ---------------------------------------------------------------------------
 * Bloqueo de archivos sensibles y rutas internas
 * ------------------------------------------------------------------------- */
const BLOCKED_PATHS = /(^|\/)(\.|node_modules|supabase|src|scripts|tests|docs)(\/|$)|\.(map|sql|env|log|bak|old|ini|conf|config|ya?ml|toml|lock|pem|key|p12|mobileprovision)$|^\/(package(-lock)?\.json|server\.js|compile\.txt|tsconfig\.json|README\.md|AGENTS\.md|app\.json|eas\.json|vercel\.json|nixpacks\.toml)$/i;

app.use((req, res, next) => {
  let decoded = req.path;
  try {
    decoded = decodeURIComponent(req.path);
  } catch {
    return res.status(400).type('text/plain').send('Solicitud inválida.');
  }
  if (decoded.includes('\0') || decoded.includes('..') || BLOCKED_PATHS.test(decoded)) {
    return res.status(404).type('text/plain').send('No encontrado.');
  }
  return next();
});

/* ---------------------------------------------------------------------------
 * Estáticos
 * ------------------------------------------------------------------------- */
app.use('/leaflet', express.static(path.join(DIST, 'leaflet'), {
  maxAge: '365d',
  immutable: true,
  fallthrough: true,
  setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
}));

app.use(express.static(DIST, {
  extensions: ['html'],
  maxAge: '1h',
  setHeaders: (res, filePath) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (/\.(?:js|css|woff2?|png|jpg|jpeg|webp|svg|ico)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'public, max-age=86400');
    }
  },
}));

// SPA: solo se entrega index.html a navegaciones HTML, nunca a archivos.
app.get('*', (req, res, next) => {
  if (path.extname(req.path)) return next();
  if (!String(req.headers.accept || '').includes('text/html')) return next();
  return res.sendFile(path.join(DIST, 'index.html'));
});

app.use((req, res) => res.status(404).type('text/plain').send('No encontrado.'));

// Nunca exponer trazas internas al cliente.
app.use((error, req, res, next) => {
  console.error('[ecopillco] error no controlado:', error && error.message ? error.message : error);
  if (res.headersSent) return next(error);
  return res.status(500).type('text/plain').send('Error interno.');
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`EcoPillco static server running on port ${PORT}`);
});
