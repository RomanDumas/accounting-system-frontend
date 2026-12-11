import { useCallback, useEffect, useState } from 'react';
import { LogOut, ShieldCheck, Store, User } from 'lucide-react';
import { authApi, clearAuthCredentials, hasStoredCredentials } from './api/client';
import { AdminWarehousePanel, type AdminTabKey } from './components/AdminWarehousePanel';
import { CashierPosView } from './components/CashierPosView';
import { HubDashboard } from './components/HubDashboard';
import { LoginScreen } from './components/LoginScreen';
import { SelfServicePosView } from './components/SelfServicePosView';
import type { EmployeeDto, RegisterMode } from './types/api';

type AppRoute =
  | { view: 'hub' }
  | { view: 'pos-cashier' }
  | { view: 'pos-self-service' }
  | { view: 'admin'; tab: AdminTabKey };

interface Toast {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
}

export function App() {
  const [employee, setEmployee] = useState<EmployeeDto | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [route, setRoute] = useState<AppRoute>({ view: 'hub' });
  const [toasts, setToasts] = useState<Toast[]>([]);

  const notify = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  useEffect(() => {
    const restore = async () => {
      if (hasStoredCredentials()) {
        try {
          const me = await authApi.me();
          setEmployee(me);
        } catch {
          clearAuthCredentials();
        }
      }
      setCheckingAuth(false);
    };
    void restore();
  }, []);

  const handleLogin = (loggedIn: EmployeeDto) => {
    setEmployee(loggedIn);
    setRoute({ view: 'hub' });
  };

  const handleLogout = () => {
    clearAuthCredentials();
    setEmployee(null);
    setRoute({ view: 'hub' });
  };

  const handleEnterPos = (mode: RegisterMode) => {
    setRoute(mode === 'CASHIER_MODE' ? { view: 'pos-cashier' } : { view: 'pos-self-service' });
  };

  const handleOpenSection = (tab: AdminTabKey) => {
    setRoute({ view: 'admin', tab });
  };

  const handleBackToHub = () => {
    setRoute({ view: 'hub' });
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center text-sm">
        Ініціалізація StoreTerminal...
      </div>
    );
  }

  if (!employee) {
    return <LoginScreen onLogin={handleLogin} />;
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {route.view === 'hub' && (
        <HubDashboard
          employee={employee}
          onEnterPos={handleEnterPos}
          onOpenSection={handleOpenSection}
          onLogout={handleLogout}
        />
      )}

      {route.view === 'pos-cashier' && (
        <CashierPosView employee={employee} onExitToHub={handleBackToHub} notify={notify} />
      )}

      {route.view === 'pos-self-service' && (
        <SelfServicePosView employee={employee} onExitToHub={handleBackToHub} notify={notify} />
      )}

      {route.view === 'admin' && (
        <div className="min-h-screen flex flex-col">
          <header className="sticky top-0 z-30 bg-slate-900/95 backdrop-blur border-b border-slate-800">
            <div className="w-full px-5 h-14 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <Store className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-sm font-bold leading-tight">AccountingSystem</div>
                  <div className="text-[10px] text-slate-400">Магазин #1 · Склад та адміністрування</div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2 text-xs">
                  {employee.role === 'ADMIN' ? (
                    <ShieldCheck className="w-4 h-4 text-amber-400" />
                  ) : (
                    <User className="w-4 h-4 text-sky-400" />
                  )}
                  <div className="hidden md:block text-right">
                    <div className="font-semibold leading-tight">{employee.name}</div>
                    <div className="text-[10px] text-slate-400">
                      {employee.role} · {employee.badgeBarcode}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-300 cursor-pointer"
                  title="Вийти"
                >
                  <LogOut className="w-3.5 h-3.5" /> Вихід
                </button>
              </div>
            </div>
          </header>

          <main className="flex-1 w-full">
            <AdminWarehousePanel
              employee={employee}
              initialTab={route.tab}
              onBackToHub={handleBackToHub}
              notify={notify}
            />
          </main>
        </div>
      )}

      {/* Toast Stack */}
      <div className="fixed bottom-4 right-4 z-50 space-y-2 max-w-md">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`px-4 py-2.5 rounded-xl border shadow-xl text-xs font-medium ${
              t.type === 'success'
                ? 'bg-emerald-950/95 border-emerald-500/50 text-emerald-200'
                : t.type === 'error'
                  ? 'bg-rose-950/95 border-rose-500/50 text-rose-200'
                  : 'bg-sky-950/95 border-sky-500/50 text-sky-200'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </div>
  );
}
