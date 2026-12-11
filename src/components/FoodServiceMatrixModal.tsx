import { useMemo, useState } from 'react';
import { Coffee, CupSoda, Flame, UtensilsCrossed, X } from 'lucide-react';
import type { ProductDto } from '../types/api';

type MenuGroupKey = 'HOT_DOGS' | 'HOT_DRINKS' | 'COLD_DRINKS' | 'DESSERTS';

interface FoodServiceMatrixModalProps {
  products: ProductDto[];
  busy: boolean;
  onSelect: (product: ProductDto, sauces?: string[]) => void;
  onClose: () => void;
}

const GROUPS: Array<{ key: MenuGroupKey; label: string; icon: typeof Coffee }> = [
  { key: 'HOT_DOGS', label: 'Хот-доги', icon: UtensilsCrossed },
  { key: 'HOT_DRINKS', label: 'Гарячі напої', icon: Flame },
  { key: 'COLD_DRINKS', label: 'Холодні напої', icon: CupSoda },
  { key: 'DESSERTS', label: 'Десерти', icon: Coffee },
];

const HOT_DOG_COLUMNS = ['Австрійська', 'Італійська', 'Французька', 'Баварська', 'Швейцарська'];
const HOT_DRINK_COLUMNS = ['Еспресо', 'Американо', 'Капучино', 'Лате', 'Флет Вайт', 'Какао'];
const COLD_DRINK_COLUMNS = ['Айс Лате', 'Айс Капучино', 'Айс Американо', 'Айс Какао'];
const SIZES = ['L', 'XL', 'BIG'];
const HOT_DOG_SAUCES = ['Кетчуп', 'Гірчиця', 'Майонез', 'Часниковий'] as const;

