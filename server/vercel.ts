/**
 * Fungsi serverless Vercel: seluruh permintaan /api/* ditangani di sini.
 * Data disimpan di Supabase melalui variabel lingkungan DATABASE_URL.
 */
import express from 'express';
import { createApp, errorHandler } from './app';
import { PostgresStorage } from './pgStorage';

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || '';

const app = express();

// Vercel meneruskan /api/<path> sebagai /api?__p=<path>; kembalikan ke URL asli.
app.use((req, _res, next) => {
  const u = new URL(req.url, 'http://x');
  const p = u.searchParams.get('__p');
  if (p !== null && (u.pathname === '/api' || u.pathname === '/api/')) {
    u.searchParams.delete('__p');
    const qs = u.searchParams.toString();
    req.url = `/api/${p}${qs ? `?${qs}` : ''}`;
  }
  next();
});

if (url) {
  app.use(createApp(new PostgresStorage(url)));
} else {
  // Tanpa database: frontend otomatis memakai Mode Demo.
  app.get('/api/health', (_req, res) => res.json({ ok: true, mode: 'demo', error: 'DATABASE_URL belum diatur di Vercel' }));
  app.use('/api', (_req, res) => res.status(503).json({ error: 'Database belum dikonfigurasi (DATABASE_URL).' }));
}
app.use(errorHandler);

export default app;
