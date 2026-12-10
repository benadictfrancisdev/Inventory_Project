import { DEFAULT_TENANT_ID } from '../data/demoData';
import {
  AdjustmentReason,
  AdjustmentType,
  AyksaPurchaseOrder,
  DiscrepancyClassification,
  ExcelImportBatch,
  GRN,
  GRNItem,
  InventoryAlert,
  InventoryState,
  InvestigationStatus,
  MarketplaceChannel,
  MarketplaceDefinition,
  MarketplaceReconciliationStatus,
  MarketplaceStock,
  OrderReservation,
  Product,
  ProductImageHistoryEntry,
  ReconciliationDiscrepancy,
  ReconciliationSession,
  StockAdjustment,
  StockBalance,
  StockDispatch,
  StockHealthStatus,
  StockMovement,
  StockReturn,
  StockTransfer,
  UserProfile,
  Warehouse,
} from '../types/inventory';
import { generateId, generateReferenceNumber } from '../utils/formatters';
import { MarketplaceReportRowInput } from './marketplaceSyncService';

export interface ProductStockSummary {
  product: Product;
  physicalStock: number;
  reservedStock: number;
  availableStock: number;
  inTransitStock: number;
  stockValue: number;
  healthStatus: StockHealthStatus;
}

export interface DashboardKPIs {
  totalProducts: number;
  physicalStock: number;
  reservedStock: number;
  availableStock: number;
  marketplaceStock: number;
  lowStockCount: number;
  outOfStockCount: number;
  totalWarehouses: number;
  totalStockValue: number;
  reconciliationDiscrepancies: number;
}

export function getAvailableQuantity(balance?: Pick<StockBalance, 'physicalQuantity' | 'reservedQuantity'>): number {
  if (!balance) return 0;
  return Math.max(0, balance.physicalQuantity - balance.reservedQuantity);
}

export function getBalance(
  state: InventoryState,
  productId: string,
  warehouseId: string
): StockBalance | undefined {
  return state.stockBalances.find(
    (b) => b.productId === productId && b.warehouseId === warehouseId
  );
}

export function getStockHealthStatus(
  availableStock: number,
  physicalStock: number,
  minimumStockLevel: number
): StockHealthStatus {
  if (physicalStock <= 0 || availableStock <= 0) {
    return 'Out of Stock';
  }
  if (physicalStock <= minimumStockLevel || availableStock <= minimumStockLevel) {
    return 'Low Stock';
  }
  return 'In Stock';
}

export function getProductStockSummary(
  state: InventoryState,
  product: Product,
  warehouseFilterId?: string
): ProductStockSummary {
  const relevantBalances = state.stockBalances.filter(
    (b) =>
      b.productId === product.id &&
      (!warehouseFilterId || warehouseFilterId === 'ALL' || b.warehouseId === warehouseFilterId)
  );

  const physicalStock = relevantBalances.reduce((acc, b) => acc + b.physicalQuantity, 0);
  const reservedStock = relevantBalances.reduce((acc, b) => acc + b.reservedQuantity, 0);
  const inTransitStock = relevantBalances.reduce((acc, b) => acc + b.inTransitQuantity, 0);
  const availableStock = Math.max(0, physicalStock - reservedStock);
  const stockValue = Number(((physicalStock + inTransitStock) * product.averageCost).toFixed(2));
  const healthStatus = getStockHealthStatus(
    availableStock,
    physicalStock,
    product.minimumStockLevel
  );

  return {
    product,
    physicalStock,
    reservedStock,
    availableStock,
    inTransitStock,
    stockValue,
    healthStatus,
  };
}

export function calculateDashboardKPIs(state: InventoryState): DashboardKPIs {
  const summaries = state.products.map((p) => getProductStockSummary(state, p));
  const marketplaceStock = state.marketplaceStocks.reduce(
    (acc, m) => acc + getMarketplaceRemaining(m),
    0
  );
  const reconciliationDiscrepancies = state.reconciliationDiscrepancies.filter(
    (d) =>
      d.discrepancyType !== 'Matched' &&
      d.investigationStatus !== 'Resolved' &&
      d.investigationStatus !== 'Closed' &&
      d.investigationStatus !== 'Matched'
  ).length;

  return {
    totalProducts: state.products.length,
    physicalStock: summaries.reduce((acc, s) => acc + s.physicalStock, 0),
    reservedStock: summaries.reduce((acc, s) => acc + s.reservedStock, 0),
    availableStock: summaries.reduce((acc, s) => acc + s.availableStock, 0),
    marketplaceStock,
    lowStockCount: summaries.filter((s) => s.healthStatus === 'Low Stock').length,
    outOfStockCount: summaries.filter((s) => s.healthStatus === 'Out of Stock').length,
    totalWarehouses: state.warehouses.filter((w) => w.status === 'Active').length,
    totalStockValue: Number(
      summaries.reduce((acc, s) => acc + s.stockValue, 0).toFixed(2)
    ),
    reconciliationDiscrepancies,
  };
}

export function calculateWeightedAverageCost(
  oldQuantity: number,
  oldAverageCost: number,
  newQuantity: number,
  newPurchaseCost: number
): number {
  const totalQty = oldQuantity + newQuantity;
  if (totalQty <= 0) return newPurchaseCost;
  const weighted = (oldQuantity * oldAverageCost + newQuantity * newPurchaseCost) / totalQty;
  return Number(weighted.toFixed(2));
}

export function getMarketplaceRemaining(entry: MarketplaceStock): number {
  // Remaining units held at marketplace = Sent - Sold + Returned (never below 0)
  return Math.max(0, entry.sentQuantity - entry.soldQuantity + entry.returnedQuantity);
}

export function computeInventoryAlerts(state: InventoryState): InventoryAlert[] {
  const alerts: InventoryAlert[] = [];

  for (const product of state.products) {
    const summary = getProductStockSummary(state, product);
    if (summary.healthStatus === 'Out of Stock') {
      alerts.push({
        id: `alert-oos-${product.id}`,
        title: `${product.sku} is Out of Stock`,
        description: `${product.name} has 0 available units across warehouses.`,
        severity: 'danger',
        targetPage: 'inventory',
        targetSubTab: 'products',
      });
    } else if (summary.healthStatus === 'Low Stock') {
      alerts.push({
        id: `alert-low-${product.id}`,
        title: `Low Stock: ${product.sku}`,
        description: `${summary.availableStock} available vs minimum threshold of ${product.minimumStockLevel}.`,
        severity: 'warning',
        targetPage: 'inventory',
        targetSubTab: 'products',
      });
    }
  }

  const pendingAdjustments = state.adjustments.filter((a) => a.status === 'Pending Approval');
  for (const adj of pendingAdjustments) {
    const product = state.products.find((p) => p.id === adj.productId);
    alerts.push({
      id: `alert-adj-${adj.id}`,
      title: `Approval Needed: ${adj.adjustmentNumber}`,
      description: `${adj.adjustmentType} ${adj.quantity} units of ${product?.sku ?? 'SKU'} (${adj.reason}).`,
      severity: 'info',
      targetPage: 'stock-operations',
      targetSubTab: 'adjustments',
    });
  }

  const inTransitTransfers = state.transfers.filter((t) => t.status === 'In Transit');
  for (const trf of inTransitTransfers) {
    const product = state.products.find((p) => p.id === trf.productId);
    const dest = state.warehouses.find((w) => w.id === trf.destinationWarehouseId);
    alerts.push({
      id: `alert-trf-${trf.id}`,
      title: `In Transit: ${trf.transferNumber}`,
      description: `${trf.quantity} units of ${product?.sku ?? 'SKU'} arriving at ${dest?.name ?? 'Warehouse'}.`,
      severity: 'info',
      targetPage: 'stock-operations',
      targetSubTab: 'transfers',
    });
  }

  const openDiscrepancies = state.reconciliationDiscrepancies.filter(
    (d) =>
      d.discrepancyType !== 'Matched' &&
      d.investigationStatus !== 'Resolved' &&
      d.investigationStatus !== 'Closed' &&
      d.investigationStatus !== 'Matched'
  );
  for (const disc of openDiscrepancies) {
    const product = state.products.find((p) => p.id === disc.productId);
    alerts.push({
      id: `alert-rec-${disc.id}`,
      title: `Reconciliation: ${product?.sku ?? 'SKU'} (${disc.discrepancyType})`,
      description: `Session ${disc.sessionNumber} · Phys var: ${disc.physicalVariance}, Mkt var: ${disc.marketplaceVariance}.`,
      severity: 'warning',
      targetPage: 'movement-reports',
      targetSubTab: 'reconciliation',
    });
  }

  return alerts;
}

function upsertStockBalance(
  balances: StockBalance[],
  productId: string,
  warehouseId: string,
  updater: (current: StockBalance) => StockBalance
): { nextBalances: StockBalance[]; updatedBalance: StockBalance } {
  const now = new Date().toISOString();
  const idx = balances.findIndex(
    (b) => b.productId === productId && b.warehouseId === warehouseId
  );

  if (idx === -1) {
    const created: StockBalance = updater({
      id: generateId('bal'),
      productId,
      warehouseId,
      physicalQuantity: 0,
      reservedQuantity: 0,
      inTransitQuantity: 0,
      updatedAt: now,
    });
    return {
      nextBalances: [...balances, created],
      updatedBalance: created,
    };
  }

  const updated = updater({ ...balances[idx], updatedAt: now });
  const nextBalances = [...balances];
  nextBalances[idx] = updated;
  return { nextBalances, updatedBalance: updated };
}

export function addOrUpdateProduct(
  state: InventoryState,
  input: Omit<Product, 'id' | 'createdAt' | 'updatedAt'> & {
    id?: string;
    catalogueQuantity?: number;
    catalogueQuantityType?: 'Physical' | 'Expected';
    openingWarehouseId?: string;
  },
  actor?: UserProfile
): InventoryState {
  const normalizedSku = input.sku.trim().toUpperCase();
  if (!input.name.trim()) throw new Error('Product name is required.');
  if (!normalizedSku) throw new Error('SKU is required.');
  if (!input.category.trim()) throw new Error('Category is required.');
  if (input.averageCost < 0) throw new Error('Purchase cost cannot be negative.');
  if (input.sellingPrice < 0) throw new Error('Selling price cannot be negative.');
  if (input.minimumStockLevel < 0) throw new Error('Minimum stock level cannot be negative.');

  const duplicate = state.products.find(
    (p) => p.sku.trim().toUpperCase() === normalizedSku && p.id !== input.id
  );
  if (duplicate) {
    throw new Error(`SKU "${normalizedSku}" already exists on "${duplicate.name}".`);
  }

  const now = new Date().toISOString();
  const {
    catalogueQuantity = 0,
    catalogueQuantityType = 'Expected',
    openingWarehouseId,
    ...productFields
  } = input;

  if (input.id) {
    const existing = state.products.find((p) => p.id === input.id);
    if (!existing) throw new Error('Product not found.');

    const nextHistory = [...(existing.imageHistory ?? [])];
    if (productFields.imageUrl && productFields.imageUrl !== existing.imageUrl) {
      nextHistory.unshift({
        id: generateId('img'),
        previousUrl: existing.imageUrl,
        newUrl: productFields.imageUrl,
        source: 'Manual Edit',
        changedBy: actor?.name ?? 'Admin',
        changedAt: now,
      });
    }

    const updatedProduct: Product = {
      ...existing,
      ...productFields,
      id: existing.id,
      tenantId: existing.tenantId || state.tenantId || DEFAULT_TENANT_ID,
      sku: normalizedSku,
      imageHistory: nextHistory,
      updatedAt: now,
    };

    return {
      ...state,
      products: state.products.map((p) => (p.id === existing.id ? updatedProduct : p)),
      lastUpdated: now,
    };
  }

  if (actor && !actor.canCreateCatalogueProducts) {
    throw new Error(
      `${actor.name} (${actor.role}) does not have Admin permission to create products in Catalogue.`
    );
  }

  if (catalogueQuantity < 0) {
    throw new Error('Catalogue quantity cannot be negative.');
  }

  const isPhysicalOpening = catalogueQuantityType === 'Physical' && catalogueQuantity > 0;
  const targetWarehouse =
    state.warehouses.find((w) => w.id === openingWarehouseId) ?? state.warehouses[0];

  if (isPhysicalOpening && !targetWarehouse) {
    throw new Error('Select a warehouse to post physical opening stock.');
  }

  const newProduct: Product = {
    ...productFields,
    id: generateId('prod'),
    sku: normalizedSku,
    expectedQuantity:
      catalogueQuantityType === 'Expected' && catalogueQuantity > 0
        ? catalogueQuantity
        : 0,
    createdAt: now,
    updatedAt: now,
  };

  // Initialize balance rows for all warehouses; only post physical qty to target warehouse if Physical
  const newBalances: StockBalance[] = state.warehouses.map((w) => ({
    id: generateId('bal'),
    productId: newProduct.id,
    warehouseId: w.id,
    physicalQuantity: isPhysicalOpening && w.id === targetWarehouse?.id ? catalogueQuantity : 0,
    reservedQuantity: 0,
    inTransitQuantity: 0,
    updatedAt: now,
  }));

  const openingMovements: StockMovement[] = [];
  if (isPhysicalOpening && targetWarehouse) {
    openingMovements.push({
      id: generateId('mov'),
      date: now,
      productId: newProduct.id,
      sku: newProduct.sku,
      productName: newProduct.name,
      variant: newProduct.variant,
      batchNumber: 'OPENING-CAT',
      warehouseId: targetWarehouse.id,
      warehouseName: targetWarehouse.name,
      movementType: 'Stock Inward',
      quantityIn: catalogueQuantity,
      quantityOut: 0,
      balanceAfter: catalogueQuantity,
      referenceNumber: `CAT-${newProduct.sku}`,
      createdBy: actor?.name ?? 'Admin',
      unitCost: newProduct.averageCost,
      notes: 'Controlled opening stock posted from Product Catalogue',
    });
  }

  return {
    ...state,
    products: [newProduct, ...state.products],
    stockBalances: [...state.stockBalances, ...newBalances],
    movements: [...openingMovements, ...state.movements],
    lastUpdated: now,
  };
}

