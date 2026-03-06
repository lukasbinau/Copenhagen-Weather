"""
Generate static JSON data files from the cached weather data.
Run once to produce the files needed for the static GitHub Pages site.
"""

import json, os
import pandas as pd


CACHE_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "weather_cache.json")


def get_dataframe():
    if not os.path.exists(CACHE_FILE):
        raise FileNotFoundError(f"Cache file not found: {CACHE_FILE}\nRun app.py first to download the data.")
    with open(CACHE_FILE, "r") as f:
        raw = json.load(f)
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
    return df.fillna(0)


def classify_weather(code):
    code = int(code)
    if code == 0: return "Clear"
    if code <= 3: return "Cloudy"
    if code in (45, 48): return "Fog"
    if code in (51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82): return "Rain"
    if code in (71, 73, 75, 77, 85, 86): return "Snow"
    if code in (95, 96, 99): return "Thunderstorm"
    return "Other"


def get_season(month):
    if month in (12, 1, 2): return "Winter"
    if month in (3, 4, 5): return "Spring"
    if month in (6, 7, 8): return "Summer"
    return "Autumn"

OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
os.makedirs(OUT_DIR, exist_ok=True)

df = get_dataframe()

# ── Overview JSON (same logic as /api/overview) ──────────────────

num_years = df["year"].nunique()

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

wt = df["weather_code"].apply(classify_weather).value_counts()
weather_types = {"labels": wt.index.tolist(), "counts": wt.values.tolist()}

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

hm = df.groupby(["year", "month"])["temp_mean"].mean().round(1)
heatmap = [{"year": int(yr), "month": int(mo), "temp": float(t)}
           for (yr, mo), t in hm.items()]

overview = {
    "stats": stats,
    "yearly": yearly,
    "monthly_avg": monthly_avg,
    "weather_types": weather_types,
    "seasonal": seasonal,
    "heatmap": heatmap,
    "available_years": sorted(df["year"].unique().tolist()),
}

path = os.path.join(OUT_DIR, "overview.json")
with open(path, "w") as f:
    json.dump(overview, f)
print(f"  ✓ {path}  ({os.path.getsize(path) / 1024:.1f} KB)")


# ── Daily JSON per year (same logic as /api/daily/<year>) ────────

for year in sorted(df["year"].unique()):
    ydf = df[df["year"] == year]
    daily = {
        "year": int(year),
        "dates": ydf["date"].dt.strftime("%Y-%m-%d").tolist(),
        "temp_mean": ydf["temp_mean"].round(1).tolist(),
        "temp_max": ydf["temp_max"].round(1).tolist(),
        "temp_min": ydf["temp_min"].round(1).tolist(),
        "precipitation": ydf["precipitation"].round(1).tolist(),
        "wind_max": ydf["wind_max"].round(1).tolist(),
    }
    path = os.path.join(OUT_DIR, f"daily_{year}.json")
    with open(path, "w") as f:
        json.dump(daily, f)
    print(f"  ✓ {path}  ({os.path.getsize(path) / 1024:.1f} KB)")

print("\nDone! All static data files generated.")
