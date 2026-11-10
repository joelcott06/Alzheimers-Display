
from pathlib import Path
import duckdb

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DATABASE_FILE = PROJECT_ROOT / "data" / "processed" / "alzheimers_research.duckdb"

TABLES = [
    "fingertips_dementia",
    "ihme_dementia",
    "nhs_dementia",
    "world_bank_countries",
    "world_bank_aggregates",
]

def main():
    if not DATABASE_FILE.exists():
        print(f"Database not found: {DATABASE_FILE}")
        return

    connection = duckdb.connect(str(DATABASE_FILE), read_only=True)

    try:
        print("=" * 75)
        print("ALZHEIMER'S RESEARCH PLATFORM - DATABASE INSPECTION")
        print("=" * 75)

        for table in TABLES:
            print(f"\n\n{'=' * 75}")
            print(f"TABLE: {table}")
            print("=" * 75)

            schema = connection.execute(
                f"DESCRIBE SELECT * FROM {table}"
            ).fetchall()

            print("\nCOLUMNS:")
            for column in schema:
                print(f"  {column[0]} ({column[1]})")

            count = connection.execute(
                f"SELECT COUNT(*) FROM {table}"
            ).fetchone()[0]

            print(f"\nTOTAL RECORDS: {count:,}")

            print("\nSAMPLE RECORDS:")
            rows = connection.execute(
                f"SELECT * FROM {table} LIMIT 3"
            ).fetchdf()

            print(rows.to_string(index=False))

            interesting_columns = [
                column[0]
                for column in schema
                if any(
                    word in column[0].lower()
                    for word in [
                        "indicator",
                        "location",
                        "measure",
                        "metric",
                        "year",
                        "country",
                        "geography",
                        "area",
                    ]
                )
            ]

            for column in interesting_columns:
                print(f"\nDISTINCT VALUES: {column}")

                values = connection.execute(
                    f'''
                    SELECT DISTINCT "{column}"
                    FROM {table}
                    WHERE "{column}" IS NOT NULL
                    ORDER BY "{column}"
                    LIMIT 20
                    '''
                ).fetchall()

                for value in values:
                    print(f"  {value[0]}")

        print("\n\n" + "=" * 75)
        print("DATABASE INSPECTION COMPLETE")
        print("=" * 75)

    finally:
        connection.close()


if __name__ == "__main__":
    main()
