import axios, { AxiosError } from 'axios';
import type {
  CashDenomination,
  CashOperationDto,
  CashReconciliation,
  ClientDto,
  DiscrepancyResolution,
  EmployeeDto,
  FiscalReportDto,
  FiscalReportResponseDto,
  InventoryActDto,
  PaymentResponseDto,
  PaymentType,
  PosStateDto,
  PriceTagDto,
  PriceTagPrintResponseDto,
  ProductCategory,
  ProductDto,
  ReceiptDto,
  ReceiptStatus,
  RegisterMode,
  SalesAnalytics,
  ShiftDto,
  StockTransferDto,
  StoreDto,
  SupplierDto,
  SupplyOrderDto,
  WriteOffDto,
  WriteOffReason,
  ZReportCheckDto,
} from '../types/api';

const AUTH_STORAGE_KEY = 'accounting_system_basic_auth';

export const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

export function setAuthCredentials(username: string, password: string): void {
  const token = btoa(`${username}:${password}`);
  sessionStorage.setItem(AUTH_STORAGE_KEY, token);
}

export function clearAuthCredentials(): void {
  sessionStorage.removeItem(AUTH_STORAGE_KEY);
}

export function hasStoredCredentials(): boolean {
  return Boolean(sessionStorage.getItem(AUTH_STORAGE_KEY));
}

