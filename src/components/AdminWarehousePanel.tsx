import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  Banknote,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileBarChart2,
  FileDown,
  FileText,
  PackagePlus,
  Plus,
  Printer,
  Receipt as ReceiptIcon,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import {
  adminApi,
  catalogApi,
  directoryApi,
  extractProblematicReceipts,
  getErrorMessage,
  openPdfFromEndpoint,
  openPdfPrint,
  posApi,
  priceTagApi,
  warehouseApi,
} from '../api/client';
import type {
  CashOperationDto,
  EmployeeDto,
  FiscalReportDto,
  InventoryActDto,
  PriceTagDto,
  ProductCategory,
  ProductDto,
  ReceiptDto,
  ReceiptStatus,
  SalesAnalytics,
  ShiftDto,
  StockTransferDto,
  StoreDto,
  SupplierDto,
  SupplyOrderDto,
  WriteOffDto,
  WriteOffReason,
} from '../types/api';

export type AdminTabKey =
  | 'inventory'
  | 'supplies'
  | 'transfers'
  | 'writeoffs'
  | 'pricetags'
  | 'encashment'
  | 'reports'
  | 'receipts'
  | 'analytics';

interface AdminWarehousePanelProps {
  employee: EmployeeDto;
  initialTab: AdminTabKey;
  onBackToHub: () => void;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}

const ALL_CATEGORIES: ProductCategory[] = [
  'DAIRY',
  'MEAT',
  'SNACKS',
  'ALCOHOL',
  'TABACCO',
  'FAST_FOOD',
];

const RECEIPT_STATUSES: ReceiptStatus[] = [
  'PAID',
  'UNFISCALIZED_SUCCESS',
  'RETURNED',
  'POSTPONED',
  'CANCELLED',
  'VOIDED',
  'DRAFT',
];

