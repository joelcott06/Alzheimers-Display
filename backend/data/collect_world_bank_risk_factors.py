
from pathlib import Path
import time
import requests
import pandas as pd

# --------------------------------------------------
# PATHS
# --------------------------------------------------

BASE_DIR = Path(__file__).resolve().parents[2]

RAW_DIR = BASE_DIR / "data" / "raw"
PROCESSED_DIR = BASE_DIR / "data" / "processed"
METADATA_DIR = BASE_DIR / "data" / "metadata"

for folder in [RAW_DIR, PROCESSED_DIR, METADATA_DIR]:
    folder.mkdir(parents=True, exist_ok=True)


# --------------------------------------------------
# WORLD BANK INDICATORS
# --------------------------------------------------

INDICATORS = {
    "SH.STA.DIAB.ZS": {
        "name": "Diabetes prevalence",
        "category": "Diabetes",
        "unit": "%",
        "description": "Diabetes prevalence in the adult population.",
        "source": "World Bank / WHO",
    },
    "SH.STA.OB18.ZS": {
        "name": "Prevalence of obesity",
        "category": "Obesity",
        "unit": "%",
        "description": "Percentage of adults aged 18 and above with obesity.",
        "source": "World Bank / WHO",
    },
    "SH.PRV.SMOK": {
        "name": "Prevalence of current tobacco use",
        "category": "Smoking and tobacco",
        "unit": "%",
        "description": "Percentage of the population aged 15 and above currently using tobacco.",
        "source": "World Bank / WHO",
    },
    "EN.ATM.PM25.MC.M3": {
        "name": "PM2.5 air pollution exposure",
        "category": "Environmental exposure",
        "unit": "micrograms per cubic metre",
        "description": "Population-weighted mean annual exposure to ambient PM2.5 pollution.",
        "source": "World Bank / IHME",
    },
}

API_BASE = "https://api.worldbank.org/v2"


# --------------------------------------------------
# DOWNLOAD ONE INDICATOR
# --------------------------------------------------

def download_indicator(indicator_code, metadata):

    print(f"\nDownloading: {metadata['name']}")
    print(f"Indicator code: {indicator_code}")

    records = []
    page = 1
    total_pages = 1

    while page <= total_pages:

        url = (
            f"{API_BASE}/country/all/indicator/"
            f"{indicator_code}"
        )

        params = {
            "format": "json",
            "per_page": 20000,
            "page": page,
        }

        response = requests.get(
            url,
            params=params,
            timeout=180,
        )

        response.raise_for_status()

        payload = response.json()

        if (
            not isinstance(payload, list)
            or len(payload) < 2
            or payload[1] is None
        ):
            print("No observations returned for this indicator.")
            break

        page_info = payload[0]
        total_pages = page_info.get("pages", 1)

        for item in payload[1]:

            country = item.get("country") or {}
            countryiso = item.get("countryiso3code")

            country_name = country.get("value")
            country_code = countryiso

            # Retain valid observations only.
            if item.get("value") is None:
                continue

            records.append({
                "country": country_name,
                "country_code": country_code,
                "year": int(item["date"]),
                "indicator_code": indicator_code,
                "indicator": metadata["name"],
                "value": float(item["value"]),
                "unit": metadata["unit"],
                "category": metadata["category"],
                "description": metadata["description"],
                "source": metadata["source"],
            })

        print(
            f"Page {page}/{total_pages} processed "
            f"({len(records):,} observations collected)"
        )

        page += 1

        if page <= total_pages:
            time.sleep(0.2)

    return records


# --------------------------------------------------
# DOWNLOAD OFFICIAL COUNTRY CLASSIFICATIONS
# --------------------------------------------------

def download_country_metadata():

    print("\nDownloading World Bank country classifications...")

    response = requests.get(
        f"{API_BASE}/country",
        params={
            "format": "json",
            "per_page": 400,
        },
        timeout=120,
    )

    response.raise_for_status()

    payload = response.json()

    if not isinstance(payload, list) or len(payload) < 2:
        raise ValueError(
            "Unexpected World Bank country metadata response."
        )

    records = []

    for item in payload[1] or []:

        region = item.get("region") or {}
        income = item.get("incomeLevel") or {}
        lending = item.get("lendingType") or {}

        region_id = region.get("id")
        region_name = region.get("value")

        records.append({
            "country_code": item.get("id"),
            "official_name": item.get("name"),
            "region_code": region_id,
            "region_name": region_name,
            "income_level": income.get("value"),
            "lending_type": lending.get("value"),
            "is_aggregate": (
                region_id == "NA"
                or region_name == "Aggregates"
            ),
        })

    metadata = pd.DataFrame(records)

    output = METADATA_DIR / "world_bank_country_metadata.csv"

    metadata.to_csv(
        output,
        index=False,
        encoding="utf-8-sig",
    )

    print(f"Country classifications saved: {len(metadata):,}")

    return metadata


