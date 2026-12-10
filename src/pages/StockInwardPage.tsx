import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { useInventory } from '../context/InventoryContext';
import { calculateWeightedAverageCost } from '../services/stockEngine';
import { GRN } from '../types/inventory';
import {
  formatDate,
  formatINR,
  formatNumber,
  generateReferenceNumber,
  toInputDate,
} from '../utils/formatters';

interface GRNRowDraft {
  key: string;
  productId: string;
  batchNumber: string;
  receivedQuantity: string;
  unitCost: string;
}

interface ParsedExcelRow {
  rowNumber: number;
  sku: string;
  batchNumber: string;
  warehouseNameOrCode: string;
  supplierName: string;
  invoiceNumber: string;
  receivedDate: string;
  receivedQuantity: number;
  unitCost: number;
  notes: string;
  productId?: string;
  warehouseId?: string;
  errors: string[];
}

export function StockInwardPage() {
  const {
    state,
    currentUser,
    pendingInwardProductId,
    clearPendingInwardProductId,
    createWarehouse,
    saveDraftGRN,
    confirmGRNById,
    saveAndConfirmGRN,
    logImportBatch,
    pushToast,
  } = useInventory();

  const [mode, setMode] = useState<'form' | 'excel' | 'history'>('form');

  // Form state
  const [editingGrnId, setEditingGrnId] = useState<string | undefined>(undefined);
  const [grnNumber, setGrnNumber] = useState(() =>
    generateReferenceNumber(
      'GRN',
      state.grns.map((g) => g.grnNumber)
    )
  );
  const [receivedDate, setReceivedDate] = useState(toInputDate());
  const [supplierName, setSupplierName] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [warehouseId, setWarehouseId] = useState(state.warehouses[0]?.id ?? '');
  const [notes, setNotes] = useState('');
  const [rows, setRows] = useState<GRNRowDraft[]>([
    {
      key: 'row-1',
      productId: state.products[0]?.id ?? '',
      batchNumber: `BATCH-${new Date().toISOString().slice(2, 7).replace('-', '')}-01`,
      receivedQuantity: '25',
      unitCost: String(state.products[0]?.averageCost ?? 0),
    },
  ]);

  // Modals
  const [previewGrn, setPreviewGrn] = useState<GRN | null>(null);
  const [previewUnsaved, setPreviewUnsaved] = useState(false);
  const [confirmGrnModal, setConfirmGrnModal] = useState<{
    open: boolean;
    existingGrnId?: string;
  }>({ open: false });

  // Excel import state
  const [excelFileName, setExcelFileName] = useState<string | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedExcelRow[]>([]);
  const [confirmImportOpen, setConfirmImportOpen] = useState(false);

  // Inline quick warehouse creation when empty
  const [quickWhName, setQuickWhName] = useState('');
  const [quickWhCode, setQuickWhCode] = useState('');
  const [quickWhLocation, setQuickWhLocation] = useState('');

  useEffect(() => {
    if ((!warehouseId || !state.warehouses.some((w) => w.id === warehouseId)) && state.warehouses.length > 0) {
      setWarehouseId(state.warehouses[0].id);
    }
  }, [warehouseId, state.warehouses]);

  useEffect(() => {
    if (!pendingInwardProductId) return;
    const prod = state.products.find((p) => p.id === pendingInwardProductId);
    if (prod) {
      setMode('form');
      setEditingGrnId(undefined);
      setRows([
        {
          key: `row-inw-${Date.now()}`,
          productId: prod.id,
          batchNumber: `BATCH-${new Date().toISOString().slice(2, 7).replace('-', '')}-01`,
          receivedQuantity: String(
            prod.expectedQuantity && prod.expectedQuantity > 0
              ? prod.expectedQuantity
              : 25
          ),
          unitCost: String(prod.averageCost),
        },
      ]);
    }
    clearPendingInwardProductId();
  }, [pendingInwardProductId, state.products, clearPendingInwardProductId]);

  useEffect(() => {
    if (state.products.length === 0) return;
    const firstProd = state.products[0];
    setRows((prev) =>
      prev.some((r) => !r.productId)
        ? prev.map((r) =>
            r.productId
              ? r
              : {
                  ...r,
                  productId: firstProd.id,
                  unitCost: String(firstProd.averageCost),
                }
          )
        : prev
    );
  }, [state.products]);

  const resetForm = () => {
    setEditingGrnId(undefined);
    setGrnNumber(
      generateReferenceNumber(
        'GRN',
        state.grns.map((g) => g.grnNumber)
      )
    );
    setReceivedDate(toInputDate());
    setSupplierName('');
    setInvoiceNumber('');
    setWarehouseId(state.warehouses[0]?.id ?? '');
    setNotes('');
    setRows([
      {
        key: `row-${Date.now()}`,
        productId: state.products[0]?.id ?? '',
        batchNumber: `BATCH-${new Date().toISOString().slice(2, 7).replace('-', '')}-01`,
        receivedQuantity: '25',
        unitCost: String(state.products[0]?.averageCost ?? 0),
      },
    ]);
  };

  const loadDraftIntoForm = (grn: GRN) => {
    setEditingGrnId(grn.id);
    setGrnNumber(grn.grnNumber);
    setReceivedDate(grn.receivedDate);
    setSupplierName(grn.supplierName);
    setInvoiceNumber(grn.invoiceNumber);
    setWarehouseId(grn.warehouseId);
    setNotes(grn.notes);
    setRows(
      grn.items.map((item, idx) => ({
        key: `row-${idx}-${item.id}`,
        productId: item.productId,
        batchNumber: item.batchNumber ?? '',
        receivedQuantity: String(item.receivedQuantity),
        unitCost: String(item.unitCost),
      }))
    );
    setMode('form');
  };

  const addRow = () => {
    const firstProd = state.products[0];
    setRows((prev) => [
      ...prev,
      {
        key: `row-${Date.now()}-${Math.random()}`,
        productId: firstProd?.id ?? '',
        batchNumber: '',
        receivedQuantity: '10',
        unitCost: String(firstProd?.averageCost ?? 0),
      },
    ]);
  };

  const removeRow = (key: string) => {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((r) => r.key !== key));
  };

  const updateRow = (key: string, patch: Partial<GRNRowDraft>) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.key !== key) return r;
        const next = { ...r, ...patch };
        if (patch.productId && patch.unitCost === undefined) {
          const prod = state.products.find((p) => p.id === patch.productId);
          if (prod) next.unitCost = String(prod.averageCost);
        }
        return next;
      })
    );
  };

  const formGrandTotal = useMemo(() => {
    return rows.reduce((acc, r) => {
      const q = Number(r.receivedQuantity) || 0;
      const c = Number(r.unitCost) || 0;
      return acc + q * c;
    }, 0);
  }, [rows]);

  const buildFormPayload = () => ({
    id: editingGrnId,
    grnNumber,
    receivedDate,
    supplierName,
    invoiceNumber,
    warehouseId,
    notes,
    items: rows.map((r) => ({
      productId: r.productId,
      batchNumber: r.batchNumber.trim() || undefined,
      receivedQuantity: Number(r.receivedQuantity),
      unitCost: Number(r.unitCost),
    })),
  });

  const handleSaveDraft = () => {
    const saved = saveDraftGRN(buildFormPayload());
    if (saved) {
      resetForm();
      setMode('history');
    }
  };

  const handleOpenPreviewFromForm = () => {
    if (!supplierName.trim() || !invoiceNumber.trim() || !warehouseId) {
      pushToast({
        type: 'error',
        title: 'Incomplete GRN',
        message: 'Fill in supplier name, invoice number, and warehouse to preview.',
      });
      return;
    }
    const items = rows.map((r, idx) => ({
      id: `preview-${idx}`,
      productId: r.productId,
      batchNumber: r.batchNumber.trim() || undefined,
      receivedQuantity: Number(r.receivedQuantity) || 0,
      unitCost: Number(r.unitCost) || 0,
    }));
    if (items.some((i) => !i.productId || i.receivedQuantity <= 0 || i.unitCost < 0)) {
      pushToast({
        type: 'error',
        title: 'Invalid Product Rows',
        message: 'Every row must have a product, quantity > 0, and non-negative unit cost.',
      });
      return;
    }

    setPreviewUnsaved(true);
    setPreviewGrn({
      id: editingGrnId ?? 'preview',
      grnNumber,
      receivedDate,
      supplierName,
      invoiceNumber,
      warehouseId,
      notes,
      status: 'Draft',
      items,
      createdBy: 'Current User',
      createdAt: new Date().toISOString(),
    });
  };

  const handleConfirmFormGRN = () => {
    const ok = saveAndConfirmGRN(buildFormPayload());
    setConfirmGrnModal({ open: false });
    if (ok) {
      resetForm();
      setMode('history');
    }
  };

  const handleConfirmExistingDraft = (grnId: string) => {
    const ok = confirmGRNById(grnId);
    setConfirmGrnModal({ open: false });
    if (ok) {
      setPreviewGrn(null);
    }
  };

  // Excel Download Template
  const handleDownloadTemplate = () => {
    const templateRows = [
      {
        SKU: 'TUN-E01',
        BatchNumber: 'BATCH-E01-2612B',
        Warehouse: 'Main Warehouse',
        SupplierName: 'Shenzhen Acoustics Pvt Ltd',
        InvoiceNumber: 'INV-2026-101',
        ReceivedDate: toInputDate(),
        ReceivedQuantity: 50,
        UnitPurchaseCost: 480,
        Notes: 'Sample inward batch for E01',
      },
      {
        SKU: 'TUN-E02',
        BatchNumber: 'BATCH-E02-2612B',
        Warehouse: 'Chennai Warehouse',
        SupplierName: 'Tunez Audio Distribution',
        InvoiceNumber: 'INV-2026-102',
        ReceivedDate: toInputDate(),
        ReceivedQuantity: 40,
        UnitPurchaseCost: 505,
        Notes: 'Restocking Chennai hub',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(templateRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'GRN_Import_Template');
    XLSX.writeFile(wb, 'ayksa-grn-import-template.xlsx');
    pushToast({
      type: 'info',
      title: 'Template downloaded',
      message: 'Fill in SKUs, warehouses, quantities, and purchase costs, then upload.',
    });
  };

  // Excel Upload & Validation
  const handleExcelUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExcelFileName(file.name);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
        const rawJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, {
          defval: '',
        });

        if (rawJson.length === 0) {
          pushToast({
            type: 'error',
            title: 'Empty Spreadsheet',
            message: 'No data rows were found in the uploaded file.',
          });
          setParsedRows([]);
          return;
        }

        const validated: ParsedExcelRow[] = rawJson.map((raw, idx) => {
          const errors: string[] = [];
          const sku = String(raw.SKU ?? raw.sku ?? '').trim().toUpperCase();
          const batchNumber = String(
            raw.BatchNumber ?? raw.Batch ?? raw.batch ?? ''
          ).trim();
          const whKey = String(
            raw.Warehouse ?? raw.warehouse ?? raw.WarehouseCode ?? ''
          ).trim();
          const supplier = String(
            raw.SupplierName ?? raw.Supplier ?? raw.supplier ?? ''
          ).trim();
          const invoice = String(
            raw.InvoiceNumber ?? raw.Invoice ?? raw.invoice ?? ''
          ).trim();
          const rDate = String(raw.ReceivedDate ?? raw.Date ?? toInputDate()).trim();
          const qty = Number(raw.ReceivedQuantity ?? raw.Quantity ?? 0);
          const cost = Number(raw.UnitPurchaseCost ?? raw.UnitCost ?? raw.Cost ?? -1);
          const rowNotes = String(raw.Notes ?? raw.notes ?? '').trim();

          const matchedProduct = state.products.find(
            (p) => p.sku.toUpperCase() === sku
          );
          if (!sku) errors.push('Missing SKU');
          else if (!matchedProduct) errors.push(`Unknown SKU "${sku}"`);

          const matchedWh = state.warehouses.find(
            (w) =>
              w.name.toLowerCase() === whKey.toLowerCase() ||
              w.code.toLowerCase() === whKey.toLowerCase()
          );
          if (!whKey) errors.push('Missing Warehouse');
          else if (!matchedWh) errors.push(`Unknown Warehouse "${whKey}"`);

          if (!supplier) errors.push('Missing SupplierName');
          if (!invoice) errors.push('Missing InvoiceNumber');
          if (!Number.isFinite(qty) || qty <= 0) {
            errors.push('ReceivedQuantity must be > 0');
          }
          if (!Number.isFinite(cost) || cost < 0) {
            errors.push('UnitPurchaseCost must be >= 0');
          }

          return {
            rowNumber: idx + 2,
            sku,
            batchNumber,
            warehouseNameOrCode: whKey,
            supplierName: supplier,
            invoiceNumber: invoice,
            receivedDate: rDate || toInputDate(),
            receivedQuantity: qty,
            unitCost: cost,
            notes: rowNotes,
            productId: matchedProduct?.id,
            warehouseId: matchedWh?.id,
            errors,
          };
        });

        setParsedRows(validated);
      } catch {
        pushToast({
          type: 'error',
          title: 'File Parse Error',
          message: 'Could not read the uploaded Excel/CSV file.',
        });
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const validExcelRows = useMemo(
    () => parsedRows.filter((r) => r.errors.length === 0),
    [parsedRows]
  );
  const invalidExcelRows = useMemo(
    () => parsedRows.filter((r) => r.errors.length > 0),
    [parsedRows]
  );

  const handleConfirmExcelImport = () => {
    if (invalidExcelRows.length > 0 || validExcelRows.length === 0) return;

    // Group valid rows by Warehouse + Supplier + Invoice so each invoice becomes a clean GRN
    const groups = new Map<string, ParsedExcelRow[]>();
    for (const row of validExcelRows) {
      const key = `${row.warehouseId}__${row.supplierName}__${row.invoiceNumber}`;
      const list = groups.get(key) ?? [];
      list.push(row);
      groups.set(key, list);
    }

    let successCount = 0;
    for (const groupRows of groups.values()) {
      const first = groupRows[0];
      const ok = saveAndConfirmGRN({
        receivedDate: first.receivedDate,
        supplierName: first.supplierName,
        invoiceNumber: first.invoiceNumber,
        warehouseId: first.warehouseId!,
        notes: first.notes || `Bulk imported from ${excelFileName ?? 'Excel'}`,
        items: groupRows.map((r) => ({
          productId: r.productId!,
          batchNumber: r.batchNumber || undefined,
          receivedQuantity: r.receivedQuantity,
          unitCost: r.unitCost,
        })),
      });
      if (ok) successCount += 1;
    }

    setConfirmImportOpen(false);
    if (successCount > 0) {
      logImportBatch({
        importType: 'GRN Inward',
        fileName: excelFileName ?? 'grn-import.xlsx',
        totalRows: parsedRows.length,
        createdCount: successCount,
        updatedCount: 0,
        skippedCount: 0,
        rejectedCount: invalidExcelRows.length,
        notes: `Created and confirmed ${successCount} GRN(s) from ${validExcelRows.length} rows`,
      });
      setParsedRows([]);
      setExcelFileName(null);
      setMode('history');
    }
  };

  return (
    <div className="space-y-5">
      {/* Mode Switcher */}
      <div className="lg:sticky lg:top-0 lg:z-20 lg:bg-[#F3F8FA]/95 lg:backdrop-blur-xs lg:-mx-7 lg:px-7 lg:-mt-7 lg:pt-5 lg:pb-3.5 lg:border-b lg:border-[#DCE6E9]/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="inline-flex items-center p-1 bg-white border border-[#DCE6E9] rounded-xl self-start max-w-full overflow-x-auto ayksa-scroll">
          <button
            type="button"
            onClick={() => setMode('form')}
            className={`px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              mode === 'form'
                ? 'bg-[#064B55] text-white'
                : 'text-[#71858A] hover:text-[#173E48]'
            }`}
          >
            {editingGrnId ? 'Edit Draft GRN' : 'Create GRN'}
          </button>
          <button
            type="button"
            onClick={() => setMode('excel')}
            className={`px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              mode === 'excel'
                ? 'bg-[#064B55] text-white'
                : 'text-[#71858A] hover:text-[#173E48]'
            }`}
          >
            Excel Bulk Import
          </button>
          <button
            type="button"
            onClick={() => setMode('history')}
            className={`px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              mode === 'history'
                ? 'bg-[#064B55] text-white'
                : 'text-[#71858A] hover:text-[#173E48]'
            }`}
          >
            GRN Register ({state.grns.length})
          </button>
        </div>

        {editingGrnId && mode === 'form' && (
          <button
            type="button"
            onClick={resetForm}
            className="text-xs font-medium text-[#0E6670] hover:underline self-start sm:self-auto"
          >
            + Start New GRN Instead
          </button>
        )}
      </div>

      {/* CREATE / EDIT GRN FORM */}
      {mode === 'form' && (
        <section className="bg-white border border-[#DCE6E9] rounded-xl p-5 sm:p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#DCE6E9]">
            <div>
              <h2 className="text-base font-semibold text-[#173E48]">
                Goods Received Note (GRN)
              </h2>
              <p className="text-xs text-[#71858A]">
                Draft GRNs do not alter stock. Confirming updates warehouse physical stock and moving weighted average cost.
              </p>
            </div>
            <span className="font-mono-tabular text-sm font-semibold text-[#064B55] bg-[#F3F8FA] border border-[#DCE6E9] px-3 py-1.5 rounded-lg self-start">
              {grnNumber}
            </span>
          </div>

          {/* Header Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#173E48] mb-1">
                Received Date *
              </label>
              <input
                type="date"
                required
                value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#173E48] mb-1">
                Supplier Name *
              </label>
              <input
                type="text"
                required
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="e.g., Shenzhen Acoustics Pvt Ltd"
                className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#173E48] mb-1">
                Invoice Number *
              </label>
              <input
                type="text"
                required
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="e.g., INV-2026-9921"
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#173E48] mb-1">
                Destination Warehouse *
              </label>
              <select
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg bg-white focus:outline-none focus:border-[#0E6670]"
              >
                {state.warehouses.length === 0 ? (
                  <option value="">No warehouses created yet</option>
                ) : (
                  state.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.code})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {state.warehouses.length === 0 && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5">
              <p className="text-xs font-semibold text-amber-900">
                Create a destination warehouse before confirming this GRN
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  type="text"
                  value={quickWhName}
                  onChange={(e) => setQuickWhName(e.target.value)}
                  placeholder="Warehouse Name (e.g., Main Hub)"
                  className="px-3 py-1.5 text-xs border border-amber-300 rounded-lg bg-white"
                />
                <input
                  type="text"
                  value={quickWhCode}
                  onChange={(e) => setQuickWhCode(e.target.value.toUpperCase())}
                  placeholder="Code (e.g., WH-01)"
                  className="px-3 py-1.5 text-xs font-mono-tabular border border-amber-300 rounded-lg bg-white"
                />
                <input
                  type="text"
                  value={quickWhLocation}
                  onChange={(e) => setQuickWhLocation(e.target.value)}
                  placeholder="Location (e.g., Bengaluru)"
                  className="px-3 py-1.5 text-xs border border-amber-300 rounded-lg bg-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    const created = createWarehouse({
                      name: quickWhName,
                      code: quickWhCode,
                      location: quickWhLocation,
                    });
                    if (created) {
                      setQuickWhName('');
                      setQuickWhCode('');
                      setQuickWhLocation('');
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#064B55] text-white hover:bg-[#0E6670]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Warehouse</span>
                </button>
              </div>
            </div>
          )}

          {/* Product Line Items */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#173E48]">Product Line Items</h3>
              <button
                type="button"
                onClick={addRow}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCE6E9] text-[#0E6670] hover:bg-[#F3F8FA]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Product Row</span>
              </button>
            </div>

            <div className="border border-[#DCE6E9] rounded-xl max-h-[380px] overflow-auto ayksa-scroll">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-[#F3F8FA] border-b border-[#DCE6E9] text-xs text-[#71858A]">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-semibold">Product *</th>
                    <th className="text-left px-3 py-2.5 font-semibold w-40">
                      Batch Number
                    </th>
                    <th className="text-right px-3 py-2.5 font-semibold w-32">
                      Received Qty *
                    </th>
                    <th className="text-right px-3 py-2.5 font-semibold w-36">
                      Unit Cost (INR) *
                    </th>
                    <th className="text-right px-3 py-2.5 font-semibold w-32">
                      Line Total
                    </th>
                    <th className="text-right px-3 py-2.5 font-semibold w-16">
                      Remove
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE6E9]">
                  {rows.map((row) => {
                    const lineTotal =
                      (Number(row.receivedQuantity) || 0) * (Number(row.unitCost) || 0);
                    return (
                      <tr key={row.key}>
                        <td className="px-4 py-2.5">
                          <select
                            value={row.productId}
                            onChange={(e) =>
                              updateRow(row.key, { productId: e.target.value })
                            }
                            className="w-full min-w-[200px] px-3 py-1.5 text-sm border border-[#DCE6E9] rounded-lg bg-white focus:outline-none focus:border-[#0E6670]"
                          >
                            {state.products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.sku} — {p.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="text"
                            value={row.batchNumber}
                            onChange={(e) =>
                              updateRow(row.key, { batchNumber: e.target.value })
                            }
                            placeholder="BATCH-01"
                            className="w-full px-2.5 py-1.5 text-xs font-mono-tabular border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="number"
                            min="1"
                            step="1"
                            value={row.receivedQuantity}
                            onChange={(e) =>
                              updateRow(row.key, { receivedQuantity: e.target.value })
                            }
                            className="w-full px-3 py-1.5 text-sm text-right tabular-nums border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={row.unitCost}
                            onChange={(e) =>
                              updateRow(row.key, { unitCost: e.target.value })
                            }
                            className="w-full px-3 py-1.5 text-sm text-right tabular-nums border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                          />
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-[#173E48]">
                          {formatINR(lineTotal)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            disabled={rows.length <= 1}
                            onClick={() => removeRow(row.key)}
                            className="p-1.5 rounded-lg text-[#71858A] hover:text-red-600 hover:bg-red-50 disabled:opacity-30"
                            title="Remove row"
                            aria-label="Remove product row"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Notes + Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-end">
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#173E48] mb-1">
                Notes
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional QC inspection or delivery remarks"
                className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
              />
            </div>
            <div className="bg-[#F3F8FA] border border-[#DCE6E9] rounded-lg px-4 py-2.5 flex items-center justify-between">
              <span className="text-xs font-medium text-[#71858A]">Total GRN Value</span>
              <span className="text-base font-bold text-[#064B55] tabular-nums">
                {formatINR(formGrandTotal)}
              </span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-4 border-t border-[#DCE6E9] flex flex-wrap items-center justify-between gap-2.5">
            {!currentUser.canConfirmGRN ? (
              <p className="text-xs text-amber-700">
                Signed in as {currentUser.role}: you can save Draft GRNs; Admin or Manager confirmation is required to update physical stock.
              </p>
            ) : (
              <span />
            )}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleOpenPreviewFromForm}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg border border-[#DCE6E9] text-[#173E48] hover:bg-[#F3F8FA]"
              >
                <Eye className="h-4 w-4 text-[#0E6670]" />
                <span>Preview</span>
              </button>
              <button
                type="button"
                onClick={handleSaveDraft}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-[#0E6670] text-[#0E6670] hover:bg-[#F3F8FA]"
              >
                Save Draft
              </button>
              <button
                type="button"
                onClick={() => setConfirmGrnModal({ open: true })}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0]"
              >
                Confirm GRN
              </button>
            </div>
          </div>
        </section>
      )}

      {/* EXCEL BULK IMPORT */}
      {mode === 'excel' && (
        <section className="bg-white border border-[#DCE6E9] rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#DCE6E9]">
            <div>
              <h2 className="text-base font-semibold text-[#173E48]">
                Excel / CSV Stock Inward Upload
              </h2>
              <p className="text-xs text-[#71858A]">
                Download the template, fill received quantities and purchase costs, validate rows, and confirm import.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#DCE6E9] text-[#173E48] hover:bg-[#F3F8FA]"
              >
                <Download className="h-3.5 w-3.5 text-[#0E6670]" />
                <span>Download Template</span>
              </button>
              <label className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0] cursor-pointer">
                <Upload className="h-3.5 w-3.5" />
                <span>Upload File</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleExcelUpload}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {parsedRows.length === 0 ? (
            <div className="py-12 px-4 text-center border border-dashed border-[#DCE6E9] rounded-xl bg-[#F3F8FA]/60">
              <FileSpreadsheet className="h-10 w-10 text-[#0E6670] mx-auto mb-3" />
              <p className="text-sm font-semibold text-[#173E48]">
                Upload an Excel (.xlsx / .xls) or CSV file
              </p>
              <p className="text-xs text-[#71858A] mt-1 max-w-md mx-auto">
                Required columns: SKU, Warehouse, SupplierName, InvoiceNumber, ReceivedDate, ReceivedQuantity, UnitPurchaseCost.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F3F8FA] border border-[#DCE6E9] rounded-lg px-4 py-3 text-xs">
                <div>
                  <span className="font-semibold text-[#173E48]">
                    File: {excelFileName}
                  </span>
                  <span className="mx-2 text-[#71858A]">·</span>
                  <span className="text-emerald-700 font-medium">
                    {validExcelRows.length} valid rows
                  </span>
                  {invalidExcelRows.length > 0 && (
                    <>
                      <span className="mx-2 text-[#71858A]">·</span>
                      <span className="text-red-700 font-semibold">
                        {invalidExcelRows.length} rows with errors
                      </span>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setParsedRows([]);
                      setExcelFileName(null);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-[#DCE6E9] bg-white text-[#173E48] hover:bg-[#F3F8FA]"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    disabled={invalidExcelRows.length > 0 || validExcelRows.length === 0}
                    onClick={() => setConfirmImportOpen(true)}
                    className="px-4 py-1.5 rounded-lg font-semibold bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0] disabled:opacity-40"
                  >
                    Confirm Import ({validExcelRows.length})
                  </button>
                </div>
              </div>

              <div className="border border-[#DCE6E9] rounded-xl max-h-[420px] overflow-auto ayksa-scroll">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 z-10 bg-[#F3F8FA] border-b border-[#DCE6E9] text-[#71858A]">
                    <tr>
                      <th className="text-left px-3 py-2.5 font-semibold">Row</th>
                      <th className="text-left px-3 py-2.5 font-semibold">SKU</th>
                      <th className="text-left px-3 py-2.5 font-semibold">Batch #</th>
                      <th className="text-left px-3 py-2.5 font-semibold">Warehouse</th>
                      <th className="text-left px-3 py-2.5 font-semibold">Supplier</th>
                      <th className="text-left px-3 py-2.5 font-semibold">Invoice</th>
                      <th className="text-right px-3 py-2.5 font-semibold">Qty</th>
                      <th className="text-right px-3 py-2.5 font-semibold">Unit Cost</th>
                      <th className="text-left px-3 py-2.5 font-semibold">Validation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE6E9]">
                    {parsedRows.map((r) => (
                      <tr
                        key={r.rowNumber}
                        className={r.errors.length > 0 ? 'bg-red-50/50' : ''}
                      >
                        <td className="px-3 py-2.5 font-mono-tabular">#{r.rowNumber}</td>
                        <td className="px-3 py-2.5 font-mono-tabular font-medium">
                          {r.sku || '—'}
                        </td>
                        <td className="px-3 py-2.5 font-mono-tabular text-[#71858A]">
                          {r.batchNumber || '—'}
                        </td>
                        <td className="px-3 py-2.5">{r.warehouseNameOrCode || '—'}</td>
                        <td className="px-3 py-2.5">{r.supplierName || '—'}</td>
                        <td className="px-3 py-2.5 font-mono-tabular">
                          {r.invoiceNumber || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          {r.receivedQuantity}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          {formatINR(r.unitCost)}
                        </td>
                        <td className="px-3 py-2.5">
                          {r.errors.length === 0 ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Valid
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-red-700 font-medium">
                              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                              {r.errors.join(', ')}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* GRN REGISTER */}
      {mode === 'history' && (
        <section className="bg-white border border-[#DCE6E9] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#DCE6E9] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#173E48]">GRN Register</h2>
              <p className="text-xs text-[#71858A]">
                Draft GRNs can be edited or confirmed. Confirmed GRNs are locked against duplicate confirmation.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setMode('form');
              }}
              className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0]"
            >
              + New GRN
            </button>
          </div>

          {state.grns.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#71858A]">
              No GRNs recorded yet. Create a Goods Received Note or import via Excel to record inward stock.
            </div>
          ) : (
            <div className="max-h-[520px] overflow-auto ayksa-scroll">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-[#F3F8FA] border-b border-[#DCE6E9] text-xs text-[#71858A]">
                  <tr>
                    <th className="text-left px-4 py-3 font-semibold">GRN #</th>
                    <th className="text-left px-3 py-3 font-semibold">Date</th>
                    <th className="text-left px-3 py-3 font-semibold">Supplier</th>
                    <th className="text-left px-3 py-3 font-semibold">Invoice #</th>
                    <th className="text-left px-3 py-3 font-semibold">Warehouse</th>
                    <th className="text-right px-3 py-3 font-semibold">Items</th>
                    <th className="text-right px-3 py-3 font-semibold">Total Value</th>
                    <th className="text-left px-3 py-3 font-semibold">Status</th>
                    <th className="text-right px-4 py-3 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE6E9]">
                  {state.grns.map((grn) => {
                    const wh = state.warehouses.find((w) => w.id === grn.warehouseId);
                    const totalUnits = grn.items.reduce(
                      (acc, i) => acc + i.receivedQuantity,
                      0
                    );
                    const totalValue = grn.items.reduce(
                      (acc, i) => acc + i.receivedQuantity * i.unitCost,
                      0
                    );
                    return (
                      <tr key={grn.id} className="hover:bg-[#F3F8FA]/60">
                        <td className="px-4 py-3 font-mono-tabular text-xs font-semibold text-[#064B55]">
                          {grn.grnNumber}
                        </td>
                        <td className="px-3 py-3 text-xs text-[#71858A] whitespace-nowrap">
                          {formatDate(grn.receivedDate)}
                        </td>
                        <td className="px-3 py-3 text-sm font-medium text-[#173E48]">
                          {grn.supplierName}
                        </td>
                        <td className="px-3 py-3 font-mono-tabular text-xs">
                          {grn.invoiceNumber}
                        </td>
                        <td className="px-3 py-3 text-xs text-[#71858A]">
                          {wh?.name ?? '—'}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-xs">
                          {grn.items.length} SKUs ({formatNumber(totalUnits)} units)
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums font-semibold">
                          {formatINR(totalValue)}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <StatusIndicator status={grn.status} />
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() => {
                              setPreviewUnsaved(false);
                              setPreviewGrn(grn);
                            }}
                            className="px-2.5 py-1 text-xs font-medium rounded-lg border border-[#DCE6E9] text-[#173E48] hover:bg-[#F3F8FA]"
                          >
                            Preview
                          </button>
                          {grn.status === 'Draft' && (
                            <>
                              <button
                                type="button"
                                onClick={() => loadDraftIntoForm(grn)}
                                className="px-2.5 py-1 text-xs font-medium rounded-lg border border-[#DCE6E9] text-[#0E6670] hover:bg-[#F3F8FA]"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmGrnModal({ open: true, existingGrnId: grn.id })
                                }
                                className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0]"
                              >
                                Confirm
                              </button>
                            </>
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
      )}

      {/* Always show Draft quick access below form for smooth UX */}
      {mode === 'form' && state.grns.some((g) => g.status === 'Draft') && (
        <section className="bg-white border border-[#DCE6E9] rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-[#173E48]">
              Pending Draft GRNs (Not Yet Added to Stock)
            </h3>
            <button
              type="button"
              onClick={() => setMode('history')}
              className="text-xs font-medium text-[#0E6670] hover:underline"
            >
              View All GRNs
            </button>
          </div>
          <div className="divide-y divide-[#DCE6E9]">
            {state.grns
              .filter((g) => g.status === 'Draft')
              .map((draft) => (
                <div
                  key={draft.id}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <span className="font-mono-tabular font-semibold text-[#064B55]">
                      {draft.grnNumber}
                    </span>
                    <span className="mx-2 text-[#71858A]">·</span>
                    <span className="font-medium text-[#173E48]">
                      {draft.supplierName}
                    </span>
                    <span className="mx-2 text-[#71858A]">·</span>
                    <span className="text-[#71858A]">
                      {draft.items.reduce((a, b) => a + b.receivedQuantity, 0)} units
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => loadDraftIntoForm(draft)}
                      className="px-2.5 py-1 rounded border border-[#DCE6E9] hover:bg-[#F3F8FA]"
                    >
                      Load Draft
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmGrnModal({ open: true, existingGrnId: draft.id })
                      }
                      className="px-2.5 py-1 rounded font-semibold bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0]"
                    >
                      Confirm GRN
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </section>
      )}

      {/* GRN Preview Modal */}
      {previewGrn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#064B55]/35 backdrop-blur-[1px] p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-2xl bg-white border border-[#DCE6E9] rounded-xl shadow-lg max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#DCE6E9] flex items-center justify-between shrink-0">
              <div>
                <p className="text-xs font-mono-tabular text-[#0E6670] font-semibold">
                  {previewGrn.grnNumber}
                </p>
                <h3 className="text-base font-semibold text-[#173E48]">
                  GRN Preview & Average Cost Impact
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewGrn(null)}
                className="p-1.5 rounded-lg text-[#71858A] hover:bg-[#F3F8FA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6 space-y-4 flex-1 min-h-0 overflow-y-auto ayksa-scroll">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-[#F3F8FA] p-3.5 rounded-lg border border-[#DCE6E9]">
                <div>
                  <span className="text-[#71858A] block">Supplier</span>
                  <span className="font-semibold text-[#173E48]">
                    {previewGrn.supplierName}
                  </span>
                </div>
                <div>
                  <span className="text-[#71858A] block">Invoice #</span>
                  <span className="font-mono-tabular font-semibold text-[#173E48]">
                    {previewGrn.invoiceNumber}
                  </span>
                </div>
                <div>
                  <span className="text-[#71858A] block">Warehouse</span>
                  <span className="font-semibold text-[#173E48]">
                    {state.warehouses.find((w) => w.id === previewGrn.warehouseId)?.name ??
                      '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[#71858A] block">Status</span>
                  <StatusIndicator status={previewGrn.status} />
                </div>
              </div>

              <div className="border border-[#DCE6E9] rounded-lg overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-[#F3F8FA] text-[#71858A] border-b border-[#DCE6E9]">
                    <tr>
                      <th className="text-left px-3 py-2 font-semibold">Product</th>
                      <th className="text-left px-3 py-2 font-semibold">Batch #</th>
                      <th className="text-right px-3 py-2 font-semibold">Qty In</th>
                      <th className="text-right px-3 py-2 font-semibold">Unit Cost</th>
                      <th className="text-right px-3 py-2 font-semibold">
                        Projected Avg Cost
                      </th>
                      <th className="text-right px-3 py-2 font-semibold">Line Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE6E9] tabular-nums">
                    {previewGrn.items.map((item) => {
                      const prod = state.products.find((p) => p.id === item.productId);
                      const oldTotalQty = state.stockBalances
                        .filter((b) => b.productId === item.productId)
                        .reduce(
                          (acc, b) => acc + b.physicalQuantity + b.inTransitQuantity,
                          0
                        );
                      const projectedAvg = prod
                        ? calculateWeightedAverageCost(
                            oldTotalQty,
                            prod.averageCost,
                            item.receivedQuantity,
                            item.unitCost
                          )
                        : item.unitCost;

                      return (
                        <tr key={item.id}>
                          <td className="px-3 py-2.5">
                            <p className="font-semibold text-[#173E48]">
                              {prod?.name ?? 'Unknown'}
                            </p>
                            <p className="font-mono-tabular text-[11px] text-[#71858A]">
                              {prod?.sku}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 font-mono-tabular text-[11px] text-[#71858A]">
                            {item.batchNumber || '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold">
                            +{formatNumber(item.receivedQuantity)}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {formatINR(item.unitCost)}
                          </td>
                          <td className="px-3 py-2.5 text-right text-[#0E6670] font-medium">
                            {previewGrn.status === 'Confirmed'
                              ? formatINR(prod?.averageCost ?? item.unitCost)
                              : `${formatINR(prod?.averageCost ?? 0)} → ${formatINR(projectedAvg)}`}
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold">
                            {formatINR(item.receivedQuantity * item.unitCost)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {previewGrn.notes && (
                <p className="text-xs text-[#71858A]">
                  <span className="font-semibold text-[#173E48]">Notes:</span>{' '}
                  {previewGrn.notes}
                </p>
              )}
            </div>
            <div className="px-6 py-3.5 border-t border-[#DCE6E9] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPreviewGrn(null)}
                className="px-4 py-2 text-xs font-medium border border-[#DCE6E9] rounded-lg hover:bg-[#F3F8FA]"
              >
                Close
              </button>
              {previewGrn.status === 'Draft' && (
                <button
                  type="button"
                  onClick={() => {
                    if (previewUnsaved) {
                      setPreviewGrn(null);
                      setConfirmGrnModal({ open: true });
                    } else {
                      setConfirmGrnModal({
                        open: true,
                        existingGrnId: previewGrn.id,
                      });
                    }
                  }}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0]"
                >
                  Confirm GRN Now
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirm GRN Dialog */}
      <ConfirmDialog
        open={confirmGrnModal.open}
        title="Confirm Goods Received Note?"
        description="Confirming this GRN will immediately increase physical warehouse stock, recalculate moving weighted average cost, and create immutable stock inward movement records."
        confirmLabel="Confirm GRN"
        onConfirm={() => {
          if (confirmGrnModal.existingGrnId) {
            handleConfirmExistingDraft(confirmGrnModal.existingGrnId);
          } else {
            handleConfirmFormGRN();
          }
        }}
        onCancel={() => setConfirmGrnModal({ open: false })}
      />

      {/* Confirm Excel Import Dialog */}
      <ConfirmDialog
        open={confirmImportOpen}
        title="Confirm Excel Bulk Import?"
        description={`This will create and confirm GRN entries for ${validExcelRows.length} validated rows, immediately updating warehouse stock and weighted average costs.`}
        confirmLabel="Confirm Import"
        onConfirm={handleConfirmExcelImport}
        onCancel={() => setConfirmImportOpen(false)}
      />
    </div>
  );
}
