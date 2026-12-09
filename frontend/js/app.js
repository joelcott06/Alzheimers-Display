
"use strict";

// ALZHEIMER'S RESEARCH PLATFORM
// Main frontend application
// Version: 2.5.0 — Broaden assistant data context and explorer
console.info("Alzheimer's Research Platform app.js v2.5.0 loaded.");

const API_BASE_URL = window.location.port === "5500"
    ? "http://127.0.0.1:8000"
    : "";

const DEMOGRAPHIC_INDICATORS = {
    "SP.POP.65UP.TO.ZS": {
        title: "Population aged 65 and above",
        unit: "%"
    },
    "SP.DYN.LE00.IN": {
        title: "Life expectancy at birth",
        unit: "years"
    },
    "SP.POP.TOTL": {
        title: "Total population",
        unit: "people"
    }
};

const RISK_INDICATORS = {
    "SH.STA.DIAB.ZS": {
        title: "Diabetes prevalence",
        unit: "%",
        decimals: 2
    },
    "SH.STA.OB18.ZS": {
        title: "Prevalence of obesity",
        unit: "%",
        decimals: 2
    },
    "SH.PRV.SMOK": {
        title: "Prevalence of current tobacco use",
        unit: "%",
        decimals: 2
    },
    "EN.ATM.PM25.MC.M3": {
        title: "PM2.5 air pollution exposure",
        unit: "µg/m³",
        decimals: 2
    }
};

let riskRequestNumber = 0;
let geographyRequestNumber = 0;
let geographyCountries = [];
const geographyCache = new Map();
let assistantVisualContext = "";


// GENERAL HELPERS

async function fetchJSON(endpoint) {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        cache: "no-store"
    });

    if (!response.ok) {
        let detail = "";

        try {
            const errorBody = await response.json();
            detail = errorBody.detail || "";
        } catch {
            // Use HTTP status when response is not JSON.
        }

        throw new Error(
            detail || `Request failed: ${endpoint} (${response.status})`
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

function setActiveSection(sectionId) {
    document.querySelectorAll("[data-section-link]").forEach(link => {
        const active = link.getAttribute("href") === `#${sectionId}`;
        link.classList.toggle("active", active);
        if (active) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
    });
}

function initialiseSectionNavigation() {
    const links = [...document.querySelectorAll("[data-section-link]")];
    const sections = links
        .map(link => document.querySelector(link.getAttribute("href")))
        .filter(Boolean);
    const currentHash = window.location.hash.slice(1);
    const initialSection = sections.some(section => section.id === currentHash)
        ? currentHash
        : "overview";
    setActiveSection(initialSection);

    links.forEach(link => link.addEventListener("click", () => {
        setActiveSection(link.getAttribute("href").slice(1));
    }));

    window.addEventListener("hashchange", () => {
        const sectionId = window.location.hash.slice(1);
        if (sections.some(section => section.id === sectionId)) {
            setActiveSection(sectionId);
        }
    });

    if ("IntersectionObserver" in window) {
        const visibleSections = new Map();
        const observer = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    visibleSections.set(entry.target.id, entry.intersectionRatio);
                } else {
                    visibleSections.delete(entry.target.id);
                }
            });
            const mostVisible = [...visibleSections.entries()]
                .sort((left, right) => right[1] - left[1])[0];
            if (mostVisible) setActiveSection(mostVisible[0]);
        }, { rootMargin: "-15% 0px -65% 0px", threshold: [0, 0.1, 0.25, 0.5] });
        sections.forEach(section => observer.observe(section));
    }
}

function initialiseThemeToggle() {
    const button = document.getElementById("theme-toggle");
    const label = document.getElementById("theme-toggle-label");
    if (!button) return;

    const savedTheme = localStorage.getItem("research-dashboard-theme-v2");
    const theme = savedTheme === "light" ? "light" : "dark";
    document.documentElement.dataset.theme = theme;

    const updateButton = currentTheme => {
        const dark = currentTheme === "dark";
        button.setAttribute("aria-pressed", String(dark));
        button.setAttribute("aria-label", `Switch to ${dark ? "light" : "dark"} mode`);
        if (label) label.textContent = `${dark ? "Light" : "Dark"} mode`;
    };

    updateButton(theme);
    button.addEventListener("click", () => {
        const nextTheme = document.documentElement.dataset.theme === "dark"
            ? "light"
            : "dark";
        document.documentElement.dataset.theme = nextTheme;
        localStorage.setItem("research-dashboard-theme-v2", nextTheme);
        updatePlotTheme();
        updateButton(nextTheme);
    });
}

function updatePlotTheme() {
    if (typeof Plotly === "undefined") return;
    const dark = document.documentElement.dataset.theme === "dark";
    const textColor = dark ? "#c6cfd8" : "#657386";
    const titleColor = dark ? "#edf1f4" : "#1f2937";
    const gridColor = dark ? "rgba(185,198,210,0.12)" : "rgba(71,85,105,0.14)";
    document.querySelectorAll(".js-plotly-plot").forEach(chart => {
        Plotly.relayout(chart, {
            "font.color": textColor,
            "title.font.color": titleColor,
            "legend.font.color": textColor,
            "xaxis.color": textColor,
            "xaxis.gridcolor": gridColor,
            "yaxis.color": textColor,
            "yaxis.gridcolor": gridColor
        });
    });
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

function formatNumber(value, decimals = 0) {
    if (value === null || value === undefined || value === "") {
        return "—";
    }

    const number = Number(value);

    if (!Number.isFinite(number)) {
        return "—";
    }

    return number.toLocaleString("en-GB", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
    });
}

function getLatestRow(rows) {
    if (!rows || rows.length === 0) return null;

    return rows.reduce((latest, current) =>
        Number(current.year) > Number(latest.year)
            ? current
            : latest
    );
}

function getYearRange(rows) {
    const years = rows
        .map(row => Number(row.year))
        .filter(Number.isFinite);

    if (years.length === 0) return "—";

    return `${Math.min(...years)}–${Math.max(...years)}`;
}

function getPlotlyLayout(title, yAxisTitle) {
    return {
        title: {
            text: title,
            font: {
                color: "#1f2937",
                size: 18
            },
            x: 0.03,
            xanchor: "left"
        },
        paper_bgcolor: "rgba(0,0,0,0)",
        plot_bgcolor: "rgba(0,0,0,0)",
        font: {
            color: "#657386",
            family: "Arial, sans-serif"
        },
        xaxis: {
            title: "Year",
            gridcolor: "rgba(71,85,105,0.14)",
            zeroline: false
        },
        yaxis: {
            title: yAxisTitle,
            gridcolor: "rgba(71,85,105,0.14)",
            zeroline: false,
            separatethousands: true
        },
        legend: {
            orientation: "h",
            y: -0.22,
            font: {
                color: "#475569"
            }
        },
        margin: {
            l: 80,
            r: 30,
            t: 75,
            b: 85
        },
        hovermode: "x unified"
    };
}

function getPlotlyConfig() {
    return {
        responsive: true,
        displaylogo: false,
        modeBarButtonsToRemove: [
            "lasso2d",
            "select2d"
        ]
    };
}

function showChartMessage(chartElement, message) {
    if (!chartElement) return;

    if (typeof Plotly !== "undefined") {
        Plotly.purge(chartElement);
    }

    chartElement.innerHTML = `
        <div class="no-data-state">
            ${message}
        </div>
    `;
}

function clearChartContainer(chartElement) {
    if (!chartElement) return;

    if (typeof Plotly !== "undefined") {
        Plotly.purge(chartElement);
    }

    chartElement.innerHTML = "";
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

    setText("data-integration-status", "Research database connected");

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

    const latest = getLatestRow(result.data);

    setCardLabel("uk-indicators", "UK PREVALENCE (IHME)");
    setText("uk-indicators", formatNumber(latest.value));

    setText(
        "uk-indicators-description",
        `${latest.year} estimate · 95% interval: ${formatNumber(latest.lower_estimate)}–${formatNumber(latest.upper_estimate)}`
    );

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


// IHME COUNTRY COVERAGE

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


// IHME COUNTRY DROPDOWN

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

    const ukOption = Array.from(select.options).find(
        option => option.value === "United Kingdom"
    );

    if (ukOption) {
        select.value = "United Kingdom";
    }

    return countries;
}


// IHME CHART AXIS LABELS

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


// IHME TREND CHART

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
        showChartMessage(chartElement, "Select all chart options.");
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
            showChartMessage(
                chartElement,
                `No ${measure.toLowerCase()} data is available for ${country} using ${metric}.`
            );

            setText(
                "chart-status",
                `No ${measure.toLowerCase()} data available for ${country}.`
            );

            return;
        }

        const rows = [...result.data].sort(
            (a, b) => Number(a.year) - Number(b.year)
        );

        const years = rows.map(row => Number(row.year));

        const traces = [
            {
                x: years,
                y: rows.map(row => row.lower_estimate),
                type: "scatter",
                mode: "lines",
                line: { width: 0 },
                hoverinfo: "skip",
                showlegend: false
            },
            {
                x: years,
                y: rows.map(row => row.upper_estimate),
                type: "scatter",
                mode: "lines",
                line: { width: 0 },
                fill: "tonexty",
                fillcolor: "rgba(23, 125, 131, 0.14)",
                name: "95% uncertainty interval",
                hoverinfo: "skip"
            },
            {
                x: years,
                y: rows.map(row => row.value),
                type: "scatter",
                mode: "lines+markers",
                name: "IHME estimate",
                line: {
                    color: "#177d83",
                    width: 3
                },
                marker: {
                    size: 5
                },
                customdata: rows.map(row => [
                    row.lower_estimate,
                    row.upper_estimate
                ]),
                hovertemplate:
                    "<b>Year:</b> %{x}<br>" +
                    "<b>Estimate:</b> %{y:,.0f}<br>" +
                    "<b>Lower estimate:</b> %{customdata[0]:,.0f}<br>" +
                    "<b>Upper estimate:</b> %{customdata[1]:,.0f}" +
                    "<extra></extra>"
            }
        ];

        clearChartContainer(chartElement);

        await Plotly.react(
            chartElement,
            traces,
            getPlotlyLayout(
                `${measure} — ${country}`,
                getChartAxisLabel(measure, metric)
            ),
            getPlotlyConfig()
        );

        setText(
            "chart-status",
            `${rows.length} annual observations loaded · ${years[0]}–${years[years.length - 1]} · Source: IHME Global Burden of Disease`
        );

    } catch (error) {
        console.error("IHME chart loading error:", error);

        showChartMessage(chartElement, "Unable to load this chart.");

        setText(
            "chart-status",
            `Unable to load chart data: ${error.message}`
        );
    }
}

function initialiseChartControls() {
    document.getElementById("trend-country")
        ?.addEventListener("change", loadTrendChart);

    document.getElementById("trend-measure")
        ?.addEventListener("change", loadTrendChart);

    document.getElementById("trend-metric")
        ?.addEventListener("change", loadTrendChart);
}


// DEMOGRAPHICS COUNTRY DROPDOWN

async function populateDemographicCountryDropdown() {
    const select = document.getElementById("demographic-country");

    if (!select) return;

    setText(
        "demographic-status",
        "Loading international country data..."
    );

    const result = await fetchJSON("/api/data/world-bank/countries");
    const countries = result.countries || [];

    select.innerHTML = "";

    countries.forEach(item => {
        const option = document.createElement("option");

        option.value = item.country;
        option.textContent = item.country;

        select.appendChild(option);
    });

    select.multiple = true;
    select.size = 8;

    select.setAttribute(
        "aria-label",
        "Select countries to compare"
    );

    select.title =
        "Use Ctrl-click on Windows or Command-click on Mac to select multiple countries.";

    const ukOption = Array.from(select.options).find(
        option => option.value === "United Kingdom"
    );

    if (ukOption) {
        ukOption.selected = true;
    } else if (select.options.length > 0) {
        select.options[0].selected = true;
    }

    setText(
        "demographic-status",
        `${countries.length} countries and territories available. Use Ctrl-click (Windows) or Command-click (Mac) to select multiple countries.`
    );

    return countries;
}


// DEMOGRAPHICS COUNTRY DATA

async function fetchDemographicCountry(country, indicator) {
    const endpoint =
        `/api/data/world-bank/trends?country=${encodeURIComponent(country)}` +
        `&indicator=${encodeURIComponent(indicator)}`;

    return fetchJSON(endpoint);
}


// DEMOGRAPHICS COMPARISON CHART

