import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  Package,
  PackageCheck,
  Plus,
  Send,
  Store,
  XCircle,
} from 'lucide-react';
import { useMemo } from 'react';
import { ProductThumb } from '../components/ui/ProductThumb';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { useInventory } from '../context/InventoryContext';
import {
  calculateDashboardKPIs,
  getAvailableQuantity,
  getMarketplaceRemaining,
  getProductStockSummary,
} from '../services/stockEngine';
import { formatDate, formatDateTime, formatINR, formatNumber } from '../utils/formatters';

export function DashboardPage() {
  const { state, navigateTo } = useInventory();

  const kpis = useMemo(() => calculateDashboardKPIs(state), [state]);

  const warehouseDistribution = useMemo(() => {
    const totalPhysical = Math.max(1, kpis.physicalStock);
    return state.warehouses.map((wh) => {
      const balances = state.stockBalances.filter((b) => b.warehouseId === wh.id);
      const physical = balances.reduce((acc, b) => acc + b.physicalQuantity, 0);
      const reserved = balances.reduce((acc, b) => acc + b.reservedQuantity, 0);
      const available = balances.reduce((acc, b) => acc + getAvailableQuantity(b), 0);
      const inTransit = balances.reduce((acc, b) => acc + b.inTransitQuantity, 0);
      const value = balances.reduce((acc, b) => {
        const prod = state.products.find((p) => p.id === b.productId);
        return acc + b.physicalQuantity * (prod?.averageCost ?? 0);
      }, 0);
      return {
        warehouse: wh,
        physical,
        reserved,
        available,
        inTransit,
        value,
        sharePct: Math.round((physical / totalPhysical) * 100),
      };
    });
  }, [state, kpis.physicalStock]);

  const marketplaceSummary = useMemo(() => {
    const channels = new Map<
      string,
      {
        channel: string;
        sent: number;
        sold: number;
        returned: number;
        remaining: number;
        discrepancies: number;
      }
    >();

    for (const m of state.marketplaceStocks) {
      const label =
        m.marketplace === 'Other' && m.channelLabel ? m.channelLabel : m.marketplace;
      const prev = channels.get(label) ?? {
        channel: label,
        sent: 0,
        sold: 0,
        returned: 0,
        remaining: 0,
        discrepancies: 0,
      };
      prev.sent += m.sentQuantity;
      prev.sold += m.soldQuantity;
      prev.returned += m.returnedQuantity;
      prev.remaining += getMarketplaceRemaining(m);
      if (m.reconciliationStatus === 'Discrepancy') {
        prev.discrepancies += 1;
      }
      channels.set(label, prev);
    }

    return Array.from(channels.values());
  }, [state.marketplaceStocks]);

  const openDiscrepancies = useMemo(() => {
    return state.reconciliationDiscrepancies.filter(
      (d) =>
        d.discrepancyType !== 'Matched' &&
        d.investigationStatus !== 'Resolved' &&
        d.investigationStatus !== 'Closed' &&
        d.investigationStatus !== 'Matched'
    );
  }, [state.reconciliationDiscrepancies]);

  const inwardOutwardSeries = useMemo(() => {
    const dayMap = new Map<string, { label: string; inward: number; outward: number }>();

    const sorted = [...state.movements].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );

    for (const mov of sorted) {
      const dayKey = mov.date.slice(0, 10);
      const parsedDate = new Date(`${dayKey}T00:00:00`);
      const shortLabel = Number.isNaN(parsedDate.getTime())
        ? formatDate(dayKey)
        : parsedDate.toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
          });
      const existing = dayMap.get(dayKey) ?? {
        label: shortLabel,
        inward: 0,
        outward: 0,
      };
      if (mov.movementType !== 'Reservation Release') {
        existing.inward += mov.quantityIn;
        existing.outward += mov.quantityOut;
      }
      dayMap.set(dayKey, existing);
    }

    const entries = Array.from(dayMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-7)
      .map(([, v]) => v);

    const maxVal = Math.max(10, ...entries.flatMap((e) => [e.inward, e.outward]));

    return { entries, maxVal };
  }, [state.movements]);

  const lowStockProducts = useMemo(() => {
    return state.products
      .map((p) => getProductStockSummary(state, p))
      .filter((s) => s.healthStatus === 'Low Stock' || s.healthStatus === 'Out of Stock');
  }, [state]);

  const recentMovements = useMemo(() => {
    return [...state.movements]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 6);
  }, [state.movements]);

  const kpiCards = [
    {
      label: 'Total Products',
      value: formatNumber(kpis.totalProducts),
      subtext: 'Central catalog SKUs',
      icon: Package,
      accent: 'text-[#0E6670] bg-[#F3F8FA]',
      onClick: () =>
        navigateTo('inventory', { inventoryTab: 'products', stockStatusFilter: 'ALL' }),
    },
    {
      label: 'Total Warehouse Physical Stock',
      value: formatNumber(kpis.physicalStock),
      subtext: `${kpis.totalWarehouses} active warehouses`,
      icon: Boxes,
      accent: 'text-[#0E6670] bg-[#F3F8FA]',
      onClick: () => navigateTo('inventory', { inventoryTab: 'warehouses' }),
    },
    {
      label: 'Reserved Stock',
      value: formatNumber(kpis.reservedStock),
      subtext: 'Committed to orders',
      icon: Lock,
      accent: 'text-[#064B55] bg-[#83D4CE]/25',
      onClick: () =>
        navigateTo('stock-operations', { operationsTab: 'dispatches' }),
    },
    {
      label: 'Available Stock',
      value: formatNumber(kpis.availableStock),
      subtext: 'Physical minus reserved',
      icon: CheckCircle2,
      accent: 'text-emerald-700 bg-emerald-50',
      onClick: () =>
        navigateTo('inventory', { inventoryTab: 'products', stockStatusFilter: 'In Stock' }),
    },
    {
      label: 'Marketplace Stock',
      value: formatNumber(kpis.marketplaceStock),
      subtext: 'Flipkart & external channels',
      icon: Store,
      accent: 'text-[#0E6670] bg-[#F3F8FA]',
      onClick: () => navigateTo('inventory', { inventoryTab: 'marketplace' }),
    },
    {
      label: 'Low Stock',
      value: formatNumber(kpis.lowStockCount),
      subtext: 'At or below minimum',
      icon: AlertTriangle,
      accent:
        kpis.lowStockCount > 0
          ? 'text-amber-700 bg-amber-50'
          : 'text-[#71858A] bg-[#F3F8FA]',
      onClick: () =>
        navigateTo('inventory', { inventoryTab: 'products', stockStatusFilter: 'Low Stock' }),
    },
    {
      label: 'Out of Stock',
      value: formatNumber(kpis.outOfStockCount),
      subtext: 'Zero available units',
      icon: XCircle,
      accent:
        kpis.outOfStockCount > 0
          ? 'text-red-700 bg-red-50'
          : 'text-[#71858A] bg-[#F3F8FA]',
      onClick: () =>
        navigateTo('inventory', {
          inventoryTab: 'products',
          stockStatusFilter: 'Out of Stock',
        }),
    },
    {
      label: 'Reconciliation Discrepancies',
      value: formatNumber(kpis.reconciliationDiscrepancies),
      subtext:
        kpis.reconciliationDiscrepancies > 0
          ? 'Unresolved stock mismatches'
          : 'All counts reconciled',
      icon: ClipboardCheck,
      accent:
        kpis.reconciliationDiscrepancies > 0
          ? 'text-amber-700 bg-amber-50'
          : 'text-emerald-700 bg-emerald-50',
      onClick: () =>
        navigateTo('movement-reports', { reportsTab: 'reconciliation' }),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Quick Actions Strip */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 bg-white border border-[#DCE6E9] rounded-xl px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-[#173E48]">Quick Inventory Actions</h2>
          <p className="text-xs text-[#71858A]">
            Manage Tunez products, record inward GRNs, transfer between hubs, or reconcile stock.
          </p>
        </div>
        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              navigateTo('inventory', { inventoryTab: 'products', openAddProduct: true })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Product</span>
          </button>
          <button
            type="button"
            onClick={() => navigateTo('stock-inward')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#064B55] text-white hover:bg-[#0E6670] transition-colors whitespace-nowrap shrink-0"
          >
            <PackageCheck className="h-3.5 w-3.5" />
            <span>Receive Stock</span>
          </button>
          <button
            type="button"
            onClick={() => navigateTo('stock-operations', { operationsTab: 'transfers' })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-[#DCE6E9] text-[#173E48] hover:bg-[#F3F8FA] transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeftRight className="h-3.5 w-3.5 text-[#0E6670]" />
            <span>Transfer Stock</span>
          </button>
          <button
            type="button"
            onClick={() => navigateTo('stock-operations', { operationsTab: 'dispatches' })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-[#DCE6E9] text-[#173E48] hover:bg-[#F3F8FA] transition-colors whitespace-nowrap shrink-0"
          >
            <Send className="h-3.5 w-3.5 text-[#0E6670]" />
            <span>Create Dispatch</span>
          </button>
        </div>
      </div>

      {/* Eight Dynamic KPI Cards */}
      <section aria-label="Key inventory indicators">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.label}
                type="button"
                onClick={card.onClick}
                className="group text-left bg-white border border-[#DCE6E9] rounded-xl p-4 hover:border-[#0E6670] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0E6670]"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="text-xs font-medium text-[#71858A]">{card.label}</span>
                  <span
                    className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${card.accent}`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2.5 text-2xl font-bold text-[#173E48] tabular-nums font-display">
                  {card.value}
                </p>
                <div className="mt-1.5 flex items-center justify-between text-xs text-[#71858A]">
                  <span>{card.subtext}</span>
                  <ArrowRight className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100 text-[#0E6670] transition-opacity" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Middle Row: Warehouse Distribution + Inward vs Outward Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Warehouse-wise Stock Distribution */}
        <section className="bg-white border border-[#DCE6E9] rounded-xl p-5 flex flex-col">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#173E48]">
                Warehouse-Wise Stock Distribution
              </h2>
              <p className="text-xs text-[#71858A]">
                Total Stock Value:{' '}
                <span className="font-semibold text-[#064B55] tabular-nums">
                  {formatINR(kpis.totalStockValue)}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigateTo('inventory', { inventoryTab: 'warehouses' })}
              className="text-xs font-medium text-[#0E6670] hover:text-[#064B55] whitespace-nowrap"
            >
              View Matrix
            </button>
          </div>

          <div className="space-y-4 flex-1 flex flex-col justify-center">
            {warehouseDistribution.length === 0 ? (
              <div className="py-10 text-center space-y-2.5">
                <p className="text-xs text-[#71858A]">
                  No warehouses configured yet.
                </p>
                <button
                  type="button"
                  onClick={() => navigateTo('inventory', { inventoryTab: 'warehouses' })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0] transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Warehouse</span>
                </button>
              </div>
            ) : (
              warehouseDistribution.map((row) => (
                <div
                  key={row.warehouse.id}
                  className="pb-4 border-b border-[#DCE6E9] last:border-b-0 last:pb-0"
                >
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <div>
                      <span className="font-semibold text-[#173E48]">
                        {row.warehouse.name}
                      </span>
                      <span className="ml-2 text-xs text-[#71858A]">
                        {row.warehouse.location}
                      </span>
                    </div>
                    <span className="font-semibold text-[#173E48] tabular-nums">
                      {formatNumber(row.physical)} units ({row.sharePct}%)
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div className="mt-2 h-2.5 w-full rounded-full bg-[#F3F8FA] overflow-hidden border border-[#DCE6E9]/60">
                    <div
                      className="h-full bg-[#0E6670] rounded-full transition-all"
                      style={{ width: `${Math.min(100, row.sharePct)}%` }}
                    />
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#71858A] tabular-nums">
                    <span>Available: {formatNumber(row.available)}</span>
                    <span>Reserved: {formatNumber(row.reserved)}</span>
                    {row.inTransit > 0 && (
                      <span className="text-[#0E6670] font-medium">
                        In Transit: {formatNumber(row.inTransit)}
                      </span>
                    )}
                    <span className="ml-auto font-medium text-[#173E48]">
                      Value: {formatINR(row.value)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Stock Inward vs Outward Chart */}
        <section className="bg-white border border-[#DCE6E9] rounded-xl p-5 flex flex-col">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#173E48]">
                Stock Inward vs Outward
              </h2>
              <p className="text-xs text-[#71858A]">
                Computed directly from recorded stock movement dates
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#71858A] shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#0E6670]" />
                Inward
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#83D4CE]" />
                Outward
              </span>
            </div>
          </div>

          {inwardOutwardSeries.entries.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-10 text-xs text-[#71858A]">
              No stock movements recorded yet.
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-end pt-2">
              <div
                className="grid gap-3 sm:gap-4 items-end h-44 border-b border-[#DCE6E9] pb-2"
                style={{
                  gridTemplateColumns: `repeat(${inwardOutwardSeries.entries.length}, minmax(0, 1fr))`,
                }}
              >
                {inwardOutwardSeries.entries.map((item) => {
                  const inHeight = Math.round(
                    (item.inward / inwardOutwardSeries.maxVal) * 100
                  );
                  const outHeight = Math.round(
                    (item.outward / inwardOutwardSeries.maxVal) * 100
                  );
                  return (
                    <div
                      key={item.label}
                      className="flex flex-col items-center justify-end h-full group"
                    >
                      <div className="flex items-end gap-1.5 h-36 w-full justify-center">
                        <div className="flex flex-col items-center justify-end h-full w-3.5 sm:w-4">
                          {item.inward > 0 && (
                            <span className="text-[10px] text-[#0E6670] font-medium tabular-nums mb-0.5">
                              {item.inward}
                            </span>
                          )}
                          <div
                            className="w-full rounded-t bg-[#0E6670] transition-all"
                            style={{
                              height: `${item.inward > 0 ? Math.max(8, inHeight) : 0}%`,
                            }}
                            title={`${item.label} Inward: ${item.inward}`}
                          />
                        </div>
                        <div className="flex flex-col items-center justify-end h-full w-3.5 sm:w-4">
                          {item.outward > 0 && (
                            <span className="text-[10px] text-[#173E48] font-medium tabular-nums mb-0.5">
                              {item.outward}
                            </span>
                          )}
                          <div
                            className="w-full rounded-t bg-[#83D4CE] transition-all"
                            style={{
                              height: `${item.outward > 0 ? Math.max(8, outHeight) : 0}%`,
                            }}
                            title={`${item.label} Outward: ${item.outward}`}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div
                className="grid gap-3 sm:gap-4 pt-2"
                style={{
                  gridTemplateColumns: `repeat(${inwardOutwardSeries.entries.length}, minmax(0, 1fr))`,
                }}
              >
                {inwardOutwardSeries.entries.map((item) => (
                  <span
                    key={item.label}
                    className="text-[11px] font-medium text-center text-[#71858A] whitespace-nowrap"
                  >
                    {item.label}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Marketplace Summary + Reconciliation Discrepancy Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Marketplace Stock Summary */}
        <section className="bg-white border border-[#DCE6E9] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#DCE6E9] flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#173E48]">
                Marketplace Stock Summary
              </h2>
              <p className="text-xs text-[#71858A]">
                Last Marketplace Import:{' '}
                <span className="font-medium text-[#173E48]">
                  {state.lastMarketplaceSyncAt
                    ? formatDateTime(state.lastMarketplaceSyncAt)
                    : 'Not imported yet'}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigateTo('inventory', { inventoryTab: 'marketplace' })}
              className="text-xs font-medium text-[#0E6670] hover:text-[#064B55] whitespace-nowrap"
            >
              Open Marketplace
            </button>
          </div>

          {marketplaceSummary.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#71858A]">
              No marketplace allocations recorded yet.
            </div>
          ) : (
            <div className="max-h-[320px] overflow-auto ayksa-scroll">
              <table className="w-full text-xs sm:text-sm">
                <thead className="sticky top-0 z-10 bg-[#F3F8FA] border-b border-[#DCE6E9] text-xs text-[#71858A]">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-semibold">Channel</th>
                    <th className="text-right px-3 py-2.5 font-semibold">Sent</th>
                    <th className="text-right px-3 py-2.5 font-semibold">Sold</th>
                    <th className="text-right px-3 py-2.5 font-semibold">Returned</th>
                    <th className="text-right px-3 py-2.5 font-semibold">Remaining</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Mismatches</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE6E9] tabular-nums">
                  {marketplaceSummary.map((row) => (
                    <tr key={row.channel} className="hover:bg-[#F3F8FA]/60">
                      <td className="px-4 py-3 font-semibold text-[#173E48]">
                        {row.channel}
                      </td>
                      <td className="px-3 py-3 text-right">{formatNumber(row.sent)}</td>
                      <td className="px-3 py-3 text-right">{formatNumber(row.sold)}</td>
                      <td className="px-3 py-3 text-right text-amber-700">
                        {formatNumber(row.returned)}
                      </td>
                      <td className="px-3 py-3 text-right font-bold text-[#064B55]">
                        {formatNumber(row.remaining)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {row.discrepancies > 0 ? (
                          <span className="text-xs font-semibold text-red-700">
                            {row.discrepancies} flagged
                          </span>
                        ) : (
                          <span className="text-xs font-medium text-emerald-700">
                            Synced
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Unresolved Reconciliation Alerts */}
        <section className="bg-white border border-[#DCE6E9] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#DCE6E9] flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#173E48]">
                Unresolved Reconciliation Alerts
              </h2>
              <p className="text-xs text-[#71858A]">
                System vs physical warehouse vs marketplace count variances
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                navigateTo('movement-reports', { reportsTab: 'reconciliation' })
              }
              className="text-xs font-medium text-[#0E6670] hover:text-[#064B55] whitespace-nowrap"
            >
              Reconciliation
            </button>
          </div>

          {openDiscrepancies.length === 0 ? (
            <div className="p-8 text-center">
              <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto mb-2" />
              <p className="text-sm font-medium text-[#173E48]">
                No unresolved reconciliation discrepancies
              </p>
              <p className="text-xs text-[#71858A] mt-1">
                System, physical warehouse, and marketplace counts match.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#DCE6E9] max-h-[320px] overflow-y-auto ayksa-scroll">
              {openDiscrepancies.slice(0, 5).map((disc) => {
                const prod = state.products.find((p) => p.id === disc.productId);
                const wh = state.warehouses.find((w) => w.id === disc.warehouseId);
                return (
                  <div
                    key={disc.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F3F8FA]/60"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono-tabular text-xs font-semibold text-[#064B55]">
                          {prod?.sku ?? 'SKU'}
                        </span>
                        <span className="text-sm font-medium text-[#173E48] truncate">
                          {prod?.name ?? 'Product'}
                        </span>
                        <StatusIndicator status={disc.investigationStatus} />
                      </div>
                      <p className="text-xs text-[#71858A] mt-0.5 tabular-nums">
                        {wh?.name ?? 'Warehouse'} · {disc.discrepancyType} · Phys var:{' '}
                        {disc.physicalVariance > 0
                          ? `+${disc.physicalVariance}`
                          : disc.physicalVariance}{' '}
                        · Mkt var:{' '}
                        {disc.marketplaceVariance > 0
                          ? `+${disc.marketplaceVariance}`
                          : disc.marketplaceVariance}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        navigateTo('movement-reports', { reportsTab: 'reconciliation' })
                      }
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0] whitespace-nowrap shrink-0"
                    >
                      Investigate
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Bottom Row: Low Stock Products + Recent Movements */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Low-Stock Products */}
        <section className="bg-white border border-[#DCE6E9] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#DCE6E9] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#173E48]">
                Low-Stock & Reorder Alerts
              </h2>
              <p className="text-xs text-[#71858A]">
                Products at or below configured minimum stock level
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                navigateTo('inventory', {
                  inventoryTab: 'products',
                  stockStatusFilter: 'Low Stock',
                })
              }
              className="text-xs font-medium text-[#0E6670] hover:text-[#064B55]"
            >
              View All
            </button>
          </div>

          {lowStockProducts.length === 0 ? (
            <div className="p-8 text-center">
              <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto mb-2" />
              <p className="text-sm font-medium text-[#173E48]">
                All products are adequately stocked
              </p>
              <p className="text-xs text-[#71858A] mt-1">
                No SKUs are currently below their minimum stock threshold.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#DCE6E9] max-h-[320px] overflow-y-auto ayksa-scroll">
              {lowStockProducts.map((summary) => (
                <div
                  key={summary.product.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[#F3F8FA]/60 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ProductThumb
                      src={summary.product.imageUrl}
                      alt={summary.product.name}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#173E48] truncate">
                        {summary.product.name}
                      </p>
                      <p className="text-xs text-[#71858A] font-mono-tabular">
                        {summary.product.sku} · Min: {summary.product.minimumStockLevel}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right tabular-nums">
                      <p
                        className={`text-sm font-bold ${
                          summary.healthStatus === 'Out of Stock'
                            ? 'text-red-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {formatNumber(summary.availableStock)} avail
                      </p>
                      <p className="text-[11px] text-[#71858A]">
                        {formatNumber(summary.physicalStock)} physical
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateTo('stock-inward')}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0] transition-colors whitespace-nowrap"
                    >
                      Restock
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Stock Movements */}
        <section className="bg-white border border-[#DCE6E9] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#DCE6E9] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#173E48]">
                Recent Stock Movements
              </h2>
              <p className="text-xs text-[#71858A]">
                Latest confirmed receipts, transfers, adjustments, and dispatches
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                navigateTo('movement-reports', { reportsTab: 'movements' })
              }
              className="text-xs font-medium text-[#0E6670] hover:text-[#064B55]"
            >
              Full Ledger
            </button>
          </div>

          {recentMovements.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#71858A]">
              No stock movements logged yet.
            </div>
          ) : (
            <div className="divide-y divide-[#DCE6E9] max-h-[320px] overflow-y-auto ayksa-scroll">
              {recentMovements.map((mov) => {
                const isIn = mov.quantityIn > 0;
                return (
                  <div
                    key={mov.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#F3F8FA]/60 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${
                          isIn
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-[#F3F8FA] text-[#0E6670]'
                        }`}
                      >
                        {isIn ? (
                          <ArrowDownLeft className="h-4 w-4" />
                        ) : (
                          <ArrowUpRight className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#173E48] truncate">
                          {mov.movementType} ·{' '}
                          <span className="font-mono-tabular text-xs">{mov.sku}</span>
                        </p>
                        <p className="text-xs text-[#71858A] truncate">
                          {mov.warehouseName} · {mov.referenceNumber} ·{' '}
                          {formatDate(mov.date)}
                        </p>
                      </div>
                    </div>
                    <div className="text-right tabular-nums shrink-0">
                      <p
                        className={`text-sm font-semibold ${
                          isIn ? 'text-emerald-700' : 'text-[#173E48]'
                        }`}
                      >
                        {isIn ? `+${mov.quantityIn}` : `-${mov.quantityOut}`}
                      </p>
                      <p className="text-[11px] text-[#71858A]">
                        Bal: {formatNumber(mov.balanceAfter)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
