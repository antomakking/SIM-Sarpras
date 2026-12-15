import { useEffect, useState } from 'react';
import { ArrowRight, FilePenLine, Loader2, PlusCircle, UserRound, X } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { api, getMode } from '../store/sync';
import type { EditEntry } from '../store/editHistory';

interface Props {
  storeKey: 'iq-assets' | 'iq-consumables';
  item: { id: string; name?: string; assetCode?: string; itemCode?: string } | null;
  onClose: () => void;
}

/** Waktu lengkap dalam WITA, mis. "Senin, 15 Des 2026 · 08.12.45 WITA". */
export function fmtWita(iso: string) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const date = d.toLocaleDateString('id-ID', { timeZone: 'Asia/Makassar', weekday: 'long', day: '2-digit', month: 'short', year: 'numeric' });
  const time = d.toLocaleTimeString('id-ID', { timeZone: 'Asia/Makassar', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  return `${date} · ${time} WITA`;
}

/** Riwayat pengeditan satu barang: kapan, siapa, dan kolom apa berubah (nilai lama → baru). */
export default function EditHistoryModal({ storeKey, item, onClose }: Props) {
  const [state, setState] = useState<{ loading: boolean; error?: string; entries: EditEntry[]; createdBy: { by: string; at: string } | null }>({
    loading: true,
    entries: [],
    createdBy: null,
  });

  useEffect(() => {
    if (!item) return;
    if (getMode() !== 'server') {
      setState({ loading: false, entries: [], createdBy: null, error: 'Riwayat pengeditan hanya tercatat saat aplikasi terhubung ke server.' });
      return;
    }
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: undefined }));
    api<{ entries: EditEntry[]; createdBy: { by: string; at: string } | null }>(
      `/api/edit-history?key=${encodeURIComponent(storeKey)}&itemId=${encodeURIComponent(item.id)}`,
    )
      .then((r) => alive && setState({ loading: false, entries: r.entries || [], createdBy: r.createdBy }))
      .catch((e) => alive && setState({ loading: false, entries: [], createdBy: null, error: e?.message || 'Riwayat gagal dimuat.' }));
    return () => {
      alive = false;
    };
  }, [storeKey, item?.id]);

  if (!item) return null;
  const code = item.assetCode || item.itemCode;
  const edits = state.entries.filter((e) => e.action === 'Ubah');
  const created = state.entries.find((e) => e.action === 'Tambah');

  return (
    <div className="fixed inset-0 z-50 flex items-center-safe justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200 overflow-y-auto" onClick={onClose}>
      <Card className="w-full max-w-2xl shadow-2xl animate-in zoom-in-95 duration-200 border border-slate-200 dark:border-slate-800" onClick={(e) => e.stopPropagation()}>
        <CardHeader className="flex flex-row items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <FilePenLine className="h-5 w-5 text-blue-600" />
              Riwayat Pengeditan
            </CardTitle>
            <p className="text-xs text-slate-500 mt-1">
              {item.name}
              {code ? ` · ${code}` : ''}
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300" aria-label="Tutup">
            <X className="h-5 w-5" />
          </button>
        </CardHeader>
        <CardContent className="pt-4">
          <div className="max-h-[65vh] overflow-y-auto pr-1 space-y-3">
            {state.loading && (
              <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" /> Memuat riwayat…
              </div>
            )}
            {!state.loading && state.error && <div className="text-center py-8 text-sm text-slate-500">{state.error}</div>}

            {!state.loading && !state.error && (
              <>
                {edits.length === 0 && (
                  <div className="text-center py-6 text-sm text-slate-500">
                    Belum ada pengeditan tercatat untuk barang ini.
                    <p className="text-xs text-slate-400 mt-1">Riwayat mulai tercatat sejak fitur ini aktif; pengeditan sebelumnya tidak terekam.</p>
                  </div>
                )}

                {edits.map((e) => (
                  <div key={e.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
                        <UserRound className="w-3.5 h-3.5 text-slate-400" /> {e.by}
                        <span className="font-normal text-slate-500">({e.role})</span>
                      </span>
                      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">{fmtWita(e.at)}</span>
                    </div>
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-left text-[11px] text-slate-400">
                          <th className="px-3 pt-2 pb-1 font-medium w-[34%]">Yang diubah</th>
                          <th className="px-3 pt-2 pb-1 font-medium">Sebelum</th>
                          <th className="w-4" />
                          <th className="px-3 pt-2 pb-1 font-medium">Sesudah</th>
                        </tr>
                      </thead>
                      <tbody>
                        {e.changes.map((c, i) => (
                          <tr key={i} className="border-t border-slate-100 dark:border-slate-800 align-top">
                            <td className="px-3 py-1.5 font-semibold text-slate-700 dark:text-slate-200">{c.label}</td>
                            <td className="px-3 py-1.5 text-rose-700 dark:text-rose-400 break-words">{c.from}</td>
                            <td className="py-1.5 text-slate-300"><ArrowRight className="w-3 h-3 mt-0.5" /></td>
                            <td className="px-3 py-1.5 text-emerald-700 dark:text-emerald-400 break-words">{c.to}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}

                {(created || state.createdBy) && (
                  <div className="flex items-center gap-2 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 px-3 py-2 text-xs text-slate-600 dark:text-slate-300">
                    <PlusCircle className="w-3.5 h-3.5 text-emerald-600" />
                    Diinput pertama kali oleh <b>{created?.by || state.createdBy?.by}</b>
                    <span className="text-slate-400">· {fmtWita(created?.at || state.createdBy!.at)}</span>
                  </div>
                )}
              </>
            )}
          </div>
          <div className="pt-4 mt-3 flex justify-end border-t border-slate-100 dark:border-slate-800">
            <Button variant="outline" size="sm" onClick={onClose}>Tutup</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