async function loadDemographicChart() {
    const countrySelect = document.getElementById("demographic-country");
    const indicatorSelect = document.getElementById("demographic-indicator");

    const chartElement = document.getElementById("demographic-chart");

    if (!chartElement || !countrySelect || !indicatorSelect) return;

    if (typeof Plotly === "undefined") {
        setText(
            "demographic-status",
            "Chart library unavailable. Check your internet connection."
        );
        return;
    }

    const countries = Array.from(countrySelect.selectedOptions)
        .map(option => option.value);

    const indicator = indicatorSelect.value;
    const indicatorInfo = DEMOGRAPHIC_INDICATORS[indicator];

    if (countries.length === 0 || !indicator) {
        showChartMessage(
            chartElement,
            "Select at least one country and an indicator."
        );

        setText(
            "demographic-status",
            "Select at least one country and an indicator."
        );

        return;
    }

    setText(
        "demographic-status",
        `Loading ${indicatorInfo?.title || "demographic data"} for ${countries.length} selected countries...`
    );

    try {
        const results = await Promise.all(
            countries.map(async country => {
                try {
                    const result = await fetchDemographicCountry(
                        country,
                        indicator
                    );

                    return { country, result, error: null };

                } catch (error) {
                    return { country, result: null, error };
                }
            })
        );

        const traces = [];
        const successfulCountries = [];
        const unavailableCountries = [];

        results.forEach(({ country, result, error }) => {
            if (error || !result?.data?.length) {
                unavailableCountries.push(country);
                return;
            }

            const rows = result.data
                .filter(row =>
                    Number.isFinite(Number(row.year)) &&
                    Number.isFinite(Number(row.value))
                )
                .sort((a, b) =>
                    Number(a.year) - Number(b.year)
                );

            if (rows.length === 0) {
                unavailableCountries.push(country);
                return;
            }

            traces.push({
                x: rows.map(row => Number(row.year)),
                y: rows.map(row => Number(row.value)),
                type: "scatter",
                mode: "lines+markers",
                name: country,
                line: { width: 2.5 },
                marker: { size: 5 },
                hovertemplate:
                    "<b>Country:</b> " + country + "<br>" +
                    "<b>Year:</b> %{x}<br>" +
                    "<b>Value:</b> %{y:,.2f}" +
                    "<extra></extra>"
            });

            successfulCountries.push(country);
        });

        if (traces.length === 0) {
            showChartMessage(
                chartElement,
                "No observations were returned for the selected countries and indicator. Try another selection."
            );

            setText(
                "demographic-status",
                "No usable observations found for these selections."
            );

            return;
        }

        const allYears = traces.flatMap(trace => trace.x);

        const earliestYear = Math.min(...allYears);
        const latestYear = Math.max(...allYears);

        const readableTitle =
            indicatorInfo?.title || "Demographic trend";

        const readableUnit =
            indicatorInfo?.unit || "Reported value";

        clearChartContainer(chartElement);

        await Plotly.react(
            chartElement,
            traces,
            getPlotlyLayout(
                `${readableTitle} — International comparison`,
                readableUnit
            ),
            getPlotlyConfig()
        );

        let status =
            `${successfulCountries.length} countries plotted · ${earliestYear}–${latestYear} · Source: World Bank`;

        if (unavailableCountries.length > 0) {
            status +=
                ` · No usable observations: ${unavailableCountries.join(", ")}`;
        }

        setText("demographic-status", status);

    } catch (error) {
        console.error("Demographics comparison error:", error);

        showChartMessage(
            chartElement,
            "Unable to load demographic comparisons."
        );

        setText(
            "demographic-status",
            `Unable to load demographic comparisons: ${error.message}`
        );
    }
}

function initialiseDemographicControls() {
    document.getElementById("demographic-country")
        ?.addEventListener("change", loadDemographicChart);

    document.getElementById("demographic-indicator")
        ?.addEventListener("change", loadDemographicChart);
}


 // RISK FACTORS — WORLD BANK DATA
 
function getRiskRows(result) {
    if (Array.isArray(result)) {
        return result;
    }

    if (Array.isArray(result?.data)) {
        return result.data;
    }

    if (Array.isArray(result?.aggregates)) {
        return result.aggregates;
    }

    if (Array.isArray(result?.indicators)) {
        return result.indicators;
    }

    if (Array.isArray(result?.countries)) {
        return result.countries;
    }

    return [];
}


// LOAD RISK FACTOR INDICATORS

async function loadRiskFactorIndicators() {
    const result = await fetchJSON(
        "/api/data/risk-factors/indicators"
    );

    const indicators = getRiskRows(result);

    const select = document.getElementById("risk-indicator");

    if (!select) return indicators;

    select.innerHTML = "";

    indicators.forEach(indicator => {
        const option = document.createElement("option");

        option.value =
            indicator.indicator_code ||
            indicator.code ||
            indicator.id;

        option.textContent =
            indicator.indicator ||
            indicator.title ||
            indicator.name ||
            option.value;

        select.appendChild(option);
    });

    // Prefer diabetes as the initial selection.
    const diabetesOption = Array.from(select.options).find(
        option => option.value === "SH.STA.DIAB.ZS"
    );

    if (diabetesOption) {
        select.value = diabetesOption.value;
    }

    return indicators;
}


// LOAD COUNTRIES FOR A RISK FACTOR

async function loadRiskFactorCountries(indicator, search = "") {
    const endpoint =
        `/api/data/risk-factors/countries?indicator=${encodeURIComponent(indicator)}` +
        `&search=${encodeURIComponent(search)}`;

    const result = await fetchJSON(endpoint);

    return getRiskRows(result);
}


// POPULATE RISK FACTOR COUNTRY SELECT

async function populateRiskFactorCountries() {
    const indicator =
        document.getElementById("risk-indicator")?.value;

    const countrySelect =
        document.getElementById("risk-country");

    if (!indicator || !countrySelect) return;

    const countries = await loadRiskFactorCountries(indicator);

    countrySelect.innerHTML = "";

    countries.forEach(item => {
        const countryName =
            item.country ||
            item.name ||
            item.country_name;

        if (!countryName) return;

        const option = document.createElement("option");

        option.value = countryName;
        option.textContent = countryName;

        countrySelect.appendChild(option);
    });

    const ukOption = Array.from(countrySelect.options).find(
        option => option.value === "United Kingdom"
    );

    if (ukOption) {
        countrySelect.value = "United Kingdom";
    } else if (countrySelect.options.length > 0) {
        countrySelect.selectedIndex = 0;
    }

    return countries;
}


// SEARCH RISK FACTOR COUNTRIES

async function searchRiskFactorCountries() {
    const indicator =
        document.getElementById("risk-indicator")?.value;

    const search =
        document.getElementById("risk-country-search")?.value.trim() || "";

    const countrySelect =
        document.getElementById("risk-country");

    if (!indicator || !countrySelect) return;

    try {
        const countries = await loadRiskFactorCountries(
            indicator,
            search
        );

        const previousValue = countrySelect.value;

        countrySelect.innerHTML = "";

        countries.forEach(item => {
            const countryName =
                item.country ||
                item.name ||
                item.country_name;

            if (!countryName) return;

            const option = document.createElement("option");

            option.value = countryName;
            option.textContent = countryName;

            countrySelect.appendChild(option);
        });

        const previousOption = Array.from(
            countrySelect.options
        ).find(option => option.value === previousValue);

        if (previousOption) {
            countrySelect.value = previousValue;
        } else if (countrySelect.options.length > 0) {
            countrySelect.selectedIndex = 0;
        }

        await loadRiskFactorDashboard();

    } catch (error) {
        console.error("Risk factor country search error:", error);

        setText(
            "risk-trend-status",
            `Unable to search countries: ${error.message}`
        );
    }
}


// LOAD COUNTRY RISK FACTOR TRENDS

async function fetchRiskFactorTrends(country, indicator) {
    const endpoint =
        `/api/data/risk-factors/trends?country=${encodeURIComponent(country)}` +
        `&indicator=${encodeURIComponent(indicator)}`;

    return fetchJSON(endpoint);
}


// LOAD RISK FACTOR AGGREGATES

async function fetchRiskFactorAggregates(indicator, search = "") {
    const endpoint =
        `/api/data/risk-factors/aggregates?indicator=${encodeURIComponent(indicator)}` +
        `&search=${encodeURIComponent(search)}`;

    return fetchJSON(endpoint);
}


// LOAD AGGREGATE HISTORICAL TRENDS

async function fetchRiskFactorAggregateTrends(aggregate, indicator) {
    const endpoint =
        `/api/data/risk-factors/aggregate-trends?aggregate=${encodeURIComponent(aggregate)}` +
        `&indicator=${encodeURIComponent(indicator)}`;

    return fetchJSON(endpoint);
}


// RISK FACTOR METADATA

function getRiskFactorInfo(indicator) {
    const localInfo = RISK_INDICATORS[indicator];

    if (localInfo) {
        return localInfo;
    }

    return {
        title: indicator,
        unit: "Reported value",
        decimals: 2
    };
}


// UPDATE RISK FACTOR KPIs

function updateRiskFactorKPIs(rows, indicator) {
    const validRows = rows.filter(row =>
        Number.isFinite(Number(row.value)) &&
        Number.isFinite(Number(row.year))
    );

    if (validRows.length === 0) {
        setText("risk-latest-value", "—");
        setText("risk-observation-count", "0");
        setText("risk-year-coverage", "—");
        return;
    }

    const latest = getLatestRow(validRows);
    const info = getRiskFactorInfo(indicator);

    setText(
        "risk-latest-value",
        `${formatNumber(latest.value, info.decimals)} ${info.unit}`
    );

    setText(
        "risk-observation-count",
        formatNumber(validRows.length)
    );

    setText(
        "risk-year-coverage",
        getYearRange(validRows)
    );

    setText(
        "risk-latest-year",
        latest.year
    );
}


// COUNTRY RISK FACTOR CHART

async function loadRiskFactorCountryChart(country, indicator) {
    const chartElement =
        document.getElementById("risk-trend-chart");

    if (!chartElement) return [];

    if (typeof Plotly === "undefined") {
        showChartMessage(
            chartElement,
            "The chart library is unavailable."
        );

        return [];
    }

    const result = await fetchRiskFactorTrends(
        country,
        indicator
    );

    const rows = getRiskRows(result)
        .filter(row =>
            Number.isFinite(Number(row.year)) &&
            Number.isFinite(Number(row.value))
        )
        .sort((a, b) => Number(a.year) - Number(b.year));

    if (rows.length === 0) {
        showChartMessage(
            chartElement,
            `No historical observations are available for ${country}.`
        );

        return [];
    }

    const info = getRiskFactorInfo(indicator);

    const trace = {
        x: rows.map(row => Number(row.year)),
        y: rows.map(row => Number(row.value)),
        type: "scatter",
        mode: "lines+markers",
        name: country,
        line: {
            color: "#177d83",
            width: 3
        },
        marker: {
            size: 7
        },
        hovertemplate:
            "<b>Country:</b> " + country + "<br>" +
            "<b>Year:</b> %{x}<br>" +
            "<b>Value:</b> %{y:,.2f} " + info.unit +
            "<extra></extra>"
    };

    clearChartContainer(chartElement);

    await Plotly.react(
        chartElement,
        [trace],
        getPlotlyLayout(
            `${info.title} — ${country}`,
            info.unit
        ),
        getPlotlyConfig()
    );

    return rows;
}


// RISK FACTOR AGGREGATE DROPDOWN

async function populateRiskFactorAggregates(indicator) {
    const select =
        document.getElementById("risk-aggregate");

    if (!select) return [];

    const result = await fetchRiskFactorAggregates(indicator);

    const aggregates = getRiskRows(result);

    const previousValue = select.value;

    select.innerHTML = "";

    aggregates.forEach(item => {
        const aggregateName =
            item.aggregate ||
            item.country ||
            item.name ||
            item.code;

        if (!aggregateName) return;

        const option = document.createElement("option");

        option.value = aggregateName;
        option.textContent = aggregateName;

        select.appendChild(option);
    });

    const previousOption = Array.from(select.options).find(
        option => option.value === previousValue
    );

    if (previousOption) {
        select.value = previousValue;
    } else if (select.options.length > 0) {
        select.selectedIndex = 0;
    }

    return aggregates;
}


// AGGREGATE RISK FACTOR CHART

