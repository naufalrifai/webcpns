"""
Automatic daily updater for CPNS 2026 CAT questions.
1. Searches YouTube automatically for latest CPNS 2026 SKD videos/Shorts.
2. Fetches transcripts (if available) + video metadata.
3. Uses Gemini API (free tier) to extract & format questions per KepmenPANRB No. 674/2026.
4. Updates data/questions.json cleanly without duplicates.
"""

from __future__ import annotations

import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from pathlib import Path

try:
    from youtube_transcript_api import YouTubeTranscriptApi
except ImportError:
    YouTubeTranscriptApi = None

ROOT = Path(__file__).resolve().parent.parent
DATA_FILE = ROOT / "data" / "questions.json"

SHORT_QUERIES = [
    "soal CPNS 2026 TWK TIU TKP",
    "latihan soal SKD CPNS 2026",
]

WEB_RSS_QUERIES = [
    "contoh soal SKD CPNS 2026 dan pembahasan",
    "latihan soal TIU penalaran induktif matriks CPNS 2026",
]

SEARCH_QUERIES = [
    "bahas soal SKD CPNS 2026 TWK TIU TKP",
    "soal CPNS 2026 penalaran induktif matriks",
    "latihan soal CPNS 2026 pembahasan",
    "FR soal CPNS 2026 terbaru",
    "try out soal SKD CPNS 2026",
]

SYSTEM_INSTRUCTION = """Kamu adalah penyusun & ekstraktor soal CAT CPNS resmi Indonesia tahun 2026 berdasarkan KepmenPANRB No. 674 Tahun 2026:
- TWK: Empat Konsensus Kebangsaan (Pancasila, UUD 1945, NKRI, Bhinneka Tunggal Ika), Bahasa Indonesia (analisis bacaan), Nasionalisme, Integritas, Bela Negara.
- TIU: Silogisme, Analitis, Penalaran Induktif (BARU 2026, menggantikan Analogi Kata), Berhitung, Deret Angka, Perbandingan Kuantitatif 2-3 data (BARU 2026), Soal Cerita, Analogi Gambar, Serial Gambar, Penalaran Matriks (BARU 2026, menggantikan Ketidaksamaan Gambar). JANGAN membuat soal Analogi Kata atau Ketidaksamaan Gambar yang sudah dihapus.
- TKP: Pelayanan Publik, Profesionalisme, Jejaring Kerja, Sosial Budaya, Adaptasi terhadap Perkembangan TIK (BARU 2026), Anti-Radikalisme.

Tugasmu: Dari judul, deskripsi, dan transkrip video YouTube berikut, hasilkan maksimal 3 soal latihan CPNS berkualitas tinggi.
ATURAN:
1. Jika transkrip atau deskripsi memuat soal secara langsung, ekstrak soal tersebut secara akurat.
2. Jika transkrip tidak tersedia (diblokir YouTube) namun judul & deskripsi video JELAS membahas topik materi/latihan soal SKD (TWK/TIU/TKP), susun 3 soal latihan terbaru 2026 yang sesuai persis dengan topik video tersebut.
3. Jika video hanya berupa vlog, curhat, motivasi, berita jadwal/pendaftaran/formasi/gaji, atau tidak jelas materi SKD-nya, WAJIB kembalikan [].
Keluarkan HANYA JSON array valid tanpa markdown fence, dengan skema tiap item:
{
  "category": "TWK" | "TIU" | "TKP",
  "topic": "nama topik sesuai kisi-kisi 2026",
  "is_new_2026": true | false,
  "question": "teks soal lengkap",
  "visual": "opsional jika ada matriks/tabel teks, atau string kosong",
  "options": {"A": "...", "B": "...", "C": "...", "D": "...", "E": "..."},
  "answer": "A"|"B"|"C"|"D"|"E",
  "tkp_scores": {"A": 1..5, "B": 1..5, "C": 1..5, "D": 1..5, "E": 1..5},
  "explanation": "pembahasan jelas dan ringkas"
}
Catatan: tkp_scores wajib diisi hanya untuk category == "TKP" (untuk TWK/TIU isi null). Jika video tidak relevan dengan soal CPNS, kembalikan [].
"""


