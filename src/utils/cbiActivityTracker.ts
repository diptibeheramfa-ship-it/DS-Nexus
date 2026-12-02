import api from "../api/axios";

export interface CbiEventParams {
  module?: "CLIENT_MASTER" | "ONBOARDING" | "PORTFOLIO_REVIEW" | "AUTHORIZATION" | "NAVIGATION" | "GENERAL";
  action: string;
  description: string;
  metadata?: Record<string, unknown>;
  status?: "SUCCESS" | "WARNING" | "FAILED";
}

/**
 * Dispatches a fire-and-forget audit event for CBI micro-interactions & clicks.
 * Safe and non-blocking — never halts UI actions.
 */
export const trackCbiEvent = (params: CbiEventParams) => {
  try {
    api
      .post("/cbi/activity-logs/event", {
        module: params.module || "GENERAL",
        action: params.action,
        description: params.description,
        metadata: params.metadata || {},
        status: params.status || "SUCCESS",
      })
      .catch(() => {
        // Silently swallow errors to keep UI snappy
      });
  } catch {
    // Ignore runtime exceptions
  }
};