async function loadRiskFactorAggregateChart(
    aggregate,
    indicator
) {
    const chartElement =
        document.getElementById("risk-aggregate-chart");

    if (!chartElement) return [];

    if (typeof Plotly === "undefined") {
        showChartMessage(
            chartElement,
            "The chart library is unavailable."
        );

        return [];
    }

    const result = await fetchRiskFactorAggregateTrends(
        aggregate,
        indicator
    );

    const rows = getRiskRows(result)
        .filter(row =>
            Number.isFinite(Number(row.year)) &&
            Number.isFinite(Number(row.value))
        )
        .sort((a, b) => Number(a.year) - Number(b.year));

    if (rows.length === 0) {
        showChartMessage(
            chartElement,
            `No observations are available for ${aggregate}.`
        );

        return [];
    }

    const info = getRiskFactorInfo(indicator);

    const trace = {
        x: rows.map(row => Number(row.year)),
        y: rows.map(row => Number(row.value)),
        type: "scatter",
        mode: "lines+markers",
        name: aggregate,
        line: {
            color: "#75639a",
            width: 3
        },
        marker: {
            size: 7
        },
        hovertemplate:
            "<b>Aggregate:</b> " + aggregate + "<br>" +
            "<b>Year:</b> %{x}<br>" +
            "<b>Value:</b> %{y:,.2f} " + info.unit +
            "<extra></extra>"
    };

    clearChartContainer(chartElement);

    await Plotly.react(
        chartElement,
        [trace],
        getPlotlyLayout(
            `${info.title} — ${aggregate}`,
            info.unit
        ),
        getPlotlyConfig()
    );

    return rows;
}


// MAIN RISK FACTOR DASHBOARD

async function loadRiskFactorDashboard() {
    const requestNumber = ++riskRequestNumber;

    const indicator =
        document.getElementById("risk-indicator")?.value;

    const country =
        document.getElementById("risk-country")?.value;

    const aggregate =
        document.getElementById("risk-aggregate")?.value;

    if (!indicator) return;

    setText("risk-trend-status", "Loading risk-factor observations...");

    try {
        const countryResult = country
            ? await fetchRiskFactorTrends(country, indicator)
            : { data: [] };

        if (requestNumber !== riskRequestNumber) return;

        const countryRows = getRiskRows(countryResult);

        updateRiskFactorKPIs(countryRows, indicator);

        if (country) {
            await loadRiskFactorCountryChart(
                country,
                indicator
            );
        }

        if (requestNumber !== riskRequestNumber) return;

        if (aggregate) {
            await loadRiskFactorAggregateChart(
                aggregate,
                indicator
            );
        }

        if (requestNumber !== riskRequestNumber) return;

        const validRows = countryRows.filter(row =>
            Number.isFinite(Number(row.value)) &&
            Number.isFinite(Number(row.year))
        );

        const latest = getLatestRow(validRows);

        if (latest) {
            setText(
                "risk-trend-status",
                `${country}: ${validRows.length} observations · latest available year ${latest.year}. Source: World Bank.`
            );
        } else {
            setText(
                "risk-trend-status",
                "No observations available for this selection."
            );
        }

    } catch (error) {
        console.error("Risk factor dashboard error:", error);

        setText(
            "risk-trend-status",
            `Unable to load risk-factor data: ${error.message}`
        );
    }
}


// INITIALISE RISK FACTOR CONTROLS

async function initialiseRiskFactors() {
    const indicatorSelect =
        document.getElementById("risk-indicator");

    const countrySelect =
        document.getElementById("risk-country");

    const aggregateSelect =
        document.getElementById("risk-aggregate");

    const countrySearch =
        document.getElementById("risk-country-search");

    if (!indicatorSelect) {
        console.info(
            "Risk factor section not found on this page."
        );

        return;
    }

    await loadRiskFactorIndicators();

    await populateRiskFactorCountries();

    const indicator = indicatorSelect.value;

    if (indicator) {
        await populateRiskFactorAggregates(indicator);
    }

    indicatorSelect.addEventListener(
        "change",
        async () => {
            try {
                await populateRiskFactorCountries();

                await populateRiskFactorAggregates(
                    indicatorSelect.value
                );

                await loadRiskFactorDashboard();

            } catch (error) {
                console.error(
                    "Risk factor indicator change error:",
                    error
                );

                setText(
                    "risk-trend-status",
                    `Unable to update indicator: ${error.message}`
                );
            }
        }
    );

    countrySelect?.addEventListener(
        "change",
        loadRiskFactorDashboard
    );

    aggregateSelect?.addEventListener(
        "change",
        loadRiskFactorDashboard
    );

    countrySearch?.addEventListener(
        "input",
        debounce(searchRiskFactorCountries, 300)
    );

    await loadRiskFactorDashboard();

    console.info("Risk-factor dashboard initialised.");
}


// DEBOUNCE HELPER

function debounce(callback, delay = 300) {
    let timeout;

    return (...args) => {
        clearTimeout(timeout);

        timeout = setTimeout(
            () => callback(...args),
            delay
        );
    };
}


 // GEOGRAPHIC ANALYSIS — COUNTRY HELPERS
 
function getGeographyMeasure() {
    return document.getElementById("geo-measure")?.value || "Prevalence";
}

function getGeographyMetric() {
    return document.getElementById("geo-metric")?.value || "Number";
}

function getGeographyYear() {
    return Number(
        document.getElementById("geo-year")?.value || 2023
    );
}

function getSelectedGeographyCountries() {
    const select = document.getElementById("geo-countries");

    if (!select) return [];

    return Array.from(select.selectedOptions)
        .map(option => option.value)
        .filter(Boolean);
}

function getGeographyRows(result) {
    return Array.isArray(result?.data) ? result.data : [];
}

async function fetchIHMECountryTrend(country, measure, metric) {
    const cacheKey = `${country}|${measure}|${metric}`;

    if (geographyCache.has(cacheKey)) {
        return geographyCache.get(cacheKey);
    }

    const endpoint =
        `/api/data/ihme/trends?country=${encodeURIComponent(country)}` +
        `&measure=${encodeURIComponent(measure)}` +
        `&metric=${encodeURIComponent(metric)}`;

    const result = await fetchJSON(endpoint);

    geographyCache.set(cacheKey, result);

    return result;
}


 // GEOGRAPHIC ANALYSIS — COUNTRY LIST
 
async function initialiseGeographyCountries() {
    const select = document.getElementById("geo-countries");

    if (!select) return;

    const result = await fetchJSON("/api/data/ihme/countries");

    geographyCountries = result.countries || [];

    select.innerHTML = "";
    select.multiple = true;
    select.size = Math.min(
        10,
        Math.max(5, geographyCountries.length)
    );

    geographyCountries.forEach(item => {
        const country = item.country || item.name;

        if (!country) return;

        const option = document.createElement("option");

        option.value = country;
        option.textContent = country;

        if (country === "United Kingdom") {
            option.selected = true;
        }

        select.appendChild(option);
    });

    setText("geo-location-count", geographyCountries.length);
    setText("geo-latest-year", "2023");

    const yearSelect = document.getElementById("geo-year");

    if (yearSelect) {
        const existingYears = Array.from(yearSelect.options)
            .map(option => Number(option.value))
            .filter(Number.isFinite);

        if (existingYears.length <= 1) {
            yearSelect.innerHTML = "";

            for (let year = 2023; year >= 1990; year--) {
                const option = document.createElement("option");

                option.value = String(year);
                option.textContent = String(year);

                yearSelect.appendChild(option);
            }
        }

        yearSelect.value = "2023";
    }

    setText(
        "geo-trend-status",
        `${geographyCountries.length} countries and territories available. Select countries to compare.`
    );
}


 // GEOGRAPHIC ANALYSIS — COUNTRY RANKING DATA
 
async function fetchGeographyRankings(
    countries,
    measure,
    metric,
    year
) {
    const results = [];
    const batchSize = 8;

    for (
        let start = 0;
        start < countries.length;
        start += batchSize
    ) {
        const batch = countries.slice(
            start,
            start + batchSize
        );

        const batchResults = await Promise.all(
            batch.map(async countryItem => {
                const country =
                    countryItem.country || countryItem.name;

                if (!country) return null;

                try {
                    const result = await fetchIHMECountryTrend(
                        country,
                        measure,
                        metric
                    );

                    const row = getGeographyRows(result).find(
                        item => Number(item.year) === year
                    );

                    if (
                        !row ||
                        row.value === null ||
                        row.value === undefined ||
                        !Number.isFinite(Number(row.value))
                    ) {
                        return null;
                    }

                    return {
                        country,
                        value: Number(row.value),
                        lower: row.lower_estimate,
                        upper: row.upper_estimate,
                        year
                    };

                } catch (error) {
                    console.warn(
                        `Geography data unavailable for ${country}:`,
                        error.message
                    );

                    return null;
                }
            })
        );

        results.push(...batchResults.filter(Boolean));

        setText(
            "geo-ranking-status",
            `Checking country coverage: ${Math.min(
                start + batchSize,
                countries.length
            )} of ${countries.length} countries...`
        );
    }

    return results.sort(
        (a, b) => b.value - a.value
    );
}


 // GEOGRAPHIC ANALYSIS — COUNTRY RANKING CHART
 
async function loadGeographyRanking() {
    const chartElement =
        document.getElementById("geo-ranking-chart");

    if (!chartElement) return;

    const requestNumber = ++geographyRequestNumber;

    const measure = getGeographyMeasure();
    const metric = getGeographyMetric();
    const year = getGeographyYear();

    setText(
        "geo-selected-measure",
        measure.startsWith("DALYs") ? "DALYs" : measure
    );

    setText("geo-selected-metric", metric);

    if (typeof Plotly === "undefined") {
        setText(
            "geo-ranking-status",
            "Chart library unavailable. Check your internet connection."
        );

        return;
    }

    if (geographyCountries.length === 0) {
        showChartMessage(
            chartElement,
            "No country data is available."
        );

        return;
    }

    showChartMessage(
        chartElement,
        "Loading country rankings. This may take a little while..."
    );

    setText(
        "geo-ranking-status",
        `Loading ${measure} rankings for ${year}...`
    );

    try {
        const rankings = await fetchGeographyRankings(
            geographyCountries,
            measure,
            metric,
            year
        );

        if (requestNumber !== geographyRequestNumber) return;

        if (rankings.length === 0) {
            showChartMessage(
                chartElement,
                `No ${measure.toLowerCase()} observations were returned for ${year}.`
            );

            setText(
                "geo-ranking-status",
                `No usable country observations found for ${year}.`
            );

            return;
        }

        const topCountries = rankings
            .slice(0, 20)
            .reverse();

        const trace = {
            x: topCountries.map(item => item.value),
            y: topCountries.map(item => item.country),
            type: "bar",
            orientation: "h",
            marker: {
                color: "#177d83"
            },
            customdata: topCountries.map(item => [
                item.lower,
                item.upper
            ]),
            hovertemplate:
                "<b>%{y}</b><br>" +
                "Estimate: %{x:,.2f}<br>" +
                "Lower estimate: %{customdata[0]:,.2f}<br>" +
                "Upper estimate: %{customdata[1]:,.2f}" +
                "<extra></extra>"
        };

        const layout = getPlotlyLayout(
            `Highest 20 countries — ${measure} (${year})`,
            getChartAxisLabel(measure, metric)
        );

        layout.xaxis = {
            ...layout.xaxis,
            title: getChartAxisLabel(measure, metric)
        };

        layout.yaxis = {
            ...layout.yaxis,
            title: "Country or territory",
            automargin: true
        };

        layout.margin = {
            l: 150,
            r: 30,
            t: 75,
            b: 65
        };

        layout.showlegend = false;

        clearChartContainer(chartElement);

        await Plotly.react(
            chartElement,
            [trace],
            layout,
            getPlotlyConfig()
        );

        if (requestNumber !== geographyRequestNumber) return;

        setText(
            "geo-ranking-status",
            `${rankings.length} countries with observations · ${year} · Showing the 20 highest values · Source: IHME GBD`
        );

        setText(
            "geo-ranking-description",
            `Ranking of countries and territories by ${measure.toLowerCase()} (${metric}) in ${year}. Only locations with a reported observation are included.`
        );

    } catch (error) {
        if (requestNumber !== geographyRequestNumber) return;

        console.error("Geography ranking error:", error);

        showChartMessage(
            chartElement,
            "Unable to load country rankings."
        );

        setText(
            "geo-ranking-status",
            `Unable to load rankings: ${error.message}`
        );
    }
}


 // GEOGRAPHIC ANALYSIS — HISTORICAL COUNTRY COMPARISON
 