export function addWarehouse(
  state: InventoryState,
  input: { name: string; code: string; location: string }
): InventoryState {
  const name = input.name.trim();
  const code = input.code.trim().toUpperCase();
  const location = input.location.trim();

  if (!name) throw new Error('Warehouse name is required.');
  if (!code) throw new Error('Warehouse code is required.');
  if (!location) throw new Error('Warehouse location is required.');

  if (state.warehouses.some((w) => w.name.toLowerCase() === name.toLowerCase())) {
    throw new Error(`Warehouse "${name}" already exists.`);
  }
  if (state.warehouses.some((w) => w.code.toUpperCase() === code)) {
    throw new Error(`Warehouse code "${code}" already exists.`);
  }

  const now = new Date().toISOString();
  const newWarehouse: Warehouse = {
    id: generateId('wh'),
    name,
    code,
    location,
    status: 'Active',
    createdAt: now,
  };

  const newBalances: StockBalance[] = state.products.map((p) => ({
    id: generateId('bal'),
    productId: p.id,
    warehouseId: newWarehouse.id,
    physicalQuantity: 0,
    reservedQuantity: 0,
    inTransitQuantity: 0,
    updatedAt: now,
  }));

  return {
    ...state,
    warehouses: [...state.warehouses, newWarehouse],
    stockBalances: [...state.stockBalances, ...newBalances],
    lastUpdated: now,
  };
}

export function saveGRNDraft(
  state: InventoryState,
  input: {
    id?: string;
    grnNumber?: string;
    receivedDate: string;
    supplierName: string;
    invoiceNumber: string;
    warehouseId: string;
    notes: string;
    items: Omit<GRNItem, 'id'>[];
  },
  actor: UserProfile
): { nextState: InventoryState; grn: GRN } {
  if (!input.supplierName.trim()) throw new Error('Supplier name is required.');
  if (!input.invoiceNumber.trim()) throw new Error('Invoice number is required.');
  if (!input.warehouseId) throw new Error('Warehouse selection is required.');
  if (!input.items.length) throw new Error('Add at least one product row.');

  for (const item of input.items) {
    if (!item.productId) throw new Error('Select a product for every row.');
    if (item.receivedQuantity <= 0) throw new Error('Received quantity must be greater than 0.');
    if (item.unitCost < 0) throw new Error('Unit purchase cost cannot be negative.');
  }

  const now = new Date().toISOString();

  if (input.id) {
    const existing = state.grns.find((g) => g.id === input.id);
    if (!existing) throw new Error('GRN not found.');
    if (existing.status === 'Confirmed') {
      throw new Error('Confirmed GRNs cannot be modified.');
    }
    const updated: GRN = {
      ...existing,
      receivedDate: input.receivedDate,
      supplierName: input.supplierName.trim(),
      invoiceNumber: input.invoiceNumber.trim(),
      warehouseId: input.warehouseId,
      notes: input.notes.trim(),
      items: input.items.map((item) => ({ ...item, id: generateId('grn-item') })),
    };

    return {
      nextState: {
        ...state,
        grns: state.grns.map((g) => (g.id === updated.id ? updated : g)),
        lastUpdated: now,
      },
      grn: updated,
    };
  }

  const grnNumber =
    input.grnNumber ||
    generateReferenceNumber(
      'GRN',
      state.grns.map((g) => g.grnNumber)
    );

  const created: GRN = {
    id: generateId('grn'),
    grnNumber,
    receivedDate: input.receivedDate,
    supplierName: input.supplierName.trim(),
    invoiceNumber: input.invoiceNumber.trim(),
    warehouseId: input.warehouseId,
    notes: input.notes.trim(),
    status: 'Draft',
    items: input.items.map((item) => ({ ...item, id: generateId('grn-item') })),
    createdBy: actor.name,
    createdAt: now,
  };

  return {
    nextState: {
      ...state,
      grns: [created, ...state.grns],
      lastUpdated: now,
    },
    grn: created,
  };
}

export function confirmGRN(
  state: InventoryState,
  grnId: string,
  actor: UserProfile
): { nextState: InventoryState; grn: GRN } {
  if (!actor.canConfirmGRN) {
    throw new Error(
      `${actor.name} (${actor.role}) cannot confirm GRNs. Only Admin or Manager can confirm.`
    );
  }
  const existing = state.grns.find((g) => g.id === grnId);
  if (!existing) throw new Error('GRN record not found.');
  if (existing.status === 'Confirmed') {
    throw new Error(`Duplicate confirmation prevented: ${existing.grnNumber} is already confirmed.`);
  }

  const warehouse = state.warehouses.find((w) => w.id === existing.warehouseId);
  if (!warehouse) throw new Error('Selected warehouse not found.');

  const now = new Date().toISOString();
  let nextBalances = [...state.stockBalances];
  let nextProducts = [...state.products];
  const newMovements: StockMovement[] = [];

  for (const item of existing.items) {
    const productIdx = nextProducts.findIndex((p) => p.id === item.productId);
    if (productIdx === -1) throw new Error('Product in GRN not found.');

    const product = nextProducts[productIdx];

    // Total existing company quantity across all warehouses (physical + in-transit)
    const oldTotalQty = nextBalances
      .filter((b) => b.productId === product.id)
      .reduce((acc, b) => acc + b.physicalQuantity + b.inTransitQuantity, 0);

    const newAvgCost = calculateWeightedAverageCost(
      oldTotalQty,
      product.averageCost,
      item.receivedQuantity,
      item.unitCost
    );

    nextProducts[productIdx] = {
      ...product,
      averageCost: newAvgCost,
      expectedQuantity: Math.max(0, (product.expectedQuantity ?? 0) - item.receivedQuantity),
      updatedAt: now,
    };

    const upsertRes = upsertStockBalance(
      nextBalances,
      product.id,
      warehouse.id,
      (bal) => ({
        ...bal,
        physicalQuantity: bal.physicalQuantity + item.receivedQuantity,
      })
    );
    nextBalances = upsertRes.nextBalances;

    newMovements.push({
      id: generateId('mov'),
      date: now,
      productId: product.id,
      sku: product.sku,
      productName: product.name,
      variant: product.variant,
      batchNumber: item.batchNumber?.trim() || undefined,
      warehouseId: warehouse.id,
      warehouseName: warehouse.name,
      movementType: 'Stock Inward',
      quantityIn: item.receivedQuantity,
      quantityOut: 0,
      balanceAfter: upsertRes.updatedBalance.physicalQuantity,
      referenceNumber: existing.grnNumber,
      createdBy: actor.name,
      unitCost: item.unitCost,
      notes: `Supplier: ${existing.supplierName} · Inv: ${existing.invoiceNumber}`,
    });
  }

  const confirmedGRN: GRN = {
    ...existing,
    status: 'Confirmed',
    confirmedAt: now,
    confirmedBy: actor.name,
  };

  return {
    nextState: {
      ...state,
      products: nextProducts,
      stockBalances: nextBalances,
      grns: state.grns.map((g) => (g.id === confirmedGRN.id ? confirmedGRN : g)),
      movements: [...newMovements, ...state.movements],
      lastUpdated: now,
    },
    grn: confirmedGRN,
  };
}

export function createStockTransfer(
  state: InventoryState,
  input: {
    sourceWarehouseId: string;
    destinationWarehouseId: string;
    productId: string;
    quantity: number;
    notes: string;
  },
  actor: UserProfile
): { nextState: InventoryState; transfer: StockTransfer } {
  if (!input.sourceWarehouseId || !input.destinationWarehouseId) {
    throw new Error('Select both source and destination warehouses.');
  }
  if (input.sourceWarehouseId === input.destinationWarehouseId) {
    throw new Error('Source and destination warehouses must be different.');
  }
  if (!input.productId) throw new Error('Select a product.');
  if (input.quantity <= 0) throw new Error('Transfer quantity must be greater than 0.');

  const product = state.products.find((p) => p.id === input.productId);
  if (!product) throw new Error('Selected product not found.');

  const sourceBalance = getBalance(state, input.productId, input.sourceWarehouseId);
  const available = getAvailableQuantity(sourceBalance);

  if (input.quantity > available) {
    throw new Error(
      `Insufficient available stock at source warehouse. Available: ${available}, Requested: ${input.quantity}.`
    );
  }

  const now = new Date().toISOString();
  const transferNumber = generateReferenceNumber(
    'TRF',
    state.transfers.map((t) => t.transferNumber)
  );

  const transfer: StockTransfer = {
    id: generateId('trf'),
    transferNumber,
    sourceWarehouseId: input.sourceWarehouseId,
    destinationWarehouseId: input.destinationWarehouseId,
    productId: input.productId,
    quantity: input.quantity,
    unitCostAtTransfer: product.averageCost,
    status: 'Created',
    notes: input.notes.trim(),
    createdBy: actor.name,
    createdAt: now,
  };

  return {
    nextState: {
      ...state,
      transfers: [transfer, ...state.transfers],
      lastUpdated: now,
    },
    transfer,
  };
}

