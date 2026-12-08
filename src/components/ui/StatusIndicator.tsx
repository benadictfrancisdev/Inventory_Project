import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileEdit,
  Truck,
  XCircle,
} from 'lucide-react';

type StatusValue =
  | 'In Stock'
  | 'Low Stock'
  | 'Out of Stock'
  | 'Active'
  | 'Inactive'
  | 'Draft'
  | 'Confirmed'
  | 'Created'
  | 'In Transit'
  | 'Completed'
  | 'Pending Approval'
  | 'Approved'
  | 'Rejected'
  | 'Reserved'
  | 'Dispatched'
  | 'Cancelled'
  | 'Matched'
  | 'Discrepancy'
  | 'Pending Review'
  | 'Open'
  | 'Investigating'
  | 'Adjustment Requested'
  | 'Resolved'
  | 'Closed'
  | 'Under Investigation'
  | 'Requested'
  | 'Approved & Reserved';

export function StatusIndicator({ status }: { status: StatusValue }) {
  switch (status) {
    case 'In Stock':
    case 'Active':
    case 'Confirmed':
    case 'Completed':
    case 'Approved':
    case 'Dispatched':
    case 'Matched':
    case 'Resolved':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
          <span>{status}</span>
        </span>
      );
    case 'Low Stock':
    case 'Pending Approval':
    case 'Reserved':
    case 'Approved & Reserved':
    case 'Pending Review':
    case 'Investigating':
    case 'Adjustment Requested':
    case 'Under Investigation':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
          <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
          <span>{status}</span>
        </span>
      );
    case 'In Transit':
    case 'Requested':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0E6670] whitespace-nowrap">
          {status === 'In Transit' ? (
            <Truck className="h-3.5 w-3.5 text-[#0E6670] shrink-0" />
          ) : (
            <Clock className="h-3.5 w-3.5 text-[#0E6670] shrink-0" />
          )}
          <span>{status}</span>
        </span>
      );
    case 'Out of Stock':
    case 'Rejected':
    case 'Cancelled':
    case 'Discrepancy':
    case 'Open':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 whitespace-nowrap">
          <XCircle className="h-3.5 w-3.5 text-red-600 shrink-0" />
          <span>{status}</span>
        </span>
      );
    case 'Draft':
    case 'Created':
    case 'Closed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#71858A] whitespace-nowrap">
          {status === 'Draft' ? (
            <FileEdit className="h-3.5 w-3.5 text-[#71858A] shrink-0" />
          ) : (
            <Clock className="h-3.5 w-3.5 text-[#71858A] shrink-0" />
          )}
          <span>{status}</span>
        </span>
      );
    case 'Inactive':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#71858A] whitespace-nowrap">
          <Clock className="h-3.5 w-3.5 text-[#71858A] shrink-0" />
          <span>{status}</span>
        </span>
      );
  }
}