async function loadGeographyTrends() {
    const chartElement =
        document.getElementById("geo-trend-chart");

    if (!chartElement) return;

    const measure = getGeographyMeasure();
    const metric = getGeographyMetric();

    const countries = getSelectedGeographyCountries();

    if (typeof Plotly === "undefined") {
        setText(
            "geo-trend-status",
            "Chart library unavailable. Check your internet connection."
        );

        return;
    }

    if (countries.length === 0) {
        showChartMessage(
            chartElement,
            "Select at least one country to compare historical trends."
        );

        setText(
            "geo-trend-status",
            "No countries selected."
        );

        return;
    }

    setText(
        "geo-trend-status",
        `Loading historical ${measure.toLowerCase()} trends for ${countries.length} selected countries...`
    );

    try {
        const results = await Promise.all(
            countries.map(async country => {
                try {
                    const result = await fetchIHMECountryTrend(
                        country,
                        measure,
                        metric
                    );

                    return {
                        country,
                        rows: getGeographyRows(result)
                    };

                } catch (error) {
                    return {
                        country,
                        rows: [],
                        error
                    };
                }
            })
        );

        const traces = [];
        const unavailable = [];

        results.forEach(({ country, rows }) => {
            const validRows = rows
                .filter(row =>
                    Number.isFinite(Number(row.year)) &&
                    row.value !== null &&
                    row.value !== undefined &&
                    Number.isFinite(Number(row.value))
                )
                .sort(
                    (a, b) => Number(a.year) - Number(b.year)
                );

            if (validRows.length === 0) {
                unavailable.push(country);
                return;
            }

            traces.push({
                x: validRows.map(row => Number(row.year)),
                y: validRows.map(row => Number(row.value)),
                type: "scatter",
                mode: "lines+markers",
                name: country,
                line: {
                    width: 2.5
                },
                marker: {
                    size: 5
                },
                hovertemplate:
                    `<b>${country}</b><br>` +
                    "Year: %{x}<br>" +
                    "Estimate: %{y:,.2f}" +
                    "<extra></extra>"
            });
        });

        if (traces.length === 0) {
            showChartMessage(
                chartElement,
                "No historical observations were returned for these countries."
            );

            setText(
                "geo-trend-status",
                "No usable historical observations found."
            );

            return;
        }

        const allYears = traces.flatMap(
            trace => trace.x
        );

        const earliestYear = Math.min(...allYears);
        const latestYear = Math.max(...allYears);

        clearChartContainer(chartElement);

        await Plotly.react(
            chartElement,
            traces,
            getPlotlyLayout(
                `${measure} — Country comparison`,
                getChartAxisLabel(measure, metric)
            ),
            getPlotlyConfig()
        );

        let status =
            `${traces.length} countries plotted · ${earliestYear}–${latestYear} · Source: IHME GBD`;

        if (unavailable.length > 0) {
            status +=
                ` · No usable observations: ${unavailable.join(", ")}`;
        }

        setText("geo-trend-status", status);

    } catch (error) {
        console.error("Geography trend error:", error);

        showChartMessage(
            chartElement,
            "Unable to load historical country comparisons."
        );

        setText(
            "geo-trend-status",
            `Unable to load country trends: ${error.message}`
        );
    }
}


 // GEOGRAPHIC ANALYSIS — COUNTRY SEARCH
 
function filterGeographyCountries() {
    const search = (
        document.getElementById("geo-country-search")?.value || ""
    ).trim().toLowerCase();

    const select =
        document.getElementById("geo-countries");

    if (!select) return;

    const selected = new Set(
        Array.from(select.selectedOptions)
            .map(option => option.value)
    );

    select.innerHTML = "";

    geographyCountries
        .filter(item => {
            const name = item.country || item.name || "";

            return name.toLowerCase().includes(search);
        })
        .forEach(item => {
            const country = item.country || item.name;

            if (!country) return;

            const option = document.createElement("option");

            option.value = country;
            option.textContent = country;
            option.selected = selected.has(country);

            select.appendChild(option);
        });

    setText(
        "geo-trend-status",
        `${select.options.length} matching countries. Select countries to compare.`
    );
}


 // GEOGRAPHIC ANALYSIS — EVENT LISTENERS
 
function initialiseGeographyControls() {
    const measure =
        document.getElementById("geo-measure");

    const metric =
        document.getElementById("geo-metric");

    const year =
        document.getElementById("geo-year");

    const countries =
        document.getElementById("geo-countries");

    const search =
        document.getElementById("geo-country-search");

    measure?.addEventListener("change", () => {
        loadGeographyRanking();
        loadGeographyTrends();
    });

    metric?.addEventListener("change", () => {
        loadGeographyRanking();
        loadGeographyTrends();
    });

    year?.addEventListener(
        "change",
        loadGeographyRanking
    );

    countries?.addEventListener(
        "change",
        loadGeographyTrends
    );

    search?.addEventListener(
        "input",
        debounce(filterGeographyCountries, 250)
    );
}


 // GEOGRAPHIC ANALYSIS — INITIALISATION
 
async function initialiseGeography() {
    if (!document.getElementById("geo-ranking-chart")) {
        console.info(
            "Geography section not found on this page."
        );

        return;
    }

    initialisePracticeMap();

    try {
        await initialiseGeographyCountries();

        initialiseGeographyControls();

        await Promise.all([
            loadGeographyRanking(),
            loadGeographyTrends()
        ]);

        console.info(
            "Geographic analysis successfully initialised."
        );

    } catch (error) {
        console.error(
            "Geography initialisation error:",
            error
        );

        setText(
            "geo-ranking-status",
            `Geography could not be initialised: ${error.message}`
        );

        setText(
            "geo-trend-status",
            "Geographic trend data is currently unavailable."
        );
    }
}


 // NHS GP PRACTICE MAP
 
let practiceMap = null;
let practiceMapAreas = [];
const practiceAreaLayers = new Map();

function escapeMapHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function mapNumber(value, decimals = 0) {
    if (value === null || value === undefined || value === "") return "Not available";
    const number = Number(value);
    return Number.isFinite(number)
        ? number.toLocaleString("en-GB", { maximumFractionDigits: decimals })
        : "Not available";
}

function mapRateColor(rate, thresholds) {
    if (rate === null || rate === undefined || rate === "") return "#87939e";
    if (!Number.isFinite(Number(rate))) return "#87939e";
    if (Number(rate) <= thresholds.low) return "#2b9b70";
    if (Number(rate) <= thresholds.high) return "#d4a72c";
    return "#d6534f";
}

function practiceMapTooltip(area) {
    const rows = [
        ["Area type", area.level === "GOR" ? "NHS region" : area.level === "UTLA" ? "Upper-tier authority" : "Local authority"],
        ["GP practices represented", mapNumber(area.practice_count)],
        ["Patients on GP dementia registers · all ages", mapNumber(area.registered_total_practices)],
        ["Recorded aged 65+ · GP practice totals", mapNumber(area.registered_65_plus_practices)],
        ["Recorded before age 65 · GP practice totals", mapNumber(area.young_onset_practices)],
        ["Registered patient list · aged 65+", mapNumber(area.patients_65_plus)],
        ["Registered patient list · under 65", mapNumber(area.patients_under_65)],
        ["Register share of total practice list", area.practice_register_rate == null ? "Not available" : `${mapNumber(area.practice_register_rate, 2)}%`],
        ["Care plans received · reporting year", mapNumber(area.care_plans_received)],
        ["Care plans declined · reporting year", mapNumber(area.care_plans_declined)],
        ["Medication reviews · reporting year", mapNumber(area.medication_reviews)],
        ["NHS estimated diagnosis rate · age 65+", area.diagnosis_rate_65_plus == null ? "Not available" : `${mapNumber(area.diagnosis_rate_65_plus, 1)}%`],
        ["NHS registered patients · age 65+", mapNumber(area.registered_65_plus_source)],
        ["NHS estimate of dementia · age 65+", mapNumber(area.estimated_65_plus)],
        ["NHS 65+ rate interval", area.rate_lower == null || area.rate_upper == null ? "Not available" : `${mapNumber(area.rate_lower, 1)}%–${mapNumber(area.rate_upper, 1)}%`]
    ];
    return `<strong class="practice-tooltip-title">${escapeMapHtml(area.name)}</strong>${rows.map(([label, value]) => `<span class="practice-tooltip-row"><span>${escapeMapHtml(label)}</span><b>${escapeMapHtml(value)}</b></span>`).join("")}`;
}

function renderPracticeMapLegend(thresholds, maxCount) {
    const legend = document.getElementById("practice-map-legend");
    if (!legend) return;
    legend.innerHTML = `
        <span class="practice-map-legend-item"><i class="practice-map-swatch" style="background:#2b9b70"></i>Lower rate ≤ ${mapNumber(thresholds.low, 1)}%</span>
        <span class="practice-map-legend-item"><i class="practice-map-swatch" style="background:#d4a72c"></i>Middle rate ${mapNumber(thresholds.low, 1)}–${mapNumber(thresholds.high, 1)}%</span>
        <span class="practice-map-legend-item"><i class="practice-map-swatch" style="background:#d6534f"></i>Higher rate &gt; ${mapNumber(thresholds.high, 1)}%</span>
        <span class="practice-map-legend-item">Colour bands show relative thirds of mapped rates, not clinical thresholds.</span>
        <span class="practice-map-legend-item"><span class="practice-map-size-key"><span style="width:10px;height:10px"></span><span style="width:18px;height:18px"></span><span style="width:26px;height:26px"></span></span>Circle size = dementia register count (largest area: ${mapNumber(maxCount)})</span>`;
}

function setPracticeMapAreaOptions(searchText = "") {
    const select = document.getElementById("practice-map-area");
    if (!select) return;
    const previous = select.value;
    const query = searchText.trim().toLocaleLowerCase("en-GB");
    const areas = practiceMapAreas.filter(area => !query || area.name.toLocaleLowerCase("en-GB").includes(query));
    select.replaceChildren(new Option("All mapped areas", ""));
    areas.forEach(area => select.add(new Option(`${area.name} · ${area.level === "GOR" ? "region" : area.level === "UTLA" ? "upper tier" : "local authority"}`, area.map_key)));
    if (areas.some(area => area.map_key === previous)) select.value = previous;
}

function focusPracticeMapArea(mapKey) {
    if (!practiceMap || !mapKey) return;
    practiceAreaLayers.forEach(marker => marker.setStyle({
        color: "#f7fafc",
        weight: 1.5,
        fillOpacity: 0.82
    }));
    const area = practiceMapAreas.find(item => item.map_key === mapKey);
    const marker = practiceAreaLayers.get(mapKey);
    if (!area || !marker) return;
    marker.setStyle({ color: "#111827", weight: 4, fillOpacity: 0.96 });
    marker.bringToFront();
    practiceMap.setView([area.latitude, area.longitude], Math.max(practiceMap.getZoom(), 9));
    marker.openTooltip();
    const select = document.getElementById("practice-map-area");
    if (select) select.value = mapKey;
}

function initialisePracticeTrendSelector() {
    const select = document.getElementById("practice-trend-areas");
    if (!select) return;
    select.replaceChildren();
    const defaults = ["London", "Leeds", "Kingston upon Hull, City of"];
    practiceMapAreas.forEach(area => {
        const option = new Option(`${area.name} · ${area.level === "GOR" ? "region" : area.level === "UTLA" ? "upper tier" : "local authority"}`, area.map_key);
        option.selected = defaults.includes(area.name);
        select.add(option);
    });
    if (!select.selectedOptions.length) {
        [...select.options].slice(0, 3).forEach(option => { option.selected = true; });
    }
    if (!select.dataset.bound) {
        select.addEventListener("change", loadPracticeAreaTrends);
        select.dataset.bound = "true";
    }
    loadPracticeAreaTrends();
}

async function loadPracticeAreaTrends() {
    const select = document.getElementById("practice-trend-areas");
    const status = document.getElementById("practice-local-trend-status");
    const chart = document.getElementById("practice-local-trend-chart");
    if (!select || !chart) return;
    const areaKeys = [...select.selectedOptions].map(option => option.value);
    if (!areaKeys.length) {
        if (status) status.textContent = "Select one or more mapped areas to display their historical trend.";
        return;
    }
    if (areaKeys.length > 6) {
        if (status) status.textContent = "Select up to six areas to compare.";
        return;
    }
    if (status) status.textContent = "Loading the selected Fingertips local-area trends…";
    try {
        const params = new URLSearchParams();
        areaKeys.forEach(key => params.append("area_keys", key));
        const response = await fetchJSON(`/api/data/nhs/local-area-trends?${params.toString()}`);
        const groups = new Map();
        (response.rows || []).forEach(row => {
            if (!groups.has(row.area_key)) groups.set(row.area_key, []);
            groups.get(row.area_key).push(row);
        });
        const traces = [...groups.entries()].map(([key, rows]) => {
            rows.sort((a, b) => a.time_period_sort - b.time_period_sort);
            return {
                type: "scatter",
                mode: "lines+markers",
                name: response.areas[key] || key,
                x: rows.map(row => row.time_period),
                y: rows.map(row => Number(row.value)),
                customdata: rows.map(row => [row.count, row.denominator, row.subareas_included]),
                line: { width: 2.5 },
                marker: { size: 6 },
                hovertemplate: "<b>%{fullData.name}</b><br>%{x}<br>Recorded prevalence: %{y:.2f}%<br>Registered cases: %{customdata[0]:,.0f}<br>Registered population: %{customdata[1]:,.0f}<br>Areas combined: %{customdata[2]}<extra></extra>"
            };
        });
        await Plotly.react(
            chart,
            traces,
            {
                ...getPlotlyLayout("Recorded dementia prevalence by local area", "Recorded prevalence (%)"),
                hovermode: "closest",
                legend: { orientation: "h", y: -0.24 }
            },
            getPlotlyConfig()
        );
        const periodLabels = new Map();
        (response.rows || []).forEach(row => periodLabels.set(row.time_period_sort, row.time_period));
        const periods = [...periodLabels.entries()].sort((a, b) => a[0] - b[0]);
        const years = periods.length
            ? `${periods[0][1]}–${periods[periods.length - 1][1]}`
            : "no matching years";
        if (status) status.textContent = `${response.indicator}: ${traces.length} selected area series, ${years}. Hover a point to see the recorded count and registered-population denominator.`;
    } catch (error) {
        console.error("Local Fingertips trend could not be loaded:", error);
        if (status) status.textContent = `Local trend data could not be loaded: ${error.message}`;
    }
}

