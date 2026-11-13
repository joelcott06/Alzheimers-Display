
from pathlib import Path

import duckdb

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles


# ==================================================
# PROJECT PATHS
# ==================================================

BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIR = BASE_DIR / "frontend"

DATABASE_FILE = (
    BASE_DIR
    / "data"
    / "processed"
    / "alzheimers_research.duckdb"
)


# ==================================================
# DATABASE TABLES
# ==================================================

DATASET_TABLES = {
    "fingertips_dementia": "Fingertips dementia",
    "ihme_dementia": "IHME international dementia",
    "nhs_dementia": "NHS England dementia",
    "world_bank_countries": "World Bank demographic data",
    "world_bank_aggregates": "World Bank regional aggregates",
    "world_bank_risk_factors": "World Bank risk factors",
    "world_bank_risk_factor_aggregates": "Risk factor aggregates",
    "world_bank_risk_factor_metadata": "Risk factor definitions",
}


# ==================================================
# DEMOGRAPHIC INDICATORS
# ==================================================

WORLD_BANK_INDICATORS = {
    "SP.POP.65UP.TO.ZS": {
        "name": "Population aged 65 and above",
        "label": "Population aged 65+",
        "unit": "%",
        "description": (
            "Population aged 65 and above as a percentage "
            "of total population."
        )
    },
    "SP.DYN.LE00.IN": {
        "name": "Life expectancy at birth",
        "label": "Life expectancy at birth",
        "unit": "years",
        "description": "Life expectancy at birth, measured in years."
    },
    "SP.POP.TOTL": {
        "name": "Total population",
        "label": "Total population",
        "unit": "people",
        "description": "Total population."
    }
}


# ==================================================
# RISK FACTOR INDICATORS
# ==================================================

RISK_FACTOR_INDICATORS = {
    "SH.STA.DIAB.ZS": {
        "name": "Diabetes prevalence",
        "category": "Diabetes",
        "unit": "%",
        "description": (
            "Diabetes prevalence in the adult population."
        ),
        "interpretation": (
            "Population-level prevalence. This is not an "
            "individual prediction of dementia risk."
        )
    },
    "SH.STA.OB18.ZS": {
        "name": "Prevalence of obesity",
        "category": "Obesity",
        "unit": "%",
        "description": (
            "Percentage of adults aged 18 and above with obesity."
        ),
        "interpretation": (
            "Population-level obesity prevalence. "
            "Association does not establish causation."
        )
    },
    "SH.PRV.SMOK": {
        "name": "Prevalence of current tobacco use",
        "category": "Smoking and tobacco",
        "unit": "%",
        "description": (
            "Percentage of the population aged 15 and above "
            "currently using tobacco."
        ),
        "interpretation": (
            "Population-level tobacco use prevalence."
        )
    },
    "EN.ATM.PM25.MC.M3": {
        "name": "PM2.5 air pollution exposure",
        "category": "Environmental exposure",
        "unit": "micrograms per cubic metre",
        "description": (
            "Population-weighted mean annual exposure "
            "to ambient PM2.5 pollution."
        ),
        "interpretation": (
            "Modelled population exposure, not an individual "
            "measure of exposure."
        )
    }
}


# ==================================================
# FASTAPI APPLICATION
# ==================================================

app = FastAPI(
    title="Alzheimer's Research Platform",
    description=(
        "UK and global Alzheimer's and dementia "
        "research platform."
    ),
    version="1.3.0"
)


# ==================================================
# CORS
# ==================================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5500",
        "http://localhost:5500",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ==================================================
# FRONTEND FILES
# ==================================================

for route, directory_name in [
    ("/css", "css"),
    ("/js", "js"),
    ("/assets", "assets"),
]:
    directory = FRONTEND_DIR / directory_name

    if directory.exists():
        app.mount(
            route,
            StaticFiles(directory=directory),
            name=directory_name
        )

app.mount(
    "/frontend",
    StaticFiles(directory=FRONTEND_DIR),
    name="frontend"
)


@app.get("/")
def home():
    return RedirectResponse(
        url="/frontend/index.html",
        status_code=307
    )


# ==================================================
# DATABASE CONNECTION
# ==================================================

def get_database():

    if not DATABASE_FILE.exists():
        raise HTTPException(
            status_code=503,
            detail="Research database has not been created."
        )

    try:
        return duckdb.connect(
            str(DATABASE_FILE),
            read_only=True
        )

    except Exception as error:
        raise HTTPException(
            status_code=503,
            detail=f"Could not open research database: {error}"
        )


