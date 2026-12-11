import { useState } from 'react';
import {
  ArrowLeftRight,
  Banknote,
  BarChart3,
  ClipboardList,
  FileBarChart2,
  LogOut,
  Monitor,
  PackagePlus,
  Printer,
  Receipt as ReceiptIcon,
  ShieldCheck,
  ShoppingBag,
  Store,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type { EmployeeDto, RegisterMode } from '../types/api';
import type { AdminTabKey } from './AdminWarehousePanel';

interface HubDashboardProps {
  employee: EmployeeDto;
  onEnterPos: (mode: RegisterMode) => void;
  onOpenSection: (tab: AdminTabKey) => void;
  onLogout: () => void;
}

interface HubTile {
  id: string;
  title: string;
  subtitle: string;
  icon: typeof Monitor;
  accent: string;
  adminOnly?: boolean;
  action: () => void;
}

export function HubDashboard({ employee, onEnterPos, onOpenSection, onLogout }: HubDashboardProps) {
  const isAdmin = employee.role === 'ADMIN';
  const [showModeModal, setShowModeModal] = useState(false);

  const tiles: HubTile[] = [
    {
      id: 'pos',
      title: 'Увійти в касу',
      subtitle: 'Каса касира або каса самообслуговування',
      icon: Monitor,
      accent: 'from-emerald-600/30 to-emerald-500/10 border-emerald-500/50 text-emerald-300',
      action: () => setShowModeModal(true),
    },
    {
      id: 'inventory',
      title: 'Інвентаризація',
      subtitle: 'Акти перерахунку, нестачі та друк відомості PDF',
      icon: ClipboardList,
      accent: 'from-sky-600/20 to-sky-500/5 border-sky-500/40 text-sky-300',
      adminOnly: true,
      action: () => onOpenSection('inventory'),
    },
    {
      id: 'supplies',
      title: 'Поставки',
      subtitle: 'Замовлення постачальникам, приймання та накладні PDF',
      icon: PackagePlus,
      accent: 'from-indigo-600/20 to-indigo-500/5 border-indigo-500/40 text-indigo-300',
      adminOnly: true,
      action: () => onOpenSection('supplies'),
    },
    {
      id: 'transfers',
      title: 'Переміщення',
      subtitle: 'Міжмагазинні переміщення, розбіжності та PDF',
      icon: ArrowLeftRight,
      accent: 'from-violet-600/20 to-violet-500/5 border-violet-500/40 text-violet-300',
      adminOnly: true,
      action: () => onOpenSection('transfers'),
    },
    {
      id: 'writeoffs',
      title: 'Списання товарів',
      subtitle: 'Фіксація протермінованих і пошкоджених позицій',
      icon: Trash2,
      accent: 'from-rose-600/20 to-rose-500/5 border-rose-500/40 text-rose-300',
      action: () => onOpenSection('writeoffs'),
    },
    {
      id: 'pricetags',
      title: 'Цінники та ціни',
      subtitle: 'Ранкові, тютюнові та пошук товарів для друку цінників',
      icon: Printer,
      accent: 'from-amber-600/20 to-amber-500/5 border-amber-500/40 text-amber-300',
      action: () => onOpenSection('pricetags'),
    },
    {
      id: 'encashment',
      title: 'Інкасація',
      subtitle: 'Ручна фіксація інкасації готівки адміністратором',
      icon: Banknote,
      accent: 'from-teal-600/20 to-teal-500/5 border-teal-500/40 text-teal-300',
      adminOnly: true,
      action: () => onOpenSection('encashment'),
    },
    {
      id: 'reports',
      title: 'Звіти (X / Z)',
      subtitle: 'Формування проміжного X-звіту та закриття дня Z-звітом',
      icon: FileBarChart2,
      accent: 'from-blue-600/20 to-blue-500/5 border-blue-500/40 text-blue-300',
      action: () => onOpenSection('reports'),
    },
    {
      id: 'receipts',
      title: 'Чеки, зміни та PDF',
      subtitle: 'Історія чеків, коригування змін та архів PDF-документів',
      icon: ReceiptIcon,
      accent: 'from-cyan-600/20 to-cyan-500/5 border-cyan-500/40 text-cyan-300',
      action: () => onOpenSection('receipts'),
    },
    {
      id: 'analytics',
      title: 'Аналітика продажів',
      subtitle: 'Виручка за період, оплати та категорії товарів',
      icon: BarChart3,
      accent: 'from-fuchsia-600/20 to-fuchsia-500/5 border-fuchsia-500/40 text-fuchsia-300',
      adminOnly: true,
      action: () => onOpenSection('analytics'),
    },
  ];

  const visibleTiles = tiles.filter((t) => !t.adminOnly || isAdmin);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="bg-slate-900 border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight">AccountingSystem — Панель управління</h1>
              <p className="text-xs text-slate-400">Магазин #1 · Оберіть робочий розділ</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 text-xs">
              {isAdmin ? (
                <ShieldCheck className="w-4 h-4 text-amber-400" />
              ) : (
                <User className="w-4 h-4 text-sky-400" />
              )}
              <div className="text-right">
                <div className="font-semibold leading-tight">{employee.name}</div>
                <div className="text-[11px] text-slate-400">
                  {employee.role} · {employee.badgeBarcode}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600/85 hover:bg-rose-500 text-xs font-semibold cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Вийти
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8">
        <div className="mb-6">
          <h2 className="text-xl font-bold">
            Вітаємо, {employee.name}
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            {isAdmin
              ? 'Доступні всі функції адміністратора, складського обліку та касового термінала.'
              : 'Доступні функції касира: робота на касі, друк цінників, списання та перегляд звітів.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleTiles.map((tile) => {
            const Icon = tile.icon;
            return (
              <button
                key={tile.id}
                type="button"
                onClick={tile.action}
                className={`group text-left p-5 rounded-2xl bg-gradient-to-br border transition hover:scale-[1.01] hover:shadow-xl cursor-pointer ${tile.accent}`}
              >
                <div className="w-11 h-11 rounded-xl bg-slate-900/70 border border-white/10 flex items-center justify-center mb-4">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="text-base font-bold text-white">{tile.title}</div>
                <div className="text-xs text-slate-300/85 mt-1 leading-relaxed">{tile.subtitle}</div>
              </button>
            );
          })}
        </div>
      </main>

      {/* Modal: Choose POS Mode */}
      {showModeModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Оберіть режим роботи каси</h3>
              <button
                type="button"
                onClick={() => setShowModeModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowModeModal(false);
                  onEnterPos('CASHIER_MODE');
                }}
                className="p-5 rounded-xl bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/50 text-left space-y-2 transition cursor-pointer"
              >
                <Monitor className="w-7 h-7 text-emerald-400" />
                <div className="text-sm font-bold text-white">Каса касира</div>
                <div className="text-xs text-slate-300">
                  Класичний POS-термінал: готівка та картка, нампад, відкладені чеки, повернення, підрахунок купюр.
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowModeModal(false);
                  onEnterPos('SELF_SERVICE_MODE');
                }}
                className="p-5 rounded-xl bg-sky-600/15 hover:bg-sky-600/25 border border-sky-500/50 text-left space-y-2 transition cursor-pointer"
              >
                <ShoppingBag className="w-7 h-7 text-sky-400" />
                <div className="text-sm font-bold text-white">Каса самообслуговування</div>
                <div className="text-xs text-slate-300">
                  Режим для клієнта: оплата лише карткою, перевірка 18+ та приховане сервісне меню касира.
                </div>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