async function initialisePracticeMap() {
    const mapElement = document.getElementById("nhs-practice-map");
    if (!mapElement) return;
    const status = document.getElementById("practice-map-status");
    if (typeof L === "undefined") {
        if (status) status.textContent = "The map library could not load. Check your internet connection and refresh the page.";
        return;
    }

    if (!practiceMap) {
        practiceMap = L.map(mapElement, { scrollWheelZoom: false }).setView([53.8, -2.7], 6);
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 18,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>'
        }).addTo(practiceMap);
    }

    if (status) status.textContent = "Locating GP practice postcodes and preparing area summaries. The first map load may take a little longer.";
    try {
        const response = await fetchJSON("/api/data/nhs/practice-map");
        practiceMapAreas = response.areas || [];
        practiceAreaLayers.clear();
        practiceMap.eachLayer(layer => {
            if (layer instanceof L.CircleMarker) practiceMap.removeLayer(layer);
        });

        const rates = practiceMapAreas
            .filter(area => area.diagnosis_rate_65_plus !== null)
            .map(area => Number(area.diagnosis_rate_65_plus))
            .filter(Number.isFinite)
            .sort((a, b) => a - b);
        const quantile = fraction => rates.length
            ? rates[Math.min(rates.length - 1, Math.floor((rates.length - 1) * fraction))]
            : 0;
        const thresholds = { low: quantile(1 / 3), high: quantile(2 / 3) };
        const maxCount = Math.max(1, ...practiceMapAreas.map(area => Number(area.registered_total_practices) || 0));
        renderPracticeMapLegend(thresholds, maxCount);

        practiceMapAreas.forEach(area => {
            const count = Number(area.registered_total_practices) || 0;
            const radius = 6 + 23 * Math.sqrt(count / maxCount);
            const marker = L.circleMarker([area.latitude, area.longitude], {
                radius,
                color: "#f7fafc",
                weight: 1.5,
                opacity: 0.95,
                fillColor: mapRateColor(area.diagnosis_rate_65_plus, thresholds),
                fillOpacity: 0.82
            }).addTo(practiceMap);
            marker.bindTooltip(practiceMapTooltip(area), {
                direction: "top",
                sticky: true,
                opacity: 0.98,
                className: "practice-map-tooltip"
            });
            marker.bindPopup(practiceMapTooltip(area), { maxWidth: 420 });
            marker.on("click", () => focusPracticeMapArea(area.map_key));
            practiceAreaLayers.set(area.map_key, marker);
        });

        setPracticeMapAreaOptions();
        initialisePracticeTrendSelector();
        const search = document.getElementById("practice-map-search");
        const select = document.getElementById("practice-map-area");
        search?.addEventListener("input", () => {
            const query = search.value.trim().toLocaleLowerCase("en-GB");
            setPracticeMapAreaOptions(search.value);
            if (query.length < 2) return;
            const matches = practiceMapAreas.filter(area => area.name.toLocaleLowerCase("en-GB").includes(query));
            const exact = matches.find(area => area.name.toLocaleLowerCase("en-GB") === query);
            const match = exact || (matches.length === 1 ? matches[0] : null);
            if (match) focusPracticeMapArea(match.map_key);
        });
        if (search?.value.trim()) {
            const query = search.value.trim().toLocaleLowerCase("en-GB");
            setPracticeMapAreaOptions(search.value);
            const matches = practiceMapAreas.filter(area => area.name.toLocaleLowerCase("en-GB").includes(query));
            const exact = matches.find(area => area.name.toLocaleLowerCase("en-GB") === query);
            const match = exact || (matches.length === 1 ? matches[0] : null);
            if (match) focusPracticeMapArea(match.map_key);
        }
        select?.addEventListener("change", () => {
            if (!select.value) {
                practiceAreaLayers.forEach(marker => marker.setStyle({ color: "#f7fafc", weight: 1.5, fillOpacity: 0.82 }));
                practiceMap.fitBounds(practiceMapAreas.map(area => [area.latitude, area.longitude]), { padding: [25, 25] });
                return;
            }
            focusPracticeMapArea(select.value);
        });

        if (practiceMapAreas.length) {
            practiceMap.fitBounds(practiceMapAreas.map(area => [area.latitude, area.longitude]), { padding: [25, 25] });
        }
        window.setTimeout(() => practiceMap?.invalidateSize(), 250);
        if (status) status.textContent = `Mapped ${mapNumber(response.geocoded_practices)} GP practices across ${mapNumber(response.area_count)} areas. Practice measures: ${response.date || "date unavailable"}; diagnosis-rate estimates: ${response.rate_date || "date unavailable"}. Hover or select a circle for details.`;
    } catch (error) {
        console.error("NHS GP practice map could not be loaded:", error);
        if (status) status.textContent = `The GP practice map could not be loaded: ${error.message}`;
    }
}


 // MORTALITY & IMPACT
 
function mortalityMeasureLabel() {
    return document.getElementById("mortality-measure")?.value || "Deaths";
}

function mortalityMetricLabel() {
    return document.getElementById("mortality-metric")?.value || "Number";
}

function formatMortalityValue(value, decimals = 0) {
    const number = Number(value);
    return Number.isFinite(number)
        ? number.toLocaleString(undefined, { maximumFractionDigits: decimals })
        : "—";
}

async function loadMortalityImpact() {
    const chart = document.getElementById("mortality-chart");
    if (!chart) return;

    const country = document.getElementById("mortality-country")?.value || "United Kingdom";
    const measure = mortalityMeasureLabel();
    const metric = mortalityMetricLabel();

    if (typeof Plotly === "undefined") {
        setText("mortality-status", "Chart library unavailable. Check your internet connection.");
        return;
    }

    setText("mortality-status", `Loading ${measure} data for ${country}...`);
    try {
        const result = await fetchJSON(
            `/api/data/ihme/trends?country=${encodeURIComponent(country)}` +
            `&measure=${encodeURIComponent(measure)}&metric=${encodeURIComponent(metric)}`
        );
        const rows = (Array.isArray(result.data) ? result.data : [])
            .filter(row => Number.isFinite(Number(row.year)) && Number.isFinite(Number(row.value)))
            .sort((a, b) => Number(a.year) - Number(b.year));

        if (rows.length === 0) {
            showChartMessage(chart, `No ${measure.toLowerCase()} observations are available for ${country} using ${metric.toLowerCase()}.`);
            ["mortality-latest", "mortality-change", "mortality-interval", "mortality-period"].forEach(id => setText(id, "—"));
            setText("mortality-status", `No usable ${measure.toLowerCase()} observations found for ${country}.`);
            return;
        }

        const first = rows[0];
        const latest = rows[rows.length - 1];
        const firstValue = Number(first.value);
        const latestValue = Number(latest.value);
        const change = firstValue === 0 ? null : ((latestValue - firstValue) / Math.abs(firstValue)) * 100;
        const lower = Number(latest.lower_estimate);
        const upper = Number(latest.upper_estimate);
        const isRate = metric.toLowerCase() === "rate";
        const unit = isRate ? " per 100,000" : "";

        setText("mortality-latest", formatMortalityValue(latestValue, isRate ? 2 : 0));
        setText("mortality-latest-description", `${country} · ${latest.year} · ${metric.toLowerCase()} ${measure.toLowerCase()}${unit}`);
        setText("mortality-change", change === null ? "—" : `${change > 0 ? "+" : ""}${change.toFixed(1)}%`);
        setText("mortality-change-description", change === null
            ? `Cannot calculate change from a zero value in ${first.year}`
            : `${first.year} to ${latest.year} · ${formatMortalityValue(firstValue, isRate ? 2 : 0)} to ${formatMortalityValue(latestValue, isRate ? 2 : 0)}`);
        setText("mortality-interval", Number.isFinite(lower) && Number.isFinite(upper)
            ? `${formatMortalityValue(lower, isRate ? 2 : 0)}–${formatMortalityValue(upper, isRate ? 2 : 0)}`
            : "Not available");
        setText("mortality-interval-description", `Latest ${latest.year} estimate · IHME uncertainty interval`);
        setText("mortality-period", `${first.year}–${latest.year}`);
        setText("mortality-observations", `${rows.length} annual observations · ${country}`);

        const years = rows.map(row => Number(row.year));
        const traces = [];
        const lows = rows.map(row => Number(row.lower_estimate));
        const highs = rows.map(row => Number(row.upper_estimate));
        if (lows.every(Number.isFinite) && highs.every(Number.isFinite)) {
            traces.push({ x: years, y: highs, type: "scatter", mode: "lines", line: { width: 0 }, hoverinfo: "skip", showlegend: false });
            traces.push({ x: years, y: lows, type: "scatter", mode: "lines", line: { width: 0 }, fill: "tonexty", fillcolor: "rgba(23, 125, 131, 0.14)", hoverinfo: "skip", showlegend: false });
        }
        traces.push({
            x: years,
            y: rows.map(row => Number(row.value)),
            type: "scatter",
            mode: "lines+markers",
            name: measure.startsWith("DALYs") ? "DALYs" : measure,
            line: { color: "#177d83", width: 3 },
            marker: { size: 5 },
            hovertemplate: "Year: %{x}<br>Estimate: %{y:,.2f}<extra></extra>"
        });

        clearChartContainer(chart);
        await Plotly.react(
            chart,
            traces,
            getPlotlyLayout(`${measure.startsWith("DALYs") ? "DALYs" : measure} over time — ${country}`, `${metric}${unit}`),
            getPlotlyConfig()
        );
        setText("mortality-status", `${rows.length} annual estimates · ${first.year}–${latest.year} · Shaded band shows the IHME uncertainty interval · Source: IHME GBD`);
    } catch (error) {
        console.error("Mortality and impact error:", error);
        showChartMessage(chart, "Unable to load mortality and impact data.");
        setText("mortality-status", `Mortality and impact data unavailable: ${error.message}`);
    }
}

async function initialiseMortalityImpact() {
    const countrySelect = document.getElementById("mortality-country");
    if (!countrySelect) return;

    const result = await fetchJSON("/api/data/ihme/countries");
    const countries = result.countries || [];
    countrySelect.innerHTML = "";
    countries.forEach(item => {
        const name = item.country || item.name;
        if (!name) return;
        const option = document.createElement("option");
        option.value = name;
        option.textContent = name;
        countrySelect.appendChild(option);
    });
    if (countries.some(item => item.country === "United Kingdom")) {
        countrySelect.value = "United Kingdom";
    }

    countrySelect.addEventListener("change", loadMortalityImpact);
    document.getElementById("mortality-measure")?.addEventListener("change", loadMortalityImpact);
    document.getElementById("mortality-metric")?.addEventListener("change", loadMortalityImpact);
    await loadMortalityImpact();
}


 // FUTURE PREVALENCE TREND PROJECTION
 
function fitLinearProjection(rows) {
    const meanYear = rows.reduce((sum, row) => sum + Number(row.year), 0) / rows.length;
    const meanValue = rows.reduce((sum, row) => sum + Number(row.value), 0) / rows.length;
    let numerator = 0;
    let denominator = 0;

    rows.forEach(row => {
        const yearDifference = Number(row.year) - meanYear;
        numerator += yearDifference * (Number(row.value) - meanValue);
        denominator += yearDifference ** 2;
    });

    const slope = denominator === 0 ? 0 : numerator / denominator;
    return {
        slope,
        intercept: meanValue - slope * meanYear,
        predict: year => Math.max(0, slope * year + (meanValue - slope * meanYear))
    };
}

function formatProjectionValue(value, metric) {
    return Number(value).toLocaleString(undefined, {
        maximumFractionDigits: metric === "Rate" ? 2 : 0
    });
}

