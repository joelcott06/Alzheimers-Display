
from pathlib import Path
import requests
import pandas as pd

BASE_DIR = Path(__file__).resolve().parents[2]

RAW_DIR = BASE_DIR / "data" / "raw"
METADATA_DIR = BASE_DIR / "data" / "metadata"
PROCESSED_DIR = BASE_DIR / "data" / "processed"

PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
METADATA_DIR.mkdir(parents=True, exist_ok=True)

API_URL = "https://api.worldbank.org/v2/country"


def download_country_metadata():
    print("Downloading official World Bank country classifications...")

    params = {
        "format": "json",
        "per_page": 400
    }

    response = requests.get(
        API_URL,
        params=params,
        timeout=120
    )
    response.raise_for_status()

    payload = response.json()

    if not isinstance(payload, list) or len(payload) < 2:
        raise ValueError("Unexpected World Bank country API response.")

    records = payload[1] or []

    countries = []

    for item in records:
        region = item.get("region") or {}
        income = item.get("incomeLevel") or {}
        lending = item.get("lendingType") or {}

        region_id = region.get("id")
        region_name = region.get("value")

        countries.append({
            "country_code": item.get("id"),
            "official_name": item.get("name"),
            "region_code": region_id,
            "region_name": region_name,
            "income_level": income.get("value"),
            "lending_type": lending.get("value"),
            "is_aggregate": (
                region_id == "NA"
                or region_name == "Aggregates"
            )
        })

    metadata = pd.DataFrame(countries)

    output = METADATA_DIR / "world_bank_country_metadata.csv"

    metadata.to_csv(
        output,
        index=False,
        encoding="utf-8-sig"
    )

    print(f"Country classifications retrieved: {len(metadata):,}")
    print(f"Saved: {output}")

    return metadata


def classify_world_bank_data(metadata):
    print("\nClassifying World Bank observations...")

    input_file = RAW_DIR / "world_bank_international_data.csv"

    df = pd.read_csv(input_file)

    # Join the official classifications to each observation.
    df = df.merge(
        metadata,
        on="country_code",
        how="left"
    )

    # Keep unknown codes separate rather than assuming
    # that they represent countries.
    df["record_type"] = "unclassified"

    df.loc[
        df["is_aggregate"] == True,
        "record_type"
    ] = "aggregate"

    df.loc[
        df["is_aggregate"] == False,
        "record_type"
    ] = "country_or_territory"

    # Save the complete classified dataset.
    all_file = PROCESSED_DIR / "world_bank_classified_data.csv"

    df.to_csv(
        all_file,
        index=False,
        encoding="utf-8-sig"
    )

    # Separate country and territory observations.
    country_data = df[
        df["record_type"] == "country_or_territory"
    ].copy()

    country_file = PROCESSED_DIR / "world_bank_country_data.csv"

    country_data.to_csv(
        country_file,
        index=False,
        encoding="utf-8-sig"
    )

    # Separate regional and income-group aggregates.
    aggregate_data = df[
        df["record_type"] == "aggregate"
    ].copy()

    aggregate_file = PROCESSED_DIR / "world_bank_aggregate_data.csv"

    aggregate_data.to_csv(
        aggregate_file,
        index=False,
        encoding="utf-8-sig"
    )

    # Save anything that could not be classified.
    unknown_data = df[
        df["record_type"] == "unclassified"
    ].copy()

    unknown_file = PROCESSED_DIR / "world_bank_unclassified_data.csv"

    unknown_data.to_csv(
        unknown_file,
        index=False,
        encoding="utf-8-sig"
    )

    print("\nCLASSIFICATION RESULTS")
    print("=" * 50)

    print(
        df["record_type"]
        .value_counts(dropna=False)
        .to_string()
    )

    print("\nUnique codes by classification:")

    print(
        df.groupby("record_type")["country_code"]
        .nunique()
        .to_string()
    )

    print("\nFiles created:")
    print(all_file)
    print(country_file)
    print(aggregate_file)
    print(unknown_file)


def main():
    metadata = download_country_metadata()
    classify_world_bank_data(metadata)

    print("\nWorld Bank processing complete.")


if __name__ == "__main__":
    main()