export function dispatchStockTransfer(
  state: InventoryState,
  transferId: string,
  actor: UserProfile
): { nextState: InventoryState; transfer: StockTransfer } {
  const existing = state.transfers.find((t) => t.id === transferId);
  if (!existing) throw new Error('Transfer record not found.');
  if (existing.status !== 'Created') {
    throw new Error(`Transfer ${existing.transferNumber} has already been dispatched.`);
  }

  const product = state.products.find((p) => p.id === existing.productId);
  const sourceWh = state.warehouses.find((w) => w.id === existing.sourceWarehouseId);
  const destWh = state.warehouses.find((w) => w.id === existing.destinationWarehouseId);
  if (!product || !sourceWh || !destWh) throw new Error('Invalid transfer references.');

  const sourceBal = getBalance(state, existing.productId, existing.sourceWarehouseId);
  const available = getAvailableQuantity(sourceBal);
  if (existing.quantity > available) {
    throw new Error(
      `Cannot dispatch: Available stock at ${sourceWh.name} is now ${available} units.`
    );
  }

  const now = new Date().toISOString();
  let nextBalances = [...state.stockBalances];

  // 1. Reduce physical stock at source
  const sourceRes = upsertStockBalance(
    nextBalances,
    product.id,
    sourceWh.id,
    (bal) => ({
      ...bal,
      physicalQuantity: Math.max(0, bal.physicalQuantity - existing.quantity),
    })
  );
  nextBalances = sourceRes.nextBalances;

  // 2. Track In-Transit separately on destination balance (without increasing physical stock yet!)
  const destRes = upsertStockBalance(
    nextBalances,
    product.id,
    destWh.id,
    (bal) => ({
      ...bal,
      inTransitQuantity: bal.inTransitQuantity + existing.quantity,
    })
  );
  nextBalances = destRes.nextBalances;

  const movement: StockMovement = {
    id: generateId('mov'),
    date: now,
    productId: product.id,
    sku: product.sku,
    productName: product.name,
    warehouseId: sourceWh.id,
    warehouseName: sourceWh.name,
    movementType: 'Transfer Out',
    quantityIn: 0,
    quantityOut: existing.quantity,
    balanceAfter: sourceRes.updatedBalance.physicalQuantity,
    referenceNumber: existing.transferNumber,
    createdBy: actor.name,
    unitCost: existing.unitCostAtTransfer,
    notes: `In transit to ${destWh.name}`,
  };

  const updatedTransfer: StockTransfer = {
    ...existing,
    status: 'In Transit',
    dispatchedAt: now,
    dispatchedBy: actor.name,
  };

  return {
    nextState: {
      ...state,
      stockBalances: nextBalances,
      transfers: state.transfers.map((t) => (t.id === updatedTransfer.id ? updatedTransfer : t)),
      movements: [movement, ...state.movements],
      lastUpdated: now,
    },
    transfer: updatedTransfer,
  };
}

export function confirmTransferReceipt(
  state: InventoryState,
  transferId: string,
  actor: UserProfile
): { nextState: InventoryState; transfer: StockTransfer } {
  const existing = state.transfers.find((t) => t.id === transferId);
  if (!existing) throw new Error('Transfer record not found.');
  if (existing.status === 'Completed') {
    throw new Error(`Duplicate confirmation prevented: ${existing.transferNumber} is already received.`);
  }
  if (existing.status !== 'In Transit') {
    throw new Error('Transfer must be dispatched (In Transit) before confirming receipt.');
  }

  const product = state.products.find((p) => p.id === existing.productId);
  const sourceWh = state.warehouses.find((w) => w.id === existing.sourceWarehouseId);
  const destWh = state.warehouses.find((w) => w.id === existing.destinationWarehouseId);
  if (!product || !sourceWh || !destWh) throw new Error('Invalid transfer references.');

  const now = new Date().toISOString();

  const destRes = upsertStockBalance(
    state.stockBalances,
    product.id,
    destWh.id,
    (bal) => ({
      ...bal,
      inTransitQuantity: Math.max(0, bal.inTransitQuantity - existing.quantity),
      physicalQuantity: bal.physicalQuantity + existing.quantity,
    })
  );

  const movement: StockMovement = {
    id: generateId('mov'),
    date: now,
    productId: product.id,
    sku: product.sku,
    productName: product.name,
    warehouseId: destWh.id,
    warehouseName: destWh.name,
    movementType: 'Transfer In',
    quantityIn: existing.quantity,
    quantityOut: 0,
    balanceAfter: destRes.updatedBalance.physicalQuantity,
    referenceNumber: existing.transferNumber,
    createdBy: actor.name,
    unitCost: existing.unitCostAtTransfer,
    notes: `Received from ${sourceWh.name}`,
  };

  const completed: StockTransfer = {
    ...existing,
    status: 'Completed',
    receivedAt: now,
    receivedBy: actor.name,
  };

  return {
    nextState: {
      ...state,
      stockBalances: destRes.nextBalances,
      transfers: state.transfers.map((t) => (t.id === completed.id ? completed : t)),
      movements: [movement, ...state.movements],
      lastUpdated: now,
    },
    transfer: completed,
  };
}

export function createStockAdjustment(
  state: InventoryState,
  input: {
    warehouseId: string;
    productId: string;
    adjustmentType: AdjustmentType;
    quantity: number;
    reason: AdjustmentReason;
    notes: string;
    submitImmediately: boolean;
  },
  actor: UserProfile
): { nextState: InventoryState; adjustment: StockAdjustment } {
  if (!input.warehouseId) throw new Error('Select a warehouse.');
  if (!input.productId) throw new Error('Select a product.');
  if (input.quantity <= 0) throw new Error('Adjustment quantity must be greater than 0.');

  const balance = getBalance(state, input.productId, input.warehouseId);
  const available = getAvailableQuantity(balance);
  if (input.adjustmentType === 'Decrease' && input.quantity > available) {
    throw new Error(
      `Decrease quantity (${input.quantity}) exceeds available stock (${available}). Stock cannot go negative.`
    );
  }

  const now = new Date().toISOString();
  const adjustmentNumber = generateReferenceNumber(
    'ADJ',
    state.adjustments.map((a) => a.adjustmentNumber)
  );

  const adjustment: StockAdjustment = {
    id: generateId('adj'),
    adjustmentNumber,
    warehouseId: input.warehouseId,
    productId: input.productId,
    adjustmentType: input.adjustmentType,
    quantity: input.quantity,
    reason: input.reason,
    notes: input.notes.trim(),
    status: input.submitImmediately ? 'Pending Approval' : 'Created',
    createdById: actor.id,
    createdByName: actor.name,
    createdAt: now,
    submittedAt: input.submitImmediately ? now : undefined,
  };

  return {
    nextState: {
      ...state,
      adjustments: [adjustment, ...state.adjustments],
      lastUpdated: now,
    },
    adjustment,
  };
}

export function submitAdjustmentForApproval(
  state: InventoryState,
  adjustmentId: string
): InventoryState {
  const existing = state.adjustments.find((a) => a.id === adjustmentId);
  if (!existing) throw new Error('Adjustment not found.');
  if (existing.status !== 'Created') {
    throw new Error('Only adjustments in Created state can be submitted.');
  }
  const now = new Date().toISOString();
  return {
    ...state,
    adjustments: state.adjustments.map((a) =>
      a.id === adjustmentId
        ? { ...a, status: 'Pending Approval', submittedAt: now }
        : a
    ),
    lastUpdated: now,
  };
}

export function approveOrRejectAdjustment(
  state: InventoryState,
  adjustmentId: string,
  decision: 'Approved' | 'Rejected',
  approver: UserProfile,
  rejectionReason?: string
): { nextState: InventoryState; adjustment: StockAdjustment } {
  const existing = state.adjustments.find((a) => a.id === adjustmentId);
  if (!existing) throw new Error('Adjustment not found.');
  if (existing.status === 'Approved' || existing.status === 'Rejected') {
    throw new Error(`Adjustment ${existing.adjustmentNumber} has already been finalized.`);
  }
  if (existing.status !== 'Pending Approval') {
    throw new Error('Adjustment must be in Pending Approval state before approval.');
  }
  if (!approver.canApproveAdjustments) {
    throw new Error(`${approver.name} is not an authorized approver.`);
  }
  if (approver.id === existing.createdById) {
    throw new Error('Creator cannot approve or reject their own adjustment.');
  }

  const now = new Date().toISOString();

  if (decision === 'Rejected') {
    const rejected: StockAdjustment = {
      ...existing,
      status: 'Rejected',
      approvedById: approver.id,
      approvedByName: approver.name,
      approvedAt: now,
      rejectionReason: rejectionReason?.trim() || 'Rejected by approver',
    };
    return {
      nextState: {
        ...state,
        adjustments: state.adjustments.map((a) => (a.id === rejected.id ? rejected : a)),
        lastUpdated: now,
      },
      adjustment: rejected,
    };
  }

  const product = state.products.find((p) => p.id === existing.productId);
  const warehouse = state.warehouses.find((w) => w.id === existing.warehouseId);
  if (!product || !warehouse) throw new Error('Invalid product or warehouse.');

  const currentBal = getBalance(state, product.id, warehouse.id);
  const available = getAvailableQuantity(currentBal);

  if (existing.adjustmentType === 'Decrease' && existing.quantity > available) {
    throw new Error(
      `Cannot approve decrease: Available stock (${available}) is lower than adjustment quantity (${existing.quantity}).`
    );
  }

  const delta = existing.adjustmentType === 'Increase' ? existing.quantity : -existing.quantity;
  const upsertRes = upsertStockBalance(
    state.stockBalances,
    product.id,
    warehouse.id,
    (bal) => ({
      ...bal,
      physicalQuantity: Math.max(0, bal.physicalQuantity + delta),
    })
  );

  const movement: StockMovement = {
    id: generateId('mov'),
    date: now,
    productId: product.id,
    sku: product.sku,
    productName: product.name,
    warehouseId: warehouse.id,
    warehouseName: warehouse.name,
    movementType:
      existing.adjustmentType === 'Increase'
        ? 'Adjustment Increase'
        : 'Adjustment Decrease',
    quantityIn: existing.adjustmentType === 'Increase' ? existing.quantity : 0,
    quantityOut: existing.adjustmentType === 'Decrease' ? existing.quantity : 0,
    balanceAfter: upsertRes.updatedBalance.physicalQuantity,
    referenceNumber: existing.adjustmentNumber,
    createdBy: existing.createdByName,
    approvedBy: approver.name,
    unitCost: product.averageCost,
    notes: `${existing.reason}${existing.notes ? ` · ${existing.notes}` : ''}`,
  };

  const approved: StockAdjustment = {
    ...existing,
    status: 'Approved',
    approvedById: approver.id,
    approvedByName: approver.name,
    approvedAt: now,
  };

  let nextDiscrepancies = state.reconciliationDiscrepancies;
  let nextSessions = state.reconciliationSessions;
  if (existing.linkedDiscrepancyId) {
    nextDiscrepancies = state.reconciliationDiscrepancies.map((d) =>
      d.id === existing.linkedDiscrepancyId
        ? {
            ...d,
            investigationStatus: 'Resolved',
            resolvedBy: approver.name,
            resolvedAt: now,
          }
        : d
    );
  }

  return {
    nextState: {
      ...state,
      stockBalances: upsertRes.nextBalances,
      adjustments: state.adjustments.map((a) => (a.id === approved.id ? approved : a)),
      reconciliationDiscrepancies: nextDiscrepancies,
      reconciliationSessions: nextSessions,
      movements: [movement, ...state.movements],
      lastUpdated: now,
    },
    adjustment: approved,
  };
}

