/**
 * Server SIM Sarpras untuk dijalankan di komputer sekolah / VPS.
 *
 *   npm run build && npm start
 *
 * Penyimpanan:
 * - Bawaan: file JSON di folder `data/` (atau DATA_DIR).
 * - Bila DATABASE_URL diisi: database Postgres/Supabase.
 */
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp, errorHandler } from './app';
import { FileStorage } from './fileStorage';
import { PostgresStorage } from './pgStorage';
import type { Storage } from './storage';

// Baca file .env (bila ada) tanpa menimpa variabel yang sudah diatur
const envFile = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
    }
  }
}

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));

const storage: Storage = process.env.DATABASE_URL
  ? new PostgresStorage(process.env.DATABASE_URL)
  : new FileStorage(DATA_DIR);

const app = createApp(storage);

const distDir = [path.resolve(process.cwd(), 'dist'), path.resolve(__dirname, '../dist')].find((d) =>
  fs.existsSync(path.join(d, 'index.html')),
);
if (distDir) {
  app.use(
    express.static(distDir, {
      index: false,
      maxAge: '7d',
      setHeaders: (res, file) => {
        if (file.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
      },
    }),
  );
  app.get('/assets/*', (_req, res) => res.status(404).send('Berkas tidak ditemukan'));
  app.get('*', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(distDir, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => res.send('Frontend belum dibuild. Jalankan: npm run build'));
}
app.use(errorHandler);

storage
  .init()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      const ips = Object.values(os.networkInterfaces())
        .flat()
        .filter((i) => i && i.family === 'IPv4' && !i.internal)
        .map((i) => `http://${i!.address}:${PORT}`);
      console.log('');
      console.log('  SIM Sarpras SMK IT Ibnul Qayyim berjalan');
      console.log(`  - Komputer ini : http://localhost:${PORT}`);
      for (const ip of ips) console.log(`  - Jaringan     : ${ip}`);
      console.log(`  - Penyimpanan  : ${storage.kind === 'postgres' ? 'Database Postgres (DATABASE_URL)' : DATA_DIR}`);
      console.log('');
    });
  })
  .catch((err) => {
    console.error('Gagal menyiapkan penyimpanan data:', err);
    process.exit(1);
  });
