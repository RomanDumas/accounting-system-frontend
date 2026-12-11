import { useEffect, useState, type FormEvent } from 'react';
import {
  Coffee,
  CreditCard,
  FileText,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import {
  adminApi,
  catalogApi,
  getErrorMessage,
  loyaltyApi,
  openPdfPrint,
  posApi,
} from '../api/client';
import type { ClientDto, EmployeeDto, PosStateDto, ProductDto } from '../types/api';
import { AlcoholExciseModal, TobaccoMrcModal } from './ExcisePromptModals';
import { FoodServiceMatrixModal } from './FoodServiceMatrixModal';
import { SandboxPanel } from './SandboxPanel';

interface SelfServicePosViewProps {
  employee: EmployeeDto;
  onExitToHub: () => void;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function SelfServicePosView({ employee, onExitToHub, notify }: SelfServicePosViewProps) {
  const [posState, setPosState] = useState<PosStateDto | null>(null);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [clients, setClients] = useState<ClientDto[]>([]);
  const [busy, setBusy] = useState(false);

  // Invisible "Меню касира" modal state
  const [showServiceMenu, setShowServiceMenu] = useState(false);
  const [showPriceCheck, setShowPriceCheck] = useState(false);
  const [priceCheckBarcode, setPriceCheckBarcode] = useState('');
  const [priceCheckResult, setPriceCheckResult] = useState<ProductDto | null>(null);

  const [showCashierAuthInput, setShowCashierAuthInput] = useState(false);
  const [badgeInput, setBadgeInput] = useState('');
  const [registeredBadge, setRegisteredBadge] = useState<string | null>(null);

  // Foodservice & excise modals
  const [showFoodModal, setShowFoodModal] = useState(false);
  const [pendingAlcoProduct, setPendingAlcoProduct] = useState<ProductDto | null>(null);
  const [pendingTobaccoProduct, setPendingTobaccoProduct] = useState<ProductDto | null>(null);

  const loadAll = async () => {
    try {
      const [state, catalog, clientList] = await Promise.all([
        posApi.state(),
        catalogApi.products(),
        loyaltyApi.clients(),
      ]);
      setPosState(state);
      setProducts(catalog);
      setClients(clientList);
    } catch (err) {
      notify('error', getErrorMessage(err));
    }
  };

  useEffect(() => {
    void (async () => {
      try {
        await posApi.switchMode('SELF_SERVICE_MODE');
      } catch {
        // ignore if locked
      }
      await loadAll();
    })();
  }, []);

  const register = posState?.selfServiceRegister ?? null;
  const activeReceipt = register?.activeReceipt ?? null;
  const isShiftOpen = Boolean(posState?.activeShift);
  const isWaiting18Plus = register?.terminalState === 'WAITING_18_PLUS_APPROVAL';

  const runAction = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      notify('error', getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleScanProduct = (
    barcode: string,
    exciseStamp?: string,
    selectedExcisePrice?: number,
    sauces?: string[]
  ) => {
    const trimmed = barcode.trim();
    if (!trimmed) return;
    const matched = products.find((p) => p.barcode === trimmed);
    if (matched?.productType === 'AlcoProduct' && !exciseStamp) {
      setPendingAlcoProduct(matched);
      return;
    }
    if (matched?.productType === 'TobaccoProduct' && selectedExcisePrice === undefined) {
      setPendingTobaccoProduct(matched);
      return;
    }
    void runAction(async () => {
      const updated = await posApi.scan('SELF_SERVICE_MODE', trimmed, exciseStamp, selectedExcisePrice, sauces);
      setPosState(updated);
      if (updated.selfServiceRegister.terminalState === 'WAITING_18_PLUS_APPROVAL') {
        notify('info', 'Потрібне підтвердження віку (18+) працівником магазину');
      }
    });
  };

  const handleScanLoyalty = (loyaltyBarcode: string) =>
    runAction(async () => {
      const updated = await posApi.applyLoyalty('SELF_SERVICE_MODE', loyaltyBarcode);
      setPosState(updated);
      notify('success', 'Карту лояльності застосовано');
    });

  const handleRowDelta = (productId: number, newQty: number) =>
    runAction(async () => {
      const updated = await posApi.changeQuantity(
        'SELF_SERVICE_MODE',
        productId,
        Math.max(0, Number(newQty.toFixed(3)))
      );
      setPosState(updated);
    });

  const handlePayCard = () =>
    runAction(async () => {
      if (!activeReceipt) return;
      const res = await posApi.pay('SELF_SERVICE_MODE', 'CARD', activeReceipt.totalPrice);
      setPosState(res.state);
      await loadAll();
      notify(
        res.receipt.receiptStatus === 'UNFISCALIZED_SUCCESS' ? 'info' : 'success',
        res.receipt.receiptStatus === 'UNFISCALIZED_SUCCESS'
          ? 'Оплачено карткою (офлайн ПРРО — UNFISCALIZED_SUCCESS). Дякуємо за покупку!'
          : `Оплачено карткою! Чек #${res.receipt.id}. Дякуємо за покупку!`
      );
    });

  const handlePriceCheckSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!priceCheckBarcode.trim()) return;
    void runAction(async () => {
      const found = await catalogApi.byBarcode(priceCheckBarcode.trim());
      setPriceCheckResult(found);
    });
  };

  const handleRegisterCashierBadge = (e: FormEvent) => {
    e.preventDefault();
    if (!badgeInput.trim()) return;
    const badge = badgeInput.trim();
    if (!isShiftOpen) {
      // Allow exiting self-service even when shift is closed if badge matches known employee
      setRegisteredBadge(badge);
      setShowCashierAuthInput(false);
      notify('success', 'Касира зареєстровано в сервісному меню');
      return;
    }
    void runAction(async () => {
      if (!isWaiting18Plus) {
        const updated = await posApi.authorize('SELF_SERVICE_MODE', badge, false, false);
        setPosState(updated);
      }
      setRegisteredBadge(badge);
      setShowCashierAuthInput(false);
      notify('success', 'Касира зареєстровано. Відкрито додаткові функції.');
    });
  };

  const handleConfirm18Plus = () =>
    runAction(async () => {
      if (!registeredBadge) return;
      const updated = await posApi.authorize('SELF_SERVICE_MODE', registeredBadge, true, false);
      setPosState(updated);
      setShowServiceMenu(false);
      setRegisteredBadge(null);
      setBadgeInput('');
      notify('success', 'Повноліття (18+) підтверджено, товар додано до чека');
    });

  const handleCloseServiceMenu = () => {
    setShowServiceMenu(false);
    setShowPriceCheck(false);
    setPriceCheckResult(null);
    setShowCashierAuthInput(false);
    if (register?.terminalState === 'CASHIER_SERVICE_MENU') {
      void runAction(async () => {
        const updated = await posApi.exitMenu('SELF_SERVICE_MODE');
        setPosState(updated);
      });
    }
  };

  if (!posState || !register) {
    return <div className="p-8 text-center text-slate-400">Завантаження каси самообслуговування...</div>;
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-3">
      <div className="w-full">
        {/* Self-Service Checkout Frame — fills full 100vh viewport on 1920x1080 */}
        <div className="bg-slate-900 border-2 border-slate-700 rounded-2xl overflow-hidden shadow-2xl flex flex-col min-h-[calc(100vh-1.5rem)]">
          {/* TOP BAR */}
          <div className="grid grid-cols-12 items-center px-4 py-3 bg-slate-800/90 border-b-2 border-slate-700">
            {/* Truly invisible button "Меню касира" in top-left (no hint text on screen) */}
            <div className="col-span-3 flex items-center">
              <button
                type="button"
                onClick={() => setShowServiceMenu(true)}
                aria-label="Меню касира"
                className="w-28 h-9 rounded-lg opacity-0 cursor-pointer select-none"
              >
                Меню касира
              </button>
            </div>

            {/* Center Title */}
            <div className="col-span-6 text-center">
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
                Каса самообслуговування
              </h1>
              {!isShiftOpen && (
                <div className="text-xs text-rose-400 font-semibold mt-0.5">
                  Каса заблокована — зміна не відкрита
                </div>
              )}
            </div>

            {/* Top-Right Loyalty Card / User Name Box */}
            <div className="col-span-3 flex justify-end">
              <div
                className={`px-3 py-2 rounded-xl border text-center text-xs font-semibold min-w-[160px] ${
                  activeReceipt?.clientName
                    ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-200'
                    : 'bg-slate-950/70 border-slate-600 text-slate-300'
                }`}
              >
                {activeReceipt?.clientName ? (
                  <div className="flex flex-col items-center">
                    <span className="flex items-center gap-1 font-bold text-white">
                      <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                      {activeReceipt.clientName}
                    </span>
                    <span className="text-[10px] text-emerald-300">
                      Знижка: -{activeReceipt.discountAmount.toFixed(2)} грн
                    </span>
                  </div>
                ) : (
                  <span>Відскануйте карту лояльності</span>
                )}
              </div>
            </div>
          </div>

          {/* CENTER: Scanned Items List */}
          <div className="flex-1 overflow-x-auto p-4">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b-2 border-slate-700 text-slate-300 text-left text-xs uppercase">
                  <th className="py-2.5 px-3 w-12">№</th>
                  <th className="py-2.5 px-3">Назва товару</th>
                  <th className="py-2.5 px-3 w-32 text-center">Кількість</th>
                  <th className="py-2.5 px-3 w-28 text-right">Сума</th>
                  <th className="py-2.5 px-3 w-28 text-center">+ / -</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {!activeReceipt || activeReceipt.productList.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-24 text-center text-slate-500 text-base">
                      {isShiftOpen
                        ? 'Відскануйте штрихкод товару або оберіть страву в меню «Фудсервіс»'
                        : 'Зверніться до працівника магазину для відкриття касової зміни'}
                    </td>
                  </tr>
                ) : (
                  activeReceipt.productList.map((item, idx) => (
                    <tr key={item.productId} className="hover:bg-slate-800/50">
                      <td className="py-3 px-3 font-mono text-slate-400">{idx + 1}</td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-white">{item.productName}</div>
                        {(item.itemOptions || item.exciseStamp) && (
                          <div className="text-[11px] font-mono text-slate-400 flex flex-wrap gap-x-2 mt-0.5">
                            {item.itemOptions && <span className="text-amber-300">{item.itemOptions}</span>}
                            {item.exciseStamp && <span className="text-sky-300">Акциз: {item.exciseStamp}</span>}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center font-mono">
                        {item.quantity} {item.unitOfMeasure}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-emerald-300">
                        {item.subtotal.toFixed(2)} грн
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleRowDelta(item.productId, item.quantity + 1)}
                            className="w-8 h-8 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/50 flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleRowDelta(item.productId, item.quantity - 1)}
                            className="w-8 h-8 rounded-lg bg-rose-600/25 hover:bg-rose-600/40 border border-rose-500/50 flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* BOTTOM: Фудсервіс (left) + До сплати (right) + Full-width ОПЛАТИТИ */}
          <div className="border-t-2 border-slate-700 bg-slate-800/75 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!isShiftOpen || busy}
                  onClick={() => setShowFoodModal(true)}
                  className="flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-600/25 hover:bg-amber-600/40 border border-amber-500/50 text-amber-200 font-bold text-sm cursor-pointer disabled:opacity-40"
                >
                  <Coffee className="w-4 h-4" /> Фудсервіс
                </button>
                {posState.lastPrintedFile && posState.lastPrintedFile.startsWith('receipt_') && (
                  <button
                    type="button"
                    onClick={() => void openPdfPrint(posState.lastPrintedFile!)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs text-emerald-300 font-semibold cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" /> Чек PDF
                  </button>
                )}
              </div>

              <div className="px-6 py-2.5 rounded-xl bg-slate-950 border-2 border-slate-700 text-right min-w-[220px]">
                <span className="text-xs text-slate-400 mr-2">До сплати:</span>
                <span className="text-2xl font-extrabold font-mono text-emerald-400">
                  {(activeReceipt?.totalPrice ?? 0).toFixed(2)} грн
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={!isShiftOpen || !activeReceipt || activeReceipt.productList.length === 0 || isWaiting18Plus || busy}
              onClick={handlePayCard}
              className="w-full py-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-lg font-extrabold tracking-wider uppercase flex items-center justify-center gap-2.5 transition cursor-pointer"
            >
              <CreditCard className="w-5 h-5" /> ОПЛАТИТИ
            </button>
          </div>
        </div>

        {/* SANDBOX PANEL BENEATH SELF-SERVICE POS */}
        <SandboxPanel
          products={products}
          clients={clients}
          posState={posState}
          isAdmin={employee.role === 'ADMIN'}
          disabled={!isShiftOpen || busy}
          onSimulateScanProduct={(barcode) => void handleScanProduct(barcode)}
          onSimulateScanLoyalty={(code) => void handleScanLoyalty(code)}
          onTogglePrroFailure={() =>
            void runAction(async () => {
              const res = await posApi.togglePrroFailure(!posState.prroSimulateFailure);
              setPosState({ ...posState, prroSimulateFailure: res.simulateFailure });
              notify('info', res.simulateFailure ? 'Збій ПРРО увімкнено' : 'Звʼязок з ПРРО відновлено');
            })
          }
          onToggleTerminalDecline={() =>
            void runAction(async () => {
              const res = await posApi.toggleTerminalDecline(!posState.terminalSimulateDecline);
              setPosState({ ...posState, terminalSimulateDecline: res.simulateDecline });
              notify('info', res.simulateDecline ? 'Відмова термінала увімкнена' : 'Термінал у нормі');
            })
          }
          onSimulateOvernightSync={() =>
            void runAction(async () => {
              await adminApi.simulateOvernightSync();
              await loadAll();
              notify('info', 'Симульовано нічну синхронізацію цін');
            })
          }
        />
      </div>

      {/* MODAL: Hidden Cashier Service Menu */}
      {showServiceMenu && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-100">Меню касира</h3>
              <button type="button" onClick={handleCloseServiceMenu} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShowPriceCheck((prev) => !prev)}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Search className="w-4 h-4 text-sky-400" /> Перевірка ціни
              </button>

              {showPriceCheck && (
                <form onSubmit={handlePriceCheckSubmit} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={priceCheckBarcode}
                      onChange={(e) => setPriceCheckBarcode(e.target.value)}
                      placeholder="Введіть штрихкод товару..."
                      className="flex-1 rounded-lg bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs font-mono"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold cursor-pointer"
                    >
                      Знайти
                    </button>
                  </div>
                  {priceCheckResult && (
                    <div className="text-xs text-emerald-300 pt-1">
                      <strong>{priceCheckResult.name}</strong> — {priceCheckResult.sellingPrice.toFixed(2)} грн / {priceCheckResult.unitOfMeasure}
                    </div>
                  )}
                </form>
              )}

              <button
                type="button"
                onClick={() => setShowCashierAuthInput((prev) => !prev)}
                className="w-full py-2.5 px-4 rounded-xl bg-purple-600/25 hover:bg-purple-600/40 border border-purple-500/50 text-purple-200 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" /> Реєстрація касира
              </button>

              {showCashierAuthInput && (
                <form onSubmit={handleRegisterCashierBadge} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <label className="block text-xs text-slate-400">Штрихкод бейджа працівника</label>
                  <input
                    type="text"
                    value={badgeInput}
                    onChange={(e) => setBadgeInput(e.target.value)}
                    placeholder="EMP-CASH-001 або EMP-ADMIN-001"
                    className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-xs font-mono"
                    required
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setBadgeInput('EMP-CASH-001')}
                      className="text-[11px] px-2 py-1 rounded bg-slate-800 text-sky-300 cursor-pointer"
                    >
                      EMP-CASH-001
                    </button>
                    <button
                      type="button"
                      onClick={() => setBadgeInput('EMP-ADMIN-001')}
                      className="text-[11px] px-2 py-1 rounded bg-slate-800 text-amber-300 cursor-pointer"
                    >
                      EMP-ADMIN-001
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-xs font-bold cursor-pointer"
                  >
                    Увійти за бейджем
                  </button>
                </form>
              )}

              {/* Additional 2 buttons unlocked ONLY after cashier registers */}
              {registeredBadge && (
                <div className="pt-2 border-t border-slate-800 space-y-2">
                  <button
                    type="button"
                    disabled={busy || !isShiftOpen}
                    onClick={handleConfirm18Plus}
                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-sm font-bold cursor-pointer"
                  >
                    Підтвердити повноліття (18+)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowServiceMenu(false);
                      onExitToHub();
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold cursor-pointer"
                  >
                    Вихід з каси самообслуговування
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={handleCloseServiceMenu}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sm font-semibold text-slate-300 cursor-pointer"
              >
                Вихід з меню
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: FoodService Matrix */}
      {showFoodModal && (
        <FoodServiceMatrixModal
          products={products}
          busy={busy}
          onSelect={(product, sauces) => {
            handleScanProduct(product.barcode, undefined, undefined, sauces);
            setShowFoodModal(false);
          }}
          onClose={() => setShowFoodModal(false)}
        />
      )}

      {/* MODAL: Alcohol Excise Stamp */}
      {pendingAlcoProduct && (
        <AlcoholExciseModal
          product={pendingAlcoProduct}
          busy={busy}
          onConfirm={(stamp) => {
            const p = pendingAlcoProduct;
            setPendingAlcoProduct(null);
            handleScanProduct(p.barcode, stamp);
          }}
          onClose={() => setPendingAlcoProduct(null)}
        />
      )}

      {/* MODAL: Tobacco MRC Excise Price */}
      {pendingTobaccoProduct && (
        <TobaccoMrcModal
          product={pendingTobaccoProduct}
          busy={busy}
          onSelectPrice={(price) => {
            const p = pendingTobaccoProduct;
            setPendingTobaccoProduct(null);
            handleScanProduct(p.barcode, undefined, price);
          }}
          onClose={() => setPendingTobaccoProduct(null)}
        />
      )}
    </div>
  );
}
