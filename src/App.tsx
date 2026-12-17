import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import MainLayout from './layout/MainLayout';
import Login from './pages/Login';
import { ThemeProvider } from './components/ThemeProvider';
import { bootstrap } from './store/auth';

// Halaman dimuat sesuai kebutuhan agar aplikasi terbuka lebih cepat
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Inventory = lazy(() => import('./pages/Inventory'));
const Facilities = lazy(() => import('./pages/Facilities'));
const Consumables = lazy(() => import('./pages/Consumables'));
const Scanner = lazy(() => import('./pages/Scanner'));
const Loans = lazy(() => import('./pages/Loans'));
const Reports = lazy(() => import('./pages/Reports'));
const Maintenance = lazy(() => import('./pages/Maintenance'));
const Books = lazy(() => import('./pages/Books'));
const ActivityLog = lazy(() => import('./pages/ActivityLog'));
const UserManagement = lazy(() => import('./pages/UserManagement'));
const StockOpname = lazy(() => import('./pages/StockOpname'));
const Procurement = lazy(() => import('./pages/Procurement'));
const Disposals = lazy(() => import('./pages/Disposals'));
const SystemSettings = lazy(() => import('./pages/SystemSettings'));
const InputReviews = lazy(() => import('./pages/InputReviews'));
const Feedback = lazy(() => import('./pages/Feedback'));
const Cleanliness = lazy(() => import('./pages/Cleanliness'));

function Loading({ text = 'Memuat…' }: { text?: string }) {
  return (
    <div className="flex items-center justify-center py-24 text-sm text-slate-500 dark:text-slate-400 gap-3">
      <span className="w-5 h-5 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin" />
      {text}
    </div>
  );
}

export default function App() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    bootstrap().finally(() => setReady(true));
  }, []);

  return (
    <ThemeProvider defaultTheme="light" storageKey="iq-assets-theme">
      {!ready ? (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
          <Loading text="Menghubungkan ke server SIM Sarpras…" />
        </div>
      ) : (
        <Router>
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/" element={<MainLayout />}>
                <Route index element={<Dashboard />} />
                <Route path="procurement" element={<Procurement />} />
                <Route path="inventory" element={<Inventory />} />
                <Route path="facilities" element={<Facilities />} />
                <Route path="consumables" element={<Consumables />} />
                <Route path="maintenance" element={<Maintenance />} />
                <Route path="books" element={<Books />} />
                <Route path="stock-opname" element={<StockOpname />} />
                <Route path="disposals" element={<Disposals />} />
                <Route path="scanner" element={<Scanner />} />
                <Route path="loans" element={<Loans />} />
                <Route path="reports" element={<Reports />} />
                <Route path="activity-log" element={<ActivityLog />} />
                <Route path="reviews" element={<InputReviews />} />
                <Route path="users" element={<UserManagement />} />
                <Route path="settings" element={<SystemSettings />} />
                <Route path="feedback" element={<Feedback />} />
                <Route path="kebersihan" element={<Cleanliness />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
              <Route path="*" element={<Navigate to="/login" replace />} />
            </Routes>
          </Suspense>
        </Router>
      )}
    </ThemeProvider>
  );
}
