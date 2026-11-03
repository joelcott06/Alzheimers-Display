
import json
from pathlib import Path
from datetime import datetime, timezone

import pandas as pd
import requests


# Project directories
BASE_DIR = Path(__file__).resolve().parents[2]

RAW_DIR = BASE_DIR / "data" / "raw"
METADATA_DIR = BASE_DIR / "data" / "metadata"

RAW_DIR.mkdir(parents=True, exist_ok=True)
METADATA_DIR.mkdir(parents=True, exist_ok=True)


def download_owid_dementia():

    print("\nConnecting to Our World in Data...")

    base_url = (
        "https://ourworldindata.org/grapher/"
        "prevalence-of-dementias"
    )

    csv_url = base_url + ".csv"
    metadata_url = base_url + ".metadata.json"

    # Download CSV
    response = requests.get(csv_url, timeout=60)
    response.raise_for_status()

    csv_path = RAW_DIR / "owid_dementia_prevalence.csv"
    csv_path.write_bytes(response.content)

    # Load dataset
    df = pd.read_csv(csv_path)

    print("\nDOWNLOAD SUCCESSFUL")
    print("----------------------------")
    print("Dataset: Dementia prevalence")
    print("Rows:", len(df))
    print("Columns:", df.columns.tolist())

    print("\nFirst five records:")
    print(df.head().to_string(index=False))

    # Download metadata
    metadata_response = requests.get(
        metadata_url,
        timeout=60
    )

    metadata_response.raise_for_status()

    metadata = metadata_response.json()

    metadata_path = (
        METADATA_DIR / "owid_dementia_metadata.json"
    )

    with open(metadata_path, "w", encoding="utf-8") as file:
        json.dump(metadata, file, indent=4)

    # Save collection information
    manifest = {
        "source": "Our World in Data",
        "dataset": "Prevalence of dementias",
        "url": base_url,
        "retrieved_at": datetime.now(
            timezone.utc
        ).isoformat(),
        "classification": "Dementia overall",
        "notes": (
            "Not Alzheimer's-specific. "
            "Check underlying source and licence."
        )
    }

    manifest_path = (
        METADATA_DIR / "owid_dementia_manifest.json"
    )

    with open(manifest_path, "w", encoding="utf-8") as file:
        json.dump(manifest, file, indent=4)

    print("\nFiles saved successfully.")
    print("CSV:", csv_path)
    print("Metadata:", metadata_path)
    print("Manifest:", manifest_path)

    return df


if __name__ == "__main__":

    try:
        download_owid_dementia()

    except Exception as error:
        print("\nDATA DOWNLOAD FAILED")
        print(error)
