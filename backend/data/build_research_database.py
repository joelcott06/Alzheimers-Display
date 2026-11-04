
from pathlib import Path
import duckdb

BASE_DIR = Path(__file__).resolve().parents[2]

RAW_DIR = BASE_DIR / "data" / "raw"
PROCESSED_DIR = BASE_DIR / "data" / "processed"

DATABASE_DIR = BASE_DIR / "data" / "processed"
DATABASE_DIR.mkdir(parents=True, exist_ok=True)

DATABASE_FILE = DATABASE_DIR / "alzheimers_research.duckdb"

# Each source gets its own table.
DATASETS = {
    "nhs_dementia": (
        PROCESSED_DIR / "nhs_dementia_standardised.csv"
    ),
    "ihme_dementia": (
        PROCESSED_DIR / "ihme_gbd_dementia_processed.csv"
    ),
    "world_bank_countries": (
        PROCESSED_DIR / "world_bank_country_data.csv"
    ),
    "world_bank_aggregates": (
        PROCESSED_DIR / "world_bank_aggregate_data.csv"
    ),
    "fingertips_dementia": (
        RAW_DIR / "fingertips_dementia_data.csv"
    ),
}


def main():
    print("=" * 60)
    print("ALZHEIMER'S RESEARCH DATABASE BUILDER")
    print("=" * 60)

    print(f"\nDatabase: {DATABASE_FILE}")

    connection = duckdb.connect(str(DATABASE_FILE))

    successful = 0
    skipped = 0

    for table_name, file_path in DATASETS.items():

        print(f"\nLoading: {table_name}")

        if not file_path.exists():
            print(f"SKIPPED - File not found: {file_path}")
            skipped += 1
            continue

        try:
            connection.execute(
                f"""
                CREATE OR REPLACE TABLE {table_name} AS
                SELECT *
                FROM read_csv_auto(
                    ?,
                    header = true,
                    sample_size = -1
                )
                """,
                [str(file_path)]
            )

            row_count = connection.execute(
                f"SELECT COUNT(*) FROM {table_name}"
            ).fetchone()[0]

            print(f"Loaded records: {row_count:,}")
            successful += 1

        except Exception as error:
            print(f"FAILED: {error}")

    # Create a simple inventory of available tables.
    tables = connection.execute(
        "SHOW TABLES"
    ).fetchall()

    print("\n" + "=" * 60)
    print("DATABASE SUMMARY")
    print("=" * 60)

    print(f"Successfully loaded: {successful}")
    print(f"Skipped: {skipped}")

    print("\nAvailable database tables:")

    for table in tables:
        name = table[0]

        count = connection.execute(
            f"SELECT COUNT(*) FROM {name}"
        ).fetchone()[0]

        print(f"{name}: {count:,} records")

    connection.close()

    print("\nDatabase build complete.")
    print(f"Saved to: {DATABASE_FILE}")


if __name__ == "__main__":
    main()
