
import json
from pathlib import Path
from datetime import datetime, timezone

import pandas as pd
import fingertips_py as ftp


# ==========================================
# PROJECT CONFIGURATION
# ==========================================

BASE_DIR = Path(__file__).resolve().parents[2]

RAW_DIR = BASE_DIR / "data" / "raw"
METADATA_DIR = BASE_DIR / "data" / "metadata"

RAW_DIR.mkdir(parents=True, exist_ok=True)
METADATA_DIR.mkdir(parents=True, exist_ok=True)

INDICATOR_IDS = [
    247,
    91891,
    92949,
    93026,
    91884,
    93027
]


# ==========================================
# DOWNLOAD INDIVIDUAL INDICATORS
# ==========================================

def download_indicator(indicator_id):

    print(f"\nDownloading indicator {indicator_id}...")

    df = ftp.get_data_for_indicator_at_all_available_geographies(
        indicator_id
    )

    if not isinstance(df, pd.DataFrame):
        raise TypeError("Expected a Pandas DataFrame.")

    if df.empty:
        raise ValueError("No observations returned.")

    # Record which requested indicator produced the data
    df["requested_indicator_id"] = indicator_id

    # Save each indicator separately
    output_file = (
        RAW_DIR /
        f"fingertips_indicator_{indicator_id}.csv"
    )

    df.to_csv(output_file, index=False)

    print("SUCCESS")
    print("Rows:", len(df))
    print("Saved:", output_file)

    return df


# ==========================================
# DOWNLOAD ALL SIX INDICATORS
# ==========================================

def main():

    successful_data = []
    successful_ids = []
    failed_ids = []

    print("=" * 60)
    print("ALZHEIMER'S RESEARCH PLATFORM")
    print("FINGERTIPS DATA COLLECTION")
    print("=" * 60)

    for indicator_id in INDICATOR_IDS:

        try:

            df = download_indicator(indicator_id)

            successful_data.append(df)
            successful_ids.append(indicator_id)

        except Exception as error:

            print(f"\nFAILED: Indicator {indicator_id}")
            print(type(error).__name__, error)

            failed_ids.append({
                "indicator_id": indicator_id,
                "error": str(error)
            })

    # ======================================
    # COMBINE SUCCESSFUL DATASETS
    # ======================================

    if successful_data:

        combined_df = pd.concat(
            successful_data,
            ignore_index=True,
            sort=False
        )

        combined_file = (
            RAW_DIR / "fingertips_dementia_data.csv"
        )

        combined_df.to_csv(
            combined_file,
            index=False
        )

        print("\nCOMBINED DATASET SAVED")
        print("Total rows:", len(combined_df))
        print("Columns:", combined_df.columns.tolist())

        print("\nFirst five records:")
        print(combined_df.head().to_string(index=False))

    else:

        combined_file = None
        combined_df = pd.DataFrame()

        print("\nNo indicators downloaded successfully.")

    # ======================================
    # SAVE COLLECTION MANIFEST
    # ======================================

    manifest = {
        "source": "OHID Fingertips",
        "retrieved_at": datetime.now(
            timezone.utc
        ).isoformat(),
        "requested_indicators": INDICATOR_IDS,
        "successful_indicators": successful_ids,
        "failed_indicators": failed_ids,
        "total_rows": len(combined_df),
        "combined_file": (
            str(combined_file.relative_to(BASE_DIR))
            if combined_file else None
        )
    }

    manifest_file = (
        METADATA_DIR / "fingertips_data_manifest.json"
    )

    with open(
        manifest_file,
        "w",
        encoding="utf-8"
    ) as file:

        json.dump(manifest, file, indent=4)

    # ======================================
    # FINAL SUMMARY
    # ======================================

    print("\n" + "=" * 60)
    print("COLLECTION SUMMARY")
    print("=" * 60)

    print("Successful indicators:", successful_ids)
    print("Failed indicators:", [
        item["indicator_id"] for item in failed_ids
    ])

    print("Total observations:", len(combined_df))
    print("Manifest saved:", manifest_file)

    print("\nCOLLECTION FINISHED")


if __name__ == "__main__":
    main()
