import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';
import { exportRowsToExcel } from '../../services/marketplaceSyncService';
import {
  getAvailableQuantity,
  getBalance,
  getMarketplaceRemaining,
  ProductStockSummary,
} from '../../services/stockEngine';
import { exportToCSV } from '../../utils/formatters';

interface ProductExportModalProps {
  open: boolean;
  onClose: () => void;
  allSummaries: ProductStockSummary[];
  selectedProductIds: string[];
}

type ExportTemplate = 'ayksa_xlsx' | 'flipkart_xlsx' | 'csv' | 'warehouse_xlsx' | 'marketplace_xlsx';

const FLIPKART_COLUMNS = [
  { id: 'sku', label: 'Seller SKU ID' },
  { id: 'name', label: 'Product Title' },
  { id: 'brand', label: 'Brand' },
  { id: 'category', label: 'Vertical / Category' },
  { id: 'colour', label: 'Color' },
  { id: 'variant', label: 'Variant' },
  { id: 'mrp', label: 'MRP' },
  { id: 'sellingPrice', label: 'Your Selling Price' },
  { id: 'availableStock', label: 'Available Stock Qty' },
  { id: 'imageUrl', label: 'Main Image URL' },
  { id: 'specs', label: 'Highlights / Specs' },
] as const;

export function ProductExportModal({
  open,
  onClose,
  allSummaries,
  selectedProductIds,
}: ProductExportModalProps) {
  const { state, pushToast } = useInventory();

  const [scope, setScope] = useState<'all' | 'selected'>(
    selectedProductIds.length > 0 ? 'selected' : 'all'
  );
  const [template, setTemplate] = useState<ExportTemplate>('ayksa_xlsx');
  const [selectedFkCols, setSelectedFkCols] = useState<string[]>(
    FLIPKART_COLUMNS.map((c) => c.id)
  );

  if (!open) return null;

  const targetSummaries =
    scope === 'selected' && selectedProductIds.length > 0
      ? allSummaries.filter((s) => selectedProductIds.includes(s.product.id))
      : allSummaries;

  const toggleFkCol = (colId: string) => {
    setSelectedFkCols((prev) =>
      prev.includes(colId)
        ? prev.length > 1
          ? prev.filter((c) => c !== colId)
          : prev
        : [...prev, colId]
    );
  };

  const handleExport = () => {
    if (template === 'ayksa_xlsx') {
      exportRowsToExcel(
        'ayksa-tunez-products',
        'Ayksa_Catalogue',
        targetSummaries.map((s) => ({
          SKU: s.product.sku,
          'Product Name': s.product.name,
          Category: s.product.category,
          Brand: s.product.brand,
          Colour: s.product.colour ?? '',
          Variant: s.product.variant ?? '',
          'Physical Stock': s.physicalStock,
          'Reserved Stock': s.reservedStock,
          'Available Stock': s.availableStock,
          'Expected (Pending GRN)': s.product.expectedQuantity ?? 0,
          'Purchase Cost (INR)': s.product.averageCost,
          'Selling Price (INR)': s.product.sellingPrice,
          MRP: s.product.mrp ?? '',
          'Stock Value (INR)': s.stockValue,
          Status: s.healthStatus,
          'Canonical Image URL': s.product.imageUrl,
        }))
      );
    } else if (template === 'flipkart_xlsx') {
      exportRowsToExcel(
        'tunez-flipkart-template-export',
        'Flipkart_Products',
        targetSummaries.map((s) => {
          const row: Record<string, string | number> = {};
          for (const col of FLIPKART_COLUMNS) {
            if (!selectedFkCols.includes(col.id)) continue;
            switch (col.id) {
              case 'sku':
                row[col.label] = s.product.sku;
                break;
              case 'name':
                row[col.label] = s.product.name;
                break;
              case 'brand':
                row[col.label] = s.product.brand;
                break;
              case 'category':
                row[col.label] = s.product.category;
                break;
              case 'colour':
                row[col.label] = s.product.colour ?? '';
                break;
              case 'variant':
                row[col.label] = s.product.variant ?? '';
                break;
              case 'mrp':
                row[col.label] = s.product.mrp ?? s.product.sellingPrice;
                break;
              case 'sellingPrice':
                row[col.label] = s.product.sellingPrice;
                break;
              case 'availableStock':
                row[col.label] = s.availableStock;
                break;
              case 'imageUrl':
                row[col.label] = s.product.imageUrl;
                break;
              case 'specs':
                row[col.label] = s.product.specs ?? '';
                break;
            }
          }
          return row;
        })
      );
    } else if (template === 'csv') {
      exportToCSV(
        'ayksa-tunez-products',
        [
          'SKU',
          'Product Name',
          'Category',
          'Brand',
          'Colour',
          'Variant',
          'Physical Stock',
          'Reserved Stock',
          'Available Stock',
          'Average Cost (INR)',
          'Selling Price (INR)',
          'Stock Value (INR)',
          'Status',
        ],
        targetSummaries.map((s) => [
          s.product.sku,
          s.product.name,
          s.product.category,
          s.product.brand,
          s.product.colour ?? '',
          s.product.variant ?? '',
          s.physicalStock,
          s.reservedStock,
          s.availableStock,
          s.product.averageCost,
          s.product.sellingPrice,
          s.stockValue,
          s.healthStatus,
        ])
      );
    } else if (template === 'warehouse_xlsx') {
      const whRows: Array<Record<string, string | number>> = [];
      for (const s of targetSummaries) {
        for (const wh of state.warehouses) {
          const bal = getBalance(state, s.product.id, wh.id);
          whRows.push({
            Warehouse: wh.name,
            'Warehouse Code': wh.code,
            SKU: s.product.sku,
            'Product Name': s.product.name,
            Variant: s.product.variant ?? '',
            Physical: bal?.physicalQuantity ?? 0,
            Reserved: bal?.reservedQuantity ?? 0,
            Available: getAvailableQuantity(bal),
            'In Transit': bal?.inTransitQuantity ?? 0,
          });
        }
      }
      exportRowsToExcel('ayksa-warehouse-stock', 'Warehouse_Stock', whRows);
    } else if (template === 'marketplace_xlsx') {
      exportRowsToExcel(
        'ayksa-marketplace-stock',
        'Marketplace_Stock',
        state.marketplaceStocks.map((m) => {
          const p = state.products.find((x) => x.id === m.productId);
          return {
            SKU: p?.sku ?? '',
            'Product Name': p?.name ?? '',
            Marketplace:
              m.marketplace === 'Other' && m.channelLabel ? m.channelLabel : m.marketplace,
            'Marketplace Warehouse': m.marketplaceWarehouse ?? '',
            'Sent Qty': m.sentQuantity,
            'Sold Qty': m.soldQuantity,
            'Returned Qty': m.returnedQuantity,
            'Remaining Qty': getMarketplaceRemaining(m),
            'Reported Qty': m.marketplaceReportedQty ?? '',
            'Reconciliation Status': m.reconciliationStatus ?? 'Pending Review',
          };
        })
      );
    }

    pushToast({
      type: 'success',
      title: 'Export Generated',
      message: 'Downloaded standardized Tunez inventory spreadsheet.',
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#064B55]/35 backdrop-blur-[1px] p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-xl bg-white border border-[#DCE6E9] rounded-xl shadow-lg max-h-[90dvh] flex flex-col overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-[#DCE6E9] flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-base font-semibold text-[#173E48]">
              Export Inventory & Marketplace Templates
            </h2>
            <p className="text-xs text-[#71858A]">
              Export standardized Ayksa Excel, configurable Flipkart template, or warehouse & marketplace sheets.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#71858A] hover:bg-[#F3F8FA]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 flex-1 min-h-0 overflow-y-auto ayksa-scroll">
          <div>
            <label className="block text-xs font-semibold text-[#173E48] mb-1.5">
              Product Selection Scope
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`px-3 py-2 text-xs font-medium rounded-lg border text-left ${
                  scope === 'all'
                    ? 'bg-[#E9F4F5] border-[#064B55] text-[#064B55]'
                    : 'border-[#DCE6E9] text-[#71858A]'
                }`}
              >
                Complete Catalogue ({allSummaries.length} SKUs)
              </button>
              <button
                type="button"
                disabled={selectedProductIds.length === 0}
                onClick={() => setScope('selected')}
                className={`px-3 py-2 text-xs font-medium rounded-lg border text-left disabled:opacity-40 ${
                  scope === 'selected'
                    ? 'bg-[#E9F4F5] border-[#064B55] text-[#064B55]'
                    : 'border-[#DCE6E9] text-[#71858A]'
                }`}
              >
                Selected Products ({selectedProductIds.length})
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#173E48] mb-1.5">
              Export Format / Template
            </label>
            <select
              value={template}
              onChange={(e) => setTemplate(e.target.value as ExportTemplate)}
              className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg bg-white"
            >
              <option value="ayksa_xlsx">Standardized Ayksa Excel (.xlsx)</option>
              <option value="flipkart_xlsx">
                Configurable Flipkart Export Template (.xlsx)
              </option>
              <option value="csv">Standard CSV (.csv)</option>
              <option value="warehouse_xlsx">Warehouse-Wise Stock Export (.xlsx)</option>
              <option value="marketplace_xlsx">Marketplace Stock Export (.xlsx)</option>
            </select>
          </div>

          {template === 'flipkart_xlsx' && (
            <div className="p-3.5 rounded-xl bg-[#F3F8FA] border border-[#DCE6E9] space-y-2">
              <p className="text-xs font-semibold text-[#173E48]">
                Configure Flipkart Template Columns
              </p>
              <div className="grid grid-cols-2 gap-2">
                {FLIPKART_COLUMNS.map((col) => (
                  <label
                    key={col.id}
                    className="inline-flex items-center gap-2 text-xs text-[#173E48] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedFkCols.includes(col.id)}
                      onChange={() => toggleFkCol(col.id)}
                      className="rounded border-[#DCE6E9] text-[#064B55]"
                    />
                    <span>{col.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[#DCE6E9] flex justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs sm:text-sm font-medium border border-[#DCE6E9] rounded-lg hover:bg-[#F3F8FA]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0]"
          >
            <Download className="h-4 w-4" />
            <span>Download Export</span>
          </button>
        </div>
      </div>
    </div>
  );
}
