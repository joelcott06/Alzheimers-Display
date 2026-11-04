
from pathlib import Path
from datetime import datetime, timezone
import json
import requests
import pandas as pd

BASE_DIR = Path(__file__).resolve().parents[2]

RAW_DIR = BASE_DIR / "data" / "raw"
METADATA_DIR = BASE_DIR / "data" / "metadata"

RAW_DIR.mkdir(parents=True, exist_ok=True)
METADATA_DIR.mkdir(parents=True, exist_ok=True)

API_BASE = "https://api.worldbank.org/v2"

INDICATORS = {
    "SP.POP.TOTL": "Total population",
    "SP.POP.65UP.TO.ZS": "Population aged 65 and above (%)",
    "SP.DYN.LE00.IN": "Life expectancy at birth (years)",
}


def download_indicator(indicator_code, indicator_name):
    print(f"\nDownloading: {indicator_name}")

    url = (
        f"{API_BASE}/country/all/indicator/"
        f"{indicator_code}"
    )

    params = {
        "format": "json",
        "per_page": 20000,
        "date": "1960:2025",
    }

    response = requests.get(
        url,
        params=params,
        timeout=120
    )

    response.raise_for_status()

    payload = response.json()

    if not isinstance(payload, list) or len(payload) < 2:
        raise ValueError("Unexpected World Bank API response.")

    metadata = payload[0]
    records = payload[1] or []

    results = []

    for record in records:
        country = record.get("country", {})

        results.append({
            "country": country.get("value"),
            "country_code": record.get("countryiso3code"),
            "year": record.get("date"),
            "indicator_code": indicator_code,
            "indicator": indicator_name,
            "value": record.get("value"),
            "unit": record.get("unit"),
        })

    df = pd.DataFrame(results)

    print(f"Records retrieved: {len(df):,}")
    print(f"API pages: {metadata.get('pages', 'unknown')}")

    return df


def main():
    datasets = []
    manifest = {
        "source": "World Bank",
        "api": API_BASE,
        "downloaded_at": datetime.now(timezone.utc).isoformat(),
        "indicators": {},
    }

    for code, name in INDICATORS.items():
        try:
            df = download_indicator(code, name)

            if df.empty:
                raise ValueError("No records returned.")

            output = RAW_DIR / f"world_bank_{code.lower().replace('.', '_')}.csv"

            df.to_csv(
                output,
                index=False,
                encoding="utf-8-sig"
            )

            datasets.append(df)

            manifest["indicators"][code] = {
                "name": name,
                "records": len(df),
                "file": str(output.relative_to(BASE_DIR)),
                "status": "downloaded",
            }

            print(f"Saved: {output}")

        except Exception as error:
            print(f"FAILED: {code} - {error}")

            manifest["indicators"][code] = {
                "name": name,
                "status": "failed",
                "error": str(error),
            }

    if datasets:
        combined = pd.concat(
            datasets,
            ignore_index=True
        )

        combined_path = RAW_DIR / "world_bank_international_data.csv"

        combined.to_csv(
            combined_path,
            index=False,
            encoding="utf-8-sig"
        )

        print("\nCombined international dataset saved:")
        print(combined_path)
        print(f"Total records: {len(combined):,}")

    manifest_path = METADATA_DIR / "world_bank_manifest.json"

    manifest_path.write_text(
        json.dumps(manifest, indent=4),
        encoding="utf-8"
    )

    print("\nWorld Bank collection finished.")
    print(f"Manifest: {manifest_path}")


if __name__ == "__main__":
    main()
