import '@fontsource/amiri/arabic-400.css';
import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, LogIn, AlertCircle, CheckCircle2, Boxes, Workflow, FileBarChart } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Input } from '../components/ui/input';
import { Button } from '../components/ui/button';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { defaultCurrentUser } from '../store/data';
import { login, logout } from '../store/auth';
import { getMode } from '../store/sync';

/** Dalil tentang amanah & menjaga harta lembaga; berganti setiap 3 detik. */
const DALIL: { ar: string; pre: string; hl: string; post: string; src: string }[] = [
  {
    ar: 'إِنَّ اللَّهَ يَأْمُرُكُمْ أَن تُؤَدُّوا الْأَمَانَاتِ إِلَىٰ أَهْلِهَا',
    pre: '“Sesungguhnya Allah menyuruh kamu menyampaikan ', hl: 'amanat', post: ' kepada yang berhak menerimanya …”',
    src: 'QS. An-Nisa: 58',
  },
  {
    ar: 'إِنَّ اللَّهَ كَرِهَ لَكُمْ ثَلَاثًا: قِيلَ وَقَالَ، وَإِضَاعَةَ الْمَالِ، وَكَثْرَةَ السُّؤَالِ',
    pre: '“Sesungguhnya Allah membenci tiga hal pada kalian: desas-desus (katanya dan katanya), ', hl: 'menyia-nyiakan harta', post: ', dan banyak bertanya (yang tidak bermanfaat).”',
    src: 'HR. Bukhari no. 1477 dan Muslim no. 593',
  },
  {
    ar: 'عَلَى الْيَدِ مَا أَخَذَتْ حَتَّى تُؤَدِّيَهُ',
    pre: '“Tangan (yang mengambil/meminjam) ', hl: 'bertanggung jawab', post: ' atas apa yang diambilnya sampai ia mengembalikannya.”',
    src: 'HR. Abu Dawud no. 3561, Tirmidzi no. 1266, Ibnu Majah no. 2400; dinilai shahih oleh Al-Hakim dan disepakati Adz-Dzahabi',
  },
  {
    ar: 'وَمَن يَغْلُلْ يَأْتِ بِمَا غَلَّ يَوْمَ الْقِيَامَةِ',
    pre: '“… Barangsiapa yang ', hl: 'berkhianat', post: ' (dalam urusan harta amanah/ghulul), maka pada hari kiamat ia akan datang membawa apa yang dikhianatkannya itu …”',
    src: 'QS. Ali ‘Imran: 161',
  },
  {
    ar: 'وَالَّذِينَ هُمْ لِأَمَانَاتِهِمْ وَعَهْدِهِمْ رَاعُونَ',
    pre: '“Dan orang-orang yang ', hl: 'memelihara amanat-amanat', post: ' (yang dipikulnya) dan janjinya.”',
    src: 'QS. Al-Mu’minun: 8',
  },
];

