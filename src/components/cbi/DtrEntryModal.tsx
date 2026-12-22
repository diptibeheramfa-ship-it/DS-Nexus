import React, { useState, useCallback } from "react";
import {
  X,
  Check,
  Loader2,
  Sparkles,
  Search,
  CheckCircle2,
  Calendar,
} from "lucide-react";
import api from "../../api/axios";
import toast from "react-hot-toast";
import type { DtrColumnDef, DtrSheetConfig } from "../../config/dtrSheets";
import { getApiErrorMessage } from "../../utils/errorUtils";

export type DtrRecord = Record<string, unknown> & { _id?: string };

interface ClientSuggestion {
  clientCode: string;
  clientName: string;
  rm: string;
  age: number | null;
}

interface DtrEntryModalProps {
  config: DtrSheetConfig;
  initialRecord: DtrRecord | null;
  nextSn: number;
  onSaved: () => void;
  onClose: () => void;
}

const buildInitialForm = (
  config: DtrSheetConfig,
  initialRecord: DtrRecord | null,
  nextSn: number
): Record<string, string> => {
  const form: Record<string, string> = {};
  for (const col of config.columns) {
    if (initialRecord) {
      const val = initialRecord[col.key];
      form[col.key] = val === undefined || val === null ? "" : String(val);
    } else if (col.type === "auto-sn") {
      form[col.key] = String(nextSn || 1);
    } else if (col.defaultValue !== undefined) {
      form[col.key] = String(col.defaultValue);
    } else {
      form[col.key] = "";
    }
  }
  return form;
};

const computeSuggestedMaturityDate = (
  startDateStr: string,
  durationOrTenure: string
): string => {
  if (!startDateStr || !durationOrTenure) return "";
  const match = durationOrTenure.match(/(\d+(?:\.\d+)?)\s*(MONTH|MON|M|YEAR|YR|Y)/i);
  if (!match) return "";

  const qty = Number(match[1]);
  const unit = match[2].toUpperCase();
  const base = new Date(`${startDateStr}T00:00:00`);
  if (Number.isNaN(base.getTime()) || !Number.isFinite(qty) || qty <= 0) return "";

  if (unit.startsWith("Y")) {
    base.setFullYear(base.getFullYear() + Math.round(qty));
  } else {
    base.setMonth(base.getMonth() + Math.round(qty));
  }
  return base.toISOString().slice(0, 10);
};

