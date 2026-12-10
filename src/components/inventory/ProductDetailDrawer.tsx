import { ArrowLeftRight, Edit2, PackagePlus, Plus, X } from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';
import {
  getAvailableQuantity,
  getBalance,
  getMarketplaceRemaining,
  getProductStockSummary,
} from '../../services/stockEngine';
import { Product } from '../../types/inventory';
import { formatDate, formatINR, formatNumber } from '../../utils/formatters';
import { ProductThumb } from '../ui/ProductThumb';
import { StatusIndicator } from '../ui/StatusIndicator';

interface ProductDetailDrawerProps {
  product: Product | null;
  onClose: () => void;
  onEdit: (product: Product) => void;
}

export function ProductDetailDrawer({
  product,
  onClose,
  onEdit,
}: ProductDetailDrawerProps) {
  const { state, navigateTo } = useInventory();

  if (!product) return null;

  const summary = getProductStockSummary(state, product);
  const marketplaceRows = state.marketplaceStocks.filter(
    (m) => m.productId === product.id
  );
  const productMovements = state.movements
    .filter((m) => m.productId === product.id)
    .slice(0, 5);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#064B55]/35 backdrop-blur-[1px]">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-lg bg-white h-full border-l border-[#DCE6E9] shadow-xl flex flex-col"
      >
        <div className="px-6 py-4 border-b border-[#DCE6E9] flex items-center justify-between shrink-0">
          <div>
            <p className="text-xs font-mono-tabular text-[#0E6670] font-semibold">
              {product.sku}
            </p>
            <h2 className="text-base font-semibold text-[#173E48]">Product Details</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onEdit(product)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCE6E9] text-[#173E48] hover:bg-[#F3F8FA]"
            >
              <Edit2 className="h-3.5 w-3.5" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#71858A] hover:bg-[#F3F8FA]"
              aria-label="Close details"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="p-6 flex-1 min-h-0 overflow-y-auto ayksa-scroll space-y-6">
          {/* Header summary */}
          <div className="flex items-start gap-4">
            <ProductThumb src={product.imageUrl} alt={product.name} size="lg" />
            <div className="min-w-0 flex-1">
              <h3 className="text-base font-semibold text-[#173E48]">{product.name}</h3>
              <p className="text-xs text-[#71858A] mt-0.5">
                {product.brand} · {product.category}
                {product.variant ? ` · ${product.variant}` : ''}
                {product.colour ? ` · ${product.colour}` : ''} · {product.unitOfMeasurement}
              </p>
              {product.specs && (
                <p className="text-xs text-[#0E6670] mt-1 font-medium">{product.specs}</p>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <StatusIndicator status={summary.healthStatus} />
                <span className="text-xs text-[#71858A]">·</span>
                <StatusIndicator status={product.status} />
                {(product.expectedQuantity ?? 0) > 0 && (
                  <>
                    <span className="text-xs text-[#71858A]">·</span>
                    <span className="text-xs font-medium text-[#0E6670] tabular-nums">
                      Expected (Pending GRN): {formatNumber(product.expectedQuantity ?? 0)}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Pricing & Balance Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-[#DCE6E9]">
            <div>
              <p className="text-[11px] text-[#71858A]">Weighted Avg Cost</p>
              <p className="text-sm font-bold text-[#173E48] tabular-nums mt-0.5">
                {formatINR(product.averageCost)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#71858A]">Selling Price</p>
              <p className="text-sm font-bold text-[#173E48] tabular-nums mt-0.5">
                {formatINR(product.sellingPrice)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#71858A]">Stock Value</p>
              <p className="text-sm font-bold text-[#064B55] tabular-nums mt-0.5">
                {formatINR(summary.stockValue)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#71858A]">Min Stock Level</p>
              <p className="text-sm font-bold text-[#173E48] tabular-nums mt-0.5">
                {formatNumber(product.minimumStockLevel)}
              </p>
            </div>
          </div>

          {/* Warehouse Breakdown */}
          <div className="pt-4 border-t border-[#DCE6E9] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-[#173E48]">
                Warehouse Stock Breakdown
              </h4>
            </div>
            {state.warehouses.length === 0 ? (
              <div className="p-4 text-center border border-dashed border-[#DCE6E9] rounded-lg bg-[#F3F8FA]/50 text-xs text-[#71858A]">
                No warehouses created yet. Add a warehouse in Inventory → Warehouse Stock, then receive stock via Stock Inward (GRN).
              </div>
            ) : (
              <div className="border border-[#DCE6E9] rounded-lg overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-[#F3F8FA] text-[#71858A]">
                    <tr>
                      <th className="text-left px-3 py-2 font-medium">Warehouse</th>
                      <th className="text-right px-3 py-2 font-medium">Physical</th>
                      <th className="text-right px-3 py-2 font-medium">Reserved</th>
                      <th className="text-right px-3 py-2 font-medium">Available</th>
                      <th className="text-right px-3 py-2 font-medium">In Transit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE6E9] tabular-nums">
                    {state.warehouses.map((wh) => {
                      const bal = getBalance(state, product.id, wh.id);
                      const phys = bal?.physicalQuantity ?? 0;
                      const res = bal?.reservedQuantity ?? 0;
                      const avail = getAvailableQuantity(bal);
                      const transit = bal?.inTransitQuantity ?? 0;
                      return (
                        <tr key={wh.id}>
                          <td className="px-3 py-2 font-medium text-[#173E48]">
                            {wh.name}
                          </td>
                          <td className="px-3 py-2 text-right">{formatNumber(phys)}</td>
                          <td className="px-3 py-2 text-right text-[#71858A]">
                            {formatNumber(res)}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold text-[#064B55]">
                            {formatNumber(avail)}
                          </td>
                          <td className="px-3 py-2 text-right text-[#0E6670]">
                            {formatNumber(transit)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigateTo('stock-inward', { inwardProductId: product.id });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Receive Stock (GRN)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigateTo('inventory', { inventoryTab: 'marketplace' });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#064B55] text-white hover:bg-[#0E6670]"
              >
                <PackagePlus className="h-3.5 w-3.5" />
                <span>Allocate to Marketplace</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigateTo('stock-operations', {
                    operationsTab: 'transfers',
                    transferProductId: product.id,
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCE6E9] bg-white text-[#173E48] hover:border-[#0E6670]"
              >
                <ArrowLeftRight className="h-3.5 w-3.5 text-[#0E6670]" />
                <span>Transfer Stock</span>
              </button>
            </div>
          </div>

          {/* Marketplace Allocations */}
          {marketplaceRows.length > 0 && (
            <div className="pt-4 border-t border-[#DCE6E9]">
              <h4 className="text-xs font-semibold text-[#173E48] mb-2.5">
                Marketplace Tracking (Separate from Warehouse)
              </h4>
              <div className="border border-[#DCE6E9] rounded-lg overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-[#F3F8FA] text-[#71858A]">
                    <tr>
                      <th className="text-left px-3 py-2 font-medium">Channel</th>
                      <th className="text-right px-3 py-2 font-medium">Sent</th>
                      <th className="text-right px-3 py-2 font-medium">Sold</th>
                      <th className="text-right px-3 py-2 font-medium">Returned</th>
                      <th className="text-right px-3 py-2 font-medium">Remaining</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE6E9] tabular-nums">
                    {marketplaceRows.map((m) => (
                      <tr key={m.id}>
                        <td className="px-3 py-2 font-medium text-[#173E48]">
                          {m.marketplace === 'Other' && m.channelLabel
                            ? m.channelLabel
                            : m.marketplace}
                        </td>
                        <td className="px-3 py-2 text-right">{m.sentQuantity}</td>
                        <td className="px-3 py-2 text-right">{m.soldQuantity}</td>
                        <td className="px-3 py-2 text-right">{m.returnedQuantity}</td>
                        <td className="px-3 py-2 text-right font-semibold text-[#064B55]">
                          {getMarketplaceRemaining(m)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Image Update History */}
          {product.imageHistory && product.imageHistory.length > 0 && (
            <div className="pt-4 border-t border-[#DCE6E9]">
              <h4 className="text-xs font-semibold text-[#173E48] mb-2.5">
                Canonical Image Update History ({product.imageHistory.length})
              </h4>
              <div className="space-y-2">
                {product.imageHistory.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between gap-3 text-xs p-2.5 rounded-lg bg-[#F3F8FA] border border-[#DCE6E9]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <ProductThumb src={h.previousUrl} alt="Previous" size="sm" />
                      <span className="text-[#71858A]">→</span>
                      <ProductThumb src={h.newUrl} alt="Updated" size="sm" />
                      <div className="min-w-0">
                        <p className="font-medium text-[#173E48] truncate">{h.source}</p>
                        <p className="text-[11px] text-[#71858A] truncate">
                          By {h.changedBy} · {formatDate(h.changedAt)}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recent Movements */}
          <div className="pt-4 border-t border-[#DCE6E9]">
            <h4 className="text-xs font-semibold text-[#173E48] mb-2.5">
              Recent Movements
            </h4>
            {productMovements.length === 0 ? (
              <p className="text-xs text-[#71858A]">No movement records yet.</p>
            ) : (
              <div className="space-y-2">
                {productMovements.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between text-xs py-1.5 border-b border-[#DCE6E9] last:border-b-0"
                  >
                    <div>
                      <p className="font-medium text-[#173E48]">
                        {m.movementType} · {m.referenceNumber}
                      </p>
                      <p className="text-[#71858A]">
                        {m.warehouseName} · {formatDate(m.date)}
                      </p>
                    </div>
                    <span
                      className={`font-semibold tabular-nums ${
                        m.quantityIn > 0 ? 'text-emerald-700' : 'text-[#173E48]'
                      }`}
                    >
                      {m.quantityIn > 0 ? `+${m.quantityIn}` : `-${m.quantityOut}`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
