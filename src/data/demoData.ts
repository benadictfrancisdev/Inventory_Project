import { InventoryState, UserProfile } from '../types/inventory';

export const DEFAULT_TENANT_ID = 'tenant-tunez';

export const PRODUCT_IMAGE_E01 = '/assets/aistudio/image_7485c388.png';
export const PRODUCT_IMAGE_E02 = '/assets/aistudio/image_1064c7d6.png';
export const PRODUCT_IMAGE_E03 = '/assets/aistudio/image_e3ae1abd.png';
export const PRODUCT_IMAGE_NECKBAND = '/assets/aistudio/image_46adc2fa.png';

export const DEMO_USERS: UserProfile[] = [
  {
    id: 'usr-priya',
    name: 'Priya Nair',
    email: 'priya.nair@ayksa.in',
    role: 'Admin',
    roleType: 'Admin',
    canCreateCatalogueProducts: true,
    canConfirmGRN: true,
    canApproveAdjustments: true,
    initials: 'PN',
  },
  {
    id: 'usr-aarav',
    name: 'Aarav Mehta',
    email: 'aarav.mehta@ayksa.in',
    role: 'Manager',
    roleType: 'Manager',
    canCreateCatalogueProducts: false,
    canConfirmGRN: true,
    canApproveAdjustments: true,
    initials: 'AM',
  },
  {
    id: 'usr-rohan',
    name: 'Rohan Kulkarni',
    email: 'rohan.k@ayksa.in',
    role: 'Warehouse Staff',
    roleType: 'Warehouse Staff',
    canCreateCatalogueProducts: false,
    canConfirmGRN: false,
    canApproveAdjustments: false,
    initials: 'RK',
  },
];

export function createInitialDemoState(): InventoryState {
  return {
    tenantId: DEFAULT_TENANT_ID,
    currentUserId: 'usr-priya',
    lastUpdated: new Date().toISOString(),
    lastMarketplaceSyncAt: undefined,
    warehouses: [],
    marketplaces: [],
    products: [],
    stockBalances: [],
    marketplaceStocks: [],
    ayksaPurchaseOrders: [],
    grns: [],
    transfers: [],
    adjustments: [],
    orderReservations: [],
    dispatches: [],
    returns: [],
    reconciliationSessions: [],
    reconciliationDiscrepancies: [],
    excelImportBatches: [],
    movements: [],
  };
}

