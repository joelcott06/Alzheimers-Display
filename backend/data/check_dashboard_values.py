
from pathlib import Path
import duckdb

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DATABASE_FILE = PROJECT_ROOT / "data" / "processed" / "alzheimers_research.duckdb"


def show(title, query):
    print("\n" + "=" * 85)
    print(title)
    print("=" * 85)

    connection = duckdb.connect(str(DATABASE_FILE), read_only=True)

    try:
        result = connection.execute(query).fetchdf()
        if result.empty:
            print("No matching records found.")
        else:
            print(result.to_string(index=False))
    finally:
        connection.close()


def main():
    if not DATABASE_FILE.exists():
        print(f"Database not found: {DATABASE_FILE}")
        return

    # Latest IHME global prevalence records
    show(
        "IHME: GLOBAL PREVALENCE",
        """
        SELECT country, year, measure, metric, age_group, sex,
               value, lower_estimate, upper_estimate
        FROM ihme_dementia
        WHERE LOWER(country) = 'global'
          AND measure = 'Prevalence'
          AND age_group = 'All ages'
          AND sex = 'Both'
        ORDER BY year DESC, metric
        LIMIT 10
        """
    )

    # Latest IHME UK prevalence records
    show(
        "IHME: UNITED KINGDOM PREVALENCE",
        """
        SELECT country, year, measure, metric, age_group, sex,
               value, lower_estimate, upper_estimate
        FROM ihme_dementia
        WHERE country = 'United Kingdom'
          AND measure = 'Prevalence'
          AND age_group = 'All ages'
          AND sex = 'Both'
        ORDER BY year DESC, metric
        LIMIT 10
        """
    )

    # Latest Fingertips England records
    show(
        "FINGERTIPS: ENGLAND DEMENTIA PREVALENCE",
        """
        SELECT
            "Indicator Name",
            "Area Name",
            "Area Type",
            "Sex",
            "Age",
            "Time period",
            "Value",
            "Count",
            "Denominator"
        FROM fingertips_dementia
        WHERE "Area Name" = 'England'
          AND "Area Type" = 'England'
        ORDER BY "Time period Sortable" DESC
        LIMIT 10
        """
    )

    # Latest NHS England diagnosis measures
    show(
        "NHS ENGLAND: LATEST NATIONAL DEMENTIA MEASURES",
        """
        SELECT
            geography_name,
            indicator,
            measure,
            date,
            value,
            data_quality
        FROM nhs_dementia
        WHERE geography_level = 'COUNTRY_RESPONSIBILITY'
          AND geography_code = 'ENG'
        ORDER BY date DESC, measure
        LIMIT 30
        """
    )

    # Latest available year for each IHME measure and metric
    show(
        "IHME: LATEST AVAILABLE YEARS",
        """
        SELECT
            measure,
            metric,
            MAX(year) AS latest_year,
            COUNT(*) AS records
        FROM ihme_dementia
        GROUP BY measure, metric
        ORDER BY measure, metric
        """
    )


if __name__ == "__main__":
    main()
