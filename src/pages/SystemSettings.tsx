import { useSdmDirectory } from '../lib/sdmDirectory';
import { localIsoDate } from '../lib/utils';
import React, { useEffect, useRef, useState } from 'react';
import { Settings, Save, Download, Upload, Database, AlertTriangle, CheckCircle2, School, PenLine, RotateCcw, HardDrive, Images } from 'lucide-react';
import DrivePhotoPanel from '../components/DrivePhotoPanel';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { initialSignatorySettings, SignatorySettings } from '../store/data';
import { api, getMode, loadAll } from '../store/sync';
import { STORE_META } from '../store/keys';

type SignerKey = 'headmaster' | 'sarprasOfficer' | 'maintenanceCoordinator' | 'librarian' | 'bhpOfficer';

const SIGNERS: { key: SignerKey; label: string }[] = [
  { key: 'headmaster', label: 'Kepala Sekolah' },
  { key: 'sarprasOfficer', label: 'Penanggung Jawab Sarpras' },
  { key: 'maintenanceCoordinator', label: 'Koordinator Pemeliharaan' },
  { key: 'librarian', label: 'Kepala Perpustakaan' },
  { key: 'bhpOfficer', label: 'Pengelola BHP / Tata Usaha' },
];

function Section({ icon: Icon, title, desc, children }: { icon: any; title: string; desc?: string; children: React.ReactNode }) {
  return (
    <section className="bg-white dark:bg-slate-900 border border-emerald-100 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
      <div>
        <h2 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Icon className="w-4 h-4 text-emerald-600" /> {title}
        </h2>
        {desc && <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{desc}</p>}
      </div>
      {children}
    </section>
  );
}

function Notice({ kind, text }: { kind: 'ok' | 'err'; text: string }) {
  return (
    <div className={`flex items-start gap-2 p-3 rounded-xl text-sm border ${kind === 'ok' ? 'bg-green-50 border-green-200 text-green-800 dark:bg-green-950/40 dark:border-green-800 dark:text-green-200' : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200'}`}>
      {kind === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />}
      {text}
    </div>
  );
}