async function loadPrevalenceProjection() {
    const chart = document.getElementById("projection-chart");
    if (!chart) return;

    const country = document.getElementById("projection-country")?.value || "United Kingdom";
    const metric = document.getElementById("projection-metric")?.value || "Number";
    const windowSetting = document.getElementById("projection-window")?.value || "20";
    const horizon = Number(document.getElementById("projection-horizon")?.value || 2050);

    if (typeof Plotly === "undefined") {
        setText("projection-status", "Chart library unavailable. Check your internet connection.");
        return;
    }

    setText("projection-status", `Loading historical prevalence for ${country}...`);
    try {
        const result = await fetchJSON(
            `/api/data/ihme/trends?country=${encodeURIComponent(country)}` +
            `&measure=Prevalence&metric=${encodeURIComponent(metric)}`
        );
        const observations = (Array.isArray(result.data) ? result.data : [])
            .filter(row => Number.isFinite(Number(row.year)) && Number.isFinite(Number(row.value)))
            .sort((a, b) => Number(a.year) - Number(b.year));

        if (observations.length < 2) {
            showChartMessage(chart, `At least two historical prevalence estimates are needed for ${country}.`);
            setText("projection-status", `Insufficient historical data for ${country}.`);
            return;
        }

        const latest = observations[observations.length - 1];
        const count = windowSetting === "all"
            ? observations.length
            : Math.min(Number(windowSetting), observations.length);
        const training = observations.slice(-count);
        const model = fitLinearProjection(training);
        const forecast = [];
        for (let year = Number(latest.year) + 1; year <= horizon; year += 1) {
            forecast.push({ year, value: model.predict(year) });
        }

        if (horizon < Number(latest.year)) {
            setText("projection-status", `The selected horizon (${horizon}) is earlier than the latest observed year (${latest.year}). Choose a later horizon.`);
            return;
        }

        const projectedValue = horizon === Number(latest.year)
            ? Number(latest.value)
            : model.predict(horizon);
        const change = Number(latest.value) === 0
            ? null
            : ((projectedValue - Number(latest.value)) / Math.abs(Number(latest.value))) * 100;
        const slopeLabel = `${model.slope > 0 ? "+" : ""}${formatProjectionValue(model.slope, metric)}`;
        const windowLabel = windowSetting === "all" ? "all available years" : `latest ${count} years`;

        setText("projection-estimate", formatProjectionValue(projectedValue, metric));
        setText("projection-estimate-description", `${country} · ${horizon} · ${metric === "Rate" ? "IHME reported rate" : "estimated people"}`);
        setText("projection-change", change === null ? "—" : `${change > 0 ? "+" : ""}${change.toFixed(1)}%`);
        setText("projection-change-description", `${latest.year} observed to ${horizon} projected · ${formatProjectionValue(Number(latest.value), metric)} to ${formatProjectionValue(projectedValue, metric)}`);
        setText("projection-data-year", latest.year);
        setText("projection-observation-count", `${observations.length} annual IHME estimates · ${country}`);
        setText("projection-slope", slopeLabel);
        setText("projection-slope-description", `${metric === "Rate" ? "rate" : "people"} per year · fitted to ${windowLabel}`);

        const traces = [{
            x: observations.map(row => Number(row.year)),
            y: observations.map(row => Number(row.value)),
            type: "scatter",
            mode: "lines",
            name: "Observed IHME estimate",
            line: { color: "#177d83", width: 3 },
            hovertemplate: "Year: %{x}<br>Observed: %{y:,.2f}<extra></extra>"
        }];
        if (forecast.length > 0) {
            traces.push({
                x: [Number(latest.year), ...forecast.map(row => row.year)],
                y: [Number(latest.value), ...forecast.map(row => row.value)],
                type: "scatter",
                mode: "lines",
                name: "Linear trend extension",
                line: { color: "#75639a", width: 3, dash: "dot" },
                hovertemplate: "Year: %{x}<br>Trend extension: %{y:,.2f}<extra></extra>"
            });
        }

        clearChartContainer(chart);
        await Plotly.react(
            chart,
            traces,
            getPlotlyLayout(
                `Prevalence trend extension — ${country}`,
                getChartAxisLabel("Prevalence", metric)
            ),
            getPlotlyConfig()
        );
        setText("projection-status", `Observed: ${observations[0].year}–${latest.year} · Trend fitted to ${windowLabel} · Extension to ${horizon} · No forecast uncertainty interval · Source: IHME GBD historical estimates`);
    } catch (error) {
        console.error("Prevalence projection error:", error);
        showChartMessage(chart, "Unable to load historical prevalence data.");
        setText("projection-status", `Projection unavailable: ${error.message}`);
    }
}

async function initialisePrevalenceProjection() {
    const countrySelect = document.getElementById("projection-country");
    if (!countrySelect) return;

    const result = await fetchJSON("/api/data/ihme/countries");
    const countries = result.countries || [];
    countrySelect.innerHTML = "";
    countries.forEach(item => {
        const name = item.country || item.name;
        if (!name) return;
        const option = document.createElement("option");
        option.value = name;
        option.textContent = name;
        countrySelect.appendChild(option);
    });
    if (countries.some(item => item.country === "United Kingdom")) {
        countrySelect.value = "United Kingdom";
    }

    ["projection-country", "projection-metric", "projection-window", "projection-horizon"]
        .forEach(id => document.getElementById(id)?.addEventListener("change", loadPrevalenceProjection));
    await loadPrevalenceProjection();
}


 // DATA EXPLORER
 
const dataExplorerState = {
    dataset: "",
    page: 1,
    pageSize: 25,
    search: "",
    columns: [],
    rows: [],
    requestId: 0
};

function renderDataExplorerRows(columns, rows) {
    const head = document.getElementById("data-explorer-head");
    const body = document.getElementById("data-explorer-body");
    if (!head || !body) return;

    head.replaceChildren();
    body.replaceChildren();

    if (!columns.length || !rows.length) {
        const emptyRow = document.createElement("tr");
        const emptyCell = document.createElement("td");
        emptyCell.className = "table-empty";
        emptyCell.colSpan = Math.max(columns.length, 1);
        emptyCell.textContent = columns.length
            ? "No records match this search."
            : "No columns are available for this dataset.";
        emptyRow.appendChild(emptyCell);
        body.appendChild(emptyRow);
        return;
    }

    const headerRow = document.createElement("tr");
    columns.forEach(column => {
        const heading = document.createElement("th");
        heading.scope = "col";
        heading.textContent = column.replaceAll("_", " ");
        headerRow.appendChild(heading);
    });
    head.appendChild(headerRow);

    rows.forEach(row => {
        const tableRow = document.createElement("tr");
        columns.forEach(column => {
            const cell = document.createElement("td");
            const value = row[column];
            cell.textContent = value === null || value === undefined
                ? "—"
                : typeof value === "object"
                    ? JSON.stringify(value)
                    : String(value);
            tableRow.appendChild(cell);
        });
        body.appendChild(tableRow);
    });
}

async function loadDataExplorerPage() {
    if (!dataExplorerState.dataset) return;
    const requestId = ++dataExplorerState.requestId;
    const status = document.getElementById("data-explorer-status");
    setText("data-explorer-status", "Loading records…");

    const query = new URLSearchParams({
        dataset: dataExplorerState.dataset,
        search: dataExplorerState.search,
        page: String(dataExplorerState.page),
        page_size: String(dataExplorerState.pageSize)
    });

    try {
        const result = await fetchJSON(`/api/data/explorer?${query}`);
        if (requestId !== dataExplorerState.requestId) return;

        dataExplorerState.columns = result.columns || [];
        dataExplorerState.rows = result.rows || [];
        renderDataExplorerRows(dataExplorerState.columns, dataExplorerState.rows);

        const filtered = Number(result.filtered_records) || 0;
        const total = Number(result.total_records) || 0;
        const firstRecord = filtered === 0
            ? 0
            : ((result.page - 1) * result.page_size) + 1;
        const lastRecord = Math.min(result.page * result.page_size, filtered);
        const pageCount = Math.max(1, Math.ceil(filtered / result.page_size));

        setText(
            "data-explorer-summary",
            `Showing ${formatNumber(firstRecord)}–${formatNumber(lastRecord)} of ` +
            `${formatNumber(filtered)} matching rows · ${formatNumber(total)} total records · ` +
            `${dataExplorerState.columns.length} fields`
        );
        setText("data-explorer-page-label", `Page ${result.page} of ${pageCount}`);
        setText("data-explorer-status", "");

        const previous = document.getElementById("data-explorer-previous");
        const next = document.getElementById("data-explorer-next");
        const exportButton = document.getElementById("data-explorer-export");
        if (previous) previous.disabled = result.page <= 1;
        if (next) next.disabled = result.page >= pageCount;
        if (exportButton) exportButton.disabled = dataExplorerState.rows.length === 0;
    } catch (error) {
        if (requestId !== dataExplorerState.requestId) return;
        renderDataExplorerRows([], []);
        setText("data-explorer-summary", "Dataset records are unavailable.");
        setText(status?.id || "data-explorer-status", error.message);
        document.getElementById("data-explorer-previous")?.setAttribute("disabled", "");
        document.getElementById("data-explorer-next")?.setAttribute("disabled", "");
        document.getElementById("data-explorer-export")?.setAttribute("disabled", "");
    }
}

function exportDataExplorerPage() {
    const { columns, rows, dataset, page } = dataExplorerState;
    if (!columns.length || !rows.length) return;

    const escapeCsv = value => {
        let text = value === null || value === undefined ? "" : String(value);
        if (typeof value === "string" && /^[\t\r ]*[=+@-]/.test(text)) {
            text = `'${text}`;
        }
        return `"${text.replaceAll('"', '""')}"`;
    };
    const csv = [
        columns.map(escapeCsv).join(","),
        ...rows.map(row => columns.map(column => escapeCsv(row[column])).join(","))
    ].join("\r\n");
    const blob = new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${dataset}-page-${page}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

const DATASET_GUIDES = {
    ihme_dementia: {
        title: "International dementia estimates · IHME GBD",
        summary: "This table contains modelled annual estimates for dementia prevalence, incidence, deaths and DALYs by location, measure and metric. Use it to compare countries and follow long-term changes; lower and upper bounds describe uncertainty around estimates.",
        coverage: "Current local extract: 204 locations, 1990–2023. Alzheimer’s disease and other dementias are combined; this extract has no global aggregate row.",
        url: "https://ghdx.healthdata.org/gbd-results-tool"
    },
    world_bank_countries: {
        title: "Country demographics · World Bank",
        summary: "Country-year population, share of people aged 65+, and life expectancy. These measures show demographic context that can help interpret changes in dementia counts, but do not measure dementia itself or prove causation.",
        coverage: "Local extract spans 1960–2025 where observations are available.",
        url: "https://data.worldbank.org/indicator/SP.POP.65UP.TO.ZS"
    },
    world_bank_aggregates: {
        title: "Regional demographics · World Bank",
        summary: "Population, older-age share and life expectancy summarized for the World, regions and income groups. Use these for broad global context; aggregate definitions and country coverage may differ from a sum of country rows.",
        coverage: "Local extract spans 1960–2025 where observations are available.",
        url: "https://api.worldbank.org/v2/country/1W/indicator/SP.POP.65UP.TO.ZS?format=json"
    },
    world_bank_risk_factors: {
        title: "Country risk indicators · World Bank and provider sources",
        summary: "Country-year observations for selected indicators such as tobacco use, diabetes and PM2.5 exposure. Compare the same indicator across time or countries; association between a risk-factor trend and dementia does not establish that one caused the other.",
        coverage: "Coverage varies by country, indicator and year. Check the indicator code and definition in each row.",
        url: "https://data.worldbank.org/indicator/SH.PRV.SMOK"
    },
    world_bank_risk_factor_aggregates: {
        title: "Regional risk indicators · World Bank and provider sources",
        summary: "Selected risk-factor observations grouped at World, regional or income level. These describe population context and are not dementia outcomes. Compare only matching indicators, units and periods.",
        coverage: "Coverage varies by indicator and aggregate.",
        url: "https://api.worldbank.org/v2/country/all/indicator/SH.STA.DIAB.ZS?format=json"
    },
    world_bank_risk_factor_metadata: {
        title: "Risk indicator definitions",
        summary: "A lookup table of indicator names, codes, units, descriptions and provider information. Use it to understand what a risk-factor value means before interpreting or comparing records.",
        coverage: "One definition per configured risk-factor indicator; definitions do not guarantee that observations exist in every country or year.",
        url: "https://api.worldbank.org/v2/indicator?format=json&per_page=100"
    },
    nhs_dementia: {
        title: "Recorded dementia measures · NHS England",
        summary: "Recorded/diagnosed dementia measures from NHS organisations, local authorities, GP practices and sub-ICB areas. These show service records for England, not all people who may be living with dementia.",
        coverage: "Current local extract: September 2026 release. Definitions and geography vary by measure.",
        url: "https://digital.nhs.uk/data-and-information/publications/statistical/recorded-dementia-diagnoses"
    },
    fingertips_dementia: {
        title: "Recorded dementia prevalence · OHID Fingertips",
        summary: "Area and period records for the QOF dementia prevalence indicator, including values and supporting counts, denominators or confidence limits where supplied. This is a recorded prevalence measure and differs from IHME’s modelled estimates.",
        coverage: "England area data; available breakdowns and periods vary. Check the indicator and area fields before comparing.",
        url: "https://fingertips.phe.org.uk/profile-group/mental-health/profile/dementia"
    }
};

function updateDataExplorerGuide(dataset) {
    const guide = DATASET_GUIDES[dataset];
    if (!guide) return;
    setText("data-explorer-guide-title", guide.title);
    setText("data-explorer-guide-summary", guide.summary);
    setText("data-explorer-guide-coverage", guide.coverage);
    const link = document.getElementById("data-explorer-guide-link");
    if (link) {
        link.href = guide.url;
        link.textContent = "Open source ↗";
    }
}

async function initialiseDataExplorer() {
    const datasetSelect = document.getElementById("data-explorer-dataset");
    const searchInput = document.getElementById("data-explorer-search");
    const pageSizeSelect = document.getElementById("data-explorer-page-size");
    if (!datasetSelect || !searchInput || !pageSizeSelect) return;

    const status = await fetchJSON("/api/data/status");
    const datasets = (status.datasets || []).filter(item =>
        item.status === "available" && item.records > 0
    );
    setText(
        "data-explorer-dataset-count",
        `${datasets.length} datasets · ${formatNumber(status.total_records)} records`
    );
    datasetSelect.replaceChildren();

    datasets.forEach(dataset => {
        const option = document.createElement("option");
        option.value = dataset.table;
        option.textContent = `${dataset.name} (${formatNumber(dataset.records)})`;
        datasetSelect.appendChild(option);
    });

    if (!datasets.length) {
        const option = document.createElement("option");
        option.value = "";
        option.textContent = "No datasets available";
        datasetSelect.appendChild(option);
        setText("data-explorer-status", "Connect a research dataset to begin browsing.");
        return;
    }

    const preferred = datasets.find(item => item.table === "ihme_dementia");
    dataExplorerState.dataset = preferred?.table || datasets[0].table;
    datasetSelect.value = dataExplorerState.dataset;
    updateDataExplorerGuide(datasetSelect.value);

    datasetSelect.addEventListener("change", () => {
        dataExplorerState.dataset = datasetSelect.value;
        dataExplorerState.page = 1;
        updateDataExplorerGuide(datasetSelect.value);
        loadDataExplorerPage();
    });

    let searchTimer;
    searchInput.addEventListener("input", () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
            dataExplorerState.search = searchInput.value.trim();
            dataExplorerState.page = 1;
            loadDataExplorerPage();
        }, 250);
    });

    pageSizeSelect.addEventListener("change", () => {
        dataExplorerState.pageSize = Number(pageSizeSelect.value) || 25;
        dataExplorerState.page = 1;
        loadDataExplorerPage();
    });

    document.getElementById("data-explorer-previous")?.addEventListener("click", () => {
        if (dataExplorerState.page <= 1) return;
        dataExplorerState.page -= 1;
        loadDataExplorerPage();
    });
    document.getElementById("data-explorer-next")?.addEventListener("click", () => {
        dataExplorerState.page += 1;
        loadDataExplorerPage();
    });
    document.getElementById("data-explorer-export")?.addEventListener(
        "click",
        exportDataExplorerPage
    );

    await loadDataExplorerPage();
}


 // RESEARCH ASSISTANT PREVIEW
 
