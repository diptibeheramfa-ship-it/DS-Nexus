import React, { useState, useEffect, useCallback, useRef } from "react";
import { Navigate, useParams } from "react-router-dom";
import {
  FileSpreadsheet,
  Plus,
  Search,
  Download,
  FileDown,
  Upload,
  RefreshCw,
  Edit2,
  Trash2,
  Loader2,
  X,
} from "lucide-react";
import * as XLSX from "xlsx";
import api from "../../api/axios";
import toast from "react-hot-toast";
import {
  DTR_SHEET_CONFIGS,
  formatMfTransactionLabel,
  type DtrColumnDef,
  type DtrSheetKey,
} from "../../config/dtrSheets";
import { DtrEntryModal, type DtrClientContext, type DtrRecord } from "../../components/cbi/DtrEntryModal";
import { DtrBulkUploadModal } from "../../components/cbi/DtrBulkUploadModal";
import { CbiPaginationFooter } from "../../components/cbi/CbiPaginationFooter";
import { downloadDtrTemplate } from "../../utils/dtrExcelUtils";
import { getApiErrorMessage } from "../../utils/errorUtils";
import { HoldToConfirmButton, MagneticButton } from "../../components/ui/MotionPrimitives";

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const formatExcelDate = (raw: unknown): string => {
  if (!raw) return "-";
  const str = String(raw).trim();
  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    const year = isoMatch[1].slice(2);
    const monthIdx = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    if (monthIdx >= 0 && monthIdx < 12) {
      return `${day}-${MONTHS_SHORT[monthIdx]}-${year}`;
    }
  }
  return str;
};