export function createAndConfirmDispatch(
  state: InventoryState,
  input: {
    orderReference: string;
    customerOrMarketplace: string;
    warehouseId: string;
    dispatchDate: string;
    notes: string;
    items: Array<{
      productId: string;
      quantity: number;
      releaseReservedQuantity: number;
    }>;
  },
  actor: UserProfile
): { nextState: InventoryState; dispatch: StockDispatch } {
  if (!input.orderReference.trim()) throw new Error('Order reference is required.');
  if (!input.customerOrMarketplace.trim()) {
    throw new Error('Customer or marketplace name is required.');
  }
  if (!input.warehouseId) throw new Error('Select a warehouse.');
  if (!input.items.length) throw new Error('Add at least one product to dispatch.');

  const warehouse = state.warehouses.find((w) => w.id === input.warehouseId);
  if (!warehouse) throw new Error('Warehouse not found.');

  // Aggregate per product in case same product appears multiple times
  const qtyByProduct = new Map<string, { qty: number; releaseRes: number }>();
  for (const item of input.items) {
    if (!item.productId) throw new Error('Select a product for every row.');
    if (item.quantity <= 0) throw new Error('Dispatch quantity must be greater than 0.');
    if (item.releaseReservedQuantity < 0) {
      throw new Error('Released reservation quantity cannot be negative.');
    }
    if (item.releaseReservedQuantity > item.quantity) {
      throw new Error('Released reserved stock cannot exceed dispatch quantity.');
    }
    const prev = qtyByProduct.get(item.productId) ?? { qty: 0, releaseRes: 0 };
    qtyByProduct.set(item.productId, {
      qty: prev.qty + item.quantity,
      releaseRes: prev.releaseRes + item.releaseReservedQuantity,
    });
  }

  for (const [productId, req] of qtyByProduct.entries()) {
    const product = state.products.find((p) => p.id === productId);
    if (!product) throw new Error('Product not found.');
    const bal = getBalance(state, productId, warehouse.id);
    const physical = bal?.physicalQuantity ?? 0;
    const reserved = bal?.reservedQuantity ?? 0;
    const available = getAvailableQuantity(bal);

    if (req.releaseRes > reserved) {
      throw new Error(
        `Cannot release ${req.releaseRes} reserved units of ${product.sku}; only ${reserved} reserved.`
      );
    }

    const effectiveAvailable = available + req.releaseRes;
    if (req.qty > effectiveAvailable || req.qty > physical) {
      throw new Error(
        `Insufficient stock for ${product.sku} in ${warehouse.name}. Available: ${available}${
          req.releaseRes > 0 ? ` (+${req.releaseRes} reserved released)` : ''
        }, Requested: ${req.qty}.`
      );
    }
  }

  const now = new Date().toISOString();
  const dispatchNumber = generateReferenceNumber(
    'DSP',
    state.dispatches.map((d) => d.dispatchNumber)
  );

  let nextBalances = [...state.stockBalances];
  const newMovements: StockMovement[] = [];

  for (const item of input.items) {
    const product = state.products.find((p) => p.id === item.productId)!;

    if (item.releaseReservedQuantity > 0) {
      const releaseRes = upsertStockBalance(
        nextBalances,
        product.id,
        warehouse.id,
        (bal) => ({
          ...bal,
          reservedQuantity: Math.max(0, bal.reservedQuantity - item.releaseReservedQuantity),
        })
      );
      nextBalances = releaseRes.nextBalances;

      newMovements.push({
        id: generateId('mov'),
        date: now,
        productId: product.id,
        sku: product.sku,
        productName: product.name,
        warehouseId: warehouse.id,
        warehouseName: warehouse.name,
        movementType: 'Reservation Release',
        quantityIn: item.releaseReservedQuantity,
        quantityOut: 0,
        balanceAfter: releaseRes.updatedBalance.physicalQuantity,
        referenceNumber: dispatchNumber,
        createdBy: actor.name,
        notes: `Released reserved stock for ${input.orderReference}`,
      });
    }

    const dispRes = upsertStockBalance(
      nextBalances,
      product.id,
      warehouse.id,
      (bal) => ({
        ...bal,
        physicalQuantity: Math.max(0, bal.physicalQuantity - item.quantity),
      })
    );
    nextBalances = dispRes.nextBalances;

    newMovements.push({
      id: generateId('mov'),
      date: now,
      productId: product.id,
      sku: product.sku,
      productName: product.name,
      warehouseId: warehouse.id,
      warehouseName: warehouse.name,
      movementType: 'Dispatch',
      quantityIn: 0,
      quantityOut: item.quantity,
      balanceAfter: dispRes.updatedBalance.physicalQuantity,
      referenceNumber: dispatchNumber,
      createdBy: actor.name,
      unitCost: product.averageCost,
      notes: `Order ${input.orderReference} · ${input.customerOrMarketplace}`,
    });
  }

  const dispatch: StockDispatch = {
    id: generateId('dsp'),
    dispatchNumber,
    orderReference: input.orderReference.trim(),
    customerOrMarketplace: input.customerOrMarketplace.trim(),
    warehouseId: warehouse.id,
    dispatchDate: input.dispatchDate,
    notes: input.notes.trim(),
    status: 'Confirmed',
    items: input.items.map((item) => ({
      ...item,
      id: generateId('dsp-item'),
    })),
    createdBy: actor.name,
    createdAt: now,
  };

  return {
    nextState: {
      ...state,
      stockBalances: nextBalances,
      dispatches: [dispatch, ...state.dispatches],
      movements: [...newMovements, ...state.movements],
      lastUpdated: now,
    },
    dispatch,
  };
}

export function upsertMarketplaceStockEntry(
  state: InventoryState,
  input: {
    id?: string;
    productId: string;
    marketplace: MarketplaceChannel;
    channelLabel?: string;
    marketplaceWarehouse?: string;
    sentQuantity: number;
    soldQuantity: number;
    returnedQuantity: number;
    marketplaceReportedQty?: number;
    notes?: string;
  },
  actor: UserProfile
): InventoryState {
  if (!input.productId) throw new Error('Select a product.');
  if (input.sentQuantity < 0 || input.soldQuantity < 0 || input.returnedQuantity < 0) {
    throw new Error('Marketplace quantities cannot be negative.');
  }
  if (input.soldQuantity > input.sentQuantity + input.returnedQuantity) {
    throw new Error('Sold quantity cannot exceed sent + returned units.');
  }

  const product = state.products.find((p) => p.id === input.productId);
  if (!product) throw new Error('Product not found.');

  const now = new Date().toISOString();
  const primaryWarehouse = state.warehouses[0];
  const ref = `MKT-${input.marketplace.toUpperCase().slice(0, 3)}-${Date.now().toString().slice(-4)}`;

  const existing = input.id
    ? state.marketplaceStocks.find((m) => m.id === input.id)
    : state.marketplaceStocks.find(
        (m) =>
          m.productId === input.productId &&
          m.marketplace === input.marketplace &&
          (input.marketplace !== 'Other' ||
            (m.channelLabel ?? '').toLowerCase() === (input.channelLabel ?? '').toLowerCase())
      );

  const newMovements: StockMovement[] = [];
  const channelTitle =
    input.marketplace === 'Other' && input.channelLabel?.trim()
      ? input.channelLabel.trim()
      : input.marketplace;
  const defaultHub =
    input.marketplace === 'Tunez Shop'
      ? 'Tunez D2C Online Fulfilment'
      : input.marketplace === 'Ayksa Purchase Orders'
        ? 'Ayksa B2B PO Fulfilment Gateway'
        : input.marketplace === 'Flipkart'
          ? 'Flipkart FBF Hub'
          : input.marketplace === 'Amazon'
            ? 'Amazon FBA Hub'
            : `${channelTitle} Hub`;

  const computedRemaining = Math.max(
    0,
    input.sentQuantity - input.soldQuantity + input.returnedQuantity
  );
  const reconciliationStatus: MarketplaceReconciliationStatus =
    input.marketplaceReportedQty === undefined
      ? existing?.reconciliationStatus ?? 'Pending Review'
      : input.marketplaceReportedQty === computedRemaining
        ? 'Matched'
        : 'Discrepancy';

  if (existing) {
    const deltaSent = input.sentQuantity - existing.sentQuantity;
    const deltaSold = input.soldQuantity - existing.soldQuantity;
    const deltaRet = input.returnedQuantity - existing.returnedQuantity;
    const nextRemaining = computedRemaining;

    if (deltaSent > 0 && primaryWarehouse) {
      newMovements.push({
        id: generateId('mov'),
        date: now,
        productId: product.id,
        sku: product.sku,
        productName: product.name,
        warehouseId: primaryWarehouse.id,
        warehouseName: `${channelTitle} (Marketplace)`,
        movementType: 'Marketplace Allocation',
        quantityIn: deltaSent,
        quantityOut: 0,
        balanceAfter: nextRemaining,
        referenceNumber: ref,
        createdBy: actor.name,
        notes: `Allocated ${deltaSent} units to ${channelTitle}`,
      });
    }
    if (deltaSold > 0 && primaryWarehouse) {
      newMovements.push({
        id: generateId('mov'),
        date: now,
        productId: product.id,
        sku: product.sku,
        productName: product.name,
        warehouseId: primaryWarehouse.id,
        warehouseName: `${channelTitle} (Marketplace)`,
        movementType: 'Marketplace Sale',
        quantityIn: 0,
        quantityOut: deltaSold,
        balanceAfter: nextRemaining,
        referenceNumber: ref,
        createdBy: actor.name,
        notes: `Recorded ${deltaSold} sold on ${channelTitle}`,
      });
    }
    if (deltaRet > 0 && primaryWarehouse) {
      newMovements.push({
        id: generateId('mov'),
        date: now,
        productId: product.id,
        sku: product.sku,
        productName: product.name,
        warehouseId: primaryWarehouse.id,
        warehouseName: `${channelTitle} (Marketplace)`,
        movementType: 'Marketplace Return',
        quantityIn: deltaRet,
        quantityOut: 0,
        balanceAfter: nextRemaining,
        referenceNumber: ref,
        createdBy: actor.name,
        notes: `Customer return logged on ${channelTitle}`,
      });
    }

    const updated: MarketplaceStock = {
      ...existing,
      marketplace: input.marketplace,
      channelLabel: input.channelLabel?.trim(),
      marketplaceWarehouse:
        input.marketplaceWarehouse?.trim() || existing.marketplaceWarehouse,
      sentQuantity: input.sentQuantity,
      soldQuantity: input.soldQuantity,
      returnedQuantity: input.returnedQuantity,
      marketplaceReportedQty:
        input.marketplaceReportedQty ?? existing.marketplaceReportedQty,
      reconciliationStatus,
      notes: input.notes?.trim(),
      updatedAt: now,
    };

    return {
      ...state,
      marketplaceStocks: state.marketplaceStocks.map((m) =>
        m.id === existing.id ? updated : m
      ),
      movements: [...newMovements, ...state.movements],
      lastMarketplaceSyncAt: now,
      lastUpdated: now,
    };
  }

  const created: MarketplaceStock = {
    id: generateId('mp'),
    tenantId: state.tenantId || DEFAULT_TENANT_ID,
    productId: input.productId,
    marketplace: input.marketplace,
    channelLabel:
      input.marketplace === 'Tunez Shop'
        ? 'Tunez Shop'
        : input.marketplace === 'Ayksa Purchase Orders'
          ? 'Ayksa - Purchase Orders'
          : input.channelLabel?.trim(),
    marketplaceWarehouse:
      input.marketplaceWarehouse?.trim() || defaultHub,
    sentQuantity: input.sentQuantity,
    soldQuantity: input.soldQuantity,
    returnedQuantity: input.returnedQuantity,
    marketplaceReportedQty: input.marketplaceReportedQty,
    reconciliationStatus,
    notes: input.notes?.trim(),
    updatedAt: now,
  };

  if (primaryWarehouse) {
    newMovements.push({
      id: generateId('mov'),
      date: now,
      productId: product.id,
      sku: product.sku,
      productName: product.name,
      warehouseId: primaryWarehouse.id,
      warehouseName: `${channelTitle} (Marketplace)`,
      movementType: 'Marketplace Allocation',
      quantityIn: input.sentQuantity,
      quantityOut: 0,
      balanceAfter: getMarketplaceRemaining(created),
      referenceNumber: ref,
      createdBy: actor.name,
      notes: `Manual marketplace entry for ${channelTitle}`,
    });
  }

  return {
    ...state,
    marketplaceStocks: [created, ...state.marketplaceStocks],
    movements: [...newMovements, ...state.movements],
    lastMarketplaceSyncAt: now,
    lastUpdated: now,
  };
}

