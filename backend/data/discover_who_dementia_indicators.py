
from pathlib import Path
import json
import requests
import pandas as pd

BASE_DIR = Path(__file__).resolve().parents[2]

METADATA_DIR = BASE_DIR / "data" / "metadata"
METADATA_DIR.mkdir(parents=True, exist_ok=True)

API_URL = "https://ghoapi.azureedge.net/api/Indicator"

SEARCH_TERMS = [
    "Dementia",
    "Alzheimer",
]


def search_who_indicators(term):
    print(f"\nSearching WHO indicators for: {term}")

    params = {
        "$filter": f"contains(IndicatorName,'{term}')",
        "$format": "json",
    }

    response = requests.get(
        API_URL,
        params=params,
        timeout=120
    )

    response.raise_for_status()

    payload = response.json()

    records = payload.get("value", [])

    # Follow additional pages if the API supplies them.
    next_url = payload.get("@odata.nextLink")

    while next_url:
        response = requests.get(next_url, timeout=120)
        response.raise_for_status()

        payload = response.json()

        records.extend(payload.get("value", []))
        next_url = payload.get("@odata.nextLink")

    print(f"Indicators found: {len(records)}")

    return records


def main():
    all_records = []

    for term in SEARCH_TERMS:
        try:
            records = search_who_indicators(term)
            all_records.extend(records)

        except Exception as error:
            print(f"Search failed for {term}: {error}")

    # Remove duplicate indicator codes.
    unique = {}

    for record in all_records:
        code = record.get("IndicatorCode")

        if code:
            unique[code] = record

    records = list(unique.values())

    json_path = METADATA_DIR / "who_dementia_indicators.json"

    json_path.write_text(
        json.dumps(records, indent=4),
        encoding="utf-8"
    )

    if records:
        df = pd.DataFrame(records)

        csv_path = METADATA_DIR / "who_dementia_indicators.csv"

        df.to_csv(
            csv_path,
            index=False,
            encoding="utf-8-sig"
        )

        print("\nDiscovered WHO indicators:")
        for record in records:
            print(
                f"{record.get('IndicatorCode')} - "
                f"{record.get('IndicatorName')}"
            )

        print(f"\nCSV saved: {csv_path}")

    else:
        print("\nNo matching indicators were returned.")

    print(f"JSON saved: {json_path}")
    print("\nWHO indicator discovery complete.")


if __name__ == "__main__":
    main()
