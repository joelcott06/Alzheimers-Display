
const API_BASE_URL = window.location.port === "5500"
    ? "http://127.0.0.1:8000"
    : "";

 
// GENERAL HELPERS
 

async function fetchJSON(endpoint) {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        cache: "no-store"
    });

    if (!response.ok) {
        throw new Error(
            `Request failed: ${endpoint} (${response.status})`
        );
    }

    return response.json();
}

function setText(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}

function setCardLabel(id, label) {
    const element = document.getElementById(id);

    if (!element) return;

    const card = element.closest(".kpi-card");
    const labelElement = card?.querySelector(".card-label");

    if (labelElement) {
        labelElement.textContent = label;
    }
}

function formatNumber(value) {
    return Number(value).toLocaleString("en-GB", {
        maximumFractionDigits: 0
    });
}

 
// CONNECTION STATUS
 

async function loadConnectionStatus() {
    try {
        await fetchJSON("/api/health");

        setText("connection-status", "Backend connected");

    } catch (error) {
        setText("connection-status", "Backend unavailable");
        console.error("Backend connection error:", error);
        throw error;
    }
}

 
// DATABASE STATUS
 

async function loadDatabaseStatus() {
    const status = await fetchJSON("/api/data/status");

    setText("dataset-count", status.connected_datasets);

    setText(
        "total-records",
        `${Number(status.total_records).toLocaleString("en-GB")} records available`
    );

    setText(
        "data-integration-status",
        "Research database connected"
    );

    return status;
}

 
// UK PREVALENCE KPI
 

async function loadUKPrevalence() {
    const result = await fetchJSON(
        "/api/data/ihme/trends?country=United%20Kingdom&measure=Prevalence&metric=Number"
    );

    if (!result.data || result.data.length === 0) {
        throw new Error("No UK prevalence observations returned.");
    }

    const latest = result.data.reduce((a, b) =>
        a.year > b.year ? a : b
    );

    setCardLabel("uk-indicators", "UK PREVALENCE (IHME)");

    setText(
        "uk-indicators",
        formatNumber(latest.value)
    );

    setText(
        "uk-indicators-description",
        `${latest.year} estimate · 95% interval: ${formatNumber(latest.lower_estimate)}–${formatNumber(latest.upper_estimate)}`
    );

    console.info("UK prevalence loaded:", latest);

    return result;
}

 
// GLOBAL PREVALENCE KPI
 

function initialiseGlobalPrevalence() {
    setText("global-prevalence", "—");

    setText(
        "global-prevalence-description",
        "No verified global dementia aggregate available in the current extract"
    );
}

 
// INTERNATIONAL COUNTRY COVERAGE
 

async function loadCountryCoverage() {
    const result = await fetchJSON("/api/data/ihme/countries");

    const countries = result.countries || [];

    setText("countries-covered", countries.length);

    setText(
        "countries-covered-description",
        "Countries and territories in the IHME dataset"
    );

    return countries;
}

 
// COUNTRY DROPDOWN
 

async function populateCountryDropdown() {
    const select = document.getElementById("trend-country");

    if (!select) return;

    const countries = await loadCountryCoverage();

    select.innerHTML = "";

    countries.forEach(item => {
        const option = document.createElement("option");

        option.value = item.country;
        option.textContent = item.country;

        select.appendChild(option);
    });

    // Select the United Kingdom by default.
    const ukOption = Array.from(select.options).find(
        option => option.value === "United Kingdom"
    );

    if (ukOption) {
        select.value = "United Kingdom";
    }

    return countries;
}

 
// CHART AXIS LABELS
 

function getChartAxisLabel(measure, metric) {
    if (metric === "Rate") {
        return "Rate (IHME reported units)";
    }

    if (measure === "Prevalence") {
        return "Estimated number of prevalent cases";
    }

    if (measure === "Incidence") {
        return "Estimated number of incident cases";
    }

    if (measure === "Deaths") {
        return "Estimated number of deaths";
    }

    if (measure.startsWith("DALYs")) {
        return "Estimated disability-adjusted life years";
    }

    return "Estimated value";
}

 
// LOAD AND DRAW IHME TREND CHART
 

