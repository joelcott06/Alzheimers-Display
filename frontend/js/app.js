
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
            // Use the HTTP status if the response is not JSON.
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
                color: "#e8eef7",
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
            zeroline: false
        },
        yaxis: {
            title: yAxisTitle,
            gridcolor: "rgba(148,163,184,0.12)",
            zeroline: false,
            separatethousands: true
        },
        legend: {
            orientation: "h",
            y: -0.22,
            font: {
                color: "#cbd5e1"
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
    if (typeof Plotly !== "undefined" && chartElement) {
        Plotly.purge(chartElement);
    }

    if (chartElement) {
        chartElement.innerHTML = `
            <div class="no-data-state">
                ${message}
            </div>
        `;
    }
}

// Clear messages or placeholders before Plotly draws a chart.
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

        const rows = result.data.sort(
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
                fillcolor: "rgba(45, 212, 191, 0.16)",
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
                    color: "#2dd4bf",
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


// IHME CHART EVENT LISTENERS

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

                    return {
                        country,
                        result,
                        error: null
                    };

                } catch (error) {
                    return {
                        country,
                        result: null,
                        error
                    };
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


// DEMOGRAPHICS EVENT LISTENERS

function initialiseDemographicControls() {
    document.getElementById("demographic-country")
        ?.addEventListener("change", loadDemographicChart);

    document.getElementById("demographic-indicator")
        ?.addEventListener("change", loadDemographicChart);
}


// RISK FACTOR HELPERS

function getRiskIndicatorInfo(indicator) {
    return RISK_INDICATORS[indicator] || {
        title: indicator,
        unit: "",
        decimals: 2
    };
}

function getRiskRows(result) {
    return Array.isArray(result?.data) ? result.data : [];
}

function getCountryName(item) {
    return item.country || item.name || item.country_name || "";
}

function getAggregateName(item) {
    return item.aggregate || item.country || item.name || "";
}

function populateSelect(select, items, getName, placeholder) {
    if (!select) return;

    const previousValue = select.value;

    select.innerHTML = "";

    if (placeholder) {
        const placeholderOption = document.createElement("option");

        placeholderOption.value = "";
        placeholderOption.textContent = placeholder;

        select.appendChild(placeholderOption);
    }

    items.forEach(item => {
        const name = getName(item);

        if (!name) return;

        const option = document.createElement("option");

        option.value = name;
        option.textContent = name;

        select.appendChild(option);
    });

    if (
        previousValue &&
        Array.from(select.options).some(
            option => option.value === previousValue
        )
    ) {
        select.value = previousValue;
    }
}


// RISK FACTOR INDICATOR LIST

async function loadRiskIndicators() {
    const result = await fetchJSON(
        "/api/data/risk-factors/indicators"
    );

    const select = document.getElementById("risk-indicator");

    if (!select) return;

    const indicators = result.indicators || [];

    if (indicators.length === 0) {
        setText(
            "risk-trend-status",
            "No risk factor indicators are currently available."
        );
        return;
    }

    const availableCodes = new Set(
        indicators.map(item =>
            item.indicator_code || item.code
        )
    );

    Array.from(select.options).forEach(option => {
        if (option.value && !availableCodes.has(option.value)) {
            option.remove();
        }
    });

    if (select.options.length === 0) {
        indicators.forEach(item => {
            const code = item.indicator_code || item.code;

            if (!code) return;

            const option = document.createElement("option");

            option.value = code;
            option.textContent =
                getRiskIndicatorInfo(code).title;

            select.appendChild(option);
        });
    }

    return indicators;
}


// RISK FACTOR COUNTRY LIST

async function loadRiskCountries(indicator, search = "") {
    const endpoint =
        `/api/data/risk-factors/countries?indicator=${encodeURIComponent(indicator)}` +
        `&search=${encodeURIComponent(search)}`;

    const result = await fetchJSON(endpoint);

    return result.countries || [];
}


// RISK FACTOR COUNTRY DROPDOWN

async function populateRiskCountryDropdown() {
    const indicator = document.getElementById("risk-indicator")?.value;

    const select = document.getElementById("risk-country");
    const search = document.getElementById("risk-country-search")?.value || "";

    if (!select || !indicator) return;

    setText("risk-trend-status", "Loading country coverage...");

    const countries = await loadRiskCountries(indicator, search);

    populateSelect(
        select,
        countries,
        getCountryName,
        countries.length === 0
            ? "No countries available"
            : "Select a country"
    );

    const ukOption = Array.from(select.options).find(
        option => option.value === "United Kingdom"
    );

    if (ukOption) {
        select.value = "United Kingdom";
    } else if (countries.length > 0) {
        select.selectedIndex = 1;
    }

    if (countries.length === 0) {
        setText(
            "risk-trend-status",
            "No country observations are available for this indicator."
        );
    }

    return countries;
}


// RISK FACTOR COUNTRY TREND

async function loadRiskTrend() {
    const requestNumber = ++riskRequestNumber;

    const indicator = document.getElementById("risk-indicator")?.value;
    const country = document.getElementById("risk-country")?.value;

    const chartElement = document.getElementById("risk-trend-chart");

    if (!chartElement || !indicator) return;

    if (typeof Plotly === "undefined") {
        setText(
            "risk-trend-status",
            "Chart library unavailable. Check your internet connection."
        );
        return;
    }

    if (!country) {
        showChartMessage(
            chartElement,
            "Select a country to view its historical observations."
        );

        setText("risk-trend-status", "No country selected.");
        return;
    }

    const info = getRiskIndicatorInfo(indicator);

    setText(
        "risk-chart-title",
        `${info.title} — ${country}`
    );

    setText(
        "risk-chart-description",
        `Historical observations for ${country}. Source: World Bank.`
    );

    setText(
        "risk-trend-status",
        `Loading ${info.title} for ${country}...`
    );

    try {
        const endpoint =
            `/api/data/risk-factors/trends?country=${encodeURIComponent(country)}` +
            `&indicator=${encodeURIComponent(indicator)}`;

        const result = await fetchJSON(endpoint);

        if (requestNumber !== riskRequestNumber) return;

        const rows = getRiskRows(result)
            .filter(row =>
                Number.isFinite(Number(row.year)) &&
                Number.isFinite(Number(row.value))
            )
            .sort((a, b) =>
                Number(a.year) - Number(b.year)
            );

        if (rows.length === 0) {
            showChartMessage(
                chartElement,
                `No observations are available for ${country} for this indicator.`
            );

            setText("risk-latest-value", "—");
            setText("risk-latest-year", "No latest observation");
            setText("risk-observation-count", "0");
            setText("risk-year-coverage", "—");
            setText("risk-coverage-description", "No available records");

            setText(
                "risk-trend-status",
                `No observations available for ${country}.`
            );

            return;
        }

        const latest = getLatestRow(rows);

        const years = rows.map(row => Number(row.year));
        const values = rows.map(row => Number(row.value));

        const formattedValue =
            `${formatNumber(latest.value, info.decimals)} ${info.unit}`.trim();

        setText("risk-latest-value", formattedValue);
        setText("risk-latest-year", latest.year);
        setText("risk-observation-count", rows.length);
        setText("risk-year-coverage", getYearRange(rows));

        setText(
            "risk-coverage-description",
            `${rows.length} available annual observations for ${country}.`
        );

        const trace = {
            x: years,
            y: values,
            type: "scatter",
            mode: "lines+markers",
            name: info.title,
            line: {
                color: "#38d6c0",
                width: 3
            },
            marker: {
                color: "#38d6c0",
                size: 7
            },
            hovertemplate:
                "<b>Year:</b> %{x}<br>" +
                `<b>${info.title}:</b> %{y:.2f} ${info.unit}<br>` +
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

        if (requestNumber !== riskRequestNumber) return;

        let status =
            `${rows.length} observations loaded · ${getYearRange(rows)} · Source: World Bank`;

        if (rows.length < 5) {
            status +=
                " · Limited historical coverage: interpret the trend cautiously.";
        }

        setText("risk-trend-status", status);

    } catch (error) {
        if (requestNumber !== riskRequestNumber) return;

        console.error("Risk factor trend error:", error);

        showChartMessage(
            chartElement,
            "Unable to load this country's risk factor data."
        );

        setText(
            "risk-trend-status",
            `Unable to load risk factor data: ${error.message}`
        );
    }
}


// RISK FACTOR COUNTRY COVERAGE

async function updateRiskCoverage() {
    const indicator = document.getElementById("risk-indicator")?.value;

    if (!indicator) return;

    try {
        const countries = await loadRiskCountries(indicator);

        const countryNames = new Set(
            countries.map(getCountryName).filter(Boolean)
        );

        setText("risk-country-count", countryNames.size);

    } catch (error) {
        console.error("Risk factor coverage error:", error);
        setText("risk-country-count", "—");
    }
}


// RISK FACTOR AGGREGATES

async function loadRiskAggregates() {
    const indicator = document.getElementById("risk-indicator")?.value;

    const select = document.getElementById("risk-aggregate");
    const chartElement = document.getElementById("risk-aggregate-chart");

    if (!select || !indicator) return;

    setText(
        "risk-aggregate-status",
        "Checking available regional and income-group aggregates..."
    );

    if (chartElement) {
        showChartMessage(
            chartElement,
            "Checking for available aggregate observations..."
        );
    }

    try {
        const endpoint =
            `/api/data/risk-factors/aggregates?indicator=${encodeURIComponent(indicator)}`;

        const result = await fetchJSON(endpoint);

        const aggregates = result.aggregates || [];

        populateSelect(
            select,
            aggregates,
            getAggregateName,
            aggregates.length === 0
                ? "No aggregate data available"
                : "Select a region or aggregate"
        );

        if (aggregates.length === 0) {
            setText(
                "risk-aggregate-status",
                "No regional or global aggregate observations are available for this indicator in the current dataset. Country-level observations remain available."
            );

            if (chartElement) {
                showChartMessage(
                    chartElement,
                    "No verified regional or global aggregate is available for this indicator. This is a data coverage limitation, not a zero value."
                );
            }

            return;
        }

        const firstAggregate = select.options[1];

        if (firstAggregate) {
            select.value = firstAggregate.value;
            await loadRiskAggregateTrend();
        }

    } catch (error) {
        console.error("Risk aggregate loading error:", error);

        populateSelect(
            select,
            [],
            getAggregateName,
            "Aggregate data unavailable"
        );

        setText(
            "risk-aggregate-status",
            `Unable to retrieve aggregate data: ${error.message}`
        );

        if (chartElement) {
            showChartMessage(
                chartElement,
                "Aggregate data could not be retrieved."
            );
        }
    }
}


// RISK FACTOR AGGREGATE TREND

async function loadRiskAggregateTrend() {
    const indicator = document.getElementById("risk-indicator")?.value;
    const aggregate = document.getElementById("risk-aggregate")?.value;

    const chartElement = document.getElementById("risk-aggregate-chart");

    if (!chartElement || !indicator) return;

    if (!aggregate) {
        showChartMessage(
            chartElement,
            "No aggregate has been selected."
        );

        setText(
            "risk-aggregate-status",
            "Select an available aggregate to view its historical trend."
        );

        return;
    }

    const info = getRiskIndicatorInfo(indicator);

    setText(
        "risk-aggregate-status",
        `Loading ${info.title} for ${aggregate}...`
    );

    try {
        const endpoint =
            `/api/data/risk-factors/aggregate-trends?aggregate=${encodeURIComponent(aggregate)}` +
            `&indicator=${encodeURIComponent(indicator)}`;

        const result = await fetchJSON(endpoint);

        const rows = getRiskRows(result)
            .filter(row =>
                Number.isFinite(Number(row.year)) &&
                Number.isFinite(Number(row.value))
            )
            .sort((a, b) =>
                Number(a.year) - Number(b.year)
            );

        if (rows.length === 0) {
            showChartMessage(
                chartElement,
                `No historical observations are available for ${aggregate}.`
            );

            setText(
                "risk-aggregate-status",
                `No observations available for ${aggregate}.`
            );

            return;
        }

        const trace = {
            x: rows.map(row => Number(row.year)),
            y: rows.map(row => Number(row.value)),
            type: "scatter",
            mode: "lines+markers",
            name: aggregate,
            line: {
                color: "#5598f5",
                width: 3
            },
            marker: {
                size: 6
            },
            hovertemplate:
                "<b>Year:</b> %{x}<br>" +
                `<b>${info.title}:</b> %{y:.2f} ${info.unit}<br>` +
                "<extra></extra>"
        };

        // Remove the loading message before drawing the completed chart.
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

        setText(
            "risk-aggregate-status",
            `${rows.length} aggregate observations loaded · ${getYearRange(rows)} · Source: World Bank`
        );

    } catch (error) {
        console.error("Risk aggregate trend error:", error);

        showChartMessage(
            chartElement,
            "Unable to load aggregate observations."
        );

        setText(
            "risk-aggregate-status",
            `Unable to load aggregate data: ${error.message}`
        );
    }
}


// RISK FACTOR EVENT LISTENERS

function initialiseRiskFactorControls() {
    const indicatorSelect =
        document.getElementById("risk-indicator");

    const countrySelect =
        document.getElementById("risk-country");

    const countrySearch =
        document.getElementById("risk-country-search");

    const aggregateSelect =
        document.getElementById("risk-aggregate");

    indicatorSelect?.addEventListener("change", async () => {
        await populateRiskCountryDropdown();
        await updateRiskCoverage();
        await loadRiskTrend();
        await loadRiskAggregates();
    });

    countrySelect?.addEventListener("change", loadRiskTrend);

    let searchTimeout;

    countrySearch?.addEventListener("input", () => {
        clearTimeout(searchTimeout);

        searchTimeout = setTimeout(async () => {
            const currentCountry = countrySelect?.value;

            const countries = await loadRiskCountries(
                indicatorSelect?.value,
                countrySearch.value
            );

            populateSelect(
                countrySelect,
                countries,
                getCountryName,
                countries.length === 0
                    ? "No matching countries"
                    : "Select a country"
            );

            if (
                currentCountry &&
                Array.from(countrySelect.options).some(
                    option => option.value === currentCountry
                )
            ) {
                countrySelect.value = currentCountry;
            } else {
                const ukOption = Array.from(countrySelect.options).find(
                    option => option.value === "United Kingdom"
                );

                if (ukOption) {
                    countrySelect.value = "United Kingdom";
                } else if (countries.length > 0) {
                    countrySelect.selectedIndex = 1;
                }
            }

            await loadRiskTrend();

            if (countries.length === 0) {
                setText(
                    "risk-trend-status",
                    "No countries matched your search."
                );
            }

        }, 250);
    });

    aggregateSelect?.addEventListener(
        "change",
        loadRiskAggregateTrend
    );
}


// RISK FACTOR INITIALISATION

async function initialiseRiskFactors() {
    if (!document.getElementById("risk-indicator")) {
        return;
    }

    try {
        await loadRiskIndicators();

        initialiseRiskFactorControls();

        await populateRiskCountryDropdown();

        await updateRiskCoverage();

        await loadRiskTrend();

        await loadRiskAggregates();

    } catch (error) {
        console.error("Risk factor initialisation error:", error);

        setText(
            "risk-trend-status",
            `Risk factor data could not be loaded: ${error.message}`
        );

        setText(
            "risk-aggregate-status",
            "Aggregate information is currently unavailable."
        );
    }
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

        await populateDemographicCountryDropdown();

        initialiseDemographicControls();

        await loadDemographicChart();

        await initialiseRiskFactors();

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

        console.error(
            "Dashboard initialisation error:",
            error
        );
    }
}


// START APPLICATION

document.addEventListener(
    "DOMContentLoaded",
    initialiseDashboard
);