export function reserveOrderStock(
  state: InventoryState,
  input: {
    orderReference: string;
    partnerName: string;
    warehouseId: string;
    productId: string;
    quantity: number;
  },
  actor: UserProfile
): { nextState: InventoryState; reservation: OrderReservation } {
  const orderRef = input.orderReference.trim().toUpperCase();
  if (!orderRef) throw new Error('Order reference is required.');
  if (!input.partnerName.trim()) throw new Error('Partner or customer name is required.');
  if (!input.warehouseId || !input.productId) {
    throw new Error('Select both warehouse and product.');
  }
  if (input.quantity <= 0) throw new Error('Order quantity must be greater than 0.');

  const duplicateOrder = state.orderReservations.find(
    (o) => o.orderReference.toUpperCase() === orderRef && o.status === 'Reserved'
  );
  if (duplicateOrder) {
    throw new Error(`Order "${orderRef}" already has an active stock reservation.`);
  }

  const product = state.products.find((p) => p.id === input.productId);
  const warehouse = state.warehouses.find((w) => w.id === input.warehouseId);
  if (!product || !warehouse) throw new Error('Invalid product or warehouse.');

  const bal = getBalance(state, product.id, warehouse.id);
  const available = getAvailableQuantity(bal);
  if (input.quantity > available) {
    throw new Error(
      `Insufficient stock (only ${available} available in ${warehouse.name} for ${product.sku}).`
    );
  }

  const now = new Date().toISOString();
  const resUpsert = upsertStockBalance(
    state.stockBalances,
    product.id,
    warehouse.id,
    (b) => ({
      ...b,
      reservedQuantity: b.reservedQuantity + input.quantity,
    })
  );

  const reservation: OrderReservation = {
    id: generateId('ord-res'),
    orderReference: orderRef,
    partnerName: input.partnerName.trim(),
    warehouseId: warehouse.id,
    productId: product.id,
    quantity: input.quantity,
    status: 'Reserved',
    createdBy: actor.name,
    createdAt: now,
  };

  const movement: StockMovement = {
    id: generateId('mov'),
    date: now,
    productId: product.id,
    sku: product.sku,
    productName: product.name,
    variant: product.variant,
    warehouseId: warehouse.id,
    warehouseName: warehouse.name,
    movementType: 'Reservation',
    quantityIn: 0,
    quantityOut: input.quantity,
    balanceAfter: resUpsert.updatedBalance.physicalQuantity,
    referenceNumber: orderRef,
    createdBy: actor.name,
    notes: `Reserved ${input.quantity} units for order ${orderRef} (${input.partnerName.trim()})`,
  };

  return {
    nextState: {
      ...state,
      stockBalances: resUpsert.nextBalances,
      orderReservations: [reservation, ...state.orderReservations],
      movements: [movement, ...state.movements],
      lastUpdated: now,
    },
    reservation,
  };
}

export function cancelOrderReservation(
  state: InventoryState,
  reservationId: string,
  actor: UserProfile
): InventoryState {
  const existing = state.orderReservations.find((o) => o.id === reservationId);
  if (!existing) throw new Error('Order reservation not found.');
  if (existing.status !== 'Reserved') {
    throw new Error(`Order ${existing.orderReference} is already ${existing.status}.`);
  }

  const product = state.products.find((p) => p.id === existing.productId);
  const warehouse = state.warehouses.find((w) => w.id === existing.warehouseId);
  if (!product || !warehouse) throw new Error('Invalid reservation references.');

  const now = new Date().toISOString();
  const resUpsert = upsertStockBalance(
    state.stockBalances,
    product.id,
    warehouse.id,
    (b) => ({
      ...b,
      reservedQuantity: Math.max(0, b.reservedQuantity - existing.quantity),
    })
  );

  const movement: StockMovement = {
    id: generateId('mov'),
    date: now,
    productId: product.id,
    sku: product.sku,
    productName: product.name,
    variant: product.variant,
    warehouseId: warehouse.id,
    warehouseName: warehouse.name,
    movementType: 'Reservation Release',
    quantityIn: existing.quantity,
    quantityOut: 0,
    balanceAfter: resUpsert.updatedBalance.physicalQuantity,
    referenceNumber: existing.orderReference,
    createdBy: actor.name,
    notes: `Released reserved stock on order cancellation (${existing.partnerName})`,
  };

  return {
    ...state,
    stockBalances: resUpsert.nextBalances,
    orderReservations: state.orderReservations.map((o) =>
      o.id === existing.id ? { ...o, status: 'Cancelled' } : o
    ),
    movements: [movement, ...state.movements],
    lastUpdated: now,
  };
}

export function dispatchReservedOrder(
  state: InventoryState,
  reservationId: string,
  actor: UserProfile
): { nextState: InventoryState; dispatch: StockDispatch } {
  const existing = state.orderReservations.find((o) => o.id === reservationId);
  if (!existing) throw new Error('Order reservation not found.');
  if (existing.status !== 'Reserved') {
    throw new Error(`Order ${existing.orderReference} is already ${existing.status}.`);
  }

  const dispatchRes = createAndConfirmDispatch(
    state,
    {
      orderReference: existing.orderReference,
      customerOrMarketplace: existing.partnerName,
      warehouseId: existing.warehouseId,
      dispatchDate: new Date().toISOString().slice(0, 10),
      notes: 'Dispatched from confirmed order reservation',
      items: [
        {
          productId: existing.productId,
          quantity: existing.quantity,
          releaseReservedQuantity: existing.quantity,
        },
      ],
    },
    actor
  );

  return {
    nextState: {
      ...dispatchRes.nextState,
      orderReservations: dispatchRes.nextState.orderReservations.map((o) =>
        o.id === existing.id ? { ...o, status: 'Dispatched' } : o
      ),
    },
    dispatch: dispatchRes.dispatch,
  };
}

export interface CatalogueImportItemInput {
  sku: string;
  name: string;
  category: string;
  brand: string;
  colour?: string;
  variant?: string;
  imageUrl: string;
  unitOfMeasurement: string;
  averageCost: number;
  sellingPrice: number;
  mrp?: number;
  specs?: string;
  minimumStockLevel: number;
  expectedQuantity?: number;
  action: 'create' | 'update' | 'skip' | 'reject';
  replaceImage: boolean;
}

export function importCatalogueProducts(
  state: InventoryState,
  input: {
    fileName: string;
    importType: 'Manufacturer Catalogue' | 'Flipkart Catalogue' | 'Ayksa Catalogue';
    quantityMode?: 'Expected' | 'Physical';
    warehouseId?: string;
    rows: CatalogueImportItemInput[];
  },
  actor: UserProfile
): { nextState: InventoryState; batch: ExcelImportBatch } {
  const hasCreates = input.rows.some((r) => r.action === 'create');
  if (hasCreates && !actor.canCreateCatalogueProducts) {
    throw new Error(
      `${actor.name} (${actor.role}) does not have Admin permission to create new Catalogue products.`
    );
  }

  const quantityMode = input.quantityMode ?? 'Expected';
  const targetWarehouse =
    quantityMode === 'Physical'
      ? state.warehouses.find((w) => w.id === input.warehouseId) ?? state.warehouses[0]
      : undefined;

  if (
    quantityMode === 'Physical' &&
    input.rows.some((r) => r.action === 'create' && (r.expectedQuantity ?? 0) > 0) &&
    !targetWarehouse
  ) {
    throw new Error('Create or select a warehouse to post physical opening stock from Excel.');
  }

  const now = new Date().toISOString();
  let nextProducts = [...state.products];
  let nextBalances = [...state.stockBalances];
  const openingMovements: StockMovement[] = [];
  let createdCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;
  let rejectedCount = 0;

  const imageSource: ProductImageHistoryEntry['source'] =
    input.importType === 'Flipkart Catalogue'
      ? 'Flipkart Excel'
      : input.importType === 'Ayksa Catalogue'
        ? 'Ayksa Excel'
        : 'Manufacturer Excel';

  for (const row of input.rows) {
    if (row.action === 'skip') {
      skippedCount += 1;
      continue;
    }
    if (row.action === 'reject') {
      rejectedCount += 1;
      continue;
    }

    const normalizedSku = row.sku.trim().toUpperCase();
    const existingIdx = nextProducts.findIndex(
      (p) => p.sku.trim().toUpperCase() === normalizedSku
    );

    if (row.action === 'create') {
      if (existingIdx !== -1) {
        skippedCount += 1;
        continue;
      }
      const importedQty = Math.max(0, row.expectedQuantity ?? 0);
      const isPhysicalOpening = quantityMode === 'Physical' && importedQty > 0 && Boolean(targetWarehouse);

      const newProd: Product = {
        id: generateId('prod'),
        tenantId: state.tenantId || DEFAULT_TENANT_ID,
        name: row.name.trim(),
        sku: normalizedSku,
        category: row.category.trim() || 'Audio Accessories',
        brand: row.brand.trim() || 'Tunez',
        colour: row.colour?.trim() || undefined,
        variant: row.variant?.trim() || undefined,
        imageUrl: row.imageUrl.trim(),
        imageHistory: [],
        unitOfMeasurement: row.unitOfMeasurement.trim() || 'Unit',
        averageCost: Math.max(0, row.averageCost),
        sellingPrice: Math.max(0, row.sellingPrice),
        mrp: row.mrp,
        specs: row.specs?.trim() || undefined,
        expectedQuantity: isPhysicalOpening ? 0 : importedQty,
        minimumStockLevel: Math.max(0, row.minimumStockLevel),
        status: 'Active',
        createdAt: now,
        updatedAt: now,
      };
      nextProducts = [newProd, ...nextProducts];
      for (const wh of state.warehouses) {
        nextBalances.push({
          id: generateId('bal'),
          tenantId: state.tenantId || DEFAULT_TENANT_ID,
          productId: newProd.id,
          warehouseId: wh.id,
          physicalQuantity: isPhysicalOpening && wh.id === targetWarehouse?.id ? importedQty : 0,
          reservedQuantity: 0,
          inTransitQuantity: 0,
          updatedAt: now,
        });
      }
      if (isPhysicalOpening && targetWarehouse) {
        openingMovements.push({
          id: generateId('mov'),
          date: now,
          productId: newProd.id,
          sku: newProd.sku,
          productName: newProd.name,
          variant: newProd.variant,
          batchNumber: 'OPENING-XLS',
          warehouseId: targetWarehouse.id,
          warehouseName: targetWarehouse.name,
          movementType: 'Stock Inward',
          quantityIn: importedQty,
          quantityOut: 0,
          balanceAfter: importedQty,
          referenceNumber: `IMP-${newProd.sku}`,
          createdBy: actor.name,
          unitCost: newProd.averageCost,
          notes: `Opening physical stock from ${input.fileName}`,
        });
      }
      createdCount += 1;
    } else if (row.action === 'update' && existingIdx !== -1) {
      const existing = nextProducts[existingIdx];
      const nextHistory = [...(existing.imageHistory ?? [])];
      let finalImageUrl = existing.imageUrl;

      if (row.replaceImage && row.imageUrl && row.imageUrl !== existing.imageUrl) {
        nextHistory.unshift({
          id: generateId('img'),
          previousUrl: existing.imageUrl,
          newUrl: row.imageUrl.trim(),
          source: imageSource,
          changedBy: actor.name,
          changedAt: now,
        });
        finalImageUrl = row.imageUrl.trim();
      }

      nextProducts[existingIdx] = {
        ...existing,
        name: row.name.trim() || existing.name,
        category: row.category.trim() || existing.category,
        brand: row.brand.trim() || existing.brand,
        colour: row.colour?.trim() || existing.colour,
        variant: row.variant?.trim() || existing.variant,
        sellingPrice: row.sellingPrice >= 0 ? row.sellingPrice : existing.sellingPrice,
        mrp: row.mrp ?? existing.mrp,
        specs: row.specs?.trim() || existing.specs,
        minimumStockLevel:
          row.minimumStockLevel >= 0
            ? row.minimumStockLevel
            : existing.minimumStockLevel,
        imageUrl: finalImageUrl,
        imageHistory: nextHistory,
        updatedAt: now,
      };
      updatedCount += 1;
    } else {
      skippedCount += 1;
    }
  }

  const batch: ExcelImportBatch = {
    id: generateId('imp'),
    tenantId: state.tenantId || DEFAULT_TENANT_ID,
    batchNumber: generateReferenceNumber(
      'IMP',
      state.excelImportBatches.map((b) => b.batchNumber)
    ),
    importType: input.importType,
    fileName: input.fileName,
    totalRows: input.rows.length,
    createdCount,
    updatedCount,
    skippedCount,
    rejectedCount,
    importedBy: actor.name,
    importedAt: now,
  };

  return {
    nextState: {
      ...state,
      products: nextProducts,
      stockBalances: nextBalances,
      movements: [...openingMovements, ...state.movements],
      excelImportBatches: [batch, ...state.excelImportBatches],
      lastUpdated: now,
    },
    batch,
  };
}

