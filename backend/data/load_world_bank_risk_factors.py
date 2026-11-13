
from pathlib import Path

import duckdb
import pandas as pd


# --------------------------------------------------
# PROJECT PATHS
# --------------------------------------------------

BASE_DIR = Path(__file__).resolve().parents[2]

PROCESSED_DIR = BASE_DIR / "data" / "processed"
METADATA_DIR = BASE_DIR / "data" / "metadata"

DATABASE_FILE = (
    PROCESSED_DIR / "alzheimers_research.duckdb"
)

COUNTRY_FILE = (
    PROCESSED_DIR / "world_bank_risk_factors_countries.csv"
)

AGGREGATE_FILE = (
    PROCESSED_DIR / "world_bank_risk_factors_aggregates.csv"
)

DEFINITIONS_FILE = (
    METADATA_DIR / "world_bank_risk_factor_indicators.csv"
)


# --------------------------------------------------
# LOAD DATA
# --------------------------------------------------

def load_csv(path):

    if not path.exists():
        raise FileNotFoundError(
            f"Required file not found: {path}"
        )

    return pd.read_csv(path)


# --------------------------------------------------
# DATABASE INTEGRATION
# --------------------------------------------------

def main():

    print("=" * 60)
    print("WORLD BANK RISK FACTOR DATABASE INTEGRATION")
    print("=" * 60)

    print("\nLoading processed datasets...")

    countries = load_csv(COUNTRY_FILE)
    aggregates = load_csv(AGGREGATE_FILE)
    definitions = load_csv(DEFINITIONS_FILE)

    print(f"Country observations: {len(countries):,}")
    print(f"Aggregate observations: {len(aggregates):,}")
    print(f"Indicator definitions: {len(definitions):,}")

    # Connect to the existing research database.
    connection = duckdb.connect(
        str(DATABASE_FILE)
    )

    try:

        # Register the DataFrames for DuckDB queries.
        connection.register(
            "risk_country_source",
            countries
        )

        connection.register(
            "risk_aggregate_source",
            aggregates
        )

        connection.register(
            "risk_definitions_source",
            definitions
        )

        # Create the new research tables.
        # Existing unrelated tables are preserved.

        connection.execute("""
            CREATE OR REPLACE TABLE world_bank_risk_factors AS
            SELECT *
            FROM risk_country_source
        """)

        connection.execute("""
            CREATE OR REPLACE TABLE world_bank_risk_factor_aggregates AS
            SELECT *
            FROM risk_aggregate_source
        """)

        connection.execute("""
            CREATE OR REPLACE TABLE world_bank_risk_factor_metadata AS
            SELECT *
            FROM risk_definitions_source
        """)

        # Remove temporary registrations.
        connection.unregister("risk_country_source")
        connection.unregister("risk_aggregate_source")
        connection.unregister("risk_definitions_source")

        # Confirm table row counts.
        print("\nDATABASE INTEGRATION RESULTS")
        print("=" * 60)

        tables = [
            "world_bank_risk_factors",
            "world_bank_risk_factor_aggregates",
            "world_bank_risk_factor_metadata",
        ]

        for table in tables:

            count = connection.execute(
                f"SELECT COUNT(*) FROM {table}"
            ).fetchone()[0]

            print(f"{table}: {count:,} rows")

        # Show observations by risk-factor category.
        print("\nOBSERVATIONS BY CATEGORY")

        category_results = connection.execute("""
            SELECT
                category,
                COUNT(*) AS observations,
                COUNT(DISTINCT country_code) AS countries,
                MIN(year) AS first_year,
                MAX(year) AS latest_year
            FROM world_bank_risk_factors
            GROUP BY category
            ORDER BY category
        """).df()

        print(category_results.to_string(index=False))

        # Show indicator coverage.
        print("\nOBSERVATIONS BY INDICATOR")

        indicator_results = connection.execute("""
            SELECT
                indicator_code,
                indicator,
                COUNT(*) AS observations,
                COUNT(DISTINCT country_code) AS countries,
                MIN(year) AS first_year,
                MAX(year) AS latest_year
            FROM world_bank_risk_factors
            GROUP BY indicator_code, indicator
            ORDER BY indicator
        """).df()

        print(indicator_results.to_string(index=False))

        # Confirm the original research tables still exist.
        print("\nEXISTING RESEARCH TABLES")

        existing_tables = connection.execute("""
            SHOW TABLES
        """).fetchall()

        for table in existing_tables:
            print(f"- {table[0]}")

        print("\nRisk-factor database integration completed.")

    finally:
        connection.close()


if __name__ == "__main__":
    main()
