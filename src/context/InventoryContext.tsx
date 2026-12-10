import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DEMO_USERS } from '../data/demoData';
import * as engine from '../services/stockEngine';
import { inventoryRepository } from '../services/storageService';
import {
  AdjustmentReason,
  AdjustmentType,
  ExcelImportBatch,
  GRN,
  GRNItem,
  InventoryAlert,
  InventoryState,
  InventoryTabId,
  InvestigationStatus,
  MarketplaceChannel,
  MovementReportsTabId,
  PageId,
  Product,
  StockHealthStatus,
  StockOperationsTabId,
  ToastMessage,
  UserProfile,
} from '../types/inventory';
import { MarketplaceReportRowInput } from '../services/marketplaceSyncService';

export interface NavigationOptions {
  inventoryTab?: InventoryTabId;
  operationsTab?: StockOperationsTabId;
  reportsTab?: MovementReportsTabId;
  stockStatusFilter?: StockHealthStatus | 'ALL';
  warehouseFilter?: string;
  searchQuery?: string;
  selectedReportId?: string;
  openAddProduct?: boolean;
  transferProductId?: string;
  inwardProductId?: string;
}

interface InventoryContextValue {
  state: InventoryState;
  currentUser: UserProfile;
  users: UserProfile[];
  alerts: InventoryAlert[];
  activePage: PageId;
  inventoryTab: InventoryTabId;
  operationsTab: StockOperationsTabId;
  reportsTab: MovementReportsTabId;
  globalSearch: string;
  pendingInventoryFilter: {
    status?: StockHealthStatus | 'ALL';
    warehouseId?: string;
    openAddProduct?: boolean;
  } | null;
  pendingReportId: string | null;
  pendingTransferProductId: string | null;
  pendingInwardProductId: string | null;
  toasts: ToastMessage[];
  setActivePage: (page: PageId) => void;
  setInventoryTab: (tab: InventoryTabId) => void;
  setOperationsTab: (tab: StockOperationsTabId) => void;
  setReportsTab: (tab: MovementReportsTabId) => void;
  setGlobalSearch: (q: string) => void;
  clearPendingFilters: () => void;
  clearPendingReportId: () => void;
  clearPendingTransferProductId: () => void;
  clearPendingInwardProductId: () => void;
  navigateTo: (page: PageId, options?: NavigationOptions) => void;
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  switchUser: (userId: string) => void;

