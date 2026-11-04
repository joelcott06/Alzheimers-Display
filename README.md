How the System Works

![alt text](image.png)



File	Purpose
collect_sources.py	Intended to organise or collect information about available research sources. Its exact behaviour depends on its code; we should inspect it before relying on it.
discover_fingertips.py	Searches the Fingertips API for available profiles, including the Dementia Profile.
download_dementia_metadata.py	Downloads Fingertips indicator descriptions and metadata, rather than the actual statistical observations.
download_dementia_data.py	Downloads actual Fingertips dementia indicator observations.
download_nhs_dementia_data.py	Downloads the six NHS England files, including statistical datasets, a data dictionary and geography mapping.
download_world_bank_data.py	Downloads international population, ageing and life-expectancy indicators.

File	Purpose
inspect_nhs_dementia_data.py	Examines NHS files, displaying their column names, sample records and file sizes.
inspect_world_bank_data.py	Examines international data, including years, country codes and missing values.
select_dementia_indicators.py	Selects relevant Fingertips indicators from the larger collection of available indicators.
test_fingertips_download.py	Tests whether a particular Fingertips indicator can be downloaded successfully.

File	Purpose
process_nhs_dementia_data.py	Converts the four NHS datasets into one consistent table with standardised column names and data types.