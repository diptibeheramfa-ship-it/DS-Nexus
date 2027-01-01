import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  Search,
  FileSpreadsheet,
  X,
  CheckCircle2,
  Loader2,
  ChevronDown,
  User,
  TrendingUp,
  Briefcase,
  Landmark,
  ShieldCheck,
  Mail,
  IndianRupee,
  Car,
  HeartHandshake,
  HeartPulse,
  type LucideIcon,
} from "lucide-react";

const DTR_SECTION_ICONS: Record<DtrSheetKey, LucideIcon> = {
  mf: TrendingUp,
  psa: Briefcase,
  "ncd-fd": Landmark,
  "scss-rbi": ShieldCheck,
  postal: Mail,
  las: IndianRupee,
  "vehicle-insurance": Car,
  "life-insurance": HeartHandshake,
  "medical-insurance": HeartPulse,
};
import api from "../../api/axios";
import { SlidingTabGroup } from "../../components/ui/MotionPrimitives";
import {
  DTR_SHEET_CONFIGS,
  DTR_SHEET_ORDER,
  type DtrSheetKey,
} from "../../config/dtrSheets";
import {
  DtrEntryModal,
  type DtrClientContext,
} from "../../components/cbi/DtrEntryModal";
import { DtrSheetContent } from "./DtrMasterPage";

