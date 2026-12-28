import axios from "axios";

const api = axios.create({
    baseURL: (import.meta.env.VITE_BASE_URL || "http://localhost:4000") + "/api",
    timeout: 15000, // 15-second timeout to prevent requests hanging indefinitely on network loss
});

// Attach Auth Token to all network requests
api.interceptors.request.use((config) => {
    const token = localStorage.getItem("token");
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

let isServerCurrentlyDown = false;

// Response interceptor to detect server availability and notify UI
api.interceptors.response.use(
    (response) => {
        // Only notify when transitioning from an offline/down state back to online
        if (isServerCurrentlyDown) {
            isServerCurrentlyDown = false;
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("ds-nexus:network-online"));
            }
        }
        return response;
    },
    (error) => {
        const isNetworkError = !error.response;
        const isServerOutage = error.response && (error.response.status >= 502 && error.response.status <= 504);

        if ((isNetworkError || isServerOutage) && typeof window !== "undefined") {
            isServerCurrentlyDown = true;
            window.dispatchEvent(
                new CustomEvent("ds-nexus:network-offline", {
                    detail: {
                        status: error.response?.status,
                        message: isNetworkError
                            ? "Cannot reach DS Nexus server. Reconnecting..."
                            : "Server is temporarily unavailable or restarting...",
                    },
                })
            );
        }

        return Promise.reject(error);
    }
);

export default api;