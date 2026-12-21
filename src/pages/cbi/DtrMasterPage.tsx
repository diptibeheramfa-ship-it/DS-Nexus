import React, { useState, useEffect, useCallback } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import {
  FileSpreadsheet,
  Plus,
  Search,
  Download,
  RefreshCw,
  Edit2,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Info,
  X,
} from "lucide-react";
import * as XLSX from "xlsx";
import api from "../../api/axios";
import toast from "react-hot-toast";
import {
  DTR_SHEET_CONFIGS,
  DTR_SHEET_ORDER,
  type DtrColumnDef,
  type DtrSheetKey,
} from "../../config/dtrSheets";
import { DtrEntryModal, type DtrRecord } from "../../components/cbi/DtrEntryModal";
import { getApiErrorMessage } from "../../utils/errorUtils";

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

const formatCellValue = (col: DtrColumnDef, raw: unknown): string => {
  if (raw === undefined || raw === null || raw === "") return "-";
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
    return "bg-emerald-100 text-emerald-800 border-emerald-200";
  }
  if (upper === "FAILED" || upper === "UNPAID" || upper === "SELL") {
    return "bg-rose-100 text-rose-700 border-rose-200";
  }
  return "bg-amber-100 text-amber-800 border-amber-200";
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

const DtrSheetContent: React.FC<{ config: (typeof DTR_SHEET_CONFIGS)[DtrSheetKey] }> = ({
  config,
}) => {
  const navigate = useNavigate();

  const [records, setRecords] = useState<DtrRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalAmount, setTotalAmount] = useState(0);
  const [nextSn, setNextSn] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<DtrRecord | null>(null);
  const [showNotes, setShowNotes] = useState(false);

  const fetchRecords = useCallback(async () => {
    try {
      setLoading(true);
      const { data } = await api.get<{
        success: boolean;
        records: DtrRecord[];
        nextSn: number;
        stats?: { totalRecords?: number; totalAmount?: number };
        pagination?: { totalPages?: number; total?: number };
      }>(`/cbi/dtr/${config.key}`, {
        params: {
          q: searchQuery.trim() || undefined,
          status: statusFilter !== "ALL" ? statusFilter : undefined,
          page,
          limit: 50,
        },
      });

      if (data?.success) {
        setRecords(data.records || []);
        setNextSn(data.nextSn || 1);
        setTotalRecords(data.stats?.totalRecords ?? data.pagination?.total ?? 0);
        setTotalAmount(data.stats?.totalAmount ?? 0);
        setTotalPages(data.pagination?.totalPages ?? 1);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, `Failed to load ${config.title} data`));
    } finally {
      setLoading(false);
    }
  }, [config, page, searchQuery, statusFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchRecords();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [fetchRecords]);

  const handleDelete = async (record: DtrRecord) => {
    if (!record._id) return;
    const snVal = record[config.snField] ?? "";
    if (!window.confirm(`Permanently delete ${config.title} entry #${snVal}?`)) return;

    try {
      await api.delete(`/cbi/dtr/${config.key}/${record._id}`);
      toast.success(`Deleted entry #${snVal}`);
      void fetchRecords();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to delete entry"));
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
    <div className="space-y-3.5 pb-20 md:pb-6">
      {/* Sheet Quick-Nav Tabs for Mobile & Fast Switching */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {DTR_SHEET_ORDER.map((key) => {
          const item = DTR_SHEET_CONFIGS[key];
          const active = key === config.key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => navigate(`/cbi/dtr/${key}`)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-all cursor-pointer shrink-0 ${
                active
                  ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {item.title}
            </button>
          );
        })}
      </div>

      {/* Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-11 h-11 rounded-2xl text-white flex items-center justify-center shadow-sm shrink-0"
              style={{ backgroundColor: config.accentHex }}
            >
              <FileSpreadsheet className="size-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                  DTR • {config.title}
                </h1>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                  {totalRecords} rows
                </span>
                {config.notes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowNotes((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer"
                  >
                    <Info className="size-3" />
                    <span>Rules</span>
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5 truncate">{config.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap sm:shrink-0">
            <div className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-right">
              <p className="text-[10px] font-semibold text-slate-500 uppercase">
                {config.amountLabel}
              </p>
              <p className="text-xs sm:text-sm font-bold text-slate-900 font-mono">
                ₹{totalAmount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void fetchRecords()}
              title="Refresh"
              className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
            >
              <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <Download className="size-3.5" />
              <span className="hidden sm:inline">Export</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingRecord(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm cursor-pointer"
            >
              <Plus className="size-4" />
              <span>Add Entry</span>
            </button>
          </div>
        </div>

        {/* Collapsible Sheet Logic / Rules Strip */}
        {showNotes && config.notes.length > 0 && (
          <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap gap-2">
            {config.notes.map((note) => (
              <span
                key={note}
                className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200/80 text-slate-600"
              >
                {note}
              </span>
            ))}
          </div>
        )}

        {/* Search & Filter Row */}
        <div className="mt-3.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="size-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder={`Search ${config.title} by client, serial no., company, product...`}
              className="w-full pl-8 pr-8 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setPage(1);
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {config.filterOptions && config.filterOptions.length > 0 && (
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="ALL">{config.filterLabel || "All"}</option>
              {config.filterOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Data Table Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {loading && records.length === 0 ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500">
            <Loader2 className="size-6 animate-spin text-blue-600" />
            <span className="text-xs font-medium">Loading {config.title} records...</span>
          </div>
        ) : records.length === 0 ? (
          <div className="py-16 px-4 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-800">
              No records in {config.title}
            </p>
            <p className="text-xs text-slate-500">
              Click "Add Entry" to create your first {config.title} row.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[62vh]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10">
                <tr style={{ backgroundColor: config.accentHex }} className="text-white">
                  {config.columns.map((col) => (
                    <th
                      key={col.key}
                      className="px-3 py-2.5 text-[10.5px] font-bold uppercase tracking-wider whitespace-nowrap border-r border-white/15"
                    >
                      {col.label}
                    </th>
                  ))}
                  <th className="px-3 py-2.5 text-[10.5px] font-bold uppercase tracking-wider whitespace-nowrap text-center sticky right-0 bg-slate-900/95">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {records.map((rec) => (
                  <tr
                    key={String(rec._id || rec[config.snField])}
                    className="hover:bg-blue-50/35 transition-colors"
                  >
                    {config.columns.map((col) => {
                      const raw = rec[col.key];
                      const formatted = formatCellValue(col, raw);

                      if (col.type === "status" && raw) {
                        return (
                          <td key={col.key} className="px-3 py-2 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${getStatusBadgeClasses(
                                String(raw)
                              )}`}
                            >
                              {String(raw)}
                            </span>
                          </td>
                        );
                      }

                      if (col.type === "auto-sn") {
                        return (
                          <td
                            key={col.key}
                            className="px-3 py-2 whitespace-nowrap font-mono font-bold text-slate-800 bg-amber-50/35"
                          >
                            {formatted}
                          </td>
                        );
                      }

                      return (
                        <td
                          key={col.key}
                          className={`px-3 py-2 whitespace-nowrap text-slate-700 ${
                            col.type === "number" ? "font-mono font-semibold text-slate-900" : ""
                          } ${col.type === "client-code" ? "font-mono font-semibold text-blue-700" : ""}`}
                        >
                          {formatted}
                        </td>
                      );
                    })}

                    <td className="px-2.5 py-2 whitespace-nowrap text-center sticky right-0 bg-white/95 border-l border-slate-100">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRecord(rec);
                            setModalOpen(true);
                          }}
                          title="Edit row"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                        >
                          <Edit2 className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(rec)}
                          title="Delete row"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalRecords > 0 && (
          <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200/80 flex items-center justify-between text-xs text-slate-600">
            <span>
              Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({totalRecords} entries)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="size-3.5" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="size-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {modalOpen && (
        <DtrEntryModal
          key={`${config.key}-${editingRecord?._id || "new"}-${nextSn}`}
          config={config}
          initialRecord={editingRecord}
          nextSn={nextSn}
          onSaved={() => void fetchRecords()}
          onClose={() => {
            setModalOpen(false);
            setEditingRecord(null);
          }}
        />
      )}
    </div>
  );
};

export default DtrMasterPage;