const DtrHubPage: React.FC = () => {
  // Active section displayed in the dynamic register list screen below
  const [activeSheet, setActiveSheet] = useState<DtrSheetKey>("mf");
  // Selected section for the modal popup triggered by the Entry Card dropdown
  const [modalSheet, setModalSheet] = useState<DtrSheetKey | null>(null);
  const [dropdownValue, setDropdownValue] = useState<string>("");

  // Client Code Search & Fetched Common Client Fields
  const [clientQuery, setClientQuery] = useState("");
  const [selectedClient, setSelectedClient] = useState<DtrClientContext | null>(null);
  const [clientSuggestions, setClientSuggestions] = useState<DtrClientContext[]>([]);
  const [searchingClients, setSearchingClients] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);

  // Auto-generated next Serial Numbers across all 9 DTR sections
  const [nextSns, setNextSns] = useState<Partial<Record<DtrSheetKey, number>>>({});
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const fetchAllNextSns = useCallback(async () => {
    try {
      const { data } = await api.get<{
        success: boolean;
        nextSns?: Partial<Record<DtrSheetKey, number>>;
      }>("/cbi/dtr/next-sns");
      if (data?.success && data.nextSns) {
        setNextSns(data.nextSns);
      }
    } catch {
      // Quiet fallback; per-sheet endpoint still provides nextSn
    }
  }, []);

  const searchClients = useCallback(async (q: string) => {
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    try {
      setSearchingClients(true);
      const { data } = await api.get<{ success: boolean; clients?: DtrClientContext[] }>(
        "/cbi/dtr/clients",
        {
          params: { q },
          signal: controller.signal,
        }
      );
      if (data?.success && Array.isArray(data.clients)) {
        setClientSuggestions(data.clients);
      }
    } catch {
      // Ignore canceled requests
    } finally {
      if (searchAbortRef.current === controller) {
        setSearchingClients(false);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    const loadInitial = async () => {
      try {
        const [snsRes, clientsRes] = await Promise.all([
          api.get<{ success: boolean; nextSns?: Partial<Record<DtrSheetKey, number>> }>(
            "/cbi/dtr/next-sns",
            { signal: controller.signal }
          ),
          api.get<{ success: boolean; clients?: DtrClientContext[] }>("/cbi/dtr/clients", {
            params: { q: "" },
            signal: controller.signal,
          }),
        ]);
        if (!active) return;
        if (snsRes.data?.success && snsRes.data.nextSns) {
          setNextSns(snsRes.data.nextSns);
        }
        if (clientsRes.data?.success && Array.isArray(clientsRes.data.clients)) {
          setClientSuggestions(clientsRes.data.clients);
        }
      } catch {
        // Ignore canceled or transient initial preload failures
      }
    };

    void loadInitial();
    return () => {
      active = false;
      controller.abort();
      searchAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!showSuggestions) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [showSuggestions]);

  const handleSelectClient = (client: DtrClientContext) => {
    setSelectedClient(client);
    setClientQuery("");
    setShowSuggestions(false);
  };

  const handleClearClient = () => {
    setSelectedClient(null);
    setClientQuery("");
    setShowSuggestions(true);
    window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
  };

  const handleDropdownSelect = (sheetKeyRaw: string) => {
    if (!sheetKeyRaw) return;
    const key = sheetKeyRaw as DtrSheetKey;
    if (!DTR_SHEET_CONFIGS[key]) return;

    setActiveSheet(key);
    setModalSheet(key);
    // Reset dropdown value after opening so re-selecting the same section works cleanly too
    setDropdownValue("");
    void fetchAllNextSns();
  };

  const activeConfig = DTR_SHEET_CONFIGS[activeSheet];
  const modalConfig = modalSheet ? DTR_SHEET_CONFIGS[modalSheet] : null;
  const activeNextSn = nextSns[activeSheet] ?? 1;

  const sectionSwitcherBar = (
    <div className="bg-blue-600 rounded-2xl max-md:rounded-[18px] border border-blue-700/80 shadow-xs overflow-hidden">
      <SlidingTabGroup
        activeKey={activeSheet}
        role="tablist"
        aria-label="DTR Registers"
        pillClassName="bg-white shadow-2xs"
        className="flex items-stretch overflow-x-auto no-scrollbar touch-pan-x snap-x snap-mandatory [&>button+button]:border-l [&>button+button]:border-blue-500/40"
      >
        {DTR_SHEET_ORDER.map((key) => {
          const item = DTR_SHEET_CONFIGS[key];
          const TabIcon = DTR_SECTION_ICONS[key];
          const isActive = key === activeSheet;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-tab-active={isActive ? "true" : "false"}
              onClick={() => setActiveSheet(key)}
              className={`group relative z-10 flex-1 min-w-fit min-h-[44px] snap-start inline-flex items-center justify-center gap-2 px-3.5 py-2.5 md:py-3 text-xs font-semibold transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                isActive
                  ? "text-black font-bold"
                  : "text-white hover:bg-blue-700/70 active:bg-blue-700/80"
              }`}
            >
              <TabIcon
                className={`size-3.5 shrink-0 transition-transform duration-150 group-hover:scale-110 ${
                  isActive ? "text-black" : "text-white/90"
                }`}
              />
              <span>{item.title}</span>
              <span
                className={`absolute inset-x-0 bottom-0 h-0.5 transition-opacity duration-200 ${
                  isActive ? "opacity-100" : "opacity-0"
                }`}
                style={{ backgroundColor: item.accentHex }}
              />
            </button>
          );
        })}
      </SlidingTabGroup>
    </div>
  );

  return (
    <div className="space-y-3.5 md:space-y-4">
      {/* Fixed Common Entry Card (sticky only on md+ so mobile never loses scroll viewport) */}
      <div className="md:sticky md:top-2 z-20 bg-white rounded-2xl max-md:rounded-[18px] border border-slate-200/90 max-md:border-black/[0.08] p-3.5 sm:p-5 shadow-sm space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-xl bg-blue-600 max-md:bg-[#007aff] text-white flex items-center justify-center shrink-0 shadow-2xs">
              <FileSpreadsheet className="size-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[15px] sm:text-lg font-bold text-slate-900 tracking-tight truncate">
                Daily Transaction Register
              </h1>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                Search Client Master and select a DTR section to record an entry.
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] sm:text-xs shrink-0">
            <span className="text-slate-500 font-medium">{activeConfig.title} Next SN:</span>
            <span className="font-mono font-bold text-slate-900">#{activeNextSn}</span>
          </div>
        </div>

        {/* Common Fields Row: Client Code Search + DTR Section Dropdown */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
          {/* 1. Client Code Search */}
          <div ref={searchContainerRef} className="lg:col-span-7 relative">
            <label className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wide mb-1">
              Client Code Search
            </label>
            {selectedClient ? (
              <div className="flex items-center justify-between gap-2 px-3 py-2 min-h-[44px] md:min-h-[38px] rounded-xl border border-blue-200 bg-blue-50/50 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 className="size-4 text-blue-600 shrink-0" />
                  <span className="font-mono font-bold text-blue-800 shrink-0">
                    {selectedClient.clientCode}
                  </span>
                  <span className="font-semibold text-slate-800 truncate">
                    {selectedClient.clientName}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleClearClient}
                  title="Change client"
                  aria-label="Change client"
                  className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-600 hover:bg-white transition-colors cursor-pointer shrink-0"
                >
                  <X className="size-4" />
                </button>
              </div>
            ) : (
              <div className="relative">
                <Search className="size-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  value={clientQuery}
                  placeholder="Search Client Code, Name, PAN or Mobile..."
                  onFocus={() => {
                    setShowSuggestions(true);
                    void searchClients(clientQuery);
                  }}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setClientQuery(nextVal);
                    setShowSuggestions(true);
                    void searchClients(nextVal);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && clientSuggestions.length === 1) {
                      e.preventDefault();
                      handleSelectClient(clientSuggestions[0]);
                    } else if (e.key === "Escape") {
                      setShowSuggestions(false);
                    }
                  }}
                  className="w-full min-h-[44px] md:min-h-[38px] pl-9 pr-10 py-2 rounded-xl border border-slate-200 bg-white text-sm md:text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
                {searchingClients ? (
                  <Loader2 className="size-4 animate-spin text-blue-600 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                ) : clientQuery ? (
                  <button
                    type="button"
                    onClick={() => {
                      setClientQuery("");
                      void searchClients("");
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Clear client search"
                    className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="size-4" />
                  </button>
                ) : null}
              </div>
            )}

            {showSuggestions && !selectedClient && (
              <div className="origin-menu-top absolute left-0 right-0 top-full mt-1.5 z-40 bg-white border border-slate-200 rounded-xl shadow-xl max-h-64 overflow-y-auto overscroll-contain divide-y divide-slate-100">
                {clientSuggestions.length > 0 ? (
                  clientSuggestions.map((client, idx) => (
                    <button
                      key={`${client.clientCode || "client"}-${idx}`}
                      type="button"
                      onClick={() => handleSelectClient(client)}
                      className="w-full min-h-[48px] text-left px-3.5 py-2.5 hover:bg-blue-50/70 active:bg-blue-50 transition-colors cursor-pointer flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-xs text-blue-700">
                            {client.clientCode}
                          </span>
                          <span className="text-xs font-semibold text-slate-900 truncate">
                            {client.clientName}
                          </span>
                        </div>
                        {(client.mobile || client.pan) && (
                          <p className="text-[11px] text-slate-500 mt-0.5 font-mono truncate">
                            {[client.mobile, client.pan].filter(Boolean).join(" • ")}
                          </p>
                        )}
                      </div>
                      {client.rm && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 shrink-0">
                          {client.rm}
                        </span>
                      )}
                    </button>
                  ))
                ) : (
                  <div className="px-3.5 py-4 text-center text-xs text-slate-500">
                    {searchingClients ? "Searching Client Master..." : "No matching client found"}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2. DTR Section Selector Dropdown */}
          <div className="lg:col-span-5">
            <label
              htmlFor="dtr-section-select"
              className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wide mb-1"
            >
              Add Entry In Section
            </label>
            <div className="relative">
              <select
                id="dtr-section-select"
                value={dropdownValue}
                onChange={(e) => handleDropdownSelect(e.target.value)}
                className="w-full min-h-[44px] md:min-h-[38px] appearance-none pl-3.5 pr-9 py-2 rounded-xl border border-slate-200 bg-white text-sm md:text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer"
              >
                <option value="">Select DTR section to add entry...</option>
                {DTR_SHEET_ORDER.map((key) => {
                  const item = DTR_SHEET_CONFIGS[key];
                  const sn = nextSns[key];
                  return (
                    <option key={key} value={key}>
                      {item.title}
                      {sn ? ` (SN #${sn})` : ""}
                    </option>
                  );
                })}
              </select>
              <ChevronDown className="size-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Auto-Fetched Common Client Summary Strip */}
        {selectedClient && (
          <div className="pt-2.5 border-t border-slate-100 max-md:p-2.5 max-md:rounded-xl max-md:bg-slate-50/70 max-md:border max-md:border-slate-100 flex flex-wrap items-center gap-x-4 sm:gap-x-5 gap-y-1.5 text-xs text-slate-600">
            <div className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
              <User className="size-3.5 text-blue-600" />
              <span>{selectedClient.clientName}</span>
            </div>
            {selectedClient.rm && (
              <span>
                RM: <strong className="text-purple-700">{selectedClient.rm}</strong>
              </span>
            )}
            {selectedClient.age !== null && selectedClient.age !== undefined && (
              <span>
                Age: <strong className="text-slate-900 font-mono">{selectedClient.age}</strong>
              </span>
            )}
            {selectedClient.mobile && (
              <span>
                Mobile: <strong className="text-slate-900 font-mono">{selectedClient.mobile}</strong>
              </span>
            )}
            {selectedClient.pan && (
              <span>
                PAN: <strong className="text-slate-900 font-mono">{selectedClient.pan}</strong>
              </span>
            )}
            {selectedClient.email && (
              <span className="truncate max-w-xs">
                Email: <strong className="text-slate-800">{selectedClient.email}</strong>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Dynamic Separate List Screen for Selected Register */}
      <DtrSheetContent
        key={`${activeSheet}-${refreshTrigger}`}
        config={activeConfig}
        refreshTrigger={refreshTrigger}
        prefilledClient={selectedClient}
        sectionBar={sectionSwitcherBar}
        onDataMutated={() => void fetchAllNextSns()}
      />

      {/* Relevant Section Entry Popup triggered by Dropdown */}
      {modalConfig && modalSheet && (
        <DtrEntryModal
          key={`hub-${modalSheet}-${selectedClient?.clientCode || "none"}-${nextSns[modalSheet] || 1}`}
          config={modalConfig}
          initialRecord={null}
          nextSn={nextSns[modalSheet] ?? 1}
          prefilledClient={selectedClient}
          onSaved={() => {
            setRefreshTrigger((n) => n + 1);
            void fetchAllNextSns();
          }}
          onClose={() => setModalSheet(null)}
        />
      )}
    </div>
  );
};

export default DtrHubPage;
