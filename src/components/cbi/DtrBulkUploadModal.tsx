import React, { useState, useRef } from "react";
import {
  X,
  Upload,
  FileSpreadsheet,
  Download,
  AlertTriangle,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import toast from "react-hot-toast";
import api from "../../api/axios";
import type { DtrSheetConfig } from "../../config/dtrSheets";
import type { DtrRecord } from "./DtrEntryModal";
import { downloadDtrTemplate, parseDtrExcelFile } from "../../utils/dtrExcelUtils";
import { getApiErrorMessage } from "../../utils/errorUtils";
import { ProgressActionButton, SquashSwitch } from "../ui/MotionPrimitives";

interface DtrBulkUploadModalProps {
  config: DtrSheetConfig;
  onImported: () => void;
  onClose: () => void;
}

export const DtrBulkUploadModal: React.FC<DtrBulkUploadModalProps> = ({
  config,
  onImported,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsedRows, setParsedRows] = useState<DtrRecord[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [uploadProgress, setUploadProgress] = useState<{ batch: number; totalBatches: number } | null>(null);

  const previewCols = config.columns.filter((c) => c.type !== "auto-sn").slice(0, 5);

  const processFile = async (file: File) => {
    setSelectedFile(file);
    setParsedRows([]);
    setWarnings([]);

    try {
      setParsing(true);
      const { rows, warnings: parseWarnings } = await parseDtrExcelFile(file, config);
      setParsedRows(rows);
      setWarnings(parseWarnings);

      if (rows.length === 0) {
        toast.error("No valid rows found. Please use the official DTR template.");
      } else {
        toast.success(`Parsed ${rows.length} ${config.title} row(s) ready to import`);
      }
    } catch {
      toast.error("Failed to read Excel file. Ensure it is a valid .xlsx, .xls, or .csv file.");
    } finally {
      setParsing(false);
    }
  };

  const handleConfirmImport = async () => {
    if (parsedRows.length === 0) return;

    const BATCH_SIZE = 2000;
    const totalBatches = Math.ceil(parsedRows.length / BATCH_SIZE);
    const importSessionId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    let totalImported = 0;
    let totalDuplicateSkipped = 0;
    let currentBatchIdx = 0;
    const allSkipped: string[] = [];

    try {
      setUploading(true);
      for (let b = 0; b < totalBatches; b += 1) {
        currentBatchIdx = b;
        const start = b * BATCH_SIZE;
        const batchRows = parsedRows.slice(start, start + BATCH_SIZE);
        setUploadProgress(totalBatches > 1 ? { batch: b + 1, totalBatches } : null);

        const { data } = await api.post<{
          success: boolean;
          count?: number;
          duplicateSkippedCount?: number;
          skippedCount?: number;
          skipped?: Array<{ row: number; reason: string }>;
          message?: string;
        }>(
          `/cbi/dtr/${config.key}/bulk`,
          { rows: batchRows, skipDuplicates, importSessionId },
          { timeout: 120000 }
        );

        if (data?.success) {
          totalImported += Number(data.count || 0);
          totalDuplicateSkipped += Number(data.duplicateSkippedCount || 0);
          if (Array.isArray(data.skipped) && data.skipped.length > 0) {
            data.skipped.forEach((s) => {
              allSkipped.push(`Row ${start + s.row}: ${s.reason}`);
            });
          }
        }
      }

      if (allSkipped.length > 0) {
        setWarnings(allSkipped);
        toast.success(`Imported ${totalImported} ${config.title} row(s); skipped ${allSkipped.length} empty row(s).`);
        onImported();
      } else {
        toast.success(
          totalDuplicateSkipped > 0
            ? `Imported ${totalImported} new ${config.title} row(s) (${totalDuplicateSkipped} already present skipped).`
            : `Successfully imported ${totalImported} ${config.title} row(s).`
        );
        onImported();
        onClose();
      }
    } catch (err) {
      const apiErr = err as { response?: { data?: { skipped?: Array<{ row: number; reason: string }> } } };
      const skipped = apiErr?.response?.data?.skipped;
      if (Array.isArray(skipped) && skipped.length > 0) {
        const offset = currentBatchIdx * BATCH_SIZE;
        setWarnings([
          ...allSkipped,
          ...skipped.map((s) => `Row ${offset + s.row}: ${s.reason}`),
        ]);
      }
      if (totalImported > 0) {
        onImported();
      }
      toast.error(getApiErrorMessage(err, `Failed to bulk upload ${config.title} rows`));
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/55">
      <div className="bg-white w-full sm:max-w-3xl max-h-[92dvh] sm:rounded-2xl rounded-t-[20px] border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
              Bulk Upload • {config.title}
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5 truncate">{config.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
          {/* Step 1: Template Download Strip */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="flex items-start gap-2.5 min-w-0">
              <FileSpreadsheet className="size-4 text-emerald-600 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-800">
                  1. Download {config.title} Excel Template
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  SN is system-generated automatically.{config.hasClientAutoFetch ? " Client Code must exist in Client Master." : ""}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                downloadDtrTemplate(config);
                toast.success(`Downloaded ${config.title} template`);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 shadow-2xs shrink-0 cursor-pointer"
            >
              <Download className="size-3.5 text-emerald-600" />
              <span>Download Template</span>
            </button>
          </div>

          {/* Step 2: File Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void processFile(file);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-2xl p-6 text-center transition-colors cursor-pointer ${
              isDragging
                ? "border-blue-500 bg-blue-50/50"
                : "border-slate-200 hover:border-slate-300 bg-slate-50/40"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void processFile(file);
              }}
            />
            {parsing ? (
              <div className="flex flex-col items-center gap-2 text-slate-500">
                <Loader2 className="size-6 animate-spin text-blue-600" />
                <span className="text-xs font-medium">Parsing spreadsheet...</span>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1.5">
                <div className="size-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-1">
                  <Upload className="size-5" />
                </div>
                <p className="text-xs font-bold text-slate-800">
                  {selectedFile ? selectedFile.name : "Click or drag & drop completed Excel file"}
                </p>
                <p className="text-[11px] text-slate-400">Supports .xlsx, .xls, .csv (unlimited rows)</p>
              </div>
            )}
          </div>

          {/* Warnings */}
          {warnings.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1 max-h-32 overflow-y-auto">
              <div className="flex items-center gap-1.5 font-bold">
                <AlertTriangle className="size-3.5 text-amber-600 shrink-0" />
                <span>Row Validation Notices ({warnings.length})</span>
              </div>
              <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                {warnings.slice(0, 15).map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
                {warnings.length > 15 && (
                  <li>…and {warnings.length - 15} more notice(s)</li>
                )}
              </ul>
            </div>
          )}

          {/* Parsed Preview */}
          {parsedRows.length > 0 && (
            <>
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-blue-50/60 border border-blue-200/80 text-xs text-slate-700">
                <label htmlFor="dtr-skip-duplicates" className="cursor-pointer select-none flex-1">
                  <strong className="text-slate-900">Skip rows already present in {config.title}</strong>{" "}
                  <span className="text-slate-500">
                    (safe re-upload: imports only missing rows without creating duplicates)
                  </span>
                </label>
                <SquashSwitch
                  id="dtr-skip-duplicates"
                  checked={skipDuplicates}
                  onChange={setSkipDuplicates}
                  aria-label={`Skip rows already present in ${config.title}`}
                />
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5 font-bold text-slate-800">
                  <CheckCircle2 className="size-3.5 text-emerald-600" />
                  <span>Ready to Import: {parsedRows.length} row(s)</span>
                </div>
                <span className="text-[11px] text-slate-500">
                  Showing first {Math.min(5, parsedRows.length)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead className="bg-slate-50/70 border-b border-slate-200 text-slate-500 font-bold uppercase">
                    <tr>
                      {previewCols.map((col) => (
                        <th key={col.key} className="px-3 py-2 whitespace-nowrap">
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsedRows.slice(0, 5).map((row, idx) => (
                      <tr key={idx} className="text-slate-700">
                        {previewCols.map((col) => (
                          <td key={col.key} className="px-3 py-1.5 whitespace-nowrap">
                            {row[col.key] !== undefined && row[col.key] !== ""
                              ? String(row[col.key])
                              : "—"}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={uploading}
            className="flex-1 sm:flex-none min-h-[44px] sm:min-h-0 px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Cancel
          </button>
          <ProgressActionButton
            type="button"
            loading={uploading}
            disabled={uploading || parsedRows.length === 0}
            progress={
              uploadProgress
                ? Math.round((uploadProgress.batch / uploadProgress.totalBatches) * 100)
                : null
            }
            loadingLabel={
              uploadProgress
                ? `Importing ${uploadProgress.batch}/${uploadProgress.totalBatches}...`
                : "Importing..."
            }
            icon={<Upload className="size-3.5" />}
            onClick={() => void handleConfirmImport()}
            className="flex-1 sm:flex-none min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 max-md:bg-[#007aff] hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold shadow-sm cursor-pointer disabled:cursor-not-allowed"
          >
            <span>Import {parsedRows.length} Row(s)</span>
          </ProgressActionButton>
        </div>
      </div>
    </div>
  );
};
