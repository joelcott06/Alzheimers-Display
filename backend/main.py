
from pathlib import Path

import duckdb

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles


# --------------------------------------------------
# PROJECT PATHS
# --------------------------------------------------

BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIR = BASE_DIR / "frontend"

DATABASE_FILE = (
    BASE_DIR
    / "data"
    / "processed"
    / "alzheimers_research.duckdb"
)


# --------------------------------------------------
# DATABASE TABLES
# --------------------------------------------------

DATASET_TABLES = {
    "fingertips_dementia": "Fingertips dementia",
    "ihme_dementia": "IHME international dementia",
    "nhs_dementia": "NHS England dementia",
    "world_bank_countries": "World Bank countries",
    "world_bank_aggregates": "World Bank regional aggregates",
}


# --------------------------------------------------
# FASTAPI APPLICATION
# --------------------------------------------------

app = FastAPI(
    title="Alzheimer's Research Platform",
    description=(
        "UK and global Alzheimer's and dementia "
        "research platform."
    ),
    version="1.1.0"
)


# --------------------------------------------------
# CORS
# --------------------------------------------------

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


# --------------------------------------------------
# FRONTEND FILES
# --------------------------------------------------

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


# --------------------------------------------------
# DATABASE CONNECTION
# --------------------------------------------------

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


# --------------------------------------------------
# HEALTH CHECK
# --------------------------------------------------

@app.get("/api/health")
def health_check():
    return {
        "status": "healthy",
        "platform": "Alzheimer's Research Platform"
    }


# --------------------------------------------------
# DATABASE STATUS
# --------------------------------------------------

@app.get("/api/data/status")
def data_status():

    connection = get_database()

    try:
        datasets = []
        total_records = 0

        for table_name, display_name in DATASET_TABLES.items():

            exists = connection.execute(
                """
                SELECT COUNT(*)
                FROM information_schema.tables
                WHERE table_name = ?
                """,
                [table_name]
            ).fetchone()[0] > 0

            if exists:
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


# --------------------------------------------------
# DASHBOARD OVERVIEW
# --------------------------------------------------

@app.get("/api/overview")
def overview():

    connection = get_database()

    try:
        dataset_count = 0
        total_records = 0

        for table_name in DATASET_TABLES:

            exists = connection.execute(
                """
                SELECT COUNT(*)
                FROM information_schema.tables
                WHERE table_name = ?
                """,
                [table_name]
            ).fetchone()[0] > 0

            if exists:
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


# --------------------------------------------------
# IHME COUNTRY LIST
# --------------------------------------------------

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


# --------------------------------------------------
# IHME HISTORICAL TRENDS
# --------------------------------------------------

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
