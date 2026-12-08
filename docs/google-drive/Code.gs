/**
 * Penyimpanan Foto Barang SIM Sarpras — SMK IT Ibnul Qayyim Makassar
 *
 * Dipasang di akun Google sekolah (mis. smkit@iqis.sch.id). Foto disimpan di folder
 * "Foto Aset SIM Sarpras", satu subfolder per kode aset (mis. INV-MJ-002).
 *
 * Pemasangan:
 *  1. script.google.com → Proyek baru → tempel seluruh isi file ini → Simpan.
 *  2. Pilih fungsi `setup` → Jalankan → izinkan akses Drive.
 *     Buka "Log eksekusi": salin TOKEN dan tautan folder.
 *  3. Terapkan → Deployment baru → Jenis: Aplikasi web
 *     - Jalankan sebagai: Saya (akun sekolah)
 *     - Yang memiliki akses: Siapa saja
 *     Salin URL Aplikasi web (berakhiran /exec).
 *  4. Di Vercel: DRIVE_UPLOAD_URL = URL /exec, DRIVE_UPLOAD_TOKEN = TOKEN → Redeploy.
 *
 * Keamanan: setiap permintaan wajib membawa TOKEN. Skrip hanya membaca/menghapus
 * file yang dibuatnya sendiri (bertanda SIM-SARPRAS), bukan file Drive lainnya.
 */

var MARK = 'SIM-SARPRAS';
var ROOT_NAME = 'Foto Aset SIM Sarpras';

function props_() { return PropertiesService.getScriptProperties(); }

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function rootFolder_() {
  var id = props_().getProperty('FOLDER_ID');
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) { /* folder terhapus: buat ulang */ }
  }
  var folder = DriveApp.createFolder(ROOT_NAME);
  props_().setProperty('FOLDER_ID', folder.getId());
  return folder;
}

function subFolder_(name) {
  var root = rootFolder_();
  var it = root.getFoldersByName(name);
  return it.hasNext() ? it.next() : root.createFolder(name);
}

function ownFile_(id) {
  var file = DriveApp.getFileById(id);
  if (String(file.getDescription() || '').indexOf(MARK) !== 0) throw new Error('Bukan file SIM Sarpras');
  return file;
}

function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);
    var token = props_().getProperty('TOKEN');
    if (!token || body.token !== token) return json_({ ok: false, error: 'Token tidak valid' });

    if (body.action === 'ping') {
      var root = rootFolder_();
      return json_({ ok: true, folderId: root.getId(), folderUrl: root.getUrl(), folderName: root.getName() });
    }
    if (body.action === 'upload') {
      var blob = Utilities.newBlob(Utilities.base64Decode(body.data), body.mime || 'image/jpeg', body.name || 'foto.jpg');
      var file = subFolder_(String(body.folder || 'Lainnya')).createFile(blob);
      file.setDescription(MARK + ' | ' + (body.description || ''));
      return json_({ ok: true, id: file.getId(), url: file.getUrl() });
    }
    if (body.action === 'get') {
      var b = ownFile_(body.id).getBlob();
      return json_({ ok: true, mime: b.getContentType(), data: Utilities.base64Encode(b.getBytes()) });
    }
    if (body.action === 'trash') {
      ownFile_(body.id).setTrashed(true);
      return json_({ ok: true });
    }
    return json_({ ok: false, error: 'Aksi tidak dikenal' });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function doGet() {
  return json_({ ok: true, app: 'SIM Sarpras - Penyimpanan Foto' });
}

/** Jalankan sekali dari editor: membuat folder dan TOKEN rahasia. */
function setup() {
  var root = rootFolder_();
  if (!props_().getProperty('TOKEN')) {
    props_().setProperty('TOKEN', Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''));
  }
  Logger.log('TOKEN  : ' + props_().getProperty('TOKEN'));
  Logger.log('Folder : ' + root.getUrl());
}

/** Bila TOKEN bocor: jalankan ini, lalu perbarui DRIVE_UPLOAD_TOKEN di Vercel. */
function gantiToken() {
  props_().deleteProperty('TOKEN');
  setup();
}
