import React, { useState, useCallback, useEffect, useRef } from "react";
import {
  X,
  Check,
  Loader2,
  Search,
  CheckCircle2,
  Calendar,
} from "lucide-react";
import api from "../../api/axios";
import toast from "react-hot-toast";
import {
  formatMfTransactionLabel,
  type DtrColumnDef,
  type DtrSheetConfig,
} from "../../config/dtrSheets";
import { getApiErrorMessage } from "../../utils/errorUtils";
import { ProgressActionButton } from "../ui/MotionPrimitives";

export type DtrRecord = Record<string, unknown> & { _id?: string };

export interface DtrClientContext {
  clientCode: string;
  clientName: string;
  rm: string;
  age: number | null;
  dob?: string;
  mobile?: string;
  email?: string;
  address?: string;
  pan?: string;
  fatherName?: string;
  motherName?: string;
  occupation?: string;
  income?: string;
}

interface DtrEntryModalProps {
  config: DtrSheetConfig;
  initialRecord: DtrRecord | null;
  nextSn: number;
  prefilledClient?: DtrClientContext | null;
  onSaved: () => void;
  onClose: () => void;
}

const mapClientToFormFields = (
  columns: DtrColumnDef[],
  client: DtrClientContext,
  baseForm: Record<string, string>
): Record<string, string> => {
  const next: Record<string, string> = { ...baseForm };
  const colKeys = new Set(columns.map((c) => c.key));

  if (colKeys.has("clientCode") && client.clientCode) {
    next.clientCode = client.clientCode;
  }

  for (const col of columns) {
    if (col.autoFetchFromClient === "name" && client.clientName) {
      next[col.key] = client.clientName;
    } else if (col.autoFetchFromClient === "rm" && client.rm) {
      next[col.key] = client.rm;
    } else if (col.autoFetchFromClient === "age" && client.age !== null && client.age !== undefined) {
      next[col.key] = String(client.age);
    }
  }

  // Also map common client details onto manual/insurance fields when present
  if ((colKeys.has("clientName") || colKeys.has("name")) && client.clientName) {
    if (colKeys.has("clientName")) next.clientName = client.clientName;
    if (colKeys.has("name")) next.name = client.clientName;
  }
  if (colKeys.has("rm") && client.rm) next.rm = client.rm;
  if (colKeys.has("age") && client.age !== null && client.age !== undefined) next.age = String(client.age);
  if (colKeys.has("phoneNo") && client.mobile) next.phoneNo = client.mobile;
  if (colKeys.has("mailId") && client.email) next.mailId = client.email;
  if (colKeys.has("address") && client.address) next.address = client.address;
  if (colKeys.has("panNo") && client.pan) next.panNo = client.pan;
  if (colKeys.has("dob") && client.dob) next.dob = client.dob;
  if (colKeys.has("fathersName") && client.fatherName) next.fathersName = client.fatherName;
  if (colKeys.has("mothersName") && client.motherName) next.mothersName = client.motherName;
  if (colKeys.has("occupation") && client.occupation) next.occupation = client.occupation;
  if (colKeys.has("annualIncome") && client.income) next.annualIncome = client.income;

  return next;
};

