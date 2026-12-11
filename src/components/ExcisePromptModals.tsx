import { useState, type FormEvent } from 'react';
import { QrCode, Tag, X } from 'lucide-react';
import type { ProductDto } from '../types/api';

interface AlcoholExciseModalProps {
  product: ProductDto;
  busy: boolean;
  onConfirm: (exciseStamp: string) => void;
  onClose: () => void;
}

export function AlcoholExciseModal({ product, busy, onConfirm, onClose }: AlcoholExciseModalProps) {
  const [stamp, setStamp] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!stamp.trim()) return;
    onConfirm(stamp.trim());
  };

  const generateSimulatedStamp = () => {
    const num = Math.floor(100000 + Math.random() * 899999);
    setStamp(`UA-ALC-${num}`);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-slate-900 border-2 border-amber-500/60 rounded-2xl p-5 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-amber-300 flex items-center gap-2">
            <QrCode className="w-5 h-5" /> Відскануйте акцизну марку
          </h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs space-y-1">
          <div className="font-bold text-white text-sm">{product.name}</div>
          <div className="text-slate-400">
            Ціна: <strong className="text-emerald-400">{product.sellingPrice.toFixed(2)} грн / {product.unitOfMeasure}</strong>
          </div>
          <div className="text-amber-300/90">
            Без сканування акцизної марки підакцизний алкоголь не може бути доданий до чека.
          </div>
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1">Код акцизної марки</label>
          <input
            type="text"
            autoFocus
            required
            value={stamp}
            onChange={(e) => setStamp(e.target.value)}
            placeholder="Наприклад: UA-ALC-482910"
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-amber-400"
          />
        </div>

        <button
          type="button"
          onClick={generateSimulatedStamp}
          className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-amber-200 cursor-pointer"
        >
          Імітувати сканування акцизної марки (Sandbox)
        </button>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
          >
            Скасувати
          </button>
          <button
            type="submit"
            disabled={busy || !stamp.trim()}
            className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
          >
            Підтвердити та додати
          </button>
        </div>
      </form>
    </div>
  );
}

interface TobaccoMrcModalProps {
  product: ProductDto;
  busy: boolean;
  onSelectPrice: (price: number) => void;
  onClose: () => void;
}

export function TobaccoMrcModal({ product, busy, onSelectPrice, onClose }: TobaccoMrcModalProps) {
  const prices =
    product.availableExcisePrices && product.availableExcisePrices.length > 0
      ? product.availableExcisePrices
      : [product.sellingPrice];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border-2 border-sky-500/60 rounded-2xl p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-sky-300 flex items-center gap-2">
            <Tag className="w-5 h-5" /> Оберіть акцизну ціну (МРЦ)
          </h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs space-y-1">
          <div className="font-bold text-white text-sm">{product.name}</div>
          <div className="text-slate-400">
            Оберіть максимальну роздрібну ціну (МРЦ), надруковану на дні пачки:
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2">
          {prices.map((price) => (
            <button
              key={price}
              type="button"
              disabled={busy}
              onClick={() => onSelectPrice(price)}
              className="w-full py-3.5 px-4 rounded-xl bg-slate-800 hover:bg-emerald-600/25 border border-slate-700 hover:border-emerald-500 flex items-center justify-between transition cursor-pointer disabled:opacity-40"
            >
              <span className="text-xs font-semibold text-slate-300">МРЦ на пачці</span>
              <span className="font-mono text-xl font-extrabold text-emerald-400">
                {price.toFixed(2)} грн
              </span>
            </button>
          ))}
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
          >
            Скасувати
          </button>
        </div>
      </div>
    </div>
  );
}
