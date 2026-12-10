import { createInitialDemoState, DEFAULT_TENANT_ID } from '../data/demoData';
import { InventoryState } from '../types/inventory';

const LEGACY_STORAGE_KEY = 'ayksa_inventory_state_v1';
const STORAGE_KEY = 'ayksa_inventory_state_v2';

/**
 * Clean service abstraction layer.
 * Currently backed by localStorage for the MVP prototype.
 * Can be swapped to Django REST API + MongoDB endpoints without altering UI components.
 */
export interface IInventoryRepository {
  loadState(): InventoryState;
  saveState(state: InventoryState): void;
  resetDemoState(): InventoryState;
}

function normalizeState(parsed: InventoryState): InventoryState {
  const initial = createInitialDemoState();
  return {
    tenantId: parsed.tenantId || DEFAULT_TENANT_ID,
    currentUserId: parsed.currentUserId || initial.currentUserId,
    lastUpdated: parsed.lastUpdated || initial.lastUpdated,
    lastMarketplaceSyncAt: parsed.lastMarketplaceSyncAt,
    products: Array.isArray(parsed.products) ? parsed.products : [],
    warehouses: Array.isArray(parsed.warehouses) ? parsed.warehouses : [],
    marketplaces: Array.isArray(parsed.marketplaces) ? parsed.marketplaces : [],
    stockBalances: Array.isArray(parsed.stockBalances) ? parsed.stockBalances : [],
    marketplaceStocks: Array.isArray(parsed.marketplaceStocks)
      ? parsed.marketplaceStocks
      : [],
    ayksaPurchaseOrders: Array.isArray(parsed.ayksaPurchaseOrders)
      ? parsed.ayksaPurchaseOrders
      : [],
    grns: Array.isArray(parsed.grns) ? parsed.grns : [],
    transfers: Array.isArray(parsed.transfers) ? parsed.transfers : [],
    adjustments: Array.isArray(parsed.adjustments) ? parsed.adjustments : [],
    orderReservations: Array.isArray(parsed.orderReservations)
      ? parsed.orderReservations
      : [],
    dispatches: Array.isArray(parsed.dispatches) ? parsed.dispatches : [],
    returns: Array.isArray(parsed.returns) ? parsed.returns : [],
    movements: Array.isArray(parsed.movements) ? parsed.movements : [],
    reconciliationSessions: Array.isArray(parsed.reconciliationSessions)
      ? parsed.reconciliationSessions
      : [],
    reconciliationDiscrepancies: Array.isArray(parsed.reconciliationDiscrepancies)
      ? parsed.reconciliationDiscrepancies
      : [],
    excelImportBatches: Array.isArray(parsed.excelImportBatches)
      ? parsed.excelImportBatches
      : [],
  };
}

class LocalStorageInventoryRepository implements IInventoryRepository {
  loadState(): InventoryState {
    try {
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const initial = createInitialDemoState();
        this.saveState(initial);
        return initial;
      }
      const parsed = JSON.parse(raw) as InventoryState;
      if (!parsed || !Array.isArray(parsed.products) || !Array.isArray(parsed.warehouses)) {
        const fallback = createInitialDemoState();
        this.saveState(fallback);
        return fallback;
      }
      return normalizeState(parsed);
    } catch {
      return createInitialDemoState();
    }
  }

  saveState(state: InventoryState): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors in restricted environments
    }
  }

  resetDemoState(): InventoryState {
    const fresh = createInitialDemoState();
    this.saveState(fresh);
    return fresh;
  }
}

export const inventoryRepository: IInventoryRepository = new LocalStorageInventoryRepository();

