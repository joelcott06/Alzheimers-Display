
from pathlib import Path
import pandas as pd

# Project folders
BASE_DIR = Path(__file__).resolve().parents[2]
RAW_DIR = BASE_DIR / "data" / "raw"
PROCESSED_DIR = BASE_DIR / "data" / "processed"

INPUT_FILE = RAW_DIR / "ihme_gbd_dementia_annual.csv"
OUTPUT_FILE = PROCESSED_DIR / "ihme_gbd_dementia_processed.csv"

# Required columns from the IHME download
REQUIRED_COLUMNS = [
    "population_group_id",
    "population_group_name",
    "measure_id",
    "measure_name",
    "location_id",
    "location_name",
    "sex_id",
    "sex_name",
    "age_id",
    "age_name",
    "cause_id",
    "cause_name",
    "metric_id",
    "metric_name",
    "year",
    "val",
    "upper",
    "lower",
]


def main():
    print("=" * 60)
    print("IHME DEMENTIA DATA PROCESSING")
    print("=" * 60)

    if not INPUT_FILE.exists():
        raise FileNotFoundError(
            f"IHME file not found: {INPUT_FILE}"
        )

    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)

    print("\nReading original IHME data...")
    df = pd.read_csv(INPUT_FILE)

    print(f"Original records: {len(df):,}")

    # Check the expected structure
    missing_columns = [
        column for column in REQUIRED_COLUMNS
        if column not in df.columns
    ]

    if missing_columns:
        raise ValueError(
            f"Missing expected columns: {missing_columns}"
        )

    # Keep only the fields required for analysis
    df = df[REQUIRED_COLUMNS].copy()

    # Convert numeric fields safely
    numeric_columns = [
        "population_group_id",
        "measure_id",
        "location_id",
        "sex_id",
        "age_id",
        "cause_id",
        "metric_id",
        "year",
        "val",
        "upper",
        "lower",
    ]

    for column in numeric_columns:
        df[column] = pd.to_numeric(
            df[column], errors="coerce"
        )

    # Remove records without a usable year or estimate
    before = len(df)
    df = df.dropna(subset=["year", "val"])
    removed = before - len(df)

    # Standardise column names
    df = df.rename(columns={
        "population_group_name": "population_group",
        "measure_name": "measure",
        "location_name": "country",
        "sex_name": "sex",
        "age_name": "age_group",
        "cause_name": "cause",
        "metric_name": "metric",
        "val": "value",
        "upper": "upper_estimate",
        "lower": "lower_estimate",
    })

    # Sort for easier analysis and display
    df = df.sort_values(
        ["country", "measure", "metric", "year"]
    ).reset_index(drop=True)

    # Save processed data
    df.to_csv(OUTPUT_FILE, index=False, encoding="utf-8-sig")

    print("\nPROCESSING RESULTS")
    print("-" * 60)
    print(f"Processed records: {len(df):,}")
    print(f"Removed incomplete records: {removed:,}")
    print(f"Countries and territories: {df['country'].nunique()}")
    print(f"Years: {df['year'].min():.0f}–{df['year'].max():.0f}")

    print("\nMeasures:")
    print(df["measure"].value_counts().to_string())

    print("\nMetrics:")
    print(df["metric"].value_counts().to_string())

    print("\nUK records:")
    uk = df[df["country"] == "United Kingdom"]
    print(f"{len(uk):,}")

    print("\nSaved processed dataset:")
    print(OUTPUT_FILE)

    print("\nIHME processing complete.")


if __name__ == "__main__":
    main()