def table_exists(connection, table_name):

    return connection.execute(
        """
        SELECT COUNT(*)
        FROM information_schema.tables
        WHERE table_name = ?
        """,
        [table_name]
    ).fetchone()[0] > 0


# ==================================================
# HEALTH CHECK
# ==================================================

@app.get("/api/health")
def health_check():

    return {
        "status": "healthy",
        "platform": "Alzheimer's Research Platform"
    }


# ==================================================
# DATABASE STATUS
# ==================================================

@app.get("/api/data/status")
def data_status():

    connection = get_database()

    try:
        datasets = []
        total_records = 0

        for table_name, display_name in DATASET_TABLES.items():

            if table_exists(connection, table_name):

                count = connection.execute(
                    f'SELECT COUNT(*) FROM "{table_name}"'
                ).fetchone()[0]

                total_records += count

                datasets.append({
                    "table": table_name,
                    "name": display_name,
                    "records": count,
                    "status": "available"
                })

            else:
                datasets.append({
                    "table": table_name,
                    "name": display_name,
                    "records": 0,
                    "status": "not available"
                })

        return {
            "database": DATABASE_FILE.name,
            "status": "connected",
            "total_records": total_records,
            "connected_datasets": sum(
                item["status"] == "available"
                for item in datasets
            ),
            "datasets": datasets
        }

    finally:
        connection.close()


# ==================================================
# DASHBOARD OVERVIEW
# ==================================================

@app.get("/api/overview")
def overview():

    connection = get_database()

    try:
        dataset_count = 0
        total_records = 0

        for table_name in DATASET_TABLES:

            if table_exists(connection, table_name):

                count = connection.execute(
                    f'SELECT COUNT(*) FROM "{table_name}"'
                ).fetchone()[0]

                dataset_count += 1
                total_records += count

        return {
            "platform": "Alzheimer's Research Platform",
            "coverage": [
                "United Kingdom",
                "Global"
            ],
            "connected_datasets": dataset_count,
            "total_records": total_records,
            "data_status": "Connected"
        }

    finally:
        connection.close()


# ==================================================
# IHME COUNTRY LIST
# ==================================================

@app.get("/api/data/ihme/countries")
def ihme_countries(
    search: str = Query(default="", max_length=100)
):

    connection = get_database()

    try:
        results = connection.execute(
            """
            SELECT
                country,
                location_id,
                MAX(year) AS latest_year
            FROM ihme_dementia
            WHERE country ILIKE ?
            GROUP BY country, location_id
            ORDER BY country
            """,
            [f"%{search}%"]
        ).fetchall()

        return {
            "count": len(results),
            "countries": [
                {
                    "country": row[0],
                    "location_id": row[1],
                    "latest_year": row[2]
                }
                for row in results
            ]
        }

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Could not retrieve IHME countries: {error}"
        )

    finally:
        connection.close()


# ==================================================
# IHME HISTORICAL TRENDS
# ==================================================

@app.get("/api/data/ihme/trends")
def ihme_trends(
    country: str = "United Kingdom",
    measure: str = "Prevalence",
    metric: str = "Number"
):

    connection = get_database()

    try:
        results = connection.execute(
            """
            SELECT
                year,
                value,
                lower_estimate,
                upper_estimate
            FROM ihme_dementia
            WHERE country = ?
              AND measure = ?
              AND metric = ?
            ORDER BY year
            """,
            [country, measure, metric]
        ).fetchall()

        return {
            "country": country,
            "measure": measure,
            "metric": metric,
            "count": len(results),
            "data": [
                {
                    "year": row[0],
                    "value": row[1],
                    "lower_estimate": row[2],
                    "upper_estimate": row[3]
                }
                for row in results
            ]
        }

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Could not retrieve IHME trends: {error}"
        )

    finally:
        connection.close()


# ==================================================
# WORLD BANK COUNTRY LIST
# ==================================================

@app.get("/api/data/world-bank/countries")
def world_bank_countries(
    search: str = Query(default="", max_length=100)
):

    connection = get_database()

    try:
        if not table_exists(connection, "world_bank_countries"):
            raise HTTPException(
                status_code=503,
                detail="World Bank country dataset is not available."
            )

        results = connection.execute(
            """
            SELECT
                country,
                country_code,
                MAX(year) AS latest_year
            FROM world_bank_countries
            WHERE country ILIKE ?
              AND is_aggregate = FALSE
            GROUP BY country, country_code
            ORDER BY country
            """,
            [f"%{search}%"]
        ).fetchall()

        return {
            "count": len(results),
            "countries": [
                {
                    "country": row[0],
                    "country_code": row[1],
                    "latest_year": row[2]
                }
                for row in results
            ]
        }

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Could not retrieve World Bank countries: {error}"
        )

    finally:
        connection.close()


