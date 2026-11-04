
from pathlib import Path
import pandas as pd

BASE_DIR = Path(__file__).resolve().parents[2]

FILE = (
    BASE_DIR
    / "data"
    / "processed"
    / "ihme_gbd_dementia_processed.csv"
)

df = pd.read_csv(FILE)

print("=" * 55)
print("IHME DATA VALIDATION")
print("=" * 55)

print(f"\nTotal records: {len(df):,}")

print("\nMissing values:")
print(df.isna().sum().to_string())

# Check estimate intervals
valid_intervals = df.dropna(
    subset=["lower_estimate", "value", "upper_estimate"]
)

invalid_intervals = valid_intervals[
    (valid_intervals["lower_estimate"] > valid_intervals["value"])
    | (valid_intervals["value"] > valid_intervals["upper_estimate"])
]

print(f"\nRecords with invalid uncertainty intervals: {len(invalid_intervals):,}")

# Check duplicate observations
key_columns = [
    "location_id",
    "measure_id",
    "metric_id",
    "sex_id",
    "age_id",
    "cause_id",
    "year",
]

duplicates = df.duplicated(subset=key_columns).sum()

print(f"Duplicate observations: {duplicates:,}")

# Show the latest UK observations
uk = df[df["country"] == "United Kingdom"]

print("\nLatest UK observations:")
print(
    uk.sort_values("year", ascending=False)
    .groupby(["measure", "metric"], as_index=False)
    .first()[
        ["measure", "metric", "year", "value",
         "lower_estimate", "upper_estimate"]
    ].to_string(index=False)
)

print("\nValidation complete.")
