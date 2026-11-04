
from pathlib import Path
import pandas as pd
import fingertips_py as ftp

BASE_DIR = Path(__file__).resolve().parents[2]
OUTPUT_DIR = BASE_DIR / "data" / "raw"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

INDICATOR_ID = 247

print(f"Testing Fingertips indicator {INDICATOR_ID}...", flush=True)

try:
    df = ftp.get_data_for_indicator_at_all_available_geographies(
        INDICATOR_ID
    )

    print("Returned object:", type(df).__name__)

    if not isinstance(df, pd.DataFrame):
        raise TypeError("Expected a pandas DataFrame.")

    print("Rows returned:", len(df))
    print("Columns:", df.columns.tolist())

    if df.empty:
        print("No observations returned.")
    else:
        print("\nFirst five records:")
        print(df.head().to_string(index=False))

        output_file = (
            OUTPUT_DIR / "fingertips_test_indicator_247.csv"
        )

        df.to_csv(output_file, index=False)

        print("\nCSV saved successfully:")
        print(output_file)

except Exception as error:
    print("\nDOWNLOAD FAILED")
    print(type(error).__name__, str(error))
