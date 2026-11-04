
from pathlib import Path
import pandas as pd

# Project directories
BASE_DIR = Path(__file__).resolve().parents[2]
RAW_DIR = BASE_DIR / "data" / "raw"
PROCESSED_DIR = BASE_DIR / "data" / "processed"

PROCESSED_DIR.mkdir(parents=True, exist_ok=True)

# NHS source files
FILES = [
    "nhs_organisation_diagnosis_rates.csv",
    "local_authority_diagnosis_rates.csv",
    "gp_practice_dementia_measures.csv",
    "sub_icb_dementia_measures.csv",
]

# Standard columns shared by all four datasets
STANDARD_COLUMNS = [
    "source_file",
    "geography_level",
    "geography_code",
    "ons_code",
    "geography_name",
    "indicator",
    "measure",
    "breakdown",
    "age",
    "gender",
    "ethnicity",
    "dementia_type",
    "residential_type",
    "date",
    "value",
    "data_quality",
]


def get_column(df, column):
    """Return a column, or an empty series if it does not exist."""
    if column in df.columns:
        return df[column]

    return pd.Series(pd.NA, index=df.index)


def standardise_file(filename):
    path = RAW_DIR / filename

    print(f"\nProcessing: {filename}")

    df = pd.read_csv(path, encoding="utf-8-sig")

    # Different NHS files use different names for geography fields.
    geography_code = get_column(df, "ORG_CODE").fillna(
        get_column(df, "ODS_CODE")
    )

    ons_code = get_column(df, "ONS_CODE")

    geography_name = get_column(df, "NAME")

    # The first two files use INDICATOR.
    # The practice and sub-ICB files use MEASURE.
    indicator = get_column(df, "INDICATOR").fillna(
        get_column(df, "MEASURE")
    )

    measure = get_column(df, "MEASURE")

    result = pd.DataFrame({
        "source_file": filename,
        "geography_level": get_column(df, "ORG_TYPE"),
        "geography_code": geography_code,
        "ons_code": ons_code,
        "geography_name": geography_name,
        "indicator": indicator,
        "measure": measure,
        "breakdown": get_column(df, "BREAKDOWN"),
        "age": get_column(df, "AGE"),
        "gender": get_column(df, "GENDER"),
        "ethnicity": get_column(df, "ETHNICITY"),
        "dementia_type": get_column(df, "DEMENTIA_TYPE"),
        "residential_type": get_column(df, "RESIDENTIAL_TYPE"),
        "date": get_column(df, "ACH_DATE"),
        "value": get_column(df, "VALUE"),
        "data_quality": get_column(df, "DQ"),
    })

    # Convert values into numeric data for analysis.
    result["value"] = pd.to_numeric(
        result["value"],
        errors="coerce"
    )

    # Standardise dates.
    result["date"] = pd.to_datetime(
        result["date"],
        format="%d-%b-%y",
        errors="coerce"
    )

    # Remove completely empty rows.
    result = result.dropna(
        subset=["geography_name", "measure", "value"],
        how="all"
    )

    print(f"Rows processed: {len(result):,}")
    print(f"Columns standardised: {len(result.columns)}")

    return result


def main():
    datasets = []

    for filename in FILES:
        try:
            dataset = standardise_file(filename)
            datasets.append(dataset)
        except Exception as error:
            print(f"ERROR processing {filename}: {error}")

    if not datasets:
        print("\nNo datasets were successfully processed.")
        return

    combined = pd.concat(
        datasets,
        ignore_index=True
    )

    # Keep the column order consistent.
    combined = combined[STANDARD_COLUMNS]

    output_file = (
        PROCESSED_DIR / "nhs_dementia_standardised.csv"
    )

    combined.to_csv(
        output_file,
        index=False,
        encoding="utf-8-sig"
    )

    print("\n" + "=" * 55)
    print("NHS DATA PROCESSING COMPLETE")
    print("=" * 55)

    print(f"Total rows: {len(combined):,}")
    print(f"Total columns: {len(combined.columns)}")
    print(f"Output: {output_file}")

    print("\nRows by geography:")
    print(
        combined["geography_level"]
        .value_counts(dropna=False)
        .to_string()
    )

    print("\nAvailable measures:")
    print(
        combined["measure"]
        .value_counts()
        .head(15)
        .to_string()
    )


if __name__ == "__main__":
    main()