async function loadTrendChart() {
    const country = document.getElementById("trend-country")?.value;
    const measure = document.getElementById("trend-measure")?.value;
    const metric = document.getElementById("trend-metric")?.value;

    const chartElement = document.getElementById("prevalence-chart");

    if (!chartElement) return;

    if (typeof Plotly === "undefined") {
        setText(
            "chart-status",
            "Chart library unavailable. Check your internet connection."
        );
        return;
    }

    if (!country || !measure || !metric) {
        setText("chart-status", "Please select all chart options.");
        return;
    }

    setText("chart-status", "Loading research data...");

    try {
        const endpoint =
            `/api/data/ihme/trends?country=${encodeURIComponent(country)}` +
            `&measure=${encodeURIComponent(measure)}` +
            `&metric=${encodeURIComponent(metric)}`;

        const result = await fetchJSON(endpoint);

        if (!result.data || result.data.length === 0) {
            Plotly.purge(chartElement);

            setText(
                "chart-status",
                `No ${measure.toLowerCase()} data available for ${country} using ${metric}.`
            );

            return;
        }

        const years = result.data.map(row => row.year);
        const values = result.data.map(row => row.value);
        const lower = result.data.map(row => row.lower_estimate);
        const upper = result.data.map(row => row.upper_estimate);

        // Lower uncertainty boundary.
        const lowerTrace = {
            x: years,
            y: lower,
            type: "scatter",
            mode: "lines",
            line: {
                width: 0
            },
            hoverinfo: "skip",
            showlegend: false
        };

        // Upper uncertainty boundary.
        // Fill connects this trace to the lower boundary.
        const upperTrace = {
            x: years,
            y: upper,
            type: "scatter",
            mode: "lines",
            line: {
                width: 0
            },
            fill: "tonexty",
            fillcolor: "rgba(45, 212, 191, 0.16)",
            name: "95% uncertainty interval",
            hoverinfo: "skip"
        };

        // Main estimate.
        const estimateTrace = {
            x: years,
            y: values,
            type: "scatter",
            mode: "lines",
            name: "IHME estimate",
            line: {
                color: "#2dd4bf",
                width: 3
            },
            marker: {
                size: 5
            },
            customdata: result.data.map(row => [
                row.lower_estimate,
                row.upper_estimate
            ]),
            hovertemplate:
                "<b>Year:</b> %{x}<br>" +
                "<b>Estimate:</b> %{y:,.0f}<br>" +
                "<b>Lower estimate:</b> %{customdata[0]:,.0f}<br>" +
                "<b>Upper estimate:</b> %{customdata[1]:,.0f}" +
                "<extra></extra>"
        };

        const traces = [
            lowerTrace,
            upperTrace,
            estimateTrace
        ];

        const layout = {
            title: {
                text: `${measure} — ${country}`,
                font: {
                    color: "#f1f5f9",
                    size: 18
                },
                x: 0.03,
                xanchor: "left"
            },

            paper_bgcolor: "rgba(0,0,0,0)",
            plot_bgcolor: "rgba(0,0,0,0)",

            font: {
                color: "#94a3b8",
                family: "Arial, sans-serif"
            },

            xaxis: {
                title: "Year",
                gridcolor: "rgba(148,163,184,0.12)",
                zeroline: false,
                tickmode: "linear",
                dtick: 5
            },

            yaxis: {
                title: getChartAxisLabel(measure, metric),
                gridcolor: "rgba(148,163,184,0.12)",
                zeroline: false,
                separatethousands: true
            },

            legend: {
                orientation: "h",
                y: -0.2,
                font: {
                    color: "#cbd5e1"
                }
            },

            margin: {
                l: 80,
                r: 30,
                t: 75,
                b: 75
            },

            hovermode: "x unified"
        };

        const config = {
            responsive: true,
            displaylogo: false,
            modeBarButtonsToRemove: [
                "lasso2d",
                "select2d"
            ]
        };

        await Plotly.react(
            chartElement,
            traces,
            layout,
            config
        );

        setText(
            "chart-status",
            `${result.count} annual observations loaded · ${years[0]}–${years[years.length - 1]} · Source: IHME Global Burden of Disease`
        );

        console.info("IHME chart loaded:", {
            country,
            measure,
            metric,
            observations: result.count
        });

    } catch (error) {
        console.error("Chart loading error:", error);

        setText(
            "chart-status",
            `Unable to load chart data: ${error.message}`
        );
    }
}

 
// CHART EVENT LISTENERS
 

function initialiseChartControls() {
    const countrySelect = document.getElementById("trend-country");
    const measureSelect = document.getElementById("trend-measure");
    const metricSelect = document.getElementById("trend-metric");

    countrySelect?.addEventListener("change", loadTrendChart);
    measureSelect?.addEventListener("change", loadTrendChart);
    metricSelect?.addEventListener("change", loadTrendChart);
}

 
// DASHBOARD INITIALISATION
 

async function initialiseDashboard() {
    initialiseGlobalPrevalence();

    try {
        await loadConnectionStatus();

        await loadDatabaseStatus();

        await loadUKPrevalence();

        await populateCountryDropdown();

        initialiseChartControls();

        await loadTrendChart();

        console.info(
            "Alzheimer's Research Platform successfully initialised."
        );

    } catch (error) {
        setText(
            "data-integration-status",
            "Some dashboard data could not be loaded"
        );

        setText(
            "chart-status",
            `Dashboard loading error: ${error.message}`
        );

        console.error("Dashboard initialisation error:", error);
    }
}

 
// START APPLICATION
 

document.addEventListener(
    "DOMContentLoaded",
    initialiseDashboard
);
