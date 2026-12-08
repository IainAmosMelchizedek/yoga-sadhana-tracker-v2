"""
Build the three guided Sodarshan Chakra Kriya tracks (16, 32 and 62 minutes).

Purpose
    Combine the owner's stems into one continuous MP3 per session length, so the app can play
    a single audio file that keeps running with the phone screen locked and logs the session
    when the file ends (the same method the guided Shambhavi practice uses).

Session timeline (every track)
    0. Three seconds of quiet, so the practitioner settles before the chant begins.
    1. Namo v2.m4a: Om Namo Guru Dev Namo, chanted three times.
    2. Opening bells: three strikes. The breath-cycle music starts on the first strike.
    3. Breath-cycle music for exactly 16, 32 or 62 minutes, measured from the first bell strike.
    4. Gong at exactly 16:00, 32:00 or 62:00 after the first bell strike: the signal for the three
       closing breaths. The breath-cycle music fades out under the gong.
    5. Return-to-stillness music starts at the gong strike, with no gap, and plays for 3 minutes.
    6. Final bell as the stillness music ends. The file ends when the bell has finished ringing.

Rules
    - No dead air: every stem is cut where its sound has died away, measured, not assumed.
    - No gaps between sounds: each next sound starts while the previous one is still ringing,
      and both play at once (mixed), the way a gong rings over music in a room.
    - Stereo is kept, because the binaural layers (216/224 Hz and 144/148.5 Hz) only work in stereo.

Inputs (folder STEMS_DIR)
    Namo v2.m4a, deep-stillness-opening-bells.wav, deep-stillness-62-minutes.wav,
    deep-stillness-gong-v2.wav, return-to-stillness-3-minutes.wav, deep-stillness-final-bell.wav

Outputs (folder OUTPUT_DIR)
    sodarshan-16-minutes.mp3, sodarshan-32-minutes.mp3, sodarshan-62-minutes.mp3

Requirements
    Python 3.13 with pydub and audioop-lts installed in the project virtual environment,
    and ffmpeg on the PATH.

Run
    .\\.venv\\Scripts\\python.exe build_sodarshan_tracks.py
"""

from __future__ import annotations

import subprocess
from dataclasses import dataclass
from pathlib import Path

from pydub import AudioSegment
from pydub.silence import detect_nonsilent

# ---------------------------------------------------------------------------
# Settings. Every timing and loudness choice lives here, so it can be changed in one place.
# ---------------------------------------------------------------------------

BASE_DIR = Path(r"C:\Users\Iaina\sodarshan-audio")
STEMS_DIR = BASE_DIR / "stems"
WORK_DIR = BASE_DIR / "work"      # converted and trimmed stems; safe to delete after a build
OUTPUT_DIR = BASE_DIR / "output"

STEM_FILES = {
    "namo": "Namo v2.m4a",          # replaced Namo.m4a on 2026-12-08: clearer recording with its own natural fade-out
    "opening_bells": "deep-stillness-opening-bells.wav",
    "music": "deep-stillness-62-minutes.wav",
    "gong": "deep-stillness-gong-v2.wav",
    "stillness": "return-to-stillness-3-minutes.wav",
    "final_bell": "deep-stillness-final-bell.wav",
}

# Session lengths in seconds. The three music patterns are identical except where they stop
# (240, 480 and 930 cycles at 4 seconds per cycle), so all three sessions are cut from the
# single 62-minute export.
SESSIONS = {16: 16 * 60, 32: 32 * 60, 62: 62 * 60}

