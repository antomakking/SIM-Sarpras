import React, { useState, useSyncExternalStore } from 'react';
import { NavLink, Outlet, useNavigate, Navigate, useLocation } from 'react-router-dom';
import { LayoutDashboard, Box, Warehouse, QrCode, ClipboardList, Menu, X, LogOut, Search, Sun, Moon, CalendarClock, History, Users, Bell, AlertTriangle, CheckCircle, Wrench, BookOpen, ClipboardCheck, ShoppingCart, Trash2, Settings, KeyRound, CloudOff, Loader2, Cloud, AlertOctagon, FileBarChart, ShieldCheck, MessageSquarePlus, SprayCan } from 'lucide-react';
import { cn } from '../lib/utils';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { useTheme } from '../components/ThemeProvider';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { initialAssets, initialConsumables, initialRooms, defaultCurrentUser, initialMaintenanceRecords, initialBooks, initialStockOpnames, initialLoans, initialBookLoans, initialBookings } from '../store/data';
import { initialProcurements, initialDisposals } from '../store/lifecycleData';
import { logout } from '../store/auth';
import { getMode, getStatus, subscribeStatus } from '../store/sync';
import { canAccessRoute, can, normalizeRole, ROLE } from '../store/permissions';
import { setValueMask } from '../lib/assetUtils';
import { buildNotifications } from '../lib/notifications';
import { isPriceMissing } from '../lib/assetUtils';
import ChangePasswordModal from '../components/ChangePasswordModal';

type SidebarLink = { name: string; to: string; icon: React.ComponentType<{ className?: string }> };

const sidebarGroups: { label: string; links: SidebarLink[] }[] = [
  { label: 'Utama', links: [{ name: 'Beranda', to: '/', icon: LayoutDashboard }] },
  {
    label: 'Siklus Aset',
    links: [
      { name: 'Pengadaan', to: '/procurement', icon: ShoppingCart },
      { name: 'Inventaris Sarpras', to: '/inventory', icon: Box },
      { name: 'Bahan Habis Pakai', to: '/consumables', icon: ClipboardList },
      { name: 'Perpustakaan', to: '/books', icon: BookOpen },
      { name: 'Pemeliharaan', to: '/maintenance', icon: Wrench },
      { name: 'Stok Opname', to: '/stock-opname', icon: ClipboardCheck },
      { name: 'Penghapusan Aset', to: '/disposals', icon: Trash2 },
    ],
  },
  {
    label: 'Layanan',
    links: [
      { name: 'Fasilitas dan Ruangan', to: '/facilities', icon: Warehouse },
      { name: 'Kebersihan', to: '/kebersihan', icon: SprayCan },
      { name: 'Peminjaman', to: '/loans', icon: CalendarClock },
      { name: 'Pindai QR / Barcode', to: '/scanner', icon: QrCode },
      { name: 'Masukan & Usulan', to: '/feedback', icon: MessageSquarePlus },
    ],
  },
  {
    label: 'Administrasi',
    links: [
      { name: 'Laporan', to: '/reports', icon: FileBarChart },
      { name: 'Verifikasi Input Data', to: '/reviews', icon: ShieldCheck },
      { name: 'Log Aktivitas', to: '/activity-log', icon: History },
      { name: 'Kelola Pengguna', to: '/users', icon: Users },
      { name: 'Pengaturan Sistem', to: '/settings', icon: Settings },
    ],
  },
];