const buildInitialForm = (
  config: DtrSheetConfig,
  initialRecord: DtrRecord | null,
  nextSn: number,
  prefilledClient?: DtrClientContext | null
): Record<string, string> => {
  const form: Record<string, string> = {};
  for (const col of config.columns) {
    if (initialRecord) {
      const val = initialRecord[col.key];
      const normalized =
        config.key === "mf" && col.key === "transaction"
          ? formatMfTransactionLabel(val)
          : val === undefined || val === null
          ? ""
          : String(val);
      form[col.key] = normalized;
    } else if (col.type === "auto-sn") {
      form[col.key] = String(nextSn || 1);
    } else if (col.defaultValue !== undefined) {
      form[col.key] = String(col.defaultValue);
    } else {
      form[col.key] = "";
    }
  }
  if (!initialRecord && prefilledClient) {
    return mapClientToFormFields(config.columns, prefilledClient, form);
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
  prefilledClient,
  onSaved,
  onClose,
}) => {
  const isEditing = Boolean(initialRecord?._id);
  const [form, setForm] = useState<Record<string, string>>(() =>
    buildInitialForm(config, initialRecord, nextSn, prefilledClient)
  );
  const [saving, setSaving] = useState(false);
  const [searchingClients, setSearchingClients] = useState(false);
  const [clientSearch, setClientSearch] = useState("");
  const [activeClient, setActiveClient] = useState<DtrClientContext | null>(
    () => (!initialRecord && prefilledClient ? prefilledClient : null)
  );
  const [autoFetchedCode, setAutoFetchedCode] = useState<string>(() =>
    initialRecord?.clientCode
      ? String(initialRecord.clientCode)
      : prefilledClient?.clientCode || ""
  );
  const [clientSuggestions, setClientSuggestions] = useState<DtrClientContext[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [maturityTouched, setMaturityTouched] = useState(Boolean(initialRecord?.maturityDate));
  const clientFieldRef = useRef<HTMLDivElement | null>(null);
  const clientSearchInputRef = useRef<HTMLInputElement | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);

  const applyClientAutoFetch = useCallback(
    (client: DtrClientContext) => {
      setForm((prev) => mapClientToFormFields(config.columns, client, prev));
      setActiveClient(client);
      setAutoFetchedCode(client.clientCode);
      setClientSearch("");
      setShowSuggestions(false);
    },
    [config.columns]
  );

  const clearSelectedClientCode = useCallback(() => {
    setForm((prev) => ({ ...prev, clientCode: "" }));
    setActiveClient(null);
    setAutoFetchedCode("");
    setClientSearch("");
    setShowSuggestions(true);
    window.requestAnimationFrame(() => {
      clientSearchInputRef.current?.focus();
    });
  }, []);

  const searchClients = useCallback(async (query: string) => {
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    try {
      setSearchingClients(true);
      const { data } = await api.get<{ success: boolean; clients?: DtrClientContext[] }>(
        "/cbi/dtr/clients",
        {
          params: { q: query },
          signal: controller.signal,
        }
      );
      if (data?.success && Array.isArray(data.clients)) {
        setClientSuggestions(data.clients);
      }
    } catch {
      // Quiet ignore canceled or transient suggestion failures
    } finally {
      if (searchAbortRef.current === controller) {
        setSearchingClients(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!config.hasClientAutoFetch) return;
    let active = true;
    const controller = new AbortController();

    api
      .get<{ success: boolean; clients?: DtrClientContext[] }>("/cbi/dtr/clients", {
        params: { q: "" },
        signal: controller.signal,
      })
      .then(({ data }) => {
        if (active && data?.success && Array.isArray(data.clients)) {
          setClientSuggestions(data.clients);
        }
      })
      .catch(() => {
        // Quiet ignore canceled or transient preload failures
      });

    return () => {
      active = false;
      controller.abort();
      searchAbortRef.current?.abort();
    };
  }, [config.hasClientAutoFetch]);

  useEffect(() => {
    if (!showSuggestions) return;
    const handleOutsideMouseDown = (event: MouseEvent) => {
      if (
        clientFieldRef.current &&
        !clientFieldRef.current.contains(event.target as Node)
      ) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideMouseDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideMouseDown);
    };
  }, [showSuggestions]);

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
      if (col.type === "auto-sn") continue;
      const raw = form[col.key] ?? "";
      if (col.type === "number") {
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
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/55 animate-in fade-in duration-150">
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full sm:max-w-4xl max-h-[92dvh] sm:rounded-2xl rounded-t-[20px] border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2.5 shrink-0">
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
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span className="inline-flex items-center px-2 sm:px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200/80 text-[10px] sm:text-[11px] font-mono font-bold text-amber-800 whitespace-nowrap">
              SN #{isEditing ? String(form[config.snField] || "—") : nextSn || 1}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Embedded Client Context Header (Auto-synced from DTR search) */}
        {(activeClient || (!isEditing && form.clientCode)) && (
          <div className="px-4 sm:px-6 py-2.5 bg-indigo-50/60 border-b border-indigo-100 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="px-2 py-0.5 rounded-md bg-white border border-indigo-200 font-mono font-bold text-indigo-700 text-[11px]">
                {activeClient?.clientCode || form.clientCode}
              </span>
              <span className="font-bold text-slate-900 truncate">
                {activeClient?.clientName || form.clientName || form.name || "Selected Client"}
              </span>
              {(activeClient?.rm || form.rm) && (
                <span className="px-2 py-0.5 rounded-full bg-purple-50 border border-purple-200 text-purple-700 font-semibold text-[10px]">
                  RM: {activeClient?.rm || form.rm}
                </span>
              )}
              {activeClient?.age !== null && activeClient?.age !== undefined && (
                <span className="text-[11px] text-slate-600">
                  Age: <strong className="text-slate-800">{activeClient.age}</strong>
                </span>
              )}
              {activeClient?.mobile && (
                <span className="text-[11px] text-slate-600 font-mono">
                  {activeClient.mobile}
                </span>
              )}
              {activeClient?.pan && (
                <span className="text-[11px] text-slate-600 font-mono">
                  PAN: {activeClient.pan}
                </span>
              )}
            </div>
            {activeClient?.email && (
              <span className="text-[11px] text-slate-500 truncate max-w-[220px]">
                {activeClient.email}
              </span>
            )}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} noValidate className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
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
                    <div ref={clientFieldRef} className="relative">
                      {value ? (
                        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-blue-200 bg-blue-50/60 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <CheckCircle2 className="size-3.5 text-blue-600 shrink-0" />
                            <span className="font-mono font-bold text-blue-800 truncate">
                              {value}
                            </span>
                            <span className="text-[10px] font-medium text-blue-600/80 whitespace-nowrap">
                              Client Master
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              clearSelectedClientCode();
                              void searchClients("");
                            }}
                            title="Clear and search another Client Code"
                            className="p-0.5 rounded-md text-blue-700/70 hover:text-rose-600 hover:bg-white transition-colors cursor-pointer shrink-0"
                          >
                            <X className="size-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="relative">
                          <Search className="size-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            ref={clientSearchInputRef}
                            type="text"
                            autoComplete="off"
                            spellCheck={false}
                            value={clientSearch}
                            placeholder={col.placeholder || "Search Client Master by code or name"}
                            onClick={(e) => {
                              e.stopPropagation();
                              setShowSuggestions(true);
                              if (clientSuggestions.length === 0 || clientSearch) {
                                void searchClients(clientSearch);
                              }
                            }}
                            onFocus={() => {
                              setShowSuggestions(true);
                              void searchClients(clientSearch);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                e.stopPropagation();
                                if (!showSuggestions) {
                                  setShowSuggestions(true);
                                  void searchClients(clientSearch);
                                } else if (clientSuggestions.length === 1) {
                                  applyClientAutoFetch(clientSuggestions[0]);
                                }
                              } else if (e.key === "Escape") {
                                e.stopPropagation();
                                setShowSuggestions(false);
                              }
                            }}
                            onChange={(e) => {
                              const nextQuery = e.target.value;
                              setClientSearch(nextQuery);
                              setShowSuggestions(true);
                              void searchClients(nextQuery);
                            }}
                            className="w-full pl-8 pr-8 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                          />
                          {searchingClients ? (
                            <Loader2 className="size-3.5 animate-spin text-blue-600 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          ) : clientSearch ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setClientSearch("");
                                setShowSuggestions(true);
                                void searchClients("");
                                clientSearchInputRef.current?.focus();
                              }}
                              aria-label="Clear search"
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              <X className="size-3.5" />
                            </button>
                          ) : null}
                        </div>
                      )}

                      {showSuggestions && !value && (
                        <div className="absolute left-0 right-0 top-full mt-1 z-40 bg-white border border-slate-200 rounded-xl shadow-xl max-h-52 overflow-y-auto divide-y divide-slate-100">
                          {clientSuggestions.length > 0 ? (
                            clientSuggestions.map((c, idx) => (
                              <button
                                key={`${c.clientCode || "client"}-${idx}`}
                                type="button"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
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
                            ))
                          ) : (
                            <div className="px-3 py-3 text-center text-[11.5px] text-slate-500">
                              {searchingClients
                                ? "Searching Client Master..."
                                : "No matching client found in Client Master"}
                            </div>
                          )}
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
                  ) : isAutoSn ? (
                    <div
                      title="System-generated serial number (read-only)"
                      className="w-full px-3 py-2 rounded-xl border bg-amber-50/50 border-amber-200/80 text-xs font-mono font-bold text-slate-800 flex items-center justify-between select-none cursor-not-allowed"
                    >
                      <span>{(isEditing ? value : String(nextSn || value || 1)) || "Auto-generated"}</span>
                      <span className="text-[10px] font-sans font-semibold text-amber-700">
                        System Generated
                      </span>
                    </div>
                  ) : col.type === "number" ? (
                    <input
                      type="number"
                      step="any"
                      value={value}
                      placeholder={col.placeholder || "0"}
                      onChange={(e) => handleFieldChange(col, e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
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

          <div className="pt-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] sm:pb-0 border-t border-slate-200 flex items-center justify-end gap-2 sticky bottom-0 bg-white">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="flex-1 sm:flex-none min-h-[44px] sm:min-h-0 px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <ProgressActionButton
              type="submit"
              loading={saving}
              loadingLabel={isEditing ? "Saving..." : "Saving Entry..."}
              icon={<Check className="size-3.5" />}
              className="flex-1 sm:flex-none min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-xl bg-blue-600 max-md:bg-[#007aff] hover:bg-blue-700 text-white text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-50"
            >
              <span>{isEditing ? "Save Changes" : "Save Entry"}</span>
            </ProgressActionButton>
          </div>
        </form>
      </div>
    </div>
  );
};
