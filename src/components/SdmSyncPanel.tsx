import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Link2, Loader2, RefreshCw, UserPlus, X } from 'lucide-react';
import { Button } from './ui/button';
import { api, loadAll } from '../store/sync';
import { ALL_ROLES, ROLE } from '../store/permissions';
import { invalidateSdmDirectory } from '../lib/sdmDirectory';

type State = 'TERTAUT' | 'EMAIL_COCOK' | 'EMAIL_DIPAKAI' | 'BELUM_ADA_AKUN' | 'TANPA_EMAIL';

interface Row {
  id: string;
  nama: string;
  jabatan: string;
  tugasTambahan: string;
  niy: string;
  email: string;
  aktif: boolean;
  state: State;
  suggestedRole: string;
  account: { id: string; name: string; email: string; role: string; status: string } | null;
  willUpdate: boolean;
}

interface StatusResp {
  available: boolean;
  pegawai: Row[];
  unlinkedUsers: { id: string; name: string; email: string; role: string; status: string }[];
}

interface SyncResp {
  updated: string[];
  deactivated: string[];
  linked: string[];
  created: { nama: string; email: string; role: string; password: string }[];
  skipped: { nama: string; alasan: string }[];
}

const STATE_LABEL: Record<State, { text: string; cls: string }> = {
  TERTAUT: { text: 'Tertaut', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  EMAIL_COCOK: { text: 'Akan ditautkan (email sama)', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  EMAIL_DIPAKAI: { text: 'Email dipakai akun lain', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  BELUM_ADA_AKUN: { text: 'Belum punya akun', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  TANPA_EMAIL: { text: 'Email belum diisi di SIM Pegawai', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

/** Cetak daftar akun baru di jendela terpisah (hanya tabel akun, tanpa tampilan aplikasi). */
function printCredentials(rows: SyncResp['created']) {
  const w = window.open('', '_blank', 'width=800,height=600');
  if (!w) return;
  const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Akun SIM Sarpras & SIM Pegawai</title>
  <style>body{font-family:sans-serif;padding:24px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:6px 8px;font-size:13px;text-align:left}h2{margin:0 0 4px}p{font-size:12px;color:#444}</style></head><body>
  <h2>Akun Login SIM Sarpras & SIM Pegawai</h2><p>Alamat: SIM Sarpras sarpras.smk.iqis.sch.id · SIM Pegawai ptk.smk.iqis.sch.id — kata sandi sementara wajib diganti saat pertama masuk. Serahkan langsung kepada pemilik akun.</p>
  <table><thead><tr><th>Nama</th><th>Email login</th><th>Peran</th><th>Kata sandi sementara</th></tr></thead><tbody>
  ${rows.map((r) => `<tr><td>${esc(r.nama)}</td><td>${esc(r.email)}</td><td>${esc(r.role)}</td><td><b>${esc(r.password)}</b></td></tr>`).join('')}
  </tbody></table></body></html>`);
  w.document.close();
  w.focus();
  w.print();
}

const ASSIGNABLE = ALL_ROLES.filter((r) => r !== ROLE.ADMIN);

/** Panel sinkronisasi akun SIM Sarpras dengan data pegawai SIM Pegawai. */
export default function SdmSyncPanel({ onClose }: { onClose: () => void }) {
  const [data, setData] = useState<StatusResp | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState<Record<string, { on: boolean; role: string }>>({});
  const [result, setResult] = useState<SyncResp | null>(null);

  const refresh = async () => {
    setError(null);
    try {
      const r = await api<StatusResp>('/api/sdm/status');
      setData(r);
      const init: Record<string, { on: boolean; role: string }> = {};
      for (const p of r.pegawai) if (p.state === 'BELUM_ADA_AKUN' && p.aktif) init[p.id] = { on: true, role: p.suggestedRole };
      setPick(init);
    } catch (e: any) {
      setError(e?.message || 'Gagal memuat data SIM Pegawai.');
    }
  };
  useEffect(() => { refresh(); }, []);

  const counts = useMemo(() => {
    const c = { TERTAUT: 0, EMAIL_COCOK: 0, EMAIL_DIPAKAI: 0, BELUM_ADA_AKUN: 0, TANPA_EMAIL: 0 } as Record<State, number>;
    data?.pegawai.forEach((p) => c[p.state]++);
    return c;
  }, [data]);
  const toCreate = Object.entries(pick).filter(([, v]) => v.on);
  const toUpdate = data?.pegawai.filter((p) => p.willUpdate).length ?? 0;

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api<SyncResp>('/api/sdm/sync', { method: 'POST', json: { create: toCreate.map(([pegawaiId, v]) => ({ pegawaiId, role: v.role })) } });
      setResult(r);
      invalidateSdmDirectory();
      await loadAll(['iq-users']);
      await refresh();
    } catch (e: any) {
      setError(e?.message || 'Sinkronisasi gagal.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-start sm:items-center-safe justify-center z-50 p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-5xl my-6 border border-slate-100 dark:border-slate-800">
        <div className="sticky top-0 z-10 bg-white dark:bg-slate-900 rounded-t-2xl flex items-start justify-between gap-3 p-5 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2"><Link2 className="w-5 h-5" /> Sinkronisasi dengan SIM Pegawai</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-3xl">
              Data induk guru & staf (nama, NIY, jabatan, status aktif) diambil dari SIM Pegawai. Akun yang tertaut selalu mengikuti SIM Pegawai, dan pegawai yang dinonaktifkan di SIM Pegawai tidak dapat masuk ke SIM Sarpras. Akun login berlaku di kedua aplikasi.
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Tutup"><X className="w-5 h-5" /></Button>
        </div>

        <div className="p-5 space-y-4">
          {error && <div className="flex items-start gap-2 p-3 rounded-lg bg-rose-50 text-rose-700 text-xs border border-rose-200"><AlertCircle className="w-4 h-4 shrink-0" /> {error}</div>}
          {!data && !error && <p className="text-sm text-slate-500 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Memuat data pegawai SIM Pegawai…</p>}
          {data && !data.available && (
            <p className="text-sm text-slate-600">Data pegawai SIM Pegawai belum tersedia di database ini. Pastikan SIM Pegawai memakai database Supabase yang sama dengan SIM Sarpras.</p>
          )}

          {result && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 space-y-2">
              <p className="font-semibold flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> Sinkronisasi selesai</p>
              <ul className="text-xs list-disc pl-5 space-y-0.5">
                <li>{result.updated.length} akun diperbarui dari SIM Pegawai{result.updated.length ? `: ${result.updated.join(', ')}` : ''}</li>
                <li>{result.linked.length} akun lama ditautkan berdasarkan email{result.linked.length ? `: ${result.linked.join(', ')}` : ''}</li>
                <li>{result.deactivated.length} akun dinonaktifkan karena pegawai tidak aktif{result.deactivated.length ? `: ${result.deactivated.join(', ')}` : ''}</li>
                <li>{result.created.length} akun baru dibuat</li>
                {result.skipped.map((s) => <li key={s.nama}>Dilewati — {s.nama}: {s.alasan}</li>)}
              </ul>
              {result.created.length > 0 && (
                <div className="mt-2">
                  <p className="text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2">
                    Kata sandi sementara di bawah ini hanya ditampilkan sekali. Catat atau cetak, lalu serahkan langsung kepada masing-masing pegawai. Mereka wajib menggantinya saat pertama masuk.
                  </p>
                  <div className="overflow-x-auto mt-2">
                    <table className="w-full text-xs">
                      <thead><tr className="text-left text-slate-500"><th className="py-1 pr-3">Nama</th><th className="pr-3">Email login</th><th className="pr-3">Peran</th><th>Kata sandi sementara</th></tr></thead>
                      <tbody>
                        {result.created.map((c) => (
                          <tr key={c.email} className="border-t border-emerald-100"><td className="py-1 pr-3">{c.nama}</td><td className="pr-3">{c.email}</td><td className="pr-3">{c.role}</td><td className="font-mono font-bold">{c.password}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Button size="sm" variant="outline" className="mt-2 h-8" onClick={() => printCredentials(result.created)}>Cetak daftar akun</Button>
                </div>
              )}
            </div>
          )}

          {data?.available && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60"><span className="block text-slate-500">Pegawai di SIM Pegawai</span><b className="text-lg text-slate-800 dark:text-white">{data.pegawai.length}</b></div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60"><span className="block text-slate-500">Sudah tertaut</span><b className="text-lg text-slate-800 dark:text-white">{counts.TERTAUT}</b></div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60"><span className="block text-slate-500">Akan ditautkan</span><b className="text-lg text-slate-800 dark:text-white">{counts.EMAIL_COCOK}</b></div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60"><span className="block text-slate-500">Belum punya akun</span><b className="text-lg text-slate-800 dark:text-white">{counts.BELUM_ADA_AKUN}</b></div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 text-left">
                    <tr>
                      <th className="p-2.5">Pegawai (SIM Pegawai)</th>
                      <th className="p-2.5">Email</th>
                      <th className="p-2.5">Status di SIM Sarpras</th>
                      <th className="p-2.5">Buat akun &amp; peran</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.pegawai.map((p) => {
                      const st = STATE_LABEL[p.state];
                      const sel = pick[p.id];
                      return (
                        <tr key={p.id} className={`border-t border-slate-100 dark:border-slate-800 ${p.aktif ? '' : 'opacity-60'}`}>
                          <td className="p-2.5">
                            <span className="font-semibold text-slate-800 dark:text-slate-100 block">{p.nama}</span>
                            <span className="text-slate-500">{p.jabatan}{p.niy ? ` • NIY ${p.niy}` : ''}{!p.aktif ? ' • Tidak aktif' : ''}</span>
                          </td>
                          <td className="p-2.5 text-slate-600 dark:text-slate-300 break-all">{p.email || '-'}</td>
                          <td className="p-2.5">
                            <span className={`inline-block px-2 py-0.5 rounded-full border text-[11px] font-semibold ${st.cls}`}>{st.text}</span>
                            {p.account && <span className="block text-[11px] text-slate-500 mt-1">{p.account.role} • {p.account.status}{p.willUpdate ? ' • data akan diperbarui' : ''}</span>}
                          </td>
                          <td className="p-2.5">
                            {p.state === 'BELUM_ADA_AKUN' && p.aktif ? (
                              <div className="flex items-center gap-2">
                                <input type="checkbox" aria-label={`Buat akun ${p.nama}`} checked={!!sel?.on} onChange={() => setPick({ ...pick, [p.id]: { on: !sel?.on, role: sel?.role || p.suggestedRole } })} />
                                <select
                                  className="h-8 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 text-xs max-w-[190px]"
                                  value={sel?.role || p.suggestedRole}
                                  disabled={!sel?.on}
                                  onChange={(e) => setPick({ ...pick, [p.id]: { on: true, role: e.target.value } })}
                                >
                                  {ASSIGNABLE.map((r) => <option key={r} value={r}>{r}</option>)}
                                </select>
                              </div>
                            ) : <span className="text-slate-400">—</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {data.unlinkedUsers.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  <p className="font-semibold mb-1">Akun SIM Sarpras yang tidak ada di data pegawai SIM Pegawai ({data.unlinkedUsers.length})</p>
                  <p className="mb-1.5">Misalnya akun admin, petugas pencatat (siswa PKL), atau akun contoh. Bila akun ini milik orang yang tidak ada di sekolah, nonaktifkan atau hapus lewat tabel pengguna.</p>
                  <p>{data.unlinkedUsers.map((u) => `${u.name} (${u.email}, ${u.role}${u.status !== 'Aktif' ? ', nonaktif' : ''})`).join(' • ')}</p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-xs text-slate-500">
                  Akan dilakukan: {toUpdate} akun diperbarui, {counts.EMAIL_COCOK} ditautkan, {toCreate.length} akun baru dibuat (kata sandi sementara acak).
                </p>
                <div className="flex gap-2">
                  <Button variant="ghost" onClick={onClose}>Tutup</Button>
                  <Button variant="outline" onClick={refresh} disabled={busy}><RefreshCw className="w-4 h-4 mr-1.5" /> Muat ulang</Button>
                  <Button onClick={run} disabled={busy}>
                    {busy ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <UserPlus className="w-4 h-4 mr-1.5" />} Sinkronkan Sekarang
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