export function importMarketplaceExcel(
  state: InventoryState,
  input: {
    fileName: string;
    rows: MarketplaceReportRowInput[];
  },
  actor: UserProfile
): { nextState: InventoryState; batch: ExcelImportBatch } {
  let workingState = { ...state };
  let createdCount = 0;
  let updatedCount = 0;
  let rejectedCount = 0;

  for (const row of input.rows) {
    const product = workingState.products.find(
      (p) => p.sku.trim().toUpperCase() === row.sku.trim().toUpperCase()
    );
    if (!product) {
      rejectedCount += 1;
      continue;
    }

    const existing = workingState.marketplaceStocks.find(
      (m) =>
        m.productId === product.id &&
        m.marketplace === row.marketplace &&
        (row.marketplace !== 'Other' ||
          (m.channelLabel ?? '').toLowerCase() === (row.channelLabel ?? '').toLowerCase())
    );

    const sent = row.sentQuantity ?? existing?.sentQuantity ?? 0;
    const sold = row.soldQuantity ?? existing?.soldQuantity ?? 0;
    const returned = row.returnedQuantity ?? existing?.returnedQuantity ?? 0;

    if (sent < 0 || sold < 0 || returned < 0 || sold > sent + returned) {
      rejectedCount += 1;
      continue;
    }

    workingState = upsertMarketplaceStockEntry(
      workingState,
      {
        id: existing?.id,
        productId: product.id,
        marketplace: row.marketplace,
        channelLabel: row.channelLabel,
        marketplaceWarehouse:
          row.marketplaceWarehouse || existing?.marketplaceWarehouse,
        sentQuantity: sent,
        soldQuantity: sold,
        returnedQuantity: returned,
        marketplaceReportedQty:
          row.reportedStockQuantity ?? existing?.marketplaceReportedQty,
        notes: row.notes || existing?.notes || `Imported from ${input.fileName}`,
      },
      actor
    );

    if (existing) updatedCount += 1;
    else createdCount += 1;
  }

  const now = new Date().toISOString();
  const batch: ExcelImportBatch = {
    id: generateId('imp'),
    tenantId: state.tenantId || DEFAULT_TENANT_ID,
    batchNumber: generateReferenceNumber(
      'IMP',
      workingState.excelImportBatches.map((b) => b.batchNumber)
    ),
    importType: 'Flipkart Marketplace Stock',
    fileName: input.fileName,
    totalRows: input.rows.length,
    createdCount,
    updatedCount,
    skippedCount: 0,
    rejectedCount,
    importedBy: actor.name,
    importedAt: now,
  };

  return {
    nextState: {
      ...workingState,
      excelImportBatches: [batch, ...workingState.excelImportBatches],
      lastMarketplaceSyncAt: now,
      lastUpdated: now,
    },
    batch,
  };
}

export function createReconciliationSession(
  state: InventoryState,
  input: {
    reconciliationDate: string;
    warehouseId: string;
    sourceType: 'Manual Count' | 'Physical Excel' | 'Flipkart Excel' | 'Three-Way';
    notes?: string;
    entries: Array<{
      productId: string;
      physicalQuantity: number | null;
      marketplaceReportedQuantity: number | null;
      notes?: string;
    }>;
  },
  actor: UserProfile
): { nextState: InventoryState; session: ReconciliationSession } {
  if (!input.warehouseId) throw new Error('Select a warehouse for reconciliation.');
  if (!input.entries.length) throw new Error('Enter at least one product count.');

  const now = new Date().toISOString();
  const sessionNumber = generateReferenceNumber(
    'REC',
    state.reconciliationSessions.map((s) => s.sessionNumber)
  );
  const sessionId = generateId('rec-sess');

  const discrepancies: ReconciliationDiscrepancy[] = [];
  let discrepancyCount = 0;

  for (const entry of input.entries) {
    const product = state.products.find((p) => p.id === entry.productId);
    if (!product) continue;

    const bal = getBalance(state, product.id, input.warehouseId);
    const systemQty = bal?.physicalQuantity ?? 0;

    const mktEntries = state.marketplaceStocks.filter(
      (m) =>
        m.productId === product.id &&
        (!m.sourceWarehouseId || m.sourceWarehouseId === input.warehouseId)
    );
    const mktSystemQty = mktEntries.reduce(
      (acc, m) => acc + getMarketplaceRemaining(m),
      0
    );

    const physVar =
      entry.physicalQuantity === null ? 0 : entry.physicalQuantity - systemQty;
    const mktVar =
      entry.marketplaceReportedQuantity === null
        ? 0
        : entry.marketplaceReportedQuantity - mktSystemQty;

    let classification: DiscrepancyClassification = 'Matched';
    if (physVar !== 0 && mktVar !== 0) {
      classification = 'Dual Mismatch';
    } else if (physVar < 0) {
      classification = 'Physical Shortage';
    } else if (physVar > 0) {
      classification = 'Physical Excess';
    } else if (mktVar !== 0) {
      classification = 'Marketplace Mismatch';
    }

    const hasIssue = classification !== 'Matched';
    if (hasIssue) discrepancyCount += 1;

    discrepancies.push({
      id: generateId('rec-disc'),
      tenantId: state.tenantId || DEFAULT_TENANT_ID,
      sessionId,
      sessionNumber,
      reconciliationDate: input.reconciliationDate,
      productId: product.id,
      warehouseId: input.warehouseId,
      systemQuantity: systemQty,
      physicalQuantity: entry.physicalQuantity,
      marketplaceSystemQuantity: mktSystemQty,
      marketplaceReportedQuantity: entry.marketplaceReportedQuantity,
      physicalVariance: physVar,
      marketplaceVariance: mktVar,
      discrepancyType: classification,
      investigationStatus: hasIssue ? 'Open' : 'Matched',
      notes: entry.notes?.trim() || undefined,
    });
  }

  const session: ReconciliationSession = {
    id: sessionId,
    tenantId: state.tenantId || DEFAULT_TENANT_ID,
    sessionNumber,
    reconciliationDate: input.reconciliationDate,
    warehouseId: input.warehouseId,
    sourceType: input.sourceType,
    status: discrepancyCount > 0 ? 'Under Investigation' : 'Closed',
    totalItemsChecked: discrepancies.length,
    discrepancyCount,
    notes: input.notes?.trim() || undefined,
    createdBy: actor.name,
    createdAt: now,
    closedBy: discrepancyCount === 0 ? actor.name : undefined,
    closedAt: discrepancyCount === 0 ? now : undefined,
  };

  return {
    nextState: {
      ...state,
      reconciliationSessions: [session, ...state.reconciliationSessions],
      reconciliationDiscrepancies: [...discrepancies, ...state.reconciliationDiscrepancies],
      lastUpdated: now,
    },
    session,
  };
}

export function updateReconciliationDiscrepancy(
  state: InventoryState,
  discrepancyId: string,
  patch: {
    investigationStatus?: InvestigationStatus;
    notes?: string;
  },
  actor: UserProfile
): InventoryState {
  const now = new Date().toISOString();
  return {
    ...state,
    reconciliationDiscrepancies: state.reconciliationDiscrepancies.map((d) => {
      if (d.id !== discrepancyId) return d;
      const nextStatus = patch.investigationStatus ?? d.investigationStatus;
      return {
        ...d,
        investigationStatus: nextStatus,
        notes: patch.notes !== undefined ? patch.notes : d.notes,
        resolvedBy:
          nextStatus === 'Resolved' || nextStatus === 'Closed'
            ? actor.name
            : d.resolvedBy,
        resolvedAt:
          nextStatus === 'Resolved' || nextStatus === 'Closed' ? now : d.resolvedAt,
      };
    }),
    lastUpdated: now,
  };
}

export function createAdjustmentFromDiscrepancy(
  state: InventoryState,
  discrepancyId: string,
  actor: UserProfile
): { nextState: InventoryState; adjustment: StockAdjustment } {
  const disc = state.reconciliationDiscrepancies.find((d) => d.id === discrepancyId);
  if (!disc) throw new Error('Reconciliation discrepancy not found.');
  if (disc.physicalVariance === 0) {
    throw new Error(
      'This item has 0 warehouse physical variance. Marketplace-only mismatches should be reconciled via Marketplace Stock.'
    );
  }
  if (disc.linkedAdjustmentId) {
    throw new Error('An adjustment request has already been created for this discrepancy.');
  }

  const adjType: AdjustmentType = disc.physicalVariance > 0 ? 'Increase' : 'Decrease';
  const qty = Math.abs(disc.physicalVariance);

  const adjRes = createStockAdjustment(
    state,
    {
      warehouseId: disc.warehouseId,
      productId: disc.productId,
      adjustmentType: adjType,
      quantity: qty,
      reason: 'Physical count mismatch',
      notes: `Reconciliation ${disc.sessionNumber} (${disc.discrepancyType})`,
      submitImmediately: true,
    },
    actor
  );

  const linkedAdjustment: StockAdjustment = {
    ...adjRes.adjustment,
    linkedDiscrepancyId: disc.id,
  };

  return {
    nextState: {
      ...adjRes.nextState,
      adjustments: adjRes.nextState.adjustments.map((a) =>
        a.id === linkedAdjustment.id ? linkedAdjustment : a
      ),
      reconciliationDiscrepancies: adjRes.nextState.reconciliationDiscrepancies.map((d) =>
        d.id === disc.id
          ? {
              ...d,
              investigationStatus: 'Adjustment Requested',
              linkedAdjustmentId: linkedAdjustment.id,
            }
          : d
      ),
    },
    adjustment: linkedAdjustment,
  };
}

export function closeReconciliationSession(
  state: InventoryState,
  sessionId: string,
  actor: UserProfile
): InventoryState {
  const session = state.reconciliationSessions.find((s) => s.id === sessionId);
  if (!session) throw new Error('Reconciliation session not found.');
  if (session.status === 'Closed') throw new Error('Session is already closed.');

  const unresolved = state.reconciliationDiscrepancies.filter(
    (d) =>
      d.sessionId === sessionId &&
      d.discrepancyType !== 'Matched' &&
      d.investigationStatus !== 'Resolved' &&
      d.investigationStatus !== 'Closed' &&
      d.investigationStatus !== 'Matched'
  );
  if (unresolved.length > 0) {
    throw new Error(
      `${unresolved.length} discrepancy item(s) still require investigation or adjustment approval before closing.`
    );
  }

  const now = new Date().toISOString();
  return {
    ...state,
    reconciliationSessions: state.reconciliationSessions.map((s) =>
      s.id === sessionId
        ? { ...s, status: 'Closed', closedBy: actor.name, closedAt: now }
        : s
    ),
    reconciliationDiscrepancies: state.reconciliationDiscrepancies.map((d) =>
      d.sessionId === sessionId && d.investigationStatus === 'Resolved'
        ? { ...d, investigationStatus: 'Closed' }
        : d
    ),
    lastUpdated: now,
  };
}

