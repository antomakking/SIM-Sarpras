/**
 * Build untuk Vercel (Build Output API v3):
 *   .vercel/output/static            ← hasil `vite build`
 *   .vercel/output/functions/api.func ← server API (Express + Supabase)
 */
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const out = path.resolve('.vercel/output');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'functions/api.func'), { recursive: true });

if (!fs.existsSync('dist/index.html')) throw new Error('Jalankan `vite build` terlebih dahulu.');
fs.cpSync('dist', path.join(out, 'static'), { recursive: true });

await build({
  entryPoints: ['server/vercel.ts'],
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  outfile: path.join(out, 'functions/api.func/app.cjs'),
  external: ['pg-native'],
  logLevel: 'warning',
});
fs.writeFileSync(
  path.join(out, 'functions/api.func/index.cjs'),
  "const m = require('./app.cjs');\nmodule.exports = m.default || m;\n",
);
fs.writeFileSync(
  path.join(out, 'functions/api.func/.vc-config.json'),
  JSON.stringify({ runtime: 'nodejs22.x', handler: 'index.cjs', launcherType: 'Nodejs', shouldAddHelpers: false, maxDuration: 30 }, null, 2),
);

fs.writeFileSync(
  path.join(out, 'config.json'),
  JSON.stringify(
    {
      version: 3,
      routes: [
        { src: '^/api/?$', dest: '/api' },
        { src: '^/api/(.*)$', dest: '/api?__p=$1' },
        { src: '^/assets/(.*)$', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, continue: true },
        { handle: 'filesystem' },
        // Berkas aset lama/tidak ada jangan dijawab dengan index.html (tampilan jadi tanpa gaya); kembalikan 404
        { src: '^/assets/(.*)$', status: 404, dest: '/404.txt' },
        { src: '^/(.*)$', dest: '/index.html' },
      ],
    },
    null,
    2,
  ),
);
console.log('✓ Vercel output siap di .vercel/output');
