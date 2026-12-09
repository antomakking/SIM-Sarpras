import React, { useState } from 'react';
import { KeyRound, X, CheckCircle2, AlertCircle } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { changePassword } from '../store/auth';
import { getMode } from '../store/sync';

export default function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const serverMode = getMode() === 'server';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 8) return setError('Kata sandi baru minimal 8 karakter.');
    if (newPassword !== confirm) return setError('Konfirmasi kata sandi tidak sama.');
    setBusy(true);
    try {
      await changePassword(oldPassword, newPassword);
      setDone(true);
    } catch (err: any) {
      setError(err?.message || 'Gagal mengganti kata sandi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950/60 backdrop-blur-sm flex items-center-safe justify-center p-4 overflow-y-auto" onClick={onClose}>
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800">
          <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-emerald-600" /> Ganti Kata Sandi
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
        </div>
        {!serverMode ? (
          <div className="p-5 text-sm text-slate-600 dark:text-slate-300">
            Ganti kata sandi hanya tersedia saat aplikasi berjalan dengan server sekolah (<code>npm start</code>).
          </div>
        ) : done ? (
          <div className="p-6 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Kata sandi berhasil diganti.</p>
            <Button onClick={onClose} className="bg-emerald-700 hover:bg-emerald-800 text-white">Tutup</Button>
          </div>
        ) : (
          <form onSubmit={submit} className="p-5 space-y-4">
            {error && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs border border-rose-200 dark:border-rose-900">
                <AlertCircle className="w-4 h-4 shrink-0" /> {error}
              </div>
            )}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Kata sandi saat ini</label>
              <Input type="password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} autoComplete="current-password" required />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Kata sandi baru (min. 8 karakter)</label>
              <Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" required />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Ulangi kata sandi baru</label>
              <Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={onClose}>Batal</Button>
              <Button type="submit" disabled={busy} className="bg-emerald-700 hover:bg-emerald-800 text-white">
                {busy ? 'Menyimpan…' : 'Simpan Kata Sandi'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
