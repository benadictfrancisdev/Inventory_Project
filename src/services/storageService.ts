import {
  createInitialDemoState,
  DEFAULT_TENANT_ID,
  PRODUCT_IMAGE_E01,
  PRODUCT_IMAGE_E02,
  PRODUCT_IMAGE_E03,
} from '../data/demoData';
import { InventoryState } from '../types/inventory';

const STORAGE_KEY = 'ayksa_inventory_state_v1';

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

function migrateLegacyState(parsed: InventoryState): InventoryState {
  const initial = createInitialDemoState();
  const photoById: Record<string, string> = {
    'prod-e01': PRODUCT_IMAGE_E01,
    'prod-e02': PRODUCT_IMAGE_E02,
    'prod-e03': PRODUCT_IMAGE_E03,
  };

  const migratedProducts = parsed.products.map((p) => {
    const refPhoto = photoById[p.id];
    const shouldUpgradeSvg = p.imageUrl.startsWith('data:image/svg+xml') && refPhoto;
    const demoProd = initial.products.find((d) => d.id === p.id);
    return {
      ...p,
      tenantId: p.tenantId || DEFAULT_TENANT_ID,
      imageUrl: shouldUpgradeSvg ? refPhoto : p.imageUrl,
      imageHistory: Array.isArray(p.imageHistory) ? p.imageHistory : [],
      colour: p.colour ?? demoProd?.colour,
      variant: p.variant ?? demoProd?.variant,
    };
  });

  const migratedWarehouses = parsed.warehouses.map((w) => {
    if (w.id === 'wh-main' && w.name === 'Main Warehouse') {
      return { ...w, name: 'Tunez Main Warehouse', tenantId: w.tenantId || DEFAULT_TENANT_ID };
    }
    if (w.id === 'wh-chennai' && w.name === 'Chennai Warehouse') {
      return { ...w, name: 'Tunez Chennai Warehouse', tenantId: w.tenantId || DEFAULT_TENANT_ID };
    }
    return { ...w, tenantId: w.tenantId || DEFAULT_TENANT_ID };
  });

  const migratedMarketplaceStocks = (parsed.marketplaceStocks || []).map((m) => {
    const demoMp = initial.marketplaceStocks.find((d) => d.id === m.id);
    return {
      ...m,
      tenantId: m.tenantId || DEFAULT_TENANT_ID,
      marketplaceWarehouse:
        m.marketplaceWarehouse ??
        demoMp?.marketplaceWarehouse ??
        (m.marketplace === 'Flipkart'
          ? 'Flipkart FBF Hub'
          : m.marketplace === 'Amazon'
            ? 'Amazon FBA Hub'
            : m.marketplace === 'Tunez Shop'
              ? 'Tunez D2C Online Fulfilment'
              : m.marketplace === 'Ayksa Purchase Orders'
                ? 'Ayksa B2B PO Fulfilment Gateway'
                : 'Partner Hub'),
      reconciliationStatus:
        m.reconciliationStatus ?? demoMp?.reconciliationStatus ?? 'Matched',
      marketplaceReportedQty: m.marketplaceReportedQty ?? demoMp?.marketplaceReportedQty,
    };
  });

  const hasTunezShopStock = migratedMarketplaceStocks.some(
    (m) => m.marketplace === 'Tunez Shop'
  );
  const withTunezShopStocks = hasTunezShopStock
    ? migratedMarketplaceStocks
    : [
        ...migratedMarketplaceStocks,
        ...initial.marketplaceStocks.filter((m) => m.marketplace === 'Tunez Shop'),
      ];

  const hasAyksaPoStock = withTunezShopStocks.some(
    (m) => m.marketplace === 'Ayksa Purchase Orders'
  );
  const finalMarketplaceStocks = hasAyksaPoStock
    ? withTunezShopStocks
    : [
        ...withTunezShopStocks,
        ...initial.marketplaceStocks.filter(
          (m) => m.marketplace === 'Ayksa Purchase Orders'
        ),
      ];

  const existingMarketplaces =
    Array.isArray(parsed.marketplaces) && parsed.marketplaces.length > 0
      ? parsed.marketplaces
      : initial.marketplaces;

  const hasAyksaPoMarketplace = existingMarketplaces.some(
    (m) =>
      m.channelType === 'Ayksa Purchase Orders' ||
      m.id === 'mkt-ayksa-po'
  );
  const finalMarketplaces = hasAyksaPoMarketplace
    ? existingMarketplaces
    : [
        ...existingMarketplaces,
        ...initial.marketplaces.filter(
          (m) => m.channelType === 'Ayksa Purchase Orders'
        ),
      ];

  return {
    ...parsed,
    tenantId: parsed.tenantId || DEFAULT_TENANT_ID,
    products: migratedProducts,
    warehouses: migratedWarehouses,
    marketplaces: finalMarketplaces,
    marketplaceStocks: finalMarketplaceStocks,
    ayksaPurchaseOrders:
      Array.isArray(parsed.ayksaPurchaseOrders) && parsed.ayksaPurchaseOrders.length > 0
        ? parsed.ayksaPurchaseOrders
        : initial.ayksaPurchaseOrders,
    orderReservations: Array.isArray(parsed.orderReservations)
      ? parsed.orderReservations
      : initial.orderReservations,
    returns: Array.isArray(parsed.returns) ? parsed.returns : initial.returns,
    reconciliationSessions: Array.isArray(parsed.reconciliationSessions)
      ? parsed.reconciliationSessions
      : initial.reconciliationSessions,
    reconciliationDiscrepancies: Array.isArray(parsed.reconciliationDiscrepancies)
      ? parsed.reconciliationDiscrepancies
      : initial.reconciliationDiscrepancies,
    excelImportBatches: Array.isArray(parsed.excelImportBatches)
      ? parsed.excelImportBatches
      : initial.excelImportBatches,
    lastMarketplaceSyncAt: parsed.lastMarketplaceSyncAt ?? initial.lastMarketplaceSyncAt,
    currentUserId: parsed.currentUserId || initial.currentUserId,
  };
}

class LocalStorageInventoryRepository implements IInventoryRepository {
  loadState(): InventoryState {
    try {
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
      return migrateLegacyState(parsed);
    } catch {
      const fallback = createInitialDemoState();
      return fallback;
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
