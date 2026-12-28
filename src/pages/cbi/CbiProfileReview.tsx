import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Search,
  FileSpreadsheet,
  FileText,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  X,
  Send,
  UserCheck,
  ChevronLeft,
  ChevronRight,
  Check,
  User,
  CalendarDays,
  MessageSquare,
  Mail,
  Database,
  ShieldCheck,
  Trash2,
  AlertTriangle,
} from "lucide-react";
import * as XLSX from "xlsx";
import api from "../../api/axios";
import toast from "react-hot-toast";
import { getCurrentFiscalYear } from "../../utils/cbiFormatters";
import logo from "../../assets/favicon.png";
import { generatePortfolioReviewPdf } from "../../utils/portfolioReviewPdfGenerator";
import { useCbiPermissions } from "../../hooks/useCbiPermissions";
import { getApiErrorMessage } from "../../utils/errorUtils";

export interface TimelineItem {
  _id?: string;
  type: "intimation" | "meeting" | "note" | "status_change" | "resolution";
  title: string;
  description: string;
  timestamp: string;
  actor: string;
  status: string;
}

export interface PortfolioReviewItem {
  _id: string;
  clientId?: string;
  onboardingId?: string;
  clientName: string;
  ucc?: string;
  clientCode?: string;
  pan?: string;
  mobile?: string;
  email?: string;
  modeOfHolding?: string;
  jointApplicants?: string;
  nominee?: string;
  address?: string;
  occupation?: string;
  annualIncome?: string;
  onboardingStatus?: string;
  fiscalYear?: string;
  reviewDate?: string;
  reviewedBy?: string;
  portfolioObservation?: string;
  recommendedAction?: string;
  whatsappIntimation1?: string;
  whatsappIntimation2?: string;
  emailIntimation1?: string;
  emailIntimation2?: string;
  lastReviewDate?: string;
  nextReviewDate?: string;
  intimation: string;
  resolutionDate?: string;
  resolutionTime?: string;
  assignedPerson: string;
  status: "Pending" | "In Progress" | "Completed" | "Deferred";
  notes?: string;
  timeline: TimelineItem[];
  isOverdue?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

const parseReviewDate = (dateStr?: string | Date | null): Date | null => {
  if (!dateStr) return null;
  if (dateStr instanceof Date) return isNaN(dateStr.getTime()) ? null : dateStr;
  const str = String(dateStr).trim();
  if (!str || str === "-" || str === "DD/MM/YYYY" || str.toLowerCase() === "invalid date") return null;

  // DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10) - 1;
    const year = parseInt(dmyMatch[3], 10);
    const d = new Date(year, month, day);
    if (!isNaN(d.getTime())) return d;
  }

  // '11th Sept, 2026' or '10th Jul, 2026' or '15th November 2026'
  const verbalMatch = str.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+),?\s+(\d{4})$/);
  if (verbalMatch) {
    const day = parseInt(verbalMatch[1], 10);
    const monthName = verbalMatch[2].toLowerCase();
    const year = parseInt(verbalMatch[3], 10);
    const months: Record<string, number> = {
      jan: 0, january: 0,
      feb: 1, february: 1,
      mar: 2, march: 2,
      apr: 3, april: 3,
      may: 4,
      jun: 5, june: 5,
      jul: 6, july: 6,
      aug: 7, august: 7,
      sep: 8, sept: 8, september: 8,
      oct: 9, october: 9,
      nov: 10, november: 10,
      dec: 11, december: 11,
    };
    if (monthName in months) {
      const d = new Date(year, months[monthName], day);
      if (!isNaN(d.getTime())) return d;
    }
  }

  const parsed = new Date(str);
  return isNaN(parsed.getTime()) ? null : parsed;
};

const formatDmy = (d: Date): string => {
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
};

const add12Months = (d: Date): Date => {
  const next = new Date(d);
  next.setFullYear(next.getFullYear() + 1);
  return next;
};

const isReviewOverdue = (review?: PortfolioReviewItem | null, now = new Date()): boolean => {
  if (!review) return false;
  if (String(review.status || "").toLowerCase() === "completed") return false;
  const date = parseReviewDate(review.reviewDate);
  if (!date) return false;
  return date < now;
};

const applyRolloverIfNeeded = (review: PortfolioReviewItem, now = new Date()): boolean => {
  let changed = false;
  const nextDate = parseReviewDate(review.nextReviewDate);
  const isCompleted = String(review.status || "").toLowerCase() === "completed";

  if (isCompleted) {
    if (review.resolutionDate) {
      const resDate = parseReviewDate(review.resolutionDate);
      if (resDate) {
        const formattedRes = formatDmy(resDate);
        if (review.reviewDate !== formattedRes) {
          review.lastReviewDate = review.reviewDate || review.lastReviewDate;
          review.reviewDate = formattedRes;
          changed = true;
        }
      }
    } else if (nextDate && nextDate < now) {
      review.lastReviewDate = review.reviewDate || review.lastReviewDate;
      review.reviewDate = formatDmy(nextDate);
      changed = true;
    }
    const curReviewDate = parseReviewDate(review.reviewDate) || parseReviewDate(review.resolutionDate) || now;
    const computedNext = add12Months(curReviewDate);
    const expectedNextStr = formatDmy(computedNext);
    if (review.nextReviewDate !== expectedNextStr) {
      review.nextReviewDate = expectedNextStr;
      changed = true;
    }
  } else if (nextDate && nextDate < now) {
    review.lastReviewDate = review.reviewDate || review.lastReviewDate;
    review.reviewDate = formatDmy(nextDate);
    review.nextReviewDate = formatDmy(add12Months(nextDate));
    changed = true;
  }

  return changed;
};

const STATUS_COLORS: Record<string, { bg: string; text: string; border: string; dot: string }> = {
  Pending: {
    bg: "bg-amber-50",
    text: "text-amber-700",
    border: "border-amber-200",
    dot: "bg-amber-500",
  },
  "In Progress": {
    bg: "bg-blue-50",
    text: "text-blue-700",
    border: "border-blue-200",
    dot: "bg-blue-500",
  },
  Completed: {
    bg: "bg-emerald-50",
    text: "text-emerald-700",
    border: "border-emerald-200",
    dot: "bg-emerald-500",
  },
  Deferred: {
    bg: "bg-purple-50",
    text: "text-purple-700",
    border: "border-purple-200",
    dot: "bg-purple-500",
  },
};

const INTIMATION_COLORS: Record<string, string> = {
  "1st Time": "bg-sky-50 text-sky-700 border-sky-200",
  "2nd Time": "bg-indigo-50 text-indigo-700 border-indigo-200",
  "3rd Time": "bg-amber-50 text-amber-700 border-amber-200",
  "3rd Time (Final)": "bg-rose-50 text-rose-700 border-rose-200",
  None: "bg-slate-50 text-slate-500 border-slate-200",
};

const formatIST = (isoString?: string): string => {
  if (!isoString) return "-";
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return isoString;
    return (
      d.toLocaleString("en-IN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
        timeZone: "Asia/Kolkata",
      }) + " IST"
    );
  } catch {
    return isoString;
  }
};

