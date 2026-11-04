
from pathlib import Path
from datetime import datetime, timezone
import json
import requests

# Project folders
BASE_DIR = Path(__file__).resolve().parents[2]

RAW_DIR = BASE_DIR / "data" / "raw"
METADATA_DIR = BASE_DIR / "data" / "metadata"

RAW_DIR.mkdir(parents=True, exist_ok=True)
METADATA_DIR.mkdir(parents=True, exist_ok=True)

# Official NHS England September 2026 files
FILES = {
    "nhs_organisation_diagnosis_rates.csv": {
        "url": "https://files.digital.nhs.uk/7E/3A2846/pcdem-nhs-rate-sep-2026.csv",
        "folder": RAW_DIR,
    },
    "local_authority_diagnosis_rates.csv": {
        "url": "https://files.digital.nhs.uk/90/9F3D69/pcdem-la-rate-sep-2026.csv",
        "folder": RAW_DIR,
    },
    "gp_practice_dementia_measures.csv": {
        "url": "https://files.digital.nhs.uk/32/754307/pcdem-practice-sep-2026.csv",
        "folder": RAW_DIR,
    },
    "sub_icb_dementia_measures.csv": {
        "url": "https://files.digital.nhs.uk/E7/DD3DCB/pcdem-sub-icb-sep-2026.csv",
        "folder": RAW_DIR,
    },
    "nhs_dementia_data_dictionary.xlsx": {
        "url": "https://files.digital.nhs.uk/B7/1EE1BA/PCDD-2627-data-dictionary.xlsx",
        "folder": METADATA_DIR,
    },
    "nhs_dementia_geography_mapping.csv": {
        "url": "https://files.digital.nhs.uk/74/E26730/mapping-file-dementia-oct-2026.csv",
        "folder": METADATA_DIR,
    },
}


def download_file(filename, details):
    destination = details["folder"] / filename

    print(f"\nDownloading: {filename}")

    response = requests.get(
        details["url"],
        timeout=120
    )
    response.raise_for_status()

    if not response.content:
        raise ValueError("The downloaded file is empty.")

    destination.write_bytes(response.content)

    print(f"Saved: {destination}")
    print(f"Size: {destination.stat().st_size:,} bytes")

    return {
        "filename": filename,
        "url": details["url"],
        "saved_to": str(destination.relative_to(BASE_DIR)),
        "size_bytes": destination.stat().st_size,
        "status": "downloaded",
    }


def main():
    print("NHS Primary Care Dementia Data Downloader")
    print("Release: September 2026")
    print("-" * 50)

    results = []

    for filename, details in FILES.items():
        try:
            result = download_file(filename, details)
        except Exception as error:
            print(f"FAILED: {filename}")
            print(f"Reason: {error}")

            result = {
                "filename": filename,
                "url": details["url"],
                "status": "failed",
                "error": str(error),
            }

        results.append(result)

    manifest = {
        "source": "NHS England",
        "dataset": "Primary Care Dementia Data",
        "release": "September 2026",
        "publication_date": "2026-10-22",
        "downloaded_at": datetime.now(timezone.utc).isoformat(),
        "files": results,
    }

    manifest_path = METADATA_DIR / "nhs_dementia_manifest.json"

    manifest_path.write_text(
        json.dumps(manifest, indent=4),
        encoding="utf-8"
    )

    successful = sum(
        item["status"] == "downloaded"
        for item in results
    )

    failed = len(results) - successful

    print("\n" + "-" * 50)
    print(f"Successful downloads: {successful}")
    print(f"Failed downloads: {failed}")
    print(f"Manifest saved: {manifest_path}")

    if failed:
        print("Some files need attention. Check the errors above.")
    else:
        print("All NHS files downloaded successfully!")


if __name__ == "__main__":
    main()