# ==================================================
# WORLD BANK DEMOGRAPHIC TRENDS
# ==================================================

@app.get("/api/data/world-bank/trends")
def world_bank_trends(
    country: str = Query(
        default="United Kingdom",
        min_length=1,
        max_length=150
    ),
    indicator: str = Query(
        default="SP.POP.65UP.TO.ZS",
        max_length=30
    )
):

    if indicator not in WORLD_BANK_INDICATORS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported demographic indicator."
        )

    connection = get_database()

    try:
        if not table_exists(connection, "world_bank_countries"):
            raise HTTPException(
                status_code=503,
                detail="World Bank country dataset is not available."
            )

        results = connection.execute(
            """
            SELECT year, value
            FROM world_bank_countries
            WHERE country = ?
              AND indicator_code = ?
              AND is_aggregate = FALSE
              AND value IS NOT NULL
            ORDER BY year
            """,
            [country, indicator]
        ).fetchall()

        metadata = WORLD_BANK_INDICATORS[indicator]

        return {
            "country": country,
            "indicator": indicator,
            "indicator_name": metadata["name"],
            "label": metadata["label"],
            "unit": metadata["unit"],
            "description": metadata["description"],
            "first_year": results[0][0] if results else None,
            "latest_year": results[-1][0] if results else None,
            "count": len(results),
            "data": [
                {"year": row[0], "value": row[1]}
                for row in results
            ]
        }

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Could not retrieve World Bank demographic data: {error}"
        )

    finally:
        connection.close()


# ==================================================
# RISK FACTOR: AVAILABLE INDICATORS
# ==================================================

@app.get("/api/data/risk-factors/indicators")
def risk_factor_indicators():

    connection = get_database()

    try:
        if not table_exists(connection, "world_bank_risk_factors"):
            raise HTTPException(
                status_code=503,
                detail="Risk-factor dataset is not available."
            )

        results = connection.execute(
            """
            SELECT
                indicator_code,
                indicator,
                category,
                unit,
                COUNT(*) AS observations,
                COUNT(DISTINCT country_code) AS countries,
                MIN(year) AS first_year,
                MAX(year) AS latest_year
            FROM world_bank_risk_factors
            GROUP BY
                indicator_code,
                indicator,
                category,
                unit
            ORDER BY category
            """
        ).fetchall()

        return {
            "count": len(results),
            "indicators": [
                {
                    "code": row[0],
                    "name": row[1],
                    "category": row[2],
                    "unit": row[3],
                    "observations": row[4],
                    "countries": row[5],
                    "first_year": row[6],
                    "latest_year": row[7],
                    "description": RISK_FACTOR_INDICATORS.get(
                        row[0], {}
                    ).get("description", ""),
                    "interpretation": RISK_FACTOR_INDICATORS.get(
                        row[0], {}
                    ).get("interpretation", "")
                }
                for row in results
            ]
        }

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Could not retrieve risk-factor indicators: {error}"
        )

    finally:
        connection.close()


# ==================================================
# RISK FACTOR: COUNTRIES
# ==================================================

@app.get("/api/data/risk-factors/countries")
def risk_factor_countries(
    indicator: str = Query(..., min_length=1, max_length=30),
    search: str = Query(default="", max_length=100)
):

    connection = get_database()

    try:
        if not table_exists(connection, "world_bank_risk_factors"):
            raise HTTPException(
                status_code=503,
                detail="Risk-factor dataset is not available."
            )

        results = connection.execute(
            """
            SELECT
                country,
                country_code,
                MAX(year) AS latest_year
            FROM world_bank_risk_factors
            WHERE indicator_code = ?
              AND country ILIKE ?
              AND record_type = 'country_or_territory'
            GROUP BY country, country_code
            ORDER BY country
            """,
            [indicator, f"%{search}%"]
        ).fetchall()

        return {
            "indicator": indicator,
            "count": len(results),
            "countries": [
                {
                    "country": row[0],
                    "country_code": row[1],
                    "latest_year": row[2]
                }
                for row in results
            ]
        }

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Could not retrieve risk-factor countries: {error}"
        )

    finally:
        connection.close()


# ==================================================
# RISK FACTOR: COUNTRY TRENDS
# ==================================================

