export type PageId =
  | 'dashboard'
  | 'inventory'
  | 'stock-inward'
  | 'stock-operations'
  | 'movement-reports';

export type InventoryTabId = 'products' | 'warehouses' | 'marketplace';
export type StockOperationsTabId = 'transfers' | 'adjustments' | 'dispatches';
export type MovementReportsTabId = 'movements' | 'reconciliation' | 'reports';

export type ProductStatus = 'Active' | 'Inactive';
export type StockHealthStatus = 'In Stock' | 'Low Stock' | 'Out of Stock';

export interface ProductImageHistoryEntry {
  id: string;
  previousUrl: string;
  newUrl: string;
  source: 'Manual Edit' | 'Manufacturer Excel' | 'Flipkart Excel' | 'Ayksa Excel';
  changedBy: string;
  changedAt: string;
}

export interface Product {
  id: string;
  tenantId?: string;
  name: string;
  sku: string;
  category: string;
  brand: string;
  colour?: string;
  variant?: string;
  imageUrl: string;
  imageHistory?: ProductImageHistoryEntry[];
  unitOfMeasurement: string;
  averageCost: number; // Moving weighted average cost (INR)
  sellingPrice: number;
  mrp?: number;
  specs?: string;
  expectedQuantity?: number; // Expected catalogue stock (must NOT count as available until GRN)
  minimumStockLevel: number;
  status: ProductStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Warehouse {
  id: string;
  tenantId?: string;
  name: string;
  code: string;
  location: string;
  status: 'Active' | 'Inactive';
  createdAt: string;
}

export interface StockBalance {
  id: string;
  tenantId?: string;
  productId: string;
  warehouseId: string;
  physicalQuantity: number;
  reservedQuantity: number;
  inTransitQuantity: number;
  updatedAt: string;
}

export type MarketplaceChannel =
  | 'Flipkart'
  | 'Amazon'
  | 'Tunez Shop'
  | 'Ayksa Purchase Orders'
  | 'Other';
export type MarketplaceReconciliationStatus = 'Matched' | 'Discrepancy' | 'Pending Review';

export interface MarketplaceDefinition {
  id: string;
  tenantId?: string;
  name: string;
  channelType: MarketplaceChannel;
  storeUrl?: string;
  fulfilmentHub: string;
  description?: string;
  status: 'Active' | 'Inactive';
  createdAt: string;
}

export interface MarketplaceStock {
  id: string;
  tenantId?: string;
  productId: string;
  marketplace: MarketplaceChannel;
  channelLabel?: string;
  marketplaceWarehouse?: string;
  sentQuantity: number;
  soldQuantity: number;
  returnedQuantity: number;
  marketplaceReportedQty?: number;
  reconciliationStatus?: MarketplaceReconciliationStatus;
  sourceWarehouseId?: string;
  notes?: string;
  updatedAt: string;
}

export type GRNStatus = 'Draft' | 'Confirmed';

export interface GRNItem {
  id: string;
  productId: string;
  batchNumber?: string;
  receivedQuantity: number;
  unitCost: number;
}

export interface GRN {
  id: string;
  tenantId?: string;
  grnNumber: string;
  receivedDate: string;
  supplierName: string;
  invoiceNumber: string;
  warehouseId: string;
  notes: string;
  status: GRNStatus;
  items: GRNItem[];
  createdBy: string;
  createdAt: string;
  confirmedAt?: string;
  confirmedBy?: string;
}

export type TransferStatus = 'Created' | 'In Transit' | 'Completed';

export interface StockTransfer {
  id: string;
  tenantId?: string;
  transferNumber: string;
  sourceWarehouseId: string;
  destinationWarehouseId: string;
  productId: string;
  quantity: number;
  unitCostAtTransfer: number;
  status: TransferStatus;
  notes: string;
  createdBy: string;
  createdAt: string;
  dispatchedAt?: string;
  dispatchedBy?: string;
  receivedAt?: string;
  receivedBy?: string;
}

export type AdjustmentType = 'Increase' | 'Decrease';

export type AdjustmentReason =
  | 'Physical count mismatch'
  | 'Damaged goods'
  | 'Lost goods'
  | 'Returned goods'
  | 'Expired goods'
  | 'Data correction'
  | 'Other';

export type AdjustmentStatus =
  | 'Created'
  | 'Pending Approval'
  | 'Approved'
  | 'Rejected';

export interface StockAdjustment {
  id: string;
  tenantId?: string;
  adjustmentNumber: string;
  warehouseId: string;
  productId: string;
  adjustmentType: AdjustmentType;
  quantity: number;
  reason: AdjustmentReason;
  notes: string;
  status: AdjustmentStatus;
  linkedDiscrepancyId?: string;
  createdById: string;
  createdByName: string;
  createdAt: string;
  submittedAt?: string;
  approvedById?: string;
  approvedByName?: string;
  approvedAt?: string;
  rejectionReason?: string;
}

export interface OrderReservation {
  id: string;
  tenantId?: string;
  orderReference: string;
  partnerName: string;
  warehouseId: string;
  productId: string;
  quantity: number;
  status: 'Reserved' | 'Dispatched' | 'Cancelled';
  createdBy: string;
  createdAt: string;
}

export interface DispatchItem {
  id: string;
  productId: string;
  quantity: number;
  releaseReservedQuantity: number;
}

export interface StockDispatch {
  id: string;
  tenantId?: string;
  dispatchNumber: string;
  orderReference: string;
  customerOrMarketplace: string;
  warehouseId: string;
  dispatchDate: string;
  notes: string;
  status: 'Confirmed';
  items: DispatchItem[];
  createdBy: string;
  createdAt: string;
}

export interface StockReturn {
  id: string;
  tenantId?: string;
  returnNumber: string;
  source:
    | 'Customer'
    | 'Tunez Shop'
    | 'Ayksa Purchase Orders'
    | 'Flipkart'
    | 'Amazon'
    | 'Warehouse';
  orderReference: string;
  warehouseId: string;
  productId: string;
  quantity: number;
  condition: 'Resellable' | 'Damaged';
  notes: string;
  createdBy: string;
  createdAt: string;
}

export type AyksaPurchaseOrderStatus =
  | 'Requested'
  | 'Approved & Reserved'
  | 'Dispatched'
  | 'Cancelled';

export interface AyksaPurchaseOrder {
  id: string;
  tenantId?: string;
  poNumber: string;
  buyerName: string;
  buyerCode?: string;
  productId: string;
  requestedQuantity: number;
  unitPrice: number;
  warehouseId: string;
  expectedDeliveryDate: string;
  status: AyksaPurchaseOrderStatus;
  linkedReservationId?: string;
  linkedDispatchId?: string;
  notes?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type MovementType =
  | 'Stock Inward'
  | 'Dispatch'
  | 'Transfer Out'
  | 'Transfer In'
  | 'Adjustment Increase'
  | 'Adjustment Decrease'
  | 'Marketplace Allocation'
  | 'Marketplace Sale'
  | 'Marketplace Return'
  | 'Reservation'
  | 'Reservation Release'
  | 'Reversal';

export interface StockMovement {
  id: string;
  tenantId?: string;
  date: string;
  productId: string;
  sku: string;
  productName: string;
  variant?: string;
  batchNumber?: string;
  warehouseId: string;
  warehouseName: string;
  movementType: MovementType;
  quantityIn: number;
  quantityOut: number;
  balanceAfter: number;
  referenceNumber: string;
  createdBy: string;
  approvedBy?: string;
  unitCost?: number;
  notes?: string;
}

export type DiscrepancyClassification =
  | 'Matched'
  | 'Physical Shortage'
  | 'Physical Excess'
  | 'Marketplace Mismatch'
  | 'Dual Mismatch';

export type InvestigationStatus =
  | 'Matched'
  | 'Open'
  | 'Investigating'
  | 'Adjustment Requested'
  | 'Resolved'
  | 'Closed';

export interface ReconciliationSession {
  id: string;
  tenantId?: string;
  sessionNumber: string;
  reconciliationDate: string;
  warehouseId: string;
  sourceType: 'Manual Count' | 'Physical Excel' | 'Flipkart Excel' | 'Three-Way';
  status: 'Open' | 'Under Investigation' | 'Closed';
  totalItemsChecked: number;
  discrepancyCount: number;
  notes?: string;
  createdBy: string;
  createdAt: string;
  closedBy?: string;
  closedAt?: string;
}

export interface ReconciliationDiscrepancy {
  id: string;
  tenantId?: string;
  sessionId: string;
  sessionNumber: string;
  reconciliationDate: string;
  productId: string;
  warehouseId: string;
  systemQuantity: number;
  physicalQuantity: number | null;
  marketplaceSystemQuantity: number;
  marketplaceReportedQuantity: number | null;
  physicalVariance: number; // physical - system
  marketplaceVariance: number; // marketplaceReported - marketplaceSystem
  discrepancyType: DiscrepancyClassification;
  investigationStatus: InvestigationStatus;
  linkedAdjustmentId?: string;
  notes?: string;
  resolvedBy?: string;
  resolvedAt?: string;
}

export interface ExcelImportBatch {
  id: string;
  tenantId?: string;
  batchNumber: string;
  importType:
    | 'Manufacturer Catalogue'
    | 'Flipkart Catalogue'
    | 'Ayksa Catalogue'
    | 'GRN Inward'
    | 'Physical Stock Count'
    | 'Flipkart Marketplace Stock';
  fileName: string;
  totalRows: number;
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  rejectedCount: number;
  importedBy: string;
  importedAt: string;
  notes?: string;
}

export type UserRoleType = 'Admin' | 'Manager' | 'Warehouse Staff';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: string;
  roleType: UserRoleType;
  canCreateCatalogueProducts: boolean;
  canConfirmGRN: boolean;
  canApproveAdjustments: boolean;
  initials: string;
}

export interface InventoryState {
  tenantId: string;
  products: Product[];
  warehouses: Warehouse[];
  marketplaces: MarketplaceDefinition[];
  stockBalances: StockBalance[];
  marketplaceStocks: MarketplaceStock[];
  ayksaPurchaseOrders: AyksaPurchaseOrder[];
  grns: GRN[];
  transfers: StockTransfer[];
  adjustments: StockAdjustment[];
  orderReservations: OrderReservation[];
  dispatches: StockDispatch[];
  returns: StockReturn[];
  movements: StockMovement[];
  reconciliationSessions: ReconciliationSession[];
  reconciliationDiscrepancies: ReconciliationDiscrepancy[];
  excelImportBatches: ExcelImportBatch[];
  lastMarketplaceSyncAt?: string;
  currentUserId: string;
  lastUpdated: string;
}

export interface InventoryAlert {
  id: string;
  title: string;
  description: string;
  severity: 'warning' | 'danger' | 'info';
  targetPage: PageId;
  targetSubTab?: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  message?: string;
}