def http_get_json(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": "CPNS-2026-AutoUpdater/1.0"})
    with urllib.request.urlopen(req, timeout=25) as resp:
        return json.loads(resp.read().decode("utf-8"))


def http_post_json(url: str, payload: dict) -> dict:
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=25) as resp:
        return json.loads(resp.read().decode("utf-8"))


def http_get_text(url: str) -> str:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) CPNS-2026-Updater/1.0"
        },
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        return resp.read().decode("utf-8", errors="ignore")


def search_youtube_shorts(api_key: str, max_per_query: int = 3) -> list[dict]:
    published_after = (datetime.now(timezone.utc) - timedelta(days=90)).strftime("%Y-%m-%dT%H:%M:%SZ")
    seen_ids: set[str] = set()
    shorts: list[dict] = []
    for query in SHORT_QUERIES:
        params = urllib.parse.urlencode(
            {
                "part": "snippet",
                "q": query,
                "type": "video",
                "videoDuration": "short",
                "order": "date",
                "publishedAfter": published_after,
                "relevanceLanguage": "id",
                "maxResults": max_per_query,
                "key": api_key,
            }
        )
        try:
            res = http_get_json(f"https://www.googleapis.com/youtube/v3/search?{params}")
        except urllib.error.URLError:
            continue
        for item in res.get("items", []):
            vid = item.get("id", {}).get("videoId")
            if not vid or vid in seen_ids:
                continue
            seen_ids.add(vid)
            snippet = item.get("snippet", {})
            shorts.append(
                {
                    "video_id": vid,
                    "title": snippet.get("title", ""),
                    "description": snippet.get("description", ""),
                    "channel": snippet.get("channelTitle", ""),
                    "published_at": snippet.get("publishedAt", ""),
                    "url": f"https://www.youtube.com/watch?v={vid}",
                    "is_short": True,
                }
            )
    return shorts


def fetch_web_cpns_articles(max_articles: int = 3) -> list[dict]:
    articles: list[dict] = []
    seen_urls: set[str] = set()
    for q in WEB_RSS_QUERIES:
        rss_url = (
            "https://news.google.com/rss/search?q="
            + urllib.parse.quote(q)
            + "&hl=id&gl=ID&ceid=ID:id"
        )
        try:
            xml_text = http_get_text(rss_url)
            root = ET.fromstring(xml_text)
        except Exception:
            continue
        for item in root.findall("./channel/item"):
            link = (item.findtext("link") or "").strip()
            title = (item.findtext("title") or "").strip()
            pub_date = (item.findtext("pubDate") or "").strip()
            if not link or link in seen_urls:
                continue
            seen_urls.add(link)
            try:
                raw_html = http_get_text(link)
                cleaned = re.sub(r"(?is)<(script|style|noscript).*?>.*?</\1>", " ", raw_html)
                cleaned = re.sub(r"<[^>]+>", " ", cleaned)
                cleaned = re.sub(r"\s+", " ", html.unescape(cleaned)).strip()
            except Exception:
                continue
            if len(cleaned) < 400:
                continue
            articles.append(
                {
                    "title": title,
                    "channel": "Portal Web CPNS 2026",
                    "url": link,
                    "published_at": pub_date,
                    "content": cleaned[:6000],
                }
            )
            if len(articles) >= max_articles:
                return articles
    return articles


