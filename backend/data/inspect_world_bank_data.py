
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

print("=" * 55)
print("WORLD BANK DATA QUALITY CHECK")
print("=" * 55)

print(f"\nTotal records: {len(df):,}")

print("\nIndicators:")
print(df.groupby("indicator")["value"].count().to_string())

print("\nYear coverage:")
print(f"Earliest year: {df['year'].min()}")
print(f"Latest year: {df['year'].max()}")

print("\nUnique country codes:")
print(df["country_code"].nunique())

print("\nMissing values:")
print(df.isna().sum().to_string())

print("\nSample country records:")
print(
    df[df["country_code"] == "GBR"]
    .head(10)
    .to_string(index=False)
)

print("\nData inspection complete.")
