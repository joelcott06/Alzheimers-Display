
from pathlib import Path
import pandas as pd

BASE_DIR = Path(__file__).resolve().parents[2]
RAW_DIR = BASE_DIR / "data" / "raw"

FILES = [
    "nhs_organisation_diagnosis_rates.csv",
    "local_authority_diagnosis_rates.csv",
    "gp_practice_dementia_measures.csv",
    "sub_icb_dementia_measures.csv",
]

for filename in FILES:
    path = RAW_DIR / filename

    print("\n" + "=" * 65)
    print(f"FILE: {filename}")
    print("=" * 65)

    try:
        df = pd.read_csv(path, nrows=5, encoding="utf-8-sig")

        print("\nColumns:")
        for column in df.columns:
            print(f" - {column}")

        print("\nFirst five rows:")
        print(df.to_string(index=False))

        print("\nFile size:")
        print(f"{path.stat().st_size:,} bytes")

    except Exception as error:
        print(f"Could not inspect file: {error}")

print("\nInspection complete.")
