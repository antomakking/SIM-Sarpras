/**
 * Utilitas perbandingan & penggabungan koleksi ber-`id`.
 * Dipakai server (untuk log aktivitas) dan klien (untuk menggabungkan
 * perubahan dua pengguna yang menyunting data yang sama secara bersamaan).
 */

type Rec = Record<string, unknown> & { id?: unknown };

const isIdArray = (v: unknown): v is Rec[] =>
  Array.isArray(v) && v.every((x) => x && typeof x === 'object' && 'id' in (x as object));

const stable = (v: unknown) => JSON.stringify(v);

export interface CollectionDiff {
  added: Rec[];
  removed: Rec[];
  updated: { before: Rec; after: Rec }[];
}

export function diffCollections(before: unknown, after: unknown): CollectionDiff | null {
  if (!isIdArray(before) || !isIdArray(after)) return null;
  const beforeMap = new Map(before.map((x) => [String(x.id), x]));
  const afterMap = new Map(after.map((x) => [String(x.id), x]));
  const diff: CollectionDiff = { added: [], removed: [], updated: [] };
  for (const [id, item] of afterMap) {
    const prev = beforeMap.get(id);
    if (!prev) diff.added.push(item);
    else if (stable(prev) !== stable(item)) diff.updated.push({ before: prev, after: item });
  }
  for (const [id, item] of beforeMap) if (!afterMap.has(id)) diff.removed.push(item);
  return diff;
}

/**
 * Terapkan perubahan lokal (base → local) ke versi terbaru di server.
 * Item yang diubah dua pihak: versi lokal menang (pengguna ini menyimpan terakhir).
 * Untuk data bukan koleksi ber-id, versi lokal menang seluruhnya.
 */
export function rebaseChanges(base: unknown, local: unknown, server: unknown): unknown {
  const diff = diffCollections(base, local);
  if (!diff || !isIdArray(server)) return local;
  const removed = new Set(diff.removed.map((x) => String(x.id)));
  const updated = new Map(diff.updated.map((u) => [String(u.after.id), u.after]));
  const result: Rec[] = server
    .filter((x) => !removed.has(String(x.id)))
    .map((x) => updated.get(String(x.id)) ?? x);
  const existing = new Set(result.map((x) => String(x.id)));
  // Item baru diletakkan sesuai posisinya di versi lokal (umumnya di awal daftar).
  const newOnes = diff.added.filter((x) => !existing.has(String(x.id)));
  if (newOnes.length) {
    const localIds = (local as Rec[]).map((x) => String(x.id));
    const firstNewIndex = localIds.indexOf(String(newOnes[0].id));
    if (firstNewIndex <= 0) result.unshift(...newOnes);
    else result.push(...newOnes);
  }
  return result;
}

/** Nama ringkas sebuah item untuk ditampilkan di log aktivitas. */
export function itemLabel(item: Rec): string {
  const pick = (k: string) => (typeof item[k] === 'string' && item[k] ? String(item[k]) : '');
  const name = pick('name') || pick('title') || pick('assetName') || pick('itemName') || pick('purpose');
  const code =
    pick('assetCode') || pick('itemCode') || pick('bookCode') || pick('ticketNumber') ||
    pick('sessionCode') || pick('code') || pick('loanCode') || pick('email');
  if (name && code) return `${name} (${code})`;
  return name || code || String(item.id ?? '-');
}
