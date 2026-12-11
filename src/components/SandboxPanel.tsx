import { useMemo, useState } from 'react';
import { Barcode, CreditCard, FlaskConical, RefreshCw, Users, WifiOff } from 'lucide-react';
import type { ClientDto, PosStateDto, ProductCategory, ProductDto } from '../types/api';

interface SandboxPanelProps {
  products: ProductDto[];
  clients: ClientDto[];
  posState: PosStateDto;
  isAdmin: boolean;
  disabled: boolean;
  onSimulateScanProduct: (barcode: string) => void;
  onSimulateScanLoyalty: (loyaltyBarcode: string) => void;
  onTogglePrroFailure: () => void;
  onToggleTerminalDecline: () => void;
  onSimulateOvernightSync: () => void;
}

const CATEGORIES: Array<{ key: 'ALL' | ProductCategory; label: string }> = [
  { key: 'ALL', label: 'Усі' },
  { key: 'DAIRY', label: 'DAIRY' },
  { key: 'MEAT', label: 'MEAT' },
  { key: 'SNACKS', label: 'SNACKS' },
  { key: 'ALCOHOL', label: 'ALCOHOL (18+)' },
  { key: 'TABACCO', label: 'TABACCO (18+)' },
  { key: 'FAST_FOOD', label: 'FAST_FOOD' },
];

/**
 * Isolated simulation sandbox placed beneath POS interfaces so it can be removed
 * cleanly in production when physical USB/RS-232 scanners and servers are attached.
 */
export function SandboxPanel({
  products,
  clients,
  posState,
  isAdmin,
  disabled,
  onSimulateScanProduct,
  onSimulateScanLoyalty,
  onTogglePrroFailure,
  onToggleTerminalDecline,
  onSimulateOvernightSync,
}: SandboxPanelProps) {
  const [category, setCategory] = useState<'ALL' | ProductCategory>('ALL');

  const filtered = useMemo(() => {
    const sellable = products.filter((p) => {
      if (!p.sellable) return false;
      if (p.productType === 'FoodServiceProduct') {
        // Keep Sandbox concise: show representative L-size default or desserts; full matrix is in «Фудсервіс»
        if (p.menuGroup === 'DESSERTS') return true;
        return (
          p.portionSize === 'L' &&
          (p.modifierLabel === 'Світла булочка' || p.modifierLabel === 'Звичайне молоко' || !p.modifierLabel)
        );
      }
      return true;
    });
    return category === 'ALL' ? sellable : sellable.filter((p) => p.category === category);
  }, [products, category]);

  return (
    <section className="mt-6 rounded-2xl border-2 border-dashed border-amber-500/40 bg-slate-900/75 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2 text-amber-300">
          <FlaskConical className="w-4 h-4" />
          <h3 className="text-xs font-bold uppercase tracking-wider">
            Панель симуляції обладнання та зовнішніх сервісів (Sandbox / Тестовий блок)
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={onTogglePrroFailure}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
              posState.prroSimulateFailure
                ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
                : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <WifiOff className="w-3.5 h-3.5" />
            Збій ПРРО: {posState.prroSimulateFailure ? 'УВІМКНЕНО (OFFLINE)' : 'ВИМКНЕНО'}
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={onToggleTerminalDecline}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
              posState.terminalSimulateDecline
                ? 'bg-rose-500/20 border-rose-500/50 text-rose-200'
                : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            Відмова банківського термінала: {posState.terminalSimulateDecline ? 'УВІМКНЕНО' : 'ВИМКНЕНО'}
          </button>

          {isAdmin && (
            <button
              type="button"
              disabled={disabled}
              onClick={onSimulateOvernightSync}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600/80 hover:bg-sky-500 text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Симулювати нічну синхронізацію цін
            </button>
          )}
        </div>
      </div>

      {/* Loyalty Card Scan Simulation */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-400 flex items-center gap-1.5 mr-1">
          <Users className="w-3.5 h-3.5 text-sky-400" /> Імітація сканування карти лояльності:
        </span>
        {clients.map((c) => (
          <button
            key={c.id}
            type="button"
            disabled={disabled}
            onClick={() => onSimulateScanLoyalty(c.loyaltyCardBarcode)}
            className="px-3 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-xs text-sky-200 cursor-pointer disabled:opacity-40"
          >
            {c.name} · <span className="font-mono">{c.loyaltyCardBarcode}</span>
          </button>
        ))}
      </div>

      {/* Product Barcode Scan Simulation */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-slate-400 flex items-center gap-1.5">
            <Barcode className="w-3.5 h-3.5 text-emerald-400" /> Імітація сканування штрихкоду товару:
          </span>
          <div className="flex flex-wrap gap-1">
            {CATEGORIES.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setCategory(c.key)}
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium cursor-pointer ${
                  category === c.key
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2">
          {filtered.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={disabled}
              onClick={() => onSimulateScanProduct(p.barcode)}
              className="text-left p-2.5 rounded-lg bg-slate-800/80 hover:bg-slate-800 border border-slate-700 hover:border-emerald-500/50 transition cursor-pointer disabled:opacity-40"
            >
              <div className="flex items-start justify-between gap-1">
                <span className="text-xs font-semibold text-slate-100 leading-tight line-clamp-2">
                  {p.name}
                </span>
                {p.ageRestricted && (
                  <span className="shrink-0 px-1 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[9px] font-bold">
                    18+
                  </span>
                )}
              </div>
              <div className="text-[10px] font-mono text-slate-400 mt-0.5">{p.barcode}</div>
              <div className="flex items-center justify-between mt-1.5 text-[11px]">
                <span className="font-bold text-emerald-400">{p.sellingPrice.toFixed(2)} ₴</span>
                <span className="text-slate-400">
                  {p.productType === 'FoodServiceProduct'
                    ? p.ingredientsAvailable
                      ? 'Є інгр.'
                      : 'Немає інгр.'
                    : `${p.stockQuantity} ${p.unitOfMeasure}`}
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