STILLNESS_SECONDS = 3 * 60      # return-to-stillness-3-minutes: 18 cycles at 10 seconds per cycle
SAMPLE_RATE = 48000             # matches Namo.m4a and the Strudel exports
MUSIC_FADE_SECONDS = 8          # the breath-cycle music fades out under the gong over this time
# Issue (2026-12-08): the first recording, Namo.m4a, stopped abruptly at 48.2 s, so the bells were heard
# cutting in. The owner replaced it with Namo v2.m4a (28.0 s), which fades out on its own from about 23 s
# to about 25.5 s and then holds the recording's room noise at about -50 dBFS until the file ends.
# Rule: the chant must dissolve into the opening bells, never stop abruptly before them, and with no dead air.
# Analysis: the room noise sits about 42 dB below the chant's peak, so the general 60 dB silence rule would
# keep 2.5 s of room noise as if it were sound. A 40 dB rule for the chant ends it where its own fade ends.
# Conclusion: cut the chant where its natural fade reaches the room noise, smooth the last second,
# and strike the first bell 1.2 s before the chant is gone, so the bell rings in while the chant fades.
NAMO_SILENCE_BELOW_PEAK_DB = 40  # silence rule for the chant only (see above)
NAMO_FADE_SECONDS = 1.0          # short smoothing fade; the recording already fades out by itself
NAMO_TO_BELLS_OVERLAP = 1.2      # the first bell strikes this many seconds before the chant ends

# Issue (2026-12-08): pressing play started the chant instantly.
# Rule: the practitioner eases into the session before the chant begins.
# Conclusion: every track opens with this many seconds of quiet before the chant.
LEAD_IN_SECONDS = 3.0

# Silence detection: a stem has "died away" once it stays this many dB below its own peak.
# Measured relative to each stem's peak, so a quiet stem and a loud stem are judged the same way.
SILENCE_BELOW_PEAK_DB = 60
SILENCE_MIN_MS = 300            # a quiet stretch must last this long to count as silence
TAIL_FADE_MS = 1000             # short fade on each trimmed end, so the cut is never a click

# Loudness targets in dBFS. RMS (average level) for sustained sounds; peak for strikes.
# The chant sits forward, the music beds sit underneath, the strikes stand out clearly.
TARGET_RMS_DB = {"namo": -20.0, "music": -26.0, "stillness": -26.0}
TARGET_PEAK_DB = {"opening_bells": -6.0, "gong": -3.0, "final_bell": -6.0}

LIMITER_CEILING = 0.89          # about -1 dBFS; catches peaks where sounds overlap
MP3_BITRATE = "128k"            # 128 kbps stereo keeps the binaural layers clean; the 62-minute track stays under 100 MB


@dataclass
class Stem:
    """A prepared stem: its trimmed file, its length after trimming and the gain applied to it."""

    path: Path
    length_s: float
    gain_db: float


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def run_ffmpeg(args: list[str]) -> None:
    """Run ffmpeg with the given arguments and stop the build with ffmpeg's message if it fails.

    Args:
        args: ffmpeg arguments, without the leading "ffmpeg".
    """
    result = subprocess.run(
        ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", *args],
        capture_output=True, text=True,
    )
    if result.returncode != 0:
        raise SystemExit(f"ffmpeg failed:\n{result.stderr}")


def probe_seconds(path: Path) -> float:
    """Return the duration of an audio file in seconds, as reported by ffprobe.

    Args:
        path: The audio file to measure.

    Returns:
        The duration in seconds.
    """
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "default=nw=1:nk=1", str(path)],
        capture_output=True, text=True, check=True,
    )
    return float(out.stdout.strip())


def to_pcm(source: Path, target: Path, start_s: float | None = None, length_s: float | None = None) -> None:
    """Convert any audio file to 16-bit, 48 kHz stereo WAV, optionally cutting a time range.

    Issue: Strudel exports and Namo.m4a arrive in different formats (float WAV, AAC).
    Rule: every stem must share one format before it is measured or mixed.
    Conclusion: convert everything through ffmpeg to the same plain WAV first.

    Args:
        source: The original file.
        target: The converted WAV to write.
        start_s: Optional start time in seconds.
        length_s: Optional length in seconds.
    """
    args: list[str] = []
    if start_s is not None:
        args += ["-ss", str(start_s)]
    args += ["-i", str(source)]
    if length_s is not None:
        args += ["-t", str(length_s)]
    args += ["-ac", "2", "-ar", str(SAMPLE_RATE), "-c:a", "pcm_s16le", str(target)]
    run_ffmpeg(args)


