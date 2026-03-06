# Copenhagen Weather Dashboard

A beautiful local dashboard displaying 10 years of weather data for Copenhagen, Denmark (2016–2025).

## Features

- **Overview** – Key statistics and yearly temperature trend
- **Temperature** – Monthly patterns and a year × month heatmap
- **Precipitation** – Yearly totals and monthly patterns
- **Wind & Weather** – Weather-type distribution, seasonal comparison, wind trends
- **Year Explorer** – Select any year to view daily temperature and precipitation

## Quick Start

```bash
pip install -r requirements.txt
python app.py
```

Then open **http://localhost:5000** in your browser.

> On first launch the app downloads weather data from Open-Meteo and caches it locally.
> Subsequent launches load instantly from the cache.

## Data Source

Historical weather data provided by the [Open-Meteo Archive API](https://open-meteo.com/) (free, no API key required).