export function FoodServiceMatrixModal({
  products,
  busy,
  onSelect,
  onClose,
}: FoodServiceMatrixModalProps) {
  const [activeGroup, setActiveGroup] = useState<MenuGroupKey>('HOT_DOGS');
  const [bunModifier, setBunModifier] = useState<'Світла булочка' | 'Чорна булочка'>('Світла булочка');
  const [milkModifier, setMilkModifier] = useState<'Звичайне молоко' | 'Рослинне молоко'>('Звичайне молоко');
  const [selectedSauces, setSelectedSauces] = useState<string[]>(['Кетчуп', 'Гірчиця']);

  const toggleSauce = (sauce: string) => {
    setSelectedSauces((prev) =>
      prev.includes(sauce) ? prev.filter((s) => s !== sauce) : [...prev, sauce]
    );
  };

  const foodProducts = useMemo(
    () => products.filter((p) => p.productType === 'FoodServiceProduct'),
    [products]
  );

  const activeModifier = activeGroup === 'HOT_DOGS' ? bunModifier : milkModifier;

  const columns = useMemo(() => {
    if (activeGroup === 'HOT_DOGS') return HOT_DOG_COLUMNS;
    if (activeGroup === 'HOT_DRINKS') return HOT_DRINK_COLUMNS;
    if (activeGroup === 'COLD_DRINKS') return COLD_DRINK_COLUMNS;
    return [];
  }, [activeGroup]);

  const desserts = useMemo(
    () => foodProducts.filter((p) => p.menuGroup === 'DESSERTS'),
    [foodProducts]
  );

  const findCellProduct = (variant: string, size: string): ProductDto | undefined => {
    return foodProducts.find(
      (p) =>
        p.menuGroup === activeGroup &&
        p.itemVariant === variant &&
        p.portionSize === size &&
        (p.modifierLabel === activeModifier || !p.modifierLabel)
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-6xl bg-slate-900 border-2 border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-slate-800/90 border-b border-slate-700">
          <div className="flex items-center gap-2.5">
            <Coffee className="w-5 h-5 text-amber-400" />
            <h3 className="text-base font-bold text-white">Меню «Фудсервіс»</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body: Left Category Tabs + Right Matrix */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          {/* Left Category Column */}
          <div className="w-full md:w-52 shrink-0 bg-slate-950/60 border-b md:border-b-0 md:border-r border-slate-800 p-3 flex md:flex-col gap-2 overflow-x-auto">
            {GROUPS.map((g) => {
              const Icon = g.icon;
              const active = activeGroup === g.key;
              return (
                <button
                  key={g.key}
                  type="button"
                  onClick={() => setActiveGroup(g.key)}
                  className={`flex items-center gap-2.5 px-3.5 py-3 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-amber-600 text-white shadow-md'
                      : 'bg-slate-900 border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {g.label}
                </button>
              );
            })}
          </div>

          {/* Right Matrix Area */}
          <div className="flex-1 p-5 overflow-auto space-y-4">
            {/* Top Modifier Switcher */}
            {activeGroup === 'HOT_DOGS' && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 bg-slate-950/70 border border-slate-800 rounded-xl p-2.5">
                  <span className="text-xs font-semibold text-slate-400 px-2">Тип булочки:</span>
                  {(['Світла булочка', 'Чорна булочка'] as const).map((bun) => (
                    <button
                      key={bun}
                      type="button"
                      onClick={() => setBunModifier(bun)}
                      className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                        bunModifier === bun
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {bun}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2 bg-slate-950/70 border border-slate-800 rounded-xl p-2.5">
                  <span className="text-xs font-semibold text-slate-400 px-2">Соуси до хот-дога:</span>
                  {HOT_DOG_SAUCES.map((sauce) => {
                    const active = selectedSauces.includes(sauce);
                    return (
                      <button
                        key={sauce}
                        type="button"
                        onClick={() => toggleSauce(sauce)}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                          active
                            ? 'bg-amber-600/30 border-amber-500 text-amber-200'
                            : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {active ? '✓ ' : ''}{sauce}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {(activeGroup === 'HOT_DRINKS' || activeGroup === 'COLD_DRINKS') && (
              <div className="flex flex-wrap items-center gap-2 bg-slate-950/70 border border-slate-800 rounded-xl p-2.5">
                <span className="text-xs font-semibold text-slate-400 px-2">Тип молока:</span>
                {(['Звичайне молоко', 'Рослинне молоко'] as const).map((milk) => (
                  <button
                    key={milk}
                    type="button"
                    onClick={() => setMilkModifier(milk)}
                    className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                      milkModifier === milk
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {milk}
                  </button>
                ))}
              </div>
            )}

            {/* Matrix Table for Hot Dogs / Drinks */}
            {activeGroup !== 'DESSERTS' ? (
              <div className="overflow-x-auto">
                <table className="w-full border-separate border-spacing-2">
                  <thead>
                    <tr>
                      <th className="w-20 text-left text-xs font-bold uppercase text-slate-400 px-2 py-1">
                        Розмір
                      </th>
                      {columns.map((col) => (
                        <th
                          key={col}
                          className="text-center text-xs font-bold text-slate-200 bg-slate-800/80 border border-slate-700 rounded-lg px-3 py-2"
                        >
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {SIZES.map((size) => (
                      <tr key={size}>
                        <td className="text-center font-mono text-sm font-extrabold text-amber-300 bg-slate-800/70 border border-slate-700 rounded-lg py-3">
                          {size}
                        </td>
                        {columns.map((col) => {
                          const product = findCellProduct(col, size);
                          if (!product) {
                            return (
                              <td
                                key={col}
                                className="text-center text-[11px] text-slate-600 bg-slate-950/40 border border-slate-800/60 rounded-xl p-2"
                              >
                                —
                              </td>
                            );
                          }
                          const available = product.ingredientsAvailable !== false;
                          return (
                            <td key={col} className="p-0">
                              <button
                                type="button"
                                disabled={busy || !available}
                                onClick={() =>
                                  onSelect(product, activeGroup === 'HOT_DOGS' ? selectedSauces : undefined)
                                }
                                className={`w-full h-full min-h-[72px] rounded-xl border p-2.5 text-center transition flex flex-col items-center justify-center gap-1 ${
                                  available
                                    ? 'bg-slate-800/90 hover:bg-emerald-600/25 border-slate-700 hover:border-emerald-500 cursor-pointer'
                                    : 'bg-slate-950/60 border-slate-800 opacity-45 cursor-not-allowed'
                                }`}
                              >
                                <span className="font-mono text-base font-extrabold text-emerald-400">
                                  {product.sellingPrice.toFixed(2)} ₴
                                </span>
                                <span
                                  className={`text-[10px] font-semibold ${
                                    available ? 'text-slate-400' : 'text-rose-400'
                                  }`}
                                >
                                  {available ? `${size} · в наявності` : 'Немає інгр.'}
                                </span>
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              /* Desserts Cards */
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {desserts.map((item) => {
                  const available = item.ingredientsAvailable !== false;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={busy || !available}
                      onClick={() => onSelect(item)}
                      className={`text-left p-4 rounded-xl border transition ${
                        available
                          ? 'bg-slate-800 hover:bg-emerald-600/20 border-slate-700 hover:border-emerald-500 cursor-pointer'
                          : 'bg-slate-950 border-slate-800 opacity-45 cursor-not-allowed'
                      }`}
                    >
                      <div className="font-bold text-sm text-white">{item.name}</div>
                      <div className="text-[11px] text-slate-400 mt-1">
                        Склад: {item.ingredientNames.join(', ') || '—'}
                      </div>
                      <div className="mt-3 flex items-center justify-between">
                        <span className="font-mono text-base font-extrabold text-emerald-400">
                          {item.sellingPrice.toFixed(2)} грн / {item.unitOfMeasure}
                        </span>
                        <span className={`text-[11px] ${available ? 'text-emerald-300' : 'text-rose-400'}`}>
                          {available ? 'Доступно' : 'Немає інгр.'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
