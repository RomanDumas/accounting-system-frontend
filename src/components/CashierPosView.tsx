import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Banknote,
  CreditCard,
  FileText,
  Minus,
  Plus,
  X,
} from 'lucide-react';
import {
  adminApi,
  catalogApi,
  getErrorMessage,
  loyaltyApi,
  openPdfPrint,
  posApi,
  warehouseApi,
} from '../api/client';
import type {
  CashDenomination,
  ClientDto,
  EmployeeDto,
  PaymentType,
  PosStateDto,
  ProductDto,
  ReceiptDto,
  WriteOffReason,
} from '../types/api';
import { AlcoholExciseModal, TobaccoMrcModal } from './ExcisePromptModals';
import { FoodServiceMatrixModal } from './FoodServiceMatrixModal';
import { SandboxPanel } from './SandboxPanel';

interface CashierPosViewProps {
  employee: EmployeeDto;
  onExitToHub: () => void;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}

const CASH_NOMINALS: Array<{ value: number; label: string }> = [
  { value: 1000, label: '1000 грн.' },
  { value: 500, label: '500 грн.' },
  { value: 200, label: '200 грн.' },
  { value: 100, label: '100 грн.' },
  { value: 50, label: '50 грн.' },
  { value: 20, label: '20 грн.' },
  { value: 10, label: '10 грн.' },
  { value: 5, label: '5 грн.' },
  { value: 2, label: '2 грн.' },
  { value: 1, label: '1 грн.' },
  { value: 0.5, label: '50 коп.' },
  { value: 0.25, label: '25 коп.' },
  { value: 0.1, label: '10 коп.' },
];

