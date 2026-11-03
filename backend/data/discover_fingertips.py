
import json
import requests
from pathlib import Path

# Project directories
BASE_DIR = Path(__file__).resolve().parents[2]

METADATA_DIR = BASE_DIR / "data" / "metadata"
METADATA_DIR.mkdir(parents=True, exist_ok=True)

API_URL = "https://fingertips.phe.org.uk/api"

HEADERS = {
    "User-Agent": "Alzheimers-Research-Platform/1.0"
}


def discover_dementia_profiles():

    print("Connecting to Fingertips API...")

    response = requests.get(
        f"{API_URL}/profiles",
        headers=HEADERS,
        timeout=60
    )

    response.raise_for_status()

    profiles = response.json()

    # Save the complete API response
    all_profiles_path = (
        METADATA_DIR / "fingertips_all_profiles.json"
    )

    with open(all_profiles_path, "w", encoding="utf-8") as file:
        json.dump(profiles, file, indent=4)

    print("Total profiles returned:", len(profiles))

    # Find dementia-related profiles
    matches = []

    for profile in profiles:

        profile_text = json.dumps(
            profile,
            ensure_ascii=False
        ).lower()

        if "dementia" in profile_text or "alzheimer" in profile_text:
            matches.append(profile)

    # Save matching profiles
    matches_path = (
        METADATA_DIR / "fingertips_dementia_profiles.json"
    )

    with open(matches_path, "w", encoding="utf-8") as file:
        json.dump(matches, file, indent=4)

    print("\nDEMENTIA-RELATED PROFILES")
    print("=" * 45)

    if not matches:
        print("No matching profiles found.")
        print("Check the complete profiles JSON file.")

    for profile in matches:

        print(
            "\nProfile ID:",
            profile.get("Id")
        )

        print(
            "Profile name:",
            profile.get("Name")
        )

        print(
            "Profile key:",
            profile.get("Key")
        )

    print("\nTotal matching profiles:", len(matches))

    print("\nSaved files:")
    print(all_profiles_path)
    print(matches_path)


if __name__ == "__main__":
    discover_dementia_profiles()