  // Business actions
  saveProduct: (
    input: Omit<Product, 'id' | 'createdAt' | 'updatedAt'> & {
      id?: string;
      catalogueQuantity?: number;
      catalogueQuantityType?: 'Physical' | 'Expected';
      openingWarehouseId?: string;
    }
  ) => boolean;
  createWarehouse: (input: { name: string; code: string; location: string }) => boolean;
  saveDraftGRN: (input: {
    id?: string;
    grnNumber?: string;
    receivedDate: string;
    supplierName: string;
    invoiceNumber: string;
    warehouseId: string;
    notes: string;
    items: Omit<GRNItem, 'id'>[];
  }) => GRN | null;
  confirmGRNById: (grnId: string) => boolean;
  saveAndConfirmGRN: (input: {
    id?: string;
    grnNumber?: string;
    receivedDate: string;
    supplierName: string;
    invoiceNumber: string;
    warehouseId: string;
    notes: string;
    items: Omit<GRNItem, 'id'>[];
  }) => boolean;
  createTransfer: (input: {
    sourceWarehouseId: string;
    destinationWarehouseId: string;
    productId: string;
    quantity: number;
    notes: string;
  }) => boolean;
  dispatchTransfer: (transferId: string) => boolean;
  receiveTransfer: (transferId: string) => boolean;
  createAdjustment: (input: {
    warehouseId: string;
    productId: string;
    adjustmentType: AdjustmentType;
    quantity: number;
    reason: AdjustmentReason;
    notes: string;
    submitImmediately: boolean;
  }) => boolean;
  submitAdjustment: (adjustmentId: string) => boolean;
  decideAdjustment: (
    adjustmentId: string,
    decision: 'Approved' | 'Rejected',
    rejectionReason?: string
  ) => boolean;
  confirmDispatch: (input: {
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
  }) => boolean;
  saveMarketplaceStock: (input: {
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
  }) => boolean;
  createMarketplace: (input: {
    name: string;
    storeUrl?: string;
    fulfilmentHub: string;
    description?: string;
  }) => boolean;
  allocateToMarketplace: (input: {
    warehouseId: string;
    productId: string;
    marketplace: MarketplaceChannel;
    channelLabel?: string;
    marketplaceWarehouse?: string;
    quantity: number;
    notes?: string;
  }) => boolean;
  sellMarketplaceItem: (input: {
    marketplaceStockId: string;
    quantitySold: number;
    notes?: string;
  }) => boolean;
  createAyksaPO: (input: {
    poNumber?: string;
    buyerName: string;
    buyerCode?: string;
    productId: string;
    requestedQuantity: number;
    unitPrice?: number;
    warehouseId: string;
    expectedDeliveryDate: string;
    notes?: string;
  }) => boolean;
  reserveAyksaPO: (poId: string, warehouseIdOverride?: string) => boolean;
  fulfilAyksaPO: (poId: string, warehouseIdOverride?: string) => boolean;
  cancelAyksaPO: (poId: string) => boolean;
  reserveOrder: (input: {
    orderReference: string;
    partnerName: string;
    warehouseId: string;
    productId: string;
    quantity: number;
  }) => boolean;
  cancelOrder: (reservationId: string) => boolean;
  dispatchOrderReservation: (reservationId: string) => boolean;
  importCatalogueBatch: (input: {
    fileName: string;
    importType: 'Manufacturer Catalogue' | 'Flipkart Catalogue' | 'Ayksa Catalogue';
    quantityMode?: 'Expected' | 'Physical';
    warehouseId?: string;
    rows: engine.CatalogueImportItemInput[];
  }) => ExcelImportBatch | null;
  importMarketplaceBatch: (input: {
    fileName: string;
    rows: MarketplaceReportRowInput[];
  }) => ExcelImportBatch | null;
  createReconciliation: (input: {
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
  }) => boolean;
  updateDiscrepancy: (
    discrepancyId: string,
    patch: { investigationStatus?: InvestigationStatus; notes?: string }
  ) => void;
  requestDiscrepancyAdjustment: (discrepancyId: string) => boolean;
  closeReconciliation: (sessionId: string) => boolean;
  recordReturn: (input: {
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
  }) => boolean;
  logImportBatch: (input: {
    importType: ExcelImportBatch['importType'];
    fileName: string;
    totalRows: number;
    createdCount: number;
    updatedCount: number;
    skippedCount: number;
    rejectedCount: number;
    notes?: string;
  }) => void;
}

const InventoryContext = createContext<InventoryContextValue | null>(null);

