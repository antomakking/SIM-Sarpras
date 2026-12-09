import { useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, Loader2, ExternalLink, PlugZap } from 'lucide-react';
import { Button } from './ui/button';
import { api } from '../store/sync';

/** Status penyimpanan foto barang di Google Drive sekolah (Pengaturan Sistem, Admin Utama). */
export default function DrivePhotoPanel() {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [test, setTest] = useState<{ ok: boolean; text: string; url?: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ configured: boolean }>('/api/photos/status').then((r) => setConfigured(r.configured)).catch(() => setConfigured(false));
  }, []);

  const runTest = async () => {
    setBusy(true);
    setTest(null);
    try {
      const r = await api<{ folderName: string; folderUrl: string }>('/api/admin/drive-test', { method: 'POST', json: {} });
      setTest({ ok: true, text: `Terhubung. Foto disimpan di folder "${r.folderName}".`, url: r.folderUrl });
    } catch (e) {
      setTest({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 text-sm">
      {configured === null ? (
        <p className="flex items-center gap-2 text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Memeriksa…</p>
      ) : configured ? (
        <p className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-medium"><CheckCircle2 className="w-4 h-4" /> Penyimpanan Google Drive aktif.</p>
      ) : (
        <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-900 p-3 text-amber-900 dark:text-amber-200 space-y-1.5">
          <p className="font-semibold flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> Belum diatur</p>
          <ol className="list-decimal ml-5 text-xs space-y-0.5">
            <li>Pasang skrip penyimpanan foto di akun Google sekolah (Apps Script), jalankan fungsi <b>setup</b>, lalu terapkan sebagai Aplikasi Web.</li>
            <li>Di Vercel → Settings → Environment Variables, isi <code>DRIVE_UPLOAD_URL</code> (URL Aplikasi Web) dan <code>DRIVE_UPLOAD_TOKEN</code> (token dari setup).</li>
            <li>Lakukan Redeploy, lalu tekan Uji Koneksi di sini.</li>
          </ol>
        </div>
      )}
      {configured && (
        <Button type="button" variant="outline" size="sm" onClick={runTest} disabled={busy}>
          {busy ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <PlugZap className="w-4 h-4 mr-1.5" />} Uji Koneksi
        </Button>
      )}
      {test && (
        <p className={`text-xs flex items-center gap-2 ${test.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600'}`}>
          {test.text}
          {test.url && (
            <a href={test.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">
              Buka folder <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </p>
      )}
    </div>
  );
}
