import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Plus,
  Send,
  ShieldAlert,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { useInventory } from '../context/InventoryContext';
import { getAvailableQuantity, getBalance } from '../services/stockEngine';
import {
  AdjustmentReason,
  AdjustmentType,
  StockOperationsTabId,
} from '../types/inventory';
import {
  formatDate,
  formatINR,
  formatNumber,
  generateReferenceNumber,
  toInputDate,
} from '../utils/formatters';

const ADJUSTMENT_REASONS: AdjustmentReason[] = [
  'Physical count mismatch',
  'Damaged goods',
  'Lost goods',
  'Returned goods',
  'Expired goods',
  'Data correction',
  'Other',
];

interface DispatchDraftRow {
  key: string;
  productId: string;
  quantity: string;
  releaseReservedQuantity: string;
}

export function StockOperationsPage() {
  const {
    state,
    currentUser,
    users,
    operationsTab,
    setOperationsTab,
    pendingTransferProductId,
    clearPendingTransferProductId,
    switchUser,
    createTransfer,
    dispatchTransfer,
    receiveTransfer,
    createAdjustment,
    submitAdjustment,
    decideAdjustment,
    confirmDispatch,
    reserveOrder,
    cancelOrder,
    dispatchOrderReservation,
    recordReturn,
  } = useInventory();

  // ---------------- TAB A: STOCK TRANSFER ----------------
  const [trfSourceId, setTrfSourceId] = useState(state.warehouses[0]?.id ?? '');
  const [trfDestId, setTrfDestId] = useState(
    state.warehouses[1]?.id ?? state.warehouses[0]?.id ?? ''
  );
  const [trfProductId, setTrfProductId] = useState(state.products[0]?.id ?? '');
  const [trfQty, setTrfQty] = useState('10');
  const [trfNotes, setTrfNotes] = useState('');

  useEffect(() => {
    if (pendingTransferProductId) {
      setTrfProductId(pendingTransferProductId);
      clearPendingTransferProductId();
    }
  }, [pendingTransferProductId, clearPendingTransferProductId]);

  const nextTransferNumber = useMemo(
    () =>
      generateReferenceNumber(
        'TRF',
        state.transfers.map((t) => t.transferNumber)
      ),
    [state.transfers]
  );

  const trfAvailable = useMemo(() => {
    const bal = getBalance(state, trfProductId, trfSourceId);
    return getAvailableQuantity(bal);
  }, [state, trfProductId, trfSourceId]);

  // ---------------- TAB B: STOCK ADJUSTMENT ----------------
  const [adjWarehouseId, setAdjWarehouseId] = useState(state.warehouses[0]?.id ?? '');
  const [adjProductId, setAdjProductId] = useState(state.products[0]?.id ?? '');
  const [adjType, setAdjType] = useState<AdjustmentType>('Increase');
  const [adjQty, setAdjQty] = useState('1');
  const [adjReason, setAdjReason] = useState<AdjustmentReason>('Physical count mismatch');
  const [adjNotes, setAdjNotes] = useState('');
  const [rejectModal, setRejectModal] = useState<{
    open: boolean;
    adjustmentId: string;
    reason: string;
  }>({ open: false, adjustmentId: '', reason: '' });

  const nextAdjustmentNumber = useMemo(
    () =>
      generateReferenceNumber(
        'ADJ',
        state.adjustments.map((a) => a.adjustmentNumber)
      ),
    [state.adjustments]
  );

  const adjCurrentBalance = useMemo(() => {
    const bal = getBalance(state, adjProductId, adjWarehouseId);
    return {
      physical: bal?.physicalQuantity ?? 0,
      reserved: bal?.reservedQuantity ?? 0,
      available: getAvailableQuantity(bal),
    };
  }, [state, adjProductId, adjWarehouseId]);

  // ---------------- TAB C: STOCK DISPATCH ----------------
  const [dspOrderRef, setDspOrderRef] = useState('');
  const [dspCustomer, setDspCustomer] = useState('');
  const [dspWarehouseId, setDspWarehouseId] = useState(state.warehouses[0]?.id ?? '');
  const [dspDate, setDspDate] = useState(toInputDate());
  const [dspNotes, setDspNotes] = useState('');
  const [dspRows, setDspRows] = useState<DispatchDraftRow[]>([
    {
      key: 'dsp-row-1',
      productId: state.products[0]?.id ?? '',
      quantity: '5',
      releaseReservedQuantity: '0',
    },
  ]);
  const [confirmDispatchDialog, setConfirmDispatchDialog] = useState(false);

  const nextDispatchNumber = useMemo(
    () =>
      generateReferenceNumber(
        'DSP',
        state.dispatches.map((d) => d.dispatchNumber)
      ),
    [state.dispatches]
  );

  // ---------------- TAB C2: ORDER RESERVATION (PRD 5.2) ----------------
  const [resOrderRef, setResOrderRef] = useState('');
  const [resPartner, setResPartner] = useState('');
  const [resWarehouseId, setResWarehouseId] = useState(state.warehouses[0]?.id ?? '');
  const [resProductId, setResProductId] = useState(state.products[0]?.id ?? '');
  const [resQty, setResQty] = useState('10');

  const resAvailable = useMemo(() => {
    const bal = getBalance(state, resProductId, resWarehouseId);
    return getAvailableQuantity(bal);
  }, [state, resProductId, resWarehouseId]);

  // ---------------- TAB C3: RETURNED STOCK RECORDING ----------------
  const [retSource, setRetSource] = useState<
    | 'Customer'
    | 'Tunez Shop'
    | 'Ayksa Purchase Orders'
    | 'Flipkart'
    | 'Amazon'
    | 'Warehouse'
  >('Flipkart');
  const [retOrderRef, setRetOrderRef] = useState('');
  const [retWarehouseId, setRetWarehouseId] = useState(state.warehouses[0]?.id ?? '');
  const [retProductId, setRetProductId] = useState(state.products[0]?.id ?? '');
  const [retQty, setRetQty] = useState('1');
  const [retCondition, setRetCondition] = useState<'Resellable' | 'Damaged'>('Resellable');
  const [retNotes, setRetNotes] = useState('');

  // Auto-select first warehouse / product once created from empty state
  useEffect(() => {
    if (state.warehouses.length > 0) {
      const firstId = state.warehouses[0].id;
      const secondId = state.warehouses[1]?.id ?? firstId;
      if (!trfSourceId || !state.warehouses.some((w) => w.id === trfSourceId)) {
        setTrfSourceId(firstId);
      }
      if (!trfDestId || !state.warehouses.some((w) => w.id === trfDestId)) {
        setTrfDestId(secondId);
      }
      if (!adjWarehouseId || !state.warehouses.some((w) => w.id === adjWarehouseId)) {
        setAdjWarehouseId(firstId);
      }
      if (!dspWarehouseId || !state.warehouses.some((w) => w.id === dspWarehouseId)) {
        setDspWarehouseId(firstId);
      }
      if (!resWarehouseId || !state.warehouses.some((w) => w.id === resWarehouseId)) {
        setResWarehouseId(firstId);
      }
      if (!retWarehouseId || !state.warehouses.some((w) => w.id === retWarehouseId)) {
        setRetWarehouseId(firstId);
      }
    }
  }, [
    state.warehouses,
    trfSourceId,
    trfDestId,
    adjWarehouseId,
    dspWarehouseId,
    resWarehouseId,
    retWarehouseId,
  ]);

  useEffect(() => {
    if (state.products.length > 0) {
      const firstProdId = state.products[0].id;
      if (!trfProductId || !state.products.some((p) => p.id === trfProductId)) {
        setTrfProductId(firstProdId);
      }
      if (!adjProductId || !state.products.some((p) => p.id === adjProductId)) {
        setAdjProductId(firstProdId);
      }
      if (!resProductId || !state.products.some((p) => p.id === resProductId)) {
        setResProductId(firstProdId);
      }
      if (!retProductId || !state.products.some((p) => p.id === retProductId)) {
        setRetProductId(firstProdId);
      }
      setDspRows((prev) =>
        prev.some((r) => !r.productId)
          ? prev.map((r) => (r.productId ? r : { ...r, productId: firstProdId }))
          : prev
      );
    }
  }, [state.products, trfProductId, adjProductId, resProductId, retProductId]);

  const handleRecordReturn = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = recordReturn({
      source: retSource,
      orderReference: retOrderRef,
      warehouseId: retWarehouseId,
      productId: retProductId,
      quantity: Number(retQty),
      condition: retCondition,
      notes: retNotes,
    });
    if (ok) {
      setRetOrderRef('');
      setRetQty('1');
      setRetNotes('');
    }
  };

  const handleReserveOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = reserveOrder({
      orderReference: resOrderRef,
      partnerName: resPartner,
      warehouseId: resWarehouseId,
      productId: resProductId,
      quantity: Number(resQty),
    });
    if (ok) {
      setResOrderRef('');
      setResPartner('');
      setResQty('10');
    }
  };

  const handleCreateTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = createTransfer({
      sourceWarehouseId: trfSourceId,
      destinationWarehouseId: trfDestId,
      productId: trfProductId,
      quantity: Number(trfQty),
      notes: trfNotes,
    });
    if (ok) {
      setTrfQty('10');
      setTrfNotes('');
    }
  };

  const handleCreateAdjustment = (submitImmediately: boolean) => {
    const ok = createAdjustment({
      warehouseId: adjWarehouseId,
      productId: adjProductId,
      adjustmentType: adjType,
      quantity: Number(adjQty),
      reason: adjReason,
      notes: adjNotes,
      submitImmediately,
    });
    if (ok) {
      setAdjQty('1');
      setAdjNotes('');
    }
  };

  const addDispatchRow = () => {
    setDspRows((prev) => [
      ...prev,
      {
        key: `dsp-row-${Date.now()}`,
        productId: state.products[0]?.id ?? '',
        quantity: '1',
        releaseReservedQuantity: '0',
      },
    ]);
  };

  const removeDispatchRow = (key: string) => {
    if (dspRows.length <= 1) return;
    setDspRows((prev) => prev.filter((r) => r.key !== key));
  };

  const updateDispatchRow = (key: string, patch: Partial<DispatchDraftRow>) => {
    setDspRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };

  const handleConfirmDispatch = () => {
    const ok = confirmDispatch({
      orderReference: dspOrderRef,
      customerOrMarketplace: dspCustomer,
      warehouseId: dspWarehouseId,
      dispatchDate: dspDate,
      notes: dspNotes,
      items: dspRows.map((r) => ({
        productId: r.productId,
        quantity: Number(r.quantity),
        releaseReservedQuantity: Number(r.releaseReservedQuantity) || 0,
      })),
    });
    setConfirmDispatchDialog(false);
    if (ok) {
      setDspOrderRef('');
      setDspCustomer('');
      setDspNotes('');
      setDspRows([
        {
          key: `dsp-row-${Date.now()}`,
          productId: state.products[0]?.id ?? '',
          quantity: '5',
          releaseReservedQuantity: '0',
        },
      ]);
    }
  };

  const tabs: Array<{ id: StockOperationsTabId; label: string }> = [
    { id: 'transfers', label: 'Stock Transfer' },
    { id: 'adjustments', label: 'Stock Adjustment' },
    { id: 'dispatches', label: 'Stock Outward / Dispatch' },
  ];

  return (
    <div className="space-y-5">
      {/* Sub-Tabs */}
      <div className="lg:sticky lg:top-0 lg:z-20 lg:bg-[#F3F8FA]/95 lg:backdrop-blur-xs lg:-mx-7 lg:px-7 lg:-mt-7 lg:pt-5 lg:pb-3.5 lg:border-b lg:border-[#DCE6E9]/80">
        <div className="inline-flex items-center p-1 bg-white border border-[#DCE6E9] rounded-xl flex-wrap">
          {tabs.map((tab) => {
            const active = operationsTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setOperationsTab(tab.id)}
                className={`px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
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
      </div>

      {/* TAB A: STOCK TRANSFER */}
      {operationsTab === 'transfers' && (
        <div className="space-y-5">
          <section className="bg-white border border-[#DCE6E9] rounded-xl p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#DCE6E9] mb-4">
              <div>
                <h2 className="text-base font-semibold text-[#173E48]">
                  Create Inter-Warehouse Transfer
                </h2>
                <p className="text-xs text-[#71858A]">
                  Destination stock increases only after receipt confirmation. Inventory value is preserved.
                </p>
              </div>
              <span className="font-mono-tabular text-xs font-semibold text-[#064B55] bg-[#F3F8FA] border border-[#DCE6E9] px-3 py-1.5 rounded-lg self-start">
                {nextTransferNumber}
              </span>
            </div>

            <form
              onSubmit={handleCreateTransfer}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
            >
              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Source Warehouse *
                </label>
                <select
                  value={trfSourceId}
                  onChange={(e) => setTrfSourceId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg bg-white"
                >
                  {state.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Destination Warehouse *
                </label>
                <select
                  value={trfDestId}
                  onChange={(e) => setTrfDestId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg bg-white"
                >
                  {state.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Product *
                </label>
                <select
                  value={trfProductId}
                  onChange={(e) => setTrfProductId(e.target.value)}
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
                  Available at Source
                </label>
                <div className="px-3 py-2 text-sm font-bold text-[#064B55] bg-[#F3F8FA] border border-[#DCE6E9] rounded-lg tabular-nums">
                  {formatNumber(trfAvailable)} units
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Transfer Quantity *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={trfQty}
                  onChange={(e) => setTrfQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm tabular-nums border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  value={trfNotes}
                  onChange={(e) => setTrfNotes(e.target.value)}
                  placeholder="Optional transfer notes"
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#DCE6E9]">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#71858A]">
                  <span className="font-semibold text-[#173E48]">
                    Availability Across Hubs:
                  </span>
                  {state.warehouses.map((wh) => {
                    const bal = getBalance(state, trfProductId, wh.id);
                    const avail = getAvailableQuantity(bal);
                    return (
                      <span
                        key={wh.id}
                        className="px-2.5 py-1 rounded-md bg-[#F3F8FA] border border-[#DCE6E9] tabular-nums"
                      >
                        {wh.name}:{' '}
                        <strong className="text-[#064B55]">
                          {formatNumber(avail)} avail
                        </strong>
                        {(bal?.inTransitQuantity ?? 0) > 0 &&
                          ` (${bal?.inTransitQuantity} in transit)`}
                      </span>
                    );
                  })}
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0] shrink-0"
                >
                  Create Transfer
                </button>
              </div>
            </form>
          </section>

          {/* Transfer History */}
          <section className="bg-white border border-[#DCE6E9] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#DCE6E9]">
              <h3 className="text-sm font-semibold text-[#173E48]">
                Transfer History & Workflow
              </h3>
            </div>
            {state.transfers.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#71858A]">
                No stock transfers created yet. Use the form above to move inventory between warehouses.
              </div>
            ) : (
              <div className="max-h-[460px] overflow-auto ayksa-scroll">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10 bg-[#F3F8FA] border-b border-[#DCE6E9] text-xs text-[#71858A]">
                    <tr>
                      <th className="text-left px-4 py-3 font-semibold">Transfer #</th>
                      <th className="text-left px-3 py-3 font-semibold">Product</th>
                      <th className="text-left px-3 py-3 font-semibold">Route</th>
                      <th className="text-right px-3 py-3 font-semibold">Qty</th>
                      <th className="text-right px-3 py-3 font-semibold">Value</th>
                      <th className="text-left px-3 py-3 font-semibold">Status</th>
                      <th className="text-right px-4 py-3 font-semibold">Next Step</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE6E9]">
                    {state.transfers.map((trf) => {
                      const prod = state.products.find((p) => p.id === trf.productId);
                      const src = state.warehouses.find(
                        (w) => w.id === trf.sourceWarehouseId
                      );
                      const dst = state.warehouses.find(
                        (w) => w.id === trf.destinationWarehouseId
                      );
                      return (
                        <tr key={trf.id} className="hover:bg-[#F3F8FA]/60">
                          <td className="px-4 py-3 font-mono-tabular text-xs font-semibold text-[#064B55]">
                            {trf.transferNumber}
                            <span className="block font-sans font-normal text-[11px] text-[#71858A]">
                              {formatDate(trf.createdAt)}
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
                          <td className="px-3 py-3 text-xs text-[#173E48]">
                            <span className="inline-flex items-center gap-1.5">
                              <span>{src?.name}</span>
                              <ArrowRight className="h-3.5 w-3.5 text-[#0E6670]" />
                              <span>{dst?.name}</span>
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums font-semibold">
                            {formatNumber(trf.quantity)}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums text-xs">
                            {formatINR(trf.quantity * trf.unitCostAtTransfer)}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <StatusIndicator status={trf.status} />
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            {trf.status === 'Created' && (
                              <button
                                type="button"
                                onClick={() => dispatchTransfer(trf.id)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#064B55] text-white hover:bg-[#0E6670]"
                              >
                                <Truck className="h-3.5 w-3.5" />
                                <span>Dispatch Transfer</span>
                              </button>
                            )}
                            {trf.status === 'In Transit' && (
                              <button
                                type="button"
                                onClick={() => receiveTransfer(trf.id)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0]"
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>Confirm Receipt</span>
                              </button>
                            )}
                            {trf.status === 'Completed' && (
                              <span className="text-xs text-[#71858A]">
                                Received by {trf.receivedBy}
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

      {/* TAB B: STOCK ADJUSTMENT */}
      {operationsTab === 'adjustments' && (
        <div className="space-y-5">
          {/* Governance Banner */}
          <div className="bg-white border border-[#DCE6E9] rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <ShieldAlert className="h-5 w-5 text-[#0E6670] shrink-0 mt-0.5" />
              <div className="text-xs">
                <p className="font-semibold text-[#173E48]">
                  Dual-Control Approval Policy Active
                </p>
                <p className="text-[#71858A]">
                  Logged in as <span className="font-semibold text-[#173E48]">{currentUser.name}</span> ({currentUser.role}). Only an authorized approver can approve adjustments, and creators cannot approve their own requests.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] text-[#71858A]">Operator:</span>
              <select
                value={currentUser.id}
                onChange={(e) => switchUser(e.target.value)}
                aria-label="Switch active operator"
                className="px-2.5 py-1.5 text-xs border border-[#DCE6E9] rounded-lg bg-[#F3F8FA] font-medium text-[#173E48]"
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.canApproveAdjustments ? 'Approver' : 'Creator'})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Adjustment Form */}
          <section className="bg-white border border-[#DCE6E9] rounded-xl p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#DCE6E9] mb-4">
              <div>
                <h2 className="text-base font-semibold text-[#173E48]">
                  Create Stock Adjustment
                </h2>
                <p className="text-xs text-[#71858A]">
                  Pending adjustments do not change stock until approved by an authorized approver.
                </p>
              </div>
              <span className="font-mono-tabular text-xs font-semibold text-[#064B55] bg-[#F3F8FA] border border-[#DCE6E9] px-3 py-1.5 rounded-lg self-start">
                {nextAdjustmentNumber}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Warehouse *
                </label>
                <select
                  value={adjWarehouseId}
                  onChange={(e) => setAdjWarehouseId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg bg-white"
                >
                  {state.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Product *
                </label>
                <select
                  value={adjProductId}
                  onChange={(e) => setAdjProductId(e.target.value)}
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
                  Current Stock Balance
                </label>
                <div className="px-3 py-2 text-sm bg-[#F3F8FA] border border-[#DCE6E9] rounded-lg tabular-nums">
                  <span className="font-bold text-[#064B55]">
                    {formatNumber(adjCurrentBalance.available)} avail
                  </span>
                  <span className="text-xs text-[#71858A] ml-2">
                    ({formatNumber(adjCurrentBalance.physical)} physical)
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Adjustment Type *
                </label>
                <select
                  value={adjType}
                  onChange={(e) => setAdjType(e.target.value as AdjustmentType)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg bg-white"
                >
                  <option value="Increase">Increase (+)</option>
                  <option value="Decrease">Decrease (-)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Adjustment Quantity *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={adjQty}
                  onChange={(e) => setAdjQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm tabular-nums border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Reason *
                </label>
                <select
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value as AdjustmentReason)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg bg-white"
                >
                  {ADJUSTMENT_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  value={adjNotes}
                  onChange={(e) => setAdjNotes(e.target.value)}
                  placeholder="Describe audit findings or reason details"
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                />
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-[#DCE6E9] flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                onClick={() => handleCreateAdjustment(false)}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-[#DCE6E9] text-[#173E48] hover:bg-[#F3F8FA]"
              >
                Save as Created
              </button>
              <button
                type="button"
                onClick={() => handleCreateAdjustment(true)}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0]"
              >
                Submit for Approval
              </button>
            </div>
          </section>

          {/* Adjustment Approval Queue */}
          <section className="bg-white border border-[#DCE6E9] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#DCE6E9]">
              <h3 className="text-sm font-semibold text-[#173E48]">
                Stock Adjustments & Approval Register
              </h3>
            </div>
            {state.adjustments.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#71858A]">
                No stock adjustments logged yet. Create an adjustment request above when needed.
              </div>
            ) : (
              <div className="max-h-[460px] overflow-auto ayksa-scroll">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10 bg-[#F3F8FA] border-b border-[#DCE6E9] text-xs text-[#71858A]">
                    <tr>
                      <th className="text-left px-4 py-3 font-semibold">Adjustment #</th>
                      <th className="text-left px-3 py-3 font-semibold">Product</th>
                      <th className="text-left px-3 py-3 font-semibold">Warehouse</th>
                      <th className="text-right px-3 py-3 font-semibold">Change</th>
                      <th className="text-left px-3 py-3 font-semibold">Reason & Creator</th>
                      <th className="text-left px-3 py-3 font-semibold">Status</th>
                      <th className="text-right px-4 py-3 font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE6E9]">
                    {state.adjustments.map((adj) => {
                      const prod = state.products.find((p) => p.id === adj.productId);
                      const wh = state.warehouses.find((w) => w.id === adj.warehouseId);
                      const isCreator = adj.createdById === currentUser.id;
                      const canApproveHere =
                        adj.status === 'Pending Approval' &&
                        currentUser.canApproveAdjustments &&
                        !isCreator;

                      return (
                        <tr key={adj.id} className="hover:bg-[#F3F8FA]/60">
                          <td className="px-4 py-3 font-mono-tabular text-xs font-semibold text-[#064B55]">
                            {adj.adjustmentNumber}
                            <span className="block font-sans font-normal text-[11px] text-[#71858A]">
                              {formatDate(adj.createdAt)}
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            <p className="font-medium text-[#173E48]">{prod?.name}</p>
                            <p className="font-mono-tabular text-xs text-[#71858A]">
                              {prod?.sku}
                            </p>
                          </td>
                          <td className="px-3 py-3 text-xs text-[#71858A]">
                            {wh?.name}
                          </td>
                          <td
                            className={`px-3 py-3 text-right tabular-nums font-bold ${
                              adj.adjustmentType === 'Increase'
                                ? 'text-emerald-700'
                                : 'text-red-700'
                            }`}
                          >
                            {adj.adjustmentType === 'Increase' ? '+' : '-'}
                            {formatNumber(adj.quantity)}
                          </td>
                          <td className="px-3 py-3 text-xs">
                            <p className="font-medium text-[#173E48]">{adj.reason}</p>
                            <p className="text-[#71858A]">By {adj.createdByName}</p>
                            {adj.linkedDiscrepancyId && (
                              <span className="inline-block mt-0.5 text-[11px] font-medium text-[#0E6670]">
                                Linked to Reconciliation
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <StatusIndicator status={adj.status} />
                            {adj.approvedByName && (
                              <span className="block text-[11px] text-[#71858A] mt-0.5">
                                By {adj.approvedByName}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            {adj.status === 'Created' && (
                              <button
                                type="button"
                                onClick={() => submitAdjustment(adj.id)}
                                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#064B55] text-white hover:bg-[#0E6670]"
                              >
                                Submit for Approval
                              </button>
                            )}
                            {adj.status === 'Pending Approval' && (
                              <div className="inline-flex items-center gap-1.5">
                                {canApproveHere ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => decideAdjustment(adj.id, 'Approved')}
                                      className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0]"
                                    >
                                      Approve
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setRejectModal({
                                          open: true,
                                          adjustmentId: adj.id,
                                          reason: '',
                                        })
                                      }
                                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-red-200 text-red-700 hover:bg-red-50"
                                    >
                                      Reject
                                    </button>
                                  </>
                                ) : (
                                  <span className="text-[11px] text-[#71858A]">
                                    {isCreator
                                      ? 'Creator cannot self-approve'
                                      : 'Approver role required'}
                                  </span>
                                )}
                              </div>
                            )}
                            {(adj.status === 'Approved' || adj.status === 'Rejected') && (
                              <span className="text-xs text-[#71858A]">Finalized</span>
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

      {/* TAB C: STOCK OUTWARD / DISPATCH */}
      {operationsTab === 'dispatches' && (
        <div className="space-y-5">
          {/* Purchase Order Stock Check & Reservation (PRD 5.2) */}
          <section className="bg-white border border-[#DCE6E9] rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#DCE6E9]">
              <div>
                <h2 className="text-base font-semibold text-[#173E48]">
                  Order Stock Check & Reservation
                </h2>
                <p className="text-xs text-[#71858A]">
                  Verify warehouse availability before confirming partner orders. Insufficient stock blocks reservation; cancelling releases reserved units.
                </p>
              </div>
              <span className="text-xs font-medium text-[#064B55] bg-[#F3F8FA] border border-[#DCE6E9] px-3 py-1.5 rounded-lg self-start tabular-nums">
                Active Reserved Orders: {state.orderReservations.filter((r) => r.status === 'Reserved').length}
              </span>
            </div>

            <form
              onSubmit={handleReserveOrder}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
            >
              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Order Reference *
                </label>
                <input
                  type="text"
                  required
                  value={resOrderRef}
                  onChange={(e) => setResOrderRef(e.target.value.toUpperCase())}
                  placeholder="PO-2026-095"
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Partner / Channel *
                </label>
                <input
                  type="text"
                  required
                  value={resPartner}
                  onChange={(e) => setResPartner(e.target.value)}
                  placeholder="e.g., Croma Retail"
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Warehouse *
                </label>
                <select
                  value={resWarehouseId}
                  onChange={(e) => setResWarehouseId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg bg-white"
                >
                  {state.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Product *
                </label>
                <select
                  value={resProductId}
                  onChange={(e) => setResProductId(e.target.value)}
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
                  Order Qty (Avail: {formatNumber(resAvailable)})
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={resQty}
                  onChange={(e) => setResQty(e.target.value)}
                  className={`w-full px-3 py-2 text-sm tabular-nums border rounded-lg focus:outline-none ${
                    Number(resQty) > resAvailable
                      ? 'border-red-500 bg-red-50 text-red-700'
                      : 'border-[#DCE6E9] focus:border-[#0E6670]'
                  }`}
                />
              </div>

              <div>
                <button
                  type="submit"
                  className="w-full px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-[#064B55] text-white hover:bg-[#0E6670] whitespace-nowrap"
                >
                  Check & Reserve
                </button>
              </div>
            </form>

            {Number(resQty) > resAvailable && (
              <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                Insufficient stock (only {formatNumber(resAvailable)} available in selected warehouse). Reservation will be blocked.
              </p>
            )}

            {state.orderReservations.length > 0 && (
              <div className="border border-[#DCE6E9] rounded-xl max-h-[360px] overflow-auto ayksa-scroll">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10 bg-[#F3F8FA] border-b border-[#DCE6E9] text-xs text-[#71858A]">
                    <tr>
                      <th className="text-left px-4 py-2.5 font-semibold">Order Ref</th>
                      <th className="text-left px-3 py-2.5 font-semibold">Partner</th>
                      <th className="text-left px-3 py-2.5 font-semibold">Product</th>
                      <th className="text-left px-3 py-2.5 font-semibold">Warehouse</th>
                      <th className="text-right px-3 py-2.5 font-semibold">Reserved Qty</th>
                      <th className="text-left px-3 py-2.5 font-semibold">Status</th>
                      <th className="text-right px-4 py-2.5 font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE6E9]">
                    {state.orderReservations.map((ord) => {
                      const prod = state.products.find((p) => p.id === ord.productId);
                      const wh = state.warehouses.find((w) => w.id === ord.warehouseId);
                      return (
                        <tr key={ord.id} className="hover:bg-[#F3F8FA]/60">
                          <td className="px-4 py-2.5 font-mono-tabular text-xs font-semibold text-[#064B55]">
                            {ord.orderReference}
                          </td>
                          <td className="px-3 py-2.5 text-xs font-medium text-[#173E48]">
                            {ord.partnerName}
                          </td>
                          <td className="px-3 py-2.5 text-xs">
                            <span className="font-medium text-[#173E48]">
                              {prod?.name ?? '—'}
                            </span>
                            <span className="block font-mono-tabular text-[11px] text-[#71858A]">
                              {prod?.sku}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-xs text-[#71858A]">
                            {wh?.name ?? '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums font-semibold">
                            {formatNumber(ord.quantity)}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <StatusIndicator status={ord.status} />
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-2">
                            {ord.status === 'Reserved' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => dispatchOrderReservation(ord.id)}
                                  className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0]"
                                >
                                  Dispatch
                                </button>
                                <button
                                  type="button"
                                  onClick={() => cancelOrder(ord.id)}
                                  className="px-2.5 py-1 text-xs font-medium rounded-lg border border-red-200 text-red-700 hover:bg-red-50"
                                >
                                  Cancel Order
                                </button>
                              </>
                            ) : (
                              <span className="text-xs text-[#71858A]">Closed</span>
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

          <section className="bg-white border border-[#DCE6E9] rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#DCE6E9]">
              <div>
                <h2 className="text-base font-semibold text-[#173E48]">
                  Create Stock Outward / Dispatch
                </h2>
                <p className="text-xs text-[#71858A]">
                  Dispatches cannot exceed available stock (unless releasing reserved units) and never allow negative balances.
                </p>
              </div>
              <span className="font-mono-tabular text-xs font-semibold text-[#064B55] bg-[#F3F8FA] border border-[#DCE6E9] px-3 py-1.5 rounded-lg self-start">
                {nextDispatchNumber}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Order Reference *
                </label>
                <input
                  type="text"
                  required
                  value={dspOrderRef}
                  onChange={(e) => setDspOrderRef(e.target.value)}
                  placeholder="e.g., ORD-55102"
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Customer or Marketplace *
                </label>
                <input
                  type="text"
                  required
                  value={dspCustomer}
                  onChange={(e) => setDspCustomer(e.target.value)}
                  placeholder="e.g., Amazon FBA / Reliance Digital"
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Source Warehouse *
                </label>
                <select
                  value={dspWarehouseId}
                  onChange={(e) => setDspWarehouseId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg bg-white"
                >
                  {state.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Dispatch Date *
                </label>
                <input
                  type="date"
                  required
                  value={dspDate}
                  onChange={(e) => setDspDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                />
              </div>
            </div>

            {/* Dispatch Items */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#173E48]">
                  Products to Dispatch
                </h3>
                <button
                  type="button"
                  onClick={addDispatchRow}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCE6E9] text-[#0E6670] hover:bg-[#F3F8FA]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Product Row</span>
                </button>
              </div>

              <div className="border border-[#DCE6E9] rounded-xl max-h-[360px] overflow-auto ayksa-scroll">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10 bg-[#F3F8FA] border-b border-[#DCE6E9] text-xs text-[#71858A]">
                    <tr>
                      <th className="text-left px-4 py-2.5 font-semibold">Product</th>
                      <th className="text-right px-3 py-2.5 font-semibold">Available</th>
                      <th className="text-right px-3 py-2.5 font-semibold">Reserved</th>
                      <th className="text-right px-3 py-2.5 font-semibold w-36">
                        Release Reserved
                      </th>
                      <th className="text-right px-3 py-2.5 font-semibold w-36">
                        Dispatch Qty *
                      </th>
                      <th className="text-right px-3 py-2.5 font-semibold w-16">
                        Remove
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE6E9]">
                    {dspRows.map((row) => {
                      const bal = getBalance(state, row.productId, dspWarehouseId);
                      const avail = getAvailableQuantity(bal);
                      const reserved = bal?.reservedQuantity ?? 0;
                      const relQty = Number(row.releaseReservedQuantity) || 0;
                      const dispQty = Number(row.quantity) || 0;
                      const exceeds =
                        dispQty > avail + relQty ||
                        relQty > reserved ||
                        relQty > dispQty;

                      return (
                        <tr key={row.key}>
                          <td className="px-4 py-2.5">
                            <select
                              value={row.productId}
                              onChange={(e) =>
                                updateDispatchRow(row.key, {
                                  productId: e.target.value,
                                  releaseReservedQuantity: '0',
                                })
                              }
                              className="w-full min-w-[200px] px-3 py-1.5 text-sm border border-[#DCE6E9] rounded-lg bg-white"
                            >
                              {state.products.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.sku} — {p.name}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums font-semibold text-[#064B55]">
                            {formatNumber(avail)}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-[#71858A]">
                            {formatNumber(reserved)}
                          </td>
                          <td className="px-3 py-2.5">
                            <input
                              type="number"
                              min="0"
                              max={reserved}
                              disabled={reserved === 0}
                              value={row.releaseReservedQuantity}
                              onChange={(e) =>
                                updateDispatchRow(row.key, {
                                  releaseReservedQuantity: e.target.value,
                                })
                              }
                              className="w-full px-3 py-1.5 text-sm text-right tabular-nums border border-[#DCE6E9] rounded-lg disabled:bg-[#F3F8FA]"
                            />
                          </td>
                          <td className="px-3 py-2.5">
                            <input
                              type="number"
                              min="1"
                              value={row.quantity}
                              onChange={(e) =>
                                updateDispatchRow(row.key, { quantity: e.target.value })
                              }
                              className={`w-full px-3 py-1.5 text-sm text-right tabular-nums border rounded-lg focus:outline-none ${
                                exceeds
                                  ? 'border-red-500 bg-red-50 text-red-700'
                                  : 'border-[#DCE6E9] focus:border-[#0E6670]'
                              }`}
                            />
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <button
                              type="button"
                              disabled={dspRows.length <= 1}
                              onClick={() => removeDispatchRow(row.key)}
                              className="p-1.5 rounded-lg text-[#71858A] hover:text-red-600 hover:bg-red-50 disabled:opacity-30"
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

            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="flex-1">
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Dispatch Notes
                </label>
                <input
                  type="text"
                  value={dspNotes}
                  onChange={(e) => setDspNotes(e.target.value)}
                  placeholder="Carrier, AWB, or packaging notes"
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                />
              </div>
              <button
                type="button"
                onClick={() => setConfirmDispatchDialog(true)}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0] whitespace-nowrap"
              >
                <Send className="h-4 w-4" />
                <span>Confirm Dispatch</span>
              </button>
            </div>
          </section>

          {/* Dispatch History */}
          <section className="bg-white border border-[#DCE6E9] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#DCE6E9]">
              <h3 className="text-sm font-semibold text-[#173E48]">Dispatch Register</h3>
            </div>
            {state.dispatches.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#71858A]">
                No dispatches recorded yet. Use the dispatch form above to ship stock from a warehouse.
              </div>
            ) : (
              <div className="max-h-[460px] overflow-auto ayksa-scroll">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10 bg-[#F3F8FA] border-b border-[#DCE6E9] text-xs text-[#71858A]">
                    <tr>
                      <th className="text-left px-4 py-3 font-semibold">Dispatch #</th>
                      <th className="text-left px-3 py-3 font-semibold">Date</th>
                      <th className="text-left px-3 py-3 font-semibold">Order Ref</th>
                      <th className="text-left px-3 py-3 font-semibold">
                        Customer / Channel
                      </th>
                      <th className="text-left px-3 py-3 font-semibold">Warehouse</th>
                      <th className="text-right px-3 py-3 font-semibold">Total Units</th>
                      <th className="text-left px-4 py-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE6E9]">
                    {state.dispatches.map((dsp) => {
                      const wh = state.warehouses.find((w) => w.id === dsp.warehouseId);
                      const totalQty = dsp.items.reduce((a, b) => a + b.quantity, 0);
                      return (
                        <tr key={dsp.id} className="hover:bg-[#F3F8FA]/60">
                          <td className="px-4 py-3 font-mono-tabular text-xs font-semibold text-[#064B55]">
                            {dsp.dispatchNumber}
                          </td>
                          <td className="px-3 py-3 text-xs text-[#71858A]">
                            {formatDate(dsp.dispatchDate)}
                          </td>
                          <td className="px-3 py-3 font-mono-tabular text-xs">
                            {dsp.orderReference}
                          </td>
                          <td className="px-3 py-3 font-medium text-[#173E48]">
                            {dsp.customerOrMarketplace}
                          </td>
                          <td className="px-3 py-3 text-xs text-[#71858A]">
                            {wh?.name}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums font-semibold">
                            {formatNumber(totalQty)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <StatusIndicator status={dsp.status} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Returned & Damaged Stock Recording */}
          <section className="bg-white border border-[#DCE6E9] rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#DCE6E9]">
              <div>
                <h2 className="text-base font-semibold text-[#173E48]">
                  Record Returned Stock (Customer / Marketplace)
                </h2>
                <p className="text-xs text-[#71858A]">
                  Resellable returns are restored to warehouse stock; damaged returns are logged for inspection via pending adjustment.
                </p>
              </div>
              <span className="text-xs font-medium text-[#064B55] bg-[#F3F8FA] border border-[#DCE6E9] px-3 py-1.5 rounded-lg self-start tabular-nums">
                Logged Returns: {state.returns.length}
              </span>
            </div>

            <form
              onSubmit={handleRecordReturn}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
            >
              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Return Source *
                </label>
                <select
                  value={retSource}
                  onChange={(e) =>
                    setRetSource(
                      e.target.value as
                        | 'Customer'
                        | 'Tunez Shop'
                        | 'Ayksa Purchase Orders'
                        | 'Flipkart'
                        | 'Amazon'
                        | 'Warehouse'
                    )
                  }
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg bg-white"
                >
                  <option value="Tunez Shop">Tunez Shop</option>
                  <option value="Ayksa Purchase Orders">Ayksa Purchase Orders</option>
                  <option value="Flipkart">Flipkart</option>
                  <option value="Amazon">Amazon</option>
                  <option value="Customer">Customer</option>
                  <option value="Warehouse">Warehouse</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Order Reference *
                </label>
                <input
                  type="text"
                  required
                  value={retOrderRef}
                  onChange={(e) => setRetOrderRef(e.target.value.toUpperCase())}
                  placeholder="FK-RET-8812"
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#DCE6E9] rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Receiving Hub *
                </label>
                <select
                  value={retWarehouseId}
                  onChange={(e) => setRetWarehouseId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg bg-white"
                >
                  {state.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Product *
                </label>
                <select
                  value={retProductId}
                  onChange={(e) => setRetProductId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg bg-white"
                >
                  {state.products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-[#173E48] mb-1">
                    Qty *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={retQty}
                    onChange={(e) => setRetQty(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm tabular-nums border border-[#DCE6E9] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#173E48] mb-1">
                    Condition *
                  </label>
                  <select
                    value={retCondition}
                    onChange={(e) =>
                      setRetCondition(e.target.value as 'Resellable' | 'Damaged')
                    }
                    className="w-full px-2 py-2 text-xs sm:text-sm border border-[#DCE6E9] rounded-lg bg-white"
                  >
                    <option value="Resellable">Resellable</option>
                    <option value="Damaged">Damaged</option>
                  </select>
                </div>
              </div>

              <div>
                <button
                  type="submit"
                  className="w-full px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-[#064B55] text-white hover:bg-[#0E6670] whitespace-nowrap"
                >
                  Record Return
                </button>
              </div>

              <div className="sm:col-span-2 lg:col-span-6">
                <input
                  type="text"
                  value={retNotes}
                  onChange={(e) => setRetNotes(e.target.value)}
                  placeholder="Optional inspection remarks (e.g., seal intact, outer box dented)"
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg"
                />
              </div>
            </form>

            {state.returns.length > 0 && (
              <div className="border border-[#DCE6E9] rounded-xl max-h-[360px] overflow-auto ayksa-scroll">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10 bg-[#F3F8FA] border-b border-[#DCE6E9] text-xs text-[#71858A]">
                    <tr>
                      <th className="text-left px-4 py-2.5 font-semibold">Return #</th>
                      <th className="text-left px-3 py-2.5 font-semibold">Date</th>
                      <th className="text-left px-3 py-2.5 font-semibold">Source & Order</th>
                      <th className="text-left px-3 py-2.5 font-semibold">Product</th>
                      <th className="text-left px-3 py-2.5 font-semibold">Warehouse</th>
                      <th className="text-right px-3 py-2.5 font-semibold">Qty</th>
                      <th className="text-left px-4 py-2.5 font-semibold">Condition</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE6E9] tabular-nums">
                    {state.returns.map((ret) => {
                      const prod = state.products.find((p) => p.id === ret.productId);
                      const wh = state.warehouses.find((w) => w.id === ret.warehouseId);
                      return (
                        <tr key={ret.id} className="hover:bg-[#F3F8FA]/60">
                          <td className="px-4 py-2.5 font-mono-tabular text-xs font-semibold text-[#064B55]">
                            {ret.returnNumber}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-[#71858A]">
                            {formatDate(ret.createdAt)}
                          </td>
                          <td className="px-3 py-2.5 text-xs">
                            <span className="font-medium text-[#173E48]">
                              {ret.source}
                            </span>
                            <span className="block font-mono-tabular text-[11px] text-[#71858A]">
                              {ret.orderReference}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-xs">
                            <span className="font-medium text-[#173E48]">
                              {prod?.name ?? '—'}
                            </span>
                            <span className="block font-mono-tabular text-[11px] text-[#71858A]">
                              {prod?.sku}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-xs text-[#71858A]">
                            {wh?.name ?? '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold">
                            {formatNumber(ret.quantity)}
                          </td>
                          <td className="px-4 py-2.5 text-xs font-medium">
                            <span
                              className={
                                ret.condition === 'Resellable'
                                  ? 'text-emerald-700'
                                  : 'text-amber-700'
                              }
                            >
                              {ret.condition}
                            </span>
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

      {/* Reject Adjustment Modal */}
      {rejectModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#064B55]/35 backdrop-blur-[1px] p-4">
          <div className="w-full max-w-md bg-white border border-[#DCE6E9] rounded-xl shadow-lg max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-[#DCE6E9] flex items-center justify-between shrink-0">
              <h3 className="text-base font-semibold text-[#173E48]">
                Reject Stock Adjustment
              </h3>
              <button
                type="button"
                onClick={() =>
                  setRejectModal({ open: false, adjustmentId: '', reason: '' })
                }
                className="p-1.5 rounded-lg text-[#71858A] hover:bg-[#F3F8FA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 flex-1 min-h-0 overflow-y-auto ayksa-scroll">
              <div>
                <label className="block text-xs font-medium text-[#173E48] mb-1">
                  Rejection Reason
                </label>
                <input
                  type="text"
                  value={rejectModal.reason}
                  onChange={(e) =>
                    setRejectModal((prev) => ({ ...prev, reason: e.target.value }))
                  }
                  placeholder="Provide reason for rejecting adjustment"
                  className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setRejectModal({ open: false, adjustmentId: '', reason: '' })
                  }
                  className="px-4 py-2 text-sm font-medium border border-[#DCE6E9] rounded-lg hover:bg-[#F3F8FA]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    decideAdjustment(
                      rejectModal.adjustmentId,
                      'Rejected',
                      rejectModal.reason
                    );
                    setRejectModal({ open: false, adjustmentId: '', reason: '' });
                  }}
                  className="px-4 py-2 text-sm font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700"
                >
                  Reject Adjustment
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Dispatch Dialog */}
      <ConfirmDialog
        open={confirmDispatchDialog}
        title="Confirm Stock Dispatch?"
        description="Confirming this dispatch will immediately reduce physical stock at the selected warehouse, release any specified reservations, and log dispatch movement records."
        confirmLabel="Confirm Dispatch"
        onConfirm={handleConfirmDispatch}
        onCancel={() => setConfirmDispatchDialog(false)}
      />
    </div>
  );
}
