import { useState, type FormEvent } from 'react';
import { KeyRound, ShieldCheck, Store, UserCheck } from 'lucide-react';
import { authApi, clearAuthCredentials, getErrorMessage, setAuthCredentials } from '../api/client';
import type { EmployeeDto } from '../types/api';

interface LoginScreenProps {
  onLogin: (employee: EmployeeDto) => void;
}

export function LoginScreen({ onLogin }: LoginScreenProps) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('admin123');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      setAuthCredentials(username.trim(), password);
      const me = await authApi.me();
      onLogin(me);
    } catch (err) {
      clearAuthCredentials();
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Store className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">AccountingSystem</h1>
            <p className="text-xs text-slate-400">StoreTerminal — Вхід працівника</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Логін</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              placeholder="admin або cashier"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Пароль</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              required
            />
          </div>

          {error && (
            <div className="rounded-lg bg-rose-500/15 border border-rose-500/40 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 py-2.5 text-sm font-semibold transition cursor-pointer"
          >
            <KeyRound className="w-4 h-4" />
            {loading ? 'Перевірка...' : 'Увійти в StoreTerminal'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-800">
          <p className="text-xs text-slate-400 mb-2.5">Швидкий вибір тестового акаунту (DataSeeder):</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setUsername('admin');
                setPassword('admin123');
              }}
              className="flex flex-col items-start gap-0.5 rounded-lg bg-slate-800/80 hover:bg-slate-800 border border-slate-700 p-2.5 text-left transition cursor-pointer"
            >
              <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                <ShieldCheck className="w-3.5 h-3.5" /> ADMIN
              </span>
              <span className="text-[11px] text-slate-400">admin / admin123</span>
              <span className="text-[10px] text-slate-500">Бейдж: EMP-ADMIN-001</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setUsername('cashier');
                setPassword('cashier123');
              }}
              className="flex flex-col items-start gap-0.5 rounded-lg bg-slate-800/80 hover:bg-slate-800 border border-slate-700 p-2.5 text-left transition cursor-pointer"
            >
              <span className="flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                <UserCheck className="w-3.5 h-3.5" /> CASHIER
              </span>
              <span className="text-[11px] text-slate-400">cashier / cashier123</span>
              <span className="text-[10px] text-slate-500">Бейдж: EMP-CASH-001</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