export default function SystemSettings() {
  const serverMode = getMode() === 'server';
  const [settings, setSettings] = useLocalStorage<SignatorySettings>('iq-signatory-settings', initialSignatorySettings);
  const [form, setForm] = useState<SignatorySettings>({ ...initialSignatorySettings, ...settings });
  const sdm = useSdmDirectory();
  const [saved, setSaved] = useState(false);
  const [info, setInfo] = useState<any>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [resetMode, setResetMode] = useState<'empty' | 'demo'>('empty');
  const [resetConfirm, setResetConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadInfo = async () => {
    if (!serverMode) return;
    try {
      setInfo(await api('/api/admin/info'));
    } catch (err: any) {
      setMsg({ kind: 'err', text: err.message });
    }
  };

  useEffect(() => {
    void loadInfo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    setSettings(form);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  const setSigner = (key: SignerKey, field: 'name' | 'niy' | 'title', value: string) =>
    setForm((f) => ({ ...f, [key]: { ...f[key], [field]: value } }));

  const downloadBackup = async () => {
    setMsg(null);
    try {
      let data: unknown;
      if (serverMode) {
        data = await api('/api/admin/backup');
      } else {
        const stores: Record<string, unknown> = {};
        for (const key of Object.keys(STORE_META)) {
          const raw = localStorage.getItem(key);
          if (raw) stores[key] = JSON.parse(raw);
        }
        data = { localBackup: true, stores };
      }
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `backup-sim-sarpras-${localIsoDate()}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      setMsg({ kind: 'ok', text: 'File backup berhasil diunduh. Simpan di flashdisk / Google Drive sekolah.' });
    } catch (err: any) {
      setMsg({ kind: 'err', text: err.message || 'Gagal membuat backup.' });
    }
  };

  const restoreBackup = async (file: File) => {
    setMsg(null);
    if (!window.confirm(`Pulihkan data dari "${file.name}"? Seluruh data saat ini akan DIGANTI dengan isi file backup.`)) return;
    setBusy(true);
    try {
      const parsed = JSON.parse(await file.text());
      if (serverMode) {
        if (parsed.localBackup) throw new Error('File ini adalah backup mode demo (lokal), bukan backup server.');
        await api('/api/admin/restore', { method: 'POST', json: parsed });
        await loadAll();
      } else {
        if (!parsed.stores) throw new Error('File backup tidak valid.');
        for (const [k, v] of Object.entries(parsed.stores)) {
          const value = (v as any)?.value !== undefined && (v as any)?.version !== undefined ? (v as any).value : v;
          if (k !== 'iq-users' || parsed.localBackup) localStorage.setItem(k, JSON.stringify(value));
        }
        window.location.reload();
        return;
      }
      setMsg({ kind: 'ok', text: 'Data berhasil dipulihkan dari file backup.' });
      void loadInfo();
    } catch (err: any) {
      setMsg({ kind: 'err', text: err.message || 'Gagal memulihkan backup.' });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const doReset = async () => {
    setMsg(null);
    setBusy(true);
    try {
      if (serverMode) {
        await api('/api/admin/reset', { method: 'POST', json: { mode: resetMode, confirm: resetConfirm } });
        await loadAll();
        setMsg({ kind: 'ok', text: resetMode === 'empty' ? 'Seluruh data contoh telah dikosongkan. Sistem siap diisi data asli sekolah.' : 'Data contoh telah dimuat ulang.' });
        void loadInfo();
      } else {
        for (const key of Object.keys(STORE_META)) if (key !== 'iq-users') localStorage.removeItem(key);
        if (resetMode === 'empty') {
          for (const key of Object.keys(STORE_META)) {
            if (key !== 'iq-users' && key !== 'iq-signatory-settings') localStorage.setItem(key, '[]');
          }
        }
        window.location.reload();
        return;
      }
      setResetConfirm('');
    } catch (err: any) {
      setMsg({ kind: 'err', text: err.message || 'Gagal mereset data.' });
    } finally {
      setBusy(false);
    }
  };

  const field = 'h-9 text-sm';

  return (
    <div className="space-y-6">
      <div className="page-hero">
        <h1 className="hero-title flex items-center gap-2.5">
          <Settings className="w-6 h-6 text-slate-400" />
          <span><span className="hero-accent">Pengaturan</span> Sistem</span>
        </h1>
        <p className="hero-desc">
          Identitas sekolah untuk kop laporan, pejabat penandatangan, serta backup, pemulihan, dan pengosongan data.
        </p>
      </div>

      {msg && <Notice kind={msg.kind} text={msg.text} />}

      <form onSubmit={saveSettings} className="space-y-6">
        <Section icon={School} title="Identitas Sekolah (Kop Surat & Laporan)" desc="Tampil di kop seluruh laporan PDF, Excel, dan lembar cetak.">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Nama Yayasan</label>
              <Input className={field} value={form.foundationName || ''} onChange={(e) => setForm({ ...form, foundationName: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Nama Sekolah</label>
              <Input className={field} value={form.schoolName || ''} onChange={(e) => setForm({ ...form, schoolName: e.target.value })} />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-xs font-semibold">Program Keahlian / NPSN / NSS</label>
              <Input className={field} value={form.schoolInfo || ''} onChange={(e) => setForm({ ...form, schoolInfo: e.target.value })} />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-xs font-semibold">Alamat Lengkap</label>
              <Input className={field} value={form.schoolAddress || ''} onChange={(e) => setForm({ ...form, schoolAddress: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Kontak (email / telepon / website)</label>
              <Input className={field} value={form.schoolContact || ''} onChange={(e) => setForm({ ...form, schoolContact: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Kota (untuk tempat & tanggal tanda tangan)</label>
              <Input className={field} value={form.city || ''} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </div>
          </div>
        </Section>

        <Section icon={PenLine} title="Pejabat Penandatangan Dokumen" desc="Nama, NIY/NIP, dan jabatan yang dicetak pada kolom tanda tangan laporan & berita acara.">
          <div className="space-y-3">
            {SIGNERS.map(({ key, label }) => (
              <div key={key} className="grid grid-cols-1 md:grid-cols-[180px_1fr_200px_1fr] gap-2 items-center p-3 rounded-xl bg-slate-50 dark:bg-slate-950/50 border border-slate-100 dark:border-slate-800">
                <div className="space-y-1">
                  <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300 block">{label}</span>
                  {sdm.length > 0 && (
                    <select
                      aria-label={`Ambil ${label} dari data pegawai SIM Pegawai`}
                      className="w-full h-7 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1 text-[11px] text-slate-600 dark:text-slate-300"
                      value=""
                      onChange={(e) => {
                        const p = sdm.find((x) => x.id === e.target.value);
                        if (!p) return;
                        setForm((f: any) => ({ ...f, [key]: { ...f[key], name: p.nama, niy: p.niy ? `NIY. ${p.niy}` : '', title: f[key]?.title || p.jabatan } }));
                      }}
                    >
                      <option value="">Ambil dari SIM Pegawai…</option>
                      {sdm.map((p) => <option key={p.id} value={p.id}>{p.nama} — {p.jabatan}</option>)}
                    </select>
                  )}
                </div>
                <Input className={field} placeholder="Nama lengkap & gelar" value={form[key]?.name || ''} onChange={(e) => setSigner(key, 'name', e.target.value)} />
                <Input className={field} placeholder="NIY / NIP" value={form[key]?.niy || ''} onChange={(e) => setSigner(key, 'niy', e.target.value)} />
                <Input className={field} placeholder="Jabatan di dokumen" value={form[key]?.title || ''} onChange={(e) => setSigner(key, 'title', e.target.value)} />
              </div>
            ))}
          </div>
          <div className="flex items-center justify-end gap-3">
            {saved && <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1"><CheckCircle2 className="w-4 h-4" /> Tersimpan</span>}
            <Button type="submit" className="bg-emerald-700 hover:bg-emerald-800 text-white">
              <Save className="w-4 h-4 mr-2" /> Simpan Pengaturan
            </Button>
          </div>
        </Section>
      </form>

      {serverMode && (
        <Section icon={Images} title="Penyimpanan Foto Barang" desc="Foto barang yang diunggah dari menu Inventaris disimpan di Google Drive akun sekolah, bukan di database.">
          <DrivePhotoPanel />
        </Section>
      )}

      <Section icon={Database} title="Backup & Pemulihan Data" desc={!serverMode ? 'Mode demo: data tersimpan di browser ini saja.' : info?.storage === 'postgres' ? 'Data tersimpan di database Supabase. Unduh backup manual minimal seminggu sekali dan simpan di tempat terpisah (flashdisk / Google Drive sekolah).' : 'Server membuat backup otomatis setiap hari (30 hari terakhir disimpan). Unduh backup manual secara berkala dan simpan di tempat terpisah.'}>
        <div className="flex flex-wrap gap-3">
          <Button onClick={downloadBackup} className="bg-emerald-700 hover:bg-emerald-800 text-white">
            <Download className="w-4 h-4 mr-2" /> Unduh Backup Sekarang
          </Button>
          <Button variant="outline" disabled={busy} onClick={() => fileRef.current?.click()}>
            <Upload className="w-4 h-4 mr-2" /> Pulihkan dari File Backup…
          </Button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => e.target.files?.[0] && restoreBackup(e.target.files[0])} />
        </div>
        {info && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/50 border border-slate-100 dark:border-slate-800 space-y-1">
              <p className="font-bold flex items-center gap-1.5"><HardDrive className="w-3.5 h-3.5" /> Lokasi data</p>
              <code className="block break-all text-slate-600 dark:text-slate-400">{info.dataDir}</code>
              <p className="text-slate-500">Dibuat: {new Date(info.createdAt).toLocaleString('id-ID')} • {info.users} akun • {info.logs} log</p>
            </div>
            {info.storage !== 'postgres' && <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/50 border border-slate-100 dark:border-slate-800">
              <p className="font-bold mb-1">Backup otomatis di server ({info.backups.length})</p>
              <ul className="max-h-28 overflow-y-auto space-y-0.5 text-slate-600 dark:text-slate-400">
                {info.backups.length === 0 && <li>Belum ada.</li>}
                {info.backups.map((b: any) => (
                  <li key={b.name} className="flex justify-between gap-2"><span className="font-mono">{b.name}</span><span>{(b.size / 1024).toFixed(0)} KB</span></li>
                ))}
              </ul>
            </div>}
          </div>
        )}
      </Section>

      <Section icon={RotateCcw} title="Kosongkan / Reset Data" desc="Aplikasi berisi data contoh saat pertama dipasang. Kosongkan sebelum mulai menginput data asli sekolah. Akun pengguna dan pengaturan di atas tetap dipertahankan.">
        <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/60 dark:bg-rose-950/20 space-y-3">
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="radio" checked={resetMode === 'empty'} onChange={() => setResetMode('empty')} />
              Kosongkan seluruh data (mulai dari nol)
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="radio" checked={resetMode === 'demo'} onChange={() => setResetMode('demo')} />
              Isi ulang dengan data contoh (untuk pelatihan)
            </label>
          </div>
          <p className="text-xs text-rose-800 dark:text-rose-200">
            Tindakan ini mengganti seluruh data inventaris, BHP, perpustakaan, peminjaman, pemeliharaan, stok opname, pengadaan, dan penghapusan.
            {serverMode && info?.storage !== 'postgres' && ' Salinan data sebelum reset otomatis disimpan di folder backup server.'}{serverMode && info?.storage === 'postgres' && ' Unduh backup terlebih dahulu sebelum mereset.'} Ketik <strong>HAPUS</strong> untuk konfirmasi.
          </p>
          <div className="flex flex-wrap gap-2">
            <Input className="h-9 max-w-[200px]" value={resetConfirm} onChange={(e) => setResetConfirm(e.target.value)} placeholder="Ketik HAPUS" />
            <Button disabled={resetConfirm !== 'HAPUS' || busy} onClick={doReset} className="bg-rose-600 hover:bg-rose-700 text-white">
              {busy ? 'Memproses…' : 'Jalankan Reset'}
            </Button>
          </div>
        </div>
      </Section>
    </div>
  );
}