def search_youtube_videos(api_key: str, max_per_query: int = 8) -> list[dict]:
    published_after = (datetime.now(timezone.utc) - timedelta(days=90)).strftime("%Y-%m-%dT%H:%M:%SZ")
    seen_ids: set[str] = set()
    videos: list[dict] = []

    for query in SEARCH_QUERIES:
        params = urllib.parse.urlencode(
            {
                "part": "snippet",
                "q": query,
                "type": "video",
                "order": "date",
                "publishedAfter": published_after,
                "relevanceLanguage": "id",
                "maxResults": max_per_query,
                "key": api_key,
            }
        )
        url = f"https://www.googleapis.com/youtube/v3/search?{params}"
        try:
            res = http_get_json(url)
        except urllib.error.URLError as exc:
            print(f"[WARN] YouTube search failed for '{query}': {exc}")
            continue

        for item in res.get("items", []):
            vid = item.get("id", {}).get("videoId")
            if not vid or vid in seen_ids:
                continue
            seen_ids.add(vid)
            snippet = item.get("snippet", {})
            videos.append(
                {
                    "video_id": vid,
                    "title": snippet.get("title", ""),
                    "description": snippet.get("description", ""),
                    "channel": snippet.get("channelTitle", ""),
                    "published_at": snippet.get("publishedAt", ""),
                    "url": f"https://www.youtube.com/watch?v={vid}",
                }
            )

    # search.list memotong deskripsi ~160 karakter; ambil deskripsi penuh lewat videos.list
    if videos:
        ids_param = ",".join(v["video_id"] for v in videos[:50])
        try:
            full_res = http_get_json(
                f"https://www.googleapis.com/youtube/v3/videos?part=snippet&id={ids_param}&key={api_key}"
            )
            full_desc = {
                item["id"]: item.get("snippet", {}).get("description", "")
                for item in full_res.get("items", [])
            }
            for v in videos:
                if v["video_id"] in full_desc:
                    v["description"] = full_desc[v["video_id"]]
        except urllib.error.URLError:
            pass

    return videos


def fetch_transcript(video_id: str) -> str:
    if YouTubeTranscriptApi is None:
        return ""
    try:
        api = YouTubeTranscriptApi()
        transcript = api.fetch(video_id, languages=["id", "en"])
        text = " ".join(chunk.text for chunk in transcript)
        return text[:6000]
    except Exception:
        return ""


def resolve_gemini_models(api_key: str, preferred: str = "") -> list[str]:
    if preferred:
        return [preferred]
    url = f"https://generativelanguage.googleapis.com/v1beta/models?key={api_key}"
    try:
        res = http_get_json(url)
        candidates = [
            m["name"].removeprefix("models/")
            for m in res.get("models", [])
            if "generateContent" in m.get("supportedGenerationMethods", [])
        ]
        filtered = [
            name
            for name in candidates
            if "gemini" in name.lower()
            and not any(
                x in name.lower()
                for x in ("image", "tts", "audio", "robotics", "embedding", "omni", "preview")
            )
        ]
        # Prioritaskan flash-lite dulu (paling jarang 503), lalu 3.8-flash / flash-latest; hindari 2.x/3.5/3.6 yang sering 404/hang
        def model_rank(n: str) -> tuple:
            low = n.lower()
            return (
                "flash-lite" in low,
                low == "gemini-3.8-flash",
                low == "gemini-flash-latest",
                "flash" in low,
                low,
            )

        filtered = [
            n
            for n in filtered
            if not any(old in n.lower() for old in ("1.5", "2.0", "2.5", "3.5", "3.6"))
        ] or filtered

        filtered.sort(key=model_rank, reverse=True)
        if filtered:
            return filtered[:5]
        if candidates:
            return candidates[:5]
    except Exception as exc:
        print(f"[WARN] Could not list Gemini models: {exc}")
    return ["gemini-3.8-flash", "gemini-flash-latest"]


def call_gemini(api_key: str, models: list[str], user_prompt: str, video_url: str = "") -> list[dict]:
    parts: list[dict] = []
    if video_url:
        parts.append({"fileData": {"fileUri": video_url}})
    parts.append({"text": user_prompt})
    payload = {
        "systemInstruction": {"parts": [{"text": SYSTEM_INSTRUCTION}]},
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {"temperature": 0.3, "responseMimeType": "application/json"},
    }
    for model in list(models):
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
        try:
            res = http_post_json(url, payload)
            text = res["candidates"][0]["content"]["parts"][0]["text"]
            text = re.sub(r"^```json\s*|\s*```$", "", text.strip())
            parsed = json.loads(text)
            return parsed if isinstance(parsed, list) else []
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", errors="ignore")[:300]
            print(f"[WARN] Gemini HTTP {exc.code} ({model}): {body}")
            if exc.code == 404 and model in models:
                models.remove(model)
            if exc.code in (400, 403, 404, 429, 500, 502, 503, 504):
                continue
            return []
        except Exception as exc:
            print(f"[WARN] Gemini call failed ({model}): {exc}")
            continue
    return []