def sound_end_ms(audio: AudioSegment, below_peak_db: float = SILENCE_BELOW_PEAK_DB) -> int:
    """Return the millisecond where a stem's sound has died away for good.

    Issue: exported stems continue as silence after the sound ends ("dead air").
    Rule: keep the full natural ring, remove only what is silent after it.
    Analysis: "silent" means at least SILENCE_BELOW_PEAK_DB below the stem's own peak,
    for at least SILENCE_MIN_MS, so the judgement does not depend on how loud the stem is.
    Conclusion: the end of the last non-silent stretch is where the stem is cut.

    Args:
        audio: The stem to measure.
        below_peak_db: How far below the stem's peak counts as silence; the chant uses
            NAMO_SILENCE_BELOW_PEAK_DB because its recording carries room noise.

    Returns:
        The end of the last audible stretch in milliseconds; the full length if nothing is silent.
    """
    threshold = audio.max_dBFS - below_peak_db
    stretches = detect_nonsilent(audio, min_silence_len=SILENCE_MIN_MS, silence_thresh=threshold)
    return stretches[-1][1] if stretches else len(audio)


def active_rms_db(audio: AudioSegment) -> float:
    """Return the average (RMS) level of a stem in dBFS, counting only its audible parts.

    Issue: silent stretches would pull an average down and make a stem look quieter than it sounds.
    Conclusion: measure only the stretches detected as audible.

    Args:
        audio: The stem to measure.

    Returns:
        The RMS level of the audible parts in dBFS.
    """
    threshold = audio.max_dBFS - SILENCE_BELOW_PEAK_DB
    stretches = detect_nonsilent(audio, min_silence_len=SILENCE_MIN_MS, silence_thresh=threshold)
    audible = sum((audio[start:end] for start, end in stretches), AudioSegment.empty())
    return audible.dBFS if len(audible) else audio.dBFS


def prepare_stem(name: str) -> Stem:
    """Convert, trim and level one short stem, and save it to WORK_DIR.

    Args:
        name: A key of STEM_FILES other than "music".

    Returns:
        The prepared stem.
    """
    converted = WORK_DIR / f"{name}-converted.wav"
    to_pcm(STEMS_DIR / STEM_FILES[name], converted)
    audio = AudioSegment.from_wav(converted)

    end = sound_end_ms(audio, NAMO_SILENCE_BELOW_PEAK_DB if name == "namo" else SILENCE_BELOW_PEAK_DB)
    # The chant gets its own longer fade (see NAMO_FADE_SECONDS); every other stem has rung out
    # to near-silence already, so a short fade only removes the click at the cut.
    fade_ms = round(NAMO_FADE_SECONDS * 1000) if name == "namo" else TAIL_FADE_MS
    audio = audio[:end].fade_out(min(fade_ms, end))

    # Strikes are levelled by their peak, sustained sounds by their average level.
    if name in TARGET_PEAK_DB:
        gain = TARGET_PEAK_DB[name] - audio.max_dBFS
    else:
        gain = TARGET_RMS_DB[name] - active_rms_db(audio)
    audio = audio.apply_gain(gain)

    path = WORK_DIR / f"{name}.wav"
    audio.export(path, format="wav")
    return Stem(path=path, length_s=len(audio) / 1000, gain_db=gain)


def music_gain_db() -> float:
    """Return the gain that brings the breath-cycle music to its target level.

    Issue: the 62-minute export is too large to load into memory in full (over 700 MB as 16-bit audio).
    Analysis: the pattern repeats its layers throughout, so a 5-minute stretch after the slow
    layers have faded in represents the whole piece.
    Conclusion: measure minutes 2 to 7 only, and apply the resulting gain to the whole file in ffmpeg.

    Returns:
        The gain in dB.
    """
    excerpt = WORK_DIR / "music-excerpt.wav"
    to_pcm(STEMS_DIR / STEM_FILES["music"], excerpt, start_s=120, length_s=300)
    return TARGET_RMS_DB["music"] - active_rms_db(AudioSegment.from_wav(excerpt))