function todayLocalIso(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function AdminWarehousePanel({
  employee,
  initialTab,
  onBackToHub,
  notify,
}: AdminWarehousePanelProps) {
  const isAdmin = employee.role === 'ADMIN';
  const [tab, setTab] = useState<AdminTabKey>(initialTab);
  const [busy, setBusy] = useState(false);

  const [products, setProducts] = useState<ProductDto[]>([]);
  const [stores, setStores] = useState<StoreDto[]>([]);
  const stockProducts = useMemo(
    () => products.filter((p) => p.productType !== 'FoodServiceProduct'),
    [products]
  );

  // Inventory
  const [inventoryActs, setInventoryActs] = useState<InventoryActDto[]>([]);
  const [invCategory, setInvCategory] = useState<ProductCategory>('DAIRY');
  const [invCounts, setInvCounts] = useState<Record<number, Record<number, string>>>({});

  // Supplies (multi-item + supplier assortment + min date today)
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [supplierProducts, setSupplierProducts] = useState<ProductDto[]>([]);
  const [supplyOrders, setSupplyOrders] = useState<SupplyOrderDto[]>([]);
  const [supSupplierId, setSupSupplierId] = useState<number>(0);
  const [supDate, setSupDate] = useState<string>(todayLocalIso());
  const [supSelectedProductId, setSupSelectedProductId] = useState<number>(0);
  const [supSelectedQty, setSupSelectedQty] = useState<string>('10');
  const [supDraftItems, setSupDraftItems] = useState<Array<{ product: ProductDto; quantity: number }>>([]);

  // Transfers (store dropdowns + multi-item)
  const [transfers, setTransfers] = useState<StockTransferDto[]>([]);
  const [trSourceId, setTrSourceId] = useState<number>(2);
  const [trTargetId, setTrTargetId] = useState<number>(1);
  const [trSelectedProductId, setTrSelectedProductId] = useState<number>(0);
  const [trSelectedQty, setTrSelectedQty] = useState<string>('5');
  const [trDraftItems, setTrDraftItems] = useState<Array<{ product: ProductDto; quantity: number }>>([]);
  const [trReceived, setTrReceived] = useState<Record<number, Record<number, string>>>({});

  // Write-offs
  const [writeOffs, setWriteOffs] = useState<WriteOffDto[]>([]);
  const [woReason, setWoReason] = useState<WriteOffReason>('EXPIRED');
  const [woProductId, setWoProductId] = useState<number>(0);
  const [woQty, setWoQty] = useState<string>('1');

  // Price Tags (search by barcode or name)
  const [overnightProducts, setOvernightProducts] = useState<ProductDto[]>([]);
  const [tagHistory, setTagHistory] = useState<PriceTagDto[]>([]);
  const [selectedTagProductIds, setSelectedTagProductIds] = useState<number[]>([]);
  const [tagSearchMode, setTagSearchMode] = useState<'name' | 'barcode'>('name');
  const [tagSearchQuery, setTagSearchQuery] = useState('');

  // Admin Encashment
  const [expectedCashBalance, setExpectedCashBalance] = useState<number>(0);
  const [manualEncashAmount, setManualEncashAmount] = useState<string>('');
  const [manualEncashComment, setManualEncashComment] = useState<string>('');
  const [encashments, setEncashments] = useState<CashOperationDto[]>([]);

  // Fiscal Reports (X / Z)
  const [fiscalReports, setFiscalReports] = useState<FiscalReportDto[]>([]);
  const [problematicReceipts, setProblematicReceipts] = useState<ReceiptDto[]>([]);
  const [showProblematicModal, setShowProblematicModal] = useState(false);

  // Receipts, Shifts & Prints
  const [receipts, setReceipts] = useState<ReceiptDto[]>([]);
  const [expandedReceiptId, setExpandedReceiptId] = useState<number | null>(null);
  const [statusEdits, setStatusEdits] = useState<Record<number, ReceiptStatus>>({});
  const [shifts, setShifts] = useState<ShiftDto[]>([]);
  const [shiftEdits, setShiftEdits] = useState<Record<number, { start: string; end: string }>>({});
  const [prints, setPrints] = useState<string[]>([]);

  // Analytics
  const [analytics, setAnalytics] = useState<SalesAnalytics | null>(null);
  const [employeesList, setEmployeesList] = useState<EmployeeDto[]>([]);
  const [analyticsStart, setAnalyticsStart] = useState<string>('');
  const [analyticsEnd, setAnalyticsEnd] = useState<string>('');
  const [analyticsEmployeeId, setAnalyticsEmployeeId] = useState<string>('');
  const [analyticsCategory, setAnalyticsCategory] = useState<string>('');
  const [analyticsSearch, setAnalyticsSearch] = useState<string>('');

  const selectedSupProduct = useMemo(
    () => supplierProducts.find((p) => p.id === supSelectedProductId) ?? null,
    [supplierProducts, supSelectedProductId]
  );
  const selectedTrProduct = useMemo(
    () => stockProducts.find((p) => p.id === trSelectedProductId) ?? null,
    [stockProducts, trSelectedProductId]
  );
  const selectedWoProduct = useMemo(
    () => stockProducts.find((p) => p.id === woProductId) ?? null,
    [stockProducts, woProductId]
  );

  const storeNameById = useMemo(() => {
    const map = new Map<number, string>();
    stores.forEach((s) => map.set(s.id, s.name));
    return map;
  }, [stores]);

  const filteredTagProducts = useMemo(() => {
    const q = tagSearchQuery.trim().toLowerCase();
    return products
      .filter((p) => p.sellable)
      .filter((p) => {
        if (!q) return true;
        return tagSearchMode === 'barcode'
          ? p.barcode.toLowerCase().includes(q)
          : p.name.toLowerCase().includes(q);
      });
  }, [products, tagSearchQuery, tagSearchMode]);

  const runAction = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      const probs = extractProblematicReceipts(err);
      if (probs && probs.length > 0) {
        setProblematicReceipts(probs);
        setShowProblematicModal(true);
      } else {
        notify('error', getErrorMessage(err));
      }
    } finally {
      setBusy(false);
    }
  };

  const loadBase = async () => {
    try {
      const [prods, storeList] = await Promise.all([catalogApi.products(), directoryApi.stores()]);
      setProducts(prods);
      setStores(storeList);
      const firstStock = prods.find((p) => p.productType !== 'FoodServiceProduct');
      if (firstStock) {
        setTrSelectedProductId((prev) => prev || firstStock.id);
        setWoProductId((prev) => prev || firstStock.id);
      }
      if (storeList.length >= 2) {
        setTrSourceId((prev) => (storeList.some((s) => s.id === prev) ? prev : storeList[1].id));
        setTrTargetId((prev) => (storeList.some((s) => s.id === prev) ? prev : storeList[0].id));
      }
    } catch (err) {
      notify('error', getErrorMessage(err));
    }
  };

  const loadSupplierAssortment = async (supplierId: number) => {
    if (!supplierId) return;
    try {
      const list = await directoryApi.supplierProducts(supplierId);
      setSupplierProducts(list);
      setSupDraftItems([]);
      setSupSelectedProductId(list.length > 0 ? list[0].id : 0);
    } catch (err) {
      notify('error', getErrorMessage(err));
    }
  };

  const loadTabData = async (activeTab: AdminTabKey) => {
    try {
      if (activeTab === 'inventory') {
        const acts = await warehouseApi.inventoryActs();
        setInventoryActs(acts);
        const initial: Record<number, Record<number, string>> = {};
        for (const act of acts) {
          initial[act.id] = {};
          for (const line of act.lines) {
            initial[act.id][line.productId] = String(line.actualQuantity ?? line.expectedQuantity);
          }
        }
        setInvCounts(initial);
      } else if (activeTab === 'supplies') {
        const [sups, orders] = await Promise.all([
          warehouseApi.suppliers(),
          warehouseApi.supplyOrders(),
        ]);
        setSuppliers(sups);
        setSupplyOrders(orders);
        if (sups.length > 0) {
          const targetId = supSupplierId || sups[0].id;
          setSupSupplierId(targetId);
          await loadSupplierAssortment(targetId);
        }
      } else if (activeTab === 'transfers') {
        const list = await warehouseApi.transfers();
        setTransfers(list);
        const initRec: Record<number, Record<number, string>> = {};
        for (const tr of list) {
          initRec[tr.id] = {};
          for (const item of tr.sentItems) {
            initRec[tr.id][item.productId] = String(item.quantity);
          }
        }
        setTrReceived(initRec);
      } else if (activeTab === 'writeoffs') {
        setWriteOffs(await warehouseApi.writeOffs());
      } else if (activeTab === 'pricetags') {
        const [ov, hist] = await Promise.all([priceTagApi.overnight(), priceTagApi.history()]);
        setOvernightProducts(ov);
        setTagHistory(hist);
      } else if (activeTab === 'encashment' && isAdmin) {
        const [state, hist] = await Promise.all([posApi.state(), adminApi.encashments()]);
        setExpectedCashBalance(state.cashierRegister.currentCashBalance);
        setEncashments(hist);
      } else if (activeTab === 'reports') {
        const rep = await posApi.reports();
        setFiscalReports(rep);
      } else if (activeTab === 'receipts') {
        const [rcpts, sh, pr] = await Promise.all([
          posApi.receipts(),
          posApi.shifts(),
          adminApi.prints(),
        ]);
        setReceipts(rcpts);
        setShifts(sh);
        setPrints(pr);
        const stMap: Record<number, ReceiptStatus> = {};
        rcpts.forEach((r) => {
          stMap[r.id] = r.receiptStatus;
        });
        setStatusEdits(stMap);
        const shMap: Record<number, { start: string; end: string }> = {};
        sh.forEach((s) => {
          shMap[s.id] = {
            start: s.startDateTime.slice(0, 16),
            end: s.endDateTime ? s.endDateTime.slice(0, 16) : '',
          };
        });
        setShiftEdits(shMap);
      } else if (activeTab === 'analytics' && isAdmin) {
        const [data, emps] = await Promise.all([
          adminApi.analytics({
            start: analyticsStart ? `${analyticsStart}:00` : undefined,
            end: analyticsEnd ? `${analyticsEnd}:00` : undefined,
            employeeId: analyticsEmployeeId ? Number(analyticsEmployeeId) : undefined,
            category: analyticsCategory ? (analyticsCategory as ProductCategory) : undefined,
            search: analyticsSearch.trim() || undefined,
          }),
          employeesList.length > 0 ? Promise.resolve(employeesList) : adminApi.employees(),
        ]);
        setAnalytics(data);
        setEmployeesList(emps);
      }
    } catch (err) {
      notify('error', getErrorMessage(err));
    }
  };

  useEffect(() => {
    void loadBase();
  }, []);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    void loadTabData(tab);
  }, [tab]);

  const tabs: Array<{ key: AdminTabKey; label: string; icon: typeof ClipboardList; adminOnly?: boolean }> = [
    { key: 'inventory', label: 'Інвентаризація', icon: ClipboardList, adminOnly: true },
    { key: 'supplies', label: 'Поставки', icon: PackagePlus, adminOnly: true },
    { key: 'transfers', label: 'Переміщення', icon: ArrowLeftRight, adminOnly: true },
    { key: 'writeoffs', label: 'Списання', icon: Trash2 },
    { key: 'pricetags', label: 'Цінники', icon: Printer },
    { key: 'encashment', label: 'Інкасація', icon: Banknote, adminOnly: true },
    { key: 'reports', label: 'Звіти (X / Z)', icon: FileBarChart2 },
    { key: 'receipts', label: 'Чеки, Зміни, PDF', icon: ReceiptIcon },
    { key: 'analytics', label: 'Аналітика', icon: BarChart3, adminOnly: true },
  ];

  const handleAddSupplyItem = () => {
    const product = supplierProducts.find((p) => p.id === supSelectedProductId);
    const qty = parseFloat(supSelectedQty);
    if (!product || Number.isNaN(qty) || qty <= 0) {
      notify('error', 'Оберіть товар і коректну кількість');
      return;
    }
    setSupDraftItems((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) => (i.product.id === product.id ? { ...i, quantity: i.quantity + qty } : i));
      }
      return [...prev, { product, quantity: qty }];
    });
  };

  const handleAddTransferItem = () => {
    const product = stockProducts.find((p) => p.id === trSelectedProductId);
    const qty = parseFloat(trSelectedQty);
    if (!product || Number.isNaN(qty) || qty <= 0) {
      notify('error', 'Оберіть товар і коректну кількість');
      return;
    }
    setTrDraftItems((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) => (i.product.id === product.id ? { ...i, quantity: i.quantity + qty } : i));
      }
      return [...prev, { product, quantity: qty }];
    });
  };

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-950 text-slate-100 flex">
      {/* Left Vertical Sidebar Navbar */}
      <aside className="w-60 shrink-0 bg-slate-900/80 border-r border-slate-800 p-3 flex flex-col justify-between gap-4 sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto">
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={onBackToHub}
            className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-100 cursor-pointer mb-3"
          >
            <ArrowLeft className="w-4 h-4" /> Головна
          </button>

          <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Розділи
          </div>

          {tabs
            .filter((t) => !t.adminOnly || isAdmin)
            .map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium text-left transition cursor-pointer ${
                    tab === t.key
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{t.label}</span>
                </button>
              );
            })}
        </div>

        <button
          type="button"
          onClick={() => {
            void loadBase();
            void loadTabData(tab);
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-300 cursor-pointer"
          title="Оновити дані"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Оновити дані
        </button>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 p-5 space-y-4">

        {/* TAB 1: INVENTORY */}
        {tab === 'inventory' && isAdmin && (
          <div className="space-y-4">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Категорія інвентаризації</label>
                <select
                  value={invCategory}
                  onChange={(e) => setInvCategory(e.target.value as ProductCategory)}
                  className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-xs"
                >
                  {ALL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(async () => {
                    await warehouseApi.initiateInventory(invCategory);
                    await loadTabData('inventory');
                    notify('success', `Акт інвентаризації для категорії ${invCategory} створено`);
                  })
                }
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold cursor-pointer"
              >
                Ініціювати акт інвентаризації
              </button>
            </div>

            {inventoryActs.map((act) => {
              const canEditCounts = act.status === 'DRAFT' || act.status === 'REJECTED';
              const canReview = act.status === 'PENDING_APPROVAL';
              return (
                <div key={act.id} className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold">
                        Акт #{act.id} · Категорія: <span className="text-emerald-400">{act.category}</span>
                      </h3>
                      <p className="text-xs text-slate-400">
                        Статус: <strong>{act.status}</strong> · Автор: {act.authorName} · Сума нестачі:{' '}
                        <strong className="text-rose-300">{act.shortageLoss.toFixed(2)} грн</strong>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void openPdfFromEndpoint(`/warehouse/inventory/${act.id}/pdf`)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-emerald-300 cursor-pointer"
                      >
                        <FileDown className="w-3.5 h-3.5" /> Експорт у PDF
                      </button>
                      {canEditCounts && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runAction(async () => {
                              const map: Record<number, number> = {};
                              for (const line of act.lines) {
                                map[line.productId] = parseFloat(invCounts[act.id]?.[line.productId] ?? '0');
                              }
                              await warehouseApi.submitInventoryCounts(act.id, map);
                              await loadTabData('inventory');
                              notify('success', 'Фактичні залишки внесено та звірено');
                            })
                          }
                          className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold cursor-pointer"
                        >
                          Зберегти підрахунок і звірити
                        </button>
                      )}
                      {canReview && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runAction(async () => {
                                await warehouseApi.rejectInventory(act.id);
                                await loadTabData('inventory');
                                notify('info', 'Акт відхилено на повторний перерахунок');
                              })
                            }
                            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600/80 hover:bg-amber-500 text-xs font-semibold cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Відхилити
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runAction(async () => {
                                await warehouseApi.confirmInventory(act.id);
                                await loadBase();
                                await loadTabData('inventory');
                                notify('success', 'Акт підтверджено: залишки перезаписано фактичними');
                              })
                            }
                            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Підтвердити (confirmAndApply)
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-left text-slate-400 border-b border-slate-800">
                          <th className="py-1.5">Товар</th>
                          <th className="py-1.5">Од.</th>
                          <th className="py-1.5">Обліковий залишок</th>
                          <th className="py-1.5">Фактичний залишок</th>
                          <th className="py-1.5">Розбіжність</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {act.lines.map((line) => (
                          <tr key={line.productId}>
                            <td className="py-2">
                              {line.productName} <span className="text-slate-500 font-mono">({line.barcode})</span>
                            </td>
                            <td className="py-2 text-slate-300 font-semibold">{line.unitOfMeasure}</td>
                            <td className="py-2 font-mono">{line.expectedQuantity} {line.unitOfMeasure}</td>
                            <td className="py-2">
                              {canEditCounts ? (
                                <input
                                  type="number"
                                  step="0.1"
                                  min="0"
                                  value={invCounts[act.id]?.[line.productId] ?? ''}
                                  onChange={(e) =>
                                    setInvCounts((prev) => ({
                                      ...prev,
                                      [act.id]: { ...prev[act.id], [line.productId]: e.target.value },
                                    }))
                                  }
                                  className="w-24 rounded bg-slate-800 border border-slate-700 px-2 py-1 font-mono"
                                />
                              ) : (
                                <span className="font-mono">{line.actualQuantity ?? '-'} {line.unitOfMeasure}</span>
                              )}
                            </td>
                            <td className={`py-2 font-mono ${line.discrepancy > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                              {(() => {
                                const rounded = Number(line.discrepancy.toFixed(3));
                                return rounded > 0 ? `-${rounded}` : `${rounded}`;
                              })()}{' '}
                              {line.unitOfMeasure}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 2: SUPPLY ORDERS (Supplier assortment + multi-item + min date today + PDF) */}
        {tab === 'supplies' && isAdmin && (
          <div className="space-y-4">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <h3 className="text-sm font-bold">Нове замовлення постачальнику (SupplyOrder)</h3>
              <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Постачальник</label>
                  <select
                    value={supSupplierId}
                    onChange={(e) => {
                      const id = Number(e.target.value);
                      setSupSupplierId(id);
                      void loadSupplierAssortment(id);
                    }}
                    className="w-full rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-2 text-xs"
                  >
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Очікувана дата (не в минулому)</label>
                  <input
                    type="date"
                    min={todayLocalIso()}
                    value={supDate}
                    onChange={(e) => setSupDate(e.target.value)}
                    className="w-full rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Товар з асортименту постачальника</label>
                  <select
                    value={supSelectedProductId}
                    onChange={(e) => setSupSelectedProductId(Number(e.target.value))}
                    className="w-full rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-2 text-xs"
                  >
                    {supplierProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.unitOfMeasure}) — залишок: {p.stockQuantity} {p.unitOfMeasure}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Кількість</label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      value={supSelectedQty}
                      onChange={(e) => setSupSelectedQty(e.target.value)}
                      className="flex-1 min-w-0 rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-2 text-xs font-mono"
                    />
                    <span className="px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-bold text-emerald-300 shrink-0">
                      {selectedSupProduct?.unitOfMeasure ?? 'шт'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!supSelectedProductId}
                  onClick={handleAddSupplyItem}
                  className="flex items-center justify-center gap-1 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Додати в список
                </button>
              </div>

              {supDraftItems.length > 0 && (
                <div className="border-t border-slate-800 pt-3 space-y-2">
                  <div className="text-xs font-semibold text-slate-300">
                    Позиції в замовленні ({supDraftItems.length}):
                  </div>
                  <div className="space-y-1.5">
                    {supDraftItems.map((item) => (
                      <div key={item.product.id} className="flex items-center justify-between bg-slate-800/70 rounded-lg px-3 py-1.5 text-xs">
                        <span>
                          {item.product.name} — <strong>{item.quantity} {item.product.unitOfMeasure}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setSupDraftItems((prev) => prev.filter((x) => x.product.id !== item.product.id))
                          }
                          className="text-rose-400 hover:text-rose-300 cursor-pointer"
                        >
                          Видалити
                        </button>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runAction(async () => {
                        const map: Record<number, number> = {};
                        supDraftItems.forEach((i) => {
                          map[i.product.id] = i.quantity;
                        });
                        await warehouseApi.createSupplyOrder(supSupplierId, supDate, map);
                        setSupDraftItems([]);
                        await loadTabData('supplies');
                        notify('success', 'Замовлення постачальнику створено');
                      })
                    }
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold cursor-pointer"
                  >
                    Сформувати поставку ({supDraftItems.length} поз.)
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              {supplyOrders.map((order) => (
                <div key={order.id} className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs space-y-1">
                    <div className="font-bold text-sm">
                      Замовлення #{order.id} · {order.supplier.name}{' '}
                      <span className="text-slate-400">(ЄДРПОУ: {order.supplier.edrpou})</span>
                    </div>
                    <div className="text-slate-400">
                      Очікувана доставка: {order.expectedDeliveryDate} · Статус:{' '}
                      <strong className="text-sky-300">{order.transferStatus}</strong>
                    </div>
                    <div className="text-slate-300">
                      Позиції:{' '}
                      {order.orderedItems
                        .map((i) => `${i.productName} × ${i.quantity} ${i.unitOfMeasure}`)
                        .join(', ')}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void openPdfFromEndpoint(`/warehouse/supplies/${order.id}/pdf`)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-emerald-300 cursor-pointer"
                    >
                      <FileDown className="w-3.5 h-3.5" /> Експорт у PDF
                    </button>
                    {order.transferStatus === 'IN_TRANSIT' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAction(async () => {
                            await warehouseApi.receiveSupply(order.id);
                            await loadBase();
                            await loadTabData('supplies');
                            notify('success', `Поставку #${order.id} оприбутковано`);
                          })
                        }
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold cursor-pointer"
                      >
                        <Truck className="w-4 h-4" /> Оприбуткувати
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: STOCK TRANSFERS (Store dropdowns + multi-item + PDF) */}
        {tab === 'transfers' && isAdmin && (
          <div className="space-y-4">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <h3 className="text-sm font-bold">Нове міжмагазинне переміщення (StockTransfer)</h3>
              <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Магазин-відправник</label>
                  <select
                    value={trSourceId}
                    onChange={(e) => setTrSourceId(Number(e.target.value))}
                    className="w-full rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-2 text-xs"
                  >
                    {stores.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Магазин-отримувач</label>
                  <select
                    value={trTargetId}
                    onChange={(e) => setTrTargetId(Number(e.target.value))}
                    className="w-full rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-2 text-xs"
                  >
                    {stores.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Товар</label>
                  <select
                    value={trSelectedProductId}
                    onChange={(e) => setTrSelectedProductId(Number(e.target.value))}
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
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      value={trSelectedQty}
                      onChange={(e) => setTrSelectedQty(e.target.value)}
                      className="flex-1 min-w-0 rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-2 text-xs font-mono"
                    />
                    <span className="px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-bold text-emerald-300 shrink-0">
                      {selectedTrProduct?.unitOfMeasure ?? 'шт'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!trSelectedProductId}
                  onClick={handleAddTransferItem}
                  className="flex items-center justify-center gap-1 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Додати в список
                </button>
              </div>

              {trDraftItems.length > 0 && (
                <div className="border-t border-slate-800 pt-3 space-y-2">
                  <div className="text-xs font-semibold text-slate-300">
                    Позиції для переміщення ({trDraftItems.length}):
                  </div>
                  <div className="space-y-1.5">
                    {trDraftItems.map((item) => (
                      <div key={item.product.id} className="flex items-center justify-between bg-slate-800/70 rounded-lg px-3 py-1.5 text-xs">
                        <span>
                          {item.product.name} — <strong>{item.quantity} {item.product.unitOfMeasure}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setTrDraftItems((prev) => prev.filter((x) => x.product.id !== item.product.id))
                          }
                          className="text-rose-400 hover:text-rose-300 cursor-pointer"
                        >
                          Видалити
                        </button>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runAction(async () => {
                        const map: Record<number, number> = {};
                        trDraftItems.forEach((i) => {
                          map[i.product.id] = i.quantity;
                        });
                        await warehouseApi.createTransfer(trSourceId, trTargetId, map);
                        setTrDraftItems([]);
                        await loadBase();
                        await loadTabData('transfers');
                        notify('success', 'Переміщення створено');
                      })
                    }
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold cursor-pointer"
                  >
                    Створити переміщення ({trDraftItems.length} поз.)
                  </button>
                </div>
              )}
            </div>

            {transfers.map((tr) => (
              <div key={tr.id} className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs">
                    <h3 className="text-sm font-bold">
                      Переміщення #{tr.id} ·{' '}
                      {storeNameById.get(tr.sourceStoreId) ?? `Магазин #${tr.sourceStoreId}`} →{' '}
                      {storeNameById.get(tr.targetStoreId) ?? `Магазин #${tr.targetStoreId}`}
                    </h3>
                    <p className="text-slate-400">
                      Статус: <strong className="text-amber-300">{tr.transferStatus}</strong>
                      {tr.resolution && <> · Рішення: <strong className="text-emerald-300">{tr.resolution}</strong></>}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void openPdfFromEndpoint(`/warehouse/transfers/${tr.id}/pdf`)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-emerald-300 cursor-pointer"
                    >
                      <FileDown className="w-3.5 h-3.5" /> Експорт у PDF
                    </button>

                    {tr.transferStatus === 'IN_TRANSIT' && tr.targetStoreId === 1 && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAction(async () => {
                            const map: Record<number, number> = {};
                            for (const item of tr.sentItems) {
                              map[item.productId] = parseFloat(trReceived[tr.id]?.[item.productId] ?? String(item.quantity));
                            }
                            await warehouseApi.receiveTransfer(tr.id, map);
                            await loadBase();
                            await loadTabData('transfers');
                            notify('info', `Переміщення #${tr.id} перевірено`);
                          })
                        }
                        className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold cursor-pointer"
                      >
                        Прийняти та звірити
                      </button>
                    )}

                    {tr.transferStatus === 'DISCREPANCY_FOUND' && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runAction(async () => {
                              await warehouseApi.resolveTransfer(tr.id, 'RETURN_TO_SENDER');
                              await loadBase();
                              await loadTabData('transfers');
                              notify('success', 'Розбіжність вирішено: RETURN_TO_SENDER');
                            })
                          }
                          className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-semibold cursor-pointer"
                        >
                          RETURN_TO_SENDER
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runAction(async () => {
                              await warehouseApi.resolveTransfer(tr.id, 'WRITE_OFF_AS_LOSS');
                              await loadBase();
                              await loadTabData('transfers');
                              notify('success', 'Розбіжність вирішено: WRITE_OFF_AS_LOSS');
                            })
                          }
                          className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold cursor-pointer"
                        >
                          WRITE_OFF_AS_LOSS
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="text-xs space-y-1.5">
                  {tr.sentItems.map((item) => (
                    <div key={item.productId} className="flex flex-wrap items-center justify-between gap-2 bg-slate-800/60 rounded-lg px-3 py-2">
                      <span>
                        {item.productName} · Відправлено: <strong>{item.quantity} {item.unitOfMeasure}</strong>
                      </span>
                      {tr.transferStatus === 'IN_TRANSIT' && tr.targetStoreId === 1 && (
                        <label className="flex items-center gap-2">
                          <span className="text-slate-400">Фактично отримано ({item.unitOfMeasure}):</span>
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            value={trReceived[tr.id]?.[item.productId] ?? item.quantity}
                            onChange={(e) =>
                              setTrReceived((prev) => ({
                                ...prev,
                                [tr.id]: { ...prev[tr.id], [item.productId]: e.target.value },
                              }))
                            }
                            className="w-20 rounded bg-slate-900 border border-slate-700 px-2 py-1 font-mono"
                          />
                        </label>
                      )}
                    </div>
                  ))}
                  {tr.discrepancyList.length > 0 && (
                    <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 p-2.5 text-rose-200">
                      Виявлені розбіжності:{' '}
                      {tr.discrepancyList
                        .map((d) => `${d.productName} (нестача: ${d.quantity} ${d.unitOfMeasure})`)
                        .join(', ')}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* TAB 4: WRITE-OFFS */}
        {tab === 'writeoffs' && (
          <div className="space-y-4">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Причина</label>
                <select
                  value={woReason}
                  onChange={(e) => setWoReason(e.target.value as WriteOffReason)}
                  className="w-full rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-2 text-xs"
                >
                  <option value="EXPIRED">EXPIRED (Протерміновано)</option>
                  <option value="DAMAGED">DAMAGED (Пошкоджено)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Товар / інгредієнт</label>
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
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    value={woQty}
                    onChange={(e) => setWoQty(e.target.value)}
                    className="flex-1 min-w-0 rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-2 text-xs font-mono"
                  />
                  <span className="px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-bold text-emerald-300 shrink-0">
                    {selectedWoProduct?.unitOfMeasure ?? 'шт'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                disabled={busy || !woProductId}
                onClick={() =>
                  runAction(async () => {
                    await warehouseApi.createWriteOff(woReason, { [woProductId]: parseFloat(woQty) });
                    await loadBase();
                    await loadTabData('writeoffs');
                    notify('success', 'Списання зафіксовано');
                  })
                }
                className="py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold cursor-pointer"
              >
                Оформити списання
              </button>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl divide-y divide-slate-800">
              {writeOffs.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">Документів списання ще немає</div>
              ) : (
                writeOffs.map((doc) => (
                  <div key={doc.id} className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-semibold">
                        Акт списання #{doc.id} · Причина: <span className="text-amber-300">{doc.reason}</span>
                      </div>
                      <div className="text-slate-400">
                        {doc.items
                          .map((i) => `${i.productName} × ${i.quantity} ${i.unitOfMeasure}`)
                          .join(', ')}{' '}
                        · Автор: {doc.authorName}
                      </div>
                    </div>
                    <div className="font-bold text-rose-400">Збиток: {doc.totalLossCost.toFixed(2)} грн</div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 5: PRICE TAGS (auto standard + small tobacco split into 2 PDFs when mixed) */}
        {tab === 'pricetags' && (
          <div className="space-y-4">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(async () => {
                    const job = await priceTagApi.printMorning();
                    await loadTabData('pricetags');
                    const files = job.fileNames && job.fileNames.length > 0 ? job.fileNames : [job.fileName];
                    notify(
                      'success',
                      files.length > 1
                        ? `Надруковано ${job.tags.length} ранкових цінників (2 PDF: стандартні + малі тютюнові)`
                        : `Надруковано ${job.tags.length} ранкових цінників`
                    );
                    for (const f of files) {
                      await openPdfPrint(f);
                    }
                  })
                }
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Друк ранкових цінників ({overnightProducts.length})
              </button>
              <span className="text-xs text-slate-400">
                Тютюнові вироби автоматично друкуються малим форматом (окремим PDF-документом).
              </span>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold">Пошук та вибірковий друк цінників</h3>
                <button
                  type="button"
                  disabled={busy || selectedTagProductIds.length === 0}
                  onClick={() =>
                    runAction(async () => {
                      const job = await priceTagApi.printCustom(selectedTagProductIds);
                      setSelectedTagProductIds([]);
                      await loadTabData('pricetags');
                      const files = job.fileNames && job.fileNames.length > 0 ? job.fileNames : [job.fileName];
                      notify(
                        'success',
                        files.length > 1
                          ? `Згенеровано 2 PDF-документи (стандартні + малі тютюнові)`
                          : `Згенеровано PDF: ${files[0]}`
                      );
                      for (const f of files) {
                        await openPdfPrint(f);
                      }
                    })
                  }
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-semibold cursor-pointer"
                >
                  Друкувати вибрані ({selectedTagProductIds.length})
                </button>
              </div>

              {/* Search bar with mode toggle: За назвою / За штрихкодом */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg bg-slate-800 p-1 border border-slate-700">
                  <button
                    type="button"
                    onClick={() => setTagSearchMode('name')}
                    className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                      tagSearchMode === 'name' ? 'bg-emerald-600 text-white' : 'text-slate-300'
                    }`}
                  >
                    За назвою
                  </button>
                  <button
                    type="button"
                    onClick={() => setTagSearchMode('barcode')}
                    className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                      tagSearchMode === 'barcode' ? 'bg-emerald-600 text-white' : 'text-slate-300'
                    }`}
                  >
                    За штрихкодом
                  </button>
                </div>
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={tagSearchQuery}
                    onChange={(e) => setTagSearchQuery(e.target.value)}
                    placeholder={
                      tagSearchMode === 'barcode'
                        ? 'Введіть штрихкод товару...'
                        : 'Введіть назву товару...'
                    }
                    className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {filteredTagProducts.map((p) => {
                  const checked = selectedTagProductIds.includes(p.id);
                  return (
                    <label
                      key={p.id}
                      className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border text-xs cursor-pointer ${
                        checked ? 'bg-emerald-500/15 border-emerald-500/50' : 'bg-slate-800/60 border-slate-700'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedTagProductIds((prev) =>
                              checked ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                            )
                          }
                        />
                        <span className="truncate">
                          <span className="block truncate font-medium">{p.name}</span>
                          <span className="text-[10px] font-mono text-slate-400">{p.barcode}</span>
                        </span>
                      </span>
                      <span className="font-mono text-emerald-300 shrink-0">
                        {p.sellingPrice.toFixed(2)} ₴ / {p.unitOfMeasure}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
              <h3 className="text-sm font-bold mb-2">Історія згенерованих цінників ({tagHistory.length})</h3>
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-800 text-xs">
                {tagHistory.map((t) => (
                  <div key={t.id} className="py-2 flex items-center justify-between">
                    <span>{t.name} <span className="text-slate-500 font-mono">({t.barcode})</span></span>
                    <span className="flex items-center gap-3">
                      <span className="text-slate-400">{t.tagSize}</span>
                      {t.morningReprint && <span className="text-amber-300">РАНКОВИЙ</span>}
                      <strong className="text-emerald-300">{t.price.toFixed(2)} ₴</strong>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: ADMIN ENCASHMENT */}
        {tab === 'encashment' && isAdmin && (
          <div className="space-y-4">
            {/* Quick Manual Encashment Amount Form */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold flex items-center gap-2 text-emerald-300">
                  <Banknote className="w-4 h-4" /> Ручна інкасація (ввести суму)
                </h3>
                <div className="text-xs text-slate-400">
                  Доступний залишок готівки в касі:{' '}
                  <strong className="text-amber-300">{expectedCashBalance.toFixed(2)} грн</strong>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Сума інкасації</label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      placeholder="0.00"
                      value={manualEncashAmount}
                      onChange={(e) => setManualEncashAmount(e.target.value)}
                      className="flex-1 min-w-0 rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-xs font-mono"
                    />
                    <span className="px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-bold text-amber-300">
                      грн
                    </span>
                  </div>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs text-slate-400 mb-1">Коментар / № сейф-пакета</label>
                  <input
                    type="text"
                    value={manualEncashComment}
                    onChange={(e) => setManualEncashComment(e.target.value)}
                    placeholder="Наприклад: Планова інкасація (пакет #45)"
                    className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-xs"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy || !manualEncashAmount.trim()}
                  onClick={() =>
                    runAction(async () => {
                      const amt = parseFloat(manualEncashAmount);
                      if (Number.isNaN(amt) || amt <= 0) {
                        notify('error', 'Введіть коректну суму інкасації (> 0)');
                        return;
                      }
                      await adminApi.performEncashment([], manualEncashComment || undefined, amt);
                      setManualEncashAmount('');
                      setManualEncashComment('');
                      await loadTabData('encashment');
                      notify('success', `Ручну інкасацію на ${amt.toFixed(2)} грн зафіксовано`);
                    })
                  }
                  className="py-2 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold cursor-pointer disabled:opacity-40"
                >
                  Зберегти інкасацію
                </button>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <h3 className="text-sm font-bold">Журнал проведених інкасацій ({encashments.length})</h3>
              {encashments.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">Інкасацій ще не зафіксовано</p>
              ) : (
                <div className="space-y-2 max-h-[460px] overflow-y-auto">
                  {encashments.map((op) => (
                    <div key={op.id} className="p-3 rounded-lg bg-slate-800/70 border border-slate-700 text-xs space-y-1">
                      <div className="flex justify-between font-semibold">
                        <span>Інкасація #{op.id} · {op.employeeName}</span>
                        <span className="text-emerald-300 font-mono">{op.amount.toFixed(2)} грн</span>
                      </div>
                      <div className="text-slate-400">
                        {op.createdAt.replace('T', ' ').slice(0, 19)} · Залишок до інкасації:{' '}
                        {(op.expectedAmount ?? 0).toFixed(2)} грн
                      </div>
                      {op.comment && <div className="text-slate-300">{op.comment}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB: FISCAL REPORTS (X-REPORT & Z-REPORT) */}
        {tab === 'reports' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-sky-300 flex items-center gap-2">
                  <FileBarChart2 className="w-4 h-4" /> Проміжний X-звіт
                </h3>
                <p className="text-xs text-slate-400">
                  Формує проміжний звіт за поточну зміну без обнулення денних лічильників каси та відкриває PDF.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAction(async () => {
                      const res = await posApi.xReport('CASHIER_MODE');
                      await loadTabData('reports');
                      notify('success', `X-звіт #${res.report.id} сформовано`);
                      if (res.pdfFileName) {
                        await openPdfPrint(res.pdfFileName);
                      }
                    })
                  }
                  className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer disabled:opacity-40"
                >
                  Сформувати X-звіт
                </button>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-amber-300 flex items-center gap-2">
                  <FileBarChart2 className="w-4 h-4" /> Фіскальний Z-звіт (закриття торгового дня)
                </h3>
                <p className="text-xs text-slate-400">
                  Перевіряє проблемні чеки, автоматично закриває всі відкриті зміни, формує Z-звіт та обнуляє денні лічильники.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAction(async () => {
                      const check = await posApi.zReportCheck();
                      if (!check.canClose && check.problematicReceipts.length > 0) {
                        setProblematicReceipts(check.problematicReceipts);
                        setShowProblematicModal(true);
                        notify('info', 'Знайдено непробиті або відкриті чеки. Опрацюйте їх перед Z-звітом.');
                        return;
                      }
                      const res = await posApi.zReport('CASHIER_MODE');
                      await loadTabData('reports');
                      notify('success', `Z-звіт #${res.report.id} сформовано, зміни закрито, лічильники обнулено`);
                      if (res.pdfFileName) {
                        await openPdfPrint(res.pdfFileName);
                      }
                    })
                  }
                  className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer disabled:opacity-40"
                >
                  Сформувати Z-звіт
                </button>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <h3 className="text-sm font-bold">Історія X- та Z-звітів ({fiscalReports.length})</h3>
              {fiscalReports.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">Звітів ще не сформовано</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-slate-400 border-b border-slate-800">
                        <th className="py-2 pr-2">№</th>
                        <th className="py-2 pr-2">Тип</th>
                        <th className="py-2 pr-2">Дата й час</th>
                        <th className="py-2 pr-2 text-right">Оборот</th>
                        <th className="py-2 pr-2 text-right">Готівка</th>
                        <th className="py-2 pr-2 text-right">Картка</th>
                        <th className="py-2 pr-2 text-right">Повернення</th>
                        <th className="py-2 text-right">ПДВ (20%)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {fiscalReports.map((rep) => (
                        <tr key={rep.id} className="hover:bg-slate-800/40">
                          <td className="py-2 pr-2 font-mono">#{rep.id}</td>
                          <td className="py-2 pr-2">
                            <span
                              className={`px-2 py-0.5 rounded font-mono text-[11px] font-bold ${
                                rep.reportType === 'Z_REPORT'
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                  : 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                              }`}
                            >
                              {rep.reportType}
                            </span>
                          </td>
                          <td className="py-2 pr-2 font-mono text-slate-400">
                            {rep.printDateTime.replace('T', ' ').slice(0, 19)}
                          </td>
                          <td className="py-2 pr-2 text-right font-mono font-bold text-emerald-300">
                            {rep.totalSales.toFixed(2)} ₴
                          </td>
                          <td className="py-2 pr-2 text-right font-mono">{rep.cashTotal.toFixed(2)} ₴</td>
                          <td className="py-2 pr-2 text-right font-mono">{rep.cardTotal.toFixed(2)} ₴</td>
                          <td className="py-2 pr-2 text-right font-mono text-rose-300">
                            {rep.returnsTotal.toFixed(2)} ₴
                          </td>
                          <td className="py-2 text-right font-mono text-slate-300">{rep.taxTotal.toFixed(2)} ₴</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 7: RECEIPTS, SHIFTS & PDF ARCHIVE */}
        {tab === 'receipts' && (
          <div className="space-y-4">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <h3 className="text-sm font-bold">Історія чеків {isAdmin && '(overrideReceiptStatus)'}</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-slate-400 border-b border-slate-800">
                      <th className="py-2">№</th>
                      <th className="py-2">Час</th>
                      <th className="py-2">Склад чека</th>
                      <th className="py-2">Сума</th>
                      <th className="py-2">Оплата</th>
                      <th className="py-2">Статус</th>
                      <th className="py-2">ФН ПРРО</th>
                      {isAdmin && <th className="py-2">Керування статусом</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {receipts.map((r) => {
                      const isExpanded = expandedReceiptId === r.id;
                      const colSpan = isAdmin ? 8 : 7;
                      return (
                        <Fragment key={r.id}>
                          <tr className="hover:bg-slate-800/40">
                            <td className="py-2 font-mono">#{r.id}</td>
                            <td className="py-2 text-slate-400">{r.creatingTime.replace('T', ' ').slice(0, 19)}</td>
                            <td className="py-2">
                              <button
                                type="button"
                                onClick={() => setExpandedReceiptId(isExpanded ? null : r.id)}
                                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition ${
                                  isExpanded
                                    ? 'bg-sky-600/25 border-sky-500 text-sky-200'
                                    : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                                }`}
                              >
                                {isExpanded
                                  ? `Сховати (${r.productList.length})`
                                  : `Переглянути (${r.productList.length} поз.)`}
                              </button>
                            </td>
                            <td className="py-2 font-semibold text-emerald-300">{r.totalPrice.toFixed(2)} грн</td>
                            <td className="py-2">{r.paymentType ?? '-'}</td>
                            <td className="py-2">
                              <span
                                className={`px-2 py-0.5 rounded border font-mono text-[11px] ${
                                  r.receiptStatus === 'RETURNED'
                                    ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                                    : r.receiptStatus === 'PAID'
                                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                                      : 'bg-slate-800 border-slate-700 text-slate-200'
                                }`}
                              >
                                {r.receiptStatus}
                              </span>
                            </td>
                            <td className="py-2 font-mono text-slate-400">{r.fiscalNumber ?? '-'}</td>
                            {isAdmin && (
                              <td className="py-2">
                                <div className="flex items-center gap-1.5">
                                  <select
                                    value={statusEdits[r.id] ?? r.receiptStatus}
                                    onChange={(e) =>
                                      setStatusEdits((prev) => ({
                                        ...prev,
                                        [r.id]: e.target.value as ReceiptStatus,
                                      }))
                                    }
                                    className="rounded bg-slate-800 border border-slate-700 px-2 py-1 text-[11px]"
                                  >
                                    {RECEIPT_STATUSES.map((s) => (
                                      <option key={s} value={s}>{s}</option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      runAction(async () => {
                                        await posApi.overrideReceiptStatus(r.id, statusEdits[r.id] ?? r.receiptStatus);
                                        await loadBase();
                                        await loadTabData('receipts');
                                        notify('success', `Статус чека #${r.id} оновлено`);
                                      })
                                    }
                                    className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-[11px] font-semibold cursor-pointer"
                                  >
                                    Зберегти
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                          {isExpanded && (
                            <tr className="bg-slate-950/70">
                              <td colSpan={colSpan} className="p-3.5">
                                <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3 space-y-2.5">
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 border-b border-slate-800 pb-2">
                                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                                      <span>
                                        Працівник: <strong className="text-slate-200">{r.employeeName ?? '—'}</strong>
                                      </span>
                                      {r.clientName && (
                                        <span>
                                          Клієнт: <strong className="text-sky-300">{r.clientName}</strong>
                                          {r.discountAmount > 0 && ` (знижка -${r.discountAmount.toFixed(2)} грн)`}
                                        </span>
                                      )}
                                      {r.paidAmount !== null && (
                                        <span>
                                          Внесено: <strong className="text-slate-200">{r.paidAmount.toFixed(2)} грн</strong>
                                          {r.changeAmount !== null && r.changeAmount > 0 &&
                                            ` · Решта: ${r.changeAmount.toFixed(2)} грн`}
                                        </span>
                                      )}
                                    </div>
                                    <span className="font-mono text-slate-500">Чек #{r.id}</span>
                                  </div>

                                  {r.productList.length === 0 ? (
                                    <div className="text-xs text-slate-500 py-2 text-center">У чеку немає товарів</div>
                                  ) : (
                                    <table className="w-full text-xs">
                                      <thead>
                                        <tr className="text-left text-slate-400 border-b border-slate-800">
                                          <th className="py-1.5 pr-2 w-8">№</th>
                                          <th className="py-1.5 pr-2">Товар</th>
                                          <th className="py-1.5 pr-2">Категорія</th>
                                          <th className="py-1.5 pr-2 text-right">Кількість</th>
                                          <th className="py-1.5 pr-2 text-right">Ціна</th>
                                          <th className="py-1.5 text-right">Сума</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-800/60">
                                        {r.productList.map((item, idx) => (
                                          <tr key={item.id}>
                                            <td className="py-1.5 pr-2 font-mono text-slate-500">{idx + 1}</td>
                                            <td className="py-1.5 pr-2">
                                              <div className="font-medium text-slate-100">{item.productName}</div>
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
                                            <td className="py-1.5 pr-2 font-mono text-[11px] text-slate-400">
                                              {item.category}
                                            </td>
                                            <td className="py-1.5 pr-2 text-right font-mono">
                                              {Number(item.quantity.toFixed(3))} {item.unitOfMeasure}
                                            </td>
                                            <td className="py-1.5 pr-2 text-right font-mono">
                                              {item.unitPrice.toFixed(2)} ₴
                                            </td>
                                            <td className="py-1.5 text-right font-mono font-bold text-emerald-300">
                                              {item.subtotal.toFixed(2)} ₴
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <Clock className="w-4 h-4 text-sky-400" /> Робочі зміни {isAdmin && '(editShiftTime)'}
                </h3>
                {isAdmin && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runAction(async () => {
                        await posApi.autoCloseShifts();
                        await loadTabData('receipts');
                        notify('info', 'AutoShiftCloser: усі відкриті зміни закрито');
                      })
                    }
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600/80 hover:bg-amber-500 text-xs font-semibold cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Запустити AutoShiftCloser
                  </button>
                )}
              </div>
              <div className="space-y-2">
                {shifts.map((s) => (
                  <div key={s.id} className="p-3 rounded-lg bg-slate-800/60 border border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span>Зміна <strong>#{s.id}</strong> (працівник #{s.employeeId})</span>
                    {isAdmin ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="datetime-local"
                          value={shiftEdits[s.id]?.start ?? ''}
                          onChange={(e) =>
                            setShiftEdits((prev) => ({
                              ...prev,
                              [s.id]: { ...prev[s.id], start: e.target.value },
                            }))
                          }
                          className="rounded bg-slate-900 border border-slate-700 px-2 py-1"
                        />
                        <span>→</span>
                        <input
                          type="datetime-local"
                          value={shiftEdits[s.id]?.end ?? ''}
                          onChange={(e) =>
                            setShiftEdits((prev) => ({
                              ...prev,
                              [s.id]: { ...prev[s.id], end: e.target.value },
                            }))
                          }
                          className="rounded bg-slate-900 border border-slate-700 px-2 py-1"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runAction(async () => {
                              const edit = shiftEdits[s.id];
                              await posApi.editShiftTime(
                                s.id,
                                `${edit.start}:00`,
                                edit.end ? `${edit.end}:00` : null
                              );
                              await loadTabData('receipts');
                              notify('success', `Час зміни #${s.id} оновлено`);
                            })
                          }
                          className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 font-semibold cursor-pointer"
                        >
                          Оновити час
                        </button>
                      </div>
                    ) : (
                      <span className="font-mono text-slate-400">
                        {s.startDateTime.replace('T', ' ').slice(0, 16)} → {s.endDateTime ? s.endDateTime.replace('T', ' ').slice(0, 16) : 'ВІДКРИТА'}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-400" /> Згенеровані PDF-документи (./output/prints)
              </h3>
              <div className="flex flex-wrap gap-2">
                {prints.length === 0 ? (
                  <span className="text-xs text-slate-500">PDF-файлів ще немає</span>
                ) : (
                  prints.map((file) => (
                    <button
                      key={file}
                      type="button"
                      onClick={() => void openPdfPrint(file)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-mono text-emerald-300 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" /> {file}
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 8: ANALYTICS */}
        {tab === 'analytics' && isAdmin && (
          <div className="space-y-4">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Початок періоду</label>
                <input
                  type="datetime-local"
                  value={analyticsStart}
                  onChange={(e) => setAnalyticsStart(e.target.value)}
                  className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Кінець періоду</label>
                <input
                  type="datetime-local"
                  value={analyticsEnd}
                  onChange={(e) => setAnalyticsEnd(e.target.value)}
                  className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Працівник на касі</label>
                <select
                  value={analyticsEmployeeId}
                  onChange={(e) => setAnalyticsEmployeeId(e.target.value)}
                  className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs"
                >
                  <option value="">Усі працівники</option>
                  {employeesList.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.role})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Категорія</label>
                <select
                  value={analyticsCategory}
                  onChange={(e) => setAnalyticsCategory(e.target.value)}
                  className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs"
                >
                  <option value="">Усі категорії</option>
                  {ALL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="flex-1 min-w-[180px]">
                <label className="block text-xs text-slate-400 mb-1">Пошук товару / штрихкоду</label>
                <input
                  type="text"
                  value={analyticsSearch}
                  onChange={(e) => setAnalyticsSearch(e.target.value)}
                  placeholder="Назва або штрихкод..."
                  className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => void loadTabData('analytics')}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold cursor-pointer"
              >
                Застосувати фільтри
              </button>
            </div>

            {analytics && (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                    <div className="text-xs text-slate-400">Загальна виручка</div>
                    <div className="text-2xl font-bold text-emerald-400 mt-1">{analytics.totalRevenue.toFixed(2)} ₴</div>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                    <div className="text-xs text-slate-400">Готівка / Картка</div>
                    <div className="text-sm font-semibold mt-1">
                      {analytics.cashRevenue.toFixed(2)} ₴ / {analytics.cardRevenue.toFixed(2)} ₴
                    </div>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                    <div className="text-xs text-slate-400">Середній чек</div>
                    <div className="text-2xl font-bold text-sky-400 mt-1">{analytics.averageReceipt.toFixed(2)} ₴</div>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                    <div className="text-xs text-slate-400">Чеки (PAID / OFFLINE / RETURNED / VOID)</div>
                    <div className="text-sm font-semibold mt-1">
                      {analytics.paidReceipts} / {analytics.unfiscalizedReceipts} / {analytics.returnedReceipts ?? 0} / {analytics.voidedReceipts}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2.5">
                    <h3 className="text-sm font-bold">Виручка за категоріями товарів</h3>
                    {ALL_CATEGORIES.map((cat) => {
                      const val = analytics.revenueByCategory[cat] ?? 0;
                      const pct = analytics.totalRevenue > 0 ? Math.min(100, (val / analytics.totalRevenue) * 100) : 0;
                      return (
                        <div key={cat} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-mono text-slate-300">{cat}</span>
                            <span className="font-semibold text-emerald-300">{val.toFixed(2)} грн ({pct.toFixed(1)}%)</span>
                          </div>
                          <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                            <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Top Products Summary */}
                  <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2.5">
                    <h3 className="text-sm font-bold">
                      Топ-товари за виручкою та кількістю ({analytics.topProducts?.length ?? 0})
                    </h3>
                    {!analytics.topProducts || analytics.topProducts.length === 0 ? (
                      <div className="text-xs text-slate-500 py-6 text-center">Немає даних про продажі за обраний період</div>
                    ) : (
                      <div className="overflow-x-auto max-h-64 overflow-y-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="text-left text-slate-400 border-b border-slate-800">
                              <th className="py-1.5 pr-2">Товар</th>
                              <th className="py-1.5 pr-2">Категорія</th>
                              <th className="py-1.5 pr-2 text-right">Продано</th>
                              <th className="py-1.5 text-right">Виручка</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/70">
                            {analytics.topProducts.map((tp) => (
                              <tr key={tp.productId} className="hover:bg-slate-800/40">
                                <td className="py-2 pr-2 font-medium text-slate-100">{tp.productName}</td>
                                <td className="py-2 pr-2 font-mono text-[11px] text-slate-400">{tp.category}</td>
                                <td className="py-2 pr-2 text-right font-mono">
                                  {Number(tp.totalQuantity.toFixed(3))} {tp.unitOfMeasure}
                                </td>
                                <td className="py-2 text-right font-mono font-bold text-emerald-300">
                                  {tp.totalRevenue.toFixed(2)} ₴
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>

                {/* Detailed Sales Items Journal */}
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
                  <h3 className="text-sm font-bold">
                    Детальний журнал проданих товарів ({analytics.soldItems?.length ?? 0} поз.)
                  </h3>
                  {!analytics.soldItems || analytics.soldItems.length === 0 ? (
                    <div className="text-xs text-slate-500 py-6 text-center">
                      Проданих позицій за обраними фільтрами не знайдено
                    </div>
                  ) : (
                    <div className="overflow-x-auto max-h-96 overflow-y-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="text-left text-slate-400 border-b border-slate-800">
                            <th className="py-2 pr-2">Дата й час</th>
                            <th className="py-2 pr-2">Чек</th>
                            <th className="py-2 pr-2">Товар</th>
                            <th className="py-2 pr-2">Категорія</th>
                            <th className="py-2 pr-2 text-right">Кількість</th>
                            <th className="py-2 pr-2 text-right">Ціна</th>
                            <th className="py-2 pr-2 text-right">Сума</th>
                            <th className="py-2 pr-2">Оплата</th>
                            <th className="py-2">Працівник на касі</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70">
                          {analytics.soldItems.map((row, idx) => (
                            <tr key={`${row.receiptId}-${row.productId}-${idx}`} className="hover:bg-slate-800/40">
                              <td className="py-2 pr-2 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                                {row.soldAt.replace('T', ' ').slice(0, 19)}
                              </td>
                              <td className="py-2 pr-2 font-mono text-sky-300">#{row.receiptId}</td>
                              <td className="py-2 pr-2">
                                <div className="font-medium text-slate-100">{row.productName}</div>
                                {(row.itemOptions || row.exciseStamp) && (
                                  <div className="text-[10px] font-mono text-slate-400 flex flex-wrap gap-x-2">
                                    {row.itemOptions && <span className="text-amber-300">{row.itemOptions}</span>}
                                    {row.exciseStamp && <span className="text-sky-300">Акциз: {row.exciseStamp}</span>}
                                  </div>
                                )}
                              </td>
                              <td className="py-2 pr-2 font-mono text-[11px] text-slate-400">{row.category}</td>
                              <td className="py-2 pr-2 text-right font-mono whitespace-nowrap">
                                {Number(row.quantity.toFixed(3))} {row.unitOfMeasure}
                              </td>
                              <td className="py-2 pr-2 text-right font-mono">{row.unitPrice.toFixed(2)} ₴</td>
                              <td className="py-2 pr-2 text-right font-mono font-bold text-emerald-300">
                                {row.subtotal.toFixed(2)} ₴
                              </td>
                              <td className="py-2 pr-2 font-mono text-[11px] text-slate-300">
                                {row.paymentType ?? '—'}
                              </td>
                              <td className="py-2 font-semibold text-amber-200 whitespace-nowrap">
                                {row.employeeName}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* MODAL: Problematic Receipts Blocking Z-Report */}
      {showProblematicModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-slate-900 border-2 border-amber-500/60 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-amber-300 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5" />
                Неможливо сформувати Z-звіт: є проблемні чеки
              </h3>
              <button
                type="button"
                onClick={() => setShowProblematicModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-300">
              Перед формуванням Z-звіту необхідно пробити (дофіскалізувати) або анулювати всі непробиті, відкриті та відкладені чеки:
            </p>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {problematicReceipts.map((r) => (
                <div
                  key={r.id}
                  className="p-3 rounded-xl bg-slate-800 border border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-bold">
                      Чек #{r.id} · <span className="text-amber-300">{r.receiptStatus}</span> ·{' '}
                      {r.totalPrice.toFixed(2)} грн
                    </div>
                    <div className="text-slate-400">
                      Позицій: {r.productList.length} · {r.creatingTime.replace('T', ' ').slice(0, 19)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy || r.productList.length === 0}
                      onClick={() =>
                        runAction(async () => {
                          await posApi.fiscalizeProblematic(r.id);
                          const check = await posApi.zReportCheck();
                          setProblematicReceipts(check.problematicReceipts);
                          notify('success', `Чек #${r.id} пробито (PAID)`);
                          if (check.canClose) setShowProblematicModal(false);
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      Пробити (PAID)
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAction(async () => {
                          await posApi.voidProblematic(r.id);
                          const check = await posApi.zReportCheck();
                          setProblematicReceipts(check.problematicReceipts);
                          notify('info', `Чек #${r.id} анульовано (VOIDED)`);
                          if (check.canClose) setShowProblematicModal(false);
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 font-semibold cursor-pointer"
                    >
                      Анулювати (VOIDED)
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
