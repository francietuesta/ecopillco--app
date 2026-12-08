import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, test } from 'node:test';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 34117;
const RATE_PORT = 34118;

function startServer(port, extraEnv = {}) {
  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      NODE_ENV: 'production',
      ...extraEnv,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk.toString(); });
  child.stderr.on('data', (chunk) => { output += chunk.toString(); });
  return { child, output: () => output };
}

async function waitForServer(port, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/healthz`, {
        headers: { 'x-forwarded-proto': 'https' },
      });
      if (response.ok) return;
    } catch {
      // aún arrancando
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`El servidor no arrancó en el puerto ${port}`);
}

function request(port, path, options = {}) {
  return fetch(`http://127.0.0.1:${port}${path}`, {
    redirect: 'manual',
    ...options,
    headers: {
      'x-forwarded-proto': 'https',
      ...(options.headers || {}),
    },
  });
}

function walk(dir) {
  const files = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) files.push(...walk(full));
    else files.push(full);
  }
  return files;
}

describe('servidor HTTP endurecido', () => {
  let server;

  before(async () => {
    server = startServer(PORT);
    await waitForServer(PORT);
  });

  after(() => {
    server?.child.kill();
  });

  test('responde healthz y no filtra el motor', async () => {
    const response = await request(PORT, '/healthz');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('x-powered-by'), null);
  });

  test('incluye cabeceras de seguridad', async () => {
    const response = await request(PORT, '/');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('x-frame-options'), 'DENY');
    assert.match(response.headers.get('strict-transport-security') || '', /max-age=31536000/);
    const csp = response.headers.get('content-security-policy') || '';
    assert.match(csp, /default-src 'self'/);
    assert.match(csp, /object-src 'none'/);
    assert.match(csp, /frame-ancestors 'none'/);
    assert.doesNotMatch(csp, /unsafe-eval/);
    assert.match(response.headers.get('referrer-policy') || '', /strict-origin/);
  });

  test('bloquea archivos y rutas internas', async () => {
    const blocked = [
      '/.env',
      '/.git/config',
      '/package.json',
      '/server.js',
      '/compile.txt',
      '/supabase/migrations/202611170002_module_one_access.sql',
      '/src/lib/supabase.ts',
      '/node_modules/express/package.json',
    ];
    for (const path of blocked) {
      const response = await request(PORT, path);
      assert.equal(response.status, 404, `${path} debería devolver 404`);
    }
  });

  test('rechaza traversal codificado', async () => {
    const response = await request(PORT, '/%2e%2e/package.json');
    assert.ok([400, 404].includes(response.status));
  });

  test('CORS permite el mismo origen y rechaza otros', async () => {
    const same = await request(PORT, '/healthz', {
      headers: { origin: `https://127.0.0.1:${PORT}` },
    });
    assert.equal(same.status, 200);
    assert.equal(same.headers.get('access-control-allow-origin'), `https://127.0.0.1:${PORT}`);

    const evil = await request(PORT, '/healthz', {
      headers: { origin: 'https://evil.example' },
    });
    assert.equal(evil.status, 200);
    assert.equal(evil.headers.get('access-control-allow-origin'), null);

    const evilApi = await request(PORT, '/api/map-tiles/10/1/2', {
      headers: { origin: 'https://evil.example' },
    });
    assert.equal(evilApi.status, 403);
  });

  test('el proxy de teselas no está abierto sin clave', async () => {
    const response = await request(PORT, '/api/map-tiles/10/1/2');
    assert.equal(response.status, 404);
  });
});

describe('límite de peticiones', () => {
  let server;

  before(async () => {
    server = startServer(RATE_PORT, { RATE_LIMIT_MAX: '3', RATE_LIMIT_WINDOW_MS: '60000' });
    await waitForServer(RATE_PORT);
  });

  after(() => {
    server?.child.kill();
  });

  test('devuelve 429 al superar el máximo', async () => {
    const statuses = [];
    for (let i = 0; i < 8; i += 1) {
      const response = await request(RATE_PORT, '/healthz');
      statuses.push(response.status);
    }
    assert.ok(statuses.includes(429), `Se esperaba 429, se obtuvo: ${statuses.join(',')}`);
  });
});

describe('validación de subidas', () => {
  test('acepta imágenes reales y rechaza el resto', async () => {
    const typescript = (await import('typescript')).default;
    const source = readFileSync(join(ROOT, 'src/lib/upload-guard.ts'), 'utf8');
    const compiled = typescript.transpileModule(source, {
      compilerOptions: { module: typescript.ModuleKind.ESNext, target: typescript.ScriptTarget.ES2022 },
    }).outputText;
    const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`;
    const { validateImageBlob, safeUploadName, MAX_IMAGE_BYTES } = await import(moduleUrl);
    const png = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])], { type: 'image/png' });
    assert.equal(await validateImageBlob(png), 'image/png');

    const jpeg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0])], { type: 'image/jpeg' });
    assert.equal(await validateImageBlob(jpeg), 'image/jpeg');

    const text = new Blob(['<script>alert(1)</script>'], { type: 'text/plain' });
    await assert.rejects(() => validateImageBlob(text));

    const fakePng = new Blob(['no soy una imagen'], { type: 'image/png' });
    await assert.rejects(() => validateImageBlob(fakePng));

    const huge = new Blob([new Uint8Array(MAX_IMAGE_BYTES + 1)], { type: 'image/png' });
    await assert.rejects(() => validateImageBlob(huge));

    assert.match(safeUploadName('../../etc/passwd', 'jpg'), /^etcpasswd\/\d+-[a-z0-9]+\.jpg$/);
  });
});

describe('secretos y datos personales en el código', () => {
  test('no hay credenciales ni claves de API empaquetadas', () => {
    const files = walk(join(ROOT, 'src'));
    const joined = files.map((file) => readFileSync(file, 'utf8')).join('\n');
    assert.doesNotMatch(joined, new RegExp(['francie', '123#'].join(''), 'i'));
    assert.doesNotMatch(joined, /ADMIN_PASSWORD/);
    assert.doesNotMatch(joined, /AIza[0-9A-Za-z_-]{35}/);
    assert.doesNotMatch(joined, /EXPO_PUBLIC_GOOGLE_MAPS_API_KEY/);
    assert.equal(existsSync(join(ROOT, 'src/constants/padron-general.ts')), false);
    assert.equal(existsSync(join(ROOT, 'src/constants/padron-coordinates.ts')), false);
  });

  test('las Edge Functions de push exigen al cron', () => {
    const names = ['notificar-aviso', 'notificar-alertas-geocerca', 'notificar-camion-cerca'];
    for (const name of names) {
      const source = readFileSync(join(ROOT, 'supabase/functions', name, 'index.ts'), 'utf8');
      assert.match(source, /isCronRequest/);
      assert.match(source, /No autorizado/);
      assert.doesNotMatch(source, /req\.method !== 'POST' && req\.method !== 'GET'/);
    }
  });
});
