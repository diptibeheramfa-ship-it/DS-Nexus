interface ApiErrorShape {
  response?: {
    data?: {
      message?: string;
      error?: string;
    };
  };
  message?: string;
}

/**
 * Safely extracts a human-readable error message from an unknown caught value.
 */
export function getApiErrorMessage(err: unknown, fallback = "An unexpected error occurred"): string {
  if (typeof err === "object" && err !== null) {
    const apiErr = err as ApiErrorShape;
    if (typeof apiErr.response?.data?.message === "string" && apiErr.response.data.message.trim()) {
      return apiErr.response.data.message;
    }
    if (typeof apiErr.response?.data?.error === "string" && apiErr.response.data.error.trim()) {
      return apiErr.response.data.error;
    }
    if (typeof apiErr.message === "string" && apiErr.message.trim()) {
      return apiErr.message;
    }
  }
  return fallback;
}
