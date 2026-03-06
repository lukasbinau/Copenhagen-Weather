"""
Copenhagen Weather Dashboard
10 Years of Weather Data (2016-2025)
Data source: Open-Meteo Historical Weather API
"""

from flask import Flask, render_template, jsonify
import requests
import pandas as pd
import json
import os

app = Flask(__name__)

# ── Configuration ─────────────────────────────────────────────────────────
CACHE_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "weather_cache.json")
COPENHAGEN_LAT = 55.6761
COPENHAGEN_LON = 12.5683
START_DATE = "2016-01-01"
END_DATE = "2025-12-31"

# In-memory caches
_df_cache = None
_overview_cache = None


# ── Data helpers ──────────────────────────────────────────────────────────

def fetch_raw_data():
    """Fetch weather data from Open-Meteo (file-cached)."""
    if os.path.exists(CACHE_FILE):
        with open(CACHE_FILE, "r") as f:
            return json.load(f)

    print("  Fetching weather data from Open-Meteo API ...")
    params = {
        "latitude": COPENHAGEN_LAT,
        "longitude": COPENHAGEN_LON,
        "start_date": START_DATE,
        "end_date": END_DATE,
        "daily": ",".join([
            "temperature_2m_max",
            "temperature_2m_min",
            "temperature_2m_mean",
            "precipitation_sum",
            "wind_speed_10m_max",
            "weather_code",
        ]),
        "timezone": "Europe/Copenhagen",
    }
    resp = requests.get(
        "https://archive-api.open-meteo.com/v1/archive",
        params=params,
        timeout=60,
    )
    resp.raise_for_status()
    data = resp.json()

    if "daily" not in data:
        raise ValueError(f"Unexpected API response keys: {list(data.keys())}")

    os.makedirs(os.path.dirname(CACHE_FILE), exist_ok=True)
    with open(CACHE_FILE, "w") as f:
        json.dump(data, f)
    print(f"  Cached {len(data['daily']['time'])} days of data.")
    return data


def get_dataframe():
    """Return weather data as a pandas DataFrame (memory-cached)."""
    global _df_cache
    if _df_cache is not None:
        return _df_cache

    raw = fetch_raw_data()
    d = raw["daily"]
    df = pd.DataFrame({
        "date": pd.to_datetime(d["time"]),
        "temp_max": pd.to_numeric(d.get("temperature_2m_max", []), errors="coerce"),
        "temp_min": pd.to_numeric(d.get("temperature_2m_min", []), errors="coerce"),
        "temp_mean": pd.to_numeric(d.get("temperature_2m_mean", []), errors="coerce"),
        "precipitation": pd.to_numeric(d.get("precipitation_sum", []), errors="coerce"),
        "wind_max": pd.to_numeric(d.get("wind_speed_10m_max", []), errors="coerce"),
        "weather_code": pd.to_numeric(d.get("weather_code", []), errors="coerce"),
    })
    df["year"] = df["date"].dt.year
    df["month"] = df["date"].dt.month
    df = df.fillna(0)
    _df_cache = df
    return df


def classify_weather(code):
    """Map WMO weather code to a readable category."""
    code = int(code)
    if code == 0:
        return "Clear"
    if code <= 3:
        return "Cloudy"
    if code in (45, 48):
        return "Fog"
    if code in (51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82):
        return "Rain"
    if code in (71, 73, 75, 77, 85, 86):
        return "Snow"
    if code in (95, 96, 99):
        return "Thunderstorm"
    return "Other"


def get_season(month):
    if month in (12, 1, 2):
        return "Winter"
    if month in (3, 4, 5):
        return "Spring"
    if month in (6, 7, 8):
        return "Summer"
    return "Autumn"


# ── Routes ────────────────────────────────────────────────────────────────