function Hadith({ compact = false }: { compact?: boolean }) {
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const t = window.setInterval(() => setIdx((i) => (i + 1) % DALIL.length), 3000);
    return () => window.clearInterval(t);
  }, [paused]);

  return (
    <div onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      {/* Semua dalil ditumpuk di sel grid yang sama agar tinggi panel tetap (tidak melompat saat berganti) */}
      <div className="grid" aria-live="polite">
        {DALIL.map((d, i) => (
          <figure
            key={d.src}
            aria-hidden={i !== idx}
            className={`[grid-area:1/1] transition-opacity duration-700 motion-reduce:transition-none ${i === idx ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
          >
            <p lang="ar" dir="rtl" className={`font-['Amiri',serif] text-[#ccd9e6] leading-loose ${compact ? 'text-xl mb-1' : 'text-3xl mb-3'}`}>
              {d.ar}
            </p>
            <blockquote className={compact ? 'text-[15px] font-semibold leading-snug text-white' : 'text-2xl font-semibold leading-snug'}>
              {d.pre}<span className="text-[#ccd9e6]">{d.hl}</span>{d.post}
            </blockquote>
            <figcaption className={`mt-3 text-[#a9bdd2] ${compact ? 'text-[11px]' : 'text-xs'}`}>— {d.src}</figcaption>
          </figure>
        ))}
      </div>
      <div className={`flex gap-1.5 ${compact ? 'mt-3' : 'mt-5'}`}>
        {DALIL.map((d, i) => (
          <button
            key={d.src}
            type="button"
            aria-label={`Tampilkan dalil ${i + 1}: ${d.src}`}
            onClick={() => setIdx(i)}
            className={`h-1.5 rounded-full transition-all ${i === idx ? 'w-6 bg-[#ccd9e6]' : 'w-1.5 bg-white/30 hover:bg-white/50'}`}
          />
        ))}
      </div>
    </div>
  );
}

export default function Login() {
  const [currentUser] = useLocalStorage<any>('iq-current-user', defaultCurrentUser);
  const [isAuthenticated] = useLocalStorage<boolean>('iq-auth-logged-in', false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const navigate = useNavigate();
  const isDemoMode = getMode() === 'local';

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      setSuccessMessage(`Selamat datang, ${user.name}! Mengalihkan ke beranda...`);
      setTimeout(() => navigate('/', { replace: true }), 400);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Gagal login. Periksa koneksi ke server sekolah.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-white font-sans">
      {/* Panel kiri: identitas & dalil (sama dengan SIM Pegawai) */}
      <div className="hidden lg:flex flex-col justify-between bg-[#2a394a] text-white p-12">
        <div className="flex items-center gap-3">
          <img src="/logo.png" alt="" className="w-11 h-11 rounded-xl bg-white/90 p-1 object-contain" onError={(e) => (e.currentTarget.style.display = 'none')} />
          <div>
            <div className="font-bold">SMK IT Ibnul Qayyim Makassar</div>
            <div className="text-xs text-[#ccd9e6]">Sistem Informasi Sarana & Prasarana — Aset Sekolah</div>
          </div>
        </div>
        <div>
          <Hadith />
          <div className="mt-8 space-y-4 text-sm text-[#e6edf4]">
            <p className="flex gap-3"><Boxes className="w-5 h-5 shrink-0 text-[#a9bdd2]" /> Buku inventaris, label QR per unit, KIR ruangan, dan stok bahan habis pakai.</p>
            <p className="flex gap-3"><Workflow className="w-5 h-5 shrink-0 text-[#a9bdd2]" /> Pengadaan, peminjaman, pemeliharaan, hingga penghapusan aset dengan persetujuan berjenjang.</p>
            <p className="flex gap-3"><FileBarChart className="w-5 h-5 shrink-0 text-[#a9bdd2]" /> Stok opname dan laporan resmi siap cetak, setiap perubahan tercatat atas nama penggunanya.</p>
          </div>
        </div>
        <p className="text-xs text-[#a9bdd2]">Terhubung dengan semua SIM SMK — satu akun untuk semua aplikasi.</p>
      </div>

      {/* Panel kanan: formulir masuk */}
      <div className="flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-4">
          {/* Di HP panel kiri tersembunyi: tampilkan identitas & dalil secara ringkas */}
          <div className="lg:hidden rounded-2xl bg-[#2a394a] text-white p-5 space-y-4">
            <div className="flex items-center gap-3">
              <img src="/logo.png" alt="" className="w-10 h-10 rounded-xl bg-white/90 p-1 object-contain" onError={(e) => (e.currentTarget.style.display = 'none')} />
              <div>
                <div className="font-bold text-sm">SMK IT Ibnul Qayyim Makassar</div>
                <div className="text-[11px] text-[#ccd9e6]">SIM Sarpras — Sarana & Prasarana</div>
              </div>
            </div>
            <Hadith compact />
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              {/* Logo sekolah (di HP sudah tampil pada kartu identitas di atas) */}
              <img src="/logo.png" alt="Logo SMK IT Ibnul Qayyim" className="hidden lg:block h-20 w-auto object-contain mb-5" onError={(e) => (e.currentTarget.style.display = 'none')} />
              <h2 className="text-2xl font-bold text-slate-900">Assalamu&rsquo;alaikum</h2>
              <p className="text-sm text-slate-500 mt-1">Gunakan akun IQIS Anda untuk masuk</p>
            </div>

            {isAuthenticated && currentUser && (
              <div className="p-3 rounded-lg border border-[#ccd9e6] bg-[#f3f6fa] text-xs text-slate-700 space-y-2">
                <p>Sesi aktif: <strong className="text-slate-900">{currentUser.name}</strong> ({currentUser.role})</p>
                <div className="flex gap-2">
                  <Button type="button" size="sm" className="h-8 flex-1" onClick={() => navigate('/')}>Lanjut ke Beranda</Button>
                  <Button type="button" size="sm" variant="outline" className="h-8" onClick={async () => { await logout(); setSuccessMessage(null); setErrorMessage(null); }}>Ganti Akun</Button>
                </div>
              </div>
            )}

            {isDemoMode && (
              <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-[11px] leading-relaxed text-amber-900">
                <strong>Mode Demo (tanpa server).</strong> Data hanya tersimpan di browser ini. Akun contoh: <code>admin@smkit.sch.id</code> / <code>password123</code>.
              </div>
            )}

            {errorMessage && (
              <div className="flex items-start gap-2 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" /> <span>{errorMessage}</span>
              </div>
            )}
            {successMessage && (
              <div className="flex items-start gap-2 text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> <span>{successMessage}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="login-email" className="text-sm font-medium text-slate-700">Email</label>
              <Input
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@iqis.sch.id"
                autoComplete="username"
                autoFocus
                required
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="login-password" className="text-sm font-medium text-slate-700">Kata sandi</label>
              <div className="relative">
                <Input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className="pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <Button type="submit" disabled={submitting} className="w-full h-10 bg-[#384b60] hover:bg-[#2a394a] text-white">
              <LogIn className="w-4 h-4 mr-2" /> {submitting ? 'Memeriksa akun…' : 'Masuk'}
            </Button>
            <p className="text-xs text-slate-400 text-center">Lupa kata sandi? Hubungi Admin untuk mengatur ulang.</p>
          </form>
        </div>
      </div>
    </div>
  );
}
