import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  ArrowLeftRight,
  Building2,
  ClipboardList,
  Download,
  Edit2,
  Eye,
  FileSpreadsheet,
  Globe,
  PackagePlus,
  Plus,
  Search,
  ShoppingBag,
  Store,
  Upload,
  X,
} from 'lucide-react';
import { ProductDetailDrawer } from '../components/inventory/ProductDetailDrawer';
import { ProductExportModal } from '../components/inventory/ProductExportModal';
import { ProductFormModal } from '../components/inventory/ProductFormModal';
import { ProductImportModal } from '../components/inventory/ProductImportModal';
import { AyksaSelect } from '../components/ui/AyksaSelect';
import { ProductThumb } from '../components/ui/ProductThumb';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { useInventory } from '../context/InventoryContext';
import {
  exportRowsToExcel,
  marketplaceSyncService,
} from '../services/marketplaceSyncService';
import {
  getAvailableQuantity,
  getBalance,
  getMarketplaceRemaining,
  getProductStockSummary,
} from '../services/stockEngine';
import {
  InventoryTabId,
  MarketplaceChannel,
  MarketplaceDefinition,
  MarketplaceStock,
  Product,
  StockHealthStatus,
} from '../types/inventory';
import { formatDate, formatDateTime, formatINR, formatNumber, toInputDate } from '../utils/formatters';

