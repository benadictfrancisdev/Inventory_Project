import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  History,
  Image as ImageIcon,
  Upload,
  X,
} from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';
import {
  PRODUCT_IMAGE_E01,
  PRODUCT_IMAGE_NECKBAND,
} from '../../data/demoData';
import { isValidImageReference } from '../../services/marketplaceSyncService';
import { CatalogueImportItemInput } from '../../services/stockEngine';
import { Product } from '../../types/inventory';
import { formatDateTime, formatINR } from '../../utils/formatters';
import { GENERIC_PRODUCT_IMAGE } from '../../utils/productVisuals';
import { ProductThumb } from '../ui/ProductThumb';

interface ProductImportModalProps {
  open: boolean;
  onClose: () => void;
}

type ImportFormatType =
  | 'Manufacturer Catalogue'
  | 'Flipkart Catalogue'
  | 'Ayksa Catalogue';

type TargetField =
  | 'sku'
  | 'name'
  | 'category'
  | 'brand'
  | 'colour'
  | 'variant'
  | 'averageCost'
  | 'sellingPrice'
  | 'mrp'
  | 'minimumStockLevel'
  | 'expectedQuantity'
  | 'imageUrl'
  | 'specs';

const FIELD_DEFINITIONS: Array<{
  key: TargetField;
  label: string;
  required?: boolean;
  aliases: string[];
}> = [
  { key: 'sku', label: 'SKU', required: true, aliases: ['sku', 'seller sku', 'seller sku id', 'item code', 'model code'] },
  { key: 'name', label: 'Product Name', required: true, aliases: ['product name', 'product title', 'name', 'title', 'item name'] },
  { key: 'category', label: 'Category', aliases: ['category', 'vertical', 'product category'] },
  { key: 'brand', label: 'Brand', aliases: ['brand', 'manufacturer', 'make'] },
  { key: 'colour', label: 'Colour', aliases: ['colour', 'color'] },
  { key: 'variant', label: 'Variant', aliases: ['variant', 'edition', 'model variant'] },
  { key: 'averageCost', label: 'Purchase Cost', aliases: ['purchase cost', 'cost', 'unit cost', 'average cost', 'landed cost'] },
  { key: 'sellingPrice', label: 'Selling Price', aliases: ['selling price', 'price', 'sp', 'your selling price'] },
  { key: 'mrp', label: 'MRP', aliases: ['mrp', 'max retail price'] },
  { key: 'minimumStockLevel', label: 'Min Stock Level', aliases: ['min stock', 'minimum stock level', 'reorder level', 'min level'] },
  { key: 'expectedQuantity', label: 'Expected Qty', aliases: ['expected qty', 'expected quantity', 'qty', 'quantity'] },
  { key: 'imageUrl', label: 'Image URL', aliases: ['image url', 'main image url', 'image', 'photo url', 'thumbnail'] },
  { key: 'specs', label: 'Specs', aliases: ['specs', 'specifications', 'highlights'] },
];

interface RowResolutionState {
  action: 'create' | 'update' | 'skip' | 'reject';
  replaceImage: boolean;
}

