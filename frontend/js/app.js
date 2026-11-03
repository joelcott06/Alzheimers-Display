const API_BASE_URL =
    window.location.port === "5500"
        ? "http://127.0.0.1:8000"
        : "";

async function checkBackend() {
    const statusElement = document.getElementById("connection-status");

    try {
        const response = await fetch(`${API_BASE_URL}/api/health`);

        if (!response.ok) {
            throw new Error("Backend response was unsuccessful");
        }

        const data = await response.json();

        statusElement.textContent =
            data.status === "healthy"
                ? "Backend connected"
                : "Backend status unknown";

    } catch (error) {
        statusElement.textContent = "Backend unavailable";
        console.error("Backend connection error:", error);
    }
}

document.addEventListener("DOMContentLoaded", checkBackend);