@app.get("/api/data/risk-factors/trends")
def risk_factor_trends(
    country: str = Query(..., min_length=1, max_length=150),
    indicator: str = Query(..., min_length=1, max_length=30)
):

    connection = get_database()

    try:
        if not table_exists(connection, "world_bank_risk_factors"):
            raise HTTPException(
                status_code=503,
                detail="Risk-factor dataset is not available."
            )

        results = connection.execute(
            """
            SELECT
                year,
                value,
                indicator,
                category,
                unit,
                source
            FROM world_bank_risk_factors
            WHERE country = ?
              AND indicator_code = ?
              AND record_type = 'country_or_territory'
              AND value IS NOT NULL
            ORDER BY year
            """,
            [country, indicator]
        ).fetchall()

        metadata = RISK_FACTOR_INDICATORS.get(indicator)

        if not metadata:
            raise HTTPException(
                status_code=400,
                detail="Unsupported risk-factor indicator."
            )

        return {
            "country": country,
            "indicator": indicator,
            "indicator_name": metadata["name"],
            "category": metadata["category"],
            "unit": metadata["unit"],
            "description": metadata["description"],
            "interpretation": metadata["interpretation"],
            "first_year": results[0][0] if results else None,
            "latest_year": results[-1][0] if results else None,
            "count": len(results),
            "data": [
                {
                    "year": row[0],
                    "value": row[1],
                    "indicator": row[2],
                    "category": row[3],
                    "unit": row[4],
                    "source": row[5]
                }
                for row in results
            ],
            "message": (
                None if results else
                "No observations are available for this country and indicator."
            )
        }

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Could not retrieve risk-factor trends: {error}"
        )

    finally:
        connection.close()


# ==================================================
# RISK FACTOR: INTERNATIONAL AGGREGATES
# ==================================================

@app.get("/api/data/risk-factors/aggregates")
def risk_factor_aggregates(
    indicator: str = Query(..., min_length=1, max_length=30),
    search: str = Query(default="", max_length=100)
):

    connection = get_database()

    try:
        if not table_exists(
            connection,
            "world_bank_risk_factor_aggregates"
        ):
            raise HTTPException(
                status_code=503,
                detail="Risk-factor aggregate dataset is not available."
            )

        results = connection.execute(
            """
            SELECT
                country,
                country_code,
                MAX(year) AS latest_year
            FROM world_bank_risk_factor_aggregates
            WHERE indicator_code = ?
              AND country ILIKE ?
              AND value IS NOT NULL
            GROUP BY country, country_code
            ORDER BY country
            """,
            [indicator, f"%{search}%"]
        ).fetchall()

        return {
            "indicator": indicator,
            "count": len(results),
            "aggregates": [
                {
                    "name": row[0],
                    "code": row[1],
                    "latest_year": row[2]
                }
                for row in results
            ]
        }

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Could not retrieve risk-factor aggregates: {error}"
        )

    finally:
        connection.close()


# ==================================================
# RISK FACTOR: AGGREGATE TRENDS
# ==================================================

@app.get("/api/data/risk-factors/aggregate-trends")
def risk_factor_aggregate_trends(
    aggregate: str = Query(..., min_length=1, max_length=150),
    indicator: str = Query(..., min_length=1, max_length=30)
):

    connection = get_database()

    try:
        if not table_exists(
            connection,
            "world_bank_risk_factor_aggregates"
        ):
            raise HTTPException(
                status_code=503,
                detail="Risk-factor aggregate dataset is not available."
            )

        metadata = RISK_FACTOR_INDICATORS.get(indicator)

        if not metadata:
            raise HTTPException(
                status_code=400,
                detail="Unsupported risk-factor indicator."
            )

        results = connection.execute(
            """
            SELECT year, value
            FROM world_bank_risk_factor_aggregates
            WHERE country = ?
              AND indicator_code = ?
              AND value IS NOT NULL
            ORDER BY year
            """,
            [aggregate, indicator]
        ).fetchall()

        return {
            "aggregate": aggregate,
            "indicator": indicator,
            "indicator_name": metadata["name"],
            "category": metadata["category"],
            "unit": metadata["unit"],
            "count": len(results),
            "first_year": results[0][0] if results else None,
            "latest_year": results[-1][0] if results else None,
            "data": [
                {
                    "year": row[0],
                    "value": row[1]
                }
                for row in results
            ]
        }

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Could not retrieve aggregate trends: {error}"
        )

    finally:
        connection.close()