api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem(AUTH_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Basic ${token}`;
  }
  return config;
});

export function getErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const axiosErr = err as AxiosError<{ message?: string; error?: string }>;
    if (axiosErr.response?.data?.message) {
      return axiosErr.response.data.message;
    }
    if (axiosErr.response?.status === 401) {
      return 'Невірний логін або пароль';
    }
    if (axiosErr.response?.status === 403) {
      return 'Недостатньо прав доступу для цієї операції';
    }
    return axiosErr.message || 'Помилка мережі';
  }
  return err instanceof Error ? err.message : 'Невідома помилка';
}

export function extractProblematicReceipts(err: unknown): ReceiptDto[] | null {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as {
      error?: string;
      problematicReceipts?: ReceiptDto[];
    } | undefined;
    if (data?.error === 'PROBLEM_RECEIPTS_FOUND' && Array.isArray(data.problematicReceipts)) {
      return data.problematicReceipts;
    }
  }
  return null;
}

export async function openPdfFromEndpoint(endpointPath: string): Promise<void> {
  const response = await api.get(endpointPath, { responseType: 'blob' });
  const blob = new Blob([response.data], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener,noreferrer');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function openPdfPrint(fileName: string): Promise<void> {
  await openPdfFromEndpoint(`/prints/${encodeURIComponent(fileName)}`);
}

export const authApi = {
  me: () => api.get<EmployeeDto>('/auth/me').then((r) => r.data),
  employees: () => api.get<EmployeeDto[]>('/auth/employees').then((r) => r.data),
};

export const directoryApi = {
  stores: () => api.get<StoreDto[]>('/stores').then((r) => r.data),
  suppliers: () => api.get<SupplierDto[]>('/suppliers').then((r) => r.data),
  supplierProducts: (supplierId: number) =>
    api.get<ProductDto[]>(`/suppliers/${supplierId}/products`).then((r) => r.data),
};

export const catalogApi = {
  products: (params?: { category?: ProductCategory; sellableOnly?: boolean }) =>
    api.get<ProductDto[]>('/catalog/products', { params }).then((r) => r.data),
  byBarcode: (barcode: string) =>
    api.get<ProductDto>(`/catalog/products/barcode/${encodeURIComponent(barcode)}`).then((r) => r.data),
  ingredients: () => api.get<ProductDto[]>('/catalog/ingredients').then((r) => r.data),
};

export const loyaltyApi = {
  clients: () => api.get<ClientDto[]>('/loyalty/clients').then((r) => r.data),
  lookup: (query: string) =>
    api.get<ClientDto>('/loyalty/clients/lookup', { params: { query } }).then((r) => r.data),
  register: (name: string, phone: string) =>
    api.post<ClientDto>('/loyalty/clients', { name, phone }).then((r) => r.data),
};

export const posApi = {
  state: () => api.get<PosStateDto>('/pos/state').then((r) => r.data),
  switchMode: (mode: RegisterMode) => api.post<PosStateDto>('/pos/mode', { mode }).then((r) => r.data),
  openShift: () => api.post<ShiftDto>('/pos/shifts/open').then((r) => r.data),
  closeShift: (shiftId: number, denominations: CashDenomination[] = []) =>
    api.post<ShiftDto>(`/pos/shifts/${shiftId}/close`, { denominations }).then((r) => r.data),
  shifts: () => api.get<ShiftDto[]>('/pos/shifts').then((r) => r.data),
  editShiftTime: (shiftId: number, startDateTime: string, endDateTime: string | null) =>
    api.put<ShiftDto>(`/pos/shifts/${shiftId}/time`, { startDateTime, endDateTime }).then((r) => r.data),
  autoCloseShifts: () => api.post<ShiftDto[]>('/pos/shifts/auto-close').then((r) => r.data),

  scan: (
    mode: RegisterMode,
    barcode: string,
    exciseStamp?: string,
    selectedExcisePrice?: number,
    sauces?: string[]
  ) =>
    api
      .post<PosStateDto>('/pos/service/scan', { mode, barcode, exciseStamp, selectedExcisePrice, sauces })
      .then((r) => r.data),
  authorize: (mode: RegisterMode, badgeBarcode: string, approveAge: boolean, enterCashierMode: boolean) =>
    api
      .post<PosStateDto>('/pos/service/authorize', { mode, badgeBarcode, approveAge, enterCashierMode })
      .then((r) => r.data),
  exitMenu: (mode: RegisterMode) =>
    api.post<PosStateDto>('/pos/service/exit-menu', { mode }).then((r) => r.data),
  storno: (mode: RegisterMode, productId: number) =>
    api.post<PosStateDto>('/pos/service/storno', { mode, productId }).then((r) => r.data),
  changeQuantity: (mode: RegisterMode, productId: number, quantity: number) =>
    api.post<PosStateDto>('/pos/service/quantity', { mode, productId, quantity }).then((r) => r.data),
  applyLoyalty: (mode: RegisterMode, phoneOrBarcode: string) =>
    api.post<PosStateDto>('/pos/service/loyalty', { mode, phoneOrBarcode }).then((r) => r.data),
  pay: (mode: RegisterMode, paymentType: PaymentType, amount: number | null) =>
    api.post<PaymentResponseDto>('/pos/service/pay', { mode, paymentType, amount }).then((r) => r.data),
  cancelReceipt: (mode: RegisterMode) =>
    api.post<PosStateDto>('/pos/service/cancel', { mode }).then((r) => r.data),

  postponeReceipt: (receiptId: number) =>
    api.post<ReceiptDto>(`/pos/receipts/${receiptId}/postpone`).then((r) => r.data),
  postponedReceipts: () => api.get<ReceiptDto[]>('/pos/receipts/postponed').then((r) => r.data),
  resumeReceipt: (receiptId: number, mode: RegisterMode) =>
    api.post<ReceiptDto>(`/pos/receipts/${receiptId}/resume`, { mode }).then((r) => r.data),

  fiscalizeProblematic: (receiptId: number) =>
    api.post<ReceiptDto>(`/pos/receipts/${receiptId}/fiscalize`).then((r) => r.data),
  voidProblematic: (receiptId: number) =>
    api.post<ReceiptDto>(`/pos/receipts/${receiptId}/void`).then((r) => r.data),
  zReportCheck: () => api.get<ZReportCheckDto>('/pos/reports/z/check').then((r) => r.data),

  cashIn: (amount: number, comment?: string) =>
    api.post<CashOperationDto>('/pos/cash-in', { amount, comment }).then((r) => r.data),
  cashOut: (amount: number, comment?: string) =>
    api.post<CashOperationDto>('/pos/cash-out', { amount, comment }).then((r) => r.data),
  cashOperations: () => api.get<CashOperationDto[]>('/pos/cash-operations').then((r) => r.data),
  processReturn: (receiptId: number, items?: Record<number, number>, reason?: string) =>
    api.post<ReceiptDto>('/pos/return', { receiptId, items, reason }).then((r) => r.data),

  reconcileCash: (denominations: CashDenomination[]) =>
    api.post<CashReconciliation>('/pos/cash/reconcile', denominations).then((r) => r.data),
  receipts: () => api.get<ReceiptDto[]>('/pos/receipts').then((r) => r.data),
  overrideReceiptStatus: (receiptId: number, status: ReceiptStatus) =>
    api.put<ReceiptDto>(`/pos/receipts/${receiptId}/status`, { status }).then((r) => r.data),
  xReport: (mode: RegisterMode) =>
    api.post<FiscalReportResponseDto>('/pos/reports/x', { mode }).then((r) => r.data),
  zReport: (mode: RegisterMode) =>
    api.post<FiscalReportResponseDto>('/pos/reports/z', { mode }).then((r) => r.data),
  reports: () => api.get<FiscalReportDto[]>('/pos/reports').then((r) => r.data),
  togglePrroFailure: (enabled: boolean) =>
    api.post<{ simulateFailure: boolean }>('/pos/prro/simulate-failure', { enabled }).then((r) => r.data),
  toggleTerminalDecline: (enabled: boolean) =>
    api.post<{ simulateDecline: boolean }>('/pos/terminal/simulate-decline', { enabled }).then((r) => r.data),
};

export const warehouseApi = {
  inventoryActs: () => api.get<InventoryActDto[]>('/warehouse/inventory').then((r) => r.data),
  initiateInventory: (category: ProductCategory) =>
    api.post<InventoryActDto>('/warehouse/inventory', { category }).then((r) => r.data),
  submitInventoryCounts: (actId: number, actualQuantities: Record<number, number>) =>
    api.put<InventoryActDto>(`/warehouse/inventory/${actId}/counts`, actualQuantities).then((r) => r.data),
  rejectInventory: (actId: number) =>
    api.post<InventoryActDto>(`/warehouse/inventory/${actId}/reject`).then((r) => r.data),
  confirmInventory: (actId: number) =>
    api.post<InventoryActDto>(`/warehouse/inventory/${actId}/confirm`).then((r) => r.data),

  writeOffs: () => api.get<WriteOffDto[]>('/warehouse/write-offs').then((r) => r.data),
  createWriteOff: (reason: WriteOffReason, items: Record<number, number>) =>
    api.post<WriteOffDto>('/warehouse/write-offs', { reason, items }).then((r) => r.data),

  suppliers: () => directoryApi.suppliers(),
  supplyOrders: () => api.get<SupplyOrderDto[]>('/warehouse/supply-orders').then((r) => r.data),
  createSupplyOrder: (supplierId: number, expectedDeliveryDate: string, items: Record<number, number>) =>
    api
      .post<SupplyOrderDto>('/warehouse/supply-orders', { supplierId, expectedDeliveryDate, items })
      .then((r) => r.data),
  receiveSupply: (orderId: number) =>
    api.post<SupplyOrderDto>(`/warehouse/supply-orders/${orderId}/receive`).then((r) => r.data),

  transfers: () => api.get<StockTransferDto[]>('/warehouse/transfers').then((r) => r.data),
  createTransfer: (sourceStoreId: number, targetStoreId: number, sentItems: Record<number, number>) =>
    api
      .post<StockTransferDto>('/warehouse/transfers', { sourceStoreId, targetStoreId, sentItems })
      .then((r) => r.data),
  receiveTransfer: (transferId: number, receivedItems: Record<number, number>) =>
    api.post<StockTransferDto>(`/warehouse/transfers/${transferId}/receive`, receivedItems).then((r) => r.data),
  resolveTransfer: (transferId: number, resolution: DiscrepancyResolution) =>
    api.post<StockTransferDto>(`/warehouse/transfers/${transferId}/resolve`, { resolution }).then((r) => r.data),
};

export const priceTagApi = {
  overnight: () => api.get<ProductDto[]>('/pricetags/overnight').then((r) => r.data),
  history: () => api.get<PriceTagDto[]>('/pricetags/history').then((r) => r.data),
  printMorning: () => api.post<PriceTagPrintResponseDto>('/pricetags/print/morning').then((r) => r.data),
  printTobacco: () => api.post<PriceTagPrintResponseDto>('/pricetags/print/tobacco').then((r) => r.data),
  printCustom: (productIds: number[]) =>
    api.post<PriceTagPrintResponseDto>('/pricetags/print/custom', { productIds }).then((r) => r.data),
};

export const adminApi = {
  employees: () => api.get<EmployeeDto[]>('/admin/employees').then((r) => r.data),
  analytics: (params?: {
    start?: string;
    end?: string;
    employeeId?: number;
    category?: ProductCategory;
    search?: string;
  }) => api.get<SalesAnalytics>('/admin/analytics', { params }).then((r) => r.data),
  performEncashment: (denominations: CashDenomination[], comment?: string, manualAmount?: number) =>
    api
      .post<CashOperationDto>('/admin/encashment', { denominations, manualAmount, comment })
      .then((r) => r.data),
  encashments: () => api.get<CashOperationDto[]>('/admin/encashments').then((r) => r.data),
  syncPrices: (priceUpdates: Record<string, number>) =>
    api.post<ProductDto[]>('/central-server/sync-prices', priceUpdates).then((r) => r.data),
  simulateOvernightSync: () =>
    api.post<ProductDto[]>('/central-server/simulate-overnight').then((r) => r.data),
  prints: () => api.get<string[]>('/prints').then((r) => r.data),
};
