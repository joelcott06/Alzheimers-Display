
import requests
import pandas as pd
from pathlib import Path
from io import BytesIO

BASE_DIR = Path(__file__).resolve().parents[2]

RAW_DIR = BASE_DIR / "data" / "raw"
METADATA_DIR = BASE_DIR / "data" / "metadata"

RAW_DIR.mkdir(parents=True, exist_ok=True)
METADATA_DIR.mkdir(parents=True, exist_ok=True)

API_URL = "https://fingertips.phe.org.uk/api"

PROFILE_ID = 84

def download_metadata():

    print("Connecting to Fingertips...")
    print("Retrieving Dementia Profile metadata...")

    url = (
        f"{API_URL}/indicator_metadata/csv/"
        f"by_profile_id?profile_id={PROFILE_ID}"
    )

    response = requests.get(
        url,
        headers={"User-Agent": "Alzheimers-Research-Platform/1.0"},
        timeout=60
    )

    response.raise_for_status()

    df = pd.read_csv(BytesIO(response.content))

    # Save complete metadata
    output_path = (
        METADATA_DIR / "fingertips_dementia_metadata.csv"
    )

    df.to_csv(output_path, index=False)

    print("\nMETADATA DOWNLOAD SUCCESSFUL")
    print("Total indicators:", len(df))
    print("Available columns:", df.columns.tolist())

    # Find relevant indicators
    search_terms = ["dementia", "alzheimer"]

    text_columns = df.select_dtypes(
        include=["object"]
    ).fillna("")

    searchable_text = text_columns.astype(str).agg(
        " ".join, axis=1
    ).str.lower()

    relevant = df[
        searchable_text.str.contains(
            "|".join(search_terms),
            regex=True
        )
    ]

    print("\nRELEVANT DEMENTIA INDICATORS")
    print("=" * 60)

    if relevant.empty:
        print("No matching indicators found.")
    else:
        print(relevant.to_string(index=False))

    relevant.to_csv(
        METADATA_DIR / "fingertips_relevant_indicators.csv",
        index=False
    )

    print("\nSaved complete metadata:", output_path)
    print("Saved filtered indicators.")

if __name__ == "__main__":
    try:
        download_metadata()
    except Exception as error:
        print("\nDOWNLOAD FAILED:")
        print(error)
