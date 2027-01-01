import React, { useEffect, useState, useCallback, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  Building2,
  UserCheck,
  RefreshCw,
  Plus,
  ArrowRight,
  ChevronRight,
  FileCheck2,
  X,
} from "lucide-react";
import api from "../../api/axios";
import toast from "react-hot-toast";
import { getApiErrorMessage } from "../../utils/errorUtils";
import { formatINR, formatCompactINR, formatChartINR, getCurrentFiscalYear } from "../../utils/cbiFormatters";
import {
  SkeletonHandoff,
  SlidingTabGroup,
  VelocityTiltCard,
} from "../../components/ui/MotionPrimitives";

interface CbiDashboardData {
  kpis: {
    totalClients: number;
    activeClients: number;
    totalSipVolume: number;
    annualizedRunRate: number;
    totalOnboarded: number;
    singleHoldingCount: number;
    jointHoldingCount: number;
    docCompletionRate: number;
    totalReviews: number;
    pendingReviews: number;
    completedReviews: number;
    deferredReviews: number;
    totalEmployees: number;
    delegatedStaffCount: number;
    fullAccessStaff: number;
  };
  clientDb: {
    totalClients: number;
    activeKycClients: number;
    pendingKycClients: number;
    frozenKycClients: number;
    totalSipVolume: number;
    annualizedRunRate: number;
    averageSip?: number;
    rmDistribution: Record<string, number>;
    rmAumDistribution?: Record<string, number>;
    occupationDistribution: Record<string, number>;
    sectorBreakdown?: Array<{
      sector: string;
      count: number;
      volume: number;
      percentage: number;
    }>;
    sipPortfolios?: Array<{
      _id: string;
      name: string;
      clientCode: string;
      rm: string;
      sipSize: number;
      kycStatus: string;
    }>;
  };
  clientOnboarding: {
    totalOnboarded: number;
    singleHoldingCount: number;
    jointHoldingCount: number;
    completeDocsCount: number;
    docCompletionRate: number;
    docChecklist?: {
      panSubmitted: number;
      aadharSubmitted: number;
      photoSubmitted: number;
      chequeSubmitted: number;
      total: number;
    };
  };
  portfolioReview: {
    totalReviews: number;
    reviewStatus: {
      pending: number;
      inProgress: number;
      completed: number;
      deferred: number;
    };
    reviewIntimations: {
      firstTime: number;
      secondTime: number;
      completed: number;
    };
    reviewerBreakdown?: Array<{
      reviewer: string;
      count: number;
      percentage: number;
    }>;
    upcomingReviews: Array<{
      _id: string;
      clientName: string;
      ucc: string;
      nextReviewDate: string;
      assignedPerson: string;
      intimation: string;
      status: string;
    }>;
  };
  authorization: {
    totalEmployees: number;
    delegatedStaffCount: number;
    clientDbStaff: number;
    clientOnboardingStaff: number;
    portfolioReviewStaff: number;
    fullAccessStaff: number;
  };
  stagePipeline: {
    stage1Clients: number;
    stage2Onboarded: number;
    stage3Reviews: number;
    stage3Completed: number;
    onboardingRate: number;
    reviewResolutionRate: number;
  };
}

const PALETTE = [
  "#4f46e5", // Indigo
  "#0ea5e9", // Sky
  "#10b981", // Emerald
  "#f59e0b", // Amber
  "#8b5cf6", // Purple
  "#ec4899", // Pink
  "#14b8a6", // Teal
  "#f97316", // Orange
  "#6366f1", // Violet-Blue
  "#06b6d4", // Cyan
];

const CbiDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [sipLoading, setSipLoading] = useState(false);
  const [distributionLoading, setDistributionLoading] = useState(false);
  const [dashboardData, setDashboardData] = useState<CbiDashboardData | null>(null);
  const [hoveredBarIndex, setHoveredBarIndex] = useState<number | null>(null);
  const [donutView, setDonutView] = useState<"sector" | "reviewer">("sector");
  const [hoveredDonutIndex, setHoveredDonutIndex] = useState<number | null>(null);
  const [selectedDonutIndex, setSelectedDonutIndex] = useState<number | null>(null);

  const fetchDashboard = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/cbi/dashboard");
      if (res.data?.success && res.data?.data) {
        setDashboardData(res.data.data);
      }
    } catch (err: unknown) {
      console.error("Failed to load CBI dashboard:", err);
      toast.error(getApiErrorMessage(err, "Failed to load CBI overview"));
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshSipCard = useCallback(async () => {
    try {
      setSipLoading(true);
      const [res] = await Promise.all([
        api.get("/cbi/dashboard"),
        new Promise((resolve) => setTimeout(resolve, 350)),
      ]);
      if (res.data?.success && res.data?.data) {
        setDashboardData(res.data.data);
      }
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, "Failed to refresh SIP chart"));
    } finally {
      setSipLoading(false);
    }
  }, []);

  const refreshDistributionCard = useCallback(async () => {
    try {
      setDistributionLoading(true);
      const [res] = await Promise.all([
        api.get("/cbi/dashboard"),
        new Promise((resolve) => setTimeout(resolve, 350)),
      ]);
      if (res.data?.success && res.data?.data) {
        setDashboardData(res.data.data);
      }
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, "Failed to refresh distribution chart"));
    } finally {
      setDistributionLoading(false);
    }
  }, []);

  const isSipCardLoading = loading || sipLoading;
  const isDistributionCardLoading = loading || distributionLoading;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get("/cbi/dashboard");
        if (!cancelled && res.data?.success && res.data?.data) {
          setDashboardData(res.data.data);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          console.error("Failed to load CBI dashboard:", err);
          toast.error(getApiErrorMessage(err, "Failed to load CBI overview"));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const kpis = dashboardData?.kpis;
  const clientDb = dashboardData?.clientDb;
  const clientOnboarding = dashboardData?.clientOnboarding;
  const portfolioReview = dashboardData?.portfolioReview;
  const authorization = dashboardData?.authorization;
  const stagePipeline = dashboardData?.stagePipeline;

  // Process Clean Bar Chart Data
  const barChartData = useMemo(() => {
    const sipPortfolios = clientDb?.sipPortfolios;
    if (!sipPortfolios || sipPortfolios.length === 0) return [];
    return sipPortfolios.slice(0, 7);
  }, [clientDb]);

  const maxSip = useMemo(() => {
    if (barChartData.length === 0) return 80000;
    const maxVal = Math.max(...barChartData.map((d) => d.sipSize));
    return Math.ceil(maxVal / 10000) * 10000 || 80000;
  }, [barChartData]);

  // Process Multi-Segment Donut Data (Sector vs Reviewer)
  const donutData = useMemo(() => {
    if (donutView === "sector") {
      const sectors = clientDb?.sectorBreakdown || [];
      const totalVolume = sectors.reduce((sum, s) => sum + s.volume, 0) || 1;
      let accumulated = 0;

      return sectors.map((s, idx) => {
        const startAngle = (accumulated / totalVolume) * 360;
        accumulated += s.volume;
        const endAngle = (accumulated / totalVolume) * 360;
        return {
          id: s.sector,
          label: s.sector,
          valueFormatted: formatCompactINR(s.volume),
          count: `${s.count} ${s.count === 1 ? "Client" : "Clients"}`,
          percentage: s.percentage,
          color: PALETTE[idx % PALETTE.length],
          startAngle,
          endAngle,
        };
      });
    } else {
      const reviewers = portfolioReview?.reviewerBreakdown || [];
      const totalReviews = reviewers.reduce((sum, r) => sum + r.count, 0) || 1;
      let accumulated = 0;

      return reviewers.map((r, idx) => {
        const startAngle = (accumulated / totalReviews) * 360;
        accumulated += r.count;
        const endAngle = (accumulated / totalReviews) * 360;
        return {
          id: r.reviewer,
          label: r.reviewer,
          valueFormatted: `${r.count} ${r.count === 1 ? "Review" : "Reviews"}`,
          count: `Assigned`,
          percentage: r.percentage,
          color: PALETTE[idx % PALETTE.length],
          startAngle,
          endAngle,
        };
      });
    }
  }, [donutView, clientDb?.sectorBreakdown, portfolioReview?.reviewerBreakdown]);

  // Helper to compute SVG arc coordinates
  const getCoordinatesForPercent = (percent: number) => {
    const x = Math.cos(2 * Math.PI * percent);
    const y = Math.sin(2 * Math.PI * percent);
    return [x, y];
  };

  return (
    <div className="w-full space-y-6 pb-12">
      {/* 1. Institutional Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-2xs text-center sm:text-left">
        <div className="flex flex-col items-center sm:items-start min-w-0">
          <div className="flex flex-nowrap items-center justify-center sm:justify-start gap-1.5 sm:gap-2 max-w-full">
            <span className="p-1.5 rounded-lg bg-indigo-600 text-white shadow-2xs shrink-0">
              <Building2 className="size-3.5 sm:size-4" />
            </span>
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100 whitespace-nowrap">
              Client &amp; Business Intelligence
            </span>
            <span className="hidden sm:inline text-xs text-slate-400 font-medium">•</span>
            <span className="text-[11px] sm:text-xs text-slate-500 font-medium whitespace-nowrap shrink-0">{getCurrentFiscalYear()}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1.5 sm:mt-1">
            Business Overview &amp; Summary
          </h1>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center sm:justify-end gap-2 w-full sm:w-auto shrink-0">
          <button
            onClick={fetchDashboard}
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 max-md:min-h-[42px] rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
            title="Refresh Metrics"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin text-indigo-600" : "text-slate-500"}`} />
            <span>Refresh</span>
          </button>

          <Link
            to="/cbi/clients"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 max-md:min-h-[42px] max-md:bg-[#007aff] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-all shadow-sm shadow-indigo-600/30 max-md:shadow-none cursor-pointer whitespace-nowrap"
          >
            <Plus className="size-3.5" />
            <span>Register Client</span>
          </Link>
        </div>
      </div>

      {/* 2. Top-Level Core Financial & Operational Indicators */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Monthly SIP Volume */}
        <VelocityTiltCard className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Monthly Systematic Inflow</span>
            <span className="text-[11px] font-semibold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded">
              Active AUM
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-mono tracking-tight">
              {formatCompactINR(kpis?.totalSipVolume || 0)}
            </span>
            <span className="text-xs text-slate-400 font-mono">/ month</span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Annual Run-Rate</span>
            <span className="font-mono font-bold text-slate-800">
              {formatCompactINR(kpis?.annualizedRunRate || 0)}
            </span>
          </div>
        </VelocityTiltCard>

        {/* KPI 2: Master Client Base */}
        <VelocityTiltCard className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Master Client Accounts</span>
            <span className="text-[11px] font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded">
              Stage 1
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {kpis?.totalClients || 0}
              <span className="text-sm font-normal text-slate-400 ml-1.5">Accounts</span>
            </span>
            <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
              {kpis?.activeClients || 0} KYC Validated
            </span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Average Ticket Size</span>
            <span className="font-mono font-bold text-slate-800">
              {formatCompactINR(clientDb?.averageSip || 0)}
            </span>
          </div>
        </VelocityTiltCard>

        {/* KPI 3: Onboarding Velocity */}
        <VelocityTiltCard className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Onboarding Dossiers</span>
            <span className="text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded">
              Stage 2
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {stagePipeline?.onboardingRate || 0}%
            </span>
            <span className="text-xs text-slate-500">
              {kpis?.totalOnboarded || 0} of {kpis?.totalClients || 0} Files
            </span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Doc Verification Health</span>
            <span className="font-bold text-emerald-600">
              {kpis?.docCompletionRate || 0}% Complete
            </span>
          </div>
        </VelocityTiltCard>

        {/* KPI 4: Portfolio Review Standing */}
        <VelocityTiltCard className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Portfolio Reviews</span>
            <span className="text-[11px] font-semibold text-purple-600 bg-purple-50 px-2 py-0.5 rounded">
              Stage 3
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {kpis?.totalReviews || 0}
              <span className="text-sm font-normal text-slate-400 ml-1.5">Scheduled</span>
            </span>
            <span className="text-xs font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-100">
              {kpis?.pendingReviews || 0} Actionable
            </span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Resolution Rate</span>
            <span className="font-bold text-purple-700">
              {stagePipeline?.reviewResolutionRate || 0}% ({kpis?.completedReviews || 0} Closed)
            </span>
          </div>
        </VelocityTiltCard>
      </div>

      {/* 3. Flagship Business Visualizations Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* CHART 1 (Left 7 Cols): Monthly Capital Allocation by Account (Bar Chart) */}
        <div className="lg:col-span-7 bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col justify-between min-w-0 overflow-hidden">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 text-center sm:text-left">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Monthly Commitment by Account (SIP)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  SIP volume across registered mandates
                </p>
              </div>

              <div className="flex items-center justify-center sm:justify-end gap-2.5 text-xs shrink-0">
                <span className="font-mono font-bold text-indigo-600">
                  Book: {formatINR(kpis?.totalSipVolume || 0)}
                </span>
                <button
                  type="button"
                  onClick={refreshSipCard}
                  disabled={isSipCardLoading}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50/70 transition-colors cursor-pointer disabled:opacity-50"
                  title="Reload SIP Commitment Chart"
                  aria-label="Reload SIP Commitment Chart"
                >
                  <RefreshCw className={`size-3.5 ${isSipCardLoading ? "animate-spin text-indigo-600" : ""}`} />
                </button>
                <Link
                  to="/cbi/clients"
                  className="text-slate-400 hover:text-indigo-600 transition-colors"
                  title="View full Client Master"
                >
                  <ChevronRight className="size-4" />
                </Link>
              </div>
            </div>

            {/* Structured Column Chart with Smooth Skeleton Handoff */}
            <SkeletonHandoff
              loading={isSipCardLoading}
              className="mt-6 relative h-64 w-full"
              skeleton={
                <div className="h-full w-full flex flex-col justify-between" role="status" aria-label="Loading SIP commitments">
                  <div className="relative h-48 w-full flex min-w-0">
                    {/* Shimmer Y-Axis Labels */}
                    <div className="w-11 sm:w-12 shrink-0 h-full flex flex-col justify-between items-end pr-2 sm:pr-2.5 py-0.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <div key={n} className="h-2.5 w-7 sm:w-8 rounded bg-slate-200/80 animate-pulse" />
                      ))}
                    </div>

                    {/* Equalizer Bar Skeleton Columns */}
                    <div className="relative flex-1 min-w-0 h-full border-b border-slate-200">
                      <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
                        {[1, 2, 3, 4, 5].map((g) => (
                          <div key={g} className="w-full border-b border-dashed border-slate-100" />
                        ))}
                      </div>
                      <div className="relative h-full flex items-end justify-around px-0.5 sm:px-4 gap-1 sm:gap-2 z-10 min-w-0">
                        {[86, 68, 92, 54, 74, 60, 44].map((heightPct, idx) => (
                          <div key={idx} className="flex-1 min-w-0 max-w-[54px] flex flex-col items-center h-full justify-end">
                            <div
                              className="h-2.5 w-7 sm:w-9 rounded bg-indigo-100 animate-pulse mb-1.5"
                              style={{ animationDelay: `${idx * 90}ms` }}
                            />
                            <div className="w-full bg-slate-100/70 rounded-t-md h-full flex items-end overflow-hidden">
                              <div
                                style={{ height: `${heightPct}%`, animationDelay: `${idx * 110}ms` }}
                                className="w-full rounded-t-md bg-gradient-to-t from-indigo-500/35 to-indigo-300/45 animate-pulse"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* X-Axis Skeleton Labels + Status Pill */}
                  <div className="w-full flex items-center justify-between pl-11 sm:pl-12 pt-2 min-w-0">
                    <div className="flex-1 min-w-0 flex justify-around px-0.5 sm:px-4 gap-1 sm:gap-2">
                      {[1, 2, 3, 4, 5, 6, 7].map((i) => (
                        <div key={i} className="flex-1 min-w-0 max-w-[54px] flex flex-col items-center gap-1">
                          <div className="h-2.5 w-7 sm:w-10 rounded bg-slate-200/80 animate-pulse" />
                          <div className="h-2 w-6 sm:w-8 rounded bg-slate-100 animate-pulse" />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              }
            >
              {barChartData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                  No portfolio accounts recorded.
                </div>
              ) : (
                <div className="relative h-full w-full flex flex-col justify-between">
                  {/* Chart Plot Area with Y-Axis */}
                  <div className="relative h-48 w-full flex min-w-0">
                    {/* Y-Axis Labels */}
                    <div className="w-11 sm:w-12 shrink-0 h-full flex flex-col justify-between items-end text-right pr-2 sm:pr-2.5 text-[9px] sm:text-[10px] leading-none font-mono text-slate-400 select-none pb-0 whitespace-nowrap">
                      <span>{formatChartINR(maxSip)}</span>
                      <span>{formatChartINR(Math.round(maxSip * 0.75))}</span>
                      <span>{formatChartINR(Math.round(maxSip * 0.5))}</span>
                      <span>{formatChartINR(Math.round(maxSip * 0.25))}</span>
                      <span>₹0</span>
                    </div>

                    {/* Plot Grid & Bars */}
                    <div className="relative flex-1 min-w-0 h-full border-b border-slate-300">
                      {/* Gridlines */}
                      <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
                        <div className="w-full border-b border-slate-100" />
                        <div className="w-full border-b border-slate-100" />
                        <div className="w-full border-b border-slate-100" />
                        <div className="w-full border-b border-slate-100" />
                        <div className="w-full" />
                      </div>

                      {/* Columns */}
                      <div className="relative h-full flex items-end justify-around px-0.5 sm:px-4 gap-1 sm:gap-2 z-10 min-w-0">
                        {barChartData.map((client, idx) => {
                          const pct = Math.max(6, Math.min(100, Math.round((client.sipSize / maxSip) * 100)));
                          const isHovered = hoveredBarIndex === idx;

                          return (
                            <div
                              key={client._id}
                              className="flex-1 min-w-0 max-w-[54px] flex flex-col items-center h-full justify-end cursor-pointer group"
                              onMouseEnter={() => setHoveredBarIndex(idx)}
                              onMouseLeave={() => setHoveredBarIndex(null)}
                              onClick={() => navigate(`/cbi/clients?search=${client.clientCode}`)}
                            >
                              {/* Top Value Tag */}
                              <span
                                className={`text-[9px] sm:text-[10px] leading-none font-mono font-bold mb-1 whitespace-nowrap transition-all ${isHovered ? "text-indigo-900 scale-105" : "text-slate-600"
                                  }`}
                              >
                                {formatChartINR(client.sipSize)}
                              </span>

                              {/* Bar Pillar */}
                              <div className="w-full bg-slate-100/60 rounded-t-md h-full flex items-end">
                                <div
                                  style={{ height: `${pct}%` }}
                                  className={`w-full rounded-t-md transition-all duration-200 ${isHovered
                                      ? "bg-indigo-800 shadow-sm"
                                      : "bg-indigo-600 group-hover:bg-indigo-700"
                                    }`}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* X-Axis Labels row */}
                  <div className="w-full flex pl-11 sm:pl-12 pt-2 min-w-0">
                    <div className="flex-1 min-w-0 flex justify-around px-0.5 sm:px-4 gap-1 sm:gap-2">
                      {barChartData.map((client) => (
                        <div
                          key={client._id}
                          className="flex-1 min-w-0 max-w-[54px] flex flex-col items-center text-center overflow-hidden"
                        >
                          <span className="text-[10px] sm:text-[11px] font-semibold text-slate-700 truncate w-full" title={client.name}>
                            {client.name.split(" ")[0]}
                          </span>
                          <span className="text-[8px] sm:text-[9px] tracking-tighter sm:tracking-normal font-mono text-slate-400 truncate w-full">
                            {client.clientCode}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </SkeletonHandoff>
          </div>

          {/* Interactive Inspection Strip */}
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-500 min-w-0">
            {hoveredBarIndex !== null && barChartData[hoveredBarIndex] ? (
              <div className="flex items-center gap-1.5 min-w-0 truncate">
                <span className="font-bold text-slate-900 truncate">
                  {barChartData[hoveredBarIndex].name}
                </span>
                <span className="text-slate-300 shrink-0">•</span>
                <span className="font-mono font-bold text-indigo-600 shrink-0">
                  {formatINR(barChartData[hoveredBarIndex].sipSize)}
                </span>
              </div>
            ) : (
              <span className="truncate">Top SIP accounts</span>
            )}
            <span className="text-[11px] font-mono text-slate-400 whitespace-nowrap shrink-0">
              {barChartData.length} Portfolios
            </span>
          </div>
        </div>

        {/* CHART 2 (Right 5 Cols): Interactive Donut Graph & Click-to-View Legend */}
        <div className="lg:col-span-5 bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col justify-between min-w-0">
          <div className="flex flex-col flex-1">
            <div className="flex flex-row items-center justify-between gap-2 sm:gap-3 pb-4 border-b border-slate-100 text-left">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 truncate">Portfolio Distribution</h3>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  Click any graph segment for legend
                </p>
              </div>

              {/* View Switcher Toggle + Individual Loader Refresh */}
              <div className="flex items-center gap-1.5 shrink-0">
                <SlidingTabGroup
                  activeKey={donutView}
                  className="flex items-center bg-slate-100 p-0.5 rounded-lg text-[11px] font-semibold text-slate-600"
                  pillClassName="bg-white rounded-md shadow-2xs"
                >
                  <button
                    type="button"
                    data-tab-active={donutView === "sector"}
                    onClick={() => {
                      setDonutView("sector");
                      setSelectedDonutIndex(null);
                      setHoveredDonutIndex(null);
                    }}
                    className={`relative z-10 px-2 sm:px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      donutView === "sector"
                        ? "text-indigo-700 font-bold"
                        : "hover:text-slate-900"
                    }`}
                  >
                    By Sector
                  </button>
                  <button
                    type="button"
                    data-tab-active={donutView === "reviewer"}
                    onClick={() => {
                      setDonutView("reviewer");
                      setSelectedDonutIndex(null);
                      setHoveredDonutIndex(null);
                    }}
                    className={`relative z-10 px-2 sm:px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      donutView === "reviewer"
                        ? "text-indigo-700 font-bold"
                        : "hover:text-slate-900"
                    }`}
                  >
                    By Advisor
                  </button>
                </SlidingTabGroup>

                <button
                  type="button"
                  onClick={refreshDistributionCard}
                  disabled={isDistributionCardLoading}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50/70 transition-colors cursor-pointer disabled:opacity-50"
                  title="Reload Portfolio Distribution Chart"
                  aria-label="Reload Portfolio Distribution Chart"
                >
                  <RefreshCw className={`size-3.5 ${isDistributionCardLoading ? "animate-spin text-indigo-600" : ""}`} />
                </button>
              </div>
            </div>

            {/* Centered Graph + On-Click Legend with Skeleton Handoff */}
            <SkeletonHandoff
              loading={isDistributionCardLoading}
              className="flex-1 flex flex-col"
              skeleton={
              <div className="flex-1 flex flex-col items-center justify-center py-6 gap-4" role="status" aria-label="Loading portfolio distribution">
                <div className="relative size-56 sm:size-64 flex items-center justify-center">
                  {/* Outer Multi-Segment Spinning Orbital Ring */}
                  <svg className="size-full animate-spin" style={{ animationDuration: "2.4s" }} viewBox="0 0 120 120">
                    <circle
                      cx="60"
                      cy="60"
                      r="46"
                      fill="none"
                      stroke="#eef2ff"
                      strokeWidth="14"
                    />
                    <circle
                      cx="60"
                      cy="60"
                      r="46"
                      fill="none"
                      stroke="#4f46e5"
                      strokeWidth="14"
                      strokeLinecap="round"
                      strokeDasharray="85 204"
                      strokeDashoffset="0"
                    />
                    <circle
                      cx="60"
                      cy="60"
                      r="46"
                      fill="none"
                      stroke="#0ea5e9"
                      strokeWidth="14"
                      strokeLinecap="round"
                      strokeDasharray="48 241"
                      strokeDashoffset="-105"
                    />
                    <circle
                      cx="60"
                      cy="60"
                      r="46"
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="14"
                      strokeLinecap="round"
                      strokeDasharray="32 257"
                      strokeDashoffset="-172"
                    />
                  </svg>

                  {/* Center Pulse Readout */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
                    <div className="h-2.5 w-14 rounded bg-slate-200 animate-pulse mb-1.5" />
                    <div className="h-4 w-20 rounded bg-indigo-100 animate-pulse mb-1" />
                    <span className="text-[10px] font-semibold text-indigo-600">
                      Loading slices...
                    </span>
                  </div>
                </div>
              </div>
              }
            >
            {(() => {
              const visibleSlices = donutData.filter((s) => s.endAngle - s.startAngle > 0.05);
              const activeIndex = selectedDonutIndex !== null && donutData[selectedDonutIndex]
                ? selectedDonutIndex
                : null;
              const selectedSlice = activeIndex !== null ? donutData[activeIndex] : null;
              const centerSlice =
                hoveredDonutIndex !== null && donutData[hoveredDonutIndex]
                  ? donutData[hoveredDonutIndex]
                  : selectedSlice;

              return (
                <div className="flex-1 flex flex-col items-center justify-center py-4 gap-4">
                  {visibleSlices.length === 0 ? (
                    <div className="h-48 flex items-center justify-center text-slate-400 text-xs">
                      No distribution data recorded.
                    </div>
                  ) : (
                    <div className="relative size-56 sm:size-64 shrink-0 flex items-center justify-center">
                      <svg className="size-full -rotate-90" viewBox="-1.08 -1.08 2.16 2.16">
                        {visibleSlices.map((slice) => {
                          const sliceIndex = donutData.findIndex((d) => d.id === slice.id);
                          const isSelected = activeIndex === sliceIndex;
                          const isHovered = hoveredDonutIndex === sliceIndex;
                          const isDimmed = activeIndex !== null && !isSelected && !isHovered;
                          const angleSpan = slice.endAngle - slice.startAngle;

                          if (angleSpan >= 359.9) {
                            return (
                              <circle
                                key={slice.id}
                                cx="0"
                                cy="0"
                                r="1"
                                fill={slice.color}
                                opacity={isDimmed ? 0.35 : 1}
                                className="transition-all duration-150 cursor-pointer"
                                onMouseEnter={() => setHoveredDonutIndex(sliceIndex)}
                                onMouseLeave={() => setHoveredDonutIndex(null)}
                                onClick={() =>
                                  setSelectedDonutIndex((prev) => (prev === sliceIndex ? null : sliceIndex))
                                }
                              />
                            );
                          }

                          const start = getCoordinatesForPercent(slice.startAngle / 360);
                          const end = getCoordinatesForPercent(slice.endAngle / 360);
                          const largeArcFlag = angleSpan > 180 ? 1 : 0;
                          const pathData = [
                            `M ${start[0]} ${start[1]}`,
                            `A 1 1 0 ${largeArcFlag} 1 ${end[0]} ${end[1]}`,
                            `L 0 0`,
                          ].join(" ");

                          return (
                            <path
                              key={slice.id}
                              d={pathData}
                              fill={slice.color}
                              stroke="#ffffff"
                              strokeWidth="0.025"
                              opacity={isDimmed ? 0.35 : isSelected || isHovered ? 1 : 0.92}
                              transform={isSelected ? "scale(1.04)" : isHovered ? "scale(1.02)" : undefined}
                              className="transition-all duration-150 cursor-pointer"
                              onMouseEnter={() => setHoveredDonutIndex(sliceIndex)}
                              onMouseLeave={() => setHoveredDonutIndex(null)}
                              onClick={() =>
                                setSelectedDonutIndex((prev) => (prev === sliceIndex ? null : sliceIndex))
                              }
                            />
                          );
                        })}
                        {/* Clean Center Cutout */}
                        <circle cx="0" cy="0" r="0.54" fill="#ffffff" />
                      </svg>

                      {/* Donut Center Display */}
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-8">
                        {centerSlice ? (
                          <>
                            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider truncate max-w-full">
                              {centerSlice.label}
                            </span>
                            <span className="text-base font-extrabold text-slate-900 font-mono mt-0.5">
                              {centerSlice.valueFormatted}
                            </span>
                            <span className="text-[10px] font-semibold text-indigo-600 mt-0.5">
                              {centerSlice.percentage}%
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                              {donutView === "sector" ? "Total AUM" : "Reviews"}
                            </span>
                            <span className="text-base font-extrabold text-slate-900 font-mono mt-0.5">
                              {donutView === "sector"
                                ? formatCompactINR(kpis?.totalSipVolume || 0)
                                : `${kpis?.totalReviews || 0} Total`}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Click-Triggered Single Legend Pill */}
                  {selectedSlice && (
                    <div className="w-full max-w-sm px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3 animate-in fade-in duration-150">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="size-3 rounded-full shrink-0 ring-2 ring-white shadow-xs"
                          style={{ backgroundColor: selectedSlice.color }}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {selectedSlice.label}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {selectedSlice.count} • {selectedSlice.percentage}% share
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono font-extrabold text-indigo-700">
                          {selectedSlice.valueFormatted}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedDonutIndex(null)}
                          className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
                          title="Clear selection"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
            </SkeletonHandoff>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span className="truncate">
              {donutView === "sector"
                ? `Lead Sector: ${donutData[0]?.label || "General"}`
                : `Lead Reviewer: ${donutData[0]?.label || "General"}`}
            </span>
            <span className="font-semibold text-indigo-600 shrink-0">
              {donutData[0]?.percentage || 0}% Concentration
            </span>
          </div>
        </div>
      </div>

      {/* 4. Structured Operational Summary Row (Enterprise Overview) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* PANEL 1: Onboarding & KYC Document Verification Health */}
        <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/80 shadow-2xs space-y-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex flex-wrap items-center gap-2">
              <FileCheck2 className="size-4 text-emerald-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Onboarding & Compliance Health
              </h3>
            </div>
            <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-100">
              {kpis?.docCompletionRate || 0}% Compliance Index
            </span>
          </div>

          {/* Structured Document Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                  <th className="pb-2">Verification Item</th>
                  <th className="pb-2 text-center">Submitted</th>
                  <th className="pb-2 text-right">Coverage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-2.5 font-medium text-slate-700">Permanent Account Number (PAN)</td>
                  <td className="py-2.5 text-center font-mono text-slate-600">
                    {clientOnboarding?.docChecklist?.panSubmitted || 0} / {clientOnboarding?.totalOnboarded || 0}
                  </td>
                  <td className="py-2.5 text-right font-bold text-emerald-600">100%</td>
                </tr>
                <tr>
                  <td className="py-2.5 font-medium text-slate-700">Aadhaar Card Identification</td>
                  <td className="py-2.5 text-center font-mono text-slate-600">
                    {clientOnboarding?.docChecklist?.aadharSubmitted || 0} / {clientOnboarding?.totalOnboarded || 0}
                  </td>
                  <td className="py-2.5 text-right font-bold text-emerald-600">
                    {clientOnboarding?.totalOnboarded
                      ? Math.round(
                        ((clientOnboarding.docChecklist?.aadharSubmitted || 0) /
                          clientOnboarding.totalOnboarded) *
                        100
                      )
                      : 0}
                    %
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 font-medium text-slate-700">Passport Photographs</td>
                  <td className="py-2.5 text-center font-mono text-slate-600">
                    {clientOnboarding?.docChecklist?.photoSubmitted || 0} / {clientOnboarding?.totalOnboarded || 0}
                  </td>
                  <td className="py-2.5 text-right font-bold text-teal-600">100%</td>
                </tr>
                <tr>
                  <td className="py-2.5 font-medium text-slate-700">Bank Mandate Proof (Cancelled Cheque)</td>
                  <td className="py-2.5 text-center font-mono text-slate-600">
                    {clientOnboarding?.docChecklist?.chequeSubmitted || 0} / {clientOnboarding?.totalOnboarded || 0}
                  </td>
                  <td className="py-2.5 text-right font-bold text-amber-600">
                    {clientOnboarding?.totalOnboarded
                      ? Math.round(
                        ((clientOnboarding.docChecklist?.chequeSubmitted || 0) /
                          clientOnboarding.totalOnboarded) *
                        100
                      )
                      : 0}
                    %
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>
              Holdings: <strong>{kpis?.singleHoldingCount || 0} Single</strong> • <strong>{kpis?.jointHoldingCount || 0} Joint</strong>
            </span>
            <Link
              to="/cbi/onboarding"
              className="text-emerald-600 hover:text-emerald-700 font-semibold flex items-center gap-1"
            >
              <span>View Onboarded Clients</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>

        {/* PANEL 2: Portfolio Review Operations & Governance */}
        <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/80 shadow-2xs space-y-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex flex-wrap items-center gap-2">
              <UserCheck className="size-4 text-purple-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Review Operations & Governance
              </h3>
            </div>
            <span className="text-[11px] font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-100">
              {kpis?.totalReviews || 0} Reviews Scheduled
            </span>
          </div>

          {/* Review Status Flow */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">Scheduled Actions:</span>
              <span className="font-semibold text-slate-800">
                <strong className="text-amber-600">{kpis?.pendingReviews || 0} Pending</strong> •{" "}
                <strong className="text-emerald-600">{kpis?.completedReviews || 0} Completed</strong> •{" "}
                <strong className="text-purple-600">{kpis?.deferredReviews || 0} Deferred</strong>
              </span>
            </div>

            {/* Upcoming Priority Review Alert */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80">
              {portfolioReview?.upcomingReviews?.[0] ? (
                <>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-800">Next Upcoming Review</span>
                    <span className="text-[10px] font-mono text-slate-500 bg-white px-2 py-0.5 rounded border border-slate-200 shrink-0">
                      {portfolioReview.upcomingReviews[0].nextReviewDate || "—"}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Client: {portfolioReview.upcomingReviews[0].clientName || "—"} (
                    {portfolioReview.upcomingReviews[0].ucc || "—"}) • Assigned:{" "}
                    {portfolioReview.upcomingReviews[0].assignedPerson || "—"}
                  </p>
                </>
              ) : (
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800">Next Upcoming Review</span>
                  <span className="text-[11px] text-slate-500">No upcoming reviews scheduled</span>
                </div>
              )}
            </div>

            {/* Roles Delegation Badge */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <p className="font-bold text-slate-800">Role-Based Access Control</p>
                <p className="text-[11px] text-slate-500">
                  Master Admin access active • {authorization?.totalEmployees || 0} Staff members
                </p>
              </div>
              <Link
                to="/cbi/authorization"
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 bg-white px-2.5 py-1 rounded-lg border border-slate-200 shadow-2xs whitespace-nowrap shrink-0"
              >
                Roles Matrix
              </Link>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Intimations: {portfolioReview?.reviewIntimations?.firstTime || 0} Active Dispatches</span>
            <Link
              to="/cbi/portfolio-review"
              className="text-purple-600 hover:text-purple-700 font-semibold flex items-center gap-1"
            >
              <span>Manage Reviews</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CbiDashboard;