@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/overview")
def api_overview():
    global _overview_cache
    if _overview_cache is not None:
        return jsonify(_overview_cache)

    df = get_dataframe()

    # Key statistics
    avg_temp = round(float(df["temp_mean"].mean()), 1)

    hi_idx = df["temp_max"].idxmax()
    record_high = {
        "value": round(float(df.loc[hi_idx, "temp_max"]), 1),
        "date": df.loc[hi_idx, "date"].strftime("%b %d, %Y"),
    }
    lo_idx = df["temp_min"].idxmin()
    record_low = {
        "value": round(float(df.loc[lo_idx, "temp_min"]), 1),
        "date": df.loc[lo_idx, "date"].strftime("%b %d, %Y"),
    }

    yearly_precip = df.groupby("year")["precipitation"].sum()
    avg_yearly_precip = round(float(yearly_precip.mean()), 0)
    avg_wind = round(float(df["wind_max"].mean()), 1)
    rainy_pct = round(float((df["precipitation"] > 0.1).mean() * 100), 1)

    stats = {
        "avg_temp": avg_temp,
        "record_high": record_high,
        "record_low": record_low,
        "avg_yearly_precip": avg_yearly_precip,
        "avg_wind": avg_wind,
        "rainy_days_pct": rainy_pct,
        "total_days": int(len(df)),
    }

    # Yearly aggregates
    ya = df.groupby("year").agg(
        avg_temp=("temp_mean", "mean"),
        max_temp=("temp_max", "max"),
        min_temp=("temp_min", "min"),
        total_precip=("precipitation", "sum"),
        avg_wind=("wind_max", "mean"),
        rainy_days=("precipitation", lambda x: int((x > 0.1).sum())),
    ).round(1)

    yearly = {
        "years": ya.index.tolist(),
        "avg_temp": ya["avg_temp"].tolist(),
        "max_temp": ya["max_temp"].tolist(),
        "min_temp": ya["min_temp"].tolist(),
        "total_precip": ya["total_precip"].tolist(),
        "avg_wind": ya["avg_wind"].tolist(),
        "rainy_days": ya["rainy_days"].tolist(),
    }

    # Monthly averages across all years
    num_years = df["year"].nunique()
    ma = df.groupby("month").agg(
        avg_temp=("temp_mean", "mean"),
        avg_max=("temp_max", "mean"),
        avg_min=("temp_min", "mean"),
        total_precip=("precipitation", "sum"),
        avg_wind=("wind_max", "mean"),
    ).round(1)
    ma["avg_precip"] = (ma["total_precip"] / num_years).round(1)

    month_names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
                   "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    monthly_avg = {
        "months": month_names,
        "avg_temp": ma["avg_temp"].tolist(),
        "avg_max": ma["avg_max"].tolist(),
        "avg_min": ma["avg_min"].tolist(),
        "avg_precip": ma["avg_precip"].tolist(),
        "avg_wind": ma["avg_wind"].tolist(),
    }

    # Weather type distribution
    wt = df["weather_code"].apply(classify_weather).value_counts()
    weather_types = {"labels": wt.index.tolist(), "counts": wt.values.tolist()}

    # Seasonal
    df_s = df.copy()
    df_s["season"] = df_s["month"].apply(get_season)
    order = ["Winter", "Spring", "Summer", "Autumn"]
    sa = df_s.groupby("season").agg(
        avg_temp=("temp_mean", "mean"),
        avg_max=("temp_max", "mean"),
        avg_min=("temp_min", "mean"),
        avg_precip=("precipitation", "mean"),
        avg_wind=("wind_max", "mean"),
    ).round(1).reindex(order)

    seasonal = {
        "seasons": order,
        "avg_temp": sa["avg_temp"].tolist(),
        "avg_max": sa["avg_max"].tolist(),
        "avg_min": sa["avg_min"].tolist(),
        "avg_precip": (sa["avg_precip"] * 91).round(0).tolist(),
        "avg_wind": sa["avg_wind"].tolist(),
    }

    # Heatmap – monthly average temp per year
    hm = df.groupby(["year", "month"])["temp_mean"].mean().round(1)
    heatmap = [{"year": int(yr), "month": int(mo), "temp": float(t)}
               for (yr, mo), t in hm.items()]

    result = {
        "stats": stats,
        "yearly": yearly,
        "monthly_avg": monthly_avg,
        "weather_types": weather_types,
        "seasonal": seasonal,
        "heatmap": heatmap,
        "available_years": sorted(df["year"].unique().tolist()),
    }
    _overview_cache = result
    return jsonify(result)


@app.route("/api/daily/<int:year>")
def api_daily(year):
    df = get_dataframe()
    ydf = df[df["year"] == year]
    if ydf.empty:
        return jsonify({"error": "No data for this year"}), 404
    return jsonify({
        "year": year,
        "dates": ydf["date"].dt.strftime("%Y-%m-%d").tolist(),
        "temp_mean": ydf["temp_mean"].round(1).tolist(),
        "temp_max": ydf["temp_max"].round(1).tolist(),
        "temp_min": ydf["temp_min"].round(1).tolist(),
        "precipitation": ydf["precipitation"].round(1).tolist(),
        "wind_max": ydf["wind_max"].round(1).tolist(),
    })


# ── Entry point ───────────────────────────────────────────────────────────
if __name__ == "__main__":
    print("=" * 50)
    print("  Copenhagen Weather Dashboard")
    print("  Loading weather data...")
    print("=" * 50)
    fetch_raw_data()
    print("  Data ready!")
    print("  Starting server at http://localhost:5000")
    print("=" * 50)
    app.run(debug=True, port=5000)
