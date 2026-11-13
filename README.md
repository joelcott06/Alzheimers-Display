How the System Works

## AI research assistant

The assistant provider is selected with `AI_PROVIDER` in `.env`. The example configuration uses OpenRouter's free-model router and falls back to a free instruction-tuned chat model if the router returns no answer text. The assistant retrieves relevant local data from IHME, NHS England, OHID Fingertips and World Bank tables, including country comparisons and the dashboard's 2030/2040/2050 prevalence projection when asked. It has no live web search or web citations.

1. Copy `.env.example` to `.env` and set `OPENROUTER_API_KEY` to your private OpenRouter key. `openrouter/free` routes each request to an available free chat model; if it returns no text, the backend tries `meta-llama/llama-3.3-70b-instruct:free`.
2. Restart the backend. Keep the key private and do not commit `.env`.

OpenRouter free variants are rate limited; see [OpenRouter's free model details](https://openrouter.ai/collections/free-models/) for current limits and availability. To use local Ollama instead, install the Ollama app, run `ollama pull gemma3:4b`, then set `AI_PROVIDER=ollama`, `OLLAMA_BASE_URL=http://localhost:11434/v1`, and `OLLAMA_MODEL=gemma3:4b` in `.env`. To use OpenAI, set `AI_PROVIDER=openai` and configure `OPENAI_API_KEY` and optionally `OPENAI_MODEL`.

The Data Explorer under Intelligence browses the registered local datasets. Select a source, search across its fields, change the page size, and export the current page as CSV.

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
