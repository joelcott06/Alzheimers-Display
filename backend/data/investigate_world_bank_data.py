
from pathlib import Path
import pandas as pd

BASE_DIR = Path(__file__).resolve().parents[2]

FILE = BASE_DIR / "data" / "raw" / "world_bank_international_data.csv"

df = pd.read_csv(FILE)

print("=" * 65)
print("WORLD BANK DATA INVESTIGATION")
print("=" * 65)

# 1. Find the lowest life expectancy observations
life = df[
    (df["indicator_code"] == "SP.DYN.LE00.IN")
    & df["value"].notna()
].copy()

print("\nLOWEST LIFE EXPECTANCY OBSERVATIONS")
print(
    life.sort_values("value")
    [["country", "country_code", "year", "value"]]
    .head(10)
    .to_string(index=False)
)

# 2. Find latest available year for each indicator
print("\nLATEST AVAILABLE YEAR BY INDICATOR")

for indicator, group in df.groupby("indicator"):
    available = group[group["value"].notna()]

    if not available.empty:
        latest = available["year"].astype(int).max()

        print(f"\n{indicator}: {latest}")

# 3. Check missing 2025 observations
print("\n2025 OBSERVATIONS")

recent = df[df["year"].astype(str) == "2025"]

print(
    recent.groupby("indicator")["value"]
    .agg(
        total_records="size",
        available_values="count",
        missing_values=lambda x: x.isna().sum()
    )
    .to_string()
)

# 4. Latest available UK observation for each indicator
print("\nLATEST AVAILABLE UNITED KINGDOM OBSERVATIONS")

uk = df[
    (df["country_code"] == "GBR")
    & df["value"].notna()
].copy()

for indicator, group in uk.groupby("indicator"):
    latest = group.sort_values("year", ascending=False).iloc[0]

    print(
        f"{indicator}: "
        f"{latest['year']} = {latest['value']}"
    )

print("\nInvestigation complete.")