def normalize_question(raw: dict, source: dict, today_str: str, seq: int) -> dict | None:
    cat = raw.get("category")
    if cat not in {"TWK", "TIU", "TKP"}:
        return None
    opts = raw.get("options") or {}
    if not all(k in opts and str(opts[k]).strip() for k in ("A", "B", "C", "D", "E")):
        return None
    q_text = str(raw.get("question", "")).strip()
    if len(q_text) < 20:
        return None

    item = {
        "id": f"{cat.lower()}-{today_str.replace('-', '')}-{seq:03d}",
        "category": cat,
        "topic": str(raw.get("topic") or "Umum").strip(),
        "is_new_2026": bool(raw.get("is_new_2026", False)),
        "added_at": today_str,
        "question": q_text,
        "options": {k: str(opts[k]).strip() for k in ("A", "B", "C", "D", "E")},
        "answer": str(raw.get("answer", "A")).strip().upper()[:1],
        "explanation": str(raw.get("explanation") or "").strip(),
        "source_title": source.get("title", "YouTube CPNS 2026"),
        "source_url": source.get("url", ""),
    }
    if raw.get("visual"):
        item["visual"] = str(raw["visual"])
    if cat == "TKP" and isinstance(raw.get("tkp_scores"), dict):
        item["tkp_scores"] = {k: int(raw["tkp_scores"].get(k, 1)) for k in ("A", "B", "C", "D", "E")}
    return item


