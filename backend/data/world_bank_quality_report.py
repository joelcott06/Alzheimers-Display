
from pathlib import Path
import pandas as pd

BASE_DIR = Path(__file__).resolve().parents[2]

FILE = (
    BASE_DIR
    / "data"
    / "raw"
    / "world_bank_international_data.csv"
)

df = pd.read_csv(FILE)

print("=" * 60)
print("WORLD BANK INTERNATIONAL DATA QUALITY REPORT")
print("=" * 60)

print(f"\nTotal rows: {len(df):,}")
print(f"Unique country codes: {df['country_code'].nunique()}")

print("\nRecords by indicator:")
print(
    df.groupby("indicator")["value"]
    .agg(["count", "min", "max"])
    .to_string()
)

print("\nYear range by indicator:")
print(
    df.groupby("indicator")["year"]
    .agg(["min", "max"])
    .to_string()
)

print("\nMissing values by indicator:")
print(
    df.groupby("indicator")["value"]
    .apply(lambda x: x.isna().sum())
    .to_string()
)

# ISO alpha-3 codes are three characters.
# This is a preliminary classification, not a definitive
# country/territory classification.
df["three_character_code"] = (
    df["country_code"].astype(str).str.len() == 3
)

print("\nRecords with three-character codes:")
print(df["three_character_code"].value_counts().to_string())

print("\nUnited Kingdom records:")
print(
    df[df["country_code"] == "GBR"]
    .sort_values(["indicator", "year"], ascending=[True, False])
    .head(15)
    .to_string(index=False)
)

print("\nQuality report complete.")