# --------------------------------------------------
# CLASSIFY AND SAVE OBSERVATIONS
# --------------------------------------------------

def process_observations(records, metadata):

    if not records:
        raise ValueError(
            "No risk-factor observations were downloaded."
        )

    df = pd.DataFrame(records)

    # Join official World Bank classifications.
    df = df.merge(
        metadata,
        on="country_code",
        how="left",
    )

    df["record_type"] = "unclassified"

    df.loc[
        df["is_aggregate"] == True,
        "record_type"
    ] = "aggregate"

    df.loc[
        df["is_aggregate"] == False,
        "record_type"
    ] = "country_or_territory"

    # Sort for consistent processing.
    df = df.sort_values(
        ["indicator_code", "country", "year"]
    )

    # Save complete dataset.
    all_file = (
        PROCESSED_DIR /
        "world_bank_risk_factors.csv"
    )

    df.to_csv(
        all_file,
        index=False,
        encoding="utf-8-sig",
    )

    # Save country and territory observations.
    country_data = df[
        df["record_type"] == "country_or_territory"
    ].copy()

    country_file = (
        PROCESSED_DIR /
        "world_bank_risk_factors_countries.csv"
    )

    country_data.to_csv(
        country_file,
        index=False,
        encoding="utf-8-sig",
    )

    # Save regional and income-group aggregates.
    aggregate_data = df[
        df["record_type"] == "aggregate"
    ].copy()

    aggregate_file = (
        PROCESSED_DIR /
        "world_bank_risk_factors_aggregates.csv"
    )

    aggregate_data.to_csv(
        aggregate_file,
        index=False,
        encoding="utf-8-sig",
    )

    # Save observations that could not be classified.
    unknown_data = df[
        df["record_type"] == "unclassified"
    ].copy()

    unknown_file = (
        PROCESSED_DIR /
        "world_bank_risk_factors_unclassified.csv"
    )

    unknown_data.to_csv(
        unknown_file,
        index=False,
        encoding="utf-8-sig",
    )

    # Save indicator definitions.
    definitions = []

    for code, details in INDICATORS.items():
        definitions.append({
            "indicator_code": code,
            **details,
        })

    definitions_file = (
        METADATA_DIR /
        "world_bank_risk_factor_indicators.csv"
    )

    pd.DataFrame(definitions).to_csv(
        definitions_file,
        index=False,
        encoding="utf-8-sig",
    )

    # Report results.
    print("\nRISK FACTOR DATASET RESULTS")
    print("=" * 55)

    print(f"Total observations: {len(df):,}")

    print("\nObservations by indicator:")

    print(
        df.groupby(
            ["indicator_code", "indicator"]
        ).size().to_string()
    )

    print("\nClassification results:")

    print(
        df["record_type"]
        .value_counts()
        .to_string()
    )

    print("\nYear coverage by indicator:")

    print(
        df.groupby("indicator_code")["year"]
        .agg(["min", "max", "count"])
        .to_string()
    )

    print("\nFiles created:")
    print(all_file)
    print(country_file)
    print(aggregate_file)
    print(unknown_file)
    print(definitions_file)

    return df


# --------------------------------------------------
# MAIN
# --------------------------------------------------

def main():

    print("=" * 60)
    print("WORLD BANK RISK FACTOR DATA COLLECTION")
    print("=" * 60)

    metadata = download_country_metadata()

    all_records = []

    for indicator_code, details in INDICATORS.items():

        try:
            observations = download_indicator(
                indicator_code,
                details,
            )

            all_records.extend(observations)

        except requests.RequestException as error:

            print(
                f"\nDOWNLOAD FAILED: {indicator_code}"
            )
            print(error)

        except Exception as error:

            print(
                f"\nPROCESSING FAILED: {indicator_code}"
            )
            print(error)

    if not all_records:
        raise RuntimeError(
            "No indicator data could be downloaded. "
            "Check the API connection and indicator codes."
        )

    process_observations(
        all_records,
        metadata,
    )

    print("\nWorld Bank risk-factor collection complete.")


if __name__ == "__main__":
    main()