def main() -> int:
    yt_key = os.environ.get("YOUTUBE_API_KEY", "").strip()
    gemini_key = os.environ.get("GEMINI_API_KEY", "").strip()
    gemini_models = resolve_gemini_models(gemini_key, os.environ.get("GEMINI_MODEL", "").strip()) if gemini_key else []
    if gemini_models:
        print(f"[INFO] Using Gemini models: {gemini_models}")

    if not gemini_key:
        print("[INFO] GEMINI_API_KEY not set. Skipping update.")
        return 0

    bank = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    existing_questions = bank.get("questions", [])
    existing_prefixes = {q["question"][:80].lower() for q in existing_questions}
    existing_urls = {s.get("url") for s in bank.get("sources", [])}

    today_str = datetime.now(timezone(timedelta(hours=7))).strftime("%Y-%m-%d")
    new_questions: list[dict] = []
    new_sources: list[dict] = []
    seq = len(existing_questions) + 1

    if yt_key:
        # Opsi A: YouTube Shorts (<= 1 menit) dibaca langsung videonya agar soal persis sama
        shorts = search_youtube_shorts(yt_key)
        print(f"[INFO] Found {len(shorts)} recent YouTube Shorts.")
        for sh in shorts[:3]:
            if sh["url"] in existing_urls:
                continue
            short_prompt = (
                f"Judul Shorts: {sh['title']}\nChannel: {sh['channel']}\n"
                "Tonton video Shorts ini dan SALIN PERSIS soal CPNS 2026 (beserta opsi A-E, jawaban, dan pembahasan) "
                "yang tampil di layar atau dibacakan di video. Jika bukan soal SKD, kembalikan []."
            )
            extracted = call_gemini(gemini_key, gemini_models, short_prompt, video_url=sh["url"])
            if not extracted:
                # Fallback jika endpoint/model menolak video fileData
                extracted = call_gemini(gemini_key, gemini_models, short_prompt)
            time.sleep(2)
            added_from_sh = 0
            for raw in extracted:
                norm = normalize_question(raw, sh, today_str, seq)
                if not norm:
                    continue
                prefix = norm["question"][:80].lower()
                if prefix in existing_prefixes:
                    continue
                existing_prefixes.add(prefix)
                new_questions.append(norm)
                seq += 1
                added_from_sh += 1
            if added_from_sh > 0:
                existing_urls.add(sh["url"])
                new_sources.append(
                    {
                        "title": f"[Shorts] {sh['title']}",
                        "channel": sh["channel"],
                        "url": sh["url"],
                        "published_at": sh["published_at"],
                    }
                )

        videos = search_youtube_videos(yt_key)
        print(f"[INFO] Found {len(videos)} recent YouTube videos.")
        processed = 0
        for vid in videos:
            if processed >= 6:
                break
            if vid["url"] in existing_urls:
                continue
            transcript = fetch_transcript(vid["video_id"])
            desc = (vid["description"] or "").strip()
            title_low = vid["title"].lower()
            is_noise_title = any(
                bad in title_low
                for bad in ("tidur", "vlog", "curhat", "jadwal", "pendaftaran", "gaji", "tunjangan", "pengumuman", "formasi")
            )
            if is_noise_title:
                continue
            has_desc_questions = any(
                kw in f"{title_low} {desc.lower()}"
                for kw in ("soal", "pembahasan", "twk", "tiu", "tkp", "silogisme", "deret", "matriks", "induktif", "tryout", "fr ")
            )
            if not transcript and not has_desc_questions:
                continue
            processed += 1
            prompt = (
                f"Judul: {vid['title']}\n"
                f"Channel: {vid['channel']}\n"
                f"Deskripsi: {desc[:3000]}\n"
                f"Transkrip: {transcript or '(tidak tersedia karena pembatasan YouTube; susun soal hanya jika judul/deskripsi jelas membahas topik soal SKD)'}"
            )
            extracted = call_gemini(gemini_key, gemini_models, prompt)
            time.sleep(2)
            added_from_vid = 0
            for raw in extracted:
                norm = normalize_question(raw, vid, today_str, seq)
                if not norm:
                    continue
                prefix = norm["question"][:80].lower()
                if prefix in existing_prefixes:
                    continue
                existing_prefixes.add(prefix)
                new_questions.append(norm)
                seq += 1
                added_from_vid += 1
            if added_from_vid > 0:
                new_sources.append(
                    {
                        "title": vid["title"],
                        "channel": vid["channel"],
                        "url": vid["url"],
                        "published_at": vid["published_at"],
                    }
                )

    # Opsi C: Sumber teks terbuka (artikel/portal latihan soal CPNS 2026)
    web_articles = fetch_web_cpns_articles(max_articles=3)
    print(f"[INFO] Found {len(web_articles)} open web CPNS 2026 articles.")
    for art in web_articles:
        if art["url"] in existing_urls:
            continue
        art_prompt = (
            f"Judul Artikel: {art['title']}\n"
            f"Isi Teks Halaman Web:\n{art['content']}\n\n"
            "Ekstrak soal-soal latihan CPNS 2026 asli yang tertulis pada teks halaman web di atas."
        )
        extracted = call_gemini(gemini_key, gemini_models, art_prompt)
        time.sleep(2)
        added_from_art = 0
        for raw in extracted:
            norm = normalize_question(raw, art, today_str, seq)
            if not norm:
                continue
            prefix = norm["question"][:80].lower()
            if prefix in existing_prefixes:
                continue
            existing_prefixes.add(prefix)
            new_questions.append(norm)
            seq += 1
            added_from_art += 1
        if added_from_art > 0:
            existing_urls.add(art["url"])
            new_sources.append(
                {
                    "title": art["title"],
                    "channel": art["channel"],
                    "url": art["url"],
                    "published_at": art["published_at"],
                }
            )
    else:
        print("[INFO] YOUTUBE_API_KEY not set. Generating 2026 HOTS fallback questions via Gemini.")
        fallback_prompt = (
            "Buat 3 soal latihan SKD CPNS 2026 terbaru (1 TWK Empat Konsensus Kebangsaan/Bahasa Indonesia, "
            "1 TIU Penalaran Induktif/Matriks/Perbandingan 3 data, 1 TKP Adaptasi TIK)."
        )
        source_stub = {"title": "Generator HOTS Kisi-Kisi 2026", "url": ""}
        for raw in call_gemini(gemini_key, gemini_models, fallback_prompt):
            norm = normalize_question(raw, source_stub, today_str, seq)
            if norm and norm["question"][:80].lower() not in existing_prefixes:
                existing_prefixes.add(norm["question"][:80].lower())
                new_questions.append(norm)
                seq += 1

    if not new_questions:
        print("[INFO] No new questions added today.")
        return 0

    bank["updated_at"] = datetime.now(timezone(timedelta(hours=7))).isoformat(timespec="seconds")
    bank["sources"] = (new_sources + bank.get("sources", []))[:30]
    bank["questions"] = existing_questions + new_questions

    DATA_FILE.write_text(json.dumps(bank, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[OK] Added {len(new_questions)} new questions.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