export function InventoryProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<InventoryState>(() => inventoryRepository.loadState());
  const [activePage, setActivePage] = useState<PageId>('dashboard');
  const [inventoryTab, setInventoryTab] = useState<InventoryTabId>('products');
  const [operationsTab, setOperationsTab] = useState<StockOperationsTabId>('transfers');
  const [reportsTab, setReportsTab] = useState<MovementReportsTabId>('movements');
  const [globalSearch, setGlobalSearch] = useState('');
  const [pendingInventoryFilter, setPendingInventoryFilter] = useState<{
    status?: StockHealthStatus | 'ALL';
    warehouseId?: string;
    openAddProduct?: boolean;
  } | null>(null);
  const [pendingReportId, setPendingReportId] = useState<string | null>(null);
  const [pendingTransferProductId, setPendingTransferProductId] = useState<string | null>(null);
  const [pendingInwardProductId, setPendingInwardProductId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    inventoryRepository.saveState(state);
  }, [state]);

  const currentUser = useMemo(() => {
    return DEMO_USERS.find((u) => u.id === state.currentUserId) ?? DEMO_USERS[0];
  }, [state.currentUserId]);

  const alerts = useMemo(() => engine.computeInventoryAlerts(state), [state]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { ...toast, id }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const navigateTo = useCallback((page: PageId, options?: NavigationOptions) => {
    setActivePage(page);
    if (options?.inventoryTab) setInventoryTab(options.inventoryTab);
    if (options?.operationsTab) setOperationsTab(options.operationsTab);
    if (options?.reportsTab) setReportsTab(options.reportsTab);
    if (options?.searchQuery !== undefined) setGlobalSearch(options.searchQuery);
    if (options?.selectedReportId) setPendingReportId(options.selectedReportId);
    if (options?.transferProductId) setPendingTransferProductId(options.transferProductId);
    if (options?.inwardProductId) setPendingInwardProductId(options.inwardProductId);
    if (
      options?.stockStatusFilter !== undefined ||
      options?.warehouseFilter !== undefined ||
      options?.openAddProduct !== undefined
    ) {
      setPendingInventoryFilter({
        status: options.stockStatusFilter,
        warehouseId: options.warehouseFilter,
        openAddProduct: options.openAddProduct,
      });
    }
  }, []);

  const clearPendingFilters = useCallback(() => {
    setPendingInventoryFilter(null);
  }, []);

  const clearPendingReportId = useCallback(() => {
    setPendingReportId(null);
  }, []);

  const clearPendingTransferProductId = useCallback(() => {
    setPendingTransferProductId(null);
  }, []);

  const clearPendingInwardProductId = useCallback(() => {
    setPendingInwardProductId(null);
  }, []);

  const switchUser = useCallback(
    (userId: string) => {
      const target = DEMO_USERS.find((u) => u.id === userId);
      if (!target) return;
      setState((prev) => ({ ...prev, currentUserId: target.id }));
      pushToast({
        type: 'info',
        title: `Switched user to ${target.name}`,
        message: target.role,
      });
    },
    [pushToast]
  );

  const runAction = useCallback(
    <T,>(fn: () => T, successTitle: string, successMessage?: string): T | null => {
      try {
        const result = fn();
        pushToast({ type: 'success', title: successTitle, message: successMessage });
        return result;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Operation failed.';
        pushToast({ type: 'error', title: 'Action Failed', message });
        return null;
      }
    },
    [pushToast]
  );

  const saveProduct = useCallback(
    (
      input: Omit<Product, 'id' | 'createdAt' | 'updatedAt'> & {
        id?: string;
        catalogueQuantity?: number;
        catalogueQuantityType?: 'Physical' | 'Expected';
        openingWarehouseId?: string;
      }
    ): boolean => {
      const res = runAction(
        () => {
          const next = engine.addOrUpdateProduct(state, input, currentUser);
          setState(next);
          return true;
        },
        input.id ? 'Product updated' : 'Product added',
        `${input.name} (${input.sku.toUpperCase()})`
      );
      return Boolean(res);
    },
    [state, currentUser, runAction]
  );

  const createWarehouse = useCallback(
    (input: { name: string; code: string; location: string }): boolean => {
      const res = runAction(
        () => {
          const next = engine.addWarehouse(state, input);
          setState(next);
          return true;
        },
        'Warehouse created',
        `${input.name} (${input.code.toUpperCase()})`
      );
      return Boolean(res);
    },
    [state, runAction]
  );

  const saveDraftGRN = useCallback(
    (input: {
      id?: string;
      grnNumber?: string;
      receivedDate: string;
      supplierName: string;
      invoiceNumber: string;
      warehouseId: string;
      notes: string;
      items: Omit<GRNItem, 'id'>[];
    }): GRN | null => {
      return runAction(
        () => {
          const { nextState, grn } = engine.saveGRNDraft(state, input, currentUser);
          setState(nextState);
          return grn;
        },
        'GRN saved as Draft',
        'Draft GRNs do not alter stock balances until confirmed.'
      );
    },
    [state, currentUser, runAction]
  );

  const confirmGRNById = useCallback(
    (grnId: string): boolean => {
      const res = runAction(
        () => {
          const { nextState, grn } = engine.confirmGRN(state, grnId, currentUser);
          setState(nextState);
          return grn;
        },
        'GRN Confirmed',
        'Warehouse stock, moving weighted average cost, and movement logs updated.'
      );
      return Boolean(res);
    },
    [state, currentUser, runAction]
  );

  const saveAndConfirmGRN = useCallback(
    (input: {
      id?: string;
      grnNumber?: string;
      receivedDate: string;
      supplierName: string;
      invoiceNumber: string;
      warehouseId: string;
      notes: string;
      items: Omit<GRNItem, 'id'>[];
    }): boolean => {
      const res = runAction(
        () => {
          const draftResult = engine.saveGRNDraft(state, input, currentUser);
          const confirmResult = engine.confirmGRN(
            draftResult.nextState,
            draftResult.grn.id,
            currentUser
          );
          setState(confirmResult.nextState);
          return confirmResult.grn;
        },
        'GRN Confirmed',
        'Stock balances and weighted average cost updated.'
      );
      return Boolean(res);
    },
    [state, currentUser, runAction]
  );

  const createTransfer = useCallback(
    (input: {
      sourceWarehouseId: string;
      destinationWarehouseId: string;
      productId: string;
      quantity: number;
      notes: string;
    }): boolean => {
      const res = runAction(
        () => {
          const { nextState, transfer } = engine.createStockTransfer(state, input, currentUser);
          setState(nextState);
          return transfer;
        },
        'Transfer created',
        'Dispatch the transfer when goods leave the source warehouse.'
      );
      return Boolean(res);
    },
    [state, currentUser, runAction]
  );

  const dispatchTransfer = useCallback(
    (transferId: string): boolean => {
      const res = runAction(
        () => {
          const { nextState, transfer } = engine.dispatchStockTransfer(
            state,
            transferId,
            currentUser
          );
          setState(nextState);
          return transfer;
        },
        'Transfer marked In Transit',
        'Source stock deducted; destination stock will increase on receipt confirmation.'
      );
      return Boolean(res);
    },
    [state, currentUser, runAction]
  );

  const receiveTransfer = useCallback(
    (transferId: string): boolean => {
      const res = runAction(
        () => {
          const { nextState, transfer } = engine.confirmTransferReceipt(
            state,
            transferId,
            currentUser
          );
          setState(nextState);
          return transfer;
        },
        'Transfer receipt confirmed',
        'Destination warehouse stock updated with preserved inventory value.'
      );
      return Boolean(res);
    },
    [state, currentUser, runAction]
  );

  const createAdjustment = useCallback(
    (input: {
      warehouseId: string;
      productId: string;
      adjustmentType: AdjustmentType;
      quantity: number;
      reason: AdjustmentReason;
      notes: string;
      submitImmediately: boolean;
    }): boolean => {
      const res = runAction(
        () => {
          const { nextState, adjustment } = engine.createStockAdjustment(
            state,
            input,
            currentUser
          );
          setState(nextState);
          return adjustment;
        },
        input.submitImmediately ? 'Adjustment submitted for approval' : 'Adjustment created',
        'Stock will update only after an authorized approver approves.'
      );
      return Boolean(res);
    },
    [state, currentUser, runAction]
  );

  const submitAdjustment = useCallback(
    (adjustmentId: string): boolean => {
      const res = runAction(
        () => {
          const next = engine.submitAdjustmentForApproval(state, adjustmentId);
          setState(next);
          return true;
        },
        'Submitted for approval',
        'An authorized approver (other than creator) can now review.'
      );
      return Boolean(res);
    },
    [state, runAction]
  );

  const decideAdjustment = useCallback(
    (
      adjustmentId: string,
      decision: 'Approved' | 'Rejected',
      rejectionReason?: string
    ): boolean => {
      const res = runAction(
        () => {
          const { nextState, adjustment } = engine.approveOrRejectAdjustment(
            state,
            adjustmentId,
            decision,
            currentUser,
            rejectionReason
          );
          setState(nextState);
          return adjustment;
        },
        decision === 'Approved' ? 'Adjustment approved' : 'Adjustment rejected',
        decision === 'Approved'
          ? 'Warehouse stock updated and movement logged.'
          : 'No stock changes were applied.'
      );
      return Boolean(res);
    },
    [state, currentUser, runAction]
  );

  const confirmDispatch = useCallback(
    (input: {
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
    }): boolean => {
      const res = runAction(
        () => {
          const { nextState, dispatch } = engine.createAndConfirmDispatch(
            state,
            input,
            currentUser
          );
          setState(nextState);
          return dispatch;
        },
        'Dispatch confirmed',
        'Physical stock reduced and dispatch movement recorded.'
      );
      return Boolean(res);
    },
    [state, currentUser, runAction]
  );

  const saveMarketplaceStock = useCallback(
    (input: {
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
    }): boolean => {
      const res = runAction(
        () => {
          const next = engine.upsertMarketplaceStockEntry(state, input, currentUser);
          setState(next);
          return true;
        },
        'Marketplace stock updated',
        `${input.marketplace === 'Other' && input.channelLabel ? input.channelLabel : input.marketplace} allocation and sales synced.`
      );
      return Boolean(res);
    },
    [state, currentUser, runAction]
  );

  const createMarketplace = useCallback(
    (input: {
      name: string;
      storeUrl?: string;
      fulfilmentHub: string;
      description?: string;
    }): boolean => {
      const res = runAction(
        () => {
          const { nextState, marketplace } = engine.createMarketplaceChannel(state, input);
          setState(nextState);
          return marketplace;
        },
        'Marketplace Created',
        `${input.name.trim()} is ready for stock allocation and sales.`
      );
      return Boolean(res);
    },
    [state, runAction]
  );

  const allocateToMarketplace = useCallback(
    (input: {
      warehouseId: string;
      productId: string;
      marketplace: MarketplaceChannel;
      channelLabel?: string;
      marketplaceWarehouse?: string;
      quantity: number;
      notes?: string;
    }): boolean => {
      const channelName =
        input.marketplace === 'Other' && input.channelLabel
          ? input.channelLabel
          : input.marketplace;
      const res = runAction(
        () => {
          const next = engine.allocateWarehouseStockToMarketplace(state, input, currentUser);
          setState(next);
          return true;
        },
        `Allocated to ${channelName}`,
        `${input.quantity} unit(s) deducted from warehouse and added to ${channelName}.`
      );
      return Boolean(res);
    },
    [state, currentUser, runAction]
  );

  const sellMarketplaceItem = useCallback(
    (input: {
      marketplaceStockId: string;
      quantitySold: number;
      notes?: string;
    }): boolean => {
      const res = runAction(
        () => {
          const next = engine.recordMarketplaceSale(state, input, currentUser);
          setState(next);
          return true;
        },
        'Store Sale Recorded',
        `${input.quantitySold} unit(s) sold and marketplace stock updated.`
      );
      return Boolean(res);
    },
    [state, currentUser, runAction]
  );

  const createAyksaPO = useCallback(
    (input: {
      poNumber?: string;
      buyerName: string;
      buyerCode?: string;
      productId: string;
      requestedQuantity: number;
      unitPrice?: number;
      warehouseId: string;
      expectedDeliveryDate: string;
      notes?: string;
    }): boolean => {
      const res = runAction(
        () => {
          const { nextState, po } = engine.createAyksaPurchaseOrder(
            state,
            input,
            currentUser
          );
          setState(nextState);
          return po;
        },
        'Ayksa Purchase Order Added',
        `PO request for ${input.buyerName} ready to reserve or fulfil.`
      );
      return Boolean(res);
    },
    [state, currentUser, runAction]
  );

  const reserveAyksaPO = useCallback(
    (poId: string, warehouseIdOverride?: string): boolean => {
      const res = runAction(
        () => {
          const next = engine.approveAndReserveAyksaPO(
            state,
            poId,
            warehouseIdOverride,
            currentUser
          );
          setState(next);
          return true;
        },
        'PO Accepted & Stock Reserved',
        'Warehouse stock reserved for Ayksa Purchase Order fulfilment.'
      );
      return Boolean(res);
    },
    [state, currentUser, runAction]
  );

  const fulfilAyksaPO = useCallback(
    (poId: string, warehouseIdOverride?: string): boolean => {
      const res = runAction(
        () => {
          const next = engine.fulfilAyksaPO(
            state,
            poId,
            warehouseIdOverride,
            currentUser
          );
          setState(next);
          return true;
        },
        'Ayksa PO Dispatched',
        'Warehouse physical stock deducted and Ayksa PO channel updated.'
      );
      return Boolean(res);
    },
    [state, currentUser, runAction]
  );

  const cancelAyksaPO = useCallback(
    (poId: string): boolean => {
      const res = runAction(
        () => {
          const next = engine.cancelAyksaPO(state, poId, currentUser);
          setState(next);
          return true;
        },
        'Ayksa PO Cancelled',
        'Any reserved stock has been released back to warehouse availability.'
      );
      return Boolean(res);
    },
    [state, currentUser, runAction]
  );

  const reserveOrder = useCallback(
    (input: {
      orderReference: string;
      partnerName: string;
      warehouseId: string;
      productId: string;
      quantity: number;
    }): boolean => {
      const res = runAction(
        () => {
          const { nextState, reservation } = engine.reserveOrderStock(
            state,
            input,
            currentUser
          );
          setState(nextState);
          return reservation;
        },
        'Order Confirmed & Stock Reserved',
        `${input.quantity} units reserved for ${input.orderReference.toUpperCase()}.`
      );
      return Boolean(res);
    },
    [state, currentUser, runAction]
  );

  const cancelOrder = useCallback(
    (reservationId: string): boolean => {
      const res = runAction(
        () => {
          const next = engine.cancelOrderReservation(state, reservationId, currentUser);
          setState(next);
          return true;
        },
        'Order Reservation Released',
        'Reserved units returned to available stock.'
      );
      return Boolean(res);
    },
    [state, currentUser, runAction]
  );

  const dispatchOrderReservation = useCallback(
    (reservationId: string): boolean => {
      const res = runAction(
        () => {
          const { nextState, dispatch } = engine.dispatchReservedOrder(
            state,
            reservationId,
            currentUser
          );
          setState(nextState);
          return dispatch;
        },
        'Reserved Order Dispatched',
        'Physical stock reduced and order reservation cleared.'
      );
      return Boolean(res);
    },
    [state, currentUser, runAction]
  );

  const importCatalogueBatch = useCallback(
    (input: {
      fileName: string;
      importType: 'Manufacturer Catalogue' | 'Flipkart Catalogue' | 'Ayksa Catalogue';
      quantityMode?: 'Expected' | 'Physical';
      warehouseId?: string;
      rows: engine.CatalogueImportItemInput[];
    }): ExcelImportBatch | null => {
      return runAction(
        () => {
          const { nextState, batch } = engine.importCatalogueProducts(
            state,
            input,
            currentUser
          );
          setState(nextState);
          return batch;
        },
        'Catalogue Import Completed',
        `Imported from ${input.fileName}`
      );
    },
    [state, currentUser, runAction]
  );

  const importMarketplaceBatch = useCallback(
    (input: {
      fileName: string;
      rows: MarketplaceReportRowInput[];
    }): ExcelImportBatch | null => {
      return runAction(
        () => {
          const { nextState, batch } = engine.importMarketplaceExcel(
            state,
            input,
            currentUser
          );
          setState(nextState);
          return batch;
        },
        'Marketplace Report Imported',
        `Synced ${input.rows.length} rows from ${input.fileName}`
      );
    },
    [state, currentUser, runAction]
  );

  const createReconciliation = useCallback(
    (input: {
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
    }): boolean => {
      const res = runAction(
        () => {
          const { nextState, session } = engine.createReconciliationSession(
            state,
            input,
            currentUser
          );
          setState(nextState);
          return session;
        },
        'Reconciliation Session Recorded',
        'Three-way variance calculated without altering system stock.'
      );
      return Boolean(res);
    },
    [state, currentUser, runAction]
  );

  const updateDiscrepancy = useCallback(
    (
      discrepancyId: string,
      patch: { investigationStatus?: InvestigationStatus; notes?: string }
    ) => {
      setState((prev) =>
        engine.updateReconciliationDiscrepancy(prev, discrepancyId, patch, currentUser)
      );
    },
    [currentUser]
  );

  const requestDiscrepancyAdjustment = useCallback(
    (discrepancyId: string): boolean => {
      const res = runAction(
        () => {
          const { nextState, adjustment } = engine.createAdjustmentFromDiscrepancy(
            state,
            discrepancyId,
            currentUser
          );
          setState(nextState);
          return adjustment;
        },
        'Adjustment Request Created',
        'Submitted to Stock Adjustments for dual-control approval.'
      );
      return Boolean(res);
    },
    [state, currentUser, runAction]
  );

  const closeReconciliation = useCallback(
    (sessionId: string): boolean => {
      const res = runAction(
        () => {
          const next = engine.closeReconciliationSession(state, sessionId, currentUser);
          setState(next);
          return true;
        },
        'Reconciliation Session Closed',
        'All discrepancies accounted for.'
      );
      return Boolean(res);
    },
    [state, currentUser, runAction]
  );

  const recordReturn = useCallback(
    (input: {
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
    }): boolean => {
      const res = runAction(
        () => {
          const { nextState, returnRecord } = engine.recordStockReturn(
            state,
            input,
            currentUser
          );
          setState(nextState);
          return returnRecord;
        },
        input.condition === 'Resellable'
          ? 'Return Added to Stock'
          : 'Damaged Return Logged for Inspection',
        `${input.quantity} units (${input.condition})`
      );
      return Boolean(res);
    },
    [state, currentUser, runAction]
  );

  const logImportBatch = useCallback(
    (input: {
      importType: ExcelImportBatch['importType'];
      fileName: string;
      totalRows: number;
      createdCount: number;
      updatedCount: number;
      skippedCount: number;
      rejectedCount: number;
      notes?: string;
    }) => {
      setState((prev) => engine.logExcelImportBatch(prev, input, currentUser));
    },
    [currentUser]
  );

  return (
    <InventoryContext.Provider
      value={{
        state,
        currentUser,
        users: DEMO_USERS,
        alerts,
        activePage,
        inventoryTab,
        operationsTab,
        reportsTab,
        globalSearch,
        pendingInventoryFilter,
        pendingReportId,
        pendingTransferProductId,
        pendingInwardProductId,
        toasts,
        setActivePage,
        setInventoryTab,
        setOperationsTab,
        setReportsTab,
        setGlobalSearch,
        clearPendingFilters,
        clearPendingReportId,
        clearPendingTransferProductId,
        clearPendingInwardProductId,
        navigateTo,
        pushToast,
        dismissToast,
        switchUser,
        saveProduct,
        createWarehouse,
        saveDraftGRN,
        confirmGRNById,
        saveAndConfirmGRN,
        createTransfer,
        dispatchTransfer,
        receiveTransfer,
        createAdjustment,
        submitAdjustment,
        decideAdjustment,
        confirmDispatch,
        saveMarketplaceStock,
        createMarketplace,
        allocateToMarketplace,
        sellMarketplaceItem,
        createAyksaPO,
        reserveAyksaPO,
        fulfilAyksaPO,
        cancelAyksaPO,
        reserveOrder,
        cancelOrder,
        dispatchOrderReservation,
        importCatalogueBatch,
        importMarketplaceBatch,
        createReconciliation,
        updateDiscrepancy,
        requestDiscrepancyAdjustment,
        closeReconciliation,
        recordReturn,
        logImportBatch,
      }}
    >
      {children}
    </InventoryContext.Provider>
  );
}

export function useInventory() {
  const ctx = useContext(InventoryContext);
  if (!ctx) throw new Error('useInventory must be used within InventoryProvider');
  return ctx;
}