let assistantConversation = [];

function setAssistantResponse(answer, source = "", citations = [], dataSources = []) {
    renderAssistantAnswer(answer);
    setText("assistant-source", source);

    const dataSourceList = document.getElementById("assistant-data-sources");
    if (dataSourceList) {
        dataSourceList.replaceChildren();
        dataSources.forEach(sourceLabel => {
            const item = document.createElement("li");
            item.textContent = sourceLabel;
            dataSourceList.appendChild(item);
        });
    }

    const citationList = document.getElementById("assistant-citations");
    if (!citationList) return;
    citationList.replaceChildren();

    citations.forEach(citation => {
        try {
            const url = new URL(citation.url);
            if (url.protocol !== "https:" && url.protocol !== "http:") return;
            const item = document.createElement("li");
            const link = document.createElement("a");
            link.href = url.href;
            link.textContent = citation.title || url.hostname;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            item.appendChild(link);
            citationList.appendChild(item);
        } catch {
            // Ignore malformed citation URLs returned by the external service.
        }
    });
}

// Render the small Markdown subset used by model replies without injecting HTML.
function renderAssistantAnswer(markdown) {
    const container = document.getElementById("assistant-answer");
    if (!container) return;
    container.replaceChildren();

    let paragraphLines = [];
    let tableLines = [];
    let list = null;

    const appendInlineText = (parent, text) => {
        const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*)/g;
        let position = 0;
        for (const match of text.matchAll(pattern)) {
            parent.append(document.createTextNode(text.slice(position, match.index)));
            const token = match[0];
            const emphasis = document.createElement(
                token.startsWith("**") ? "strong" : "em"
            );
            emphasis.textContent = token.startsWith("**")
                ? token.slice(2, -2)
                : token.slice(1, -1);
            parent.appendChild(emphasis);
            position = match.index + token.length;
        }
        parent.append(document.createTextNode(text.slice(position)));
    };

    const flushParagraph = () => {
        if (!paragraphLines.length) return;
        const paragraph = document.createElement("p");
        paragraphLines.forEach((line, index) => {
            if (index) paragraph.appendChild(document.createElement("br"));
            appendInlineText(paragraph, line);
        });
        container.appendChild(paragraph);
        paragraphLines = [];
    };

    const flushTable = () => {
        if (tableLines.length < 2) {
            paragraphLines.push(...tableLines);
            tableLines = [];
            return;
        }

        const parseRow = line => line.trim().replace(/^\|/, "").replace(/\|$/, "")
            .split("|").map(cell => cell.trim());
        const parsedRows = tableLines.map(parseRow);
        const headerCells = parsedRows[0];
        const isDivider = parsedRows[1].every(cell => /^:?-{3,}:?$/.test(cell));
        if (!isDivider) {
            paragraphLines.push(...tableLines);
            tableLines = [];
            return;
        }

        const wrapper = document.createElement("div");
        wrapper.className = "assistant-table-wrap";
        const table = document.createElement("table");
        table.className = "assistant-table";
        const thead = document.createElement("thead");
        const headerRow = document.createElement("tr");
        headerCells.forEach(value => {
            const cell = document.createElement("th");
            cell.scope = "col";
            appendInlineText(cell, value);
            headerRow.appendChild(cell);
        });
        thead.appendChild(headerRow);
        table.appendChild(thead);

        const tbody = document.createElement("tbody");
        parsedRows.slice(2).forEach(row => {
            const tableRow = document.createElement("tr");
            headerCells.forEach((_, index) => {
                const cell = document.createElement("td");
                appendInlineText(cell, row[index] || "");
                tableRow.appendChild(cell);
            });
            tbody.appendChild(tableRow);
        });
        table.appendChild(tbody);
        wrapper.appendChild(table);
        container.appendChild(wrapper);
        tableLines = [];
    };

    for (const line of String(markdown || "").split(/\r?\n/)) {
        if (/^\s*\|.*\|\s*$/.test(line)) {
            flushParagraph();
            list = null;
            tableLines.push(line);
            continue;
        }
        flushTable();
        const item = line.match(/^\s*[-*]\s+(.+)$/);
        if (item) {
            flushParagraph();
            if (!list) {
                list = document.createElement("ul");
                container.appendChild(list);
            }
            const listItem = document.createElement("li");
            appendInlineText(listItem, item[1]);
            list.appendChild(listItem);
        } else if (!line.trim()) {
            flushParagraph();
            list = null;
        } else {
            list = null;
            paragraphLines.push(line);
        }
    }
    flushTable();
    flushParagraph();
}

function getSectionControlSummary(section) {
    if (!section) return "";
    return [...section.querySelectorAll("select, input")]
        .map(control => {
            const label = section.querySelector(`label[for="${control.id}"]`);
            const value = control.multiple
                ? [...control.selectedOptions].map(option => option.textContent.trim()).join(", ")
                : control.selectedOptions?.[0]?.textContent.trim() || control.value;
            return label && value ? `${label.textContent.trim()}: ${value}` : "";
        })
        .filter(Boolean)
        .join("; ");
}

function getChartExplanation(button) {
    const chart = document.getElementById(button.dataset.explainChart);
    const section = chart?.closest("section");
    const sectionTitle = section?.querySelector(".section-heading h2")?.textContent.trim()
        || "Dashboard chart";
    const chartTitle = chart?.layout?.title?.text || sectionTitle;
    const controls = getSectionControlSummary(section);
    const traceLines = [];

    (chart?.data || []).forEach(trace => {
        const xValues = Array.isArray(trace.x) ? trace.x : [];
        const yValues = Array.isArray(trace.y) ? trace.y : [];
        const length = Math.min(xValues.length, yValues.length);
        if (!length) return;
        const numericPoints = yValues
            .map((value, index) => ({ x: xValues[index], raw: value, y: Number(value) }))
            .filter(point => point.raw !== null && point.raw !== undefined
                && point.raw !== "" && Number.isFinite(point.y));
        const step = Math.max(1, Math.ceil(length / 35));
        const points = [];
        for (let index = 0; index < length; index += step) {
            const rawValue = trace.customdata?.[index];
            points.push(
                `${xValues[index]}: ${yValues[index]}`
                + (rawValue === null || rawValue === undefined ? "" : ` (underlying value: ${rawValue})`)
            );
        }
        if ((length - 1) % step !== 0) {
            const finalIndex = length - 1;
            const rawValue = trace.customdata?.[finalIndex];
            points.push(
                `${xValues[finalIndex]}: ${yValues[finalIndex]}`
                + (rawValue === null || rawValue === undefined ? "" : ` (underlying value: ${rawValue})`)
            );
        }
        let summary = "";
        if (numericPoints.length) {
            const values = numericPoints.map(point => point.y);
            const first = numericPoints[0];
            const last = numericPoints[numericPoints.length - 1];
            const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
            const displayNumber = value => Number(value.toPrecision(8)).toLocaleString("en-GB");
            summary = `; summary across ${values.length} numeric points: first ${first.x}=${first.y}, last ${last.x}=${last.y}, minimum ${Math.min(...values)}, maximum ${Math.max(...values)}, mean ${displayNumber(mean)}`;
            const xYears = numericPoints.map(point => Number(point.x));
            if (xYears.every(Number.isFinite) && xYears.length > 1
                && xYears[xYears.length - 1] > xYears[0]) {
                const change = last.y - first.y;
                const percentChange = first.y === 0 ? null : (change / Math.abs(first.y)) * 100;
                summary += `; first-to-last change ${displayNumber(change)}${percentChange === null ? "" : ` (${percentChange.toFixed(2)}%)`}`;
                const meanX = xYears.reduce((sum, value) => sum + value, 0) / xYears.length;
                const meanY = values.reduce((sum, value) => sum + value, 0) / values.length;
                const varianceX = xYears.reduce((sum, value) => sum + ((value - meanX) ** 2), 0);
                const covariance = xYears.reduce(
                    (sum, value, index) => sum + ((value - meanX) * (values[index] - meanY)),
                    0
                );
                if (varianceX > 0) {
                    summary += `; fitted linear slope ${displayNumber(covariance / varianceX)} per x-axis unit`;
                }
            }
        }
        traceLines.push(`${trace.name || "Series"}: ${points.join("; ")}${summary}`);
    });

    const source = section?.querySelector(".eyebrow")?.textContent.trim() || "Dashboard dataset";
    const xAxisTitle = chart?.layout?.xaxis?.title?.text || "";
    const yAxisTitle = chart?.layout?.yaxis?.title?.text || "";
    const context = [
        `Source: ${source}`,
        `Chart title: ${chartTitle}`,
        xAxisTitle ? `X-axis: ${xAxisTitle}` : "",
        yAxisTitle ? `Y-axis and units: ${yAxisTitle}` : "",
        controls ? `Selected settings: ${controls}` : "",
        traceLines.length ? `Visible chart series:\n${traceLines.join("\n")}` : "The chart has no rendered data series yet."
    ].filter(Boolean).join("\n").slice(0, 12000);
    const selectionSummary = [source, controls].filter(Boolean).join("; ");

    return {
        title: sectionTitle,
        context,
        question: `Explain the “${sectionTitle}” chart currently shown (${selectionSummary}). Describe what the selected measure and units represent, summarize the visible pattern or comparison using the plotted values, and explain what it means in context. State the data source and important limitations, including uncertainty or non-causal interpretation where relevant. Do not invent values.`
    };
}

