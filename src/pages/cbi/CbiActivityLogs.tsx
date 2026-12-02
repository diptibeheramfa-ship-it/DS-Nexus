import React, { useState, useEffect } from "react";
import {
  ScrollText,
  Search,
  Filter,
  Users,
  ShieldAlert,
  RefreshCw,
  FileSpreadsheet,
  Clock,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Eye,
  X,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Building2,
  Layers,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import * as XLSX from "xlsx";
import toast from "react-hot-toast";
import api from "../../api/axios";
import { useAuth } from "../../../context/useAuth";
import { getApiErrorMessage } from "../../utils/errorUtils";

export interface CbiActivityLogItem {
  _id: string;
  userId?: string;
  employeeId?: string;
  userName: string;
  userEmail?: string;
  userRole: "ADMIN" | "EMPLOYEE" | "SYSTEM";
  section: "CBI" | "EMS";
  category: string;
  action: string;
  description: string;
  metadata?: {
    cbiModule?: string;
    clientId?: string;
    clientCode?: string;
    clientName?: string;
    changesCount?: number;
    changes?: Array<{
      field: string;
      oldValue: unknown;
      newValue: unknown;
    }>;
    [key: string]: unknown;
  };
  ipAddress?: string;
  userAgent?: string;
  status: "SUCCESS" | "WARNING" | "FAILED";
  createdAt: string;
}

export interface UserOption {
  id: string;
  name: string;
}

const MODULE_STYLES: Record<string, { label: string; bg: string; text: string; border: string }> = {
  CLIENT_MASTER: { label: "Client Master", bg: "bg-indigo-50", text: "text-indigo-700", border: "border-indigo-200" },
  CBI_CLIENT_MASTER: { label: "Client Master", bg: "bg-indigo-50", text: "text-indigo-700", border: "border-indigo-200" },
  ONBOARDING: { label: "Client Onboard", bg: "bg-emerald-50", text: "text-emerald-700", border: "border-emerald-200" },
  CBI_ONBOARDING: { label: "Client Onboard", bg: "bg-emerald-50", text: "text-emerald-700", border: "border-emerald-200" },
  PORTFOLIO_REVIEW: { label: "Portfolio Review", bg: "bg-cyan-50", text: "text-cyan-700", border: "border-cyan-200" },
  CBI_PORTFOLIO_REVIEW: { label: "Portfolio Review", bg: "bg-cyan-50", text: "text-cyan-700", border: "border-cyan-200" },
  AUTHORIZATION: { label: "Authorizations", bg: "bg-purple-50", text: "text-purple-700", border: "border-purple-200" },
  CBI_AUTHORIZATION: { label: "Authorizations", bg: "bg-purple-50", text: "text-purple-700", border: "border-purple-200" },
  NAVIGATION: { label: "Portal Clicks", bg: "bg-blue-50", text: "text-blue-700", border: "border-blue-200" },
  CBI_NAVIGATION: { label: "Portal Clicks", bg: "bg-blue-50", text: "text-blue-700", border: "border-blue-200" },
  CBI_AUTH: { label: "CBI Auth", bg: "bg-rose-50", text: "text-rose-700", border: "border-rose-200" },
  GENERAL: { label: "General", bg: "bg-slate-50", text: "text-slate-700", border: "border-slate-200" },
  CBI: { label: "CBI Section", bg: "bg-amber-50", text: "text-amber-700", border: "border-amber-200" },
};

const formatTimestamp = (dateStr: string) => {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return { date: "-", time: "", relative: "" };

  const day = d.getDate();
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const month = months[d.getMonth()];
  const year = d.getFullYear();

  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, "0");
  const seconds = String(d.getSeconds()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  const timeFormatted = `${String(hours).padStart(2, "0")}:${minutes}:${seconds} ${ampm}`;

  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  let relative = "Just now";
  if (diffMins >= 1 && diffMins < 60) relative = `${diffMins}m ago`;
  else if (diffHours >= 1 && diffHours < 24) relative = `${diffHours}h ago`;
  else if (diffDays === 1) relative = "Yesterday";
  else if (diffDays > 1) relative = `${diffDays}d ago`;

  return {
    date: `${day}-${month}-${year}`,
    time: timeFormatted,
    relative,
  };
};

const CbiActivityLogs: React.FC = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";

  // Data states
  const [logs, setLogs] = useState<CbiActivityLogItem[]>([]);
  const [usersList, setUsersList] = useState<UserOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Stats
  const [stats, setStats] = useState({
    todayCount: 0,
    totalCount: 0,
    activeUsersToday: 0,
    clientMasterEdits: 0,
  });

  // Filter states
  const [selectedUser, setSelectedUser] = useState("ALL");
  const [selectedModule, setSelectedModule] = useState("ALL");
  const [selectedAction, setSelectedAction] = useState("ALL");
  const [selectedStatus, setSelectedStatus] = useState("ALL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);

  // Inspection Modal
  const [selectedLogForDetail, setSelectedLogForDetail] = useState<CbiActivityLogItem | null>(null);

  // Fetch Stats (for manual refresh)
  const fetchStats = async () => {
    try {
      const res = await api.get("/cbi/activity-logs/stats");
      if (res.data?.success) {
        setStats(res.data.data);
      }
    } catch (err) {
      console.error("Failed to fetch CBI activity stats:", err);
    }
  };

  // Fetch Activity Logs
  const fetchLogs = async (showToast = false) => {
    try {
      if (showToast) setRefreshing(true);
      else setLoading(true);

      const params: Record<string, string | number> = {
        page,
        limit,
      };

      if (selectedUser && selectedUser !== "ALL") params.userId = selectedUser;
      if (selectedModule && selectedModule !== "ALL") params.module = selectedModule;
      if (selectedAction && selectedAction !== "ALL") params.action = selectedAction;
      if (selectedStatus && selectedStatus !== "ALL") params.status = selectedStatus;
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;
      if (searchTerm.trim()) params.search = searchTerm.trim();

      const res = await api.get("/cbi/activity-logs", { params });
      if (res.data?.success) {
        setLogs(res.data.data || []);
        setTotalCount(res.data.total || 0);
        setTotalPages(res.data.totalPages || 1);
        if (showToast) toast.success("CBI Activity logs refreshed.");
      }
    } catch (err: unknown) {
      console.error("Failed to fetch CBI activity logs:", err);
      toast.error(getApiErrorMessage(err, "Failed to load CBI activity logs."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    (async () => {
      try {
        const [usersRes, statsRes] = await Promise.all([
          api.get("/cbi/activity-logs/users"),
          api.get("/cbi/activity-logs/stats"),
        ]);
        if (!cancelled) {
          if (usersRes.data?.success) {
            setUsersList(usersRes.data.data || []);
          }
          if (statsRes.data?.success) {
            setStats(statsRes.data.data);
          }
        }
      } catch (err) {
        if (!cancelled) {
          console.error("Failed to fetch CBI activity metadata:", err);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    (async () => {
      try {
        const params: Record<string, string | number> = {
          page,
          limit,
        };
        if (selectedUser && selectedUser !== "ALL") params.userId = selectedUser;
        if (selectedModule && selectedModule !== "ALL") params.module = selectedModule;
        if (selectedAction && selectedAction !== "ALL") params.action = selectedAction;
        if (selectedStatus && selectedStatus !== "ALL") params.status = selectedStatus;
        if (startDate) params.startDate = startDate;
        if (endDate) params.endDate = endDate;
        if (searchTerm.trim()) params.search = searchTerm.trim();

        const res = await api.get("/cbi/activity-logs", { params });
        if (!cancelled && res.data?.success) {
          setLogs(res.data.data || []);
          setTotalCount(res.data.total || 0);
          setTotalPages(res.data.totalPages || 1);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          console.error("Failed to fetch CBI activity logs:", err);
          toast.error(getApiErrorMessage(err, "Failed to load CBI activity logs."));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAdmin, page, limit, selectedUser, selectedModule, selectedAction, selectedStatus, startDate, endDate, searchTerm]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchLogs();
  };

  const applyDatePreset = (preset: "TODAY" | "YESTERDAY" | "LAST_7" | "THIS_MONTH" | "ALL") => {
    const today = new Date();
    const todayStr = today.toISOString().split("T")[0];

    setPage(1);

    if (preset === "TODAY") {
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (preset === "YESTERDAY") {
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      const yStr = yesterday.toISOString().split("T")[0];
      setStartDate(yStr);
      setEndDate(yStr);
    } else if (preset === "LAST_7") {
      const past7 = new Date(today);
      past7.setDate(past7.getDate() - 7);
      setStartDate(past7.toISOString().split("T")[0]);
      setEndDate(todayStr);
    } else if (preset === "THIS_MONTH") {
      const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
      setStartDate(firstDay.toISOString().split("T")[0]);
      setEndDate(todayStr);
    } else {
      setStartDate("");
      setEndDate("");
    }
  };

  const resetAllFilters = () => {
    setSelectedUser("ALL");
    setSelectedModule("ALL");
    setSelectedAction("ALL");
    setSelectedStatus("ALL");
    setStartDate("");
    setEndDate("");
    setSearchTerm("");
    setPage(1);
  };

  // Export to Excel
  const handleExportLogs = async () => {
    try {
      toast.loading("Exporting CBI activity logs...", { id: "export-cbi-logs" });

      const params: Record<string, string | number> = {
        limit: "all",
      };
      if (selectedUser && selectedUser !== "ALL") params.userId = selectedUser;
      if (selectedModule && selectedModule !== "ALL") params.module = selectedModule;
      if (selectedAction && selectedAction !== "ALL") params.action = selectedAction;
      if (selectedStatus && selectedStatus !== "ALL") params.status = selectedStatus;
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;
      if (searchTerm.trim()) params.search = searchTerm.trim();

      const res = await api.get("/cbi/activity-logs", { params });
      const rawLogs: CbiActivityLogItem[] = res.data?.data || [];

      if (rawLogs.length === 0) {
        toast.dismiss("export-cbi-logs");
        toast.error("No activity logs found for the applied filters.");
        return;
      }

      const rows = rawLogs.map((log, idx) => {
        const timeObj = formatTimestamp(log.createdAt);
        const moduleStyle = MODULE_STYLES[log.metadata?.cbiModule || log.category] || MODULE_STYLES.CBI;

        // Summarize changes if present
        let fieldChangesStr = "-";
        if (Array.isArray(log.metadata?.changes) && log.metadata.changes.length > 0) {
          fieldChangesStr = log.metadata.changes
            .map((c) => `${c.field}: "${c.oldValue || "(none)"}" ➜ "${c.newValue || "(empty)"}"`)
            .join(" | ");
        }

        return {
          "Sl. No": idx + 1,
          "Date": timeObj.date,
          "Time (IST)": timeObj.time,
          "Stakeholder": log.userName,
          "Role": log.userRole,
          "CBI Module": moduleStyle.label,
          "Action": log.action,
          "Description": log.description,
          "Field Changes (Diff)": fieldChangesStr,
          "IP Address": log.ipAddress || "-",
          "Status": log.status,
        };
      });

      const worksheet = XLSX.utils.json_to_sheet(rows);
      worksheet["!cols"] = [
        { wch: 8 },
        { wch: 14 },
        { wch: 15 },
        { wch: 24 },
        { wch: 12 },
        { wch: 18 },
        { wch: 22 },
        { wch: 45 },
        { wch: 55 },
        { wch: 16 },
        { wch: 12 },
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "CBI Audit Trail");

      XLSX.writeFile(
        workbook,
        `DS_Nexus_CBI_Activity_Logs_${new Date().toISOString().slice(0, 10)}.xlsx`
      );

      toast.dismiss("export-cbi-logs");
      toast.success(`Successfully exported ${rawLogs.length} CBI activity logs.`);
    } catch (err: unknown) {
      console.error("Export error:", err);
      toast.dismiss("export-cbi-logs");
      toast.error("Failed to export CBI activity logs.");
    }
  };

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-6">
        <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mb-4 border border-rose-200">
          <ShieldAlert className="size-8" />
        </div>
        <h2 className="text-xl font-bold text-slate-800 mb-2">Restricted Access</h2>
        <p className="text-sm text-slate-500 max-w-md">
          CBI Activity surveillance and audit trails are exclusively accessible to Administrators.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6 max-w-full overflow-hidden">
      {/* Top Header Card */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs text-center sm:text-left">
        <div className="flex flex-col items-center sm:items-start min-w-0">
          {/* Mobile: inline single-line centered logo + heading */}
          <div className="flex sm:hidden flex-row items-center justify-center gap-2 max-w-full">
            <div className="w-8 h-8 rounded-xl bg-linear-to-br from-indigo-600 to-indigo-800 text-white flex items-center justify-center shadow-md shadow-indigo-600/20 shrink-0">
              <ScrollText className="size-4" />
            </div>
            <h1 className="text-[15px] font-bold text-slate-900 tracking-tight truncate">
              CBI Audit Trail & Activity Logs
            </h1>
          </div>
          <p className="sm:hidden text-xs text-slate-500 mt-0.5 line-clamp-2">
            Surveillance & micro-transaction logs across Client Master, Onboarding, Portfolio Reviews, and Authorizations
          </p>

          {/* Desktop/Laptop: original layout */}
          <div className="hidden sm:flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-linear-to-br from-indigo-600 to-indigo-800 text-white flex items-center justify-center shadow-md shadow-indigo-600/20 shrink-0">
              <ScrollText className="size-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                  CBI Audit Trail & Activity Logs
                </h1>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-100 text-indigo-700 border border-indigo-200">
                  CBI Portal
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Surveillance & micro-transaction logs across Client Master, Onboarding, Portfolio Reviews, and Authorizations
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-center sm:justify-end gap-2 w-full sm:w-auto shrink-0">
          <button
            onClick={handleExportLogs}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold border border-slate-300 transition-all cursor-pointer shadow-xs"
            title="Export filtered logs to Excel"
          >
            <FileSpreadsheet className="size-4 text-emerald-600 shrink-0" />
            <span className="whitespace-nowrap">Export to Excel</span>
          </button>

          <button
            onClick={() => {
              fetchStats();
              fetchLogs(true);
            }}
            disabled={refreshing || loading}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm shadow-indigo-600/30 transition-all cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`size-3.5 shrink-0 ${refreshing ? "animate-spin" : ""}`} />
            <span className="whitespace-nowrap">Refresh</span>
          </button>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Today's Activities */}
        <div className="bg-white p-3.5 sm:p-4.5 rounded-2xl border border-slate-200 shadow-xs relative overflow-hidden flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 truncate">
              Today's Activities
            </span>
            <span className="flex h-2.5 w-2.5 relative shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              {stats.todayCount}
            </span>
            <span className="text-[10px] sm:text-[11px] font-medium text-emerald-600 truncate">Events today</span>
          </div>
        </div>

        {/* Total Activities */}
        <div className="bg-white p-3.5 sm:p-4.5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 truncate">
              Total CBI Events
            </span>
            <Layers className="size-4 text-indigo-500 shrink-0" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              {stats.totalCount}
            </span>
            <span className="text-[10px] sm:text-[11px] font-medium text-slate-400 truncate">All-time</span>
          </div>
        </div>

        {/* Active Stakeholders Today */}
        <div className="bg-white p-3.5 sm:p-4.5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 truncate">
              Active Stakeholders
            </span>
            <Users className="size-4 text-cyan-500 shrink-0" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              {stats.activeUsersToday}
            </span>
            <span className="text-[10px] sm:text-[11px] font-medium text-cyan-600 truncate">Active today</span>
          </div>
        </div>

        {/* Client Master Edits */}
        <div className="bg-white p-3.5 sm:p-4.5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 truncate">
              Client Master Edits
            </span>
            <Building2 className="size-4 text-purple-500 shrink-0" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              {stats.clientMasterEdits}
            </span>
            <span className="text-[10px] sm:text-[11px] font-medium text-purple-600 truncate">Field changes</span>
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white p-4 sm:p-4.5 rounded-2xl border border-slate-200 shadow-xs space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Filter className="size-4 text-slate-400 shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Filter Surveillance
            </span>
          </div>

          {/* Quick Date Presets (Horizontally scrollable on mobile) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none w-full sm:w-auto">
            <button
              onClick={() => applyDatePreset("TODAY")}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                startDate === new Date().toISOString().split("T")[0] &&
                endDate === new Date().toISOString().split("T")[0]
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              Today
            </button>
            <button
              onClick={() => applyDatePreset("YESTERDAY")}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 text-slate-600 hover:bg-slate-200 whitespace-nowrap transition-colors cursor-pointer shrink-0"
            >
              Yesterday
            </button>
            <button
              onClick={() => applyDatePreset("LAST_7")}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 text-slate-600 hover:bg-slate-200 whitespace-nowrap transition-colors cursor-pointer shrink-0"
            >
              Last 7 Days
            </button>
            <button
              onClick={() => applyDatePreset("THIS_MONTH")}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 text-slate-600 hover:bg-slate-200 whitespace-nowrap transition-colors cursor-pointer shrink-0"
            >
              This Month
            </button>
            <button
              onClick={() => applyDatePreset("ALL")}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                !startDate && !endDate
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              All Time
            </button>
            <button
              onClick={resetAllFilters}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 whitespace-nowrap transition-colors cursor-pointer shrink-0 ml-auto sm:ml-1"
            >
              Reset Filters
            </button>
          </div>
        </div>

        {/* Inputs Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
          {/* Stakeholder Dropdown */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Stakeholder
            </label>
            <select
              value={selectedUser}
              onChange={(e) => {
                setSelectedUser(e.target.value);
                setPage(1);
              }}
              className="w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="ALL">All Stakeholders</option>
              {usersList.map((u) => (
                <option key={u.id} value={u.name}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>

          {/* Module Dropdown */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              CBI Module
            </label>
            <select
              value={selectedModule}
              onChange={(e) => {
                setSelectedModule(e.target.value);
                setPage(1);
              }}
              className="w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="ALL">All Modules</option>
              <option value="CLIENT_MASTER">Client Master</option>
              <option value="ONBOARDING">Client Onboard</option>
              <option value="PORTFOLIO_REVIEW">Portfolio Review</option>
              <option value="AUTHORIZATION">Roles Authorization</option>
              <option value="NAVIGATION">Portal Clicks</option>
            </select>
          </div>

          {/* Action Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Action
            </label>
            <select
              value={selectedAction}
              onChange={(e) => {
                setSelectedAction(e.target.value);
                setPage(1);
              }}
              className="w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="ALL">All Actions</option>
              <option value="UPDATE_CLIENT">UPDATE_CLIENT (Field Edits)</option>
              <option value="CREATE_CLIENT">CREATE_CLIENT</option>
              <option value="DELETE_CLIENT">DELETE_CLIENT</option>
              <option value="BULK_IMPORT_CLIENTS">BULK_IMPORT_CLIENTS</option>
              <option value="EXPORT_EXCEL">EXPORT_EXCEL</option>
              <option value="VIEW_DOSSIER">VIEW_DOSSIER</option>
              <option value="OPEN_BULK_UPLOAD">OPEN_BULK_UPLOAD</option>
              <option value="CLIENT_ONBOARDED">CLIENT_ONBOARDED</option>
              <option value="UPDATE_ONBOARDED_CLIENT">UPDATE_ONBOARDED_CLIENT</option>
              <option value="INTIMATE_CLIENT">INTIMATE_CLIENT</option>
              <option value="RESOLVE_REVIEW">RESOLVE_REVIEW</option>
              <option value="UPDATE_PERMISSIONS">UPDATE_PERMISSIONS</option>
            </select>
          </div>

          {/* Status Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Status
            </label>
            <select
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value);
                setPage(1);
              }}
              className="w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="ALL">All Statuses</option>
              <option value="SUCCESS">SUCCESS</option>
              <option value="WARNING">WARNING</option>
              <option value="FAILED">FAILED</option>
            </select>
          </div>

          {/* Start Date */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              From Date
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              className="w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          {/* End Date */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              To Date
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
        </div>

        {/* Search Bar */}
        <form onSubmit={handleSearchSubmit} className="relative flex items-center">
          <Search className="size-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search description, stakeholder name, action, or client code..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-22 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
          <button
            type="submit"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer shadow-xs"
          >
            Search
          </button>
        </form>
      </div>

      {/* Activity Logs Container */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {/* DESKTOP & TABLET VIEW: Full Tabular Layout (Hidden on Mobile) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[900px]">
            <thead>
              <tr className="bg-slate-50/75 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-3.5 w-12 text-center">#</th>
                <th className="py-3 px-3.5 w-44">Timestamp</th>
                <th className="py-3 px-3.5 w-44">Stakeholder</th>
                <th className="py-3 px-3.5 w-36">CBI Module</th>
                <th className="py-3 px-3.5 w-36">Action</th>
                <th className="py-3 px-3.5">Activity Description & Micro-Changes</th>
                <th className="py-3 px-3.5 w-24 text-center">Status</th>
                <th className="py-3 px-3.5 w-20 text-center">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <Loader2 className="size-6 animate-spin mx-auto mb-2 text-indigo-600" />
                    <span>Loading surveillance activity logs...</span>
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <ScrollText className="size-8 mx-auto mb-2 text-slate-300" />
                    <p className="font-semibold text-slate-600">No CBI activities found</p>
                    <p className="text-xs text-slate-400 mt-1">Try relaxing filters or search terms.</p>
                  </td>
                </tr>
              ) : (
                logs.map((log, idx) => {
                  const timeObj = formatTimestamp(log.createdAt);
                  const moduleKey = log.metadata?.cbiModule || log.category;
                  const moduleStyle = MODULE_STYLES[moduleKey] || MODULE_STYLES.CBI;
                  const hasChanges = Array.isArray(log.metadata?.changes) && log.metadata.changes.length > 0;

                  return (
                    <tr
                      key={log._id}
                      className="hover:bg-slate-50/80 transition-colors group cursor-pointer"
                      onClick={() => setSelectedLogForDetail(log)}
                    >
                      {/* Row index */}
                      <td className="py-3 px-3.5 text-center font-mono text-slate-400 text-[11px]">
                        {(page - 1) * limit + idx + 1}
                      </td>

                      {/* Timestamp */}
                      <td className="py-3 px-3.5">
                        <div className="font-semibold text-slate-800">{timeObj.date}</div>
                        <div className="text-[11px] text-slate-500 font-mono flex items-center gap-1.5 mt-0.5">
                          <Clock className="size-3 text-slate-400" />
                          <span>{timeObj.time}</span>
                          <span className="text-indigo-600 font-medium">({timeObj.relative})</span>
                        </div>
                      </td>

                      {/* Stakeholder */}
                      <td className="py-3 px-3.5">
                        <div className="font-bold text-slate-800 tracking-tight">
                          {log.userName}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span
                            className={`inline-block px-1.5 py-0.2 rounded text-[10px] font-black uppercase tracking-wider ${
                              log.userRole === "ADMIN"
                                ? "bg-rose-50 text-rose-700 border border-rose-200"
                                : "bg-slate-100 text-slate-600 border border-slate-200"
                            }`}
                          >
                            {log.userRole}
                          </span>
                          {log.ipAddress && (
                            <span className="text-[10px] font-mono text-slate-400 truncate max-w-[90px]" title={log.ipAddress}>
                              {log.ipAddress}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Module */}
                      <td className="py-3 px-3.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${moduleStyle.bg} ${moduleStyle.text} ${moduleStyle.border}`}
                        >
                          {moduleStyle.label}
                        </span>
                      </td>

                      {/* Action */}
                      <td className="py-3 px-3.5">
                        <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                          {log.action}
                        </span>
                      </td>

                      {/* Description & Change Diff */}
                      <td className="py-3 px-3.5">
                        <p className="text-slate-800 font-medium text-xs leading-relaxed">
                          {log.description}
                        </p>
                        {hasChanges && (
                          <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                              <span>{log.metadata?.changes?.length} Field(s) Altered</span>
                            </span>
                            {log.metadata?.changes?.slice(0, 3).map((c, cIdx) => (
                              <span
                                key={cIdx}
                                className="text-[10px] font-mono text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded"
                              >
                                {c.field}
                              </span>
                            ))}
                            {(log.metadata?.changes?.length || 0) > 3 && (
                              <span className="text-[10px] text-slate-400 font-semibold">
                                +{(log.metadata?.changes?.length || 0) - 3} more
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3 px-3.5 text-center">
                        {log.status === "SUCCESS" && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                            <CheckCircle2 className="size-3" />
                            <span>OK</span>
                          </span>
                        )}
                        {log.status === "WARNING" && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                            <AlertTriangle className="size-3" />
                            <span>WARN</span>
                          </span>
                        )}
                        {log.status === "FAILED" && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                            <XCircle className="size-3" />
                            <span>FAIL</span>
                          </span>
                        )}
                      </td>

                      {/* Inspect button */}
                      <td className="py-3 px-3.5 text-center" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => setSelectedLogForDetail(log)}
                          className="p-1.5 rounded-lg hover:bg-indigo-50 text-slate-400 hover:text-indigo-600 transition-colors cursor-pointer"
                          title="Inspect changes & full metadata"
                        >
                          <Eye className="size-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* MOBILE VIEW: Card-Based Responsive Stream (Visible only on mobile < md) */}
        <div className="block md:hidden divide-y divide-slate-100">
          {loading ? (
            <div className="py-12 text-center text-slate-400">
              <Loader2 className="size-6 animate-spin mx-auto mb-2 text-indigo-600" />
              <span>Loading surveillance logs...</span>
            </div>
          ) : logs.length === 0 ? (
            <div className="py-12 text-center text-slate-400 p-4">
              <ScrollText className="size-8 mx-auto mb-2 text-slate-300" />
              <p className="font-semibold text-slate-600">No CBI activities found</p>
              <p className="text-xs text-slate-400 mt-1">Try relaxing filters or search terms.</p>
            </div>
          ) : (
            logs.map((log) => {
              const timeObj = formatTimestamp(log.createdAt);
              const moduleKey = log.metadata?.cbiModule || log.category;
              const moduleStyle = MODULE_STYLES[moduleKey] || MODULE_STYLES.CBI;
              const hasChanges = Array.isArray(log.metadata?.changes) && log.metadata.changes.length > 0;

              return (
                <div
                  key={log._id}
                  onClick={() => setSelectedLogForDetail(log)}
                  className="p-4 hover:bg-slate-50 transition-colors cursor-pointer space-y-2.5"
                >
                  {/* Top row: Timestamp + Status */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 font-mono">
                      <Clock className="size-3.5 text-slate-400" />
                      <span>{timeObj.date}</span>
                      <span>{timeObj.time}</span>
                    </div>

                    {log.status === "SUCCESS" && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                        <CheckCircle2 className="size-2.5" />
                        <span>OK</span>
                      </span>
                    )}
                    {log.status === "WARNING" && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                        <AlertTriangle className="size-2.5" />
                        <span>WARN</span>
                      </span>
                    )}
                    {log.status === "FAILED" && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                        <XCircle className="size-2.5" />
                        <span>FAIL</span>
                      </span>
                    )}
                  </div>

                  {/* Second row: Stakeholder + Module Badge */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 text-sm">{log.userName}</span>
                      <span
                        className={`px-1.5 py-0.2 rounded text-[10px] font-black uppercase tracking-wider ${
                          log.userRole === "ADMIN"
                            ? "bg-rose-50 text-rose-700 border border-rose-200"
                            : "bg-slate-100 text-slate-600 border border-slate-200"
                        }`}
                      >
                        {log.userRole}
                      </span>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${moduleStyle.bg} ${moduleStyle.text} ${moduleStyle.border}`}
                    >
                      {moduleStyle.label}
                    </span>
                  </div>

                  {/* Third row: Action Tag */}
                  <div>
                    <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 inline-block">
                      {log.action}
                    </span>
                  </div>

                  {/* Fourth row: Description */}
                  <p className="text-xs text-slate-800 font-medium leading-relaxed">
                    {log.description}
                  </p>

                  {/* Micro changes pill & Inspect link */}
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                    <div>
                      {hasChanges ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                          <Sparkles className="size-2.5" />
                          <span>{log.metadata?.changes?.length} Field(s) Altered</span>
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400 font-mono">
                          {timeObj.relative}
                        </span>
                      )}
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedLogForDetail(log);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 p-1"
                    >
                      <span>Inspect Details</span>
                      <ArrowRight className="size-3" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3.5 sm:p-4 bg-slate-50/75 border-t border-slate-200 text-xs text-slate-500 font-medium">
          {/* Left item: Showing X to Y of Z total entries */}
          <div className="w-full sm:w-auto text-center sm:text-left text-slate-600">
            {totalCount === 0 ? (
              <span>
                Showing <strong className="text-slate-800">0</strong> of{" "}
                <strong className="text-slate-800">0</strong> total entries
              </span>
            ) : (
              <span>
                Showing{" "}
                <strong className="text-slate-800">{(page - 1) * limit + 1}</strong> to{" "}
                <strong className="text-slate-800">{Math.min(page * limit, totalCount)}</strong> of{" "}
                <strong className="text-slate-800">{totalCount}</strong> total entries
              </span>
            )}
          </div>

          {/* Right item: Rows per page selector + Page navigation buttons */}
          <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200/60">
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-slate-400 text-xs">Rows:</span>
              <select
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                className="bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-700 hover:border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 cursor-pointer shadow-xs"
              >
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
                <option value={100}>100 / page</option>
              </select>
            </div>

            <div className="h-4 w-px bg-slate-200 hidden sm:block shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer text-slate-700 shadow-xs"
                title="Previous page"
              >
                <ChevronLeft className="size-3.5" />
              </button>

              <span className="px-1.5 text-xs font-bold text-slate-700 whitespace-nowrap">
                Page {page} of {totalPages}
              </span>

              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer text-slate-700 shadow-xs"
                title="Next page"
              >
                <ChevronRight className="size-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Detailed Inspection & Diff Modal (Fully Mobile Responsive) */}
      {selectedLogForDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-4 sm:p-5 border-b border-slate-200 bg-slate-50 shrink-0">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold shrink-0">
                  <Eye className="size-4 sm:size-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                    Activity Inspection & Change Diff
                  </h3>
                  <p className="text-[11px] text-slate-500 font-mono truncate">
                    ID: {selectedLogForDetail._id}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedLogForDetail(null)}
                className="p-1.5 rounded-xl hover:bg-slate-200 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer shrink-0 ml-2"
              >
                <X className="size-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">
              {/* Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                <div className="bg-slate-50 p-2.5 sm:p-3 rounded-xl border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Stakeholder</span>
                  <p className="font-bold text-slate-900 mt-0.5 truncate">{selectedLogForDetail.userName}</p>
                  <span className="text-[10px] text-slate-500">{selectedLogForDetail.userRole}</span>
                </div>

                <div className="bg-slate-50 p-2.5 sm:p-3 rounded-xl border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">CBI Module</span>
                  <p className="font-bold text-indigo-700 mt-0.5 truncate">
                    {MODULE_STYLES[selectedLogForDetail.metadata?.cbiModule || selectedLogForDetail.category]?.label || "CBI"}
                  </p>
                  <span className="text-[10px] text-slate-500 font-mono truncate block">{selectedLogForDetail.action}</span>
                </div>

                <div className="bg-slate-50 p-2.5 sm:p-3 rounded-xl border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Date & Time</span>
                  <p className="font-bold text-slate-900 mt-0.5">
                    {formatTimestamp(selectedLogForDetail.createdAt).date}
                  </p>
                  <span className="text-[10px] text-slate-500 font-mono">
                    {formatTimestamp(selectedLogForDetail.createdAt).time}
                  </span>
                </div>

                <div className="bg-slate-50 p-2.5 sm:p-3 rounded-xl border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">IP & Status</span>
                  <p className="font-bold text-slate-900 mt-0.5 font-mono truncate">
                    {selectedLogForDetail.ipAddress || "Localhost"}
                  </p>
                  <span className="text-[10px] text-emerald-600 font-bold">{selectedLogForDetail.status}</span>
                </div>
              </div>

              {/* Narrative Description */}
              <div className="p-3 sm:p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                  Narrative Audit Log
                </span>
                <p className="text-slate-800 font-medium text-xs leading-relaxed">
                  {selectedLogForDetail.description}
                </p>
              </div>

              {/* Field-by-Field Diff Comparison (if changes array exists) */}
              {Array.isArray(selectedLogForDetail.metadata?.changes) && selectedLogForDetail.metadata.changes.length > 0 ? (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                      Micro-Transaction Field Changes ({selectedLogForDetail.metadata.changes.length})
                    </span>
                    <span className="text-[11px] text-indigo-600 font-medium hidden sm:inline">Before ➜ After Comparison</span>
                  </div>
                  <div className="border border-slate-200 rounded-xl overflow-x-auto">
                    <table className="w-full text-left text-xs min-w-[450px]">
                      <thead>
                        <tr className="bg-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-600 border-b border-slate-200">
                          <th className="py-2.5 px-3 w-1/3">Field Name</th>
                          <th className="py-2.5 px-3 w-1/3 text-rose-700">Previous Value</th>
                          <th className="py-2.5 px-3 w-1/3 text-emerald-700">Updated Value</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedLogForDetail.metadata.changes.map((change, cIdx) => (
                          <tr key={cIdx} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 font-semibold text-slate-800 font-mono text-[11px]">
                              {change.field}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-rose-600 bg-rose-50/40 text-[11px] break-all">
                              {change.oldValue ? String(change.oldValue) : <em className="text-slate-400 font-sans">(empty / unassigned)</em>}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-emerald-700 bg-emerald-50/40 font-bold text-[11px] break-all">
                              {change.newValue ? String(change.newValue) : <em className="text-slate-400 font-sans">(cleared)</em>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}

              {/* Technical Metadata JSON */}
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                  Raw Audit Payload
                </span>
                <pre className="p-3 bg-slate-900 text-slate-100 rounded-xl font-mono text-[11px] overflow-x-auto max-h-44 leading-relaxed">
                  {JSON.stringify(selectedLogForDetail.metadata || {}, null, 2)}
                </pre>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-3 sm:p-4 bg-slate-50 border-t border-slate-200 flex justify-end shrink-0">
              <button
                onClick={() => setSelectedLogForDetail(null)}
                className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold transition-all cursor-pointer text-center"
              >
                Close Inspection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CbiActivityLogs;