function formatClock(now: Date): { date: string; time: string } {
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    date: `${now.getFullYear()}:${pad(now.getMonth() + 1)}:${pad(now.getDate())}`,
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`,
  };
}

export function CashierPosView({ employee, onExitToHub, notify }: CashierPosViewProps) {
  const [posState, setPosState] = useState<PosStateDto | null>(null);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [clients, setClients] = useState<ClientDto[]>([]);
  const [clock, setClock] = useState(() => formatClock(new Date()));
  const [busy, setBusy] = useState(false);

  // Classic POS controls
  const [inputValue, setInputValue] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);

  // Modals
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentType>('CARD');
  const [cashTendered, setCashTendered] = useState('');

  const [showFoodModal, setShowFoodModal] = useState(false);
  const [showPostponedModal, setShowPostponedModal] = useState(false);
  const [postponedList, setPostponedList] = useState<ReceiptDto[]>([]);

  const [showCashMoveModal, setShowCashMoveModal] = useState<'IN' | 'OUT' | null>(null);
  const [cashMoveAmount, setCashMoveAmount] = useState('');
  const [cashMoveComment, setCashMoveComment] = useState('');

  const [showCashCountModal, setShowCashCountModal] = useState(false);
  const [denomCounts, setDenomCounts] = useState<Record<string, number>>(
    Object.fromEntries(CASH_NOMINALS.map((n) => [String(n.value), 0]))
  );

  const [showRegisterClientModal, setShowRegisterClientModal] = useState(false);
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('+380');

  const [showWriteOffModal, setShowWriteOffModal] = useState(false);
  const [woReason, setWoReason] = useState<WriteOffReason>('DAMAGED');
  const [woProductId, setWoProductId] = useState<number>(0);
  const [woQty, setWoQty] = useState('1');

  const [showReturnModal, setShowReturnModal] = useState(false);
  const [paidReceipts, setPaidReceipts] = useState<ReceiptDto[]>([]);
  const [selectedReturnReceipt, setSelectedReturnReceipt] = useState<ReceiptDto | null>(null);
  const [returnSelectedItems, setReturnSelectedItems] = useState<Record<number, boolean>>({});
  const [returnQuantities, setReturnQuantities] = useState<Record<number, string>>({});
  const [returnReason, setReturnReason] = useState('');

  const [pendingAlcoProduct, setPendingAlcoProduct] = useState<ProductDto | null>(null);
  const [pendingTobaccoProduct, setPendingTobaccoProduct] = useState<ProductDto | null>(null);

  useEffect(() => {
    const id = setInterval(() => setClock(formatClock(new Date())), 1000);
    return () => clearInterval(id);
  }, []);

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
      const firstStock = catalog.find((p) => p.productType !== 'FoodServiceProduct');
      if (firstStock) {
        setWoProductId((prev) => prev || firstStock.id);
      }
    } catch (err) {
      notify('error', getErrorMessage(err));
    }
  };

  useEffect(() => {
    void (async () => {
      try {
        await posApi.switchMode('CASHIER_MODE');
      } catch {
        // ignore if locked
      }
      await loadAll();
    })();
  }, []);

  const register = posState?.cashierRegister ?? null;
  const activeReceipt = register?.activeReceipt ?? null;
  const isShiftOpen = Boolean(posState?.activeShift);

  const stockProducts = useMemo(
    () => products.filter((p) => p.productType !== 'FoodServiceProduct'),
    [products]
  );

  const selectedWoProduct = useMemo(
    () => stockProducts.find((p) => p.id === woProductId) ?? null,
    [stockProducts, woProductId]
  );

  const totalCountedCash = useMemo(() => {
    return CASH_NOMINALS.reduce((acc, item) => {
      const cnt = denomCounts[String(item.value)] || 0;
      return acc + item.value * cnt;
    }, 0);
  }, [denomCounts]);

  const cashChangePreview = useMemo(() => {
    if (!activeReceipt) return null;
    const tendered = parseFloat(cashTendered);
    if (Number.isNaN(tendered)) return null;
    return tendered - activeReceipt.totalPrice;
  }, [cashTendered, activeReceipt]);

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

  // Shift toggle (open or close cashier shift WITHOUT Z-report or zeroing daily counters)
  const handleToggleShift = () =>
    runAction(async () => {
      if (!isShiftOpen) {
        await posApi.openShift();
        await loadAll();
        notify('success', 'Зміну відкрито');
        return;
      }
      if (posState?.activeShift) {
        await posApi.closeShift(posState.activeShift.id, []);
        setSelectedProductId(null);
        await loadAll();
        notify('success', 'Зміну касира закрито');
      }
    });

  const handleScanBarcode = (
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
      const updated = await posApi.scan('CASHIER_MODE', trimmed, exciseStamp, selectedExcisePrice, sauces);
      setPosState(updated);
      setInputValue('');
      const list = updated.cashierRegister.activeReceipt?.productList ?? [];
      if (list.length > 0) {
        setSelectedProductId(list[list.length - 1].productId);
      }
    });
  };

  const handleNumpad = (key: string) => {
    if (key === 'C') {
      setInputValue('');
      return;
    }
    if (key === '.' && inputValue.includes('.')) {
      return;
    }
    setInputValue((prev) => prev + key);
  };

  const handleApplyQuantity = () =>
    runAction(async () => {
      if (!selectedProductId) {
        notify('error', 'Спочатку оберіть рядок товару в таблиці чека');
        return;
      }
      const qty = parseFloat(inputValue);
      if (Number.isNaN(qty) || qty < 0) {
        notify('error', 'Введіть коректну кількість у поле вводу');
        return;
      }
      const updated = await posApi.changeQuantity('CASHIER_MODE', selectedProductId, qty);
      setPosState(updated);
      setInputValue('');
    });

  const handleRowDelta = (productId: number, newQty: number) =>
    runAction(async () => {
      const updated = await posApi.changeQuantity('CASHIER_MODE', productId, Math.max(0, Number(newQty.toFixed(3))));
      setPosState(updated);
    });

  const handleStornoSelected = () =>
    runAction(async () => {
      if (!selectedProductId) {
        notify('error', 'Оберіть позицію в чеку для сторно');
        return;
      }
      const updated = await posApi.storno('CASHIER_MODE', selectedProductId);
      setPosState(updated);
      setSelectedProductId(null);
      notify('info', 'Позицію видалено з чека (Сторно)');
    });

  const handlePostponeReceipt = () =>
    runAction(async () => {
      if (!activeReceipt) {
        notify('error', 'Немає відкритого чека для відкладення');
        return;
      }
      await posApi.postponeReceipt(activeReceipt.id);
      setSelectedProductId(null);
      await loadAll();
      notify('info', `Чек #${activeReceipt.id} відкладено`);
    });

  const handleOpenPostponed = () =>
    runAction(async () => {
      const list = await posApi.postponedReceipts();
      setPostponedList(list);
      setShowPostponedModal(true);
    });

  const handleResumeReceipt = (receiptId: number) =>
    runAction(async () => {
      await posApi.resumeReceipt(receiptId, 'CASHIER_MODE');
      setShowPostponedModal(false);
      await loadAll();
      notify('success', `Чек #${receiptId} відновлено в роботу`);
    });

  const handlePay = () =>
    runAction(async () => {
      if (!activeReceipt) return;
      const amount =
        paymentMethod === 'CASH'
          ? parseFloat(cashTendered || String(activeReceipt.totalPrice))
          : activeReceipt.totalPrice;
      const res = await posApi.pay('CASHIER_MODE', paymentMethod, amount);
      setPosState(res.state);
      setShowPaymentModal(false);
      setCashTendered('');
      setSelectedProductId(null);
      await loadAll();
      notify(
        res.receipt.receiptStatus === 'UNFISCALIZED_SUCCESS' ? 'info' : 'success',
        res.receipt.receiptStatus === 'UNFISCALIZED_SUCCESS'
          ? `Чек #${res.receipt.id} збережено офлайн (UNFISCALIZED_SUCCESS)`
          : `Чек #${res.receipt.id} оплачено (${res.receipt.fiscalNumber ?? 'PAID'})`
      );
    });

  const handleCashMovement = (e: FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(cashMoveAmount);
    if (Number.isNaN(amount) || amount <= 0) {
      notify('error', 'Введіть суму більшу за 0');
      return;
    }
    void runAction(async () => {
      if (showCashMoveModal === 'IN') {
        await posApi.cashIn(amount, cashMoveComment);
        notify('success', `Службове внесення ${amount.toFixed(2)} грн виконано`);
      } else {
        await posApi.cashOut(amount, cashMoveComment);
        notify('success', `Службове вилучення ${amount.toFixed(2)} грн виконано`);
      }
      setShowCashMoveModal(null);
      setCashMoveAmount('');
      setCashMoveComment('');
      await loadAll();
    });
  };

  const handleSaveCashCount = () =>
    runAction(async () => {
      const denoms: CashDenomination[] = CASH_NOMINALS.map((n) => ({
        nominal: n.value,
        count: denomCounts[String(n.value)] || 0,
      }));
      const res = await posApi.reconcileCash(denoms);
      setShowCashCountModal(false);
      notify(
        res.balanced ? 'success' : 'info',
        `Підрахунок готівки збережено: ${res.actualCash.toFixed(2)} грн (різниця з X-звітом: ${res.difference.toFixed(2)} грн)`
      );
    });

  const handleRegisterClient = (e: FormEvent) => {
    e.preventDefault();
    void runAction(async () => {
      const created = await loyaltyApi.register(clientName, clientPhone);
      setShowRegisterClientModal(false);
      setClientName('');
      setClientPhone('+380');
      await loadAll();
      notify('success', `Клієнта зареєстровано! Карта: ${created.loyaltyCardBarcode}`);
    });
  };

  const handleQuickWriteOff = (e: FormEvent) => {
    e.preventDefault();
    void runAction(async () => {
      await warehouseApi.createWriteOff(woReason, { [woProductId]: parseFloat(woQty) });
      setShowWriteOffModal(false);
      await loadAll();
      notify('success', 'Списання товару оформлено');
    });
  };

  const handleOpenReturnModal = () =>
    runAction(async () => {
      const all = await posApi.receipts();
      const eligible = all.filter(
        (r) => r.receiptStatus === 'PAID' || r.receiptStatus === 'UNFISCALIZED_SUCCESS'
      );
      setPaidReceipts(eligible);
      setSelectedReturnReceipt(null);
      setReturnSelectedItems({});
      setReturnQuantities({});
      setReturnReason('');
      setShowReturnModal(true);
    });

  const handleSelectReturnReceipt = (receipt: ReceiptDto) => {
    setSelectedReturnReceipt(receipt);
    const sel: Record<number, boolean> = {};
    const qtys: Record<number, string> = {};
    for (const item of receipt.productList) {
      sel[item.productId] = false;
      qtys[item.productId] = String(item.quantity);
    }
    setReturnSelectedItems(sel);
    setReturnQuantities(qtys);
  };

  const handleSubmitReturn = (e: FormEvent) => {
    e.preventDefault();
    if (!selectedReturnReceipt) return;
    const itemsMap: Record<number, number> = {};
    for (const item of selectedReturnReceipt.productList) {
      if (item.category === 'FAST_FOOD') continue;
      if (!returnSelectedItems[item.productId]) continue;
      const qty = parseFloat(returnQuantities[item.productId] ?? '0');
      if (Number.isNaN(qty) || qty <= 0 || qty > item.quantity + 0.0001) {
        notify('error', `Некоректна кількість повернення для «${item.productName}»`);
        return;
      }
      itemsMap[item.productId] = qty;
    }
    if (Object.keys(itemsMap).length === 0) {
      notify('error', 'Оберіть хоча б один товар для повернення (окрім фудсервісу)');
      return;
    }
    void runAction(async () => {
      await posApi.processReturn(selectedReturnReceipt.id, itemsMap, returnReason);
      setShowReturnModal(false);
      setSelectedReturnReceipt(null);
      setReturnReason('');
      await loadAll();
      notify('success', `Повернення за чеком #${selectedReturnReceipt.id} оформлено`);
    });
  };

  const handleApplyLoyalty = (loyaltyBarcode: string) =>
    runAction(async () => {
      const updated = await posApi.applyLoyalty('CASHIER_MODE', loyaltyBarcode);
      setPosState(updated);
      notify('success', 'Карту лояльності застосовано (-5%)');
    });

  if (!posState || !register) {
    return <div className="p-8 text-center text-slate-400">Завантаження каси касира...</div>;
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-3">
      <div className="w-full">
        {/* Classic POS Frame — fills full 100vh viewport on 1920x1080 */}
        <div className="bg-slate-900 border-2 border-slate-700 rounded-2xl overflow-hidden shadow-2xl flex flex-col min-h-[calc(100vh-1.5rem)]">
          {/* TOP BAR */}
          <div className="grid grid-cols-12 items-center gap-2 px-4 py-2.5 bg-slate-800/90 border-b-2 border-slate-700">
            <div className="col-span-6 sm:col-span-3 flex flex-col items-start">
              <button
                type="button"
                disabled={busy}
                onClick={handleToggleShift}
                className={`px-5 py-1.5 rounded-lg border font-bold text-xs uppercase tracking-wide cursor-pointer transition ${
                  isShiftOpen
                    ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300 hover:bg-rose-600/25 hover:border-rose-500 hover:text-rose-200'
                    : 'bg-amber-600/25 border-amber-500 text-amber-200 hover:bg-emerald-600/30 hover:border-emerald-500'
                }`}
              >
                Зміна
              </button>
              <span
                className={`text-[11px] font-semibold mt-0.5 ${
                  isShiftOpen ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {isShiftOpen ? `Зміна відкрита (#${posState.activeShift?.id})` : 'Зміна закрита'}
              </span>
            </div>

            <div className="col-span-6 sm:col-span-3 text-sm font-bold text-slate-100">
              Магазин #1
              <div className="text-[11px] font-normal text-slate-400">
                Готівка: {register.currentCashBalance.toFixed(2)} грн
              </div>
            </div>

            <div className="col-span-6 sm:col-span-3 text-center font-mono text-xs leading-tight text-slate-200">
              <div>{clock.date}</div>
              <div className="text-sm font-bold text-emerald-300">{clock.time}</div>
            </div>

            <div className="col-span-6 sm:col-span-3 flex items-center justify-end gap-3">
              <div className="text-right">
                <div className="text-xs font-semibold text-slate-100">{employee.name}</div>
                <div className="text-[10px] text-slate-400">{employee.role}</div>
              </div>
              <button
                type="button"
                onClick={onExitToHub}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold uppercase cursor-pointer"
              >
                Вихід
              </button>
            </div>
          </div>

          {/* CENTER: RECEIPT TABLE (LEFT) + TOTAL, INPUT, NUMPAD, ACTIONS (RIGHT) */}
          <div className="flex-1 grid grid-cols-1 lg:grid-cols-12">
            {/* LEFT: Receipt Table */}
            <div className="lg:col-span-7 border-b-2 lg:border-b-0 lg:border-r-2 border-slate-700 flex flex-col min-h-[420px]">
              <div className="overflow-x-auto flex-1">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-800/70 border-b border-slate-700 text-slate-300 text-left">
                      <th className="py-2.5 px-3 w-10">№</th>
                      <th className="py-2.5 px-3">Номенклатура</th>
                      <th className="py-2.5 px-3 w-36 text-center">Кількість</th>
                      <th className="py-2.5 px-3 w-20 text-right">Ціна</th>
                      <th className="py-2.5 px-3 w-24 text-right">Сума</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {!activeReceipt || activeReceipt.productList.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-20 text-center text-slate-500">
                          {isShiftOpen
                            ? 'Відскануйте товар або введіть штрихкод — чек відкриється автоматично'
                            : 'Натисніть кнопку «Зміна» у верхньому лівому куті, щоб відкрити зміну'}
                        </td>
                      </tr>
                    ) : (
                      activeReceipt.productList.map((item, idx) => {
                        const selected = selectedProductId === item.productId;
                        return (
                          <tr
                            key={item.productId}
                            onClick={() => setSelectedProductId(item.productId)}
                            className={`cursor-pointer transition ${
                              selected ? 'bg-emerald-500/20 text-white' : 'hover:bg-slate-800/60'
                            }`}
                          >
                            <td className="py-2.5 px-3 font-mono text-slate-400">{idx + 1}</td>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold">{item.productName}</div>
                              <div className="text-[10px] font-mono text-slate-400 flex flex-wrap gap-x-2">
                                <span>{item.barcode}</span>
                                {item.itemOptions && (
                                  <span className="text-amber-300">{item.itemOptions}</span>
                                )}
                                {item.exciseStamp && (
                                  <span className="text-sky-300">Акциз: {item.exciseStamp}</span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleRowDelta(item.productId, item.quantity - 1);
                                  }}
                                  className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 flex items-center justify-center cursor-pointer"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="font-mono font-semibold min-w-[3.5rem] text-center">
                                  {item.quantity} {item.unitOfMeasure}
                                </span>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleRowDelta(item.productId, item.quantity + 1);
                                  }}
                                  className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 flex items-center justify-center cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono">{item.unitPrice.toFixed(2)}</td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-300">
                              {item.subtotal.toFixed(2)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Footer info inside receipt area (loyalty / receipt PDF only — no Z-report text) */}
              {(activeReceipt?.clientName ||
                (posState.lastPrintedFile && posState.lastPrintedFile.startsWith('receipt_'))) && (
                <div className="px-3 py-2 bg-slate-950/50 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    {activeReceipt?.clientName && (
                      <span className="text-sky-300">
                        Лояльність: <strong>{activeReceipt.clientName}</strong> (-{activeReceipt.discountAmount.toFixed(2)} грн)
                      </span>
                    )}
                  </div>
                  {posState.lastPrintedFile && posState.lastPrintedFile.startsWith('receipt_') && (
                    <button
                      type="button"
                      onClick={() => void openPdfPrint(posState.lastPrintedFile!)}
                      className="flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-semibold cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" /> Друкувати чек PDF
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* RIGHT: Total Display, Return/Pay, Input, Numpad & Vertical Action Stack */}
            <div className="lg:col-span-5 p-4 flex flex-col gap-3 bg-slate-900">
              {/* Big Total */}
              <div className="rounded-xl bg-slate-950 border-2 border-slate-700 px-4 py-4">
                <div className="text-xs uppercase tracking-wider text-slate-400">До оплати</div>
                <div className="text-right font-mono text-5xl font-extrabold text-emerald-400">
                  {(activeReceipt?.totalPrice ?? 0).toFixed(2)}
                </div>
              </div>

              {/* Повернення & Оплата */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={!isShiftOpen || busy}
                  onClick={handleOpenReturnModal}
                  className="py-3.5 rounded-xl bg-amber-600/20 hover:bg-amber-600/35 border border-amber-500/60 text-amber-200 text-base font-bold disabled:opacity-40 cursor-pointer"
                >
                  Повернення
                </button>
                <button
                  type="button"
                  disabled={!isShiftOpen || !activeReceipt || activeReceipt.productList.length === 0 || busy}
                  onClick={() => {
                    setCashTendered(String(activeReceipt?.totalPrice ?? ''));
                    setShowPaymentModal(true);
                  }}
                  className="py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-base font-bold disabled:opacity-40 cursor-pointer"
                >
                  Оплата
                </button>
              </div>

              {/* Input field */}
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && inputValue.trim()) {
                    e.preventDefault();
                    void handleScanBarcode(inputValue);
                  }
                }}
                disabled={!isShiftOpen}
                placeholder="Ввід"
                className="w-full rounded-xl bg-slate-950 border-2 border-slate-700 px-4 py-3 text-lg font-mono text-white focus:outline-none focus:border-emerald-500 disabled:opacity-40"
              />

              {/* Numpad (left 3 cols) + Action Column (right) */}
              <div className="flex-1 grid grid-cols-4 gap-2.5 min-h-[260px]">
                <div className="col-span-3 grid grid-cols-3 grid-rows-4 gap-2.5">
                  {['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '.', 'C'].map((k) => (
                    <button
                      key={k}
                      type="button"
                      disabled={!isShiftOpen}
                      onClick={() => handleNumpad(k)}
                      className={`min-h-[3.5rem] h-full rounded-xl border text-2xl font-bold font-mono transition cursor-pointer disabled:opacity-40 ${
                        k === 'C'
                          ? 'bg-rose-600/25 border-rose-500/50 text-rose-200 hover:bg-rose-600/40'
                          : 'bg-slate-800 border-slate-700 text-slate-100 hover:bg-slate-700'
                      }`}
                    >
                      {k}
                    </button>
                  ))}
                </div>

                <div className="col-span-1 flex flex-col gap-1.5">
                  <button
                    type="button"
                    disabled={!isShiftOpen || busy}
                    onClick={handleApplyQuantity}
                    className="flex-1 rounded-lg bg-sky-600/25 hover:bg-sky-600/40 border border-sky-500/50 text-[11px] font-bold text-sky-200 px-1 cursor-pointer disabled:opacity-40"
                  >
                    Кількість
                  </button>
                  <button
                    type="button"
                    disabled={!isShiftOpen || !activeReceipt || busy}
                    onClick={handlePostponeReceipt}
                    className="flex-1 rounded-lg bg-amber-600/20 hover:bg-amber-600/35 border border-amber-500/50 text-[11px] font-bold text-amber-200 px-1 cursor-pointer disabled:opacity-40"
                  >
                    Відкласти чек
                  </button>
                  <button
                    type="button"
                    disabled={!isShiftOpen || busy}
                    onClick={handleOpenPostponed}
                    className="flex-1 rounded-lg bg-indigo-600/25 hover:bg-indigo-600/40 border border-indigo-500/50 text-[11px] font-bold text-indigo-200 px-1 cursor-pointer disabled:opacity-40"
                  >
                    Продовжити чек
                  </button>
                  <button
                    type="button"
                    disabled={!isShiftOpen || busy}
                    onClick={() => setShowWriteOffModal(true)}
                    className="flex-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-bold text-slate-200 px-1 cursor-pointer disabled:opacity-40"
                  >
                    Списати
                  </button>
                  <button
                    type="button"
                    disabled={!isShiftOpen || !selectedProductId || busy}
                    onClick={handleStornoSelected}
                    className="flex-1 rounded-lg bg-rose-600/25 hover:bg-rose-600/40 border border-rose-500/50 text-[11px] font-bold text-rose-200 px-1 cursor-pointer disabled:opacity-40"
                  >
                    Сторно
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* BOTTOM BAR */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 p-3 bg-slate-800/80 border-t-2 border-slate-700">
            <button
              type="button"
              disabled={!isShiftOpen || busy}
              onClick={() => setShowFoodModal(true)}
              className="py-2.5 px-3 rounded-xl bg-amber-600/20 hover:bg-amber-600/35 border border-amber-500/50 text-xs font-bold text-amber-200 cursor-pointer disabled:opacity-40"
            >
              Фудсервіс
            </button>
            <button
              type="button"
              disabled={!isShiftOpen || busy}
              onClick={() => setShowCashMoveModal('IN')}
              className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold cursor-pointer disabled:opacity-40"
            >
              Внесення готівки
            </button>
            <button
              type="button"
              disabled={!isShiftOpen || busy}
              onClick={() => setShowCashMoveModal('OUT')}
              className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold cursor-pointer disabled:opacity-40"
            >
              Вилучення готівки
            </button>
            <button
              type="button"
              disabled={!isShiftOpen || busy}
              onClick={() => setShowCashCountModal(true)}
              className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold cursor-pointer disabled:opacity-40"
            >
              Підрахунок готівки
            </button>
            <button
              type="button"
              disabled={!isShiftOpen || !inputValue.trim() || busy}
              onClick={() => handleScanBarcode(inputValue)}
              className="py-2.5 px-3 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/50 text-xs font-bold text-emerald-200 cursor-pointer disabled:opacity-40"
            >
              Штрих код
            </button>
            <button
              type="button"
              disabled={!isShiftOpen || busy}
              onClick={() => setShowRegisterClientModal(true)}
              className="py-3 px-3 rounded-xl bg-sky-600/25 hover:bg-sky-600/40 border border-sky-500/50 text-xs font-bold text-sky-200 cursor-pointer disabled:opacity-40"
            >
              Реєстрація клієнта
            </button>
          </div>
        </div>

        {/* SANDBOX PANEL BENEATH POS */}
        <SandboxPanel
          products={products}
          clients={clients}
          posState={posState}
          isAdmin={employee.role === 'ADMIN'}
          disabled={!isShiftOpen || busy}
          onSimulateScanProduct={(barcode) => void handleScanBarcode(barcode)}
          onSimulateScanLoyalty={(code) => void handleApplyLoyalty(code)}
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
              notify('info', 'Симульовано нічну синхронізацію цін із CentralNetworkServer');
            })
          }
        />
      </div>

      {/* MODAL: Payment Choice (Card / Cash with change) */}
      {showPaymentModal && activeReceipt && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Оплата чека #{activeReceipt.id}</h3>
              <button type="button" onClick={() => setShowPaymentModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-center py-2 bg-slate-950 rounded-xl border border-slate-800">
              <div className="text-xs text-slate-400">Сума до оплати</div>
              <div className="text-3xl font-bold font-mono text-emerald-400">
                {activeReceipt.totalPrice.toFixed(2)} грн
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPaymentMethod('CARD')}
                className={`py-3 rounded-xl border flex items-center justify-center gap-2 text-sm font-bold cursor-pointer ${
                  paymentMethod === 'CARD'
                    ? 'bg-emerald-600 border-emerald-400 text-white'
                    : 'bg-slate-800 border-slate-700 text-slate-300'
                }`}
              >
                <CreditCard className="w-4 h-4" /> Картка
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('CASH')}
                className={`py-3 rounded-xl border flex items-center justify-center gap-2 text-sm font-bold cursor-pointer ${
                  paymentMethod === 'CASH'
                    ? 'bg-amber-600 border-amber-400 text-white'
                    : 'bg-slate-800 border-slate-700 text-slate-300'
                }`}
              >
                <Banknote className="w-4 h-4" /> Готівка
              </button>
            </div>
            {paymentMethod === 'CASH' && (
              <div className="space-y-1.5">
                <label className="block text-xs text-slate-400">Внесена готівка (грн)</label>
                <input
                  type="number"
                  step="0.01"
                  value={cashTendered}
                  onChange={(e) => setCashTendered(e.target.value)}
                  className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm font-mono"
                />
                {cashChangePreview !== null && (
                  <p className={`text-xs font-semibold ${cashChangePreview >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
                    {cashChangePreview >= 0
                      ? `Решта: ${cashChangePreview.toFixed(2)} грн`
                      : `Недостатньо: ${Math.abs(cashChangePreview).toFixed(2)} грн`}
                  </p>
                )}
              </div>
            )}
            <button
              type="button"
              disabled={busy || (paymentMethod === 'CASH' && (cashChangePreview ?? -1) < 0)}
              onClick={handlePay}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-sm font-bold cursor-pointer"
            >
              Підтвердити оплату
            </button>
          </div>
        </div>
      )}

      {/* MODAL: FoodService Matrix */}
      {showFoodModal && (
        <FoodServiceMatrixModal
          products={products}
          busy={busy}
          onSelect={(product, sauces) => {
            handleScanBarcode(product.barcode, undefined, undefined, sauces);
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
            handleScanBarcode(p.barcode, stamp);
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
            handleScanBarcode(p.barcode, undefined, price);
          }}
          onClose={() => setPendingTobaccoProduct(null)}
        />
      )}

      {/* MODAL: Postponed Receipts */}
      {showPostponedModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Відкладені чеки ({postponedList.length})</h3>
              <button type="button" onClick={() => setShowPostponedModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {postponedList.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">Немає відкладених чеків</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {postponedList.map((r) => (
                  <div key={r.id} className="p-3 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold">Чек #{r.id} · {r.totalPrice.toFixed(2)} грн</div>
                      <div className="text-slate-400">
                        Позицій: {r.productList.length} · {r.creatingTime.replace('T', ' ').slice(0, 19)}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleResumeReceipt(r.id)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 font-semibold cursor-pointer"
                    >
                      Продовжити
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: Cash Count (13 nominals: 1000 грн .. 10 коп) */}
      {showCashCountModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Підрахунок готівки в касі</h3>
              <button type="button" onClick={() => setShowCashCountModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto border border-slate-700 rounded-lg">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-800 text-slate-300 border-b border-slate-700">
                    <th className="py-1.5 px-2.5 text-center w-10">№</th>
                    <th className="py-1.5 px-2.5 text-left">Банкнота / Монета</th>
                    <th className="py-1.5 px-2.5 text-right w-28">Кількість</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {CASH_NOMINALS.map((nom, idx) => (
                    <tr key={nom.value} className="hover:bg-slate-800/40">
                      <td className="py-1 px-2.5 text-center font-mono text-slate-400">{idx + 1}</td>
                      <td className="py-1 px-2.5 font-semibold">{nom.label}</td>
                      <td className="py-1 px-2.5 text-right">
                        <input
                          type="number"
                          min="0"
                          value={denomCounts[String(nom.value)] ?? 0}
                          onChange={(e) =>
                            setDenomCounts((prev) => ({
                              ...prev,
                              [String(nom.value)]: Math.max(0, parseInt(e.target.value || '0', 10)),
                            }))
                          }
                          className="w-20 rounded bg-slate-950 border border-slate-700 px-2 py-0.5 text-right font-mono"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-center space-y-1">
              <div className="text-sm font-bold text-amber-300">
                Загальна сума: {totalCountedCash.toFixed(2)} грн
              </div>
              <div className="text-xs font-semibold text-emerald-300">
                Сума згідно X-звіту: {register.currentCashBalance.toFixed(2)} грн
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={handleSaveCashCount}
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold cursor-pointer"
              >
                Зберегти
              </button>
              <button
                type="button"
                onClick={() => setShowCashCountModal(false)}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Закрити
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Cash-In / Cash-Out */}
      {showCashMoveModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form onSubmit={handleCashMovement} className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">
                {showCashMoveModal === 'IN' ? 'Внесення готівки' : 'Вилучення готівки'}
              </h3>
              <button type="button" onClick={() => setShowCashMoveModal(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Сума (грн)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={cashMoveAmount}
                onChange={(e) => setCashMoveAmount(e.target.value)}
                className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm font-mono"
                required
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Коментар</label>
              <input
                type="text"
                value={cashMoveComment}
                onChange={(e) => setCashMoveComment(e.target.value)}
                className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-xs"
                placeholder="Наприклад: розмінна монета"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold cursor-pointer"
            >
              Підтвердити
            </button>
          </form>
        </div>
      )}

      {/* MODAL: Register Client (2 inputs: Name + Phone) */}
      {showRegisterClientModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form onSubmit={handleRegisterClient} className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Реєстрація клієнта</h3>
              <button type="button" onClick={() => setShowRegisterClientModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Імʼя</label>
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-xs"
                required
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Номер телефону</label>
              <input
                type="text"
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-xs font-mono"
                required
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold cursor-pointer"
            >
              Зареєструвати
            </button>
          </form>
        </div>
      )}

      {/* MODAL: Quick Write-Off */}
      {showWriteOffModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form onSubmit={handleQuickWriteOff} className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Швидке списання товару</h3>
              <button type="button" onClick={() => setShowWriteOffModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Причина</label>
              <select
                value={woReason}
                onChange={(e) => setWoReason(e.target.value as WriteOffReason)}
                className="w-full rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-2 text-xs"
              >
                <option value="DAMAGED">DAMAGED (Пошкоджено)</option>
                <option value="EXPIRED">EXPIRED (Протерміновано)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Товар</label>
              <select
                value={woProductId}
                onChange={(e) => setWoProductId(Number(e.target.value))}
                className="w-full rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-2 text-xs"
              >
                {stockProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.unitOfMeasure}) — залишок: {p.stockQuantity} {p.unitOfMeasure}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Кількість</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  value={woQty}
                  onChange={(e) => setWoQty(e.target.value)}
                  className="flex-1 rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-xs font-mono"
                  required
                />
                <span className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-bold text-emerald-300">
                  {selectedWoProduct?.unitOfMeasure ?? 'шт'}
                </span>
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-bold cursor-pointer"
            >
              Списати
            </button>
          </form>
        </div>
      )}

      {/* MODAL: Product Return (Step 1: Select Receipt -> Step 2: Select Returnable Items) */}
      {showReturnModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4 max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {selectedReturnReceipt && (
                  <button
                    type="button"
                    onClick={() => setSelectedReturnReceipt(null)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                    title="Назад до списку чеків"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                )}
                <h3 className="text-base font-bold">
                  {selectedReturnReceipt
                    ? `Повернення за чеком #${selectedReturnReceipt.id}`
                    : 'Оформлення повернення — оберіть чек'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowReturnModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {paidReceipts.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">Немає оплачених чеків для повернення</p>
            ) : !selectedReturnReceipt ? (
              <div className="space-y-2 overflow-y-auto pr-1">
                {paidReceipts.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => handleSelectReturnReceipt(r)}
                    className="w-full text-left p-3.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 hover:border-amber-500/60 flex items-center justify-between gap-3 transition cursor-pointer"
                  >
                    <div>
                      <div className="text-sm font-bold text-white">
                        Чек #{r.id} · <span className="text-emerald-400">{r.totalPrice.toFixed(2)} грн</span>
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {r.creatingTime.replace('T', ' ').slice(0, 19)} · Оплата: {r.paymentType ?? '—'} · Позицій:{' '}
                        {r.productList.length}
                      </div>
                    </div>
                    <span className="px-3 py-1 rounded-lg bg-amber-600/20 border border-amber-500/40 text-amber-200 text-xs font-semibold shrink-0">
                      Відкрити чек →
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <form onSubmit={handleSubmitReturn} className="space-y-4 overflow-y-auto pr-1">
                <div className="text-xs text-slate-400">
                  Оберіть товари, які покупець повертає. Позиції категорії <strong className="text-amber-300">Фудсервіс</strong>{' '}
                  поверненню не підлягають.
                </div>

                <div className="space-y-2">
                  {selectedReturnReceipt.productList.map((item) => {
                    const isFastFood = item.category === 'FAST_FOOD';
                    const checked = Boolean(returnSelectedItems[item.productId]);
                    return (
                      <div
                        key={item.id}
                        className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs ${
                          isFastFood
                            ? 'bg-slate-950/60 border-slate-800 opacity-60'
                            : checked
                              ? 'bg-amber-500/15 border-amber-500/60'
                              : 'bg-slate-800/70 border-slate-700'
                        }`}
                      >
                        <label className="flex items-center gap-2.5 flex-1 min-w-[200px] cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={isFastFood}
                            checked={checked}
                            onChange={(e) =>
                              setReturnSelectedItems((prev) => ({
                                ...prev,
                                [item.productId]: e.target.checked,
                              }))
                            }
                          />
                          <div>
                            <div className="font-semibold text-white">{item.productName}</div>
                            <div className="text-[11px] text-slate-400">
                              Куплено: {item.quantity} {item.unitOfMeasure} × {item.unitPrice.toFixed(2)} грн ={' '}
                              {item.subtotal.toFixed(2)} грн
                            </div>
                          </div>
                        </label>

                        {isFastFood ? (
                          <span className="px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30 text-[11px] font-semibold text-rose-300">
                            Фудсервіс — не підлягає поверненню
                          </span>
                        ) : (
                          checked && (
                            <div className="flex items-center gap-1.5">
                              <span className="text-slate-400">Повернути:</span>
                              <input
                                type="number"
                                step="any"
                                min="0.01"
                                max={item.quantity}
                                value={returnQuantities[item.productId] ?? String(item.quantity)}
                                onChange={(e) =>
                                  setReturnQuantities((prev) => ({
                                    ...prev,
                                    [item.productId]: e.target.value,
                                  }))
                                }
                                className="w-20 rounded-lg bg-slate-950 border border-slate-600 px-2 py-1 text-right font-mono"
                              />
                              <span className="font-semibold text-emerald-300">{item.unitOfMeasure}</span>
                            </div>
                          )
                        )}
                      </div>
                    );
                  })}
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Причина повернення</label>
                  <input
                    type="text"
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                    className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-xs"
                    placeholder="Наприклад: відмова покупця"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer disabled:opacity-40"
                >
                  Оформити повернення обраних позицій
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