const formatCellValue = (
  col: DtrColumnDef,
  raw: unknown,
  sheetKey?: DtrSheetKey
): string => {
  if (raw === undefined || raw === null || raw === "") return "—";
  if (sheetKey === "mf" && col.key === "transaction") {
    return formatMfTransactionLabel(raw);
  }
  if (col.type === "date") return formatExcelDate(raw);
  if (col.type === "number" && (col.format === "currency" || col.format === "decimal2")) {
    const num = Number(raw);
    if (!Number.isFinite(num)) return String(raw);
    if (col.format === "decimal2") {
      return num.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    }
    return `₹${num.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  }
  return String(raw);
};

const getStatusBadgeClasses = (val: string): string => {
  const upper = val.toUpperCase();
  if (upper === "DONE" || upper === "PAID" || upper === "BUY") {
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
  if (upper === "FAILED" || upper === "UNPAID" || upper === "SELL") {
    return "bg-rose-50 text-rose-700 border-rose-200";
  }
  return "bg-amber-50 text-amber-700 border-amber-200";
};

const DtrMasterPage: React.FC = () => {
  const { sheetKey } = useParams<{ sheetKey: string }>();
  const normalizedKey = (sheetKey || "mf").toLowerCase() as DtrSheetKey;
  const config = DTR_SHEET_CONFIGS[normalizedKey];

  if (!config) {
    return <Navigate to="/cbi/dtr/mf" replace />;
  }

  return <DtrSheetContent key={normalizedKey} config={config} />;
};

interface DtrSheetContentProps {
  config: (typeof DTR_SHEET_CONFIGS)[DtrSheetKey];
  refreshTrigger?: number;
  prefilledClient?: DtrClientContext | null;
  sectionBar?: React.ReactNode;
  onDataMutated?: () => void;
}

interface DtrCachedPage {
  records: DtrRecord[];
  nextSn: number;
  totalPages: number;
  totalRecords: number;
  totalAmount: number;
}

const dtrSheetCache = new Map<string, DtrCachedPage>();

const invalidateSheetCache = (sheetKey: string) => {
  const prefix = `${sheetKey}|`;
  for (const key of dtrSheetCache.keys()) {
    if (key.startsWith(prefix)) {
      dtrSheetCache.delete(key);
    }
  }
};

export const DtrSheetContent: React.FC<DtrSheetContentProps> = ({
  config,
  refreshTrigger = 0,
  prefilledClient = null,
  sectionBar,
  onDataMutated,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const initialCache = dtrSheetCache.get(`${config.key}|1|10|ALL|`);
  const [records, setRecords] = useState<DtrRecord[]>(() => initialCache?.records || []);
  const [loading, setLoading] = useState(() => !initialCache);
  const [totalPages, setTotalPages] = useState(() => initialCache?.totalPages ?? 1);
  const [totalRecords, setTotalRecords] = useState(() => initialCache?.totalRecords ?? 0);
  const [totalAmount, setTotalAmount] = useState(() => initialCache?.totalAmount ?? 0);
  const [nextSn, setNextSn] = useState(() => initialCache?.nextSn ?? 1);
  const fetchAbortRef = useRef<AbortController | null>(null);

  const tableContainerRef = useRef<HTMLDivElement | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [deleteAllModalOpen, setDeleteAllModalOpen] = useState(false);
  const [deletingAll, setDeletingAll] = useState(false);
  const [editingRecord, setEditingRecord] = useState<DtrRecord | null>(null);

  const tableColumns = React.useMemo(() => {
    if (!config.summaryColumnKeys?.length) return config.columns;
    const colMap = new Map(config.columns.map((c) => [c.key, c]));
    const picked = config.summaryColumnKeys
      .map((k) => colMap.get(k))
      .filter((c): c is DtrColumnDef => Boolean(c));
    return picked.length > 0 ? picked : config.columns;
  }, [config]);

  const fetchRecords = useCallback(async (forceFresh = false) => {
    const trimmedQ = searchQuery.trim();
    const cacheKey = `${config.key}|${page}|${pageSize}|${statusFilter}|${trimmedQ}`;
    if (forceFresh) {
      invalidateSheetCache(config.key);
    }

    const cached = forceFresh ? undefined : dtrSheetCache.get(cacheKey);
    if (cached) {
      setRecords(cached.records);
      setTotalPages(cached.totalPages);
      setTotalRecords(cached.totalRecords);
      setTotalAmount(cached.totalAmount);
      setNextSn(cached.nextSn);
      setLoading(false);
    } else {
      setLoading(true);
    }

    fetchAbortRef.current?.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;

    try {
      const { data } = await api.get<{
        success: boolean;
        records: DtrRecord[];
        nextSn: number;
        stats?: { totalRecords?: number; totalAmount?: number };
        pagination?: { totalPages?: number; total?: number };
      }>(`/cbi/dtr/${config.key}`, {
        params: {
          q: trimmedQ || undefined,
          status: statusFilter !== "ALL" ? statusFilter : undefined,
          page,
          limit: pageSize,
        },
        signal: controller.signal,
      });

      if (data?.success && fetchAbortRef.current === controller) {
        const nextTotalPages = Math.max(1, data.pagination?.totalPages ?? 1);
        setTotalPages(nextTotalPages);
        if (page > nextTotalPages) {
          setPage(nextTotalPages);
          return;
        }
        const nextRecords = data.records || [];
        const resolvedNextSn = data.nextSn || 1;
        const resolvedTotal = data.stats?.totalRecords ?? data.pagination?.total ?? 0;
        const resolvedAmount = data.stats?.totalAmount ?? 0;

        if (dtrSheetCache.size >= 50) {
          const oldestKey = dtrSheetCache.keys().next().value;
          if (oldestKey) dtrSheetCache.delete(oldestKey);
        }
        dtrSheetCache.set(cacheKey, {
          records: nextRecords,
          nextSn: resolvedNextSn,
          totalPages: nextTotalPages,
          totalRecords: resolvedTotal,
          totalAmount: resolvedAmount,
        });

        setRecords(nextRecords);
        setNextSn(resolvedNextSn);
        setTotalRecords(resolvedTotal);
        setTotalAmount(resolvedAmount);
      }
    } catch (err: unknown) {
      const isCanceled = (err as { code?: string; name?: string })?.code === "ERR_CANCELED" ||
        (err as { name?: string })?.name === "CanceledError";
      if (!isCanceled && !cached) {
        toast.error(getApiErrorMessage(err, `Failed to load ${config.title} data`));
      }
    } finally {
      if (fetchAbortRef.current === controller) {
        setLoading(false);
      }
    }
  }, [config, page, pageSize, searchQuery, statusFilter]);

  const goToPage = useCallback(
    (targetPage: number) => {
      const clamped = Math.max(1, Math.min(totalPages, targetPage));
      setPage(clamped);
      tableContainerRef.current?.scrollTo({ top: 0, behavior: "auto" });
      if (window.innerWidth < 768) {
        tableContainerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    [totalPages]
  );

  useEffect(() => {
    const trimmed = searchQuery.trim();
    const forceFresh = refreshTrigger > 0;
    if (!trimmed) {
      void Promise.resolve().then(() => fetchRecords(forceFresh));
      return () => {
        fetchAbortRef.current?.abort();
      };
    }
    const timer = window.setTimeout(() => {
      void fetchRecords(forceFresh);
    }, 180);
    return () => {
      window.clearTimeout(timer);
      fetchAbortRef.current?.abort();
    };
  }, [fetchRecords, refreshTrigger, searchQuery]);

  const handleDelete = async (record: DtrRecord) => {
    if (!record._id) return;
    const snVal = record[config.snField] ?? "";
    if (!window.confirm("Are you sure ?")) return;

    try {
      const { data } = await api.delete<{ success: boolean; nextSn?: number }>(
        `/cbi/dtr/${config.key}/${record._id}`
      );
      if (typeof data?.nextSn === "number") {
        setNextSn(data.nextSn);
      }
      toast.success(`Deleted entry #${snVal}`);
      void fetchRecords(true);
      onDataMutated?.();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to delete entry"));
    }
  };

  const handleDeleteAllConfirm = async () => {
    try {
      setDeletingAll(true);
      const { data } = await api.delete<{
        success: boolean;
        deletedCount?: number;
        nextSn?: number;
      }>(`/cbi/dtr/${config.key}/all`);

      if (data?.success) {
        invalidateSheetCache(config.key);
        setRecords([]);
        setTotalRecords(0);
        setTotalAmount(0);
        setTotalPages(1);
        setPage(1);
        setNextSn(typeof data.nextSn === "number" ? data.nextSn : 1);
        setDeleteAllModalOpen(false);
        toast.success(`All ${config.title} entries deleted (SN reset to 1)`);
        void fetchRecords(true);
        onDataMutated?.();
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, `Failed to delete all ${config.title} entries`));
    } finally {
      setDeletingAll(false);
    }
  };

  const handleExportExcel = () => {
    if (records.length === 0) {
      toast("No rows to export", { icon: "ℹ️" });
      return;
    }

    const exportRows = records.map((rec) => {
      const row: Record<string, string | number> = {};
      for (const col of config.columns) {
        const val = rec[col.key];
        if (val === undefined || val === null) {
          row[col.label] = "";
        } else if (config.key === "mf" && col.key === "transaction") {
          row[col.label] = formatMfTransactionLabel(val);
        } else if (col.type === "date") {
          row[col.label] = formatExcelDate(val);
        } else if (typeof val === "number" || typeof val === "string") {
          row[col.label] = val;
        } else {
          row[col.label] = String(val);
        }
      }
      return row;
    });

    const worksheet = XLSX.utils.json_to_sheet(exportRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, config.title.slice(0, 31));
    XLSX.writeFile(
      workbook,
      `DTR_${config.title.replace(/\s+/g, "_")}_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    toast.success(`Exported ${config.title} sheet`);
  };

  return (
    <div className="space-y-3.5 pb-6">
      {sectionBar}
      {/* Header Card */}
      <div className="bg-white rounded-2xl max-md:rounded-[18px] border border-slate-200/90 max-md:border-black/[0.08] p-3.5 sm:p-5 shadow-2xs space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center justify-between gap-2.5 min-w-0">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl text-white flex items-center justify-center shadow-sm shrink-0"
                style={{ backgroundColor: config.accentHex }}
              >
                <FileSpreadsheet className="size-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-[15px] sm:text-xl font-bold text-slate-900 tracking-tight truncate">
                    <span className="md:hidden">
                      {config.title === "MF" ? "Mutual Fund" : config.title}
                    </span>
                    <span className="hidden md:inline">{config.subtitle}</span>
                  </h1>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0">
                    {totalRecords} rows
                  </span>
                </div>
              </div>
            </div>

            {/* Mobile Primary Action in Top Header (matches Client Master PWA header) */}
            <button
              type="button"
              onClick={() => {
                setEditingRecord(null);
                setModalOpen(true);
              }}
              aria-label={`Add ${config.title} entry`}
              className="inline-flex md:hidden items-center gap-1 px-3 py-2 min-h-[38px] rounded-xl bg-[#007aff] active:bg-[#0066d6] text-white text-xs font-semibold shadow-2xs cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="size-3.5 shrink-0" />
              <span>Add</span>
            </button>
          </div>

          {/* Mobile Volume + 4-Button Utility Bar */}
          <div className="flex md:hidden flex-col gap-2">
            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80">
              <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">
                {config.amountLabel}
              </span>
              <span className="text-sm font-bold text-slate-900 font-mono">
                ₹{totalAmount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              <button
                type="button"
                onClick={() => void fetchRecords(true)}
                title="Refresh"
                className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 rounded-xl border border-slate-200 bg-white active:bg-slate-50 text-[10px] font-semibold text-slate-600 cursor-pointer"
              >
                <RefreshCw className={`size-3.5 ${loading ? "animate-spin text-blue-600" : ""}`} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  downloadDtrTemplate(config);
                  toast.success(`Downloaded ${config.title} template`);
                }}
                title="Download Excel upload template"
                className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 rounded-xl border border-slate-200 bg-white active:bg-slate-50 text-[10px] font-semibold text-slate-700 cursor-pointer"
              >
                <FileDown className="size-3.5 text-emerald-600" />
                <span>Template</span>
              </button>
              <button
                type="button"
                onClick={() => setBulkModalOpen(true)}
                title="Bulk upload rows from Excel"
                className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 rounded-xl border border-slate-200 bg-white active:bg-slate-50 text-[10px] font-semibold text-slate-700 cursor-pointer"
              >
                <Upload className="size-3.5 text-indigo-600" />
                <span>Upload</span>
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                title="Export visible records to Excel"
                className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 rounded-xl border border-slate-200 bg-white active:bg-slate-50 text-[10px] font-semibold text-slate-700 cursor-pointer"
              >
                <Download className="size-3.5 text-slate-600" />
                <span>Export</span>
              </button>
              <button
                type="button"
                onClick={() => setDeleteAllModalOpen(true)}
                disabled={deletingAll || totalRecords === 0}
                title={`Delete all ${config.title} entries`}
                aria-label={`Delete all ${config.title} entries`}
                className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 rounded-xl border border-rose-200 bg-rose-50 active:bg-rose-100 text-[10px] font-semibold text-rose-600 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Trash2 className="size-3.5 text-rose-600" />
                <span>Del All</span>
              </button>
            </div>
          </div>

          {/* Desktop Action Toolbar */}
          <div className="hidden md:flex items-center gap-2 flex-wrap shrink-0">
            <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 whitespace-nowrap">
              <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">
                {config.amountLabel}:
              </span>
              <span className="text-xs sm:text-sm font-bold text-slate-900 font-mono">
                ₹{totalAmount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void fetchRecords(true)}
              title="Refresh"
              className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
            >
              <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={() => {
                downloadDtrTemplate(config);
                toast.success(`Downloaded ${config.title} template`);
              }}
              title="Download Excel upload template"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <FileDown className="size-3.5 text-emerald-600" />
              <span>Template</span>
            </button>
            <button
              type="button"
              onClick={() => setBulkModalOpen(true)}
              title="Bulk upload rows from Excel"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <Upload className="size-3.5 text-indigo-600" />
              <span>Bulk Upload</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              title="Export visible records to Excel"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <Download className="size-3.5" />
              <span>Export</span>
            </button>
            <button
              type="button"
              onClick={() => setDeleteAllModalOpen(true)}
              disabled={deletingAll || totalRecords === 0}
              title={`Delete all entries in ${config.title}`}
              aria-label={`Delete All ${config.title}`}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-semibold border border-rose-200 transition-all cursor-pointer shadow-2xs whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Trash2 className="size-3.5 shrink-0" />
              <span>Delete All</span>
            </button>
            <MagneticButton
              type="button"
              onClick={() => {
                setEditingRecord(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm cursor-pointer"
            >
              <Plus className="size-4" />
              <span>Add Entry</span>
            </MagneticButton>
          </div>
        </div>
      </div>

      {/* Data Table Card (Natural document flow on mobile to avoid double scroll; fixed viewport height on desktop) */}
      <div className="bg-white rounded-2xl max-md:rounded-[18px] border border-slate-200/90 max-md:border-black/[0.08] overflow-hidden shadow-xs flex flex-col md:h-[calc(100vh-260px)] md:min-h-[420px]">
        {/* Integrated Search & Filter Bar inside Table Header */}
        <div className="shrink-0 p-3 sm:p-4 border-b border-slate-100 bg-slate-50/40 flex flex-row items-center justify-between gap-2 sm:gap-3">
          <div className="search-expand relative flex-1 min-w-0 sm:max-w-xs sm:focus-within:max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder={`Search ${config.title}...`}
              style={{ minHeight: "40px", height: "40px", backgroundColor: "#ffffff" }}
              className="w-full md:min-h-[38px] md:h-[38px] pl-9 pr-8 py-1.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setPage(1);
                }}
                aria-label="Clear search"
                className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg absolute right-1 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {config.filterOptions && config.filterOptions.length > 0 && (
            <div className="flex items-center shrink-0 max-w-[46%] sm:max-w-none">
              <div className="h-[40px] md:h-[38px] w-full flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2.5 sm:px-3 shadow-2xs">
                <span className="hidden sm:inline text-[11px] font-semibold text-slate-400 uppercase tracking-wider shrink-0">
                  {config.filterField === "product"
                    ? "Product:"
                    : config.filterField === "type" || config.filterField === "fundType"
                    ? "Type:"
                    : "Status:"}
                </span>
                <select
                  aria-label={config.filterLabel || "Filter"}
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  style={{
                    minHeight: "36px",
                    height: "36px",
                    backgroundColor: "transparent",
                    border: "none",
                    borderRadius: 0,
                    boxShadow: "none",
                    fontSize: "12px",
                  }}
                  className="compact-select w-full sm:w-auto max-w-[130px] sm:max-w-none bg-transparent text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer truncate"
                >
                  <option value="ALL">{config.filterLabel || "All"}</option>
                  {config.filterOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {/* UNIFIED TABLE VIEW (Responsive horizontal swipe on mobile, sticky vertical/horizontal scroll on desktop) */}
        <div ref={tableContainerRef} className="flex-1 min-h-0 overflow-x-auto md:overflow-auto touch-pan-x">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50/95 shadow-[0_1px_0_0_rgb(226,232,240)]">
              <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap">
                {tableColumns.map((col) => {
                  const isCentered =
                    col.type === "auto-sn" ||
                    col.type === "client-code" ||
                    col.type === "status" ||
                    col.key === "rm";
                  return (
                    <th
                      key={col.key}
                      className={`py-3 px-3 whitespace-nowrap ${
                        isCentered ? "text-center" : "text-left"
                      }`}
                    >
                      {col.label}
                    </th>
                  );
                })}
                <th className="py-3 px-3 text-center whitespace-nowrap sticky right-0 bg-slate-50/95 shadow-[-1px_0_0_0_rgb(241,245,249)]">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading && records.length === 0 ? (
                <tr>
                  <td colSpan={tableColumns.length + 1} className="py-16 text-center text-slate-400">
                    <Loader2 className="size-6 animate-spin mx-auto text-indigo-600 mb-2" />
                    <span>Loading {config.title} records...</span>
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={tableColumns.length + 1} className="py-16 text-center text-slate-400">
                    <p className="text-sm font-semibold text-slate-600">
                      No {config.title} records found
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      Try adjusting your search criteria or click &quot;Add Entry&quot; to create a record.
                    </p>
                  </td>
                </tr>
              ) : (
                records.map((rec) => (
                  <tr
                    key={String(rec._id || rec[config.snField])}
                    onClick={() => {
                      setEditingRecord(rec);
                      setModalOpen(true);
                    }}
                    className="handoff-enter hover:bg-slate-50/70 transition-colors group cursor-pointer"
                  >
                    {tableColumns.map((col) => {
                      const raw = rec[col.key];
                      const formatted = formatCellValue(col, raw, config.key);

                      if (col.type === "auto-sn") {
                        return (
                          <td
                            key={col.key}
                            className="py-2.5 px-2.5 text-center align-middle font-mono font-bold text-slate-500 whitespace-nowrap"
                          >
                            {formatted}
                          </td>
                        );
                      }

                      if (col.type === "client-code") {
                        return (
                          <td key={col.key} className="py-2.5 px-2.5 text-center align-middle whitespace-nowrap">
                            <span className="inline-block px-2 py-0.5 rounded-md font-mono text-[11px] font-bold bg-slate-100 text-slate-800 border border-slate-200 whitespace-nowrap">
                              {formatted}
                            </span>
                          </td>
                        );
                      }

                      if (col.key === "rm") {
                        return (
                          <td key={col.key} className="py-2.5 px-2.5 text-center align-middle whitespace-nowrap">
                            {raw ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200 inline-block whitespace-nowrap">
                                {String(raw)}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        );
                      }

                      if (col.type === "status") {
                        return (
                          <td key={col.key} className="py-2.5 px-2.5 text-center align-middle whitespace-nowrap">
                            {raw ? (
                              <span
                                className={`inline-flex items-center justify-center px-2 py-0.5 rounded-md text-[10px] font-bold border whitespace-nowrap ${getStatusBadgeClasses(
                                  String(raw)
                                )}`}
                              >
                                {String(raw)}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        );
                      }

                      if (col.key === "clientName" || col.key === "name") {
                        return (
                          <td
                            key={col.key}
                            title={formatted}
                            className="py-2.5 px-2.5 text-left align-middle font-bold text-slate-900 whitespace-nowrap max-w-[190px] truncate"
                          >
                            {formatted}
                          </td>
                        );
                      }

                      return (
                        <td
                          key={col.key}
                          title={formatted}
                          className={`py-2.5 px-2.5 text-left align-middle whitespace-nowrap max-w-[170px] truncate ${
                            col.type === "number"
                              ? col.key === config.amountField
                                ? "font-mono font-bold text-indigo-600"
                                : "font-mono font-semibold text-slate-800"
                              : col.type === "date"
                              ? "font-mono text-[11px] font-medium text-slate-600"
                              : "text-slate-700"
                          }`}
                        >
                          {formatted}
                        </td>
                      );
                    })}

                    <td
                      onClick={(e) => e.stopPropagation()}
                      className="py-2.5 px-2 text-center align-middle whitespace-nowrap sticky right-0 bg-white group-hover:bg-slate-50 shadow-[-1px_0_0_0_rgb(241,245,249)]"
                    >
                      <div className="flex items-center justify-center gap-0.5 md:gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRecord(rec);
                            setModalOpen(true);
                          }}
                          title="Edit Entry"
                          aria-label="Edit Entry"
                          className="p-2 md:p-1.5 rounded-lg hover:bg-slate-100 active:bg-slate-100 text-slate-500 md:text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                        >
                          <Edit2 className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(rec)}
                          title="Delete Entry"
                          aria-label="Delete Entry"
                          className="p-2 md:p-1.5 rounded-lg hover:bg-rose-50 active:bg-rose-50 text-rose-500 md:text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <CbiPaginationFooter
          page={page}
          totalPages={totalPages}
          pageSize={pageSize}
          totalItems={totalRecords}
          pageSizeOptions={[10, 25, 50, 100]}
          onPageChange={goToPage}
          onPageSizeChange={(nextSize: number) => {
            setPageSize(nextSize);
            setPage(1);
            tableContainerRef.current?.scrollTo({ top: 0, behavior: "smooth" });
            if (window.innerWidth < 768) {
              tableContainerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
            }
          }}
        />
      </div>

      {modalOpen && (
        <DtrEntryModal
          key={`${config.key}-${editingRecord?._id || "new"}-${prefilledClient?.clientCode || "none"}`}
          config={config}
          initialRecord={editingRecord}
          nextSn={nextSn}
          prefilledClient={editingRecord ? null : prefilledClient}
          onSaved={() => {
            if (!editingRecord) setPage(1);
            void fetchRecords(true);
            onDataMutated?.();
          }}
          onClose={() => {
            setModalOpen(false);
            setEditingRecord(null);
          }}
        />
      )}

      {bulkModalOpen && (
        <DtrBulkUploadModal
          key={`bulk-${config.key}`}
          config={config}
          onImported={() => {
            setPage(1);
            void fetchRecords(true);
            onDataMutated?.();
          }}
          onClose={() => setBulkModalOpen(false)}
        />
      )}

      {deleteAllModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-100">
                <Trash2 className="size-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Delete All {config.title} Entries
                </h3>
                <p className="text-xs text-rose-500 font-semibold">
                  This action is permanent and cannot be undone
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to permanently delete all{" "}
              <strong className="text-slate-900">{totalRecords}</strong> record(s) from{" "}
              <strong className="text-slate-900">{config.subtitle}</strong>? Other DTR tabs will remain untouched, and this tab&apos;s serial number will reset to 1.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteAllModalOpen(false)}
                disabled={deletingAll}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <HoldToConfirmButton
                onConfirm={() => void handleDeleteAllConfirm()}
                disabled={deletingAll}
                loading={deletingAll}
                idleLabel="Hold to Delete All"
                holdingLabel="Keep holding..."
                loadingLabel="Deleting all..."
                icon={<Trash2 className="size-3.5 shrink-0" />}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm shadow-rose-600/30 cursor-pointer disabled:opacity-60"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DtrMasterPage;