export function recordStockReturn(
  state: InventoryState,
  input: {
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
  },
  actor: UserProfile
): { nextState: InventoryState; returnRecord: StockReturn } {
  if (!input.orderReference.trim()) throw new Error('Order reference is required.');
  if (!input.warehouseId || !input.productId) {
    throw new Error('Select warehouse and product.');
  }
  if (input.quantity <= 0) throw new Error('Return quantity must be greater than 0.');

  const product = state.products.find((p) => p.id === input.productId);
  const warehouse = state.warehouses.find((w) => w.id === input.warehouseId);
  if (!product || !warehouse) throw new Error('Invalid product or warehouse.');

  const now = new Date().toISOString();
  const returnNumber = generateReferenceNumber(
    'RET',
    state.returns.map((r) => r.returnNumber)
  );

  const returnRecord: StockReturn = {
    id: generateId('ret'),
    tenantId: state.tenantId || DEFAULT_TENANT_ID,
    returnNumber,
    source: input.source,
    orderReference: input.orderReference.trim().toUpperCase(),
    warehouseId: warehouse.id,
    productId: product.id,
    quantity: input.quantity,
    condition: input.condition,
    notes: input.notes.trim(),
    createdBy: actor.name,
    createdAt: now,
  };

  let nextBalances = [...state.stockBalances];
  const newMovements: StockMovement[] = [];
  let nextAdjustments = [...state.adjustments];

  if (input.condition === 'Resellable') {
    const res = upsertStockBalance(
      nextBalances,
      product.id,
      warehouse.id,
      (b) => ({
        ...b,
        physicalQuantity: b.physicalQuantity + input.quantity,
      })
    );
    nextBalances = res.nextBalances;

    newMovements.push({
      id: generateId('mov'),
      tenantId: state.tenantId || DEFAULT_TENANT_ID,
      date: now,
      productId: product.id,
      sku: product.sku,
      productName: product.name,
      variant: product.variant,
      warehouseId: warehouse.id,
      warehouseName: warehouse.name,
      movementType: 'Marketplace Return',
      quantityIn: input.quantity,
      quantityOut: 0,
      balanceAfter: res.updatedBalance.physicalQuantity,
      referenceNumber: returnNumber,
      createdBy: actor.name,
      unitCost: product.averageCost,
      notes: `${input.source} return (${input.condition}) · Order ${returnRecord.orderReference}`,
    });
  } else {
    // Damaged return logged cleanly via pending adjustment request so physical available stock is never corrupted
    const adjNumber = generateReferenceNumber(
      'ADJ',
      nextAdjustments.map((a) => a.adjustmentNumber)
    );
    const dmgAdj: StockAdjustment = {
      id: generateId('adj'),
      tenantId: state.tenantId || DEFAULT_TENANT_ID,
      adjustmentNumber: adjNumber,
      warehouseId: warehouse.id,
      productId: product.id,
      adjustmentType: 'Increase',
      quantity: input.quantity,
      reason: 'Damaged goods',
      notes: `Damaged return ${returnNumber} from ${input.source} (${returnRecord.orderReference}) — inspect before restock`,
      status: 'Pending Approval',
      createdById: actor.id,
      createdByName: actor.name,
      createdAt: now,
      submittedAt: now,
    };
    nextAdjustments = [dmgAdj, ...nextAdjustments];
  }

  return {
    nextState: {
      ...state,
      stockBalances: nextBalances,
      adjustments: nextAdjustments,
      returns: [returnRecord, ...state.returns],
      movements: [...newMovements, ...state.movements],
      lastUpdated: now,
    },
    returnRecord,
  };
}

export function logExcelImportBatch(
  state: InventoryState,
  input: {
    importType: ExcelImportBatch['importType'];
    fileName: string;
    totalRows: number;
    createdCount: number;
    updatedCount: number;
    skippedCount: number;
    rejectedCount: number;
    notes?: string;
  },
  actor: UserProfile
): InventoryState {
  const now = new Date().toISOString();
  const batch: ExcelImportBatch = {
    id: generateId('imp'),
    tenantId: state.tenantId || DEFAULT_TENANT_ID,
    batchNumber: generateReferenceNumber(
      'IMP',
      state.excelImportBatches.map((b) => b.batchNumber)
    ),
    importType: input.importType,
    fileName: input.fileName,
    totalRows: input.totalRows,
    createdCount: input.createdCount,
    updatedCount: input.updatedCount,
    skippedCount: input.skippedCount,
    rejectedCount: input.rejectedCount,
    importedBy: actor.name,
    importedAt: now,
    notes: input.notes,
  };

  return {
    ...state,
    excelImportBatches: [batch, ...state.excelImportBatches],
    lastUpdated: now,
  };
}

export function createMarketplaceChannel(
  state: InventoryState,
  input: {
    name: string;
    storeUrl?: string;
    fulfilmentHub: string;
    description?: string;
  }
): { nextState: InventoryState; marketplace: MarketplaceDefinition } {
  const name = input.name.trim();
  const fulfilmentHub = input.fulfilmentHub.trim();
  if (!name) throw new Error('Marketplace name is required.');
  if (!fulfilmentHub) throw new Error('Fulfilment hub is required.');

  const duplicate = (state.marketplaces || []).some(
    (m) => m.name.trim().toLowerCase() === name.toLowerCase()
  );
  if (duplicate) {
    throw new Error(`Marketplace "${name}" already exists.`);
  }

  const normalized = name.toLowerCase();
  const channelType: MarketplaceChannel =
    normalized === 'tunez shop'
      ? 'Tunez Shop'
      : normalized === 'ayksa - purchase orders' ||
          normalized === 'ayksa purchase orders'
        ? 'Ayksa Purchase Orders'
        : normalized === 'flipkart'
          ? 'Flipkart'
          : normalized === 'amazon'
            ? 'Amazon'
            : 'Other';

  const now = new Date().toISOString();
  const marketplace: MarketplaceDefinition = {
    id: generateId('mkt'),
    tenantId: state.tenantId || DEFAULT_TENANT_ID,
    name,
    channelType,
    storeUrl: input.storeUrl?.trim() || undefined,
    fulfilmentHub,
    description: input.description?.trim() || undefined,
    status: 'Active',
    createdAt: now,
  };

  return {
    nextState: {
      ...state,
      marketplaces: [...(state.marketplaces || []), marketplace],
      lastUpdated: now,
    },
    marketplace,
  };
}

export function allocateWarehouseStockToMarketplace(
  state: InventoryState,
  input: {
    warehouseId: string;
    productId: string;
    marketplace: MarketplaceChannel;
    channelLabel?: string;
    marketplaceWarehouse?: string;
    quantity: number;
    notes?: string;
  },
  actor: UserProfile
): InventoryState {
  if (!input.warehouseId) throw new Error('Select a source warehouse.');
  if (!input.productId) throw new Error('Select a product.');
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    throw new Error('Allocation quantity must be greater than 0.');
  }

  const warehouse = state.warehouses.find((w) => w.id === input.warehouseId);
  const product = state.products.find((p) => p.id === input.productId);
  if (!warehouse || !product) throw new Error('Invalid warehouse or product.');

  const currentBal = getBalance(state, product.id, warehouse.id);
  const available = getAvailableQuantity(currentBal);
  if (input.quantity > available) {
    throw new Error(
      `Insufficient available stock (${available} available in ${warehouse.name} for ${product.sku}).`
    );
  }

  const now = new Date().toISOString();
  const channelTitle =
    input.marketplace === 'Other' && input.channelLabel?.trim()
      ? input.channelLabel.trim()
      : input.marketplace;
  const targetHub =
    input.marketplaceWarehouse?.trim() ||
    (input.marketplace === 'Tunez Shop'
      ? 'Tunez D2C Online Fulfilment'
      : input.marketplace === 'Ayksa Purchase Orders'
        ? 'Ayksa B2B PO Fulfilment Gateway'
        : `${channelTitle} Hub`);

  const ref = `MKT-ALL-${Date.now().toString().slice(-4)}`;

  const balRes = upsertStockBalance(
    state.stockBalances,
    product.id,
    warehouse.id,
    (b) => ({
      ...b,
      physicalQuantity: Math.max(0, b.physicalQuantity - input.quantity),
    })
  );

  const existing = state.marketplaceStocks.find(
    (m) =>
      m.productId === product.id &&
      m.marketplace === input.marketplace &&
      (input.marketplace !== 'Other' ||
        (m.channelLabel ?? '').toLowerCase() === (input.channelLabel ?? '').trim().toLowerCase())
  );

  let nextMarketplaceStocks: MarketplaceStock[];
  let nextRemaining = 0;

  if (existing) {
    const nextSent = existing.sentQuantity + input.quantity;
    nextRemaining = Math.max(0, nextSent - existing.soldQuantity + existing.returnedQuantity);
    const nextReported =
      existing.marketplaceReportedQty !== undefined
        ? existing.marketplaceReportedQty + input.quantity
        : undefined;
    const reconciliationStatus: MarketplaceReconciliationStatus =
      nextReported === undefined
        ? existing.reconciliationStatus ?? 'Pending Review'
        : nextReported === nextRemaining
          ? 'Matched'
          : 'Discrepancy';

    const updated: MarketplaceStock = {
      ...existing,
      marketplaceWarehouse: targetHub,
      sourceWarehouseId: warehouse.id,
      sentQuantity: nextSent,
      marketplaceReportedQty: nextReported,
      reconciliationStatus,
      notes: input.notes?.trim() || existing.notes,
      updatedAt: now,
    };
    nextMarketplaceStocks = state.marketplaceStocks.map((m) =>
      m.id === existing.id ? updated : m
    );
  } else {
    nextRemaining = input.quantity;
    const created: MarketplaceStock = {
      id: generateId('mp'),
      tenantId: state.tenantId || DEFAULT_TENANT_ID,
      productId: product.id,
      marketplace: input.marketplace,
      channelLabel:
        input.marketplace === 'Tunez Shop'
          ? 'Tunez Shop'
          : input.marketplace === 'Ayksa Purchase Orders'
            ? 'Ayksa - Purchase Orders'
            : input.channelLabel?.trim() || undefined,
      marketplaceWarehouse: targetHub,
      sentQuantity: input.quantity,
      soldQuantity: 0,
      returnedQuantity: 0,
      marketplaceReportedQty: input.quantity,
      reconciliationStatus: 'Matched',
      sourceWarehouseId: warehouse.id,
      notes: input.notes?.trim() || `Allocated from ${warehouse.name}`,
      updatedAt: now,
    };
    nextMarketplaceStocks = [created, ...state.marketplaceStocks];
  }

  const allocationMovement: StockMovement = {
    id: generateId('mov'),
    tenantId: state.tenantId || DEFAULT_TENANT_ID,
    date: now,
    productId: product.id,
    sku: product.sku,
    productName: product.name,
    variant: product.variant,
    warehouseId: warehouse.id,
    warehouseName: warehouse.name,
    movementType: 'Marketplace Allocation',
    quantityIn: 0,
    quantityOut: input.quantity,
    balanceAfter: balRes.updatedBalance.physicalQuantity,
    referenceNumber: ref,
    createdBy: actor.name,
    unitCost: product.averageCost,
    notes: `Allocated ${input.quantity} units to ${channelTitle} (${targetHub}) · Store remaining: ${nextRemaining}`,
  };

  return {
    ...state,
    stockBalances: balRes.nextBalances,
    marketplaceStocks: nextMarketplaceStocks,
    movements: [allocationMovement, ...state.movements],
    lastMarketplaceSyncAt: now,
    lastUpdated: now,
  };
}

