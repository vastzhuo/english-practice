#!/usr/bin/env python3
"""Generate missing MP3 clips for data/my-words.json.

Uses edge-tts (en-AU-NatashaNeural for English, zh-CN-XiaoxiaoNeural for Chinese)
and ffmpeg to re-encode every clip to the same 24 kHz mono MP3 so the browser
can concatenate them into one driving-mode playlist.

    python3 tools/generate-my-words-audio.py
    python3 tools/generate-my-words-audio.py --force
"""
from __future__ import annotations

import argparse
import asyncio
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORDS = ROOT / "data" / "my-words.json"
MANIFEST = ROOT / "data" / "my-words-audio.json"
AUDIO = ROOT / "audio" / "my-words"
VOICE_EN = "en-AU-NatashaNeural"
VOICE_ZH = "zh-CN-XiaoxiaoNeural"
GAPS = (1, 2, 3, 5, 8)


def slug(word: str) -> str:
    text = str(word or "").lower().replace("'", "").replace("’", "")
    text = re.sub(r"[^a-z0-9]+", "-", text).strip("-")
    return text or "word"


def run(cmd: list[str]) -> None:
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)


def duration(path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe", "-v", "error", "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1", str(path),
        ],
        text=True,
    ).strip()
    try:
        return round(float(out), 3)
    except ValueError:
        return 0.0


def encode(src: Path, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    run([
        "ffmpeg", "-y", "-i", str(src),
        "-ar", "24000", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "48k",
        str(dest),
    ])


async def tts(text: str, voice: str, dest: Path, force: bool) -> None:
    if dest.exists() and dest.stat().st_size > 500 and not force:
        return
    import edge_tts

    tmp = dest.with_suffix(".src.mp3")
    dest.parent.mkdir(parents=True, exist_ok=True)
    comm = edge_tts.Communicate(text, voice)
    await comm.save(str(tmp))
    encode(tmp, dest)
    tmp.unlink(missing_ok=True)


def silence(seconds: int, dest: Path, force: bool) -> None:
    if dest.exists() and dest.stat().st_size > 200 and not force:
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    run([
        "ffmpeg", "-y", "-f", "lavfi",
        "-i", f"anullsrc=r=24000:cl=mono",
        "-t", str(seconds),
        "-c:a", "libmp3lame", "-b:a", "48k",
        str(dest),
    ])


async def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()

    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
        print("ffmpeg and ffprobe are required", file=sys.stderr)
        return 1

    words = json.loads(WORDS.read_text(encoding="utf-8"))
    if not isinstance(words, list):
        print("data/my-words.json must be a JSON array", file=sys.stderr)
        return 1

    AUDIO.mkdir(parents=True, exist_ok=True)
    clips = {}
    for raw in words:
        word = str(raw.get("word") or "").strip()
        if not word:
            continue
        wid = slug(word)
        zh = str(raw.get("zh") or "").strip()
        example = str(raw.get("example") or "").strip()
        en_path = AUDIO / f"{wid}-en.mp3"
        zh_path = AUDIO / f"{wid}-zh.mp3"
        ex_path = AUDIO / f"{wid}-ex.mp3"
        await tts(word, VOICE_EN, en_path, args.force)
        entry = {
            "en": f"audio/my-words/{wid}-en.mp3",
            "en_s": duration(en_path),
        }
        if zh:
            await tts(zh, VOICE_ZH, zh_path, args.force)
            entry["zh"] = f"audio/my-words/{wid}-zh.mp3"
            entry["zh_s"] = duration(zh_path)
        if example:
            await tts(example, VOICE_EN, ex_path, args.force)
            entry["ex"] = f"audio/my-words/{wid}-ex.mp3"
            entry["ex_s"] = duration(ex_path)
        clips[wid] = entry
        print(f"ok {wid}")

    letters = {}
    for ch in "abcdefghijklmnopqrstuvwxyz":
        path = AUDIO / "letters" / f"{ch}.mp3"
        await tts(ch.upper(), VOICE_EN, path, args.force)
        letters[ch] = {"src": f"audio/my-words/letters/{ch}.mp3", "s": duration(path)}

    silences = {}
    for sec in GAPS:
        path = AUDIO / "silence" / f"{sec}s.mp3"
        silence(sec, path, args.force)
        silences[str(sec)] = {"src": f"audio/my-words/silence/{sec}s.mp3", "s": duration(path)}

    manifest = {
        "voice_en": VOICE_EN,
        "voice_zh": VOICE_ZH,
        "clips": clips,
        "letters": letters,
        "silence": silences,
    }
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {MANIFEST.relative_to(ROOT)} ({len(clips)} words)")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
