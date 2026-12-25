"""Check data/tracks.json: every entry is complete, and every track id is a real,
embeddable Spotify track (Spotify's oEmbed answers 200 only for those).

usage: python scripts/verify.py
exit code 0 when everything passes, 1 otherwise.
"""
import json
import re
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GROUPS = {"liked", "keys"}
FIELDS = ("id", "title", "artists", "album", "len", "cover", "group", "tint")


def oembed(track_id):
    url = "https://open.spotify.com/oembed?url=https%3A%2F%2Fopen.spotify.com%2Ftrack%2F" + track_id
    for attempt in range(8):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=20) as res:
                return 200, json.loads(res.read().decode("utf-8")).get("title", "")
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt < 7:      # asked too fast: Spotify says how long to wait
                time.sleep(min(float(e.headers.get("Retry-After", 5)), 60) + 1 + attempt * 2)
                continue
            if e.code in (500, 502, 503, 504) and attempt < 7:   # Spotify's own gateway hiccup, not about the track
                time.sleep(3 + attempt * 2)
                continue
            return e.code, ""
        except OSError as e:
            return 0, str(e)
    return 429, ""


def main():
    tracks = json.loads((ROOT / "data" / "tracks.json").read_text(encoding="utf-8"))
    problems = []
    seen = set()
    for i, t in enumerate(tracks):
        where = f'#{i + 1} {t.get("title", "?")}'
        for f in FIELDS:
            if not t.get(f):
                problems.append(f"{where}: '{f}' 값이 비어 있음")
        if t.get("group") not in GROUPS:
            problems.append(f'{where}: 알 수 없는 묶음 "{t.get("group")}"')
        if not re.fullmatch(r"[A-Za-z0-9]{22}", str(t.get("id", ""))):
            problems.append(f'{where}: Spotify 곡 id 형식이 아님 "{t.get("id")}"')
        if not re.fullmatch(r"(\d+:)?\d{1,2}:\d{2}", str(t.get("len", ""))):
            problems.append(f'{where}: 길이 형식이 아님 "{t.get("len")}"')
        if not re.fullmatch(r"[0-9a-f]{24}", str(t.get("cover", ""))):
            problems.append(f'{where}: 커버 id 형식이 아님 "{t.get("cover")}"')
        if not re.fullmatch(r"#[0-9a-f]{6}", str(t.get("tint", ""))):
            problems.append(f'{where}: 색 형식이 아님 "{t.get("tint")}"')
        if t.get("id") in seen:
            problems.append(f'{where}: 같은 곡이 두 번 들어 있음 ({t.get("id")})')
        seen.add(t.get("id"))

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda t: oembed(t["id"]), tracks))

    ok = 0
    for t, (code, title) in zip(tracks, results):
        if code == 200:
            ok += 1
        else:
            reason = {404: "Spotify에 없는 곡", 0: "연결 실패", 429: "요청이 너무 잦음"}.get(code, "확인 실패")
            print(f'FAIL {t["id"]}  {", ".join(t["artists"])} - {t["title"]}   ({code} {reason} {title})')
            problems.append(f'{t["title"]} ({t["id"]}): {code} {reason}')

    print(f"Spotify 확인: {ok}/{len(tracks)}곡")
    if problems:
        print(f"{len(problems)}건 문제:")
        for p in problems:
            print("  -", p)
        return 1
    print(f"모두 통과: {len(tracks)}곡")
    return 0


if __name__ == "__main__":
    sys.exit(main())
