import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  FileText,
  Info,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { AyksaSelect } from '../components/ui/AyksaSelect';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { useInventory } from '../context/InventoryContext';
import { exportRowsToExcel } from '../services/marketplaceSyncService';
import {
  getAvailableQuantity,
  getBalance,
  getMarketplaceRemaining,
  getProductStockSummary,
} from '../services/stockEngine';
import {
  DiscrepancyClassification,
  InvestigationStatus,
  MovementReportsTabId,
  MovementType,
  StockMovement,
} from '../types/inventory';
import {
  exportToCSV,
  formatDate,
  formatDateTime,
  formatINR,
  formatNumber,
  toInputDate,
} from '../utils/formatters';

const MOVEMENT_TYPES: MovementType[] = [
  'Stock Inward',
  'Dispatch',
  'Transfer Out',
  'Transfer In',
  'Adjustment Increase',
  'Adjustment Decrease',
  'Marketplace Allocation',
  'Marketplace Sale',
  'Marketplace Return',
  'Reservation',
  'Reservation Release',
  'Reversal',
];

type ReportId =
  | 'current'
  | 'warehouse'
  | 'low-stock'
  | 'movement'
  | 'valuation'
  | 'marketplace'
  | 'reconciliation';

const REPORT_DEFINITIONS: Array<{
  id: ReportId;
  title: string;
  description: string;
}> = [
  {
    id: 'current',
    title: 'Current Stock Report',
    description: 'Physical, reserved, available stock and status per SKU.',
  },
  {
    id: 'warehouse',
    title: 'Warehouse Stock Report',
    description: 'Detailed balance breakdown by product and warehouse location.',
  },
  {
    id: 'low-stock',
    title: 'Low Stock Report',
    description: 'Products at or below minimum reorder thresholds.',
  },
  {
    id: 'movement',
    title: 'Stock Movement Report',
    description: 'Inward vs outward ledger summary filtered by date and hub.',
  },
  {
    id: 'valuation',
    title: 'Stock Valuation Report',
    description: 'Inventory asset valuation at moving weighted average cost.',
  },
  {
    id: 'marketplace',
    title: 'Marketplace Stock Report',
    description: 'Flipkart, Amazon, and external channel allocations, sales, and status.',
  },
  {
    id: 'reconciliation',
    title: 'Reconciliation Discrepancy Report',
    description: 'Three-way variances across Ayksa, physical count, and marketplace.',
  },
];

interface ReconciliationDraftEntry {
  physicalQty: string;
  marketplaceReportedQty: string;
  notes: string;
}