export function InventoryPage() {
  const {
    state,
    inventoryTab,
    setInventoryTab,
    globalSearch,
    setGlobalSearch,
    pendingInventoryFilter,
    clearPendingFilters,
    navigateTo,
    saveProduct,
    createWarehouse,
    saveMarketplaceStock,
    createMarketplace,
    allocateToMarketplace,
    sellMarketplaceItem,
    createAyksaPO,
    reserveAyksaPO,
    fulfilAyksaPO,
    cancelAyksaPO,
    importMarketplaceBatch,
    pushToast,
  } = useInventory();

  // Tab A filters & selection
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [warehouseFilter, setWarehouseFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<StockHealthStatus | 'ALL'>('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 8;
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);

  // Modals / Drawers
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [viewingProduct, setViewingProduct] = useState<Product | null>(null);

  // Tab B Warehouse state
  const [whSearch, setWhSearch] = useState('');
  const [whSelectFilter, setWhSelectFilter] = useState('ALL');
  const [lookupProductId, setLookupProductId] = useState(state.products[0]?.id ?? '');
  const [whModalOpen, setWhModalOpen] = useState(false);
  const [whName, setWhName] = useState('');
  const [whCode, setWhCode] = useState('');
  const [whLocation, setWhLocation] = useState('');

  // Tab C Marketplace state
  const [mpFilterId, setMpFilterId] = useState<string>('ALL');
  const [mpProductFilter, setMpProductFilter] = useState<string>('ALL');
  const [pendingSelectMktName, setPendingSelectMktName] = useState<string | null>(null);
  const [mpModalOpen, setMpModalOpen] = useState(false);
  const [mpEditingId, setMpEditingId] = useState<string | undefined>(undefined);
  const [mpProductId, setMpProductId] = useState('');
  const [mpChannel, setMpChannel] = useState<MarketplaceChannel>('Tunez Shop');
  const [mpChannelLabel, setMpChannelLabel] = useState('');
  const [mpWarehouse, setMpWarehouse] = useState('Tunez D2C Online Fulfilment');
  const [mpSent, setMpSent] = useState('0');
  const [mpSold, setMpSold] = useState('0');
  const [mpReturned, setMpReturned] = useState('0');
  const [mpReportedQty, setMpReportedQty] = useState('');
  const [mpNotes, setMpNotes] = useState('');

  // Create Custom Marketplace Modal state
  const [createMktModalOpen, setCreateMktModalOpen] = useState(false);
  const [newMktName, setNewMktName] = useState('');
  const [newMktUrl, setNewMktUrl] = useState('');
  const [newMktHub, setNewMktHub] = useState('');
  const [newMktDesc, setNewMktDesc] = useState('');

  // Allocate Warehouse Stock to Marketplace Modal state
  const [allocModalOpen, setAllocModalOpen] = useState(false);
  const [allocWarehouseId, setAllocWarehouseId] = useState(state.warehouses[0]?.id ?? '');
  const [allocProductId, setAllocProductId] = useState(state.products[0]?.id ?? '');
  const [allocMarketplaceId, setAllocMarketplaceId] = useState('mkt-tunez-shop');
  const [allocHub, setAllocHub] = useState('Tunez D2C Online Fulfilment');
  const [allocQty, setAllocQty] = useState('10');
  const [allocNotes, setAllocNotes] = useState('');

  // Record Marketplace Sale Modal state
  const [saleModalEntry, setSaleModalEntry] = useState<MarketplaceStock | null>(null);
  const [saleQty, setSaleQty] = useState('1');
  const [saleNotes, setSaleNotes] = useState('');

  // Ayksa Purchase Orders integration state
  const [poWarehouseOverrides, setPoWarehouseOverrides] = useState<Record<string, string>>({});
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [poNumberInput, setPoNumberInput] = useState('');
  const [poBuyerName, setPoBuyerName] = useState('');
  const [poBuyerCode, setPoBuyerCode] = useState('');
  const [poProductId, setPoProductId] = useState(state.products[0]?.id ?? '');
  const [poWarehouseId, setPoWarehouseId] = useState(state.warehouses[0]?.id ?? '');
  const [poQty, setPoQty] = useState('10');
  const [poUnitPrice, setPoUnitPrice] = useState(
    String(state.products[0]?.sellingPrice ?? '')
  );
  const [poExpectedDate, setPoExpectedDate] = useState(toInputDate());
  const [poNotes, setPoNotes] = useState('');

  useEffect(() => {
    if (!lookupProductId && state.products.length > 0) {
      setLookupProductId(state.products[0].id);
    }
  }, [lookupProductId, state.products]);

  useEffect(() => {
    if (!pendingSelectMktName) return;
    const created = (state.marketplaces || []).find(
      (m) => m.name.trim().toLowerCase() === pendingSelectMktName.trim().toLowerCase()
    );
    if (created) {
      setMpFilterId(created.id);
      setPendingSelectMktName(null);
    }
  }, [pendingSelectMktName, state.marketplaces]);

  // Apply pending navigation filters from Dashboard / Notifications
  useEffect(() => {
    if (!pendingInventoryFilter) return;
    if (pendingInventoryFilter.status) {
      setStatusFilter(pendingInventoryFilter.status);
    }
    if (pendingInventoryFilter.warehouseId) {
      setWarehouseFilter(pendingInventoryFilter.warehouseId);
    }
    if (pendingInventoryFilter.openAddProduct) {
      setEditingProduct(null);
      setProductModalOpen(true);
    }
    clearPendingFilters();
  }, [pendingInventoryFilter, clearPendingFilters]);

  const categories = useMemo(() => {
    return Array.from(new Set(state.products.map((p) => p.category))).sort();
  }, [state.products]);

  const productSummaries = useMemo(() => {
    const query = globalSearch.trim().toLowerCase();
    return state.products
      .map((p) => getProductStockSummary(state, p, warehouseFilter))
      .filter((s) => {
        if (categoryFilter !== 'ALL' && s.product.category !== categoryFilter) {
          return false;
        }
        if (statusFilter !== 'ALL' && s.healthStatus !== statusFilter) {
          return false;
        }
        if (query) {
          const hay =
            `${s.product.name} ${s.product.sku} ${s.product.category} ${s.product.brand} ${s.product.variant ?? ''}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      });
  }, [state, warehouseFilter, categoryFilter, statusFilter, globalSearch]);

  const totalPages = Math.max(1, Math.ceil(productSummaries.length / pageSize));
  const paginatedProducts = useMemo(() => {
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * pageSize;
    return productSummaries.slice(start, start + pageSize);
  }, [productSummaries, page, totalPages]);

  const allVisibleSelected =
    paginatedProducts.length > 0 &&
    paginatedProducts.every((s) => selectedProductIds.includes(s.product.id));

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleIds = new Set(paginatedProducts.map((s) => s.product.id));
      setSelectedProductIds((prev) => prev.filter((id) => !visibleIds.has(id)));
    } else {
      const next = new Set(selectedProductIds);
      for (const s of paginatedProducts) next.add(s.product.id);
      setSelectedProductIds(Array.from(next));
    }
  };

  const toggleSelectOne = (productId: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId]
    );
  };

  // Tab B filtered warehouses & products
  const visibleWarehouses = useMemo(() => {
    if (whSelectFilter === 'ALL') return state.warehouses;
    return state.warehouses.filter((w) => w.id === whSelectFilter);
  }, [state.warehouses, whSelectFilter]);

  const filteredWhProducts = useMemo(() => {
    const q = (whSearch || globalSearch).trim().toLowerCase();
    return state.products.filter((p) => {
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [state.products, whSearch, globalSearch]);

  const lookupProduct = useMemo(
    () => state.products.find((p) => p.id === lookupProductId) ?? state.products[0],
    [state.products, lookupProductId]
  );

  const handleExportWarehouseExcel = () => {
    const rows = filteredWhProducts.flatMap((p) =>
      visibleWarehouses.map((w) => {
        const bal = getBalance(state, p.id, w.id);
        const physical = bal?.physicalQuantity ?? 0;
        const reserved = bal?.reservedQuantity ?? 0;
        const available = getAvailableQuantity(bal);
        const inTransit = bal?.inTransitQuantity ?? 0;
        return {
          SKU: p.sku,
          Product: p.name,
          Warehouse: w.name,
          Code: w.code,
          PhysicalQty: physical,
          ReservedQty: reserved,
          AvailableQty: available,
          InTransitQty: inTransit,
          InventoryValueINR: Number(((physical + inTransit) * p.averageCost).toFixed(2)),
        };
      })
    );
    exportRowsToExcel('ayksa-warehouse-stock', 'Warehouse_Stock', rows);
    pushToast({
      type: 'success',
      title: 'Warehouse Stock Exported',
      message: `Exported ${rows.length} warehouse balance rows.`,
    });
  };

  // Tab C marketplace definitions & filtered entries
  const marketplaceDefs = useMemo(
    () => state.marketplaces || [],
    [state.marketplaces]
  );

  const matchesMarketplaceDef = (entry: MarketplaceStock, def: MarketplaceDefinition) => {
    if (def.channelType !== 'Other') {
      return entry.marketplace === def.channelType;
    }
    return (
      entry.marketplace === 'Other' &&
      (entry.channelLabel ?? '').trim().toLowerCase() === def.name.trim().toLowerCase()
    );
  };

  const hasUnmappedOtherEntries = useMemo(() => {
    return state.marketplaceStocks.some(
      (entry) =>
        entry.marketplace === 'Other' &&
        !marketplaceDefs.some((def) => matchesMarketplaceDef(entry, def))
    );
  }, [state.marketplaceStocks, marketplaceDefs]);

  const activeMarketplaceDef = useMemo(() => {
    if (mpFilterId === 'ALL' || mpFilterId === '__UNMAPPED_OTHER__') return null;
    return marketplaceDefs.find((m) => m.id === mpFilterId) ?? null;
  }, [mpFilterId, marketplaceDefs]);

  const filteredMarketplace = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return state.marketplaceStocks.filter((m) => {
      if (mpFilterId === '__UNMAPPED_OTHER__') {
        if (
          m.marketplace !== 'Other' ||
          marketplaceDefs.some((def) => matchesMarketplaceDef(m, def))
        ) {
          return false;
        }
      } else if (activeMarketplaceDef && !matchesMarketplaceDef(m, activeMarketplaceDef)) {
        return false;
      }

      if (mpProductFilter !== 'ALL' && m.productId !== mpProductFilter) {
        return false;
      }

      if (q) {
        const prod = state.products.find((p) => p.id === m.productId);
        const hay =
          `${prod?.name ?? ''} ${prod?.sku ?? ''} ${m.marketplace} ${m.channelLabel ?? ''} ${m.marketplaceWarehouse ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    state.marketplaceStocks,
    state.products,
    mpFilterId,
    mpProductFilter,
    activeMarketplaceDef,
    marketplaceDefs,
    globalSearch,
  ]);

  const activeStoreStats = useMemo(() => {
    if (!activeMarketplaceDef) return null;
    const entries = state.marketplaceStocks.filter((m) =>
      matchesMarketplaceDef(m, activeMarketplaceDef)
    );
    const availableUnits = entries.reduce(
      (acc, e) => acc + getMarketplaceRemaining(e),
      0
    );
    const soldUnits = entries.reduce((acc, e) => acc + e.soldQuantity, 0);
    const revenue = entries.reduce((acc, e) => {
      const prod = state.products.find((p) => p.id === e.productId);
      return acc + e.soldQuantity * (prod?.sellingPrice ?? 0);
    }, 0);
    return {
      listedSkus: entries.length,
      availableUnits,
      soldUnits,
      revenue,
    };
  }, [activeMarketplaceDef, state.marketplaceStocks, state.products]);

  const ayksaPOStats = useMemo(() => {
    const orders = state.ayksaPurchaseOrders || [];
    const openCount = orders.filter(
      (o) => o.status === 'Requested' || o.status === 'Approved & Reserved'
    ).length;
    const reservedUnits = orders
      .filter((o) => o.status === 'Approved & Reserved')
      .reduce((acc, o) => acc + o.requestedQuantity, 0);
    const fulfilledUnits = orders
      .filter((o) => o.status === 'Dispatched')
      .reduce((acc, o) => acc + o.requestedQuantity, 0);
    const totalOrderValue = orders
      .filter((o) => o.status !== 'Cancelled')
      .reduce((acc, o) => acc + o.requestedQuantity * o.unitPrice, 0);
    return {
      openCount,
      reservedUnits,
      fulfilledUnits,
      totalOrderValue,
    };
  }, [state.ayksaPurchaseOrders]);

  const filteredAyksaPOs = useMemo(() => {
    const orders = state.ayksaPurchaseOrders || [];
    const q = globalSearch.trim().toLowerCase();
    return orders.filter((po) => {
      if (mpProductFilter !== 'ALL' && po.productId !== mpProductFilter) {
        return false;
      }
      if (!q) return true;
      const prod = state.products.find((p) => p.id === po.productId);
      const hay =
        `${po.poNumber} ${po.buyerName} ${po.buyerCode ?? ''} ${prod?.name ?? ''} ${prod?.sku ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [state.ayksaPurchaseOrders, state.products, mpProductFilter, globalSearch]);

  const handleDownloadMarketplaceTemplate = () => {
    const wb = marketplaceSyncService.buildMarketplaceTemplateWorkbook();
    XLSX.writeFile(wb, 'ayksa-marketplace-stock-template.xlsx');
    pushToast({
      type: 'info',
      title: 'Marketplace Template Downloaded',
      message: 'Update SKU, sent, sold, returned, and reported stock columns, then import.',
    });
  };

  const handleImportMarketplaceExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target?.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: 'array' });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
          defval: '',
        });
        const validated = marketplaceSyncService
          .validateReportRows(rawRows)
          .filter((r) => r.sku);
        if (validated.length === 0) {
          pushToast({
            type: 'error',
            title: 'Empty Marketplace Sheet',
            message: 'No valid SKU rows found in the uploaded file.',
          });
          return;
        }
        importMarketplaceBatch({ fileName: file.name, rows: validated });
      } catch {
        pushToast({
          type: 'error',
          title: 'Import Failed',
          message: 'Could not read the uploaded Excel/CSV file.',
        });
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const handleExportMarketplaceExcel = () => {
    const rows = filteredMarketplace.map((m) => {
      const p = state.products.find((x) => x.id === m.productId);
      const remaining = getMarketplaceRemaining(m);
      return {
        SKU: p?.sku ?? '',
        Product: p?.name ?? '',
        Marketplace:
          m.marketplace === 'Other' && m.channelLabel ? m.channelLabel : m.marketplace,
        MarketplaceWarehouse: m.marketplaceWarehouse ?? '',
        SentQty: m.sentQuantity,
        SoldQty: m.soldQuantity,
        ReturnedQty: m.returnedQuantity,
        SystemRemainingQty: remaining,
        MarketplaceReportedQty: m.marketplaceReportedQty ?? '',
        ReconciliationStatus: m.reconciliationStatus ?? 'Pending Review',
        LastUpdated: formatDateTime(m.updatedAt),
        Notes: m.notes ?? '',
      };
    });
    exportRowsToExcel('ayksa-marketplace-stock', 'Marketplace_Stock', rows);
    pushToast({
      type: 'success',
      title: 'Marketplace Stock Exported',
      message: `Exported ${rows.length} marketplace stock records.`,
    });
  };

  const handleCreateWarehouseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = createWarehouse({
      name: whName,
      code: whCode,
      location: whLocation,
    });
    if (ok) {
      setWhName('');
      setWhCode('');
      setWhLocation('');
      setWhModalOpen(false);
    }
  };

  const openMarketplaceModal = (
    entry?: MarketplaceStock,
    presetDef?: MarketplaceDefinition | null
  ) => {
    if (entry) {
      setMpEditingId(entry.id);
      setMpProductId(entry.productId);
      setMpChannel(entry.marketplace);
      setMpChannelLabel(entry.channelLabel ?? '');
      setMpWarehouse(entry.marketplaceWarehouse ?? '');
      setMpSent(String(entry.sentQuantity));
      setMpSold(String(entry.soldQuantity));
      setMpReturned(String(entry.returnedQuantity));
      setMpReportedQty(
        entry.marketplaceReportedQty !== undefined
          ? String(entry.marketplaceReportedQty)
          : ''
      );
      setMpNotes(entry.notes ?? '');
    } else {
      const targetDef =
        presetDef ??
        activeMarketplaceDef ??
        marketplaceDefs[0] ??
        null;
      setMpEditingId(undefined);
      setMpProductId(state.products[0]?.id ?? '');
      setMpChannel(targetDef?.channelType ?? 'Tunez Shop');
      setMpChannelLabel(
        targetDef?.channelType === 'Other'
          ? targetDef.name
          : targetDef?.channelType === 'Tunez Shop'
            ? 'Tunez Shop'
            : targetDef?.channelType === 'Ayksa Purchase Orders'
              ? 'Ayksa - Purchase Orders'
              : ''
      );
      setMpWarehouse(targetDef?.fulfilmentHub ?? 'Tunez D2C Online Fulfilment');
      setMpSent('20');
      setMpSold('0');
      setMpReturned('0');
      setMpReportedQty('');
      setMpNotes('');
    }
    setMpModalOpen(true);
  };

  const openAllocateModal = (presetDef?: MarketplaceDefinition | null) => {
    const targetDef =
      presetDef ??
      activeMarketplaceDef ??
      marketplaceDefs[0] ??
      null;
    setAllocWarehouseId(state.warehouses[0]?.id ?? '');
    setAllocProductId(state.products[0]?.id ?? '');
    setAllocMarketplaceId(targetDef?.id ?? marketplaceDefs[0]?.id ?? '');
    setAllocHub(targetDef?.fulfilmentHub ?? 'Tunez D2C Online Fulfilment');
    setAllocQty('10');
    setAllocNotes('');
    setAllocModalOpen(true);
  };

  const handleMarketplaceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = saveMarketplaceStock({
      id: mpEditingId,
      productId: mpProductId,
      marketplace: mpChannel,
      channelLabel:
        mpChannel === 'Other'
          ? mpChannelLabel
          : mpChannel === 'Tunez Shop'
            ? 'Tunez Shop'
            : mpChannel === 'Ayksa Purchase Orders'
              ? 'Ayksa - Purchase Orders'
              : undefined,
      marketplaceWarehouse: mpWarehouse,
      sentQuantity: Number(mpSent),
      soldQuantity: Number(mpSold),
      returnedQuantity: Number(mpReturned),
      marketplaceReportedQty:
        mpReportedQty.trim() === '' ? undefined : Number(mpReportedQty),
      notes: mpNotes,
    });
    if (ok) {
      setMpModalOpen(false);
    }
  };

  const handleCreateMarketplaceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newMktName.trim();
    const ok = createMarketplace({
      name: trimmedName,
      storeUrl: newMktUrl,
      fulfilmentHub: newMktHub,
      description: newMktDesc,
    });
    if (ok) {
      setPendingSelectMktName(trimmedName);
      setNewMktName('');
      setNewMktUrl('');
      setNewMktHub('');
      setNewMktDesc('');
      setCreateMktModalOpen(false);
    }
  };

  const selectedAllocMarketplace = useMemo(
    () =>
      marketplaceDefs.find((m) => m.id === allocMarketplaceId) ??
      marketplaceDefs[0] ??
      null,
    [marketplaceDefs, allocMarketplaceId]
  );

  const allocAvailableInWh = useMemo(() => {
    const bal = getBalance(state, allocProductId, allocWarehouseId);
    return getAvailableQuantity(bal);
  }, [state, allocProductId, allocWarehouseId]);

  const handleAllocateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAllocMarketplace) return;
    const ok = allocateToMarketplace({
      warehouseId: allocWarehouseId,
      productId: allocProductId,
      marketplace: selectedAllocMarketplace.channelType,
      channelLabel:
        selectedAllocMarketplace.channelType === 'Other'
          ? selectedAllocMarketplace.name
          : selectedAllocMarketplace.channelType === 'Tunez Shop'
            ? 'Tunez Shop'
            : selectedAllocMarketplace.channelType === 'Ayksa Purchase Orders'
              ? 'Ayksa - Purchase Orders'
              : undefined,
      marketplaceWarehouse: allocHub,
      quantity: Number(allocQty),
      notes: allocNotes,
    });
    if (ok) {
      setAllocModalOpen(false);
    }
  };

  const handleSaleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!saleModalEntry) return;
    const ok = sellMarketplaceItem({
      marketplaceStockId: saleModalEntry.id,
      quantitySold: Number(saleQty),
      notes: saleNotes,
    });
    if (ok) {
      setSaleModalEntry(null);
      setSaleQty('1');
      setSaleNotes('');
    }
  };

  const openPoModal = () => {
    const defaultProd = state.products[0];
    setPoNumberInput('');
    setPoBuyerName('');
    setPoBuyerCode('');
    setPoProductId(defaultProd?.id ?? '');
    setPoWarehouseId(state.warehouses[0]?.id ?? '');
    setPoQty('10');
    setPoUnitPrice(defaultProd ? String(defaultProd.sellingPrice) : '');
    setPoExpectedDate(toInputDate());
    setPoNotes('');
    setPoModalOpen(true);
  };

  const poAvailableInWh = useMemo(() => {
    const bal = getBalance(state, poProductId, poWarehouseId);
    return getAvailableQuantity(bal);
  }, [state, poProductId, poWarehouseId]);

  const handleCreatePoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = createAyksaPO({
      poNumber: poNumberInput.trim() || undefined,
      buyerName: poBuyerName,
      buyerCode: poBuyerCode,
      productId: poProductId,
      requestedQuantity: Number(poQty),
      unitPrice: poUnitPrice.trim() === '' ? undefined : Number(poUnitPrice),
      warehouseId: poWarehouseId,
      expectedDeliveryDate: poExpectedDate,
      notes: poNotes,
    });
    if (ok) {
      setPoModalOpen(false);
    }
  };

  const tabs: Array<{ id: InventoryTabId; label: string }> = [
    { id: 'products', label: 'Product Inventory' },
    { id: 'warehouses', label: 'Warehouse Stock' },
    { id: 'marketplace', label: 'Marketplace Stock' },
  ];

  return (
    <div className="space-y-5">
      {/* Screen Sub-Tabs */}
      <div className="lg:sticky lg:top-0 lg:z-20 lg:bg-[#F3F8FA]/95 lg:backdrop-blur-xs lg:-mx-7 lg:px-7 lg:-mt-7 lg:pt-5 lg:pb-3.5 lg:border-b lg:border-[#DCE6E9]/80 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5">
        <div className="inline-flex items-center p-1 bg-white border border-[#DCE6E9] rounded-xl self-start shrink-0">
          {tabs.map((tab) => {
            const active = inventoryTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setInventoryTab(tab.id)}
                className={`px-3 sm:px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#064B55] text-white'
                    : 'text-[#71858A] hover:text-[#173E48]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {inventoryTab === 'products' && (
          <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-[#DCE6E9] text-[#173E48] hover:bg-[#F3F8FA] whitespace-nowrap shrink-0"
            >
              <Upload className="h-3.5 w-3.5 text-[#0E6670]" />
              <span>Import Excel</span>
            </button>
            <button
              type="button"
              onClick={() => setExportModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-[#DCE6E9] text-[#173E48] hover:bg-[#F3F8FA] whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5 text-[#0E6670]" />
              <span>
                Export Excel
                {selectedProductIds.length > 0 ? ` (${selectedProductIds.length})` : ''}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingProduct(null);
                setProductModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Product</span>
            </button>
          </div>
        )}

        {inventoryTab === 'warehouses' && (
          <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportWarehouseExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-[#DCE6E9] text-[#173E48] hover:bg-[#F3F8FA] whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5 text-[#0E6670]" />
              <span>Export Excel</span>
            </button>
            <button
              type="button"
              onClick={() => setWhModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Warehouse</span>
            </button>
          </div>
        )}

        {inventoryTab === 'marketplace' && (
          <div className="flex flex-wrap lg:flex-nowrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleDownloadMarketplaceTemplate}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-white border border-[#DCE6E9] text-[#173E48] hover:bg-[#F3F8FA] whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#0E6670]" />
              <span>Template</span>
            </button>
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-white border border-[#DCE6E9] text-[#173E48] hover:bg-[#F3F8FA] cursor-pointer whitespace-nowrap shrink-0">
              <Upload className="h-3.5 w-3.5 text-[#0E6670]" />
              <span>Import</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleImportMarketplaceExcel}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              onClick={handleExportMarketplaceExcel}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-white border border-[#DCE6E9] text-[#173E48] hover:bg-[#F3F8FA] whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5 text-[#0E6670]" />
              <span>Export</span>
            </button>
            <button
              type="button"
              onClick={() => openAllocateModal(activeMarketplaceDef)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#064B55] text-white hover:bg-[#0E6670] whitespace-nowrap shrink-0"
            >
              <PackagePlus className="h-3.5 w-3.5" />
              <span>Allocate Stock</span>
            </button>
            <button
              type="button"
              onClick={() => openMarketplaceModal(undefined, activeMarketplaceDef)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Entry</span>
            </button>
          </div>
        )}
      </div>

      {/* TAB A: PRODUCT INVENTORY */}
      {inventoryTab === 'products' && (
        <section className="bg-white border border-[#DCE6E9] rounded-xl">
          {/* Filter Bar */}
          <div className="p-4 border-b border-[#DCE6E9] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="h-4 w-4 text-[#71858A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => {
                  setGlobalSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search name, variant, or SKU..."
                className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-[#F3F8FA] text-[#173E48] placeholder:text-[#71858A] border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670] focus:ring-2 focus:ring-[#83D4CE]/35 focus:bg-[#F3F8FA]"
              />
              {globalSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setGlobalSearch('');
                    setPage(1);
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#71858A] hover:text-[#064B55]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <AyksaSelect
              value={categoryFilter}
              onChange={(val) => {
                setCategoryFilter(val);
                setPage(1);
              }}
              ariaLabel="Filter by category"
              options={[
                { value: 'ALL', label: 'All Categories' },
                ...categories.map((cat) => ({ value: cat, label: cat })),
              ]}
            />

            <AyksaSelect
              value={warehouseFilter}
              onChange={(val) => {
                setWarehouseFilter(val);
                setPage(1);
              }}
              ariaLabel="Filter by warehouse"
              options={[
                { value: 'ALL', label: 'All Warehouses' },
                ...state.warehouses.map((wh) => ({ value: wh.id, label: wh.name })),
              ]}
            />

            <AyksaSelect
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val as StockHealthStatus | 'ALL');
                setPage(1);
              }}
              ariaLabel="Filter by stock status"
              options={[
                { value: 'ALL', label: 'All Stock Statuses' },
                { value: 'In Stock', label: 'In Stock' },
                { value: 'Low Stock', label: 'Low Stock' },
                { value: 'Out of Stock', label: 'Out of Stock' },
              ]}
            />
          </div>

          {selectedProductIds.length > 0 && (
            <div className="px-4 py-2 bg-[#E9F4F5] border-b border-[#DCE6E9] flex items-center justify-between text-xs">
              <span className="font-semibold text-[#064B55] tabular-nums">
                {selectedProductIds.length} product(s) selected for Excel / Flipkart template export
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setExportModalOpen(true)}
                  className="font-semibold text-[#0E6670] hover:underline"
                >
                  Export Selected
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedProductIds([])}
                  className="text-[#71858A] hover:text-[#173E48]"
                >
                  Clear Selection
                </button>
              </div>
            </div>
          )}

          {/* Table */}
          {paginatedProducts.length === 0 ? (
            state.products.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-[#173E48]">
                  No products in inventory yet
                </p>
                <p className="text-xs text-[#71858A] mt-1">
                  Add your first product manually or import a product spreadsheet to get started.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setEditingProduct(null);
                    setProductModalOpen(true);
                  }}
                  className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Product</span>
                </button>
              </div>
            ) : (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-[#173E48]">
                  No matching products found
                </p>
                <p className="text-xs text-[#71858A] mt-1">
                  Adjust your search or filters, or add a new product to the catalog.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setGlobalSearch('');
                    setCategoryFilter('ALL');
                    setWarehouseFilter('ALL');
                    setStatusFilter('ALL');
                  }}
                  className="mt-3 px-3.5 py-1.5 text-xs font-medium rounded-lg border border-[#DCE6E9] text-[#0E6670] hover:bg-[#F3F8FA]"
                >
                  Clear Filters
                </button>
              </div>
            )
          ) : (
            <div className="max-h-[520px] overflow-auto ayksa-scroll">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-[#F3F8FA] border-b border-[#DCE6E9] text-xs text-[#71858A]">
                  <tr>
                    <th className="pl-4 pr-2 py-3 w-8">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAllVisible}
                        aria-label="Select all visible products"
                        className="rounded border-[#DCE6E9] accent-[#064B55]"
                      />
                    </th>
                    <th className="text-left px-3 py-3 font-semibold">Product</th>
                    <th className="text-left px-3 py-3 font-semibold">SKU</th>
                    <th className="text-left px-3 py-3 font-semibold">Category</th>
                    <th className="text-right px-3 py-3 font-semibold">Physical</th>
                    <th className="text-right px-3 py-3 font-semibold">Reserved</th>
                    <th className="text-right px-3 py-3 font-semibold">Available</th>
                    <th className="text-right px-3 py-3 font-semibold">Avg Cost</th>
                    <th className="text-right px-3 py-3 font-semibold">Selling Price</th>
                    <th className="text-left px-3 py-3 font-semibold">Status</th>
                    <th className="text-right px-4 py-3 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE6E9]">
                  {paginatedProducts.map((s) => (
                    <tr
                      key={s.product.id}
                      className="hover:bg-[#F3F8FA]/60 transition-colors"
                    >
                      <td className="pl-4 pr-2 py-3">
                        <input
                          type="checkbox"
                          checked={selectedProductIds.includes(s.product.id)}
                          onChange={() => toggleSelectOne(s.product.id)}
                          aria-label={`Select ${s.product.name}`}
                          className="rounded border-[#DCE6E9] accent-[#064B55]"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-3 min-w-[220px]">
                          <ProductThumb
                            src={s.product.imageUrl}
                            alt={s.product.name}
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-[#173E48] truncate max-w-[240px]">
                              {s.product.name}
                            </p>
                            <p className="text-xs text-[#71858A] truncate">
                              {s.product.brand}
                              {s.product.variant ? ` · ${s.product.variant}` : ''}
                              {s.product.colour ? ` · ${s.product.colour}` : ''}
                              {s.product.specs ? ` · ${s.product.specs}` : ''}
                            </p>
                            {(s.product.expectedQuantity ?? 0) > 0 && (
                              <div className="flex flex-wrap items-center gap-2 mt-0.5">
                                <p className="text-[11px] text-[#0E6670] font-medium tabular-nums">
                                  Expected (Pending GRN):{' '}
                                  {formatNumber(s.product.expectedQuantity ?? 0)}
                                </p>
                                <button
                                  type="button"
                                  onClick={() =>
                                    navigateTo('stock-inward', {
                                      inwardProductId: s.product.id,
                                    })
                                  }
                                  className="text-[11px] font-semibold text-[#064B55] underline hover:text-[#0E6670]"
                                >
                                  Receive into Warehouse →
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono-tabular text-xs font-medium text-[#064B55] whitespace-nowrap">
                        {s.product.sku}
                      </td>
                      <td className="px-3 py-3 text-xs text-[#71858A] whitespace-nowrap">
                        {s.product.category}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums font-medium">
                        {formatNumber(s.physicalStock)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-[#71858A]">
                        {formatNumber(s.reservedStock)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums font-bold text-[#064B55]">
                        {formatNumber(s.availableStock)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {formatINR(s.product.averageCost)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums font-medium">
                        {formatINR(s.product.sellingPrice)}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <StatusIndicator status={s.healthStatus} />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingProduct(s.product)}
                            className="p-1.5 rounded-lg text-[#0E6670] hover:bg-[#F3F8FA]"
                            title="View Details"
                            aria-label={`View details for ${s.product.name}`}
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProduct(s.product);
                              setProductModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg text-[#173E48] hover:bg-[#F3F8FA]"
                            title="Edit Product"
                            aria-label={`Edit ${s.product.name}`}
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination Footer */}
          <div className="px-4 py-3 border-t border-[#DCE6E9] flex items-center justify-between text-xs text-[#71858A]">
            <span className="tabular-nums">
              Showing {paginatedProducts.length} of {productSummaries.length} products
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded border border-[#DCE6E9] disabled:opacity-40 hover:bg-[#F3F8FA]"
              >
                Previous
              </button>
              <span className="tabular-nums">
                Page {Math.min(page, totalPages)} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded border border-[#DCE6E9] disabled:opacity-40 hover:bg-[#F3F8FA]"
              >
                Next
              </button>
            </div>
          </div>
        </section>
      )}

      {/* TAB B: WAREHOUSE STOCK */}
      {inventoryTab === 'warehouses' && (
        <div className="space-y-5">
          {/* Quick Cross-Warehouse Lookup */}
          <section className="bg-white border border-[#DCE6E9] rounded-xl p-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-[#173E48]">
                  Find Stock Across Warehouses
                </h2>
                <p className="text-xs text-[#71858A]">
                  Instant lookup of physical, reserved, available, and in-transit balances across every hub
                </p>
              </div>
              <div className="flex flex-col sm:flex-row sm:flex-nowrap items-stretch sm:items-center gap-2 shrink-0">
                <AyksaSelect
                  value={lookupProduct?.id ?? ''}
                  onChange={(val) => setLookupProductId(val)}
                  placeholder="No products available"
                  ariaLabel="Lookup product across warehouses"
                  className="w-full sm:w-[270px] xl:w-[310px]"
                  menuAlign="right"
                  options={state.products.map((p) => ({
                    value: p.id,
                    label: `${p.sku} — ${p.name}`,
                  }))}
                />
                <button
                  type="button"
                  onClick={() =>
                    navigateTo('stock-operations', {
                      operationsTab: 'transfers',
                      transferProductId: lookupProduct?.id,
                    })
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#064B55] text-white hover:bg-[#0E6670] whitespace-nowrap shrink-0"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  <span>Transfer Stock</span>
                </button>
              </div>
            </div>

            {!lookupProduct || state.warehouses.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#71858A] border border-dashed border-[#DCE6E9] rounded-lg bg-[#F3F8FA]/40">
                Add products and at least one warehouse to look up stock balances across hubs.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {state.warehouses.map((wh) => {
                  const bal = getBalance(state, lookupProduct.id, wh.id);
                  const physical = bal?.physicalQuantity ?? 0;
                  const reserved = bal?.reservedQuantity ?? 0;
                  const available = getAvailableQuantity(bal);
                  const inTransit = bal?.inTransitQuantity ?? 0;
                  return (
                    <div
                      key={wh.id}
                      className="rounded-lg border border-[#DCE6E9] bg-[#F3F8FA]/60 p-3.5 flex flex-col justify-between"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-[#173E48]">
                            {wh.name}
                          </p>
                          <p className="text-xs text-[#71858A]">
                            {wh.code} · {wh.location}
                          </p>
                        </div>
                        <span className="text-base font-bold text-[#064B55] tabular-nums">
                          {formatNumber(available)} avail
                        </span>
                      </div>
                      <div className="mt-2.5 pt-2 border-t border-[#DCE6E9] flex items-center justify-between text-xs text-[#71858A] tabular-nums">
                        <span>Physical: {formatNumber(physical)}</span>
                        <span>Reserved: {formatNumber(reserved)}</span>
                        <span>In Transit: {formatNumber(inTransit)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="bg-white border border-[#DCE6E9] rounded-xl">
            <div className="p-4 border-b border-[#DCE6E9] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 flex-1">
                <div className="relative flex-1 min-w-[200px] max-w-xs">
                  <Search className="h-4 w-4 text-[#71858A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={whSearch}
                    onChange={(e) => setWhSearch(e.target.value)}
                    placeholder="Search products in warehouses..."
                    className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-[#F3F8FA] text-[#173E48] placeholder:text-[#71858A] border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670] focus:ring-2 focus:ring-[#83D4CE]/35 focus:bg-[#F3F8FA]"
                  />
                  {whSearch && (
                    <button
                      type="button"
                      onClick={() => setWhSearch('')}
                      aria-label="Clear warehouse search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#71858A] hover:text-[#064B55]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <AyksaSelect
                  value={whSelectFilter}
                  onChange={(val) => setWhSelectFilter(val)}
                  ariaLabel="Filter warehouse column"
                  className="min-w-[210px]"
                  options={[
                    { value: 'ALL', label: `All Warehouses (${state.warehouses.length})` },
                    ...state.warehouses.map((w) => ({
                      value: w.id,
                      label: `${w.name} (${w.code})`,
                    })),
                  ]}
                />
              </div>
              <p className="text-xs text-[#71858A]">
                Physical units per warehouse · In-transit tracked separately
              </p>
            </div>

            {visibleWarehouses.length === 0 || filteredWhProducts.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#71858A]">
                {state.warehouses.length === 0
                  ? 'No warehouses configured yet. Click "Add Warehouse" to create your first storage hub.'
                  : state.products.length === 0
                    ? 'No products in inventory yet. Add products to view hub-by-hub stock balances.'
                    : 'No products match your search.'}
              </div>
            ) : (
              <div className="max-h-[520px] overflow-auto ayksa-scroll">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10 bg-[#F3F8FA] border-b border-[#DCE6E9] text-xs text-[#71858A]">
                    <tr>
                      <th className="text-left px-4 py-3 font-semibold">Product</th>
                      {visibleWarehouses.map((wh) => (
                        <th key={wh.id} className="text-right px-4 py-3 font-semibold">
                          <span className="block text-[#173E48]">{wh.name}</span>
                          <span className="block font-normal text-[11px]">{wh.code}</span>
                        </th>
                      ))}
                      <th className="text-right px-4 py-3 font-semibold">In Transit</th>
                      <th className="text-right px-4 py-3 font-semibold">Total Physical</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE6E9] tabular-nums">
                    {filteredWhProducts.map((product) => {
                      const rowSum = visibleWarehouses.reduce((acc, wh) => {
                        const bal = getBalance(state, product.id, wh.id);
                        return acc + (bal?.physicalQuantity ?? 0);
                      }, 0);
                      const rowTransit = visibleWarehouses.reduce((acc, wh) => {
                        const bal = getBalance(state, product.id, wh.id);
                        return acc + (bal?.inTransitQuantity ?? 0);
                      }, 0);
                      return (
                        <tr key={product.id} className="hover:bg-[#F3F8FA]/60">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <ProductThumb
                                src={product.imageUrl}
                                alt={product.name}
                              />
                              <div>
                                <p className="font-semibold text-[#173E48]">
                                  {product.name}
                                </p>
                                <p className="text-xs text-[#71858A] font-mono-tabular">
                                  {product.sku}
                                </p>
                              </div>
                            </div>
                          </td>
                          {visibleWarehouses.map((wh) => {
                            const bal = getBalance(state, product.id, wh.id);
                            const phys = bal?.physicalQuantity ?? 0;
                            const avail = getAvailableQuantity(bal);
                            return (
                              <td key={wh.id} className="px-4 py-3 text-right">
                                <span className="font-semibold text-[#173E48]">
                                  {formatNumber(phys)}
                                </span>
                                {bal && bal.reservedQuantity > 0 && (
                                  <span className="block text-[11px] text-[#71858A]">
                                    {formatNumber(avail)} avail
                                  </span>
                                )}
                              </td>
                            );
                          })}
                          <td className="px-4 py-3 text-right text-[#0E6670] font-medium">
                            {formatNumber(rowTransit)}
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-[#064B55]">
                            {formatNumber(rowSum)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB C: MARKETPLACE STOCK */}
      {inventoryTab === 'marketplace' && (
        <div className="space-y-4">
          <section className="bg-white border border-[#DCE6E9] rounded-xl">
            <div className="p-4 border-b border-[#DCE6E9] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMpFilterId('ALL')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      mpFilterId === 'ALL'
                        ? 'bg-[#064B55] text-white border-[#064B55]'
                        : 'bg-white text-[#71858A] border-[#DCE6E9] hover:text-[#173E48]'
                    }`}
                  >
                    All Marketplaces
                  </button>
                  {marketplaceDefs.map((mkt) => (
                    <button
                      key={mkt.id}
                      type="button"
                      onClick={() => setMpFilterId(mkt.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                        mpFilterId === mkt.id
                          ? 'bg-[#064B55] text-white border-[#064B55]'
                          : 'bg-white text-[#71858A] border-[#DCE6E9] hover:text-[#173E48]'
                      }`}
                    >
                      {mkt.channelType === 'Tunez Shop' && (
                        <ShoppingBag className="h-3.5 w-3.5" />
                      )}
                      {mkt.channelType === 'Ayksa Purchase Orders' && (
                        <ClipboardList className="h-3.5 w-3.5" />
                      )}
                      <span>{mkt.name}</span>
                    </button>
                  ))}
                  {hasUnmappedOtherEntries && (
                    <button
                      type="button"
                      onClick={() => setMpFilterId('__UNMAPPED_OTHER__')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                        mpFilterId === '__UNMAPPED_OTHER__'
                          ? 'bg-[#064B55] text-white border-[#064B55]'
                          : 'bg-white text-[#71858A] border-[#DCE6E9] hover:text-[#173E48]'
                      }`}
                    >
                      Other
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setCreateMktModalOpen(true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-dashed border-[#0E6670] text-[#0E6670] hover:bg-[#F3F8FA] transition-colors whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Create Marketplace</span>
                  </button>
                </div>

                {/* Single-line Product Filter Dropdown + Transfer Stock Action */}
                <div className="flex flex-col sm:flex-row sm:flex-nowrap items-stretch sm:items-center gap-2 shrink-0">
                  <AyksaSelect
                    value={mpProductFilter}
                    onChange={(val) => setMpProductFilter(val)}
                    ariaLabel="Filter marketplace stock by product"
                    className="w-full sm:w-[250px] xl:w-[285px]"
                    menuAlign="right"
                    options={[
                      { value: 'ALL', label: 'All Tunez Products' },
                      ...state.products.map((p) => ({
                        value: p.id,
                        label: `${p.sku} — ${p.name}`,
                      })),
                    ]}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      navigateTo('stock-operations', {
                        operationsTab: 'transfers',
                        transferProductId:
                          mpProductFilter !== 'ALL' ? mpProductFilter : undefined,
                      })
                    }
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#064B55] text-white hover:bg-[#0E6670] whitespace-nowrap shrink-0"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    <span>Transfer Stock</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#71858A] pt-1 border-t border-[#DCE6E9]/70">
                <span>
                  Last Marketplace Sync:{' '}
                  <strong className="text-[#173E48]">
                    {state.lastMarketplaceSyncAt
                      ? formatDateTime(state.lastMarketplaceSyncAt)
                      : 'Not imported yet'}
                  </strong>
                </span>
                <span>Separate from company warehouse physical stock</span>
              </div>
            </div>

            {/* Storefront / Integration Summary Header when a specific marketplace is selected */}
            {activeMarketplaceDef && activeStoreStats && (
              <div className="px-5 py-4 bg-[#F3F8FA] border-b border-[#DCE6E9] flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="h-10 w-10 rounded-lg bg-[#064B55] text-[#83D4CE] flex items-center justify-center shrink-0">
                    {activeMarketplaceDef.channelType === 'Tunez Shop' ? (
                      <ShoppingBag className="h-5 w-5" />
                    ) : activeMarketplaceDef.channelType === 'Ayksa Purchase Orders' ? (
                      <ClipboardList className="h-5 w-5" />
                    ) : (
                      <Store className="h-5 w-5" />
                    )}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-[#173E48]">
                        {activeMarketplaceDef.name}
                      </h3>
                      {activeMarketplaceDef.channelType === 'Tunez Shop' && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#E6F6F4] text-[#064B55] border border-[#83D4CE]/60">
                          Official Tunez Online Store
                        </span>
                      )}
                      {activeMarketplaceDef.channelType === 'Ayksa Purchase Orders' && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#E6F6F4] text-[#064B55] border border-[#83D4CE]/60">
                          Ayksa Platform PO Integration
                        </span>
                      )}
                      {activeMarketplaceDef.storeUrl && (
                        <span className="inline-flex items-center gap-1 text-xs text-[#0E6670] font-medium">
                          <Globe className="h-3 w-3" />
                          <span>
                            {activeMarketplaceDef.storeUrl.replace(/^https?:\/\//, '')}
                          </span>
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#71858A] mt-0.5">
                      Fulfilment Hub:{' '}
                      <strong className="text-[#173E48]">
                        {activeMarketplaceDef.fulfilmentHub}
                      </strong>
                      {activeMarketplaceDef.description
                        ? ` · ${activeMarketplaceDef.description}`
                        : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  {activeMarketplaceDef.channelType === 'Ayksa Purchase Orders' ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                      <div className="bg-white border border-[#DCE6E9] rounded-lg px-3 py-2">
                        <p className="text-[11px] text-[#71858A]">Open PO Requests</p>
                        <p className="text-sm font-bold text-[#064B55]">
                          {formatNumber(ayksaPOStats.openCount)}
                        </p>
                      </div>
                      <div className="bg-white border border-[#DCE6E9] rounded-lg px-3 py-2">
                        <p className="text-[11px] text-[#71858A]">Reserved for POs</p>
                        <p className="text-sm font-bold text-[#173E48]">
                          {formatNumber(ayksaPOStats.reservedUnits)}
                        </p>
                      </div>
                      <div className="bg-white border border-[#DCE6E9] rounded-lg px-3 py-2">
                        <p className="text-[11px] text-[#71858A]">Fulfilled Units</p>
                        <p className="text-sm font-bold text-[#173E48]">
                          {formatNumber(ayksaPOStats.fulfilledUnits)}
                        </p>
                      </div>
                      <div className="bg-white border border-[#DCE6E9] rounded-lg px-3 py-2">
                        <p className="text-[11px] text-[#71858A]">Active PO Value</p>
                        <p className="text-sm font-bold text-[#0E6670]">
                          {formatINR(ayksaPOStats.totalOrderValue)}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                      <div className="bg-white border border-[#DCE6E9] rounded-lg px-3 py-2">
                        <p className="text-[11px] text-[#71858A]">Listed SKUs</p>
                        <p className="text-sm font-bold text-[#173E48]">
                          {formatNumber(activeStoreStats.listedSkus)}
                        </p>
                      </div>
                      <div className="bg-white border border-[#DCE6E9] rounded-lg px-3 py-2">
                        <p className="text-[11px] text-[#71858A]">Available to Sell</p>
                        <p className="text-sm font-bold text-[#064B55]">
                          {formatNumber(activeStoreStats.availableUnits)}
                        </p>
                      </div>
                      <div className="bg-white border border-[#DCE6E9] rounded-lg px-3 py-2">
                        <p className="text-[11px] text-[#71858A]">Units Sold</p>
                        <p className="text-sm font-bold text-[#173E48]">
                          {formatNumber(activeStoreStats.soldUnits)}
                        </p>
                      </div>
                      <div className="bg-white border border-[#DCE6E9] rounded-lg px-3 py-2">
                        <p className="text-[11px] text-[#71858A]">Est. Sales Value</p>
                        <p className="text-sm font-bold text-[#0E6670]">
                          {formatINR(activeStoreStats.revenue)}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    {activeMarketplaceDef.channelType === 'Ayksa Purchase Orders' && (
                      <button
                        type="button"
                        onClick={openPoModal}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0] whitespace-nowrap"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Receive Ayksa PO</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openAllocateModal(activeMarketplaceDef)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#064B55] text-white hover:bg-[#0E6670] whitespace-nowrap"
                    >
                      <PackagePlus className="h-3.5 w-3.5" />
                      <span>Allocate from Warehouse</span>
                    </button>
                    {activeMarketplaceDef.channelType !== 'Ayksa Purchase Orders' && (
                      <button
                        type="button"
                        onClick={() => openMarketplaceModal(undefined, activeMarketplaceDef)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0] whitespace-nowrap"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Listing</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Ayksa Platform Purchase Orders Integration Queue */}
            {activeMarketplaceDef?.channelType === 'Ayksa Purchase Orders' && (
              <div className="border-b border-[#DCE6E9]">
                <div className="px-5 py-3.5 bg-white border-b border-[#DCE6E9] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-[#173E48]">
                      Ayksa Platform Purchase Orders — Tunez Product Integration
                    </h4>
                    <p className="text-xs text-[#71858A]">
                      Buyers using the Ayksa platform submit Purchase Orders for Tunez products here. Reserve warehouse stock or dispatch directly to fulfil requests.
                    </p>
                  </div>
                  <span className="text-xs text-[#71858A] tabular-nums shrink-0">
                    {filteredAyksaPOs.length} purchase order(s)
                  </span>
                </div>

                {filteredAyksaPOs.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#71858A]">
                    No Ayksa Purchase Orders match your search. Click &ldquo;Receive Ayksa PO&rdquo; to log a buyer request.
                  </div>
                ) : (
                  <div className="max-h-[420px] overflow-auto ayksa-scroll">
                    <table className="w-full text-sm">
                      <thead className="sticky top-0 z-10 bg-[#F3F8FA] border-b border-[#DCE6E9] text-xs text-[#71858A]">
                        <tr>
                          <th className="text-left px-4 py-2.5 font-semibold">PO #</th>
                          <th className="text-left px-3 py-2.5 font-semibold">Ayksa Buyer</th>
                          <th className="text-left px-3 py-2.5 font-semibold">
                            Requested Tunez Product
                          </th>
                          <th className="text-left px-3 py-2.5 font-semibold">
                            Fulfilment Hub
                          </th>
                          <th className="text-right px-3 py-2.5 font-semibold">Req Qty</th>
                          <th className="text-right px-3 py-2.5 font-semibold">Order Value</th>
                          <th className="text-left px-3 py-2.5 font-semibold">Status</th>
                          <th className="text-right px-4 py-2.5 font-semibold">
                            Integration Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#DCE6E9] tabular-nums">
                        {filteredAyksaPOs.map((po) => {
                          const product = state.products.find((p) => p.id === po.productId);
                          const selectedWhId =
                            poWarehouseOverrides[po.id] || po.warehouseId;
                          const warehouse = state.warehouses.find(
                            (w) => w.id === selectedWhId
                          );
                          const availInHub = getAvailableQuantity(
                            getBalance(state, po.productId, selectedWhId)
                          );
                          const canFulfilQty =
                            po.status === 'Approved & Reserved' ||
                            availInHub >= po.requestedQuantity;

                          return (
                            <tr key={po.id} className="hover:bg-[#F3F8FA]/60">
                              <td className="px-4 py-3 font-mono-tabular text-xs font-semibold text-[#064B55]">
                                {po.poNumber}
                                <span className="block font-sans font-normal text-[11px] text-[#71858A]">
                                  Due {formatDate(po.expectedDeliveryDate)}
                                </span>
                              </td>
                              <td className="px-3 py-3 text-xs">
                                <p className="font-semibold text-[#173E48]">
                                  {po.buyerName}
                                </p>
                                <p className="text-[11px] text-[#71858A]">
                                  {po.buyerCode || 'Ayksa Buyer'}
                                  {po.notes ? ` · ${po.notes}` : ''}
                                </p>
                              </td>
                              <td className="px-3 py-3">
                                <div className="flex items-center gap-2.5">
                                  <ProductThumb
                                    src={product?.imageUrl}
                                    alt={product?.name ?? 'Product'}
                                  />
                                  <div>
                                    <p className="text-xs font-semibold text-[#173E48]">
                                      {product?.name ?? 'Unknown Product'}
                                    </p>
                                    <p className="text-[11px] text-[#71858A] font-mono-tabular">
                                      {product?.sku ?? '—'} ·{' '}
                                      <span
                                        className={
                                          availInHub >= po.requestedQuantity
                                            ? 'text-[#0E6670] font-semibold'
                                            : 'text-amber-700 font-semibold'
                                        }
                                      >
                                        {formatNumber(availInHub)} avail in hub
                                      </span>
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-3 py-3 text-xs">
                                {po.status === 'Requested' ? (
                                  <select
                                    value={selectedWhId}
                                    onChange={(e) =>
                                      setPoWarehouseOverrides((prev) => ({
                                        ...prev,
                                        [po.id]: e.target.value,
                                      }))
                                    }
                                    aria-label={`Select fulfilment warehouse for ${po.poNumber}`}
                                    className="px-2 py-1 text-xs border border-[#DCE6E9] rounded-lg bg-white text-[#173E48]"
                                  >
                                    {state.warehouses.map((w) => (
                                      <option key={w.id} value={w.id}>
                                        {w.name}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <span className="text-[#71858A]">
                                    {warehouse?.name ?? '—'}
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-3 text-right font-bold text-[#064B55]">
                                {formatNumber(po.requestedQuantity)}
                              </td>
                              <td className="px-3 py-3 text-right font-medium text-[#173E48]">
                                {formatINR(po.requestedQuantity * po.unitPrice)}
                              </td>
                              <td className="px-3 py-3 whitespace-nowrap">
                                <StatusIndicator status={po.status} />
                              </td>
                              <td className="px-4 py-3 text-right whitespace-nowrap">
                                {po.status === 'Requested' && (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={!canFulfilQty}
                                      onClick={() => reserveAyksaPO(po.id, selectedWhId)}
                                      className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-[#064B55] text-white hover:bg-[#0E6670] disabled:opacity-40 disabled:cursor-not-allowed"
                                    >
                                      Accept & Reserve
                                    </button>
                                    <button
                                      type="button"
                                      disabled={!canFulfilQty}
                                      onClick={() => fulfilAyksaPO(po.id, selectedWhId)}
                                      className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0] disabled:opacity-40 disabled:cursor-not-allowed"
                                    >
                                      Dispatch
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => cancelAyksaPO(po.id)}
                                      className="px-2 py-1 text-xs font-medium rounded-lg border border-red-200 text-red-700 hover:bg-red-50"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                )}
                                {po.status === 'Approved & Reserved' && (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => fulfilAyksaPO(po.id, selectedWhId)}
                                      className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0]"
                                    >
                                      Dispatch PO
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => cancelAyksaPO(po.id)}
                                      className="px-2 py-1 text-xs font-medium rounded-lg border border-red-200 text-red-700 hover:bg-red-50"
                                    >
                                      Release
                                    </button>
                                  </div>
                                )}
                                {po.status === 'Dispatched' && (
                                  <span className="text-xs text-[#71858A]">
                                    Fulfilled & Synced
                                  </span>
                                )}
                                {po.status === 'Cancelled' && (
                                  <span className="text-xs text-[#71858A]">Cancelled</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {filteredMarketplace.length === 0 ? (
              <div className="p-10 text-center">
                <Store className="h-8 w-8 text-[#0E6670] mx-auto mb-2" />
                <p className="text-sm font-medium text-[#173E48]">
                  {activeMarketplaceDef
                    ? `No products listed in ${activeMarketplaceDef.name} yet`
                    : 'No marketplace stock entries'}
                </p>
                <p className="text-xs text-[#71858A] mt-1">
                  {activeMarketplaceDef
                    ? `Allocate stock from a Tunez warehouse or add product listings to start selling on ${activeMarketplaceDef.name}.`
                    : 'Import a marketplace Excel report, allocate warehouse stock, or create a store listing.'}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => openAllocateModal(activeMarketplaceDef)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#064B55] text-white hover:bg-[#0E6670]"
                  >
                    <PackagePlus className="h-3.5 w-3.5" />
                    <span>Allocate from Warehouse</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openMarketplaceModal(undefined, activeMarketplaceDef)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Product Listing</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="max-h-[520px] overflow-auto ayksa-scroll">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10 bg-[#F3F8FA] border-b border-[#DCE6E9] text-xs text-[#71858A]">
                    <tr>
                      <th className="text-left px-4 py-3 font-semibold">Product</th>
                      <th className="text-left px-3 py-3 font-semibold">Marketplace</th>
                      <th className="text-left px-3 py-3 font-semibold">
                        Marketplace Warehouse
                      </th>
                      <th className="text-right px-3 py-3 font-semibold">Sent</th>
                      <th className="text-right px-3 py-3 font-semibold">Sold</th>
                      <th className="text-right px-3 py-3 font-semibold">Returned</th>
                      <th className="text-right px-3 py-3 font-semibold">Remaining</th>
                      <th className="text-right px-3 py-3 font-semibold">Reported</th>
                      <th className="text-left px-3 py-3 font-semibold">
                        Reconciliation Status
                      </th>
                      <th className="text-left px-3 py-3 font-semibold">Last Updated</th>
                      <th className="text-right px-4 py-3 font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE6E9] tabular-nums">
                    {filteredMarketplace.map((entry) => {
                      const product = state.products.find((p) => p.id === entry.productId);
                      const remaining = getMarketplaceRemaining(entry);
                      return (
                        <tr key={entry.id} className="hover:bg-[#F3F8FA]/60">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <ProductThumb
                                src={product?.imageUrl}
                                alt={product?.name ?? 'Product'}
                              />
                              <div>
                                <p className="font-semibold text-[#173E48]">
                                  {product?.name ?? 'Unknown Product'}
                                </p>
                                <p className="text-xs text-[#71858A] font-mono-tabular">
                                  {product?.sku ?? '—'}
                                  {product ? ` · ${formatINR(product.sellingPrice)}` : ''}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-sm font-medium text-[#173E48]">
                            {entry.marketplace === 'Other' && entry.channelLabel
                              ? entry.channelLabel
                              : entry.marketplace}
                            {entry.notes && (
                              <span className="block text-xs font-normal text-[#71858A] max-w-[180px] truncate">
                                {entry.notes}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-xs text-[#71858A]">
                            {entry.marketplaceWarehouse || '—'}
                          </td>
                          <td className="px-3 py-3 text-right">
                            {formatNumber(entry.sentQuantity)}
                          </td>
                          <td className="px-3 py-3 text-right">
                            {formatNumber(entry.soldQuantity)}
                          </td>
                          <td className="px-3 py-3 text-right text-amber-700">
                            {formatNumber(entry.returnedQuantity)}
                          </td>
                          <td className="px-3 py-3 text-right font-bold text-[#064B55]">
                            {formatNumber(remaining)}
                          </td>
                          <td className="px-3 py-3 text-right font-medium text-[#173E48]">
                            {entry.marketplaceReportedQty !== undefined
                              ? formatNumber(entry.marketplaceReportedQty)
                              : '—'}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <StatusIndicator
                              status={entry.reconciliationStatus ?? 'Pending Review'}
                            />
                          </td>
                          <td className="px-3 py-3 text-xs text-[#71858A] whitespace-nowrap">
                            {formatDate(entry.updatedAt)}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={remaining <= 0}
                                onClick={() => {
                                  setSaleModalEntry(entry);
                                  setSaleQty('1');
                                  setSaleNotes('');
                                }}
                                className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0] disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                Sell
                              </button>
                              <button
                                type="button"
                                onClick={() => openMarketplaceModal(entry)}
                                className="px-2.5 py-1 text-xs font-medium rounded-lg border border-[#DCE6E9] text-[#0E6670] hover:bg-[#F3F8FA]"
                              >
                                Update
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Product Modal, Import/Export Modals & Detail Drawer */}
      <ProductFormModal
        open={productModalOpen}
        editingProduct={editingProduct}
        onClose={() => setProductModalOpen(false)}
        onSave={saveProduct}
      />

      <ProductImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
      />

      <ProductExportModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        allSummaries={productSummaries}
        selectedProductIds={selectedProductIds}
      />

      <ProductDetailDrawer
        product={viewingProduct}
        onClose={() => setViewingProduct(null)}
        onEdit={(p) => {
          setViewingProduct(null);
          setEditingProduct(p);
          setProductModalOpen(true);
        }}
      />

      {/* Add Warehouse Modal */}
      {whModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#064B55]/35 backdrop-blur-[1px] p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-white border border-[#DCE6E9] rounded-xl shadow-lg max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#DCE6E9] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-[#0E6670]" />
                <h3 className="text-base font-semibold text-[#173E48]">Add Warehouse</h3>
              </div>
              <button
                type="button"
                onClick={() => setWhModalOpen(false)}
                className="p-1.5 rounded-lg text-[#71858A] hover:bg-[#F3F8FA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateWarehouseSubmit} className="p-5 space-y-4 flex-1 min-h-0 overflow-y-auto ayksa-scroll">
              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Warehouse Name *
                </label>
                <input
                  type="text"
                  required
                  value={whName}
                  onChange={(e) => setWhName(e.target.value)}
                  placeholder="e.g., Tunez Mumbai Hub"
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Warehouse Code *
                </label>
                <input
                  type="text"
                  required
                  value={whCode}
                  onChange={(e) => setWhCode(e.target.value.toUpperCase())}
                  placeholder="e.g., WH-MUM-03"
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Location / City *
                </label>
                <input
                  type="text"
                  required
                  value={whLocation}
                  onChange={(e) => setWhLocation(e.target.value)}
                  placeholder="e.g., Mumbai, Maharashtra"
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setWhModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium border border-[#DCE6E9] rounded-lg hover:bg-[#F3F8FA]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0]"
                >
                  Create Warehouse
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Marketplace Stock Entry Modal */}
      {mpModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#064B55]/35 backdrop-blur-[1px] p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-white border border-[#DCE6E9] rounded-xl shadow-lg max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#DCE6E9] flex items-center justify-between shrink-0">
              <h3 className="text-base font-semibold text-[#173E48]">
                {mpEditingId ? 'Update Marketplace Stock' : 'New Marketplace Listing'}
              </h3>
              <button
                type="button"
                onClick={() => setMpModalOpen(false)}
                className="p-1.5 rounded-lg text-[#71858A] hover:bg-[#F3F8FA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleMarketplaceSubmit} className="p-5 space-y-3.5 flex-1 min-h-0 overflow-y-auto ayksa-scroll">
              {state.products.length === 0 && !mpEditingId && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  Add at least one product in Product Inventory before creating a marketplace listing.
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Product *
                </label>
                <select
                  required
                  value={mpProductId}
                  onChange={(e) => setMpProductId(e.target.value)}
                  disabled={Boolean(mpEditingId)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg bg-white disabled:bg-[#F3F8FA]"
                >
                  {state.products.length === 0 ? (
                    <option value="">No products available</option>
                  ) : (
                    state.products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.sku} — {p.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#173E48] mb-1">
                    Marketplace *
                  </label>
                  <select
                    value={
                      mpChannel === 'Other' && mpChannelLabel
                        ? marketplaceDefs.find(
                            (m) =>
                              m.channelType === 'Other' &&
                              m.name.toLowerCase() === mpChannelLabel.toLowerCase()
                          )?.id ?? 'Other'
                        : marketplaceDefs.find((m) => m.channelType === mpChannel)?.id ??
                          mpChannel
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'Other') {
                        setMpChannel('Other');
                        return;
                      }
                      const def = marketplaceDefs.find((m) => m.id === val);
                      if (def) {
                        setMpChannel(def.channelType);
                        setMpChannelLabel(
                          def.channelType === 'Other'
                            ? def.name
                            : def.channelType === 'Tunez Shop'
                              ? 'Tunez Shop'
                              : def.channelType === 'Ayksa Purchase Orders'
                                ? 'Ayksa - Purchase Orders'
                                : ''
                        );
                        setMpWarehouse(def.fulfilmentHub);
                      }
                    }}
                    disabled={Boolean(mpEditingId)}
                    className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg bg-white disabled:bg-[#F3F8FA]"
                  >
                    {marketplaceDefs.map((mkt) => (
                      <option key={mkt.id} value={mkt.id}>
                        {mkt.name}
                      </option>
                    ))}
                    <option value="Other">Other Custom Channel</option>
                  </select>
                </div>
                {mpChannel === 'Other' ? (
                  <div>
                    <label className="block text-xs font-medium text-[#173E48] mb-1">
                      Store / Channel Name
                    </label>
                    <input
                      type="text"
                      value={mpChannelLabel}
                      onChange={(e) => setMpChannelLabel(e.target.value)}
                      placeholder="e.g., Blinkit / Nykaa"
                      className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-[#173E48] mb-1">
                      Fulfilment Hub
                    </label>
                    <input
                      type="text"
                      value={mpWarehouse}
                      onChange={(e) => setMpWarehouse(e.target.value)}
                      placeholder="e.g., Tunez D2C Online Fulfilment"
                      className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg"
                    />
                  </div>
                )}
              </div>
              {mpChannel === 'Other' && (
                <div>
                  <label className="block text-xs font-medium text-[#173E48] mb-1">
                    Marketplace Warehouse
                  </label>
                  <input
                    type="text"
                    value={mpWarehouse}
                    onChange={(e) => setMpWarehouse(e.target.value)}
                    placeholder="e.g., Store Fulfilment Hub"
                    className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg"
                  />
                </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#173E48] mb-1">
                    Sent Qty
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={mpSent}
                    onChange={(e) => setMpSent(e.target.value)}
                    className="w-full px-3 py-2 text-sm tabular-nums border border-[#DCE6E9] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#173E48] mb-1">
                    Sold Qty
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={mpSold}
                    onChange={(e) => setMpSold(e.target.value)}
                    className="w-full px-3 py-2 text-sm tabular-nums border border-[#DCE6E9] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#173E48] mb-1">
                    Returned
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={mpReturned}
                    onChange={(e) => setMpReturned(e.target.value)}
                    className="w-full px-3 py-2 text-sm tabular-nums border border-[#DCE6E9] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#173E48] mb-1">
                    Reported
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={mpReportedQty}
                    onChange={(e) => setMpReportedQty(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-2 text-sm tabular-nums border border-[#DCE6E9] rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  value={mpNotes}
                  onChange={(e) => setMpNotes(e.target.value)}
                  placeholder="Optional reference note"
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMpModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium border border-[#DCE6E9] rounded-lg hover:bg-[#F3F8FA]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!mpProductId}
                  className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0] disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Save Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Custom Marketplace Modal */}
      {createMktModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#064B55]/35 backdrop-blur-[1px] p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-white border border-[#DCE6E9] rounded-xl shadow-lg max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#DCE6E9] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Store className="h-4 w-4 text-[#0E6670]" />
                <h3 className="text-base font-semibold text-[#173E48]">
                  Create Marketplace / Online Store
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCreateMktModalOpen(false)}
                className="p-1.5 rounded-lg text-[#71858A] hover:bg-[#F3F8FA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateMarketplaceSubmit} className="p-5 space-y-4 flex-1 min-h-0 overflow-y-auto ayksa-scroll">
              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Marketplace / Store Name *
                </label>
                <input
                  type="text"
                  required
                  value={newMktName}
                  onChange={(e) => setNewMktName(e.target.value)}
                  placeholder="e.g., Tunez Wholesale Store or Blinkit"
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Store URL
                </label>
                <input
                  type="text"
                  value={newMktUrl}
                  onChange={(e) => setNewMktUrl(e.target.value)}
                  placeholder="e.g., https://wholesale.tunez.in"
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Default Fulfilment Hub *
                </label>
                <input
                  type="text"
                  required
                  value={newMktHub}
                  onChange={(e) => setNewMktHub(e.target.value)}
                  placeholder="e.g., Tunez B2B Fulfilment Desk"
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Description
                </label>
                <input
                  type="text"
                  value={newMktDesc}
                  onChange={(e) => setNewMktDesc(e.target.value)}
                  placeholder="Optional storefront channel description"
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreateMktModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium border border-[#DCE6E9] rounded-lg hover:bg-[#F3F8FA]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0]"
                >
                  Create Marketplace
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Allocate Warehouse Stock to Marketplace Modal */}
      {allocModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#064B55]/35 backdrop-blur-[1px] p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-white border border-[#DCE6E9] rounded-xl shadow-lg max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#DCE6E9] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <PackagePlus className="h-4 w-4 text-[#0E6670]" />
                <h3 className="text-base font-semibold text-[#173E48]">
                  Allocate Warehouse Stock to Store
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAllocModalOpen(false)}
                className="p-1.5 rounded-lg text-[#71858A] hover:bg-[#F3F8FA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAllocateSubmit} className="p-5 space-y-3.5 flex-1 min-h-0 overflow-y-auto ayksa-scroll">
              {(marketplaceDefs.length === 0 || state.warehouses.length === 0 || state.products.length === 0) && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  Ensure you have created at least one marketplace, warehouse, and product before allocating stock.
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Target Marketplace / Store *
                </label>
                <select
                  value={allocMarketplaceId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setAllocMarketplaceId(nextId);
                    const def = marketplaceDefs.find((m) => m.id === nextId);
                    if (def) setAllocHub(def.fulfilmentHub);
                  }}
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg bg-white"
                >
                  {marketplaceDefs.length === 0 ? (
                    <option value="">No marketplaces created yet</option>
                  ) : (
                    marketplaceDefs.map((mkt) => (
                      <option key={mkt.id} value={mkt.id}>
                        {mkt.name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Source Warehouse *
                </label>
                <select
                  value={allocWarehouseId}
                  onChange={(e) => setAllocWarehouseId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg bg-white"
                >
                  {state.warehouses.length === 0 ? (
                    <option value="">No warehouses available</option>
                  ) : (
                    state.warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.code})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Product *
                </label>
                <select
                  value={allocProductId}
                  onChange={(e) => setAllocProductId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg bg-white"
                >
                  {state.products.length === 0 ? (
                    <option value="">No products available</option>
                  ) : (
                    state.products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.sku} — {p.name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#173E48] mb-1">
                    Qty to Allocate *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={allocQty}
                    onChange={(e) => setAllocQty(e.target.value)}
                    className={`w-full px-3 py-2 text-sm tabular-nums border rounded-lg focus:outline-none ${
                      Number(allocQty) > allocAvailableInWh
                        ? 'border-red-500 bg-red-50 text-red-700'
                        : 'border-[#DCE6E9] focus:border-[#0E6670]'
                    }`}
                  />
                  <p className="text-[11px] text-[#71858A] mt-1 tabular-nums">
                    Available in hub: <strong className="text-[#064B55]">{formatNumber(allocAvailableInWh)}</strong>
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#173E48] mb-1">
                    Store Fulfilment Hub
                  </label>
                  <input
                    type="text"
                    value={allocHub}
                    onChange={(e) => setAllocHub(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Allocation Notes
                </label>
                <input
                  type="text"
                  value={allocNotes}
                  onChange={(e) => setAllocNotes(e.target.value)}
                  placeholder="e.g., Replenishment batch for Tunez online store"
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAllocModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium border border-[#DCE6E9] rounded-lg hover:bg-[#F3F8FA]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!selectedAllocMarketplace || !allocWarehouseId || !allocProductId}
                  className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#064B55] text-white hover:bg-[#0E6670] disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Allocate Stock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Marketplace Sale Modal */}
      {saleModalEntry && (() => {
        const saleProd = state.products.find((p) => p.id === saleModalEntry.productId);
        const maxSell = getMarketplaceRemaining(saleModalEntry);
        const channelName =
          saleModalEntry.marketplace === 'Other' && saleModalEntry.channelLabel
            ? saleModalEntry.channelLabel
            : saleModalEntry.marketplace;
        const saleQtyNum = Number(saleQty) || 0;
        const estSaleTotal = saleQtyNum * (saleProd?.sellingPrice ?? 0);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#064B55]/35 backdrop-blur-[1px] p-4">
            <div
              role="dialog"
              aria-modal="true"
              className="w-full max-w-md bg-white border border-[#DCE6E9] rounded-xl shadow-lg max-h-[90dvh] flex flex-col overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-[#DCE6E9] flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="h-4 w-4 text-[#0E6670]" />
                  <h3 className="text-base font-semibold text-[#173E48]">
                    Record Sale — {channelName}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSaleModalEntry(null)}
                  className="p-1.5 rounded-lg text-[#71858A] hover:bg-[#F3F8FA]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <form onSubmit={handleSaleSubmit} className="p-5 space-y-4 flex-1 min-h-0 overflow-y-auto ayksa-scroll">
                <div className="bg-[#F3F8FA] border border-[#DCE6E9] rounded-lg p-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#173E48]">
                      {saleProd?.name ?? 'Product'}
                    </p>
                    <p className="text-xs text-[#71858A] font-mono-tabular">
                      {saleProd?.sku} · Unit Price: {formatINR(saleProd?.sellingPrice ?? 0)}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="text-[11px] text-[#71858A]">Store Available</p>
                    <p className="text-sm font-bold text-[#064B55]">
                      {formatNumber(maxSell)} units
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#173E48] mb-1">
                      Quantity Sold *
                    </label>
                    <input
                      type="number"
                      min="1"
                      max={maxSell}
                      required
                      value={saleQty}
                      onChange={(e) => setSaleQty(e.target.value)}
                      className="w-full px-3 py-2 text-sm tabular-nums border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#173E48] mb-1">
                      Order Value
                    </label>
                    <div className="px-3 py-2 text-sm font-bold text-[#0E6670] bg-[#F3F8FA] border border-[#DCE6E9] rounded-lg tabular-nums">
                      {formatINR(estSaleTotal)}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#173E48] mb-1">
                    Order Ref / Customer Note
                  </label>
                  <input
                    type="text"
                    value={saleNotes}
                    onChange={(e) => setSaleNotes(e.target.value)}
                    placeholder="e.g., TZ-WEB-4410 · Direct online order"
                    className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                  />
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSaleModalEntry(null)}
                    className="px-4 py-2 text-sm font-medium border border-[#DCE6E9] rounded-lg hover:bg-[#F3F8FA]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0]"
                  >
                    Confirm Sale
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
      {/* Receive Ayksa Purchase Order Modal */}
      {poModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#064B55]/35 backdrop-blur-[1px] p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-white border border-[#DCE6E9] rounded-xl shadow-lg max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#DCE6E9] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-[#0E6670]" />
                <h3 className="text-base font-semibold text-[#173E48]">
                  Receive Ayksa Purchase Order
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPoModalOpen(false)}
                className="p-1.5 rounded-lg text-[#71858A] hover:bg-[#F3F8FA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreatePoSubmit} className="p-5 space-y-3.5 flex-1 min-h-0 overflow-y-auto ayksa-scroll">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#173E48] mb-1">
                    Ayksa Buyer / Distributor *
                  </label>
                  <input
                    type="text"
                    required
                    value={poBuyerName}
                    onChange={(e) => setPoBuyerName(e.target.value)}
                    placeholder="e.g., Croma Retail"
                    className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#173E48] mb-1">
                    Buyer Code
                  </label>
                  <input
                    type="text"
                    value={poBuyerCode}
                    onChange={(e) => setPoBuyerCode(e.target.value.toUpperCase())}
                    placeholder="e.g., AYK-BUY-301"
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#173E48] mb-1">
                    PO Number (Optional)
                  </label>
                  <input
                    type="text"
                    value={poNumberInput}
                    onChange={(e) => setPoNumberInput(e.target.value.toUpperCase())}
                    placeholder="Auto: AYK-PO-..."
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#173E48] mb-1">
                    Expected Delivery *
                  </label>
                  <input
                    type="date"
                    required
                    value={poExpectedDate}
                    onChange={(e) => setPoExpectedDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Requested Tunez Product *
                </label>
                <select
                  value={poProductId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setPoProductId(nextId);
                    const p = state.products.find((x) => x.id === nextId);
                    if (p) setPoUnitPrice(String(p.sellingPrice));
                  }}
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg bg-white"
                >
                  {state.products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Tunez Fulfilment Warehouse *
                </label>
                <select
                  value={poWarehouseId}
                  onChange={(e) => setPoWarehouseId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg bg-white"
                >
                  {state.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.code})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-[#71858A] mt-1 tabular-nums">
                  Available in selected warehouse:{' '}
                  <strong className="text-[#064B55]">{formatNumber(poAvailableInWh)} units</strong>
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#173E48] mb-1">
                    Requested Qty *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={poQty}
                    onChange={(e) => setPoQty(e.target.value)}
                    className="w-full px-3 py-2 text-sm tabular-nums border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#173E48] mb-1">
                    Unit Price (INR)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={poUnitPrice}
                    onChange={(e) => setPoUnitPrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm tabular-nums border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  PO Notes
                </label>
                <input
                  type="text"
                  value={poNotes}
                  onChange={(e) => setPoNotes(e.target.value)}
                  placeholder="Optional buyer instructions or delivery terms"
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPoModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium border border-[#DCE6E9] rounded-lg hover:bg-[#F3F8FA]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!poProductId || !poWarehouseId}
                  className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0] disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Log PO Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
