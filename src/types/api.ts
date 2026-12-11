export type EmployeeRole = 'CASHIER' | 'ADMIN';

export type ProductCategory =
  | 'DAIRY'
  | 'MEAT'
  | 'SNACKS'
  | 'ALCOHOL'
  | 'TABACCO'
  | 'FAST_FOOD';

export type UnitOfMeasure = 'шт' | 'кг' | 'г' | 'л';

export type RegisterMode = 'CASHIER_MODE' | 'SELF_SERVICE_MODE';

export type PaymentType = 'CASH' | 'CARD';

export type ReceiptStatus =
  | 'DRAFT'
  | 'POSTPONED'
  | 'PAID'
  | 'UNFISCALIZED_SUCCESS'
  | 'RETURNED'
  | 'CANCELLED'
  | 'VOIDED';

export type TerminalState =
  | 'LOCKED_SHIFT_CLOSED'
  | 'WAITING_FOR_CLIENT'
  | 'SCANNING_ITEMS'
  | 'WAITING_18_PLUS_APPROVAL'
  | 'PROCESSING_CARD_PAYMENT'
  | 'COMPLETING_SERVICE'
  | 'CASHIER_SERVICE_MENU'
  | 'CASHIER_MODE';

export type CashOperationType = 'CASH_IN' | 'CASH_OUT' | 'ENCASHMENT';

export type DocumentStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'REJECTED'
  | 'APPROVED'
  | 'COMPLETED'
  | 'CANCELLED';

export type TransferStatus = 'IN_TRANSIT' | 'VERIFIED' | 'DISCREPANCY_FOUND';

export type DiscrepancyResolution = 'RETURN_TO_SENDER' | 'WRITE_OFF_AS_LOSS';

export type WriteOffReason = 'EXPIRED' | 'DAMAGED';

export type TagSize = 'STANDARD' | 'SMALL_TOBACCO';

export interface EmployeeDto {
  id: number;
  name: string;
  number: string;
  username: string;
  role: EmployeeRole;
  badgeBarcode: string;
}

export interface ClientDto {
  id: number;
  name: string;
  number: string;
  points: number;
  loyaltyCardBarcode: string;
}

export interface StoreDto {
  id: number;
  name: string;
  address: string;
}

export interface ProductDto {
  id: number;
  barcode: string;
  name: string;
  category: ProductCategory;
  unitOfMeasure: UnitOfMeasure;
  productType: string;
  sellable: boolean;
  ageRestricted: boolean;
  purchasePrice: number;
  sellingPrice: number;
  priceLastUpdated: string;
  stockQuantity: number;
  mass: number | null;
  ingredientMass: number | null;
  excise: string | null;
  exciseDuty: number | null;
  ingredientsAvailable: boolean | null;
  ingredientNames: string[];
  availableExcisePrices: number[];
  menuGroup: string | null;
  itemVariant: string | null;
  portionSize: string | null;
  modifierLabel: string | null;
}

export interface ReceiptItemDto {
  id: number;
  productId: number;
  barcode: string;
  productName: string;
  category: ProductCategory;
  unitOfMeasure: UnitOfMeasure;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  exciseStamp: string | null;
  itemOptions: string | null;
}

export interface ReceiptDto {
  id: number;
  productList: ReceiptItemDto[];
  totalPrice: number;
  discountAmount: number;
  creatingTime: string;
  receiptStatus: ReceiptStatus;
  paymentType: PaymentType | null;
  paidAmount: number | null;
  changeAmount: number | null;
  fiscalNumber: string | null;
  employeeName: string | null;
  clientName: string | null;
  loyaltyCardBarcode: string | null;
}

export interface CashRegisterDto {
  id: number;
  mode: RegisterMode;
  terminalState: TerminalState;
  dayRevenue: number;
  currentCashBalance: number;
  currentCardBalance: number;
  currentUser: string | null;
  activeReceipt: ReceiptDto | null;
  ageApproved: boolean;
  pendingRestrictedBarcode: string | null;
}

export interface ShiftDto {
  id: number;
  employeeId: number;
  startDateTime: string;
  endDateTime: string | null;
}

export interface PosStateDto {
  activeMode: RegisterMode;
  cashierRegister: CashRegisterDto;
  selfServiceRegister: CashRegisterDto;
  activeShift: ShiftDto | null;
  prroSimulateFailure: boolean;
  terminalSimulateDecline: boolean;
  lastPrintedFile: string | null;
}

