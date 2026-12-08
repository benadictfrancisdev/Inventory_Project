import * as XLSX from 'xlsx';
import { MarketplaceChannel } from '../types/inventory';

export interface MarketplaceReportRowInput {
  sku: string;
  marketplace: MarketplaceChannel;
  channelLabel?: string;
  marketplaceWarehouse?: string;
  sentQuantity?: number;
  soldQuantity?: number;
  returnedQuantity?: number;
  reportedStockQuantity?: number;
  notes?: string;
}

export interface MarketplaceSyncResult {
  channel: MarketplaceChannel;
  syncedAt: string;
  rowsProcessed: number;
  mode: 'Manual Excel' | 'API';
}

/**
 * Clean Marketplace Synchronization Service Interface.
 * MVP uses ManualExcelMarketplaceSyncService (Excel/CSV uploads and manual transactions).
 * Ready to swap in a Django REST + Flipkart Seller API adapter later without UI changes.
 */
export interface IMarketplaceSyncService {
  readonly mode: 'Manual Excel' | 'API';
  validateReportRows(rows: Record<string, unknown>[]): MarketplaceReportRowInput[];
  buildMarketplaceTemplateWorkbook(): XLSX.WorkBook;
}

export class ManualExcelMarketplaceSyncService implements IMarketplaceSyncService {
  readonly mode = 'Manual Excel' as const;

  validateReportRows(rawRows: Record<string, unknown>[]): MarketplaceReportRowInput[] {
    return rawRows.map((raw) => {
      const sku = String(
        raw.SKU ?? raw.sku ?? raw['Seller SKU'] ?? raw['Seller SKU ID'] ?? ''
      )
        .trim()
        .toUpperCase();

      const rawChannel = String(
        raw.Marketplace ?? raw.marketplace ?? raw.Channel ?? 'Flipkart'
      ).trim();

      let marketplace: MarketplaceChannel = 'Flipkart';
      let channelLabel: string | undefined;
      const normalizedChannel = rawChannel.toLowerCase();
      if (normalizedChannel === 'amazon') {
        marketplace = 'Amazon';
      } else if (normalizedChannel === 'flipkart') {
        marketplace = 'Flipkart';
      } else if (
        normalizedChannel === 'tunez shop' ||
        normalizedChannel === 'tunez store' ||
        normalizedChannel === 'tunez online' ||
        normalizedChannel === 'tunez'
      ) {
        marketplace = 'Tunez Shop';
        channelLabel = 'Tunez Shop';
      } else if (
        normalizedChannel === 'ayksa - purchase orders' ||
        normalizedChannel === 'ayksa purchase orders' ||
        normalizedChannel === 'ayksa po' ||
        normalizedChannel === 'ayksa'
      ) {
        marketplace = 'Ayksa Purchase Orders';
        channelLabel = 'Ayksa - Purchase Orders';
      } else if (rawChannel) {
        marketplace = 'Other';
        channelLabel = rawChannel;
      }

      const marketplaceWarehouse = String(
        raw.MarketplaceWarehouse ??
          raw['Marketplace Warehouse'] ??
          raw['Fulfillment Center'] ??
          raw.Warehouse ??
          ''
      ).trim();

      const toOptionalNum = (val: unknown): number | undefined => {
        if (val === undefined || val === null || String(val).trim() === '') {
          return undefined;
        }
        const n = Number(val);
        return Number.isFinite(n) ? n : undefined;
      };

      const sentQuantity = toOptionalNum(
        raw.SentQuantity ?? raw['Sent Qty'] ?? raw.Allocated ?? raw.Sent
      );
      const soldQuantity = toOptionalNum(
        raw.SoldQuantity ?? raw['Sold Qty'] ?? raw.Sales ?? raw.Sold
      );
      const returnedQuantity = toOptionalNum(
        raw.ReturnedQuantity ?? raw['Returned Qty'] ?? raw.Returns ?? raw.Returned
      );
      const reportedStockQuantity = toOptionalNum(
        raw.ReportedStock ??
          raw['Reported Stock'] ??
          raw['Marketplace Stock'] ??
          raw['Remaining Qty'] ??
          raw['Closing Stock']
      );

      const notes = String(raw.Notes ?? raw.notes ?? '').trim() || undefined;

      return {
        sku,
        marketplace,
        channelLabel,
        marketplaceWarehouse: marketplaceWarehouse || undefined,
        sentQuantity,
        soldQuantity,
        returnedQuantity,
        reportedStockQuantity,
        notes,
      };
    });
  }

  buildMarketplaceTemplateWorkbook(): XLSX.WorkBook {
    const sampleRows = [
      {
        SKU: 'TUN-E01',
        Marketplace: 'Flipkart',
        MarketplaceWarehouse: 'Flipkart FBF Chennai',
        SentQuantity: 40,
        SoldQuantity: 30,
        ReturnedQuantity: 2,
        ReportedStock: 12,
        Notes: 'Weekly Flipkart FBF sales & return sheet',
      },
      {
        SKU: 'TUN-E02',
        Marketplace: 'Tunez Shop',
        MarketplaceWarehouse: 'Tunez D2C Online Fulfilment',
        SentQuantity: 30,
        SoldQuantity: 14,
        ReturnedQuantity: 0,
        ReportedStock: 16,
        Notes: 'Tunez official online store weekly stock sync',
      },
      {
        SKU: 'TUN-E01',
        Marketplace: 'Ayksa - Purchase Orders',
        MarketplaceWarehouse: 'Ayksa B2B PO Fulfilment Gateway',
        SentQuantity: 25,
        SoldQuantity: 18,
        ReturnedQuantity: 0,
        ReportedStock: 7,
        Notes: 'Ayksa platform buyer purchase order fulfilment sync',
      },
      {
        SKU: 'TUN-E03',
        Marketplace: 'Flipkart',
        MarketplaceWarehouse: 'Flipkart FBF Bengaluru',
        SentQuantity: 30,
        SoldQuantity: 20,
        ReturnedQuantity: 0,
        ReportedStock: 10,
        Notes: 'Flipkart Bengaluru FC sync',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Marketplace_Stock_Report');
    return wb;
  }
}

export const marketplaceSyncService: IMarketplaceSyncService =
  new ManualExcelMarketplaceSyncService();

export function exportRowsToExcel(
  filename: string,
  sheetName: string,
  rows: Array<Record<string, string | number | undefined | null>>
): void {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  const safeName = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  XLSX.writeFile(wb, safeName);
}

export function isValidImageReference(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('data:image/')
  );
}