export function recordMarketplaceSale(
  state: InventoryState,
  input: {
    marketplaceStockId: string;
    quantitySold: number;
    notes?: string;
  },
  actor: UserProfile
): InventoryState {
  if (!Number.isFinite(input.quantitySold) || input.quantitySold <= 0) {
    throw new Error('Quantity sold must be greater than 0.');
  }

  const existing = state.marketplaceStocks.find((m) => m.id === input.marketplaceStockId);
  if (!existing) throw new Error('Marketplace stock listing not found.');

  const remaining = getMarketplaceRemaining(existing);
  if (input.quantitySold > remaining) {
    throw new Error(
      `Cannot sell ${input.quantitySold} units; only ${remaining} unit(s) available in this store.`
    );
  }

  const product = state.products.find((p) => p.id === existing.productId);
  if (!product) throw new Error('Product not found.');

  const now = new Date().toISOString();
  const nextSold = existing.soldQuantity + input.quantitySold;
  const nextRemaining = Math.max(
    0,
    existing.sentQuantity - nextSold + existing.returnedQuantity
  );
  const nextReported =
    existing.marketplaceReportedQty !== undefined
      ? Math.max(0, existing.marketplaceReportedQty - input.quantitySold)
      : undefined;
  const reconciliationStatus: MarketplaceReconciliationStatus =
    nextReported === undefined
      ? existing.reconciliationStatus ?? 'Pending Review'
      : nextReported === nextRemaining
        ? 'Matched'
        : 'Discrepancy';

  const channelTitle =
    existing.marketplace === 'Other' && existing.channelLabel
      ? existing.channelLabel
      : existing.marketplace;
  const ref = `SALE-${channelTitle.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4)}-${Date.now().toString().slice(-4)}`;

  const updated: MarketplaceStock = {
    ...existing,
    soldQuantity: nextSold,
    marketplaceReportedQty: nextReported,
    reconciliationStatus,
    notes: input.notes?.trim() || existing.notes,
    updatedAt: now,
  };

  const warehouse =
    state.warehouses.find((w) => w.id === existing.sourceWarehouseId) ?? state.warehouses[0];

  const saleMovement: StockMovement = {
    id: generateId('mov'),
    tenantId: state.tenantId || DEFAULT_TENANT_ID,
    date: now,
    productId: product.id,
    sku: product.sku,
    productName: product.name,
    variant: product.variant,
    warehouseId: warehouse?.id ?? 'wh-main',
    warehouseName: `${channelTitle} (Marketplace)`,
    movementType: 'Marketplace Sale',
    quantityIn: 0,
    quantityOut: input.quantitySold,
    balanceAfter: nextRemaining,
    referenceNumber: ref,
    createdBy: actor.name,
    unitCost: product.averageCost,
    notes: input.notes?.trim()
      ? `${channelTitle} sale · ${input.notes.trim()}`
      : `Sold ${input.quantitySold} unit(s) on ${channelTitle}`,
  };

  return {
    ...state,
    marketplaceStocks: state.marketplaceStocks.map((m) =>
      m.id === existing.id ? updated : m
    ),
    movements: [saleMovement, ...state.movements],
    lastMarketplaceSyncAt: now,
    lastUpdated: now,
  };
}

export function createAyksaPurchaseOrder(
  state: InventoryState,
  input: {
    poNumber?: string;
    buyerName: string;
    buyerCode?: string;
    productId: string;
    requestedQuantity: number;
    unitPrice?: number;
    warehouseId: string;
    expectedDeliveryDate: string;
    notes?: string;
  },
  actor: UserProfile
): { nextState: InventoryState; po: AyksaPurchaseOrder } {
  const buyerName = input.buyerName.trim();
  if (!buyerName) throw new Error('Ayksa buyer / distributor name is required.');
  if (!input.productId) throw new Error('Select a Tunez product.');
  if (!input.warehouseId) throw new Error('Select a fulfilment warehouse.');
  if (!Number.isFinite(input.requestedQuantity) || input.requestedQuantity <= 0) {
    throw new Error('Requested quantity must be greater than 0.');
  }

  const product = state.products.find((p) => p.id === input.productId);
  const warehouse = state.warehouses.find((w) => w.id === input.warehouseId);
  if (!product || !warehouse) throw new Error('Invalid Tunez product or warehouse.');

  const existingList = state.ayksaPurchaseOrders || [];
  const poNumber =
    input.poNumber?.trim().toUpperCase() ||
    generateReferenceNumber(
      'AYK-PO',
      existingList.map((p) => p.poNumber)
    );

  if (existingList.some((p) => p.poNumber.toUpperCase() === poNumber)) {
    throw new Error(`Purchase Order "${poNumber}" already exists.`);
  }

  const now = new Date().toISOString();
  const unitPrice =
    input.unitPrice !== undefined && Number.isFinite(input.unitPrice) && input.unitPrice >= 0
      ? input.unitPrice
      : product.sellingPrice;

  const po: AyksaPurchaseOrder = {
    id: generateId('ayk-po'),
    tenantId: state.tenantId || DEFAULT_TENANT_ID,
    poNumber,
    buyerName,
    buyerCode: input.buyerCode?.trim().toUpperCase() || undefined,
    productId: product.id,
    requestedQuantity: input.requestedQuantity,
    unitPrice,
    warehouseId: warehouse.id,
    expectedDeliveryDate: input.expectedDeliveryDate || now.slice(0, 10),
    status: 'Requested',
    notes: input.notes?.trim() || undefined,
    createdBy: actor.name,
    createdAt: now,
    updatedAt: now,
  };

  return {
    nextState: {
      ...state,
      ayksaPurchaseOrders: [po, ...existingList],
      lastUpdated: now,
    },
    po,
  };
}

export function approveAndReserveAyksaPO(
  state: InventoryState,
  poId: string,
  warehouseIdOverride: string | undefined,
  actor: UserProfile
): InventoryState {
  const poList = state.ayksaPurchaseOrders || [];
  const existing = poList.find((p) => p.id === poId);
  if (!existing) throw new Error('Ayksa Purchase Order not found.');
  if (existing.status !== 'Requested') {
    throw new Error(`PO ${existing.poNumber} is already ${existing.status}.`);
  }

  const targetWarehouseId = warehouseIdOverride || existing.warehouseId;
  const reserveRes = reserveOrderStock(
    state,
    {
      orderReference: existing.poNumber,
      partnerName: `${existing.buyerName} (Ayksa PO)`,
      warehouseId: targetWarehouseId,
      productId: existing.productId,
      quantity: existing.requestedQuantity,
    },
    actor
  );

  const now = new Date().toISOString();
  const updatedPo: AyksaPurchaseOrder = {
    ...existing,
    warehouseId: targetWarehouseId,
    status: 'Approved & Reserved',
    linkedReservationId: reserveRes.reservation.id,
    updatedAt: now,
  };

  return {
    ...reserveRes.nextState,
    ayksaPurchaseOrders: reserveRes.nextState.ayksaPurchaseOrders.map((p) =>
      p.id === existing.id ? updatedPo : p
    ),
    lastMarketplaceSyncAt: now,
    lastUpdated: now,
  };
}

export function fulfilAyksaPO(
  state: InventoryState,
  poId: string,
  warehouseIdOverride: string | undefined,
  actor: UserProfile
): InventoryState {
  const poList = state.ayksaPurchaseOrders || [];
  const existing = poList.find((p) => p.id === poId);
  if (!existing) throw new Error('Ayksa Purchase Order not found.');
  if (existing.status === 'Dispatched' || existing.status === 'Cancelled') {
    throw new Error(`PO ${existing.poNumber} is already ${existing.status}.`);
  }

  let workingState = state;
  let dispatchId = existing.linkedDispatchId;
  const targetWarehouseId =
    existing.status === 'Approved & Reserved'
      ? existing.warehouseId
      : warehouseIdOverride || existing.warehouseId;

  if (existing.status === 'Approved & Reserved' && existing.linkedReservationId) {
    const res = dispatchReservedOrder(workingState, existing.linkedReservationId, actor);
    workingState = res.nextState;
    dispatchId = res.dispatch.id;
  } else {
    const res = createAndConfirmDispatch(
      workingState,
      {
        orderReference: existing.poNumber,
        customerOrMarketplace: `${existing.buyerName} (Ayksa PO)`,
        warehouseId: targetWarehouseId,
        dispatchDate: new Date().toISOString().slice(0, 10),
        notes: `Fulfilled Ayksa Purchase Order ${existing.poNumber}`,
        items: [
          {
            productId: existing.productId,
            quantity: existing.requestedQuantity,
            releaseReservedQuantity: 0,
          },
        ],
      },
      actor
    );
    workingState = res.nextState;
    dispatchId = res.dispatch.id;
  }

  const now = new Date().toISOString();

  // Sync cumulative Ayksa PO fulfilment onto the Ayksa Purchase Orders marketplace ledger
  const existingMp = workingState.marketplaceStocks.find(
    (m) =>
      m.productId === existing.productId &&
      m.marketplace === 'Ayksa Purchase Orders'
  );

  let nextMarketplaceStocks: MarketplaceStock[];
  if (existingMp) {
    const nextSent = existingMp.sentQuantity + existing.requestedQuantity;
    const nextSold = existingMp.soldQuantity + existing.requestedQuantity;
    const nextRemaining = Math.max(0, nextSent - nextSold + existingMp.returnedQuantity);
    const updatedMp: MarketplaceStock = {
      ...existingMp,
      sourceWarehouseId: targetWarehouseId,
      sentQuantity: nextSent,
      soldQuantity: nextSold,
      marketplaceReportedQty: nextRemaining,
      reconciliationStatus: 'Matched',
      notes: `Last PO fulfilled: ${existing.poNumber} (${existing.buyerName})`,
      updatedAt: now,
    };
    nextMarketplaceStocks = workingState.marketplaceStocks.map((m) =>
      m.id === existingMp.id ? updatedMp : m
    );
  } else {
    const createdMp: MarketplaceStock = {
      id: generateId('mp'),
      tenantId: workingState.tenantId || DEFAULT_TENANT_ID,
      productId: existing.productId,
      marketplace: 'Ayksa Purchase Orders',
      channelLabel: 'Ayksa - Purchase Orders',
      marketplaceWarehouse: 'Ayksa B2B PO Fulfilment Gateway',
      sentQuantity: existing.requestedQuantity,
      soldQuantity: existing.requestedQuantity,
      returnedQuantity: 0,
      marketplaceReportedQty: 0,
      reconciliationStatus: 'Matched',
      sourceWarehouseId: targetWarehouseId,
      notes: `Fulfilled via ${existing.poNumber} (${existing.buyerName})`,
      updatedAt: now,
    };
    nextMarketplaceStocks = [createdMp, ...workingState.marketplaceStocks];
  }

  const updatedPo: AyksaPurchaseOrder = {
    ...existing,
    warehouseId: targetWarehouseId,
    status: 'Dispatched',
    linkedDispatchId: dispatchId,
    updatedAt: now,
  };

  return {
    ...workingState,
    marketplaceStocks: nextMarketplaceStocks,
    ayksaPurchaseOrders: workingState.ayksaPurchaseOrders.map((p) =>
      p.id === existing.id ? updatedPo : p
    ),
    lastMarketplaceSyncAt: now,
    lastUpdated: now,
  };
}

export function cancelAyksaPO(
  state: InventoryState,
  poId: string,
  actor: UserProfile
): InventoryState {
  const poList = state.ayksaPurchaseOrders || [];
  const existing = poList.find((p) => p.id === poId);
  if (!existing) throw new Error('Ayksa Purchase Order not found.');
  if (existing.status === 'Dispatched' || existing.status === 'Cancelled') {
    throw new Error(`PO ${existing.poNumber} is already ${existing.status}.`);
  }

  let workingState = state;
  if (existing.status === 'Approved & Reserved' && existing.linkedReservationId) {
    const linkedRes = workingState.orderReservations.find(
      (r) => r.id === existing.linkedReservationId
    );
    if (linkedRes && linkedRes.status === 'Reserved') {
      workingState = cancelOrderReservation(workingState, linkedRes.id, actor);
    }
  }

  const now = new Date().toISOString();
  return {
    ...workingState,
    ayksaPurchaseOrders: workingState.ayksaPurchaseOrders.map((p) =>
      p.id === existing.id ? { ...p, status: 'Cancelled', updatedAt: now } : p
    ),
    lastUpdated: now,
  };
}