export function MovementReportsPage() {
  const {
    state,
    reportsTab,
    setReportsTab,
    globalSearch,
    setGlobalSearch,
    pendingReportId,
    clearPendingReportId,
    navigateTo,
    createReconciliation,
    updateDiscrepancy,
    requestDiscrepancyAdjustment,
    closeReconciliation,
    logImportBatch,
    pushToast,
  } = useInventory();

  // Tab A: Movements state
  const [movWarehouse, setMovWarehouse] = useState('ALL');
  const [movType, setMovType] = useState<'ALL' | MovementType>('ALL');
  const [movDateFrom, setMovDateFrom] = useState('');
  const [movDateTo, setMovDateTo] = useState('');
  const [movPage, setMovPage] = useState(1);
  const movPageSize = 10;
  const [selectedMovement, setSelectedMovement] = useState<StockMovement | null>(null);

  // Tab B: Three-Way Reconciliation state
  const [recWarehouseId, setRecWarehouseId] = useState(state.warehouses[0]?.id ?? '');
  const [recDate, setRecDate] = useState(toInputDate());
  const [recSourceType, setRecSourceType] = useState<
    'Manual Count' | 'Physical Excel' | 'Flipkart Excel' | 'Three-Way'
  >('Three-Way');
  const [recNotes, setRecNotes] = useState('');
  const [recDrafts, setRecDrafts] = useState<Record<string, ReconciliationDraftEntry>>({});
  const [discFilter, setDiscFilter] = useState<'UNRESOLVED' | 'ALL'>('UNRESOLVED');

  useEffect(() => {
    if ((!recWarehouseId || !state.warehouses.some((w) => w.id === recWarehouseId)) && state.warehouses.length > 0) {
      setRecWarehouseId(state.warehouses[0].id);
    }
  }, [recWarehouseId, state.warehouses]);

  // Pre-populate draft counts when warehouse or product catalog changes
  useEffect(() => {
    setRecDrafts((prev) => {
      const next: Record<string, ReconciliationDraftEntry> = {};
      for (const p of state.products) {
        if (prev[p.id]) {
          next[p.id] = prev[p.id];
          continue;
        }
        const bal = getBalance(state, p.id, recWarehouseId);
        const sysQty = bal?.physicalQuantity ?? 0;
        const mktEntries = state.marketplaceStocks.filter((m) => m.productId === p.id);
        const mktReported = mktEntries.reduce(
          (acc, m) => acc + (m.marketplaceReportedQty ?? getMarketplaceRemaining(m)),
          0
        );
        next[p.id] = {
          physicalQty: String(sysQty),
          marketplaceReportedQty: mktEntries.length > 0 ? String(mktReported) : '',
          notes: '',
        };
      }
      return next;
    });
  }, [recWarehouseId, state.products, state.stockBalances, state.marketplaceStocks]);

  const resetRecDraftsToSystem = (targetWhId: string) => {
    const next: Record<string, ReconciliationDraftEntry> = {};
    for (const p of state.products) {
      const bal = getBalance(state, p.id, targetWhId);
      const sysQty = bal?.physicalQuantity ?? 0;
      const mktEntries = state.marketplaceStocks.filter((m) => m.productId === p.id);
      const mktReported = mktEntries.reduce(
        (acc, m) => acc + (m.marketplaceReportedQty ?? getMarketplaceRemaining(m)),
        0
      );
      next[p.id] = {
        physicalQty: String(sysQty),
        marketplaceReportedQty: mktEntries.length > 0 ? String(mktReported) : '',
        notes: '',
      };
    }
    setRecDrafts(next);
  };

  // Tab C: Reports state
  const [activeReport, setActiveReport] = useState<ReportId>('current');
  const [repProductId, setRepProductId] = useState('ALL');
  const [repWarehouseId, setRepWarehouseId] = useState('ALL');
  const [repDateFrom, setRepDateFrom] = useState('');
  const [repDateTo, setRepDateTo] = useState('');

  useEffect(() => {
    if (pendingReportId) {
      setActiveReport(pendingReportId as ReportId);
      clearPendingReportId();
    }
  }, [pendingReportId, clearPendingReportId]);

  const filteredMovements = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return [...state.movements]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .filter((m) => {
        if (movWarehouse !== 'ALL' && m.warehouseId !== movWarehouse) return false;
        if (movType !== 'ALL' && m.movementType !== movType) return false;
        if (movDateFrom && m.date.slice(0, 10) < movDateFrom) return false;
        if (movDateTo && m.date.slice(0, 10) > movDateTo) return false;
        if (q) {
          const hay =
            `${m.productName} ${m.sku} ${m.variant ?? ''} ${m.batchNumber ?? ''} ${m.referenceNumber} ${m.createdBy} ${m.warehouseName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [state.movements, movWarehouse, movType, movDateFrom, movDateTo, globalSearch]);

  const movTotalPages = Math.max(1, Math.ceil(filteredMovements.length / movPageSize));
  const paginatedMovements = useMemo(() => {
    const safePage = Math.min(movPage, movTotalPages);
    const start = (safePage - 1) * movPageSize;
    return filteredMovements.slice(start, start + movPageSize);
  }, [filteredMovements, movPage, movTotalPages]);

  const handleExportMovementsCSV = () => {
    exportToCSV(
      'ayksa-stock-movements',
      [
        'Date',
        'Product',
        'SKU',
        'Variant',
        'Batch Number',
        'Warehouse',
        'Movement Type',
        'Quantity In',
        'Quantity Out',
        'Balance After',
        'Reference Number',
        'Created By',
        'Approved By',
        'Notes',
      ],
      filteredMovements.map((m) => [
        formatDateTime(m.date),
        m.productName,
        m.sku,
        m.variant ?? '',
        m.batchNumber ?? '',
        m.warehouseName,
        m.movementType,
        m.quantityIn,
        m.quantityOut,
        m.balanceAfter,
        m.referenceNumber,
        m.createdBy,
        m.approvedBy ?? '',
        m.notes ?? '',
      ])
    );
  };

  const handleExportMovementsExcel = () => {
    exportRowsToExcel(
      'ayksa-stock-movements',
      'Stock_Movements',
      filteredMovements.map((m) => ({
        Date: formatDateTime(m.date),
        Product: m.productName,
        SKU: m.sku,
        Variant: m.variant ?? '',
        BatchNumber: m.batchNumber ?? '',
        Warehouse: m.warehouseName,
        MovementType: m.movementType,
        QuantityIn: m.quantityIn,
        QuantityOut: m.quantityOut,
        BalanceAfter: m.balanceAfter,
        ReferenceNumber: m.referenceNumber,
        CreatedBy: m.createdBy,
        ApprovedBy: m.approvedBy ?? '',
        Notes: m.notes ?? '',
      }))
    );
    pushToast({
      type: 'success',
      title: 'Stock Movements Exported',
      message: `Exported ${filteredMovements.length} ledger rows to Excel.`,
    });
  };

  // ---------------- Reconciliation Helpers ----------------
  const handleDownloadPhysicalTemplate = () => {
    const rows = state.products.map((p) => {
      const bal = getBalance(state, p.id, recWarehouseId);
      return {
        SKU: p.sku,
        ProductName: p.name,
        PhysicalQuantity: bal?.physicalQuantity ?? 0,
        Notes: '',
      };
    });
    exportRowsToExcel('ayksa-physical-stock-count-template', 'Physical_Count', rows);
    pushToast({
      type: 'info',
      title: 'Physical Count Template Downloaded',
      message: 'Enter counted physical quantities per SKU and upload back.',
    });
  };

  const handleDownloadFlipkartRecTemplate = () => {
    const rows = state.products.map((p) => {
      const mktQty = state.marketplaceStocks
        .filter((m) => m.productId === p.id)
        .reduce((acc, m) => acc + getMarketplaceRemaining(m), 0);
      return {
        SKU: p.sku,
        ProductName: p.name,
        ReportedStock: mktQty,
        Notes: '',
      };
    });
    exportRowsToExcel('ayksa-flipkart-stock-reconciliation-template', 'Flipkart_Stock', rows);
    pushToast({
      type: 'info',
      title: 'Flipkart Stock Template Downloaded',
      message: 'Enter marketplace-reported quantities per SKU and upload back.',
    });
  };

  const handleUploadPhysicalCountExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target?.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: 'array' });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
          defval: '',
        });

        let matched = 0;
        let rejected = 0;
        setRecDrafts((prev) => {
          const next = { ...prev };
          for (const row of raw) {
            const sku = String(row.SKU ?? row.sku ?? '').trim().toUpperCase();
            const qtyRaw =
              row.PhysicalQuantity ?? row['Physical Qty'] ?? row.Count ?? row.Quantity;
            const qty = Number(qtyRaw);
            const prod = state.products.find((p) => p.sku.toUpperCase() === sku);
            if (!prod || !Number.isFinite(qty) || qty < 0) {
              rejected += 1;
              continue;
            }
            const cur = next[prod.id] ?? {
              physicalQty: '0',
              marketplaceReportedQty: '',
              notes: '',
            };
            next[prod.id] = {
              ...cur,
              physicalQty: String(qty),
              notes: String(row.Notes ?? row.notes ?? cur.notes ?? '').trim(),
            };
            matched += 1;
          }
          return next;
        });

        setRecSourceType('Physical Excel');
        logImportBatch({
          importType: 'Physical Stock Count',
          fileName: file.name,
          totalRows: raw.length,
          createdCount: 0,
          updatedCount: matched,
          skippedCount: 0,
          rejectedCount: rejected,
          notes: `Loaded ${matched} physical counts for reconciliation`,
        });
        pushToast({
          type: 'success',
          title: 'Physical Count Sheet Loaded',
          message: `Updated ${matched} SKUs in the reconciliation table (${rejected} skipped). Review variances and save session.`,
        });
      } catch {
        pushToast({
          type: 'error',
          title: 'Upload Failed',
          message: 'Could not read the physical stock count file.',
        });
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const handleUploadFlipkartRecExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target?.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: 'array' });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
          defval: '',
        });

        let matched = 0;
        setRecDrafts((prev) => {
          const next = { ...prev };
          for (const row of raw) {
            const sku = String(row.SKU ?? row.sku ?? '').trim().toUpperCase();
            const qtyRaw =
              row.ReportedStock ??
              row['Reported Stock'] ??
              row['Marketplace Stock'] ??
              row.Remaining ??
              row.Quantity;
            const qty = Number(qtyRaw);
            const prod = state.products.find((p) => p.sku.toUpperCase() === sku);
            if (!prod || !Number.isFinite(qty) || qty < 0) continue;
            const cur = next[prod.id] ?? {
              physicalQty: '0',
              marketplaceReportedQty: '',
              notes: '',
            };
            next[prod.id] = {
              ...cur,
              marketplaceReportedQty: String(qty),
              notes: String(row.Notes ?? row.notes ?? cur.notes ?? '').trim(),
            };
            matched += 1;
          }
          return next;
        });

        setRecSourceType('Three-Way');
        pushToast({
          type: 'success',
          title: 'Marketplace Count Sheet Loaded',
          message: `Loaded marketplace quantities for ${matched} SKUs. Review variances and save session.`,
        });
      } catch {
        pushToast({
          type: 'error',
          title: 'Upload Failed',
          message: 'Could not read the Flipkart stock Excel file.',
        });
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const recPreviewRows = useMemo(() => {
    return state.products.map((product) => {
      const bal = getBalance(state, product.id, recWarehouseId);
      const systemQty = bal?.physicalQuantity ?? 0;
      const mktEntries = state.marketplaceStocks.filter((m) => m.productId === product.id);
      const mktSystemQty = mktEntries.reduce(
        (acc, m) => acc + getMarketplaceRemaining(m),
        0
      );

      const draft = recDrafts[product.id];
      const physNum =
        draft && draft.physicalQty.trim() !== '' ? Number(draft.physicalQty) : null;
      const mktRepNum =
        draft && draft.marketplaceReportedQty.trim() !== ''
          ? Number(draft.marketplaceReportedQty)
          : null;

      const physVar = physNum === null || !Number.isFinite(physNum) ? 0 : physNum - systemQty;
      const mktVar =
        mktRepNum === null || !Number.isFinite(mktRepNum)
          ? 0
          : mktRepNum - mktSystemQty;

      let classification: DiscrepancyClassification = 'Matched';
      if (physVar !== 0 && mktVar !== 0) classification = 'Dual Mismatch';
      else if (physVar < 0) classification = 'Physical Shortage';
      else if (physVar > 0) classification = 'Physical Excess';
      else if (mktVar !== 0) classification = 'Marketplace Mismatch';

      return {
        product,
        systemQty,
        mktSystemQty,
        physNum,
        mktRepNum,
        physVar,
        mktVar,
        classification,
      };
    });
  }, [state, recWarehouseId, recDrafts]);

  const handleSaveReconciliationSession = () => {
    const entries = state.products.map((p) => {
      const d = recDrafts[p.id];
      const phys =
        d && d.physicalQty.trim() !== '' && Number.isFinite(Number(d.physicalQty))
          ? Math.max(0, Number(d.physicalQty))
          : null;
      const mkt =
        d &&
        d.marketplaceReportedQty.trim() !== '' &&
        Number.isFinite(Number(d.marketplaceReportedQty))
          ? Math.max(0, Number(d.marketplaceReportedQty))
          : null;
      return {
        productId: p.id,
        physicalQuantity: phys,
        marketplaceReportedQuantity: mkt,
        notes: d?.notes,
      };
    });

    const ok = createReconciliation({
      reconciliationDate: recDate,
      warehouseId: recWarehouseId,
      sourceType: recSourceType,
      notes: recNotes,
      entries,
    });
    if (ok) {
      setRecNotes('');
    }
  };

  const visibleDiscrepancies = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return state.reconciliationDiscrepancies.filter((d) => {
      if (discFilter === 'UNRESOLVED') {
        if (
          d.discrepancyType === 'Matched' ||
          d.investigationStatus === 'Resolved' ||
          d.investigationStatus === 'Closed' ||
          d.investigationStatus === 'Matched'
        ) {
          return false;
        }
      }
      if (q) {
        const prod = state.products.find((p) => p.id === d.productId);
        const hay = `${d.sessionNumber} ${prod?.sku ?? ''} ${prod?.name ?? ''} ${d.discrepancyType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.reconciliationDiscrepancies, state.products, discFilter, globalSearch]);

  const handleExportDiscrepanciesExcel = () => {
    exportRowsToExcel(
      'ayksa-reconciliation-discrepancies',
      'Reconciliation_Discrepancies',
      visibleDiscrepancies.map((d) => {
        const p = state.products.find((x) => x.id === d.productId);
        const w = state.warehouses.find((x) => x.id === d.warehouseId);
        return {
          SessionNumber: d.sessionNumber,
          Date: formatDate(d.reconciliationDate),
          SKU: p?.sku ?? '',
          Product: p?.name ?? '',
          Warehouse: w?.name ?? '',
          SystemQty: d.systemQuantity,
          PhysicalCountQty: d.physicalQuantity ?? '',
          PhysicalVariance: d.physicalVariance,
          MarketplaceSystemQty: d.marketplaceSystemQuantity,
          MarketplaceReportedQty: d.marketplaceReportedQuantity ?? '',
          MarketplaceVariance: d.marketplaceVariance,
          Classification: d.discrepancyType,
          InvestigationStatus: d.investigationStatus,
          Notes: d.notes ?? '',
        };
      })
    );
    pushToast({
      type: 'success',
      title: 'Reconciliation Exported',
      message: `Exported ${visibleDiscrepancies.length} discrepancy rows.`,
    });
  };

  // ---------------- Report Computations ----------------
  const filteredReportProducts = useMemo(() => {
    return state.products.filter(
      (p) => repProductId === 'ALL' || p.id === repProductId
    );
  }, [state.products, repProductId]);

  const currentStockRows = useMemo(() => {
    return filteredReportProducts.map((p) =>
      getProductStockSummary(state, p, repWarehouseId)
    );
  }, [state, filteredReportProducts, repWarehouseId]);

  const lowStockRows = useMemo(() => {
    return currentStockRows.filter(
      (s) => s.healthStatus === 'Low Stock' || s.healthStatus === 'Out of Stock'
    );
  }, [currentStockRows]);

  const warehouseReportRows = useMemo(() => {
    const warehouses =
      repWarehouseId === 'ALL'
        ? state.warehouses
        : state.warehouses.filter((w) => w.id === repWarehouseId);

    const rows: Array<{
      productName: string;
      sku: string;
      warehouseName: string;
      warehouseCode: string;
      physical: number;
      reserved: number;
      available: number;
      inTransit: number;
      value: number;
    }> = [];

    for (const p of filteredReportProducts) {
      for (const w of warehouses) {
        const bal = getBalance(state, p.id, w.id);
        const physical = bal?.physicalQuantity ?? 0;
        const reserved = bal?.reservedQuantity ?? 0;
        const available = getAvailableQuantity(bal);
        const inTransit = bal?.inTransitQuantity ?? 0;
        rows.push({
          productName: p.name,
          sku: p.sku,
          warehouseName: w.name,
          warehouseCode: w.code,
          physical,
          reserved,
          available,
          inTransit,
          value: (physical + inTransit) * p.averageCost,
        });
      }
    }
    return rows;
  }, [state, filteredReportProducts, repWarehouseId]);

  const reportMovements = useMemo(() => {
    return state.movements
      .filter((m) => {
        if (repProductId !== 'ALL' && m.productId !== repProductId) return false;
        if (repWarehouseId !== 'ALL' && m.warehouseId !== repWarehouseId) return false;
        if (repDateFrom && m.date.slice(0, 10) < repDateFrom) return false;
        if (repDateTo && m.date.slice(0, 10) > repDateTo) return false;
        return true;
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [state.movements, repProductId, repWarehouseId, repDateFrom, repDateTo]);

  const marketplaceReportRows = useMemo(() => {
    return state.marketplaceStocks.filter(
      (m) => repProductId === 'ALL' || m.productId === repProductId
    );
  }, [state.marketplaceStocks, repProductId]);

  const reconciliationReportRows = useMemo(() => {
    return state.reconciliationDiscrepancies.filter((d) => {
      if (repProductId !== 'ALL' && d.productId !== repProductId) return false;
      if (repWarehouseId !== 'ALL' && d.warehouseId !== repWarehouseId) return false;
      if (repDateFrom && d.reconciliationDate < repDateFrom) return false;
      if (repDateTo && d.reconciliationDate > repDateTo) return false;
      return true;
    });
  }, [state.reconciliationDiscrepancies, repProductId, repWarehouseId, repDateFrom, repDateTo]);

  const handleExportActiveReportCSV = () => {
    switch (activeReport) {
      case 'current':
        exportToCSV(
          'ayksa-current-stock-report',
          ['SKU', 'Product', 'Category', 'Physical', 'Reserved', 'Available', 'Min Level', 'Status'],
          currentStockRows.map((s) => [
            s.product.sku,
            s.product.name,
            s.product.category,
            s.physicalStock,
            s.reservedStock,
            s.availableStock,
            s.product.minimumStockLevel,
            s.healthStatus,
          ])
        );
        break;
      case 'warehouse':
        exportToCSV(
          'ayksa-warehouse-stock-report',
          ['SKU', 'Product', 'Warehouse', 'Code', 'Physical', 'Reserved', 'Available', 'In Transit', 'Value (INR)'],
          warehouseReportRows.map((r) => [
            r.sku,
            r.productName,
            r.warehouseName,
            r.warehouseCode,
            r.physical,
            r.reserved,
            r.available,
            r.inTransit,
            r.value,
          ])
        );
        break;
      case 'low-stock':
        exportToCSV(
          'ayksa-low-stock-report',
          ['SKU', 'Product', 'Available', 'Physical', 'Min Stock Level', 'Shortfall', 'Status'],
          lowStockRows.map((s) => [
            s.product.sku,
            s.product.name,
            s.availableStock,
            s.physicalStock,
            s.product.minimumStockLevel,
            Math.max(0, s.product.minimumStockLevel - s.availableStock),
            s.healthStatus,
          ])
        );
        break;
      case 'movement':
        exportToCSV(
          'ayksa-stock-movement-report',
          ['Date', 'Reference', 'SKU', 'Product', 'Warehouse', 'Type', 'Qty In', 'Qty Out', 'Balance After'],
          reportMovements.map((m) => [
            formatDateTime(m.date),
            m.referenceNumber,
            m.sku,
            m.productName,
            m.warehouseName,
            m.movementType,
            m.quantityIn,
            m.quantityOut,
            m.balanceAfter,
          ])
        );
        break;
      case 'valuation':
        exportToCSV(
          'ayksa-stock-valuation-report',
          ['SKU', 'Product', 'Physical Qty', 'In Transit Qty', 'Weighted Avg Cost (INR)', 'Selling Price (INR)', 'Inventory Value (INR)', 'Potential Revenue (INR)'],
          currentStockRows.map((s) => [
            s.product.sku,
            s.product.name,
            s.physicalStock,
            s.inTransitStock,
            s.product.averageCost,
            s.product.sellingPrice,
            s.stockValue,
            (s.physicalStock + s.inTransitStock) * s.product.sellingPrice,
          ])
        );
        break;
      case 'marketplace':
        exportToCSV(
          'ayksa-marketplace-stock-report',
          ['SKU', 'Product', 'Marketplace', 'Marketplace Warehouse', 'Sent', 'Sold', 'Returned', 'Remaining', 'Reported', 'Reconciliation Status'],
          marketplaceReportRows.map((m) => {
            const p = state.products.find((x) => x.id === m.productId);
            return [
              p?.sku ?? '',
              p?.name ?? '',
              m.marketplace === 'Other' && m.channelLabel
                ? m.channelLabel
                : m.marketplace,
              m.marketplaceWarehouse ?? '',
              m.sentQuantity,
              m.soldQuantity,
              m.returnedQuantity,
              getMarketplaceRemaining(m),
              m.marketplaceReportedQty ?? '',
              m.reconciliationStatus ?? 'Pending Review',
            ];
          })
        );
        break;
      case 'reconciliation':
        exportToCSV(
          'ayksa-reconciliation-discrepancy-report',
          ['Session #', 'Date', 'SKU', 'Product', 'Warehouse', 'System Qty', 'Physical Count', 'Physical Variance', 'Marketplace System', 'Marketplace Reported', 'Marketplace Variance', 'Classification', 'Investigation Status'],
          reconciliationReportRows.map((d) => {
            const p = state.products.find((x) => x.id === d.productId);
            const w = state.warehouses.find((x) => x.id === d.warehouseId);
            return [
              d.sessionNumber,
              d.reconciliationDate,
              p?.sku ?? '',
              p?.name ?? '',
              w?.name ?? '',
              d.systemQuantity,
              d.physicalQuantity ?? '',
              d.physicalVariance,
              d.marketplaceSystemQuantity,
              d.marketplaceReportedQuantity ?? '',
              d.marketplaceVariance,
              d.discrepancyType,
              d.investigationStatus,
            ];
          })
        );
        break;
    }
  };

  const handleExportActiveReportExcel = () => {
    switch (activeReport) {
      case 'current':
        exportRowsToExcel(
          'ayksa-current-stock-report',
          'Current_Stock',
          currentStockRows.map((s) => ({
            SKU: s.product.sku,
            Product: s.product.name,
            Category: s.product.category,
            Physical: s.physicalStock,
            Reserved: s.reservedStock,
            Available: s.availableStock,
            MinLevel: s.product.minimumStockLevel,
            Status: s.healthStatus,
          }))
        );
        break;
      case 'warehouse':
        exportRowsToExcel(
          'ayksa-warehouse-stock-report',
          'Warehouse_Stock',
          warehouseReportRows.map((r) => ({
            SKU: r.sku,
            Product: r.productName,
            Warehouse: r.warehouseName,
            Code: r.warehouseCode,
            Physical: r.physical,
            Reserved: r.reserved,
            Available: r.available,
            InTransit: r.inTransit,
            ValueINR: r.value,
          }))
        );
        break;
      case 'low-stock':
        exportRowsToExcel(
          'ayksa-low-stock-report',
          'Low_Stock',
          lowStockRows.map((s) => ({
            SKU: s.product.sku,
            Product: s.product.name,
            Available: s.availableStock,
            Physical: s.physicalStock,
            MinStockLevel: s.product.minimumStockLevel,
            Shortfall: Math.max(0, s.product.minimumStockLevel - s.availableStock),
            Status: s.healthStatus,
          }))
        );
        break;
      case 'movement':
        exportRowsToExcel(
          'ayksa-stock-movement-report',
          'Movement_Report',
          reportMovements.map((m) => ({
            Date: formatDateTime(m.date),
            Reference: m.referenceNumber,
            SKU: m.sku,
            Product: m.productName,
            Warehouse: m.warehouseName,
            Type: m.movementType,
            QtyIn: m.quantityIn,
            QtyOut: m.quantityOut,
            BalanceAfter: m.balanceAfter,
          }))
        );
        break;
      case 'valuation':
        exportRowsToExcel(
          'ayksa-stock-valuation-report',
          'Stock_Valuation',
          currentStockRows.map((s) => ({
            SKU: s.product.sku,
            Product: s.product.name,
            PhysicalQty: s.physicalStock,
            InTransitQty: s.inTransitStock,
            WeightedAvgCostINR: s.product.averageCost,
            SellingPriceINR: s.product.sellingPrice,
            InventoryValueINR: s.stockValue,
            RetailValueINR:
              (s.physicalStock + s.inTransitStock) * s.product.sellingPrice,
          }))
        );
        break;
      case 'marketplace':
        exportRowsToExcel(
          'ayksa-marketplace-stock-report',
          'Marketplace_Stock',
          marketplaceReportRows.map((m) => {
            const p = state.products.find((x) => x.id === m.productId);
            return {
              SKU: p?.sku ?? '',
              Product: p?.name ?? '',
              Marketplace:
                m.marketplace === 'Other' && m.channelLabel
                  ? m.channelLabel
                  : m.marketplace,
              MarketplaceWarehouse: m.marketplaceWarehouse ?? '',
              Sent: m.sentQuantity,
              Sold: m.soldQuantity,
              Returned: m.returnedQuantity,
              Remaining: getMarketplaceRemaining(m),
              ReportedQty: m.marketplaceReportedQty ?? '',
              ReconciliationStatus: m.reconciliationStatus ?? 'Pending Review',
            };
          })
        );
        break;
      case 'reconciliation':
        exportRowsToExcel(
          'ayksa-reconciliation-discrepancy-report',
          'Reconciliation_Report',
          reconciliationReportRows.map((d) => {
            const p = state.products.find((x) => x.id === d.productId);
            const w = state.warehouses.find((x) => x.id === d.warehouseId);
            return {
              SessionNumber: d.sessionNumber,
              Date: d.reconciliationDate,
              SKU: p?.sku ?? '',
              Product: p?.name ?? '',
              Warehouse: w?.name ?? '',
              SystemQty: d.systemQuantity,
              PhysicalCountQty: d.physicalQuantity ?? '',
              PhysicalVariance: d.physicalVariance,
              MarketplaceSystemQty: d.marketplaceSystemQuantity,
              MarketplaceReportedQty: d.marketplaceReportedQuantity ?? '',
              MarketplaceVariance: d.marketplaceVariance,
              Classification: d.discrepancyType,
              InvestigationStatus: d.investigationStatus,
            };
          })
        );
        break;
    }
    pushToast({
      type: 'success',
      title: 'Excel Report Downloaded',
      message: `${REPORT_DEFINITIONS.find((r) => r.id === activeReport)?.title ?? 'Report'} exported.`,
    });
  };

  const tabs: Array<{ id: MovementReportsTabId; label: string }> = [
    { id: 'movements', label: 'Stock Movement History' },
    { id: 'reconciliation', label: 'Stock Reconciliation' },
    { id: 'reports', label: 'Inventory Reports (7)' },
  ];

  return (
    <div className="space-y-5">
      {/* Sub-Tabs */}
      <div className="lg:sticky lg:top-0 lg:z-20 lg:bg-[#F3F8FA]/95 lg:backdrop-blur-xs lg:-mx-7 lg:px-7 lg:-mt-7 lg:pt-5 lg:pb-3.5 lg:border-b lg:border-[#DCE6E9]/80 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="inline-flex items-center p-1 bg-white border border-[#DCE6E9] rounded-xl self-start max-w-full overflow-x-auto ayksa-scroll">
          {tabs.map((tab) => {
            const active = reportsTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setReportsTab(tab.id)}
                className={`px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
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

        <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 self-start lg:self-auto shrink-0">
          {reportsTab !== 'reconciliation' && (
            <button
              type="button"
              onClick={
                reportsTab === 'movements'
                  ? handleExportMovementsCSV
                  : handleExportActiveReportCSV
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-[#DCE6E9] text-[#173E48] hover:bg-[#F3F8FA] whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5 text-[#0E6670]" />
              <span>Export CSV</span>
            </button>
          )}
          <button
            type="button"
            onClick={
              reportsTab === 'movements'
                ? handleExportMovementsExcel
                : reportsTab === 'reconciliation'
                  ? handleExportDiscrepanciesExcel
                  : handleExportActiveReportExcel
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0] whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Export Excel</span>
          </button>
        </div>
      </div>

      {/* TAB A: STOCK MOVEMENT HISTORY */}
      {reportsTab === 'movements' && (
        <section className="bg-white border border-[#DCE6E9] rounded-xl">
          <div className="p-4 border-b border-[#DCE6E9] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="relative">
                <Search className="h-4 w-4 text-[#71858A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={globalSearch}
                  onChange={(e) => {
                    setGlobalSearch(e.target.value);
                    setMovPage(1);
                  }}
                  placeholder="Search SKU, ref, user..."
                  className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-[#F3F8FA] border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670] focus:bg-[#F3F8FA]"
                />
                {globalSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setGlobalSearch('');
                      setMovPage(1);
                    }}
                    aria-label="Clear movement search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-[#71858A] hover:text-[#064B55]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <AyksaSelect
                value={movWarehouse}
                onChange={(val) => {
                  setMovWarehouse(val);
                  setMovPage(1);
                }}
                ariaLabel="Filter by warehouse"
                options={[
                  { value: 'ALL', label: 'All Warehouses' },
                  ...state.warehouses.map((w) => ({ value: w.id, label: w.name })),
                ]}
              />

              <AyksaSelect
                value={movType}
                onChange={(val) => {
                  setMovType(val as 'ALL' | MovementType);
                  setMovPage(1);
                }}
                ariaLabel="Filter by movement type"
                options={[
                  { value: 'ALL', label: 'All Movement Types' },
                  ...MOVEMENT_TYPES.map((t) => ({ value: t, label: t })),
                ]}
              />

              <input
                type="date"
                value={movDateFrom}
                onChange={(e) => {
                  setMovDateFrom(e.target.value);
                  setMovPage(1);
                }}
                aria-label="From date"
                className="px-3 py-2 text-xs sm:text-sm border border-[#DCE6E9] rounded-lg"
              />

              <input
                type="date"
                value={movDateTo}
                onChange={(e) => {
                  setMovDateTo(e.target.value);
                  setMovPage(1);
                }}
                aria-label="To date"
                className="px-3 py-2 text-xs sm:text-sm border border-[#DCE6E9] rounded-lg"
              />
            </div>

            <div className="flex items-center justify-between text-xs text-[#71858A]">
              <span>
                Click any transaction row to open full audit details. Movement records are immutable.
              </span>
              {(movWarehouse !== 'ALL' ||
                movType !== 'ALL' ||
                movDateFrom ||
                movDateTo ||
                globalSearch) && (
                <button
                  type="button"
                  onClick={() => {
                    setMovWarehouse('ALL');
                    setMovType('ALL');
                    setMovDateFrom('');
                    setMovDateTo('');
                    setGlobalSearch('');
                    setMovPage(1);
                  }}
                  className="text-[#0E6670] font-medium hover:underline"
                >
                  Reset Filters
                </button>
              )}
            </div>
          </div>

          {paginatedMovements.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#71858A]">
              No stock movement records match your current filters.
            </div>
          ) : (
            <div className="max-h-[520px] overflow-auto ayksa-scroll">
              <table className="w-full text-xs sm:text-sm">
                <thead className="sticky top-0 z-10 bg-[#F3F8FA] border-b border-[#DCE6E9] text-xs text-[#71858A]">
                  <tr>
                    <th className="text-left px-4 py-3 font-semibold">Date</th>
                    <th className="text-left px-3 py-3 font-semibold">Product</th>
                    <th className="text-left px-3 py-3 font-semibold">SKU / Batch</th>
                    <th className="text-left px-3 py-3 font-semibold">Warehouse</th>
                    <th className="text-left px-3 py-3 font-semibold">Movement Type</th>
                    <th className="text-right px-3 py-3 font-semibold">Qty In</th>
                    <th className="text-right px-3 py-3 font-semibold">Qty Out</th>
                    <th className="text-right px-3 py-3 font-semibold">Balance After</th>
                    <th className="text-left px-3 py-3 font-semibold">Reference #</th>
                    <th className="text-left px-4 py-3 font-semibold">Created By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE6E9] tabular-nums">
                  {paginatedMovements.map((mov) => (
                    <tr
                      key={mov.id}
                      onClick={() => setSelectedMovement(mov)}
                      className="hover:bg-[#F3F8FA] cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3 text-xs text-[#71858A] whitespace-nowrap">
                        {formatDate(mov.date)}
                      </td>
                      <td className="px-3 py-3 font-medium text-[#173E48] max-w-[200px] truncate">
                        {mov.productName}
                      </td>
                      <td className="px-3 py-3 font-mono-tabular text-xs text-[#064B55]">
                        <span>{mov.sku}</span>
                        {mov.batchNumber && (
                          <span className="block text-[11px] text-[#71858A]">
                            {mov.batchNumber}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-xs text-[#71858A]">
                        {mov.warehouseName}
                      </td>
                      <td className="px-3 py-3 text-xs font-medium text-[#173E48]">
                        {mov.movementType}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-emerald-700">
                        {mov.quantityIn > 0 ? `+${formatNumber(mov.quantityIn)}` : '—'}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-red-700">
                        {mov.quantityOut > 0 ? `-${formatNumber(mov.quantityOut)}` : '—'}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-[#173E48]">
                        {formatNumber(mov.balanceAfter)}
                      </td>
                      <td className="px-3 py-3 font-mono-tabular text-xs text-[#0E6670]">
                        {mov.referenceNumber}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#71858A] whitespace-nowrap">
                        {mov.createdBy}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          <div className="px-4 py-3 border-t border-[#DCE6E9] flex items-center justify-between text-xs text-[#71858A]">
            <span className="tabular-nums">
              Showing {paginatedMovements.length} of {filteredMovements.length} movements
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={movPage <= 1}
                onClick={() => setMovPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded border border-[#DCE6E9] disabled:opacity-40 hover:bg-[#F3F8FA]"
              >
                Previous
              </button>
              <span className="tabular-nums">
                Page {Math.min(movPage, movTotalPages)} of {movTotalPages}
              </span>
              <button
                type="button"
                disabled={movPage >= movTotalPages}
                onClick={() => setMovPage((p) => Math.min(movTotalPages, p + 1))}
                className="px-2.5 py-1 rounded border border-[#DCE6E9] disabled:opacity-40 hover:bg-[#F3F8FA]"
              >
                Next
              </button>
            </div>
          </div>
        </section>
      )}

      {/* TAB B: THREE-WAY STOCK RECONCILIATION */}
      {reportsTab === 'reconciliation' && (
        <div className="space-y-5">
          {/* New Three-Way Reconciliation Session */}
          <section className="bg-white border border-[#DCE6E9] rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-[#DCE6E9]">
              <div>
                <h2 className="text-base font-semibold text-[#173E48]">
                  Three-Way Stock Reconciliation Workspace
                </h2>
                <p className="text-xs text-[#71858A]">
                  Compare Ayksa system balance vs physical warehouse count vs marketplace-reported stock. Saving logs discrepancies safely without directly overwriting inventory.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPhysicalTemplate}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCE6E9] text-[#173E48] hover:bg-[#F3F8FA]"
                >
                  <Download className="h-3.5 w-3.5 text-[#0E6670]" />
                  <span>Physical Template</span>
                </button>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCE6E9] text-[#173E48] hover:bg-[#F3F8FA] cursor-pointer">
                  <Upload className="h-3.5 w-3.5 text-[#0E6670]" />
                  <span>Upload Physical Excel</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleUploadPhysicalCountExcel}
                    className="sr-only"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleDownloadFlipkartRecTemplate}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCE6E9] text-[#173E48] hover:bg-[#F3F8FA]"
                >
                  <Download className="h-3.5 w-3.5 text-[#0E6670]" />
                  <span>Flipkart Template</span>
                </button>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCE6E9] text-[#173E48] hover:bg-[#F3F8FA] cursor-pointer">
                  <Upload className="h-3.5 w-3.5 text-[#0E6670]" />
                  <span>Upload Flipkart Excel</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleUploadFlipkartRecExcel}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Warehouse *
                </label>
                <AyksaSelect
                  value={recWarehouseId}
                  onChange={(nextWh) => {
                    setRecWarehouseId(nextWh);
                    resetRecDraftsToSystem(nextWh);
                  }}
                  placeholder="No warehouses available"
                  ariaLabel="Reconciliation warehouse"
                  options={state.warehouses.map((w) => ({
                    value: w.id,
                    label: `${w.name} (${w.code})`,
                  }))}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Reconciliation Date *
                </label>
                <input
                  type="date"
                  value={recDate}
                  onChange={(e) => setRecDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Source Mode
                </label>
                <AyksaSelect
                  value={recSourceType}
                  onChange={(val) =>
                    setRecSourceType(
                      val as
                        | 'Manual Count'
                        | 'Physical Excel'
                        | 'Flipkart Excel'
                        | 'Three-Way'
                    )
                  }
                  ariaLabel="Reconciliation source mode"
                  options={[
                    { value: 'Three-Way', label: 'Three-Way (Warehouse + Marketplace)' },
                    { value: 'Manual Count', label: 'Manual Warehouse Count' },
                    { value: 'Physical Excel', label: 'Physical Excel Import' },
                    { value: 'Flipkart Excel', label: 'Flipkart Excel Import' },
                  ]}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Session Notes
                </label>
                <input
                  type="text"
                  value={recNotes}
                  onChange={(e) => setRecNotes(e.target.value)}
                  placeholder="e.g., Weekly Tunez Main Hub audit"
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg"
                />
              </div>
            </div>

            {/* Interactive Count Table */}
            {state.warehouses.length === 0 || recPreviewRows.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#71858A] border border-dashed border-[#DCE6E9] rounded-xl bg-[#F3F8FA]/40">
                Add at least one warehouse and product before starting a stock reconciliation session.
              </div>
            ) : (
              <div className="border border-[#DCE6E9] rounded-xl max-h-[460px] overflow-auto ayksa-scroll">
                <table className="w-full text-xs sm:text-sm">
                  <thead className="sticky top-0 z-10 bg-[#F3F8FA] border-b border-[#DCE6E9] text-xs text-[#71858A]">
                    <tr>
                      <th className="text-left px-4 py-2.5 font-semibold">Product</th>
                      <th className="text-right px-3 py-2.5 font-semibold">Ayksa System</th>
                      <th className="text-right px-3 py-2.5 font-semibold w-28">
                        Physical Count
                      </th>
                      <th className="text-right px-3 py-2.5 font-semibold">Phys Var</th>
                      <th className="text-right px-3 py-2.5 font-semibold">Mkt System</th>
                      <th className="text-right px-3 py-2.5 font-semibold w-28">
                        Mkt Reported
                      </th>
                      <th className="text-right px-3 py-2.5 font-semibold">Mkt Var</th>
                      <th className="text-left px-3 py-2.5 font-semibold">Classification</th>
                      <th className="text-left px-3 py-2.5 font-semibold">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE6E9] tabular-nums">
                    {recPreviewRows.map((row) => {
                      const draft = recDrafts[row.product.id] ?? {
                        physicalQty: '',
                        marketplaceReportedQty: '',
                        notes: '',
                      };
                      return (
                        <tr key={row.product.id} className="hover:bg-[#F3F8FA]/50">
                          <td className="px-4 py-2.5">
                            <p className="font-semibold text-[#173E48]">
                              {row.product.name}
                            </p>
                            <p className="text-xs text-[#71858A] font-mono-tabular">
                              {row.product.sku}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 text-right font-medium">
                            {formatNumber(row.systemQty)}
                          </td>
                          <td className="px-3 py-2.5">
                            <input
                              type="number"
                              min="0"
                              value={draft.physicalQty}
                              onChange={(e) =>
                                setRecDrafts((prev) => ({
                                  ...prev,
                                  [row.product.id]: {
                                    ...draft,
                                    physicalQty: e.target.value,
                                  },
                                }))
                              }
                              aria-label={`Physical count for ${row.product.sku}`}
                              className="w-full px-2.5 py-1 text-right text-sm border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                            />
                          </td>
                          <td
                            className={`px-3 py-2.5 text-right font-semibold ${
                              row.physVar < 0
                                ? 'text-red-700'
                                : row.physVar > 0
                                  ? 'text-amber-700'
                                  : 'text-[#71858A]'
                            }`}
                          >
                            {row.physVar > 0 ? `+${row.physVar}` : row.physVar}
                          </td>
                          <td className="px-3 py-2.5 text-right font-medium">
                            {formatNumber(row.mktSystemQty)}
                          </td>
                          <td className="px-3 py-2.5">
                            <input
                              type="number"
                              min="0"
                              value={draft.marketplaceReportedQty}
                              onChange={(e) =>
                                setRecDrafts((prev) => ({
                                  ...prev,
                                  [row.product.id]: {
                                    ...draft,
                                    marketplaceReportedQty: e.target.value,
                                  },
                                }))
                              }
                              placeholder="—"
                              aria-label={`Marketplace reported count for ${row.product.sku}`}
                              className="w-full px-2.5 py-1 text-right text-sm border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                            />
                          </td>
                          <td
                            className={`px-3 py-2.5 text-right font-semibold ${
                              row.mktVar !== 0 ? 'text-amber-700' : 'text-[#71858A]'
                            }`}
                          >
                            {row.mktVar > 0 ? `+${row.mktVar}` : row.mktVar}
                          </td>
                          <td className="px-3 py-2.5 text-xs whitespace-nowrap">
                            <span
                              className={`font-semibold ${
                                row.classification === 'Matched'
                                  ? 'text-emerald-700'
                                  : row.classification === 'Physical Shortage' ||
                                      row.classification === 'Dual Mismatch'
                                    ? 'text-red-700'
                                    : 'text-amber-700'
                              }`}
                            >
                              {row.classification}
                            </span>
                          </td>
                          <td className="px-3 py-2.5">
                            <input
                              type="text"
                              value={draft.notes}
                              onChange={(e) =>
                                setRecDrafts((prev) => ({
                                  ...prev,
                                  [row.product.id]: {
                                    ...draft,
                                    notes: e.target.value,
                                  },
                                }))
                              }
                              placeholder="Optional note"
                              className="w-full min-w-[120px] px-2.5 py-1 text-xs border border-[#DCE6E9] rounded-lg"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <p className="text-xs text-[#71858A]">
                Detected variances:{' '}
                <strong className="text-[#173E48]">
                  {recPreviewRows.filter((r) => r.classification !== 'Matched').length}
                </strong>{' '}
                SKU(s) with physical or marketplace mismatch.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!recWarehouseId || recPreviewRows.length === 0}
                  onClick={() => resetRecDraftsToSystem(recWarehouseId)}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[#DCE6E9] text-[#173E48] hover:bg-[#F3F8FA] disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Reset to System
                </button>
                <button
                  type="button"
                  disabled={!recWarehouseId || recPreviewRows.length === 0}
                  onClick={handleSaveReconciliationSession}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0] disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ClipboardCheck className="h-4 w-4" />
                  <span>Save Reconciliation Session</span>
                </button>
              </div>
            </div>
          </section>

          {/* Discrepancy Investigation Queue */}
          <section className="bg-white border border-[#DCE6E9] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#DCE6E9] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[#173E48]">
                  Reconciliation Discrepancies & Investigation Queue
                </h3>
                <p className="text-xs text-[#71858A]">
                  Create a dual-control Stock Adjustment request for physical count mismatches; approving the adjustment automatically resolves the discrepancy.
                </p>
              </div>
              <div className="inline-flex items-center p-0.5 bg-[#F3F8FA] border border-[#DCE6E9] rounded-lg self-start">
                <button
                  type="button"
                  onClick={() => setDiscFilter('UNRESOLVED')}
                  className={`px-3 py-1 text-xs font-medium rounded-md ${
                    discFilter === 'UNRESOLVED'
                      ? 'bg-[#064B55] text-white'
                      : 'text-[#71858A]'
                  }`}
                >
                  Unresolved
                </button>
                <button
                  type="button"
                  onClick={() => setDiscFilter('ALL')}
                  className={`px-3 py-1 text-xs font-medium rounded-md ${
                    discFilter === 'ALL' ? 'bg-[#064B55] text-white' : 'text-[#71858A]'
                  }`}
                >
                  All Items ({state.reconciliationDiscrepancies.length})
                </button>
              </div>
            </div>

            {visibleDiscrepancies.length === 0 ? (
              <div className="p-8 text-center">
                <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto mb-2" />
                <p className="text-sm font-medium text-[#173E48]">
                  No discrepancies in this view
                </p>
                <p className="text-xs text-[#71858A] mt-1">
                  All checked items match or have been resolved through approved adjustments.
                </p>
              </div>
            ) : (
              <div className="max-h-[460px] overflow-auto ayksa-scroll">
                <table className="w-full text-xs sm:text-sm">
                  <thead className="sticky top-0 z-10 bg-[#F3F8FA] border-b border-[#DCE6E9] text-xs text-[#71858A]">
                    <tr>
                      <th className="text-left px-4 py-3 font-semibold">Session</th>
                      <th className="text-left px-3 py-3 font-semibold">Product</th>
                      <th className="text-left px-3 py-3 font-semibold">Warehouse</th>
                      <th className="text-right px-3 py-3 font-semibold">Sys / Phys</th>
                      <th className="text-right px-3 py-3 font-semibold">Mkt Sys / Rep</th>
                      <th className="text-left px-3 py-3 font-semibold">Type</th>
                      <th className="text-left px-3 py-3 font-semibold">
                        Investigation Status
                      </th>
                      <th className="text-left px-3 py-3 font-semibold">Notes</th>
                      <th className="text-right px-4 py-3 font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE6E9] tabular-nums">
                    {visibleDiscrepancies.map((d) => {
                      const prod = state.products.find((p) => p.id === d.productId);
                      const wh = state.warehouses.find((w) => w.id === d.warehouseId);
                      return (
                        <tr key={d.id} className="hover:bg-[#F3F8FA]/60">
                          <td className="px-4 py-3 font-mono-tabular text-xs font-semibold text-[#064B55] whitespace-nowrap">
                            {d.sessionNumber}
                            <span className="block font-sans font-normal text-[11px] text-[#71858A]">
                              {formatDate(d.reconciliationDate)}
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            <p className="font-medium text-[#173E48]">
                              {prod?.name ?? '—'}
                            </p>
                            <p className="font-mono-tabular text-xs text-[#71858A]">
                              {prod?.sku}
                            </p>
                          </td>
                          <td className="px-3 py-3 text-xs text-[#71858A]">
                            {wh?.name ?? '—'}
                          </td>
                          <td className="px-3 py-3 text-right text-xs">
                            <span>
                              {d.systemQuantity} / {d.physicalQuantity ?? '—'}
                            </span>
                            <span
                              className={`block font-semibold ${
                                d.physicalVariance < 0
                                  ? 'text-red-700'
                                  : d.physicalVariance > 0
                                    ? 'text-amber-700'
                                    : 'text-[#71858A]'
                              }`}
                            >
                              Var:{' '}
                              {d.physicalVariance > 0
                                ? `+${d.physicalVariance}`
                                : d.physicalVariance}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right text-xs">
                            <span>
                              {d.marketplaceSystemQuantity} /{' '}
                              {d.marketplaceReportedQuantity ?? '—'}
                            </span>
                            <span
                              className={`block font-semibold ${
                                d.marketplaceVariance !== 0
                                  ? 'text-amber-700'
                                  : 'text-[#71858A]'
                              }`}
                            >
                              Var:{' '}
                              {d.marketplaceVariance > 0
                                ? `+${d.marketplaceVariance}`
                                : d.marketplaceVariance}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-xs font-medium text-[#173E48]">
                            {d.discrepancyType}
                          </td>
                          <td className="px-3 py-3">
                            {d.discrepancyType === 'Matched' ? (
                              <StatusIndicator status="Matched" />
                            ) : (
                              <select
                                value={d.investigationStatus}
                                onChange={(e) =>
                                  updateDiscrepancy(d.id, {
                                    investigationStatus: e.target
                                      .value as InvestigationStatus,
                                  })
                                }
                                aria-label={`Investigation status for ${prod?.sku ?? d.id}`}
                                className="px-2 py-1 text-xs border border-[#DCE6E9] rounded-lg bg-white"
                              >
                                <option value="Open">Open</option>
                                <option value="Investigating">Investigating</option>
                                <option value="Adjustment Requested">
                                  Adjustment Requested
                                </option>
                                <option value="Resolved">Resolved</option>
                                <option value="Closed">Closed</option>
                              </select>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <input
                              type="text"
                              value={d.notes ?? ''}
                              onChange={(e) =>
                                updateDiscrepancy(d.id, { notes: e.target.value })
                              }
                              placeholder="Investigation note"
                              className="w-full min-w-[130px] px-2 py-1 text-xs border border-[#DCE6E9] rounded-lg"
                            />
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            {d.physicalVariance !== 0 &&
                            !d.linkedAdjustmentId &&
                            d.investigationStatus !== 'Resolved' &&
                            d.investigationStatus !== 'Closed' ? (
                              <button
                                type="button"
                                onClick={() => requestDiscrepancyAdjustment(d.id)}
                                className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-[#064B55] text-white hover:bg-[#0E6670]"
                              >
                                Request Adjustment
                              </button>
                            ) : d.linkedAdjustmentId ? (
                              <button
                                type="button"
                                onClick={() =>
                                  navigateTo('stock-operations', {
                                    operationsTab: 'adjustments',
                                  })
                                }
                                className="text-xs font-medium text-[#0E6670] hover:underline"
                              >
                                View Adjustment
                              </button>
                            ) : (
                              <span className="text-xs text-[#71858A]">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Reconciliation Sessions History */}
          <section className="bg-white border border-[#DCE6E9] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#DCE6E9]">
              <h3 className="text-sm font-semibold text-[#173E48]">
                Reconciliation Sessions History
              </h3>
            </div>
            {state.reconciliationSessions.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#71858A]">
                No reconciliation sessions recorded yet.
              </div>
            ) : (
              <div className="max-h-[380px] overflow-auto ayksa-scroll">
                <table className="w-full text-xs sm:text-sm">
                  <thead className="sticky top-0 z-10 bg-[#F3F8FA] border-b border-[#DCE6E9] text-xs text-[#71858A]">
                    <tr>
                      <th className="text-left px-4 py-3 font-semibold">Session #</th>
                      <th className="text-left px-3 py-3 font-semibold">Date</th>
                      <th className="text-left px-3 py-3 font-semibold">Warehouse</th>
                      <th className="text-left px-3 py-3 font-semibold">Source</th>
                      <th className="text-right px-3 py-3 font-semibold">Checked</th>
                      <th className="text-right px-3 py-3 font-semibold">Discrepancies</th>
                      <th className="text-left px-3 py-3 font-semibold">Status</th>
                      <th className="text-right px-4 py-3 font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE6E9] tabular-nums">
                    {state.reconciliationSessions.map((sess) => {
                      const wh = state.warehouses.find((w) => w.id === sess.warehouseId);
                      return (
                        <tr key={sess.id} className="hover:bg-[#F3F8FA]/60">
                          <td className="px-4 py-3 font-mono-tabular text-xs font-semibold text-[#064B55]">
                            {sess.sessionNumber}
                          </td>
                          <td className="px-3 py-3 text-xs text-[#71858A]">
                            {formatDate(sess.reconciliationDate)}
                          </td>
                          <td className="px-3 py-3 text-xs text-[#173E48]">
                            {wh?.name ?? '—'}
                          </td>
                          <td className="px-3 py-3 text-xs text-[#71858A]">
                            {sess.sourceType}
                          </td>
                          <td className="px-3 py-3 text-right">
                            {formatNumber(sess.totalItemsChecked)}
                          </td>
                          <td className="px-3 py-3 text-right font-semibold text-amber-700">
                            {formatNumber(sess.discrepancyCount)}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <StatusIndicator status={sess.status} />
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            {sess.status !== 'Closed' ? (
                              <button
                                type="button"
                                onClick={() => closeReconciliation(sess.id)}
                                className="px-3 py-1 text-xs font-semibold rounded-lg border border-[#DCE6E9] text-[#064B55] hover:bg-[#F3F8FA]"
                              >
                                Close Session
                              </button>
                            ) : (
                              <span className="text-xs text-[#71858A]">
                                Closed by {sess.closedBy}
                              </span>
                            )}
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

      {/* TAB C: REPORTS (7) */}
      {reportsTab === 'reports' && (
        <div className="space-y-5">
          {/* 7 Report Selector Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {REPORT_DEFINITIONS.map((rep) => {
              const isSelected = activeReport === rep.id;
              return (
                <button
                  key={rep.id}
                  type="button"
                  onClick={() => setActiveReport(rep.id)}
                  className={`text-left p-4 rounded-xl border transition-colors ${
                    isSelected
                      ? 'bg-[#064B55] text-white border-[#064B55]'
                      : 'bg-white text-[#173E48] border-[#DCE6E9] hover:border-[#0E6670]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{rep.title}</span>
                    <FileText
                      className={`h-4 w-4 shrink-0 ${
                        isSelected ? 'text-[#83D4CE]' : 'text-[#0E6670]'
                      }`}
                    />
                  </div>
                  <p
                    className={`mt-1 text-xs leading-snug ${
                      isSelected ? 'text-white/80' : 'text-[#71858A]'
                    }`}
                  >
                    {rep.description}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Shared Report Filters */}
          <div className="bg-white border border-[#DCE6E9] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#71858A] mb-1">
                Product Filter
              </label>
              <AyksaSelect
                value={repProductId}
                onChange={setRepProductId}
                ariaLabel="Report product filter"
                options={[
                  { value: 'ALL', label: 'All Products' },
                  ...state.products.map((p) => ({
                    value: p.id,
                    label: `${p.sku} — ${p.name}`,
                  })),
                ]}
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#71858A] mb-1">
                Warehouse Filter
              </label>
              <AyksaSelect
                value={repWarehouseId}
                onChange={setRepWarehouseId}
                ariaLabel="Report warehouse filter"
                options={[
                  { value: 'ALL', label: 'All Warehouses' },
                  ...state.warehouses.map((w) => ({
                    value: w.id,
                    label: w.name,
                  })),
                ]}
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#71858A] mb-1">
                Date From
              </label>
              <input
                type="date"
                value={repDateFrom}
                onChange={(e) => setRepDateFrom(e.target.value)}
                className="w-full px-3 py-1.5 text-xs sm:text-sm border border-[#DCE6E9] rounded-lg"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#71858A] mb-1">
                Date To
              </label>
              <input
                type="date"
                value={repDateTo}
                onChange={(e) => setRepDateTo(e.target.value)}
                className="w-full px-3 py-1.5 text-xs sm:text-sm border border-[#DCE6E9] rounded-lg"
              />
            </div>
          </div>

          {/* Active Report Table */}
          <section className="bg-white border border-[#DCE6E9] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#DCE6E9] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#173E48]">
                {REPORT_DEFINITIONS.find((r) => r.id === activeReport)?.title}
              </h3>
              <span className="text-xs text-[#71858A]">
                Calculated live from current inventory balances
              </span>
            </div>

            <div className="max-h-[520px] overflow-auto ayksa-scroll">
              {activeReport === 'current' &&
                (currentStockRows.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#71858A]">
                    No products in inventory yet.
                  </div>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 z-10 bg-[#F3F8FA] border-b border-[#DCE6E9] text-xs text-[#71858A]">
                      <tr>
                        <th className="text-left px-4 py-3 font-semibold">SKU</th>
                        <th className="text-left px-3 py-3 font-semibold">Product</th>
                        <th className="text-left px-3 py-3 font-semibold">Category</th>
                        <th className="text-right px-3 py-3 font-semibold">Physical</th>
                        <th className="text-right px-3 py-3 font-semibold">Reserved</th>
                        <th className="text-right px-3 py-3 font-semibold">Available</th>
                        <th className="text-right px-3 py-3 font-semibold">Min Level</th>
                        <th className="text-left px-4 py-3 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCE6E9] tabular-nums">
                      {currentStockRows.map((s) => (
                        <tr key={s.product.id}>
                          <td className="px-4 py-3 font-mono-tabular text-xs font-semibold text-[#064B55]">
                            {s.product.sku}
                          </td>
                          <td className="px-3 py-3 font-medium text-[#173E48]">
                            {s.product.name}
                          </td>
                          <td className="px-3 py-3 text-xs text-[#71858A]">
                            {s.product.category}
                          </td>
                          <td className="px-3 py-3 text-right">
                            {formatNumber(s.physicalStock)}
                          </td>
                          <td className="px-3 py-3 text-right text-[#71858A]">
                            {formatNumber(s.reservedStock)}
                          </td>
                          <td className="px-3 py-3 text-right font-bold text-[#064B55]">
                            {formatNumber(s.availableStock)}
                          </td>
                          <td className="px-3 py-3 text-right text-[#71858A]">
                            {formatNumber(s.product.minimumStockLevel)}
                          </td>
                          <td className="px-4 py-3">
                            <StatusIndicator status={s.healthStatus} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ))}

              {activeReport === 'warehouse' &&
                (warehouseReportRows.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#71858A]">
                    No warehouse stock records available yet.
                  </div>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 z-10 bg-[#F3F8FA] border-b border-[#DCE6E9] text-xs text-[#71858A]">
                      <tr>
                        <th className="text-left px-4 py-3 font-semibold">Warehouse</th>
                        <th className="text-left px-3 py-3 font-semibold">SKU</th>
                        <th className="text-left px-3 py-3 font-semibold">Product</th>
                        <th className="text-right px-3 py-3 font-semibold">Physical</th>
                        <th className="text-right px-3 py-3 font-semibold">Reserved</th>
                        <th className="text-right px-3 py-3 font-semibold">Available</th>
                        <th className="text-right px-3 py-3 font-semibold">In Transit</th>
                        <th className="text-right px-4 py-3 font-semibold">Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCE6E9] tabular-nums">
                      {warehouseReportRows.map((r, i) => (
                        <tr key={`${r.warehouseCode}-${r.sku}-${i}`}>
                          <td className="px-4 py-3 font-medium text-[#173E48]">
                            {r.warehouseName}{' '}
                            <span className="text-xs text-[#71858A]">({r.warehouseCode})</span>
                          </td>
                          <td className="px-3 py-3 font-mono-tabular text-xs text-[#064B55]">
                            {r.sku}
                          </td>
                          <td className="px-3 py-3">{r.productName}</td>
                          <td className="px-3 py-3 text-right">{formatNumber(r.physical)}</td>
                          <td className="px-3 py-3 text-right text-[#71858A]">
                            {formatNumber(r.reserved)}
                          </td>
                          <td className="px-3 py-3 text-right font-bold text-[#064B55]">
                            {formatNumber(r.available)}
                          </td>
                          <td className="px-3 py-3 text-right text-[#0E6670]">
                            {formatNumber(r.inTransit)}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold">
                            {formatINR(r.value)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ))}

              {activeReport === 'low-stock' &&
                (lowStockRows.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#71858A]">
                    No products are currently at or below their minimum stock level.
                  </div>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 z-10 bg-[#F3F8FA] border-b border-[#DCE6E9] text-xs text-[#71858A]">
                      <tr>
                        <th className="text-left px-4 py-3 font-semibold">SKU</th>
                        <th className="text-left px-3 py-3 font-semibold">Product</th>
                        <th className="text-right px-3 py-3 font-semibold">Available</th>
                        <th className="text-right px-3 py-3 font-semibold">Physical</th>
                        <th className="text-right px-3 py-3 font-semibold">Min Threshold</th>
                        <th className="text-right px-3 py-3 font-semibold">Shortfall</th>
                        <th className="text-left px-4 py-3 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCE6E9] tabular-nums">
                      {lowStockRows.map((s) => (
                        <tr key={s.product.id}>
                          <td className="px-4 py-3 font-mono-tabular text-xs font-semibold text-[#064B55]">
                            {s.product.sku}
                          </td>
                          <td className="px-3 py-3 font-medium text-[#173E48]">
                            {s.product.name}
                          </td>
                          <td className="px-3 py-3 text-right font-bold text-amber-700">
                            {formatNumber(s.availableStock)}
                          </td>
                          <td className="px-3 py-3 text-right">
                            {formatNumber(s.physicalStock)}
                          </td>
                          <td className="px-3 py-3 text-right">
                            {formatNumber(s.product.minimumStockLevel)}
                          </td>
                          <td className="px-3 py-3 text-right font-semibold text-red-700">
                            {formatNumber(
                              Math.max(0, s.product.minimumStockLevel - s.availableStock)
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <StatusIndicator status={s.healthStatus} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ))}

              {activeReport === 'movement' &&
                (reportMovements.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#71858A]">
                    No stock movements match the selected filters.
                  </div>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 z-10 bg-[#F3F8FA] border-b border-[#DCE6E9] text-xs text-[#71858A]">
                      <tr>
                        <th className="text-left px-4 py-3 font-semibold">Date</th>
                        <th className="text-left px-3 py-3 font-semibold">Reference</th>
                        <th className="text-left px-3 py-3 font-semibold">SKU</th>
                        <th className="text-left px-3 py-3 font-semibold">Warehouse</th>
                        <th className="text-left px-3 py-3 font-semibold">Type</th>
                        <th className="text-right px-3 py-3 font-semibold">In</th>
                        <th className="text-right px-3 py-3 font-semibold">Out</th>
                        <th className="text-right px-4 py-3 font-semibold">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCE6E9] tabular-nums">
                      {reportMovements.map((m) => (
                        <tr key={m.id}>
                          <td className="px-4 py-3 text-xs text-[#71858A]">
                            {formatDate(m.date)}
                          </td>
                          <td className="px-3 py-3 font-mono-tabular text-xs text-[#0E6670]">
                            {m.referenceNumber}
                          </td>
                          <td className="px-3 py-3 font-mono-tabular text-xs">
                            {m.sku}
                          </td>
                          <td className="px-3 py-3 text-xs text-[#71858A]">
                            {m.warehouseName}
                          </td>
                          <td className="px-3 py-3 text-xs font-medium">
                            {m.movementType}
                          </td>
                          <td className="px-3 py-3 text-right text-emerald-700 font-semibold">
                            {m.quantityIn > 0 ? `+${m.quantityIn}` : '—'}
                          </td>
                          <td className="px-3 py-3 text-right text-red-700 font-semibold">
                            {m.quantityOut > 0 ? `-${m.quantityOut}` : '—'}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold">
                            {formatNumber(m.balanceAfter)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ))}

              {activeReport === 'valuation' &&
                (currentStockRows.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#71858A]">
                    No inventory items available for valuation yet.
                  </div>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 z-10 bg-[#F3F8FA] border-b border-[#DCE6E9] text-xs text-[#71858A]">
                      <tr>
                        <th className="text-left px-4 py-3 font-semibold">SKU</th>
                        <th className="text-left px-3 py-3 font-semibold">Product</th>
                        <th className="text-right px-3 py-3 font-semibold">Physical</th>
                        <th className="text-right px-3 py-3 font-semibold">In Transit</th>
                        <th className="text-right px-3 py-3 font-semibold">Weighted Avg Cost</th>
                        <th className="text-right px-3 py-3 font-semibold">Selling Price</th>
                        <th className="text-right px-3 py-3 font-semibold">Inventory Value</th>
                        <th className="text-right px-4 py-3 font-semibold">Retail Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCE6E9] tabular-nums">
                      {currentStockRows.map((s) => (
                        <tr key={s.product.id}>
                          <td className="px-4 py-3 font-mono-tabular text-xs font-semibold text-[#064B55]">
                            {s.product.sku}
                          </td>
                          <td className="px-3 py-3 font-medium text-[#173E48]">
                            {s.product.name}
                          </td>
                          <td className="px-3 py-3 text-right">
                            {formatNumber(s.physicalStock)}
                          </td>
                          <td className="px-3 py-3 text-right text-[#0E6670]">
                            {formatNumber(s.inTransitStock)}
                          </td>
                          <td className="px-3 py-3 text-right">
                            {formatINR(s.product.averageCost)}
                          </td>
                          <td className="px-3 py-3 text-right">
                            {formatINR(s.product.sellingPrice)}
                          </td>
                          <td className="px-3 py-3 text-right font-bold text-[#064B55]">
                            {formatINR(s.stockValue)}
                          </td>
                          <td className="px-4 py-3 text-right text-[#71858A]">
                            {formatINR(
                              (s.physicalStock + s.inTransitStock) * s.product.sellingPrice
                            )}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-[#F3F8FA] font-bold text-[#064B55]">
                        <td colSpan={6} className="px-4 py-3 text-right">
                          Total Valuation
                        </td>
                        <td className="px-3 py-3 text-right">
                          {formatINR(
                            currentStockRows.reduce((a, b) => a + b.stockValue, 0)
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {formatINR(
                            currentStockRows.reduce(
                              (a, b) =>
                                a +
                                (b.physicalStock + b.inTransitStock) * b.product.sellingPrice,
                              0
                            )
                          )}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                ))}

              {activeReport === 'marketplace' &&
                (marketplaceReportRows.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#71858A]">
                    No marketplace stock entries recorded yet.
                  </div>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 z-10 bg-[#F3F8FA] border-b border-[#DCE6E9] text-xs text-[#71858A]">
                      <tr>
                        <th className="text-left px-4 py-3 font-semibold">SKU</th>
                        <th className="text-left px-3 py-3 font-semibold">Product</th>
                        <th className="text-left px-3 py-3 font-semibold">Marketplace</th>
                        <th className="text-left px-3 py-3 font-semibold">Fulfilment Hub</th>
                        <th className="text-right px-3 py-3 font-semibold">Sent</th>
                        <th className="text-right px-3 py-3 font-semibold">Sold</th>
                        <th className="text-right px-3 py-3 font-semibold">Returned</th>
                        <th className="text-right px-3 py-3 font-semibold">Remaining</th>
                        <th className="text-left px-4 py-3 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCE6E9] tabular-nums">
                      {marketplaceReportRows.map((m) => {
                        const prod = state.products.find((p) => p.id === m.productId);
                        return (
                          <tr key={m.id}>
                            <td className="px-4 py-3 font-mono-tabular text-xs font-semibold text-[#064B55]">
                              {prod?.sku ?? '—'}
                            </td>
                            <td className="px-3 py-3 font-medium text-[#173E48]">
                              {prod?.name ?? '—'}
                            </td>
                            <td className="px-3 py-3">
                              {m.marketplace === 'Other' && m.channelLabel
                                ? m.channelLabel
                                : m.marketplace}
                            </td>
                            <td className="px-3 py-3 text-xs text-[#71858A]">
                              {m.marketplaceWarehouse ?? '—'}
                            </td>
                            <td className="px-3 py-3 text-right">
                              {formatNumber(m.sentQuantity)}
                            </td>
                            <td className="px-3 py-3 text-right">
                              {formatNumber(m.soldQuantity)}
                            </td>
                            <td className="px-3 py-3 text-right text-amber-700">
                              {formatNumber(m.returnedQuantity)}
                            </td>
                            <td className="px-3 py-3 text-right font-bold text-[#064B55]">
                              {formatNumber(getMarketplaceRemaining(m))}
                            </td>
                            <td className="px-4 py-3">
                              <StatusIndicator
                                status={m.reconciliationStatus ?? 'Pending Review'}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                ))}

              {activeReport === 'reconciliation' &&
                (reconciliationReportRows.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#71858A]">
                    No reconciliation records match the selected filters.
                  </div>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 z-10 bg-[#F3F8FA] border-b border-[#DCE6E9] text-xs text-[#71858A]">
                      <tr>
                        <th className="text-left px-4 py-3 font-semibold">Session #</th>
                        <th className="text-left px-3 py-3 font-semibold">Date</th>
                        <th className="text-left px-3 py-3 font-semibold">SKU</th>
                        <th className="text-left px-3 py-3 font-semibold">Warehouse</th>
                        <th className="text-right px-3 py-3 font-semibold">System</th>
                        <th className="text-right px-3 py-3 font-semibold">Physical</th>
                        <th className="text-right px-3 py-3 font-semibold">Phys Var</th>
                        <th className="text-right px-3 py-3 font-semibold">Mkt Var</th>
                        <th className="text-left px-3 py-3 font-semibold">Type</th>
                        <th className="text-left px-4 py-3 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCE6E9] tabular-nums">
                      {reconciliationReportRows.map((d) => {
                        const prod = state.products.find((p) => p.id === d.productId);
                        const wh = state.warehouses.find((w) => w.id === d.warehouseId);
                        return (
                          <tr key={d.id}>
                            <td className="px-4 py-3 font-mono-tabular text-xs font-semibold text-[#064B55]">
                              {d.sessionNumber}
                            </td>
                            <td className="px-3 py-3 text-xs text-[#71858A]">
                              {formatDate(d.reconciliationDate)}
                            </td>
                            <td className="px-3 py-3 font-mono-tabular text-xs">
                              {prod?.sku ?? '—'}
                            </td>
                            <td className="px-3 py-3 text-xs text-[#71858A]">
                              {wh?.name ?? '—'}
                            </td>
                            <td className="px-3 py-3 text-right">
                              {formatNumber(d.systemQuantity)}
                            </td>
                            <td className="px-3 py-3 text-right">
                              {d.physicalQuantity !== null
                                ? formatNumber(d.physicalQuantity)
                                : '—'}
                            </td>
                            <td
                              className={`px-3 py-3 text-right font-semibold ${
                                d.physicalVariance < 0
                                  ? 'text-red-700'
                                  : d.physicalVariance > 0
                                    ? 'text-amber-700'
                                    : 'text-[#71858A]'
                              }`}
                            >
                              {d.physicalVariance > 0
                                ? `+${d.physicalVariance}`
                                : d.physicalVariance}
                            </td>
                            <td
                              className={`px-3 py-3 text-right font-semibold ${
                                d.marketplaceVariance !== 0
                                  ? 'text-amber-700'
                                  : 'text-[#71858A]'
                              }`}
                            >
                              {d.marketplaceVariance > 0
                                ? `+${d.marketplaceVariance}`
                                : d.marketplaceVariance}
                            </td>
                            <td className="px-3 py-3 text-xs font-medium">
                              {d.discrepancyType}
                            </td>
                            <td className="px-4 py-3">
                              <StatusIndicator status={d.investigationStatus} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                ))}
            </div>
          </section>
        </div>
      )}

      {/* Immutable Transaction Detail Drawer */}
      {selectedMovement && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#064B55]/35 backdrop-blur-[1px]">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-white h-full border-l border-[#DCE6E9] shadow-xl flex flex-col"
          >
            <div className="px-6 py-4 border-b border-[#DCE6E9] flex items-center justify-between shrink-0">
              <div>
                <p className="text-xs font-mono-tabular font-semibold text-[#0E6670]">
                  {selectedMovement.referenceNumber}
                </p>
                <h3 className="text-base font-semibold text-[#173E48]">
                  Movement Audit Record
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMovement(null)}
                className="p-1.5 rounded-lg text-[#71858A] hover:bg-[#F3F8FA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-sm flex-1 min-h-0 overflow-y-auto ayksa-scroll">
              <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[#F3F8FA] border border-[#DCE6E9] text-xs text-[#71858A]">
                <Info className="h-4 w-4 text-[#0E6670] shrink-0 mt-0.5" />
                <span>
                  Stock movement records are permanent audit logs and cannot be edited or deleted.
                </span>
              </div>

              <dl className="divide-y divide-[#DCE6E9] text-xs">
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#71858A]">Date & Time</dt>
                  <dd className="font-medium text-[#173E48] text-right">
                    {formatDateTime(selectedMovement.date)}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#71858A]">Movement Type</dt>
                  <dd className="font-semibold text-[#064B55] text-right">
                    {selectedMovement.movementType}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#71858A]">Product</dt>
                  <dd className="font-medium text-[#173E48] text-right">
                    {selectedMovement.productName} ({selectedMovement.sku})
                  </dd>
                </div>
                {selectedMovement.variant && (
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-[#71858A]">Variant</dt>
                    <dd className="font-medium text-[#173E48] text-right">
                      {selectedMovement.variant}
                    </dd>
                  </div>
                )}
                {selectedMovement.batchNumber && (
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-[#71858A]">Batch Number</dt>
                    <dd className="font-mono-tabular font-medium text-[#064B55] text-right">
                      {selectedMovement.batchNumber}
                    </dd>
                  </div>
                )}
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#71858A]">Warehouse / Channel</dt>
                  <dd className="font-medium text-[#173E48] text-right">
                    {selectedMovement.warehouseName}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#71858A]">Quantity In</dt>
                  <dd className="font-semibold text-emerald-700 tabular-nums">
                    +{formatNumber(selectedMovement.quantityIn)}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#71858A]">Quantity Out</dt>
                  <dd className="font-semibold text-red-700 tabular-nums">
                    -{formatNumber(selectedMovement.quantityOut)}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#71858A]">Balance After</dt>
                  <dd className="font-bold text-[#173E48] tabular-nums">
                    {formatNumber(selectedMovement.balanceAfter)}
                  </dd>
                </div>
                {selectedMovement.unitCost !== undefined && (
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-[#71858A]">Unit Cost</dt>
                    <dd className="font-medium text-[#173E48] tabular-nums">
                      {formatINR(selectedMovement.unitCost)}
                    </dd>
                  </div>
                )}
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#71858A]">Created By</dt>
                  <dd className="font-medium text-[#173E48] text-right">
                    {selectedMovement.createdBy}
                  </dd>
                </div>
                {selectedMovement.approvedBy && (
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-[#71858A]">Approved By</dt>
                    <dd className="font-medium text-emerald-700 text-right">
                      {selectedMovement.approvedBy}
                    </dd>
                  </div>
                )}
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#71858A]">Notes</dt>
                  <dd className="text-[#173E48] text-right">
                    {selectedMovement.notes || '—'}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