const CbiProfileReview: React.FC = () => {
  const { isAdmin, portfolioReview } = useCbiPermissions();
  const canEdit = isAdmin || portfolioReview.canEdit;
  const canDelete = isAdmin || portfolioReview.canDelete;
  const [searchParams] = useSearchParams();

  const [reviews, setReviews] = useState<PortfolioReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    total: 0,
    overdue: 0,
    pending: 0,
    inProgress: 0,
    completed: 0,
    deferred: 0,
  });

  // Search & Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [assignedFilter, setAssignedFilter] = useState("ALL");
  const [intimationFilter, setIntimationFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState("ALL");

  // Pagination
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  // Assigned Persons (loaded dynamically from API)
  const [assignedPersons, setAssignedPersons] = useState<string[]>([]);

  // Drawer state
  const [selectedReview, setSelectedReview] = useState<PortfolioReviewItem | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerFormData, setDrawerFormData] = useState<Partial<PortfolioReviewItem>>({});
  const [savingDrawer, setSavingDrawer] = useState(false);
  const [newTimelineText, setNewTimelineText] = useState("");

  // Fetch reviews from API (auto-synchronized directly with Client Master)
  const fetchReviews = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/cbi/reviews", { params: { all: "true" } });
      if (res.data?.success) {
        const fetchedReviews: PortfolioReviewItem[] = (res.data.data || []).map((r: PortfolioReviewItem) => {
          applyRolloverIfNeeded(r);
          return {
            ...r,
            isOverdue: isReviewOverdue(r),
          };
        });
        setReviews(fetchedReviews);
        const overdueCount =
          res.data.stats?.overdue ??
          fetchedReviews.filter((r) => isReviewOverdue(r)).length;
        if (res.data.stats) {
          setStats({
            ...res.data.stats,
            overdue: overdueCount,
          });
        }
      }
    } catch (err: unknown) {
      console.error("Failed to fetch reviews:", err);
      toast.error("Failed to load portfolio reviews");
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch assigned persons & load portfolio reviews
  useEffect(() => {
    void Promise.resolve().then(() => fetchReviews());

    api.get("/cbi/reviews/assigned-persons")
      .then((res) => {
        if (res.data?.success && Array.isArray(res.data.data)) {
          setAssignedPersons(res.data.data);
        }
      })
      .catch(() => {});
  }, [fetchReviews]);

  // Open Drawer and initialize edit form
  const handleOpenDrawer = useCallback((review: PortfolioReviewItem) => {
    setSelectedReview(review);
    let nextDateInput: string;
    const parsedNext = parseReviewDate(review.nextReviewDate);
    if (parsedNext) {
      const y = parsedNext.getFullYear();
      const m = String(parsedNext.getMonth() + 1).padStart(2, "0");
      const d = String(parsedNext.getDate()).padStart(2, "0");
      nextDateInput = `${y}-${m}-${d}`;
    } else {
      nextDateInput = review.nextReviewDate || "";
    }

    setDrawerFormData({
      clientId: review.clientId,
      onboardingId: review.onboardingId,
      clientName: review.clientName,
      ucc: review.ucc || review.clientCode || "",
      clientCode: review.clientCode || review.ucc || "",
      pan: review.pan || "",
      mobile: review.mobile || "",
      email: review.email || "",
      modeOfHolding: review.modeOfHolding || "SINGLE",
      jointApplicants: review.jointApplicants || "",
      nominee: review.nominee || "",
      address: review.address || "",
      occupation: review.occupation || "",
      annualIncome: review.annualIncome || "",
      onboardingStatus: review.onboardingStatus || "Onboarded",
      fiscalYear: review.fiscalYear || getCurrentFiscalYear(),
      reviewDate: review.reviewDate || "",
      reviewedBy: review.reviewedBy || (review.assignedPerson ? `${review.assignedPerson} & Team` : ""),
      portfolioObservation: review.portfolioObservation || "",
      recommendedAction: review.recommendedAction || "",
      whatsappIntimation1: review.whatsappIntimation1 || "",
      whatsappIntimation2: review.whatsappIntimation2 || "",
      emailIntimation1: review.emailIntimation1 || "",
      emailIntimation2: review.emailIntimation2 || "",
      lastReviewDate: review.lastReviewDate || "",
      nextReviewDate: nextDateInput,
      intimation: review.intimation || "",
      resolutionDate: review.resolutionDate || "",
      resolutionTime: review.resolutionTime || "",
      assignedPerson: review.assignedPerson || "",
      status: review.status || "Pending",
      notes: review.notes || "",
    });
    setNewTimelineText("");
    setDrawerOpen(true);
  }, []);

  const handleCloseDrawer = () => {
    setDrawerOpen(false);
    setSelectedReview(null);
  };

  // Listen for ?clientId= or ?onboardId= in URL (Auto-open review drawer for requested client)
  useEffect(() => {
    const paramClientId = searchParams.get("clientId");
    const paramOnboardId = searchParams.get("onboardId");
    if (!paramClientId && !paramOnboardId) return;

    if (reviews.length > 0) {
      const match = reviews.find(
        (r) =>
          (paramClientId && (r.clientId === paramClientId || r._id === paramClientId)) ||
          (paramOnboardId && r.onboardingId === paramOnboardId)
      );
      if (match) {
        void Promise.resolve().then(() => handleOpenDrawer(match));
      }
    }
  }, [searchParams, reviews, handleOpenDrawer]);

  // Save drawer edits (ADMIN or AUTHORIZED STAFF)
  const handleSaveDrawer = async () => {
    if (!canEdit || !selectedReview) return;
    try {
      setSavingDrawer(true);
      const payload = { ...drawerFormData };
      // Normalize nextReviewDate if YYYY-MM-DD from datepicker to DD-MM-YYYY
      if (payload.nextReviewDate && payload.nextReviewDate.includes("-")) {
        const parts = payload.nextReviewDate.split("-");
        if (parts[0].length === 4) {
          payload.nextReviewDate = `${parts[2]}-${parts[1]}-${parts[0]}`;
        }
      }

      const res = await api.put(`/cbi/reviews/${selectedReview._id}`, payload);
      if (res.data?.success) {
        toast.success("Portfolio review updated successfully");
        const updated = res.data.data;
        setSelectedReview(updated);
        setReviews((prev) => prev.map((r) => (r._id === updated._id ? updated : r)));
        fetchReviews();
      }
    } catch (err: unknown) {
      console.error("Save review error:", err);
      toast.error(getApiErrorMessage(err, "Failed to update review"));
    } finally {
      setSavingDrawer(false);
    }
  };

  // Delete review action (ADMIN or AUTHORIZED STAFF)
  const handleDeleteReview = async () => {
    if (!canDelete || !selectedReview) return;
    if (
      !window.confirm(
        `Are you sure you want to permanently delete the portfolio review for "${selectedReview.clientName}"? This action cannot be undone.`
      )
    ) {
      return;
    }

    try {
      setSavingDrawer(true);
      const res = await api.delete(`/cbi/reviews/${selectedReview._id}`);
      if (res.data?.success) {
        toast.success(`Portfolio review for "${selectedReview.clientName}" permanently deleted`);
        handleCloseDrawer();
        fetchReviews();
      }
    } catch (err: unknown) {
      console.error("Delete review error:", err);
      toast.error(getApiErrorMessage(err, "Failed to delete review"));
    } finally {
      setSavingDrawer(false);
    }
  };

  // Intimate Client action (ADMIN or AUTHORIZED STAFF)
  const handleIntimateClient = async () => {
    if (!canEdit || !selectedReview) return;
    try {
      const res = await api.post(`/cbi/reviews/${selectedReview._id}/intimate`);
      if (res.data?.success) {
        const updated = res.data.data;
        toast.success(`Communication record updated (${updated.intimation})`);
        setSelectedReview(updated);
        setDrawerFormData((prev) => ({
          ...prev,
          intimation: updated.intimation,
          status: updated.status,
          whatsappIntimation1: updated.whatsappIntimation1,
          whatsappIntimation2: updated.whatsappIntimation2,
          emailIntimation1: updated.emailIntimation1,
          emailIntimation2: updated.emailIntimation2,
        }));
        setReviews((prev) => prev.map((r) => (r._id === updated._id ? updated : r)));
        fetchReviews();
      }
    } catch {
      toast.error("Failed to send intimation");
    }
  };

  // Mark Resolved action (ADMIN or AUTHORIZED STAFF)
  const handleMarkResolved = async () => {
    if (!canEdit || !selectedReview) return;
    try {
      const res = await api.post(`/cbi/reviews/${selectedReview._id}/resolve`);
      if (res.data?.success) {
        const updated = res.data.data;
        toast.success("Portfolio review marked as Resolved & Completed. Next review scheduled for 12 months ahead.");
        setSelectedReview(updated);
        setDrawerFormData((prev) => ({
          ...prev,
          status: "Completed",
          resolutionDate: updated.resolutionDate,
          resolutionTime: updated.resolutionTime,
          reviewDate: updated.reviewDate,
          nextReviewDate: updated.nextReviewDate,
        }));
        setReviews((prev) => prev.map((r) => (r._id === updated._id ? updated : r)));
        fetchReviews();
      }
    } catch {
      toast.error("Failed to resolve review");
    }
  };

  // Add custom Timeline Note
  const handleAddTimelineNote = async () => {
    if (!selectedReview || !newTimelineText.trim()) return;
    try {
      const res = await api.post(`/cbi/reviews/${selectedReview._id}/timeline`, {
        title: "Advisor Note Added",
        description: newTimelineText.trim(),
        type: "note",
      });
      if (res.data?.success) {
        toast.success("Timeline entry added");
        const updated = res.data.data;
        setSelectedReview(updated);
        setReviews((prev) => prev.map((r) => (r._id === updated._id ? updated : r)));
        setNewTimelineText("");
      }
    } catch {
      toast.error("Failed to add note");
    }
  };

  // Filtered and chronologically sequenced reviews
  const filteredReviews = useMemo(() => {
    const now = new Date();

    const filtered = reviews.filter((r) => {
      // Multi-word token search across merged Client Master & Portfolio Review fields
      if (search.trim()) {
        const tokens = search.toLowerCase().trim().split(/\s+/).filter(Boolean);
        const haystack = [
          r.clientName,
          r.clientCode,
          r.ucc,
          r.pan,
          r.mobile,
          r.email,
          r.assignedPerson,
          r.reviewedBy,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!tokens.every((tok) => haystack.includes(tok))) {
          return false;
        }
      }

      // Status (including OVERDUE)
      if (statusFilter !== "ALL") {
        if (statusFilter === "OVERDUE") {
          if (!isReviewOverdue(r, now)) return false;
        } else if (r.status !== statusFilter) {
          return false;
        }
      }

      // Assigned
      if (assignedFilter !== "ALL" && r.assignedPerson !== assignedFilter) {
        return false;
      }

      // Intimation
      if (intimationFilter !== "ALL" && r.intimation !== intimationFilter) {
        return false;
      }

      // Next Review Date / Overdue filter
      if (dateFilter !== "ALL") {
        if (dateFilter === "overdue") {
          if (!isReviewOverdue(r, now)) return false;
        } else if (dateFilter === "30days") {
          const due = parseReviewDate(r.nextReviewDate);
          if (!due) return false;
          const in30 = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
          if (due < now || due > in30) return false;
        }
      }

      return true;
    });

    // Sequence sorting:
    // 1. Overdue/late reviews shown at the top, ordered with recent review date upward
    // 2. Followed by current & upcoming reviews (Nov first, then Dec, then Jan in ascending order)
    return [...filtered].sort((a, b) => {
      const isOverdueA = isReviewOverdue(a, now);
      const isOverdueB = isReviewOverdue(b, now);

      // Overdue items show at top
      if (isOverdueA && !isOverdueB) return -1;
      if (!isOverdueA && isOverdueB) return 1;

      const dateA = parseReviewDate(a.reviewDate) || new Date(0);
      const dateB = parseReviewDate(b.reviewDate) || new Date(0);

      // If both are overdue: most recent review date upward (closest to today)
      if (isOverdueA && isOverdueB) {
        return dateB.getTime() - dateA.getTime();
      }

      // Both are current/upcoming/completed: ascending chronological order (Nov first, then Dec, then Jan...)
      return dateA.getTime() - dateB.getTime();
    });
  }, [reviews, search, statusFilter, assignedFilter, intimationFilter, dateFilter]);

  // Export to Excel
  const handleExportExcel = () => {
    if (filteredReviews.length === 0) {
      toast.error("No portfolio reviews available to export");
      return;
    }

    const exportRows = filteredReviews.map((r, idx) => ({
      SN: idx + 1,
      "Client Name": r.clientName,
      "UCC / C.Code": r.ucc || r.clientCode || "-",
      "PAN No.": r.pan || "-",
      "Mobile No.": r.mobile || "-",
      "Email Address": r.email || "-",
      "Fiscal Year": r.fiscalYear || getCurrentFiscalYear(),
      "Review Date": r.reviewDate || r.lastReviewDate || "-",
      "Reviewed By": r.reviewedBy || (r.assignedPerson ? `${r.assignedPerson} & Team` : "-"),
      "Next Review Date": r.nextReviewDate || "-",
      "Client Intimation": r.intimation || "-",
      "WhatsApp 1st Intimation": r.whatsappIntimation1 || "-",
      "WhatsApp 2nd Intimation": r.whatsappIntimation2 || "-",
      "Email 1st Intimation": r.emailIntimation1 || "-",
      "Email 2nd Intimation": r.emailIntimation2 || "-",
      "Portfolio Observation": r.portfolioObservation || "-",
      "Recommended Action": r.recommendedAction || "-",
      "Resolution Date": r.resolutionDate || "-",
      "Resolution Time": r.resolutionTime || "-",
      "Assigned Person": r.assignedPerson || "-",
      "Review Status": r.status,
      "Internal Notes": r.notes || "-",
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Portfolio Reviews");

    const dateStr = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(workbook, `CBI_Portfolio_Reviews_${dateStr}.xlsx`);
    toast.success("Excel report downloaded successfully!");
  };

  // Directly generate and download PDF using vector jsPDF (only when review is Completed)
  const handleDownloadPdf = (review: Partial<PortfolioReviewItem>) => {
    if (!review || !review.clientName) {
      toast.error("Invalid client review details for PDF export.");
      return;
    }
    if (String(review?.status || "").toLowerCase() !== "completed") {
      toast.error("PDF download is only enabled once review status is Completed.");
      return;
    }
    try {
      generatePortfolioReviewPdf({ ...review, clientName: review.clientName });
      toast.success(`Portfolio Review PDF for ${review.clientName} downloaded!`);
    } catch (err) {
      console.error("PDF download error:", err);
      toast.error("Failed to download PDF. Please try again.");
    }
  };

  // Paginated reviews
  const totalPages = Math.ceil(filteredReviews.length / rowsPerPage) || 1;
  const paginatedReviews = useMemo(() => {
    const start = (page - 1) * rowsPerPage;
    return filteredReviews.slice(start, start + rowsPerPage);
  }, [filteredReviews, page, rowsPerPage]);

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner / Header */}
      <div className="relative overflow-hidden rounded-xl bg-white border border-slate-900/8 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4 sm:p-6">
        <div className="relative z-10 flex flex-row items-center justify-between gap-2.5 md:gap-6 text-left">
          <div className="space-y-0.5 md:space-y-1.5 flex flex-col items-start min-w-0 flex-1">
            <h1 className="text-[17px] sm:text-2xl md:text-[28px] font-semibold text-slate-900 tracking-[-0.02em] truncate max-w-full">
              Portfolio Review
            </h1>
            <p className="text-[11px] md:text-sm text-slate-500 truncate max-w-full">
              <span className="md:hidden">Reviews, intimations &amp; resolutions</span>
              <span className="hidden md:inline">Client portfolio reviews, intimations &amp; resolutions</span>
            </p>
          </div>

          <div className="flex items-center justify-end gap-1.5 md:gap-2.5 shrink-0">
            <button
              onClick={() => fetchReviews()}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 p-2 md:px-3.5 md:py-2.5 max-md:min-h-[38px] max-md:min-w-[38px] rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-xs font-semibold text-slate-700 transition-all cursor-pointer shadow-xs whitespace-nowrap"
              title="Refresh Records"
            >
              <RefreshCw className={`size-4 md:size-3.5 ${loading ? "animate-spin text-indigo-600" : "text-slate-500"}`} />
              <span className="hidden md:inline">Refresh</span>
            </button>

            <button
              onClick={handleExportExcel}
              className="inline-flex items-center justify-center gap-1.5 md:gap-2 px-2.5 py-2 md:px-3.5 md:py-2.5 max-md:min-h-[38px] rounded-xl bg-white hover:bg-emerald-50/60 border border-slate-300 hover:border-emerald-300 text-xs font-semibold text-slate-700 hover:text-emerald-700 transition-all cursor-pointer shadow-xs whitespace-nowrap"
              title="Export Table to Excel"
            >
              <FileSpreadsheet className="size-3.5 text-emerald-600 shrink-0" />
              <span className="md:hidden">Export</span>
              <span className="hidden md:inline">Export Excel</span>
            </button>
          </div>
        </div>

        {/* Metric KPI Cards Strip (Including RED Overdue Highlighted Card) */}
        <div className="relative z-10 mt-6 pt-5 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
          {/* Total Reviews Card */}
          <div
            onClick={() => {
              setStatusFilter("ALL");
              setPage(1);
            }}
            className="bg-slate-50/80 hover:bg-slate-100/70 border border-slate-200/70 p-3.5 rounded-xl flex items-center gap-3 transition-all cursor-pointer"
            title="Click to view all reviews"
          >
            <div className="p-2.5 rounded-lg bg-indigo-100/70 text-indigo-600 shrink-0">
              <UserCheck className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">Total Reviews</p>
              <p className="text-lg font-bold text-slate-900">{stats.total}</p>
            </div>
          </div>

          {/* Overdue Card (Highlighted in RED) */}
          <div
            onClick={() => {
              setStatusFilter(statusFilter === "OVERDUE" ? "ALL" : "OVERDUE");
              setPage(1);
            }}
            className={`border p-3.5 rounded-xl flex items-center gap-3 transition-all cursor-pointer ${
              statusFilter === "OVERDUE"
                ? "bg-rose-100 border-rose-300 ring-2 ring-rose-400"
                : "bg-rose-50/80 hover:bg-rose-100/70 border-rose-200/80"
            }`}
            title="Click to filter Overdue reviews"
          >
            <div className="p-2.5 rounded-lg bg-rose-100 text-rose-700 shrink-0 relative">
              <Clock className="size-4" />
            </div>
            <div>
              <p className="text-xs font-medium text-rose-600 flex items-center gap-1.5">
                <span>Overdue</span>
                {stats.overdue > 0 && <span className="text-[10px] bg-rose-200 text-rose-800 px-1.5 py-0.5 rounded font-medium">Late</span>}
              </p>
              <p className="text-lg font-semibold text-rose-700 font-mono tabular-nums">{stats.overdue}</p>
            </div>
          </div>

          {/* Pending Card */}
          <div
            onClick={() => {
              setStatusFilter(statusFilter === "Pending" ? "ALL" : "Pending");
              setPage(1);
            }}
            className="bg-slate-50/80 hover:bg-slate-100/70 border border-slate-200/70 p-3.5 rounded-xl flex items-center gap-3 transition-all cursor-pointer"
            title="Click to filter Pending reviews"
          >
            <div className="p-2.5 rounded-lg bg-amber-100/70 text-amber-600 shrink-0">
              <Clock className="size-4" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Pending</p>
              <p className="text-lg font-bold text-amber-600">{stats.pending}</p>
            </div>
          </div>

          {/* In Progress Card */}
          <div
            onClick={() => {
              setStatusFilter(statusFilter === "In Progress" ? "ALL" : "In Progress");
              setPage(1);
            }}
            className="bg-slate-50/80 hover:bg-slate-100/70 border border-slate-200/70 p-3.5 rounded-xl flex items-center gap-3 transition-all cursor-pointer"
            title="Click to filter In Progress reviews"
          >
            <div className="p-2.5 rounded-lg bg-blue-100/70 text-blue-600 shrink-0">
              <RefreshCw className="size-4" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">In Progress</p>
              <p className="text-lg font-bold text-blue-600">{stats.inProgress}</p>
            </div>
          </div>

          {/* Completed Card */}
          <div
            onClick={() => {
              setStatusFilter(statusFilter === "Completed" ? "ALL" : "Completed");
              setPage(1);
            }}
            className="bg-slate-50/80 hover:bg-slate-100/70 border border-slate-200/70 p-3.5 rounded-xl flex items-center gap-3 transition-all cursor-pointer"
            title="Click to filter Completed reviews"
          >
            <div className="p-2.5 rounded-lg bg-emerald-100/70 text-emerald-600 shrink-0">
              <CheckCircle2 className="size-4" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Completed</p>
              <p className="text-lg font-bold text-emerald-600">{stats.completed}</p>
            </div>
          </div>

          {/* Deferred Card */}
          <div
            onClick={() => {
              setStatusFilter(statusFilter === "Deferred" ? "ALL" : "Deferred");
              setPage(1);
            }}
            className="bg-slate-50/80 hover:bg-slate-100/70 border border-slate-200/70 p-3.5 rounded-xl flex items-center gap-3 transition-all cursor-pointer"
            title="Click to filter Deferred reviews"
          >
            <div className="p-2.5 rounded-lg bg-purple-100/70 text-purple-600 shrink-0">
              <AlertCircle className="size-4" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Deferred</p>
              <p className="text-lg font-bold text-purple-600">{stats.deferred}</p>
            </div>
          </div>
        </div>

        {/* Overdue Red Alert Banner at top (Prominently displayed when overdue reviews exist) */}
        {stats.overdue > 0 && (
          <div className="relative z-10 mt-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-2.5 shadow-2xs">
            <div className="flex items-start sm:items-center gap-2.5">
              <div className="p-1.5 rounded-lg bg-rose-100 text-rose-600 shrink-0 mt-0.5 sm:mt-0">
                <AlertTriangle className="size-4 text-rose-600" />
              </div>
              <div className="text-xs leading-relaxed sm:leading-normal">
                <span className="font-bold">Attention: {stats.overdue} Portfolio Review(s) Overdue & Pending!</span>{" "}
                <span className="text-rose-700">The scheduled review date has passed without completion. Please initiate intimation and client rebalancing.</span>
              </div>
            </div>
            <button
              onClick={() => {
                setStatusFilter(statusFilter === "OVERDUE" ? "ALL" : "OVERDUE");
                setPage(1);
              }}
              className="w-full sm:w-auto max-md:min-h-[42px] px-3 py-2 sm:py-1.5 rounded-xl sm:rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors cursor-pointer shrink-0 shadow-xs text-center"
            >
              {statusFilter === "OVERDUE" ? "Show All Reviews" : "Filter Overdue Reviews"}
            </button>
          </div>
        )}
      </div>

      {/* Main Table Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        {/* Filter Controls Row */}
        <div className="p-4 sm:p-5 border-b border-slate-100 bg-slate-50/40 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          {/* Search Box */}
          <div className="relative flex-1 min-w-0 sm:min-w-[260px] max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by Client Name, C.Code, PAN, Mobile..."
              className="w-full !pl-10 pr-9 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
            />
            {search && (
              <button
                onClick={() => {
                  setSearch("");
                  setPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {/* Filter Dropdowns */}
          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5">
            {/* Status Filter */}
            <div className="flex items-center justify-between sm:justify-start gap-1.5 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 shadow-2xs">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Status:</span>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
              >
                <option value="ALL">All Status</option>
                <option value="OVERDUE">Overdue (Late)</option>
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
                <option value="Deferred">Deferred</option>
              </select>
            </div>

            {/* Assigned Person Filter */}
            <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 shadow-2xs">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Assigned:</span>
              <select
                value={assignedFilter}
                onChange={(e) => {
                  setAssignedFilter(e.target.value);
                  setPage(1);
                }}
                className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
              >
                <option value="ALL">All Persons</option>
                {assignedPersons.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            {/* Intimation Filter */}
            <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 shadow-2xs">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Intimation:</span>
              <select
                value={intimationFilter}
                onChange={(e) => {
                  setIntimationFilter(e.target.value);
                  setPage(1);
                }}
                className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
              >
                <option value="ALL">All Intimations</option>
                <option value="1st Time">1st Time</option>
                <option value="2nd Time">2nd Time</option>
                <option value="3rd Time">3rd Time</option>
                <option value="None">None</option>
              </select>
            </div>

            {/* Next Review Date Filter */}
            <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 shadow-2xs">
              <CalendarDays className="size-3.5 text-slate-400" />
              <select
                value={dateFilter}
                onChange={(e) => {
                  setDateFilter(e.target.value);
                  setPage(1);
                }}
                className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
              >
                <option value="ALL">Next Review Date</option>
                <option value="30days">Due in 30 Days</option>
                <option value="overdue">Overdue</option>
              </select>
            </div>
          </div>
        </div>

        {/* Table Content */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">
                <th className="py-3 px-3.5 text-center w-12">#</th>
                <th className="py-3 px-3.5">Client Name</th>
                <th className="py-3 px-3.5">UCC / C.Code</th>
                <th className="py-3 px-3.5">PAN No.</th>
                <th className="py-3 px-3.5">Mobile No.</th>
                <th className="py-3 px-3.5">Review Date</th>
                <th className="py-3 px-3.5">Next Review</th>
                <th className="py-3 px-3.5">Intimation</th>
                <th className="py-3 px-3.5">Resolution Date/Time</th>
                <th className="py-3 px-3.5">Reviewed By / RM</th>
                <th className="py-3 px-3.5 text-center">Status</th>
                <th className="py-3 px-3.5 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={12} className="py-16 text-center text-slate-400">
                    <RefreshCw className="size-6 animate-spin mx-auto mb-2 text-indigo-600" />
                    <span>Loading portfolio review records...</span>
                  </td>
                </tr>
              ) : paginatedReviews.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-16 text-center text-slate-400">
                    <UserCheck className="size-8 mx-auto mb-2 text-slate-300" />
                    <p className="font-semibold text-slate-600">No portfolio reviews found</p>
                    <p className="text-xs text-slate-400 mt-1">
                      Clients added in Client Master will automatically reflect here.
                    </p>
                  </td>
                </tr>
              ) : (
                paginatedReviews.map((r, idx) => {
                  const overdue = isReviewOverdue(r);
                  const statusStyle = STATUS_COLORS[r.status] || STATUS_COLORS.Pending;
                  const intimationStyle =
                    INTIMATION_COLORS[r.intimation] || "bg-slate-50 text-slate-600 border-slate-200";

                  return (
                    <tr
                      key={r._id}
                      className={`transition-colors group ${
                        overdue
                          ? "bg-rose-50/25 hover:bg-rose-50/50"
                          : "hover:bg-indigo-50/30"
                      }`}
                    >
                      {/* # SN */}
                      <td className="py-3.5 px-3.5 text-center font-mono text-slate-400">
                        {(page - 1) * rowsPerPage + idx + 1}
                      </td>

                      {/* Client Name */}
                      <td className="py-3.5 px-3.5">
                        <div
                          onClick={() => handleOpenDrawer(r)}
                          className="font-bold text-slate-900 group-hover:text-indigo-600 transition-colors cursor-pointer flex items-center gap-1.5"
                        >
                          <span>{r.clientName}</span>
                          {r.clientId && (
                            <span
                              title="Linked to Client Master (Single Source of Truth)"
                              className="size-1.5 rounded-full bg-emerald-500 shrink-0"
                            />
                          )}
                        </div>
                        {r.email && (
                          <div className="text-[11px] text-slate-400 truncate max-w-[180px]">
                            {r.email}
                          </div>
                        )}
                      </td>

                      {/* UCC / C.Code */}
                      <td className="py-3.5 px-3.5 font-mono">
                        <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold border border-slate-200">
                          {r.ucc || r.clientCode || "-"}
                        </span>
                      </td>

                      {/* PAN No */}
                      <td className="py-3.5 px-3.5 font-mono text-slate-600 font-medium">
                        {r.pan || "-"}
                      </td>

                      {/* Mobile No */}
                      <td className="py-3.5 px-3.5 text-slate-600">
                        {r.mobile ? <span>{r.mobile}</span> : "-"}
                      </td>

                      {/* Review Date (Highlighted in RED when Overdue) */}
                      <td className="py-3.5 px-3.5 whitespace-nowrap font-medium">
                        {overdue ? (
                          <div className="flex items-center gap-1.5 text-rose-600 font-bold">
                            <Clock className="size-3.5 text-rose-500 shrink-0" />
                            <span>{r.reviewDate || r.lastReviewDate || "-"}</span>
                            <span className="text-[10px] font-black uppercase px-1.5 py-0.2 rounded bg-rose-100 text-rose-700 border border-rose-200">
                              Late
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-700">{r.reviewDate || r.lastReviewDate || "-"}</span>
                        )}
                      </td>

                      {/* Next Review Date */}
                      <td className="py-3.5 px-3.5 whitespace-nowrap font-medium text-slate-800">
                        {r.nextReviewDate || "-"}
                      </td>

                      {/* Client Intimation */}
                      <td className="py-3.5 px-3.5 whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${intimationStyle}`}
                        >
                          {r.intimation || "1st Time"}
                        </span>
                      </td>

                      {/* Resolution Date / Time */}
                      <td className="py-3.5 px-3.5 whitespace-nowrap text-slate-600">
                        {r.resolutionDate ? (
                          <div className="space-y-0.5">
                            <span className="font-medium text-slate-800">{r.resolutionDate}</span>
                            {r.resolutionTime && (
                              <div className="text-[11px] text-slate-400">{r.resolutionTime}</div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>

                      {/* Assigned Person / RM */}
                      <td className="py-3.5 px-3.5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold">
                          <span className="size-2 rounded-full bg-indigo-500" />
                          <span>{r.assignedPerson || "—"}</span>
                        </span>
                      </td>

                      {/* Review Status (Highlighted in RED when Overdue) */}
                      <td className="py-3.5 px-3.5 text-center whitespace-nowrap">
                        {overdue ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border bg-rose-50 text-rose-700 border-rose-200">
                            <span className="size-1.5 rounded-full bg-rose-500" />
                            <span>Overdue</span>
                          </span>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${statusStyle.bg} ${statusStyle.text} ${statusStyle.border}`}
                          >
                            <span className={`size-1.5 rounded-full ${statusStyle.dot}`} />
                            <span>{r.status}</span>
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-3.5 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {/* Export to PDF button: Enabled only when status is Completed */}
                          {(() => {
                            const isCompleted = String(r.status || "").toLowerCase() === "completed";
                            return (
                              <button
                                onClick={() => handleDownloadPdf(r)}
                                disabled={!isCompleted}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold text-[11px] transition-all ${
                                  isCompleted
                                    ? "bg-red-600 hover:bg-red-700 text-white shadow-sm shadow-red-600/30 cursor-pointer"
                                    : "bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed shadow-none"
                                }`}
                                title={
                                  isCompleted
                                    ? `Download Portfolio Review PDF for ${r.clientName}`
                                    : "PDF download is disabled until review status is Completed"
                                }
                              >
                                <FileText className={`size-3.5 ${isCompleted ? "text-white" : "text-slate-400"}`} />
                                <span>PDF</span>
                              </button>
                            );
                          })()}

                          {/* View / Edit Button */}
                          <button
                            onClick={() => handleOpenDrawer(r)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-600 transition-colors cursor-pointer"
                            title={canEdit ? "View / Edit Review Details" : "View Review Details"}
                          >
                            <UserCheck className="size-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* MOBILE VIEW: Card-Based Responsive Stream (Visible on Mobile < md) */}
        <div className="block md:hidden divide-y divide-slate-100">
          {loading ? (
            <div className="py-14 text-center text-slate-400">
              <RefreshCw className="size-6 animate-spin mx-auto mb-2 text-indigo-600" />
              <span>Loading portfolio review records...</span>
            </div>
          ) : paginatedReviews.length === 0 ? (
            <div className="py-14 text-center text-slate-400 p-4">
              <UserCheck className="size-8 mx-auto mb-2 text-slate-300" />
              <p className="font-semibold text-slate-700">No review records found</p>
              <p className="text-xs text-slate-400 mt-1">Try adjusting search or status filters.</p>
            </div>
          ) : (
            paginatedReviews.map((r, idx) => {
              const overdue = isReviewOverdue(r);
              const isCompleted = String(r.status || "").toLowerCase() === "completed";
              const statusStyle = STATUS_COLORS[r.status] || STATUS_COLORS.Pending;

              return (
                <div
                  key={r._id}
                  onClick={() => handleOpenDrawer(r)}
                  className="p-4 hover:bg-slate-50 transition-colors cursor-pointer space-y-3"
                >
                  {/* Top Line: Name, UCC, Status */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-[10px] text-slate-400 font-bold block">
                        #{(page - 1) * rowsPerPage + idx + 1}
                      </span>
                      <h4 className="text-sm font-bold text-slate-900 truncate">
                        {r.clientName}
                      </h4>
                      <span className="font-mono text-[11px] font-bold text-slate-600">
                        {r.ucc || r.clientCode || "—"}
                      </span>
                    </div>

                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusStyle.bg} ${statusStyle.text} ${statusStyle.border}`}
                    >
                      {r.status || "Draft"}
                    </span>
                  </div>

                  {/* Review Dates & Intimation */}
                  <div className="grid grid-cols-2 gap-2 text-[11px] p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <div>
                      <span className="text-slate-400 block text-[10px] font-medium">Review Date</span>
                      {overdue ? (
                        <span className="font-bold text-rose-600 flex items-center gap-1">
                          <Clock className="size-3 text-rose-500" />
                          <span>{r.reviewDate || r.lastReviewDate || "—"}</span>
                          <span className="text-[9px] font-black uppercase text-rose-700 bg-rose-100 px-1 rounded">Late</span>
                        </span>
                      ) : (
                        <span className="font-medium text-slate-800">{r.reviewDate || r.lastReviewDate || "—"}</span>
                      )}
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] font-medium">Next Review</span>
                      <span className="font-medium text-slate-800">{r.nextReviewDate || "—"}</span>
                    </div>
                  </div>

                  {/* Actions & Intimation */}
                  <div
                    className="pt-1 flex items-center justify-between border-t border-slate-100/80"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="text-[11px] text-slate-500">
                      Advisor: <strong className="text-slate-800">{r.assignedPerson || "Unassigned"}</strong>
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleDownloadPdf(r)}
                        disabled={!isCompleted}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold text-xs transition-all ${
                          isCompleted
                            ? "bg-red-600 text-white hover:bg-red-700 shadow-xs cursor-pointer"
                            : "bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed"
                        }`}
                        title={isCompleted ? "Download PDF" : "PDF available on completion"}
                      >
                        <FileText className="size-3" />
                        <span>PDF</span>
                      </button>

                      <button
                        onClick={() => handleOpenDrawer(r)}
                        className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600 hover:bg-indigo-100 transition-colors cursor-pointer"
                        title="View Details"
                      >
                        <UserCheck className="size-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Pagination Footer */}
        <div className="p-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div>
            Showing{" "}
            <span className="font-semibold text-slate-700">
              {filteredReviews.length === 0 ? 0 : (page - 1) * rowsPerPage + 1}
            </span>{" "}
            to{" "}
            <span className="font-semibold text-slate-700">
              {Math.min(page * rowsPerPage, filteredReviews.length)}
            </span>{" "}
            of <span className="font-semibold text-slate-700">{filteredReviews.length}</span> entries
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-2 shrink-0">
              <span className="whitespace-nowrap text-xs text-slate-500 font-medium">Rows per page:</span>
              <select
                value={rowsPerPage}
                onChange={(e) => {
                  setRowsPerPage(Number(e.target.value));
                  setPage(1);
                }}
                className="bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer shadow-2xs"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </div>

            <div className="inline-flex items-center gap-1">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="size-3.5" />
              </button>
              <span className="px-3 py-1 font-semibold text-slate-700">
                {page} / {totalPages}
              </span>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronRight className="size-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Slide-Over Drawer: Review Details & Activity Timeline */}
      {drawerOpen && selectedReview && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity"
            onClick={handleCloseDrawer}
          />

          <div className="fixed inset-y-0 right-0 max-w-full flex pl-0 sm:pl-10">
            <div className="w-screen max-w-2xl bg-white shadow-2xl border-l border-slate-200 flex flex-col">
              {/* Drawer Header */}
              <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-extrabold text-slate-900">Review Details</h2>
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                        (STATUS_COLORS[drawerFormData.status || "Pending"] || STATUS_COLORS.Pending).bg
                      } ${
                        (STATUS_COLORS[drawerFormData.status || "Pending"] || STATUS_COLORS.Pending).text
                      } ${
                        (STATUS_COLORS[drawerFormData.status || "Pending"] || STATUS_COLORS.Pending).border
                      }`}
                    >
                      {drawerFormData.status}
                    </span>
                    {!canEdit && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                        View Only
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Managing portfolio review for{" "}
                    <span className="font-semibold text-slate-800">{drawerFormData.clientName}</span>
                  </p>
                </div>
                <button
                  onClick={handleCloseDrawer}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors"
                >
                  <X className="size-5" />
                </button>
              </div>

              {/* Drawer Body */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                <fieldset disabled={!canEdit} className="space-y-6 border-0 p-0 m-0">
                {/* 1. Client Information Box (Single Source of Truth) */}
                <div className="bg-slate-50/80 rounded-xl border border-slate-200/80 p-4 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider">
                      <User className="size-4 text-indigo-600" />
                      <span>Client Information (Client Master Synchronized)</span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                      <Database className="size-3 text-emerald-600" />
                      <span>Live Synced</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Client Name *</label>
                      <input
                        type="text"
                        value={drawerFormData.clientName || ""}
                        onChange={(e) => setDrawerFormData({ ...drawerFormData, clientName: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">UCC / C.Code</label>
                      <input
                        type="text"
                        value={drawerFormData.ucc || drawerFormData.clientCode || ""}
                        onChange={(e) =>
                          setDrawerFormData({
                            ...drawerFormData,
                            ucc: e.target.value,
                            clientCode: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">PAN No.</label>
                      <input
                        type="text"
                        value={drawerFormData.pan || ""}
                        onChange={(e) => setDrawerFormData({ ...drawerFormData, pan: e.target.value.toUpperCase() })}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Mobile No.</label>
                      <input
                        type="text"
                        value={drawerFormData.mobile || ""}
                        onChange={(e) => setDrawerFormData({ ...drawerFormData, mobile: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">E-mail Address</label>
                      <input
                        type="email"
                        value={drawerFormData.email || ""}
                        onChange={(e) => setDrawerFormData({ ...drawerFormData, email: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>
                  </div>
                </div>

                {/* 1.1 Onboarding & Holding Particulars (Stage 2 Synchronized - Zero Re-entry) */}
                <div className="bg-slate-50/80 rounded-xl border border-slate-200/80 p-4 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider">
                      <ShieldCheck className="size-4 text-indigo-600" />
                      <span>Onboarding & Compliance (Stage 2 Synchronized)</span>
                    </div>
                    <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-white text-indigo-700 border border-indigo-200">
                      {drawerFormData.modeOfHolding || "SINGLE"} HOLDING
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Mode of Holding</label>
                      <select
                        value={drawerFormData.modeOfHolding || "SINGLE"}
                        onChange={(e) => setDrawerFormData({ ...drawerFormData, modeOfHolding: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 font-semibold text-slate-800"
                      >
                        <option value="SINGLE">SINGLE</option>
                        <option value="JOINT">JOINT</option>
                        <option value="ANYONE OR SURVIVOR">ANYONE OR SURVIVOR</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Onboarding Status</label>
                      <input
                        type="text"
                        value={drawerFormData.onboardingStatus || "Onboarded"}
                        onChange={(e) => setDrawerFormData({ ...drawerFormData, onboardingStatus: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-800"
                      />
                    </div>

                    {(drawerFormData.modeOfHolding === "JOINT" || drawerFormData.jointApplicants) && (
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">Joint Applicants (2nd / 3rd)</label>
                        <input
                          type="text"
                          value={drawerFormData.jointApplicants || ""}
                          onChange={(e) => setDrawerFormData({ ...drawerFormData, jointApplicants: e.target.value })}
                          placeholder="e.g. Spouse / Son / Co-investor"
                          className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-800"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Nominee Particulars</label>
                      <input
                        type="text"
                        value={drawerFormData.nominee || ""}
                        onChange={(e) => setDrawerFormData({ ...drawerFormData, nominee: e.target.value })}
                        placeholder="Nominee Name (Relationship)"
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-800"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Occupation & Income</label>
                      <input
                        type="text"
                        value={
                          drawerFormData.occupation || drawerFormData.annualIncome
                            ? `${drawerFormData.occupation || ""} ${drawerFormData.annualIncome ? `(${drawerFormData.annualIncome})` : ""}`.trim()
                            : ""
                        }
                        onChange={(e) => setDrawerFormData({ ...drawerFormData, occupation: e.target.value })}
                        placeholder="e.g. PSU (10 - 25 lac)"
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-800"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Registered Address</label>
                      <input
                        type="text"
                        value={drawerFormData.address || ""}
                        onChange={(e) => setDrawerFormData({ ...drawerFormData, address: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-800"
                      />
                    </div>
                  </div>
                </div>

                {/* 2. PDF Document Particulars */}
                <div className="bg-slate-50/80 rounded-xl border border-slate-200/80 p-4 space-y-3.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider">
                    <FileText className="size-4 text-indigo-600" />
                    <span>Portfolio Review Report Specification</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Review Date</label>
                      <input
                        type="text"
                        value={drawerFormData.reviewDate || ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          const parsed = parseReviewDate(val);
                          if (parsed) {
                            const next = add12Months(parsed);
                            const y = next.getFullYear();
                            const m = String(next.getMonth() + 1).padStart(2, "0");
                            const d = String(next.getDate()).padStart(2, "0");
                            setDrawerFormData({
                              ...drawerFormData,
                              reviewDate: val,
                              nextReviewDate: `${y}-${m}-${d}`,
                            });
                          } else {
                            setDrawerFormData({ ...drawerFormData, reviewDate: val });
                          }
                        }}
                        placeholder="e.g. 11th Sept, 2026"
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Reviewed By</label>
                      <input
                        type="text"
                        value={drawerFormData.reviewedBy || ""}
                        onChange={(e) => setDrawerFormData({ ...drawerFormData, reviewedBy: e.target.value })}
                        placeholder="e.g. RM & Team"
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Fiscal Year</label>
                      <input
                        type="text"
                        value={drawerFormData.fiscalYear || ""}
                        onChange={(e) => setDrawerFormData({ ...drawerFormData, fiscalYear: e.target.value })}
                        placeholder={getCurrentFiscalYear()}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Portfolio Observation (Printed on PDF)
                      </label>
                      <textarea
                        rows={3}
                        value={drawerFormData.portfolioObservation || ""}
                        onChange={(e) =>
                          setDrawerFormData({ ...drawerFormData, portfolioObservation: e.target.value })
                        }
                        placeholder="Fund performance observations..."
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-800 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Recommended Action (Printed on PDF)
                      </label>
                      <textarea
                        rows={3}
                        value={drawerFormData.recommendedAction || ""}
                        onChange={(e) =>
                          setDrawerFormData({ ...drawerFormData, recommendedAction: e.target.value })
                        }
                        placeholder="Fund switch / rebalancing recommendations..."
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-800 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>
                  </div>
                </div>

                {/* 3. Communication Record Table */}
                <div className="bg-slate-50/80 rounded-xl border border-slate-200/80 p-4 space-y-3.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider">
                    <MessageSquare className="size-4 text-indigo-600" />
                    <span>Communication Record (Printed on PDF)</span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-2">
                      <span className="font-bold text-slate-800 flex items-center gap-1.5">
                        <MessageSquare className="size-3.5 text-emerald-600" />
                        <span>WhatsApp Intimations</span>
                      </span>
                      <div>
                        <label className="block text-[10px] text-slate-400">1st Intimation Date</label>
                        <input
                          type="text"
                          value={drawerFormData.whatsappIntimation1 || ""}
                          onChange={(e) =>
                            setDrawerFormData({ ...drawerFormData, whatsappIntimation1: e.target.value })
                          }
                          placeholder="DD/MM/YYYY"
                          className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400">2nd Intimation Date</label>
                        <input
                          type="text"
                          value={drawerFormData.whatsappIntimation2 || ""}
                          onChange={(e) =>
                            setDrawerFormData({ ...drawerFormData, whatsappIntimation2: e.target.value })
                          }
                          placeholder="DD/MM/YYYY"
                          className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-200"
                        />
                      </div>
                    </div>

                    <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-2">
                      <span className="font-bold text-slate-800 flex items-center gap-1.5">
                        <Mail className="size-3.5 text-indigo-600" />
                        <span>E-mail Intimations</span>
                      </span>
                      <div>
                        <label className="block text-[10px] text-slate-400">1st Intimation Date</label>
                        <input
                          type="text"
                          value={drawerFormData.emailIntimation1 || ""}
                          onChange={(e) =>
                            setDrawerFormData({ ...drawerFormData, emailIntimation1: e.target.value })
                          }
                          placeholder="DD/MM/YYYY"
                          className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400">2nd Intimation Date</label>
                        <input
                          type="text"
                          value={drawerFormData.emailIntimation2 || ""}
                          onChange={(e) =>
                            setDrawerFormData({ ...drawerFormData, emailIntimation2: e.target.value })
                          }
                          placeholder="DD/MM/YYYY"
                          className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-200"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 4. Review Schedule & Assignment */}
                <div className="bg-slate-50/80 rounded-xl border border-slate-200/80 p-4 space-y-3.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider">
                    <Calendar className="size-4 text-indigo-600" />
                    <span>Review Schedule & Status</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Next Review Date *</label>
                      <input
                        type="date"
                        value={drawerFormData.nextReviewDate || ""}
                        onChange={(e) => setDrawerFormData({ ...drawerFormData, nextReviewDate: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Assigned Person *</label>
                      <select
                        value={drawerFormData.assignedPerson || ""}
                        onChange={(e) => setDrawerFormData({ ...drawerFormData, assignedPerson: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      >
                        <option value="">Select Assignee</option>
                        {assignedPersons.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Portfolio Review Status *</label>
                      <select
                        value={drawerFormData.status || "Pending"}
                        onChange={(e) =>
                          setDrawerFormData({
                            ...drawerFormData,
                            status: e.target.value as PortfolioReviewItem["status"],
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      >
                        <option value="Pending">Pending</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Completed">Completed</option>
                        <option value="Deferred">Deferred</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Client Intimation Stage *</label>
                      <select
                        value={drawerFormData.intimation || "1st Time"}
                        onChange={(e) => setDrawerFormData({ ...drawerFormData, intimation: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      >
                        <option value="1st Time">1st Time</option>
                        <option value="2nd Time">2nd Time</option>
                        <option value="3rd Time">3rd Time</option>
                        <option value="3rd Time (Final)">3rd Time (Final)</option>
                        <option value="None">None</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Internal Notes</label>
                      <textarea
                        rows={2}
                        value={drawerFormData.notes || ""}
                        onChange={(e) => setDrawerFormData({ ...drawerFormData, notes: e.target.value })}
                        placeholder="Internal advisor observations or follow-up notes..."
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-800 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>
                  </div>
                </div>
                </fieldset>

                {/* Quick Action Buttons (ADMIN or AUTHORIZED STAFF) */}
                {canEdit && (
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      onClick={handleIntimateClient}
                      type="button"
                      className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs transition-colors cursor-pointer"
                    >
                      <Send className="size-3.5" />
                      <span>Intimate Client</span>
                    </button>

                    <button
                      onClick={handleMarkResolved}
                      type="button"
                      className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-white hover:bg-emerald-50 border border-emerald-300 text-emerald-700 font-bold text-xs shadow-2xs transition-all cursor-pointer"
                    >
                      <CheckCircle2 className="size-3.5 text-emerald-600" />
                      <span>Mark Resolved</span>
                    </button>
                  </div>
                )}

                {/* 5. Activity Timeline */}
                <div className="space-y-4 pt-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider">
                      <Clock className="size-4 text-indigo-600" />
                      <span>Activity Timeline</span>
                    </div>
                    <span className="text-[11px] text-slate-400 font-mono">
                      {(selectedReview.timeline || []).length} Events
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Add milestone note (e.g. 'Discussed fund switch with client')..."
                      value={newTimelineText}
                      onChange={(e) => setNewTimelineText(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleAddTimelineNote()}
                      className="flex-1 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                    <button
                      type="button"
                      onClick={handleAddTimelineNote}
                      disabled={!newTimelineText.trim()}
                      className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold border border-indigo-200 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      Add Note
                    </button>
                  </div>

                  <div className="relative pl-6 space-y-4 border-l-2 border-slate-100 ml-3 py-1">
                    {(selectedReview.timeline || []).length === 0 ? (
                      <p className="text-xs text-slate-400 italic">No timeline entries recorded yet.</p>
                    ) : (
                      [...(selectedReview.timeline || [])]
                        .reverse()
                        .map((t, idx) => {
                          const isIntimate = t.type === "intimation";
                          const isResolution = t.type === "resolution";

                          return (
                            <div key={idx} className="relative group">
                              <div
                                className={`absolute -left-[31px] top-0.5 size-6 rounded-full flex items-center justify-center text-white text-xs ${
                                  isResolution
                                    ? "bg-emerald-500 ring-4 ring-emerald-50"
                                    : isIntimate
                                    ? "bg-blue-500 ring-4 ring-blue-50"
                                    : "bg-indigo-500 ring-4 ring-indigo-50"
                                }`}
                              >
                                {isResolution ? (
                                  <Check className="size-3 stroke-[3]" />
                                ) : isIntimate ? (
                                  <Send className="size-2.5" />
                                ) : (
                                  <Clock className="size-2.5" />
                                )}
                              </div>

                              <div className="bg-slate-50/70 rounded-xl p-3 border border-slate-200/60">
                                <div className="flex items-center justify-between gap-2 mb-1">
                                  <span className="font-bold text-slate-900 text-xs">{t.title}</span>
                                  <span className="text-[10px] text-slate-400 font-mono">
                                    {formatIST(t.timestamp)}
                                  </span>
                                </div>
                                {t.description && (
                                  <p className="text-xs text-slate-600 leading-relaxed font-normal">
                                    {t.description}
                                  </p>
                                )}
                                {t.actor && (
                                  <div className="mt-1.5 flex items-center gap-1 text-[10px] text-slate-400 font-medium">
                                    <span>By:</span>
                                    <span className="text-slate-600 font-semibold">{t.actor}</span>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })
                    )}
                  </div>

                  <p className="text-[11px] text-slate-400 text-center font-medium">
                    All times shown are in IST.
                  </p>
                </div>
              </div>

              {/* Drawer Footer Actions */}
              <div className="px-4 sm:px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={handleCloseDrawer}
                  className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  {(() => {
                    const isDrawerCompleted = String(drawerFormData?.status || "").toLowerCase() === "completed";
                    return (
                      <button
                        type="button"
                        onClick={() => handleDownloadPdf(drawerFormData)}
                        disabled={!isDrawerCompleted}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs transition-all ${
                          isDrawerCompleted
                            ? "bg-red-600 hover:bg-red-700 text-white shadow-sm shadow-red-600/30 cursor-pointer"
                            : "bg-slate-200 text-slate-400 border border-slate-300/60 cursor-not-allowed shadow-none"
                        }`}
                        title={
                          isDrawerCompleted
                            ? "Download Portfolio Review PDF"
                            : "PDF download is disabled until review status is Completed"
                        }
                      >
                        <FileText className={`size-3.5 ${isDrawerCompleted ? "text-white" : "text-slate-400"}`} />
                        <span>Download PDF</span>
                      </button>
                    );
                  })()}

                  {canDelete && (
                    <button
                      type="button"
                      onClick={handleDeleteReview}
                      disabled={savingDrawer}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 hover:border-rose-300 font-bold text-xs transition-all cursor-pointer disabled:opacity-50"
                      title="Permanently Delete Review"
                    >
                      <Trash2 className="size-3.5 text-rose-600" />
                      <span>Delete</span>
                    </button>
                  )}

                  {canEdit && (
                    <button
                      type="button"
                      onClick={handleSaveDrawer}
                      disabled={savingDrawer}
                      className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-sm shadow-indigo-600/30 transition-all disabled:opacity-50 cursor-pointer"
                    >
                      {savingDrawer ? <RefreshCw className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                      <span>Save Changes</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Hidden preloaded company logo for PDF generator */}
      <img
        id="portfolio-review-company-logo"
        src={logo}
        alt="Company Logo"
        className="hidden"
        crossOrigin="anonymous"
      />
    </div>
  );
};

export default CbiProfileReview;