function getDataExplorerExplanation() {
    const dataset = document.getElementById("data-explorer-dataset");
    const datasetName = dataset?.selectedOptions?.[0]?.textContent.trim() || "selected dataset";
    const rows = dataExplorerState.rows.slice(0, 15);
    const context = [
        `Dataset: ${datasetName} (${dataExplorerState.dataset})`,
        `Visible table fields: ${dataExplorerState.columns.join(", ")}`,
        `Current page rows (${rows.length}): ${JSON.stringify(rows)}`
    ].join("\n").slice(0, 12000);
    return {
        context,
        question: `Explain the “${datasetName}” table shown in the Data Explorer. Describe what the dataset and its fields represent, interpret the visible rows and values, and explain the source coverage and limitations. Distinguish this dataset's meaning from other sources if definitions differ. Do not infer more than the displayed data supports.`
    };
}

function initialiseResearchAssistant() {
    const form = document.getElementById("assistant-form");
    const input = document.getElementById("assistant-question");
    const submit = document.getElementById("assistant-submit");
    if (!form || !input || !submit) return;

    document.querySelectorAll("[data-assistant-question]").forEach(button => {
        button.addEventListener("click", () => {
            input.value = button.dataset.assistantQuestion || "";
            input.focus();
        });
    });

    const submitVisualQuestion = (question, context) => {
        assistantVisualContext = context;
        input.value = question;
        document.getElementById("assistant")?.scrollIntoView({ behavior: "smooth", block: "start" });
        form.requestSubmit();
    };

    document.querySelectorAll("[data-explain-chart]").forEach(button => {
        button.addEventListener("click", () => {
            const explanation = getChartExplanation(button);
            submitVisualQuestion(explanation.question, explanation.context);
        });
    });

    document.getElementById("data-explorer-explain")?.addEventListener("click", () => {
        const explanation = getDataExplorerExplanation();
        submitVisualQuestion(explanation.question, explanation.context);
    });

    fetchJSON("/api/assistant/status")
        .then(status => {
            setText(
                "assistant-service-status",
                status.configured
                    ? `${status.requires_key === false ? "Local model selected" : "API key configured"} · ${status.model}`
                    : `${status.provider} setup required`
            );
            if (!status.configured) {
                const keyName = status.provider === "OpenAI"
                    ? "OPENAI_API_KEY"
                    : "OPENROUTER_API_KEY";
                setText("assistant-status", `Add ${keyName} to the local .env file and restart the backend.`);
            } else if (status.requires_key === false) {
                setText("assistant-status", "Start the Ollama app locally to use the selected model. No API key is needed.");
            }
        })
        .catch(() => {
            setText("assistant-service-status", "AI service status unavailable");
            setText("assistant-status", "Could not check the AI service. Confirm the backend is running.");
        });

    form.addEventListener("submit", async event => {
        event.preventDefault();
        const question = input.value.trim();
        if (!question) return;

        submit.disabled = true;
        setText("assistant-status", "Sending your question and selected data context to the AI service...");
        setAssistantResponse("Preparing a response...", "");
        try {
            const country = document.getElementById("trend-country")?.value || "United Kingdom";
            const metric = document.getElementById("trend-metric")?.value || "Number";
            const projectionCountry = document.getElementById("projection-country")?.value || "United Kingdom";
            const projectionMetric = document.getElementById("projection-metric")?.value || "Number";
            const projectionWindow = document.getElementById("projection-window")?.value || "20";
            const projectionHorizon = Number(document.getElementById("projection-horizon")?.value || 2050);
            const response = await fetch(`${API_BASE_URL}/api/assistant/ask`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    question,
                    country,
                    metric,
                    projection_country: projectionCountry,
                    projection_metric: projectionMetric,
                    projection_window: projectionWindow,
                    projection_horizon: projectionHorizon,
                    chart_context: assistantVisualContext,
                    history: assistantConversation.slice(-8).map(message => ({
                        role: message.role,
                        content: String(message.content || "").slice(0, 1500)
                    }))
                })
            });
            const result = await response.json();
            if (!response.ok) {
                const detail = result.detail;
                const readableDetail = typeof detail === "string"
                    ? detail
                    : Array.isArray(detail)
                        ? detail.map(issue => {
                            const location = Array.isArray(issue.loc)
                                ? issue.loc.filter(part => part !== "body").join(" → ")
                                : "request";
                            return `${location || "request"}: ${issue.msg || "invalid value"}`;
                        }).join("; ")
                        : detail && typeof detail === "object"
                            ? JSON.stringify(detail)
                            : "";
                throw new Error(readableDetail || `Request failed (${response.status})`);
            }

            assistantConversation.push(
                { role: "user", content: question },
                { role: "assistant", content: result.answer }
            );
            assistantConversation = assistantConversation.slice(-8);
            setAssistantResponse(result.answer, result.source, result.citations || [], result.data_sources || []);
            setText("assistant-status", "Response ready. Check the data source and methodology notes alongside it.");
            assistantVisualContext = "";
        } catch (error) {
            console.error("Research assistant preview error:", error);
            setAssistantResponse(`The assistant couldn't answer: ${error.message}`, "");
            setText("assistant-status", `Data request failed: ${error.message}`);
            assistantVisualContext = "";
        } finally {
            submit.disabled = false;
        }
    });
}


 // DASHBOARD INITIALISATION
 
function getIndexedSeries(rows, baselineYear) {
    const ordered = [...(rows || [])]
        .filter(row => Number.isFinite(Number(row.year)) && Number.isFinite(Number(row.value)))
        .sort((a, b) => Number(a.year) - Number(b.year));
    if (!ordered.length) return [];
    const baseline = ordered.find(row => Number(row.year) === baselineYear)
        || ordered.find(row => Number(row.year) >= baselineYear)
        || ordered[0];
    const baseValue = Number(baseline.value);
    if (!baseValue) return [];
    return ordered
        .filter(row => Number(row.year) >= Number(baseline.year))
        .map(row => ({
            year: Number(row.year),
            value: (Number(row.value) / baseValue) * 100,
            raw: Number(row.value)
        }));
}

function describeIndexedChange(name, rows) {
    if (!rows?.length) return `${name}: data unavailable.`;
    const first = rows[0];
    const latest = rows[rows.length - 1];
    const percent = first.raw === 0 ? null : ((latest.raw - first.raw) / Math.abs(first.raw)) * 100;
    return `${name}: ${formatNumber(first.raw, 1)} in ${first.year} to ${formatNumber(latest.raw, 1)} in ${latest.year}`
        + (percent === null ? "." : ` (${percent >= 0 ? "+" : ""}${percent.toFixed(1)}%).`);
}

async function loadDementiaDrivers() {
    const status = document.getElementById("drivers-status");
    try {
        const result = await fetchJSON("/api/data/drivers");
        const uk = result.uk || {};
        const world = result.world || {};
        const ukPrevalence = getIndexedSeries(uk.prevalence, 1990);
        const ukAgeing = getIndexedSeries(uk.population_65_plus, 1990);
        const ukPopulation = getIndexedSeries(uk.population, 1990);
        const worldPrevalence = getIndexedSeries(world.dementia, 2019);
        const worldAgeing = getIndexedSeries(world.population_65_plus, 2019);
        const worldPopulation = getIndexedSeries(world.population, 2019);

        const makeTrace = (rows, name, color, dash = "solid", extra = {}) => ({
            x: rows.map(row => row.year),
            y: rows.map(row => row.value),
            customdata: rows.map(row => row.raw),
            type: "scatter",
            mode: "lines+markers",
            name,
            line: { color, width: 2.5, dash },
            marker: { size: 5 },
            hovertemplate: "Year: %{x}<br>Index: %{y:.1f}<br>Value: %{customdata:,.3g}<extra>%{fullData.name}</extra>",
            ...extra
        });

        const ukChart = document.getElementById("drivers-chart-uk");
        if (ukChart && typeof Plotly !== "undefined") {
            await Plotly.react(ukChart, [
                makeTrace(ukPrevalence, "Dementia prevalence estimate (IHME)", "#56b2a7"),
                makeTrace(ukAgeing, "Population aged 65+ share (World Bank)", "#82a9d1"),
                makeTrace(ukPopulation, "Total population (World Bank)", "#c3a776")
            ], getPlotlyLayout("UK prevalence and demographic trends", "Index (1990 = 100)"), getPlotlyConfig());
        }

        const worldChart = document.getElementById("drivers-chart-world");
        if (worldChart && typeof Plotly !== "undefined") {
            await Plotly.react(worldChart, [
                makeTrace(worldPrevalence, "Dementia estimate / projection (WHO)", "#56b2a7", "dot"),
                makeTrace(worldAgeing, "Population aged 65+ share (World Bank)", "#82a9d1"),
                makeTrace(worldPopulation, "Total population (World Bank)", "#c3a776")
            ], getPlotlyLayout("Worldwide dementia and demographic trends", "Index (2019 = 100)"), getPlotlyConfig());
        }

        setText("drivers-uk-summary", [
            describeIndexedChange("IHME dementia prevalence", ukPrevalence),
            describeIndexedChange("Population aged 65+ share", ukAgeing),
            describeIndexedChange("Total population", ukPopulation)
        ].join(" "));
        const whoYears = world.dementia || [];
        const who2019 = whoYears.find(row => row.year === 2019)?.value;
        const who2050 = whoYears.find(row => row.year === 2050)?.value;
        const whoLatest = world.latest_estimate;
        setText("drivers-world-summary", [
            describeIndexedChange("World Bank population aged 65+ share", worldAgeing),
            describeIndexedChange("World Bank total population", worldPopulation),
            `WHO 2019 estimate: ${formatNumber(who2019)} people; 2050 projection: ${formatNumber(who2050)} people.`,
            `WHO's later ${whoLatest.year} estimate is ${formatNumber(whoLatest.value)} people.`
        ].join(" "));
        setText(status?.id || "drivers-status", "Observed trends shown; WHO global future values are projections.");
    } catch (error) {
        console.error("Dementia growth drivers unavailable:", error);
        setText(status?.id || "drivers-status", `Drivers data unavailable: ${error.message}`);
    }
}

async function initialiseDashboard() {
    initialiseGlobalPrevalence();
    initialiseResearchAssistant();

    // Initialise each dashboard section independently.
    // A problem in one section should not stop the others.

    try {
        await loadConnectionStatus();
    } catch (error) {
        console.error(
            "Connection status failed:",
            error
        );
    }

    try {
        await loadDatabaseStatus();
    } catch (error) {
        setText(
            "data-integration-status",
            "Database status unavailable"
        );

        console.error(
            "Database status failed:",
            error
        );
    }

    try {
        await loadDementiaDrivers();
    } catch (error) {
        setText("drivers-status", `Drivers data unavailable: ${error.message}`);
    }

    try {
        await loadUKPrevalence();
    } catch (error) {
        console.error(
            "UK prevalence failed:",
            error
        );
    }

    try {
        await populateCountryDropdown();

        initialiseChartControls();

        await loadTrendChart();

    } catch (error) {
        setText(
            "chart-status",
            `IHME chart unavailable: ${error.message}`
        );

        console.error(
            "IHME chart initialisation failed:",
            error
        );
    }

    try {
        await populateDemographicCountryDropdown();

        initialiseDemographicControls();

        await loadDemographicChart();

    } catch (error) {
        setText(
            "demographic-status",
            `Demographic data unavailable: ${error.message}`
        );

        console.error(
            "Demographics initialisation failed:",
            error
        );
    }

    try {
        await initialiseRiskFactors();

    } catch (error) {
        setText(
            "risk-trend-status",
            `Risk factor data unavailable: ${error.message}`
        );

        console.error(
            "Risk factor initialisation failed:",
            error
        );
    }

    try {
        await initialiseGeography();

    } catch (error) {
        setText(
            "geo-ranking-status",
            `Geographic analysis unavailable: ${error.message}`
        );

        console.error(
            "Geography initialisation failed:",
            error
        );
    }

    try {
        await initialiseMortalityImpact();
    } catch (error) {
        setText("mortality-status", `Mortality and impact data unavailable: ${error.message}`);
        console.error("Mortality and impact initialisation failed:", error);
    }

    try {
        await initialisePrevalenceProjection();
    } catch (error) {
        setText("projection-status", `Projection unavailable: ${error.message}`);
        console.error("Projection initialisation failed:", error);
    }

    try {
        await initialiseDataExplorer();
    } catch (error) {
        setText("data-explorer-dataset-count", "Dataset list unavailable");
        setText("data-explorer-status", error.message);
        console.error("Data explorer initialisation failed:", error);
    }

    updatePlotTheme();

    console.info(
        "Alzheimer's Research Platform initialisation completed."
    );
}


 // START APPLICATION
 
document.addEventListener(
    "DOMContentLoaded",
    () => {
        initialiseThemeToggle();
        initialiseSectionNavigation();
        initialiseDashboard();
    }
);