export interface CashDenomination {
  nominal: number;
  count: number;
}

export interface CashReconciliation {
  expectedCash: number;
  actualCash: number;
  difference: number;
  balanced: boolean;
}

export interface CashOperationDto {
  id: number;
  operationType: CashOperationType;
  amount: number;
  expectedAmount: number | null;
  discrepancy: number | null;
  currentCashBalance: number;
  comment: string | null;
  createdAt: string;
  employeeName: string | null;
  shiftId: number | null;
}

export interface ZReportCheckDto {
  canClose: boolean;
  problematicReceipts: ReceiptDto[];
}

export interface PaymentResponseDto {
  receipt: ReceiptDto;
  state: PosStateDto;
  pdfFileName: string | null;
}

export interface FiscalReportDto {
  id: number;
  reportType: string;
  printDateTime: string;
  totalSales: number;
  cashTotal: number;
  cardTotal: number;
  returnsTotal: number;
  taxTotal: number;
  shiftId: number | null;
}

export interface FiscalReportResponseDto {
  report: FiscalReportDto;
  pdfFileName: string | null;
}

export interface StockItemDto {
  id: number;
  productId: number;
  barcode: string;
  productName: string;
  unitOfMeasure: UnitOfMeasure;
  quantity: number;
  purchasePrice: number;
}

export interface InventoryLineDto {
  productId: number;
  barcode: string;
  productName: string;
  unitOfMeasure: UnitOfMeasure;
  purchasePrice: number;
  expectedQuantity: number;
  actualQuantity: number | null;
  discrepancy: number;
}

export interface InventoryActDto {
  id: number;
  category: ProductCategory;
  status: DocumentStatus;
  dateTime: string;
  authorName: string | null;
  shortageLoss: number;
  confirmedByAdmin: boolean;
  lines: InventoryLineDto[];
}

export interface WriteOffDto {
  id: number;
  status: DocumentStatus;
  dateTime: string;
  authorName: string | null;
  reason: WriteOffReason;
  totalLossCost: number;
  items: StockItemDto[];
}

export interface SupplierDto {
  id: number;
  name: string;
  address: string | null;
  edrpou: string | null;
  phone: string;
  suppliedProductIds: number[];
}

export interface SupplyOrderDto {
  id: number;
  status: DocumentStatus;
  transferStatus: TransferStatus;
  dateTime: string;
  expectedDeliveryDate: string;
  authorName: string | null;
  supplier: SupplierDto;
  orderedItems: StockItemDto[];
}

export interface StockTransferDto {
  id: number;
  status: DocumentStatus;
  transferStatus: TransferStatus;
  resolution: DiscrepancyResolution | null;
  dateTime: string;
  authorName: string | null;
  sourceStoreId: number;
  targetStoreId: number;
  sentItems: StockItemDto[];
  receivedItems: StockItemDto[];
  discrepancyList: StockItemDto[];
}

export interface PriceTagDto {
  id: number;
  name: string;
  barcode: string;
  creatingDate: string;
  price: number;
  tagSize: TagSize;
  morningReprint: boolean;
}

export interface PriceTagPrintResponseDto {
  tags: PriceTagDto[];
  fileName: string;
  fileNames?: string[];
}

export interface SalesItemRecord {
  receiptId: number;
  soldAt: string;
  productId: number;
  barcode: string;
  productName: string;
  category: ProductCategory;
  unitOfMeasure: UnitOfMeasure;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  employeeId: number | null;
  employeeName: string;
  paymentType: PaymentType | null;
  exciseStamp: string | null;
  itemOptions: string | null;
}

export interface TopProductSummary {
  productId: number;
  productName: string;
  category: ProductCategory;
  unitOfMeasure: UnitOfMeasure;
  totalQuantity: number;
  totalRevenue: number;
}

export interface SalesAnalytics {
  start: string;
  end: string;
  totalReceipts: number;
  paidReceipts: number;
  unfiscalizedReceipts: number;
  returnedReceipts: number;
  voidedReceipts: number;
  cancelledReceipts: number;
  totalRevenue: number;
  cashRevenue: number;
  cardRevenue: number;
  averageReceipt: number;
  revenueByCategory: Record<ProductCategory, number>;
  soldItems: SalesItemRecord[];
  topProducts: TopProductSummary[];
}
