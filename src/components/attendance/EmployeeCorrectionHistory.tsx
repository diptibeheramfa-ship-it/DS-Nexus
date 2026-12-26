import React from "react";
import { Clock, Calendar, CheckCircle2, XCircle, AlertCircle, MessageSquare } from "lucide-react";

export interface CorrectionItem {
  id: string;
  date: string;
  inTime: string;
  outTime: string;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  adminRemarks?: string;
  createdAt: string;
  reviewedAt?: string;
}

interface EmployeeCorrectionHistoryProps {
  corrections: CorrectionItem[];
  loading: boolean;
  monthlyQuota?: {
    used: number;
    max: number;
    remaining: number;
    monthName?: string;
  } | null;
}

const EmployeeCorrectionHistory: React.FC<EmployeeCorrectionHistoryProps> = ({
  corrections,
  loading,
  monthlyQuota,
}) => {
  if (loading) {
    return (
      <div className="p-8 text-center text-xs text-slate-400 bg-white border border-slate-200 rounded-2xl">
        Loading regularization history...
      </div>
    );
  }

  if (corrections.length === 0) {
    return (
      <div className="p-8 text-center bg-white border border-slate-200/90 rounded-2xl">
        <p className="text-sm font-semibold text-slate-700">No Attendance Correction Requests</p>
        <p className="text-xs text-slate-400 mt-1">
          If you forgot to punch or encountered a technical issue, click "Request Correction" above to submit in/out timings for Admin authorization.
        </p>
      </div>
    );
  }

  return (
    <div className="card flex flex-col h-[420px] overflow-hidden">
      <div className="px-4 py-3.5 md:px-6 md:py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0 bg-white">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Attendance Regularization Requests
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Timing adjustments &amp; approval status
          </p>
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-2 flex-wrap">
          {monthlyQuota && (
            <span
              className={`text-xs font-medium font-mono px-2.5 py-1 rounded-md border ${
                monthlyQuota.remaining === 0
                  ? "bg-rose-50 text-rose-700 border-rose-200"
                  : monthlyQuota.used >= Math.round(monthlyQuota.max * 0.7)
                  ? "bg-amber-50 text-amber-700 border-amber-200"
                  : "bg-blue-50 text-blue-700 border-blue-200"
              }`}
            >
              {monthlyQuota.monthName || "This Month"}: {monthlyQuota.used}/{monthlyQuota.max} Used
            </span>
          )}
          <span className="text-xs font-medium font-mono px-2.5 py-1 bg-slate-100 text-slate-600 rounded-md border border-slate-200/70">
            {corrections.length} Total
          </span>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 md:px-6 divide-y divide-slate-100">
        {corrections.map((item) => {
          const formattedDate = new Date(item.date).toLocaleDateString("en-US", {
            weekday: "short",
            month: "short",
            day: "numeric",
            year: "numeric",
          });
          const submittedDate = new Date(item.createdAt).toLocaleDateString();

          return (
            <div key={item.id} className="py-3.5 md:py-4 flex flex-col md:flex-row md:items-center justify-between gap-2 md:gap-4">
              <div className="space-y-2 flex-1 min-w-0">
                <div className="flex items-center justify-between md:justify-start gap-2 md:gap-3 flex-wrap">
                  <span className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    {formattedDate}
                  </span>

                  {item.status === "PENDING" && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
                      <AlertCircle className="w-3 h-3 text-amber-500" />
                      Pending
                    </span>
                  )}
                  {item.status === "APPROVED" && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                      <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                      Approved
                    </span>
                  )}
                  {item.status === "REJECTED" && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 shrink-0">
                      <XCircle className="w-3 h-3 text-rose-500" />
                      Rejected
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 text-xs text-slate-600 font-mono">
                  <div className="flex items-center gap-3 sm:gap-4 flex-wrap">
                    <span className="flex items-center gap-1 font-medium">
                      <Clock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      In: {item.inTime}
                    </span>
                    <span className="flex items-center gap-1 font-medium">
                      <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      Out: {item.outTime}
                    </span>
                  </div>
                  <span className="md:hidden text-[11px] text-slate-400 shrink-0">
                    {submittedDate}
                  </span>
                </div>

                <p className="text-xs text-slate-600 bg-slate-50 px-3 py-2 rounded-xl border border-slate-100 md:max-w-xl leading-relaxed">
                  {item.reason}
                </p>

                {item.adminRemarks && (
                  <div className="text-xs text-slate-500 flex items-start gap-1.5 pt-0.5 leading-relaxed">
                    <MessageSquare className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span className="min-w-0">
                      Remarks:{" "}
                      <span className="font-medium text-slate-700">
                        {item.adminRemarks.replace(/Super Admin/gi, "Admin")}
                      </span>
                    </span>
                  </div>
                )}
              </div>

              <div className="hidden md:block text-right text-xs text-slate-400 font-mono shrink-0">
                {submittedDate}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default EmployeeCorrectionHistory;