def build_session(minutes: int, stems: dict[str, Stem], music_gain: float) -> Path:
    """Mix one complete session track and encode it as MP3.

    The stems are placed on one timeline at exact times and mixed, not joined end to end,
    so a ringing bell or gong overlaps the next sound instead of being followed by a gap.
    The 62-minute music is streamed by ffmpeg and never loaded into memory.

    Args:
        minutes: 16, 32 or 62.
        stems: The prepared short stems, keyed as in STEM_FILES.
        music_gain: Gain in dB for the breath-cycle music.

    Returns:
        The path of the finished MP3.
    """
    session_s = SESSIONS[minutes]

    # Timeline in seconds from the start of the track. The chant begins after the quiet lead-in.
    t_namo = LEAD_IN_SECONDS
    t_bells = t_namo + max(0.0, stems["namo"].length_s - NAMO_TO_BELLS_OVERLAP)
    t_music = t_bells                                # music starts on the first bell strike
    t_gong = t_music + session_s                     # exactly 16, 32 or 62 minutes after the first strike
    t_stillness = t_gong                             # no gap: stillness starts at the gong strike
    t_final_bell = t_stillness + STILLNESS_SECONDS   # as the 3 minutes of stillness music end

    out = OUTPUT_DIR / f"sodarshan-{minutes}-minutes.mp3"
    inputs = [stems["namo"].path, stems["opening_bells"].path, STEMS_DIR / STEM_FILES["music"],
              stems["gong"].path, stems["stillness"].path, stems["final_bell"].path]
    starts = [t_namo, t_bells, t_music, t_gong, t_stillness, t_final_bell]

    fmt = f"aformat=sample_fmts=fltp:sample_rates={SAMPLE_RATE}:channel_layouts=stereo"
    parts = []
    for i, start in enumerate(starts):
        delay_ms = round(start * 1000)
        if i == 2:
            # Breath-cycle music: cut to the session length plus the fade, levelled, faded out under the gong.
            parts.append(
                f"[2:a]{fmt},atrim=0:{session_s + MUSIC_FADE_SECONDS},asetpts=PTS-STARTPTS,"
                f"volume={music_gain:.2f}dB,afade=t=out:st={session_s}:d={MUSIC_FADE_SECONDS},"
                f"adelay=delays={delay_ms}:all=1[a2]"
            )
        else:
            parts.append(f"[{i}:a]{fmt},adelay=delays={delay_ms}:all=1[a{i}]")

    # normalize=0 keeps every stem at the level set above instead of dividing all levels by six.
    # level=0 stops the limiter from raising the whole mix; it only catches overlapping peaks.
    mix = "".join(f"[a{i}]" for i in range(len(inputs)))
    parts.append(f"{mix}amix=inputs={len(inputs)}:normalize=0:duration=longest,"
                 f"alimiter=limit={LIMITER_CEILING}:level=0[out]")

    args: list[str] = []
    for path in inputs:
        args += ["-i", str(path)]
    args += ["-filter_complex", ";".join(parts), "-map", "[out]",
             "-c:a", "libmp3lame", "-b:a", MP3_BITRATE, str(out)]
    run_ffmpeg(args)

    print(f"  {out.name}: gong at {fmt_time(t_gong)}, final bell at {fmt_time(t_final_bell)}, "
          f"total {fmt_time(probe_seconds(out))}")
    return out


def fmt_time(seconds: float) -> str:
    """Format seconds as m:ss for the build report.

    Args:
        seconds: A time in seconds.

    Returns:
        The time as minutes and zero-padded seconds, for example "16:48".
    """
    return f"{int(seconds // 60)}:{int(seconds % 60):02d}"


def main() -> None:
    """Check the inputs, prepare every stem and build the three session tracks."""
    missing = [f for f in STEM_FILES.values() if not (STEMS_DIR / f).exists()]
    if missing:
        raise SystemExit(f"Missing stems in {STEMS_DIR}: {', '.join(missing)}")

    WORK_DIR.mkdir(exist_ok=True)
    OUTPUT_DIR.mkdir(exist_ok=True)

    print("Preparing stems (trimmed length, gain applied):")
    stems = {name: prepare_stem(name) for name in STEM_FILES if name != "music"}
    for name, stem in stems.items():
        print(f"  {name:<14} {stem.length_s:7.1f} s  {stem.gain_db:+6.1f} dB")

    music_gain = music_gain_db()
    print(f"  {'music':<14} {'62 min':>7}    {music_gain:+6.1f} dB")

    print("Building tracks:")
    for minutes in SESSIONS:
        build_session(minutes, stems, music_gain)
    print(f"Done. Tracks are in {OUTPUT_DIR}")


if __name__ == "__main__":
    main()
