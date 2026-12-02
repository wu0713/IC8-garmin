"""夥伴舞台的天氣：向 Open-Meteo 查目前天氣（免費、不用金鑰），快取 30 分鐘。
查不到（沒網路、逾時）就當作晴天，不影響其他功能。"""
import json
import logging
import time
import urllib.request

log = logging.getLogger(__name__)

DEFAULT_LAT, DEFAULT_LON = 25.04, 121.53      # 台北
CACHE_S = 30 * 60
_cache: dict[tuple, tuple[float, dict]] = {}

# WMO 天氣代碼：毛毛雨、雨、陣雨、雷雨 → rain；雪、陣雪 → snow
RAIN = set(range(51, 68)) | {80, 81, 82, 95, 96, 99}
SNOW = set(range(71, 78)) | {85, 86}


def classify(code: int | None) -> str:
    if code in RAIN:
        return "rain"
    if code in SNOW:
        return "snow"
    return "clear"


def current(lat: float = DEFAULT_LAT, lon: float = DEFAULT_LON) -> dict:
    key = (round(lat, 2), round(lon, 2))
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < CACHE_S:
        return hit[1]
    out = {"weather": "clear", "is_day": None, "temp_c": None}
    try:
        url = (f"https://api.open-meteo.com/v1/forecast?latitude={key[0]}&longitude={key[1]}"
               "&current=weather_code,is_day,temperature_2m&timezone=auto")
        with urllib.request.urlopen(url, timeout=4) as r:
            cur = json.loads(r.read().decode()).get("current") or {}
        out = {"weather": classify(cur.get("weather_code")), "is_day": bool(cur["is_day"]) if "is_day" in cur else None,
               "temp_c": cur.get("temperature_2m")}
    except Exception as e:                      # 沒網路、逾時都當作晴天
        log.info("ambient weather: %s", e)
    _cache[key] = (time.time(), out)
    return out