export function ProductImportModal({ open, onClose }: ProductImportModalProps) {
  const { state, currentUser, importCatalogueBatch, pushToast } = useInventory();

  const [tab, setTab] = useState<'wizard' | 'history'>('wizard');
  const [importType, setImportType] = useState<ImportFormatType>('Manufacturer Catalogue');
  const [quantityMode, setQuantityMode] = useState<'Expected' | 'Physical'>('Expected');
  const [targetWarehouseId, setTargetWarehouseId] = useState(state.warehouses[0]?.id ?? '');
  const [fileName, setFileName] = useState<string | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, unknown>[]>([]);
  const [columnMap, setColumnMap] = useState<Record<TargetField, string>>({} as Record<TargetField, string>);
  const [hasEmbeddedImages, setHasEmbeddedImages] = useState(false);
  const [rowResolutions, setRowResolutions] = useState<Record<number, RowResolutionState>>({});

  useEffect(() => {
    if (
      (!targetWarehouseId || !state.warehouses.some((w) => w.id === targetWarehouseId)) &&
      state.warehouses.length > 0
    ) {
      setTargetWarehouseId(state.warehouses[0].id);
    }
  }, [targetWarehouseId, state.warehouses]);

  const resetWizard = () => {
    setFileName(null);
    setHeaders([]);
    setRawRows([]);
    setColumnMap({} as Record<TargetField, string>);
    setHasEmbeddedImages(false);
    setRowResolutions({});
  };

  const handleDownloadTemplate = (templateKind: ImportFormatType) => {
    let rows: Record<string, string | number>[] = [];
    let filename = 'ayksa-catalogue-template.xlsx';

    if (templateKind === 'Manufacturer Catalogue') {
      filename = 'tunez-manufacturer-product-template.xlsx';
      rows = [
        {
          SKU: 'TUN-NB01',
          'Product Name': 'Tunez Active Neckband Wireless Earphones',
          Category: 'Wireless Neckbands',
          Brand: 'Tunez',
          Colour: 'Midnight Black',
          Variant: 'Pro ANC',
          'Purchase Cost': 440,
          'Selling Price': 1199,
          MRP: 2999,
          'Min Stock Level': 25,
          'Expected Qty': 50,
          'Image URL': PRODUCT_IMAGE_NECKBAND,
          Specs: '30H Playtime · Type-C Fast Charge',
        },
        {
          SKU: 'TUN-E01',
          'Product Name': 'Tunez Elements E01 Wireless Earbuds',
          Category: 'Wireless Earbuds',
          Brand: 'Tunez',
          Colour: 'Midnight Black',
          Variant: 'Gaming Edition',
          'Purchase Cost': 485,
          'Selling Price': 1092,
          MRP: 3999,
          'Min Stock Level': 40,
          'Expected Qty': 0,
          'Image URL': PRODUCT_IMAGE_NECKBAND,
          Specs: '10mm Driver · 15M Range',
        },
      ];
    } else if (templateKind === 'Flipkart Catalogue') {
      filename = 'tunez-flipkart-product-template.xlsx';
      rows = [
        {
          'Seller SKU ID': 'TUN-NB01',
          'Product Title': 'Tunez Active Neckband Wireless Earphones',
          Vertical: 'Wireless Neckbands',
          Brand: 'Tunez',
          Color: 'Midnight Black',
          Variant: 'Pro ANC',
          'Unit Cost': 440,
          'Your Selling Price': 1199,
          MRP: 2999,
          'Reorder Level': 25,
          'Main Image URL': PRODUCT_IMAGE_NECKBAND,
        },
      ];
    } else {
      filename = 'ayksa-standardized-product-template.xlsx';
      rows = [
        {
          SKU: 'TUN-NB02',
          Name: 'Tunez BassPods Sport Neckband',
          Category: 'Wireless Neckbands',
          Brand: 'Tunez',
          Colour: 'Slate Grey',
          Variant: 'Sport Edition',
          AverageCost: 420,
          SellingPrice: 999,
          MRP: 2499,
          MinimumStockLevel: 20,
          ExpectedQuantity: 30,
          ImageURL: PRODUCT_IMAGE_E01,
          Specs: 'IPX5 Water Resistant',
        },
      ];
    }

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Catalogue_Template');
    XLSX.writeFile(wb, filename);
    pushToast({
      type: 'info',
      title: `${templateKind} template downloaded`,
      message: 'Fill product rows and upload for column mapping & validation.',
    });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array', cellHTML: false });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
          defval: '',
        });

        if (jsonRows.length === 0) {
          pushToast({
            type: 'error',
            title: 'Empty File',
            message: 'No product rows found in the uploaded spreadsheet.',
          });
          return;
        }

        // Detect embedded sheet images metadata if present
        const sheetMeta = sheet as unknown as { '!images'?: unknown[] };
        setHasEmbeddedImages(
          Array.isArray(sheetMeta['!images']) && sheetMeta['!images'].length > 0
        );

        const detectedHeaders = Object.keys(jsonRows[0]);
        setHeaders(detectedHeaders);
        setRawRows(jsonRows);

        const autoMap = {} as Record<TargetField, string>;
        for (const field of FIELD_DEFINITIONS) {
          const matchedHeader = detectedHeaders.find((h) => {
            const norm = h.trim().toLowerCase();
            return field.aliases.includes(norm) || norm === field.key.toLowerCase();
          });
          autoMap[field.key] = matchedHeader ?? '';
        }
        setColumnMap(autoMap);
        setRowResolutions({});
      } catch {
        pushToast({
          type: 'error',
          title: 'Spreadsheet Parse Error',
          message: 'Unable to parse the selected Excel or CSV file.',
        });
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const evaluatedRows = useMemo(() => {
    const seenSkusInFile = new Set<string>();

    return rawRows.map((raw, idx) => {
      const getVal = (field: TargetField): string => {
        const col = columnMap[field];
        if (!col) return '';
        return String(raw[col] ?? '').trim();
      };

      const sku = getVal('sku').toUpperCase();
      const name = getVal('name');
      const category = getVal('category') || 'Wireless Earbuds';
      const brand = getVal('brand') || 'Tunez';
      const colour = getVal('colour');
      const variant = getVal('variant');
      const specs = getVal('specs');
      const imageUrl = getVal('imageUrl');

      const costRaw = getVal('averageCost');
      const priceRaw = getVal('sellingPrice');
      const mrpRaw = getVal('mrp');
      const minRaw = getVal('minimumStockLevel');
      const expRaw = getVal('expectedQuantity');

      const averageCost = costRaw === '' ? 0 : Number(costRaw);
      const sellingPrice = priceRaw === '' ? 0 : Number(priceRaw);
      const mrp = mrpRaw === '' ? undefined : Number(mrpRaw);
      const minimumStockLevel = minRaw === '' ? 25 : Number(minRaw);
      const expectedQuantity = expRaw === '' ? 0 : Number(expRaw);

      const errors: string[] = [];
      if (!sku) errors.push('Missing SKU');
      if (!name) errors.push('Missing Product Name');
      if (!Number.isFinite(averageCost) || averageCost < 0) {
        errors.push('Invalid Purchase Cost');
      }
      if (!Number.isFinite(sellingPrice) || sellingPrice < 0) {
        errors.push('Invalid Selling Price');
      }
      if (!Number.isFinite(minimumStockLevel) || minimumStockLevel < 0) {
        errors.push('Invalid Min Stock');
      }
      if (imageUrl && !isValidImageReference(imageUrl)) {
        errors.push('Invalid Image URL');
      }

      const duplicateInFile = sku ? seenSkusInFile.has(sku) : false;
      if (sku) seenSkusInFile.add(sku);
      if (duplicateInFile) errors.push(`Duplicate SKU "${sku}" in file`);

      const existingBySku: Product | undefined = sku
        ? state.products.find((p) => p.sku.trim().toUpperCase() === sku)
        : undefined;

      const possibleNameMatch: Product | undefined =
        !existingBySku && name
          ? state.products.find(
              (p) =>
                p.name.trim().toLowerCase() === name.toLowerCase() &&
                (p.variant ?? '').toLowerCase() === variant.toLowerCase()
            )
          : undefined;

      const hasImageConflict = Boolean(
        existingBySku &&
          imageUrl &&
          isValidImageReference(imageUrl) &&
          imageUrl !== existingBySku.imageUrl
      );

      const defaultResolution: RowResolutionState =
        errors.length > 0
          ? { action: 'reject', replaceImage: false }
          : existingBySku
            ? { action: 'update', replaceImage: false }
            : { action: 'create', replaceImage: false };

      const resolution = rowResolutions[idx] ?? defaultResolution;

      return {
        index: idx,
        rowNumber: idx + 2,
        sku,
        name,
        category,
        brand,
        colour,
        variant,
        specs,
        imageUrl: imageUrl || existingBySku?.imageUrl || GENERIC_PRODUCT_IMAGE,
        rawIncomingImageUrl: imageUrl,
        averageCost,
        sellingPrice,
        mrp,
        minimumStockLevel,
        expectedQuantity,
        errors,
        existingBySku,
        possibleNameMatch,
        hasImageConflict,
        resolution,
      };
    });
  }, [rawRows, columnMap, state.products, rowResolutions]);

  const summary = useMemo(() => {
    let creates = 0;
    let updates = 0;
    let skips = 0;
    let rejects = 0;
    let imageConflicts = 0;

    for (const r of evaluatedRows) {
      if (r.hasImageConflict) imageConflicts += 1;
      if (r.resolution.action === 'create') creates += 1;
      else if (r.resolution.action === 'update') updates += 1;
      else if (r.resolution.action === 'skip') skips += 1;
      else rejects += 1;
    }
    return { creates, updates, skips, rejects, imageConflicts };
  }, [evaluatedRows]);

  if (!open) return null;

  const setBulkDuplicateAction = (action: 'update' | 'skip' | 'reject') => {
    const next: Record<number, RowResolutionState> = { ...rowResolutions };
    for (const r of evaluatedRows) {
      if (r.existingBySku && r.errors.length === 0) {
        next[r.index] = {
          action,
          replaceImage: next[r.index]?.replaceImage ?? false,
        };
      }
    }
    setRowResolutions(next);
  };

  const handleConfirmImport = () => {
    if (!fileName || evaluatedRows.length === 0) return;
    const payloadRows: CatalogueImportItemInput[] = evaluatedRows.map((r) => ({
      sku: r.sku,
      name: r.name,
      category: r.category,
      brand: r.brand,
      colour: r.colour || undefined,
      variant: r.variant || undefined,
      imageUrl: r.imageUrl,
      unitOfMeasurement: 'Unit',
      averageCost: Number.isFinite(r.averageCost) ? r.averageCost : 0,
      sellingPrice: Number.isFinite(r.sellingPrice) ? r.sellingPrice : 0,
      mrp: r.mrp,
      specs: r.specs || undefined,
      minimumStockLevel: Number.isFinite(r.minimumStockLevel) ? r.minimumStockLevel : 25,
      expectedQuantity: Number.isFinite(r.expectedQuantity) ? r.expectedQuantity : 0,
      action: r.errors.length > 0 ? 'reject' : r.resolution.action,
      replaceImage: r.resolution.replaceImage,
    }));

    const batch = importCatalogueBatch({
      fileName,
      importType,
      quantityMode,
      warehouseId: quantityMode === 'Physical' ? targetWarehouseId : undefined,
      rows: payloadRows,
    });

    if (batch) {
      resetWizard();
      setTab('history');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#064B55]/35 backdrop-blur-[1px] p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-5xl bg-white border border-[#DCE6E9] rounded-xl shadow-xl max-h-[92vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#DCE6E9] flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#173E48]">
              Product Catalogue Excel Import & Canonical Image Guard
            </h2>
            <p className="text-xs text-[#71858A]">
              Import Manufacturer or Flipkart spreadsheets with column mapping, duplicate SKU detection, and canonical image confirmation.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#71858A] hover:bg-[#F3F8FA]"
            aria-label="Close import modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sub-Tabs */}
        <div className="px-6 pt-3 border-b border-[#DCE6E9] flex items-center gap-4 bg-[#F3F8FA]/50">
          <button
            type="button"
            onClick={() => setTab('wizard')}
            className={`pb-2.5 text-xs sm:text-sm font-medium border-b-2 transition-colors ${
              tab === 'wizard'
                ? 'border-[#064B55] text-[#064B55] font-semibold'
                : 'border-transparent text-[#71858A] hover:text-[#173E48]'
            }`}
          >
            Import Spreadsheet
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`inline-flex items-center gap-1.5 pb-2.5 text-xs sm:text-sm font-medium border-b-2 transition-colors ${
              tab === 'history'
                ? 'border-[#064B55] text-[#064B55] font-semibold'
                : 'border-transparent text-[#71858A] hover:text-[#173E48]'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>Import History ({state.excelImportBatches.length})</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {tab === 'wizard' && (
            <>
              {!currentUser.canCreateCatalogueProducts && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  Signed in as <strong>{currentUser.role}</strong>. You can update existing SKUs or skip duplicates, while creating new Catalogue SKUs requires <strong>Admin</strong> role.
                </div>
              )}

              {/* Step 1: Source Type & Templates */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 bg-[#F3F8FA] border border-[#DCE6E9] rounded-xl p-4">
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-[#173E48]">
                    1. Select Excel Source Format
                  </label>
                  <select
                    value={importType}
                    onChange={(e) => setImportType(e.target.value as ImportFormatType)}
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-[#DCE6E9] rounded-lg bg-white"
                  >
                    <option value="Manufacturer Catalogue">Manufacturer Excel Template</option>
                    <option value="Flipkart Catalogue">Flipkart Product Template</option>
                    <option value="Ayksa Catalogue">Standardized Ayksa Excel</option>
                  </select>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleDownloadTemplate('Manufacturer Catalogue')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-[#DCE6E9] bg-white text-[#173E48] hover:border-[#0E6670]"
                    >
                      <Download className="h-3 w-3 text-[#0E6670]" />
                      Manufacturer Sample
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadTemplate('Flipkart Catalogue')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-[#DCE6E9] bg-white text-[#173E48] hover:border-[#0E6670]"
                    >
                      <Download className="h-3 w-3 text-[#0E6670]" />
                      Flipkart Sample
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadTemplate('Ayksa Catalogue')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-[#DCE6E9] bg-white text-[#173E48] hover:border-[#0E6670]"
                    >
                      <Download className="h-3 w-3 text-[#0E6670]" />
                      Ayksa Sample
                    </button>
                  </div>
                </div>

                <div className="flex flex-col justify-between space-y-2">
                  <label className="block text-xs font-semibold text-[#173E48]">
                    2. Upload XLSX, XLS, or CSV File
                  </label>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0] cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{fileName ? 'Replace File' : 'Upload Excel / CSV'}</span>
                      <input
                        type="file"
                        accept=".xlsx,.xls,.csv"
                        onChange={handleFileUpload}
                        className="sr-only"
                      />
                    </label>
                    {fileName && (
                      <span className="text-xs font-medium text-[#173E48] truncate">
                        {fileName} ({rawRows.length} rows)
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#71858A]">
                    Images are validated by URL or uploaded locally; existing canonical images are never silently overwritten.
                  </p>
                </div>
              </div>

              {hasEmbeddedImages && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
                  <ImageIcon className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    Embedded worksheet drawing metadata detected. Browser spreadsheets cannot auto-extract binary cell pictures without URLs — map an Image URL column or keep existing canonical product photos.
                  </span>
                </div>
              )}

              {rawRows.length === 0 ? (
                <div className="py-12 px-4 text-center border border-dashed border-[#DCE6E9] rounded-xl bg-[#F3F8FA]/40">
                  <FileSpreadsheet className="h-9 w-9 text-[#0E6670] mx-auto mb-2" />
                  <p className="text-sm font-semibold text-[#173E48]">
                    Upload a Manufacturer, Flipkart, or Ayksa Excel file
                  </p>
                  <p className="text-xs text-[#71858A] mt-1">
                    Columns will be auto-mapped and checked for duplicate SKUs and image conflicts before saving.
                  </p>
                </div>
              ) : (
                <>
                  {/* Column Mapping */}
                  <div className="border border-[#DCE6E9] rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold text-[#173E48]">
                        Column Mapping (Verify Detected Columns)
                      </h3>
                      <button
                        type="button"
                        onClick={resetWizard}
                        className="text-xs text-[#0E6670] hover:underline"
                      >
                        Clear File
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                      {FIELD_DEFINITIONS.map((field) => (
                        <div key={field.key}>
                          <label className="block text-[11px] font-medium text-[#71858A] mb-1">
                            {field.label}
                            {field.required ? ' *' : ''}
                          </label>
                          <select
                            value={columnMap[field.key] ?? ''}
                            onChange={(e) =>
                              setColumnMap((prev) => ({
                                ...prev,
                                [field.key]: e.target.value,
                              }))
                            }
                            className="w-full px-2 py-1.5 text-xs border border-[#DCE6E9] rounded-lg bg-white"
                          >
                            <option value="">— Ignore —</option>
                            {headers.map((h) => (
                              <option key={h} value={h}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>

                    <div className="pt-3 border-t border-[#DCE6E9] grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-[#173E48] mb-1">
                          Post Imported Qty As
                        </label>
                        <select
                          value={quantityMode}
                          onChange={(e) =>
                            setQuantityMode(e.target.value as 'Expected' | 'Physical')
                          }
                          className="w-full px-2.5 py-1.5 text-xs border border-[#DCE6E9] rounded-lg bg-white"
                        >
                          <option value="Expected">Expected Stock (Pending GRN)</option>
                          <option value="Physical">Physical Opening Stock (Into Warehouse)</option>
                        </select>
                      </div>
                      {quantityMode === 'Physical' && (
                        <div>
                          <label className="block text-[11px] font-medium text-[#173E48] mb-1">
                            Allocate Opening Stock to Warehouse
                          </label>
                          <select
                            value={targetWarehouseId}
                            onChange={(e) => setTargetWarehouseId(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs border border-[#DCE6E9] rounded-lg bg-white"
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
                      )}
                    </div>
                  </div>

                  {/* Summary + Bulk Duplicate Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F3F8FA] border border-[#DCE6E9] rounded-xl px-4 py-3 text-xs">
                    <div className="flex flex-wrap items-center gap-3 tabular-nums">
                      <span className="font-semibold text-emerald-700">
                        Create: {summary.creates}
                      </span>
                      <span className="font-semibold text-[#0E6670]">
                        Update: {summary.updates}
                      </span>
                      <span className="text-[#71858A]">Skip: {summary.skips}</span>
                      <span className="text-red-700 font-medium">
                        Reject: {summary.rejects}
                      </span>
                      {summary.imageConflicts > 0 && (
                        <span className="text-amber-700 font-semibold">
                          Image Conflicts: {summary.imageConflicts}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[#71858A]">Duplicates:</span>
                      <button
                        type="button"
                        onClick={() => setBulkDuplicateAction('update')}
                        className="px-2.5 py-1 rounded border border-[#DCE6E9] bg-white hover:border-[#0E6670]"
                      >
                        Update All
                      </button>
                      <button
                        type="button"
                        onClick={() => setBulkDuplicateAction('skip')}
                        className="px-2.5 py-1 rounded border border-[#DCE6E9] bg-white hover:border-[#0E6670]"
                      >
                        Skip All
                      </button>
                      <button
                        type="button"
                        onClick={() => setBulkDuplicateAction('reject')}
                        className="px-2.5 py-1 rounded border border-[#DCE6E9] bg-white hover:border-red-300 text-red-700"
                      >
                        Reject All
                      </button>
                    </div>
                  </div>

                  {/* Preview Table with Canonical Image Comparison */}
                  <div className="border border-[#DCE6E9] rounded-xl overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-[#F3F8FA] border-b border-[#DCE6E9] text-[#71858A]">
                        <tr>
                          <th className="text-left px-3 py-2.5 font-semibold">Row</th>
                          <th className="text-left px-3 py-2.5 font-semibold">SKU & Status</th>
                          <th className="text-left px-3 py-2.5 font-semibold">Product</th>
                          <th className="text-right px-3 py-2.5 font-semibold">Price / Cost</th>
                          <th className="text-left px-3 py-2.5 font-semibold">
                            Canonical Image Check
                          </th>
                          <th className="text-left px-3 py-2.5 font-semibold">Import Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#DCE6E9]">
                        {evaluatedRows.map((row) => (
                          <tr
                            key={row.index}
                            className={row.errors.length > 0 ? 'bg-red-50/40' : ''}
                          >
                            <td className="px-3 py-2.5 font-mono-tabular">
                              #{row.rowNumber}
                            </td>
                            <td className="px-3 py-2.5">
                              <span className="font-mono-tabular font-semibold text-[#064B55]">
                                {row.sku || '—'}
                              </span>
                              {row.errors.length > 0 ? (
                                <p className="mt-0.5 text-[11px] text-red-700 flex items-center gap-1">
                                  <AlertCircle className="h-3 w-3 shrink-0" />
                                  {row.errors.join(', ')}
                                </p>
                              ) : row.existingBySku ? (
                                <p className="mt-0.5 text-[11px] text-amber-700 font-medium">
                                  Duplicate SKU (Exists)
                                </p>
                              ) : row.possibleNameMatch ? (
                                <p className="mt-0.5 text-[11px] text-amber-700 font-medium">
                                  Similar name to {row.possibleNameMatch.sku}
                                </p>
                              ) : (
                                <p className="mt-0.5 text-[11px] text-emerald-700 flex items-center gap-1">
                                  <CheckCircle2 className="h-3 w-3 shrink-0" />
                                  New SKU
                                </p>
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              <p className="font-medium text-[#173E48] max-w-[200px] truncate">
                                {row.name || '—'}
                              </p>
                              <p className="text-[11px] text-[#71858A]">
                                {row.brand} · {row.category}
                                {row.variant ? ` · ${row.variant}` : ''}
                              </p>
                            </td>
                            <td className="px-3 py-2.5 text-right tabular-nums">
                              <span className="font-semibold text-[#173E48]">
                                {formatINR(row.sellingPrice)}
                              </span>
                              <span className="block text-[11px] text-[#71858A]">
                                Cost: {formatINR(row.averageCost)}
                              </span>
                            </td>
                            <td className="px-3 py-2.5">
                              {row.hasImageConflict && row.existingBySku ? (
                                <div className="space-y-1.5">
                                  <div className="flex items-center gap-2">
                                    <div className="text-center">
                                      <ProductThumb
                                        src={row.existingBySku.imageUrl}
                                        alt="Existing"
                                        size="sm"
                                      />
                                      <span className="block text-[10px] text-[#71858A]">
                                        Existing
                                      </span>
                                    </div>
                                    <span className="text-[#71858A]">vs</span>
                                    <div className="text-center">
                                      <ProductThumb
                                        src={row.rawIncomingImageUrl}
                                        alt="Incoming"
                                        size="sm"
                                      />
                                      <span className="block text-[10px] text-amber-700 font-medium">
                                        Incoming
                                      </span>
                                    </div>
                                  </div>
                                  <select
                                    value={
                                      row.resolution.replaceImage ? 'replace' : 'keep'
                                    }
                                    onChange={(e) =>
                                      setRowResolutions((prev) => ({
                                        ...prev,
                                        [row.index]: {
                                          ...row.resolution,
                                          replaceImage: e.target.value === 'replace',
                                        },
                                      }))
                                    }
                                    className="px-2 py-1 text-[11px] border border-amber-300 rounded bg-amber-50 text-[#173E48]"
                                  >
                                    <option value="keep">
                                      Keep Existing Canonical Image
                                    </option>
                                    <option value="replace">
                                      Confirm Replace & Log History
                                    </option>
                                  </select>
                                </div>
                              ) : (
                                <div className="flex items-center gap-2">
                                  <ProductThumb
                                    src={row.imageUrl}
                                    alt={row.name || 'Preview'}
                                    size="sm"
                                  />
                                  <span className="text-[11px] text-[#71858A]">
                                    {row.existingBySku ? 'Canonical matched' : 'New image'}
                                  </span>
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              {row.errors.length > 0 ? (
                                <span className="text-red-700 font-semibold">Rejected</span>
                              ) : (
                                <select
                                  value={row.resolution.action}
                                  onChange={(e) =>
                                    setRowResolutions((prev) => ({
                                      ...prev,
                                      [row.index]: {
                                        ...row.resolution,
                                        action: e.target.value as RowResolutionState['action'],
                                      },
                                    }))
                                  }
                                  className="px-2.5 py-1 text-xs border border-[#DCE6E9] rounded-lg bg-white"
                                >
                                  {!row.existingBySku && (
                                    <option value="create">Create New</option>
                                  )}
                                  {row.existingBySku && (
                                    <option value="update">Update Existing</option>
                                  )}
                                  <option value="skip">Skip</option>
                                  <option value="reject">Reject</option>
                                </select>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </>
          )}

          {tab === 'history' && (
            state.excelImportBatches.length === 0 ? (
              <div className="py-12 px-4 text-center border border-dashed border-[#DCE6E9] rounded-xl bg-[#F3F8FA]/40">
                <History className="h-8 w-8 text-[#0E6670] mx-auto mb-2" />
                <p className="text-sm font-semibold text-[#173E48]">
                  No Excel import batches recorded yet
                </p>
                <p className="text-xs text-[#71858A] mt-1">
                  Import a Manufacturer, Flipkart, or Ayksa spreadsheet to view batch audit logs here.
                </p>
              </div>
            ) : (
              <div className="border border-[#DCE6E9] rounded-xl overflow-x-auto">
                <table className="w-full text-xs sm:text-sm">
                  <thead className="bg-[#F3F8FA] border-b border-[#DCE6E9] text-xs text-[#71858A]">
                    <tr>
                      <th className="text-left px-4 py-3 font-semibold">Batch #</th>
                      <th className="text-left px-3 py-3 font-semibold">Import Type</th>
                      <th className="text-left px-3 py-3 font-semibold">File Name</th>
                      <th className="text-right px-3 py-3 font-semibold">Created</th>
                      <th className="text-right px-3 py-3 font-semibold">Updated</th>
                      <th className="text-right px-3 py-3 font-semibold">Skipped</th>
                      <th className="text-right px-3 py-3 font-semibold">Rejected</th>
                      <th className="text-left px-4 py-3 font-semibold">Imported By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE6E9] tabular-nums">
                    {state.excelImportBatches.map((b) => (
                      <tr key={b.id} className="hover:bg-[#F3F8FA]/60">
                        <td className="px-4 py-3 font-mono-tabular text-xs font-semibold text-[#064B55]">
                          {b.batchNumber}
                        </td>
                        <td className="px-3 py-3 text-xs font-medium text-[#173E48]">
                          {b.importType}
                        </td>
                        <td className="px-3 py-3 text-xs text-[#71858A] max-w-[200px] truncate">
                          {b.fileName}
                        </td>
                        <td className="px-3 py-3 text-right text-emerald-700 font-semibold">
                          {b.createdCount}
                        </td>
                        <td className="px-3 py-3 text-right text-[#0E6670] font-semibold">
                          {b.updatedCount}
                        </td>
                        <td className="px-3 py-3 text-right text-[#71858A]">
                          {b.skippedCount}
                        </td>
                        <td className="px-3 py-3 text-right text-red-700">
                          {b.rejectedCount}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#71858A] whitespace-nowrap">
                          {b.importedBy} · {formatDateTime(b.importedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#DCE6E9] flex items-center justify-between bg-white">
          <span className="text-xs text-[#71858A]">
            {tab === 'wizard' && rawRows.length > 0
              ? `Ready to process ${summary.creates + summary.updates} changes (${summary.skips} skipped, ${summary.rejects} rejected).`
              : 'All product imports create an audit batch entry.'}
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs sm:text-sm font-medium border border-[#DCE6E9] rounded-lg hover:bg-[#F3F8FA]"
            >
              Close
            </button>
            {tab === 'wizard' && rawRows.length > 0 && (
              <button
                type="button"
                disabled={summary.creates + summary.updates === 0}
                onClick={handleConfirmImport}
                className="px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0] disabled:opacity-40"
              >
                Confirm Catalogue Import
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
