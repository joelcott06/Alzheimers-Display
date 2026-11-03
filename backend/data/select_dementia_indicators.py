
import pandas as pd
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[2]

INPUT_FILE = (
    BASE_DIR
    / "data"
    / "metadata"
    / "fingertips_dementia_metadata.csv"
)

OUTPUT_FILE = (
    BASE_DIR
    / "data"
    / "metadata"
    / "selected_dementia_indicators.csv"
)

# Indicators selected for the initial research platform
SELECTED_IDS = [
    247,
    91891,
    92949,
    93026,
    91884,
    93027
]

df = pd.read_csv(INPUT_FILE)

# Select the indicators by their actual IDs
selected = df[
    df["Indicator ID"].isin(SELECTED_IDS)
].copy()

# Keep the most useful research metadata
columns_to_keep = [
    "Indicator ID",
    "Indicator",
    "Definition",
    "Data source",
    "Unit",
    "Value type",
    "Year type",
    "Frequency",
    "Caveats",
    "Date updated"
]

available_columns = [
    column for column in columns_to_keep
    if column in selected.columns
]

selected = selected[available_columns]

selected.to_csv(OUTPUT_FILE, index=False)

print("\nSELECTED DEMENTIA INDICATORS")
print("=" * 65)

print(selected.to_string(index=False))

print("\nTotal selected:", len(selected))
print("Saved to:", OUTPUT_FILE)

if len(selected) != len(SELECTED_IDS):
    print("\nWARNING: Some selected IDs were not found.")