export const DtrEntryModal: React.FC<DtrEntryModalProps> = ({
  config,
  initialRecord,
  nextSn,
  onSaved,
  onClose,
}) => {
  const isEditing = Boolean(initialRecord?._id);
  const [form, setForm] = useState<Record<string, string>>(() =>
    buildInitialForm(config, initialRecord, nextSn)
  );
  const [saving, setSaving] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [autoFetchedCode, setAutoFetchedCode] = useState<string>("");
  const [clientSuggestions, setClientSuggestions] = useState<ClientSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [maturityTouched, setMaturityTouched] = useState(Boolean(initialRecord?.maturityDate));

  const applyClientAutoFetch = useCallback(
    (client: ClientSuggestion) => {
      setForm((prev) => {
        const next: Record<string, string> = { ...prev, clientCode: client.clientCode };
        for (const col of config.columns) {
          if (col.autoFetchFromClient === "name" && client.clientName) {
            next[col.key] = client.clientName;
          } else if (col.autoFetchFromClient === "rm" && client.rm) {
            next[col.key] = client.rm;
          } else if (col.autoFetchFromClient === "age" && client.age !== null && client.age !== undefined) {
            next[col.key] = String(client.age);
          }
        }
        return next;
      });
      setAutoFetchedCode(client.clientCode);
      setShowSuggestions(false);
    },
    [config.columns]
  );

  const searchClients = useCallback(async (query: string) => {
    try {
      const { data } = await api.get<{ success: boolean; clients?: ClientSuggestion[] }>(
        "/cbi/dtr/clients",
        { params: { q: query } }
      );
      if (data?.success && Array.isArray(data.clients)) {
        setClientSuggestions(data.clients);
      }
    } catch {
      // Quiet ignore suggestion failures
    }
  }, []);

  const lookupClientCode = useCallback(
    async (rawCode: string, silent = false) => {
      const code = rawCode.trim().toUpperCase();
      if (!code) return;
      try {
        setLookingUp(true);
        const { data } = await api.get<{
          success: boolean;
          found: boolean;
          client?: ClientSuggestion | null;
        }>(`/cbi/dtr/lookup-client/${encodeURIComponent(code)}`);

        if (data?.success && data.found && data.client) {
          applyClientAutoFetch(data.client);
          if (!silent) {
            toast.success(`Fetched ${data.client.clientName} from Client DB`);
          }
        } else if (!silent) {
          toast("Client Code not found in Client DB — enter details manually", {
            icon: "ℹ️",
          });
        }
      } catch {
        if (!silent) toast.error("Failed to lookup client code");
      } finally {
        setLookingUp(false);
      }
    },
    [applyClientAutoFetch]
  );

  const handleFieldChange = (col: DtrColumnDef, rawValue: string) => {
    const val = col.uppercase ? rawValue.toUpperCase() : rawValue;

    setForm((prev) => {
      const next = { ...prev, [col.key]: val };

      if (col.key === "maturityDate") {
        setMaturityTouched(Boolean(val));
      }

      if (!maturityTouched) {
        if (config.key === "ncd-fd" && (col.key === "transDate" || col.key === "tenure")) {
          const suggested = computeSuggestedMaturityDate(
            col.key === "transDate" ? val : next.transDate,
            col.key === "tenure" ? val : next.tenure
          );
          if (suggested) next.maturityDate = suggested;
        } else if (
          config.key === "postal" &&
          (col.key === "transactionDate" || col.key === "duration")
        ) {
          const suggested = computeSuggestedMaturityDate(
            col.key === "transactionDate" ? val : next.transactionDate,
            col.key === "duration" ? val : next.duration
          );
          if (suggested) next.maturityDate = suggested;
        }
      }

      return next;
    });

    if (col.type === "client-code") {
      setShowSuggestions(true);
      void searchClients(val);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    for (const col of config.columns) {
      if (col.required && !form[col.key]?.trim()) {
        toast.error(`${col.label} is required`);
        return;
      }
    }

    const payload: Record<string, unknown> = {};
    for (const col of config.columns) {
      const raw = form[col.key] ?? "";
      if (col.type === "number" || col.type === "auto-sn") {
        payload[col.key] = raw.trim() === "" ? "" : Number(raw);
      } else {
        payload[col.key] = raw.trim();
      }
    }

    try {
      setSaving(true);
      if (isEditing && initialRecord?._id) {
        await api.put(`/cbi/dtr/${config.key}/${initialRecord._id}`, payload);
        toast.success(`${config.title} record updated`);
      } else {
        await api.post(`/cbi/dtr/${config.key}`, payload);
        toast.success(`${config.title} entry added`);
      }
      onSaved();
      onClose();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to save DTR record"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/55 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white w-full sm:max-w-4xl max-h-[92vh] sm:rounded-2xl rounded-t-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: config.accentHex }}
              />
              <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                {isEditing ? `Edit ${config.title} Record` : `Add ${config.title} Record`}
              </h2>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5 truncate">{config.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {config.hasClientAutoFetch && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-blue-50/70 border border-blue-200/70 text-[11.5px] text-blue-900">
              <Sparkles className="size-3.5 text-blue-600 shrink-0" />
              <span>
                Enter or pick a <strong>Client Code</strong> to auto-fetch details from Client Master
                {autoFetchedCode ? ` (Synced: ${autoFetchedCode})` : ""}. Unmatched entries stay manually editable.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {config.columns.map((col) => {
              const value = form[col.key] ?? "";
              const isAutoSn = col.type === "auto-sn";

              return (
                <div key={col.key} className="relative">
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <label className="text-[11px] font-semibold text-slate-700 uppercase tracking-tight">
                      {col.label}
                      {col.required && <span className="text-rose-500 ml-0.5">*</span>}
                    </label>
                    {isAutoSn && (
                      <span className="text-[9.5px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200/70">
                        Auto SN
                      </span>
                    )}
                    {col.autoFetchFromClient && (
                      <span className="inline-flex items-center gap-0.5 text-[9.5px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                        {autoFetchedCode ? <CheckCircle2 className="size-2.5" /> : null}
                        Auto Fetch
                      </span>
                    )}
                  </div>

                  {col.type === "client-code" ? (
                    <div className="relative">
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={value}
                          placeholder={col.placeholder || "Client Code"}
                          onFocus={() => {
                            setShowSuggestions(true);
                            void searchClients(value);
                          }}
                          onBlur={() => {
                            window.setTimeout(() => setShowSuggestions(false), 180);
                            if (value.trim() && value.trim().toUpperCase() !== autoFetchedCode) {
                              void lookupClientCode(value, true);
                            }
                          }}
                          onChange={(e) => handleFieldChange(col, e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 uppercase"
                        />
                        <button
                          type="button"
                          onClick={() => void lookupClientCode(value, false)}
                          disabled={lookingUp || !value.trim()}
                          title="Fetch Client Info"
                          className="px-2.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          {lookingUp ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <Search className="size-3.5" />
                          )}
                        </button>
                      </div>

                      {showSuggestions && clientSuggestions.length > 0 && (
                        <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-slate-200 rounded-xl shadow-xl max-h-48 overflow-y-auto divide-y divide-slate-100">
                          {clientSuggestions.map((c) => (
                            <button
                              key={c.clientCode}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                applyClientAutoFetch(c);
                              }}
                              className="w-full text-left px-3 py-2 hover:bg-blue-50/70 transition-colors cursor-pointer"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-blue-700 font-mono">
                                  {c.clientCode}
                                </span>
                                <span className="text-[10px] font-semibold text-slate-500">
                                  RM: {c.rm || "-"}
                                </span>
                              </div>
                              <p className="text-[11.5px] font-medium text-slate-800 truncate">
                                {c.clientName}
                              </p>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : col.type === "select" || col.type === "status" ? (
                    <select
                      value={value}
                      onChange={(e) => handleFieldChange(col, e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    >
                      <option value="">-- Select {col.label} --</option>
                      {value &&
                        col.options &&
                        !col.options.includes(value) && (
                          <option value={value}>{value}</option>
                        )}
                      {col.options?.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : col.type === "date" ? (
                    <div className="relative flex items-center">
                      <Calendar className="size-3.5 text-slate-400 absolute left-3 pointer-events-none" />
                      <input
                        type="date"
                        value={/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : ""}
                        onChange={(e) => handleFieldChange(col, e.target.value)}
                        className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      />
                    </div>
                  ) : col.type === "number" || isAutoSn ? (
                    <input
                      type="number"
                      step="any"
                      value={value}
                      placeholder={col.placeholder || "0"}
                      onChange={(e) => handleFieldChange(col, e.target.value)}
                      className={`w-full px-3 py-2 rounded-xl border text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 ${
                        isAutoSn
                          ? "bg-amber-50/40 border-amber-200/80 font-mono"
                          : "bg-white border-slate-200"
                      }`}
                    />
                  ) : (
                    <input
                      type="text"
                      value={value}
                      placeholder={col.placeholder || ""}
                      onChange={(e) => handleFieldChange(col, e.target.value)}
                      className={`w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 ${
                        col.autoFetchFromClient ? "bg-emerald-50/25" : "bg-white"
                      } ${col.uppercase ? "uppercase" : ""}`}
                    />
                  )}
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2 sticky bottom-0 bg-white">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Check className="size-3.5" />
              )}
              <span>{isEditing ? "Save Changes" : "Save Entry"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