function SyncIndicator() {
  const { status, lastError } = useSyncExternalStore(subscribeStatus, getStatus);
  if (getMode() === 'local') {
    return (
      <span title="Data hanya tersimpan di browser ini" className="hidden lg:inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800">
        <CloudOff className="w-3.5 h-3.5" /> Mode Demo (lokal)
      </span>
    );
  }
  const map = {
    idle: { icon: Cloud, text: 'Tersimpan', cls: 'bg-green-50 text-green-700 border-green-200 dark:bg-green-950/40 dark:text-green-300 dark:border-green-800' },
    saving: { icon: Loader2, text: 'Menyimpan…', cls: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800' },
    offline: { icon: CloudOff, text: 'Offline', cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800' },
    error: { icon: AlertOctagon, text: 'Gagal simpan', cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800' },
  }[status];
  const Icon = map.icon;
  return (
    <span title={lastError || 'Semua perubahan tersimpan di server sekolah'} className={cn('inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border', map.cls)}>
      <Icon className={cn('w-3.5 h-3.5', status === 'saving' && 'animate-spin')} /> {map.text}
    </span>
  );
}

function SyncErrorBanner() {
  const { status, lastError } = useSyncExternalStore(subscribeStatus, getStatus);
  if (status !== 'error' && status !== 'offline') return null;
  return (
    <div className={cn('mb-4 rounded-xl border px-4 py-2.5 text-xs flex items-center gap-2', status === 'error' ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200' : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100')}>
      <AlertTriangle className="w-4 h-4 shrink-0" />
      <span>{lastError}</span>
    </div>
  );
}

export default function MainLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, setTheme } = useTheme();
  
  const [assets] = useLocalStorage<any[]>('iq-assets', initialAssets);
  const [consumables] = useLocalStorage<any[]>('iq-consumables', initialConsumables);
  const [rooms] = useLocalStorage<any[]>('iq-rooms', initialRooms);
  const [currentUser] = useLocalStorage<any>('iq-current-user', defaultCurrentUser);
  const [isAuthenticated] = useLocalStorage<boolean>('iq-auth-logged-in', false);
  const [maintenances] = useLocalStorage<any[]>('iq-maintenances', initialMaintenanceRecords);
  const [books] = useLocalStorage<any[]>('iq-books', initialBooks);
  const [stockOpnames] = useLocalStorage<any[]>('iq-stock-opnames', initialStockOpnames);
  const [loans] = useLocalStorage<any[]>('iq-loans', initialLoans);
  const [bookLoans] = useLocalStorage<any[]>('iq-book-loans', initialBookLoans);
  const [bookings] = useLocalStorage<any[]>('iq-bookings', initialBookings);
  const [procurements] = useLocalStorage<any[]>('iq-procurements', initialProcurements);
  const [disposals] = useLocalStorage<any[]>('iq-disposals', initialDisposals);
  const [reviews] = useLocalStorage<any[]>('iq-reviews', []);
  const [feedback] = useLocalStorage<any[]>('iq-feedback', []);
  const pendingReviews = (reviews || []).filter((r) => r.status === 'PERLU_DIPERIKSA').length;

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  // Akun tanpa hak melihat nilai (petugas pencatat aset) tidak menampilkan nominal rupiah.
  setValueMask(!!currentUser && !can(currentUser?.role, 'assets.viewValue'));
  const visibleGroups = sidebarGroups
    .map((g) => ({ ...g, links: g.links.filter((l) => canAccessRoute(currentUser?.role, l.to)) }))
    .filter((g) => g.links.length);

  const priceMissingCount = React.useMemo(() => (can(currentUser?.role, 'assets.price') ? assets.filter(isPriceMissing).length : 0), [assets, currentUser?.role]);

  const notifications = React.useMemo(
    () =>
      buildNotifications({
        assets, consumables, loans, bookLoans, maintenances, bookings, procurements, disposals,
        role: currentUser?.role,
        reviews,
        feedback,
      }),
    [assets, consumables, loans, bookLoans, maintenances, bookings, procurements, disposals, reviews, feedback, currentUser?.role],
  );

  const searchResults = React.useMemo(() => {
    if (!searchQuery.trim()) return [];
    const query = searchQuery.toLowerCase();
    const results: any[] = [];
    assets.forEach((a: any) => {
      if (a.name?.toLowerCase().includes(query) || (a.assetCode && a.assetCode.toLowerCase().includes(query))) {
        results.push({ id: a.id, title: a.name, subtitle: a.assetCode || a.category, type: 'Inventaris', link: '/inventory' });
      }
    });
    consumables.forEach((c: any) => {
      if (c.name?.toLowerCase().includes(query) || (c.itemCode && c.itemCode.toLowerCase().includes(query))) {
        results.push({ id: c.id, title: c.name, subtitle: c.itemCode || c.category, type: 'BHP', link: '/consumables' });
      }
    });
    rooms.forEach((r: any) => {
      if (r.name?.toLowerCase().includes(query)) {
        results.push({ id: r.id, title: r.name, subtitle: 'Fasilitas dan Ruangan', type: 'Fasilitas', link: '/facilities' });
      }
    });
    books.forEach((b: any) => {
      if (b.title?.toLowerCase().includes(query) || (b.bookCode && b.bookCode.toLowerCase().includes(query)) || (b.author && b.author.toLowerCase().includes(query))) {
        results.push({ id: b.id, title: b.title, subtitle: `${b.bookCode} • ${b.author}`, type: 'Buku', link: '/books' });
      }
    });
    maintenances.forEach((m: any) => {
      if (m.title?.toLowerCase().includes(query) || m.ticketNumber?.toLowerCase().includes(query)) {
        results.push({ id: m.id, title: m.title, subtitle: `${m.ticketNumber} • ${m.assetName}`, type: 'Pemeliharaan', link: '/maintenance' });
      }
    });
    stockOpnames.forEach((so: any) => {
      if (so.title?.toLowerCase().includes(query) || so.sessionCode?.toLowerCase().includes(query)) {
        results.push({ id: so.id, title: so.title, subtitle: `${so.sessionCode} • ${so.auditorName}`, type: 'Stok Opname', link: '/stock-opname' });
      }
    });
    return results.slice(0, 5);
  }, [searchQuery, assets, consumables, rooms, maintenances, books, stockOpnames]);

  // Redirect ke login bila belum masuk (setelah semua hooks dipanggil)
  if (!isAuthenticated || !currentUser) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (!canAccessRoute(currentUser?.role, location.pathname)) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-screen bg-[#F5F7FA] dark:bg-[#141B24] flex flex-col md:flex-row font-sans text-slate-900 dark:text-slate-100 selection:bg-slate-300 selection:text-slate-950">
      {/* Mobile Topbar */}
      <div className="md:hidden flex items-center justify-between p-4 bg-[#33475C] text-white border-b border-[#3D546B] shadow-md">
        <div className="flex items-center gap-2.5 font-bold text-lg text-white">
          <div className="w-9 h-9 rounded-lg bg-white p-0.5 flex items-center justify-center shadow-sm">
            <img 
              src="/logo.png" 
              alt="Logo SMK IT" 
              className="w-full h-full object-contain" 
            />
          </div>
          <div>
            <span className="text-sm font-bold text-white block leading-tight">SMK IT Ibnul Qayyim</span>
            <span className="text-[10px] font-medium text-[#EAF0F6] block tracking-wide">SIM Sarpras Terpadu</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button 
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} 
            className="p-2 text-slate-200 hover:bg-[#3D546B] rounded-lg transition-colors"
            title="Ganti Tema"
          >
            {theme === 'dark' ? <Sun className="h-5 w-5 text-[#EAF0F6]" /> : <Moon className="h-5 w-5 text-slate-200" />}
          </button>
          <button 
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)} 
            className="p-2 text-slate-200 hover:bg-[#3D546B] rounded-lg transition-colors"
          >
            {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {/* Harmonized Sidebar: Deep Islamic Forest Teal with Gold Accents */}
      <aside className={cn(
        "bg-[#33475C] dark:bg-[#263646] border-r border-[#3D546B] dark:border-[#3A5068] w-64 flex flex-col fixed md:sticky top-0 h-screen h-[100dvh] z-40 transition-transform",
        mobileMenuOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
      )}>
        <div className="h-16 shrink-0 bg-transparent border-b border-white/10 hidden md:flex items-center px-4 gap-3">
          <div className="w-9 h-9 shrink-0 rounded-lg bg-white p-0.5 flex items-center justify-center">
            <img 
              src="/logo.png" 
              alt="Logo SMK IT Ibnul Qayyim" 
              className="w-full h-full object-contain" 
            />
          </div>
          <div className="overflow-hidden">
            <h1 className="text-white font-bold text-sm tracking-tight truncate">SMK IT Ibnul Qayyim</h1>
            <p className="text-white/60 text-[11px] font-medium tracking-wide flex items-center gap-1">
              SIM Sarpras Terpadu
            </p>
          </div>
        </div>
        <div className="px-3 py-4 flex-1 overflow-y-auto sidebar-scrollbar">
          <nav className="space-y-5">
            {visibleGroups.map((group) => (
              <div key={group.label} className="space-y-0.5">
                <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-white/40">{group.label}</p>
                {group.links.map((link) => {
                  const Icon = link.icon;
                  return (
                    <NavLink
                      key={link.to}
                      to={link.to}
                      end={link.to === '/'}
                      onClick={() => setMobileMenuOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          "relative flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors duration-150 cursor-pointer",
                          isActive
                            ? "bg-white/[0.12] text-white font-semibold before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-full before:bg-[#A9BDD2]"
                            : "text-white/70 hover:bg-white/[0.06] hover:text-white"
                        )
                      }
                    >
                      <Icon className="h-[18px] w-[18px] shrink-0 opacity-90" />
                      <span className="truncate">{link.name}</span>
                      {link.to === '/reviews' && pendingReviews > 0 && <span className="ml-auto text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950">{pendingReviews}</span>}
                    </NavLink>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>
        
        <div className="mt-auto p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] border-t border-white/10 shrink-0">
          <div 
            onClick={() => setShowChangePassword(true)}
            className="flex items-center gap-3 p-2 hover:bg-white/[0.06] rounded-lg cursor-pointer transition-colors"
            title="Ganti kata sandi akun saya"
          >
            <div className="w-8 h-8 rounded-full bg-[#A9BDD2] text-[#22323F] font-semibold flex items-center justify-center text-xs uppercase">
              {currentUser?.name ? currentUser.name.split(' ').map((n: string) => n[0]).slice(0, 2).join('') : 'AD'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-white truncate">{currentUser?.name || 'Pengguna'}</p>
              <p className="text-[11px] text-white/50 truncate">{currentUser?.email}</p>
            </div>
            <KeyRound className="w-3.5 h-3.5 text-white/40 shrink-0" />
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="md:hidden mt-2 w-full flex items-center justify-center gap-2 rounded-lg bg-rose-500/90 hover:bg-rose-600 text-white text-sm font-semibold py-2.5 transition-colors"
          >
            <LogOut className="w-4 h-4" /> Keluar
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 bg-slate-50 dark:bg-slate-950">
        {/* Header */}
        <header className="h-16 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/70 dark:border-slate-800 hidden md:flex items-center justify-between px-8 sticky top-0 z-30">
          <div className="flex items-center max-w-md w-full">
            <div className="relative w-full">
              <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400 pointer-events-none" />
              <Input 
                type="search" 
                placeholder="Cari aset, bahan habis pakai, ruangan..." 
                className="w-full pl-9 pr-4 py-2 text-sm bg-slate-100/80 hover:bg-slate-100 dark:bg-slate-800/80 dark:hover:bg-slate-800 border border-slate-200/70 dark:border-slate-700/80 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => setIsSearchFocused(true)}
                onBlur={() => setTimeout(() => setIsSearchFocused(false), 200)}
              />
              
              {isSearchFocused && searchQuery.trim().length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden z-50">
                  {searchResults.length > 0 ? (
                    <ul className="py-2 divide-y divide-slate-100 dark:divide-slate-800">
                      {searchResults.map((res, i) => (
                        <li 
                          key={i} 
                          className="px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/70 cursor-pointer flex justify-between items-center transition-colors"
                          onClick={() => {
                            setSearchQuery('');
                            setIsSearchFocused(false);
                            navigate(res.link);
                          }}
                        >
                          <div>
                            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{res.title}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{res.subtitle}</p>
                          </div>
                          <span className="text-[10px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60 px-2 py-0.5 rounded-full">
                            {res.type}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                      Tidak ditemukan hasil untuk "{searchQuery}"
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
          
          <div className="flex items-center gap-2">
             <SyncIndicator />
             <button 
                onClick={() => navigate('/scanner')}
                className="w-9 h-9 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 flex items-center justify-center border border-slate-200/70 dark:border-slate-700 cursor-pointer text-slate-600 dark:text-slate-300 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-300 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-300 dark:hover:border-emerald-800 transition-colors shadow-xs"
                title="Pindai QR / Barcode"
             >
                <QrCode className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
             </button>

             <button 
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                className="w-9 h-9 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 flex items-center justify-center border border-slate-200/70 dark:border-slate-700 cursor-pointer text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors shadow-xs"
                title={theme === 'dark' ? "Ganti ke Mode Terang" : "Ganti ke Mode Gelap"}
             >
                {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-600" />}
             </button>

             {/* Notifications Popover */}
             <div className="relative">
               <button 
                 onClick={() => setNotificationsOpen(!notificationsOpen)}
                 className="w-9 h-9 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 flex items-center justify-center border border-slate-200/70 dark:border-slate-700 cursor-pointer text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors relative shadow-xs"
                 title="Pemberitahuan Sistem"
               >
                 <Bell className="h-4 w-4" />
                 {notifications.length > 0 && (
                   <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-rose-500 text-white text-[10px] font-bold rounded-full ring-2 ring-white dark:ring-slate-900 flex items-center justify-center">{notifications.length}</span>
                 )}
               </button>

               {notificationsOpen && (
                 <div className="absolute right-0 top-full mt-2 w-80 bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200/80 dark:border-slate-800 p-4 z-50">
                   <div className="flex items-center justify-between border-b pb-3 mb-3 border-slate-100 dark:border-slate-800">
                     <h4 className="font-bold text-sm text-slate-900 dark:text-white">Pemberitahuan ({notifications.length})</h4>
                     <button onClick={() => setNotificationsOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 text-xs">Tutup</button>
                   </div>
                   <div className="space-y-2.5 max-h-[60vh] overflow-y-auto">
                     {notifications.length === 0 && (
                       <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-4">Tidak ada pemberitahuan. Semua terkendali.</p>
                     )}
                     {notifications.map((notif) => (
                       <div 
                         key={notif.id} 
                         onClick={() => { setNotificationsOpen(false); navigate(notif.link); }}
                         className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 hover:bg-emerald-50/80 dark:hover:bg-emerald-950/40 border border-slate-100 dark:border-slate-800 cursor-pointer transition-colors"
                       >
                         <div className="flex items-start gap-2.5">
                           {notif.type === 'warning' ? <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" /> : notif.type === 'danger' ? <AlertOctagon className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" /> : <CheckCircle className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />}
                           <div className="flex-1 min-w-0">
                             <p className="font-semibold text-xs text-slate-800 dark:text-slate-200">{notif.title}</p>
                             <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-3">{notif.desc}</p>
                           </div>
                         </div>
                       </div>
                     ))}
                   </div>
                 </div>
               )}
             </div>

             {/* User Profile Pill & Logout in Header */}
             <div className="flex items-center gap-2 pl-3 ml-1 border-l border-slate-200 dark:border-slate-800">
               <div 
                 onClick={() => setShowChangePassword(true)}
                 className="text-right hidden xl:block cursor-pointer hover:opacity-80 transition-opacity"
                 title="Ganti kata sandi"
               >
                 <p className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-tight truncate max-w-[150px]">{currentUser?.name || 'Pengguna'}</p>
                 <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium truncate max-w-[150px]">{currentUser?.role || 'Pengguna'}</p>
               </div>
               <button
                 onClick={handleLogout}
                 className="h-9 px-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800/60 flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer shadow-xs"
                 title="Keluar dari Sistem (Logout)"
               >
                 <LogOut className="w-3.5 h-3.5" />
                 <span className="hidden sm:inline">Keluar</span>
               </button>
             </div>
          </div>
        </header>

        {/* Page Content */}
        <div className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto main-scrollbar">
          <div className="w-full max-w-7xl mx-auto">
             <SyncErrorBanner />
             {currentUser?.defaultPassword && getMode() === 'server' && (
               <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-900 dark:text-amber-100 flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
                 <span className="flex items-center gap-2"><KeyRound className="w-4 h-4 shrink-0" /> Akun Anda masih memakai kata sandi bawaan. Demi keamanan data sekolah, segera ganti kata sandi.</span>
                 <Button size="sm" onClick={() => setShowChangePassword(true)} className="bg-amber-500 hover:bg-amber-600 text-slate-950 h-8 text-xs font-bold">Ganti Sekarang</Button>
               </div>
             )}
             {pendingReviews > 0 && normalizeRole(currentUser?.role) === ROLE.WAKA && !location.pathname.startsWith('/reviews') && (
               <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-900 dark:text-amber-100 flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
                 <span className="flex items-center gap-2"><ShieldCheck className="w-4 h-4 shrink-0" /> {pendingReviews} input Petugas Pencatat Aset belum divalidasi. Mohon segera diperiksa.</span>
                 <Button size="sm" onClick={() => navigate('/reviews')} className="bg-amber-500 hover:bg-amber-600 text-slate-950 h-8 text-xs font-bold">Validasi Sekarang</Button>
               </div>
             )}
             {priceMissingCount > 0 && normalizeRole(currentUser?.role) === ROLE.BENDAHARA && !location.pathname.startsWith('/inventory') && (
               <div className="mb-4 rounded-xl border border-rose-300 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-900 dark:text-rose-100 flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
                 <span className="flex items-center gap-2"><AlertOctagon className="w-4 h-4 shrink-0" /> {priceMissingCount} barang inventaris belum dilengkapi nilai satuan, sumber anggaran, dan tanggal pengadaan. Mohon segera dilengkapi.</span>
                 <Button size="sm" onClick={() => navigate('/inventory?nilai=kosong')} className="bg-rose-600 hover:bg-rose-700 text-white h-8 text-xs font-bold">Lengkapi Sekarang</Button>
               </div>
             )}
             <Outlet />
          </div>
        </div>
      </main>
      
      {showChangePassword && <ChangePasswordModal onClose={() => setShowChangePassword(false)} />}

      {/* Mobile Overlay */}
      {mobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-slate-900/50 z-30 md:hidden" 
          onClick={() => setMobileMenuOpen(false)}
        />
      )}
    </div>
  );
}
