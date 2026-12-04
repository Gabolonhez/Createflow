"""Procedural studio SFX generator (100% free, zero external dependencies beyond numpy)."""

from __future__ import annotations

import math
import wave
from pathlib import Path
from typing import Mapping, Sequence

import numpy as np

SAMPLE_RATE = 48_000


def _fade_envelope(n: int, attack_s: float = 0.015, release_s: float = 0.08) -> np.ndarray:
    env = np.ones(n, dtype=np.float32)
    a_samples = min(n, max(1, int(attack_s * SAMPLE_RATE)))
    r_samples = min(n, max(1, int(release_s * SAMPLE_RATE)))
    env[:a_samples] = np.linspace(0.0, 1.0, a_samples, dtype=np.float32) ** 1.5
    env[-r_samples:] *= np.linspace(1.0, 0.0, r_samples, dtype=np.float32) ** 1.8
    return env


def _synth_whoosh(duration_s: float = 0.55) -> np.ndarray:
    n = int(duration_s * SAMPLE_RATE)
    rng = np.random.default_rng(seed=42)
    noise = rng.normal(0.0, 1.0, n).astype(np.float32)

    # Smooth moving-average low-pass sweep blended with airy mid-band
    kernel_size = 45
    kernel = np.hanning(kernel_size).astype(np.float32)
    kernel /= kernel.sum()
    smooth = np.convolve(noise, kernel, mode="same")

    t = np.linspace(0.0, 1.0, n, dtype=np.float32)
    bell = np.maximum(0.0, np.sin(math.pi * t)) ** 1.7
    sweep = np.sin(2.0 * math.pi * (95.0 + 260.0 * t) * (t * duration_s)).astype(np.float32)
    mono = (0.55 * smooth + 0.12 * sweep) * bell * _fade_envelope(n, 0.06, 0.14)

    # Subtle stereo width via 1.5ms offset
    shift = int(0.0015 * SAMPLE_RATE)
    right = np.roll(mono, shift)
    right[:shift] = 0.0
    return np.stack([mono, right], axis=1)


def _synth_sub_drop(duration_s: float = 0.75) -> np.ndarray:
    n = int(duration_s * SAMPLE_RATE)
    t = np.linspace(0.0, duration_s, n, dtype=np.float32)
    freq = 112.0 * np.exp(-3.4 * t) + 34.0
    phase = 2.0 * math.pi * np.cumsum(freq) / SAMPLE_RATE
    sub = np.sin(phase) * np.exp(-3.1 * t)
    transient = np.sin(2.0 * math.pi * 1450.0 * t) * np.exp(-85.0 * t) * 0.18
    mono = (0.72 * sub + transient) * _fade_envelope(n, 0.004, 0.18)
    return np.stack([mono, mono], axis=1)


def _synth_glass_ping(duration_s: float = 0.65) -> np.ndarray:
    n = int(duration_s * SAMPLE_RATE)
    t = np.linspace(0.0, duration_s, n, dtype=np.float32)
    tone = (
        0.50 * np.sin(2.0 * math.pi * 880.0 * t) * np.exp(-6.5 * t)
        + 0.30 * np.sin(2.0 * math.pi * 1320.0 * t) * np.exp(-8.5 * t)
        + 0.16 * np.sin(2.0 * math.pi * 2640.0 * t) * np.exp(-13.0 * t)
    )
    mono = tone.astype(np.float32) * _fade_envelope(n, 0.003, 0.15)
    left = mono
    right = np.roll(mono, int(0.0008 * SAMPLE_RATE)) * 0.96
    return np.stack([left, right], axis=1)


def _synth_soft_click(duration_s: float = 0.065) -> np.ndarray:
    n = int(duration_s * SAMPLE_RATE)
    t = np.linspace(0.0, duration_s, n, dtype=np.float32)
    body = np.sin(2.0 * math.pi * (420.0 * np.exp(-35.0 * t) + 190.0) * t) * np.exp(-55.0 * t)
    snap = np.sin(2.0 * math.pi * 2200.0 * t) * np.exp(-140.0 * t) * 0.25
    mono = (0.65 * body + snap).astype(np.float32) * _fade_envelope(n, 0.001, 0.015)
    return np.stack([mono, mono], axis=1)


def _synth_riser(duration_s: float = 1.45) -> np.ndarray:
    n = int(duration_s * SAMPLE_RATE)
    t = np.linspace(0.0, duration_s, n, dtype=np.float32)
    norm = t / duration_s
    freq = 65.0 + 380.0 * (norm ** 2.2)
    phase = 2.0 * math.pi * np.cumsum(freq) / SAMPLE_RATE
    harmonic = 0.55 * np.sin(phase) + 0.22 * np.sin(2.0 * phase)

    rng = np.random.default_rng(seed=99)
    air = np.convolve(rng.normal(0.0, 1.0, n).astype(np.float32), np.hanning(31) / 15.5, mode="same")
    ramp = (norm ** 1.8) * _fade_envelope(n, 0.05, 0.04)
    mono = (0.36 * harmonic + 0.18 * air) * ramp
    right = np.roll(mono, int(0.002 * SAMPLE_RATE))
    return np.stack([mono, right], axis=1)


SYNTH_REGISTRY = {
    "whoosh": _synth_whoosh,
    "sub_drop": _synth_sub_drop,
    "glass_ping": _synth_glass_ping,
    "soft_click": _synth_soft_click,
    "riser": _synth_riser,
}


def render_sfx_timeline(
    cues: Sequence[Mapping[str, object]],
    total_duration: float,
    output_wav: Path,
) -> Path:
    """Synthesizes and mixes all scene audio cues into a 48kHz stereo WAV file."""
    total_samples = max(1, int(math.ceil(total_duration * SAMPLE_RATE)))
    mix = np.zeros((total_samples, 2), dtype=np.float32)

    for cue in cues:
        sfx_name = str(cue.get("sfx", "")).strip()
        synth_fn = SYNTH_REGISTRY.get(sfx_name)
        if synth_fn is None:
            continue

        start_s = max(0.0, float(cue.get("time", 0.0)))
        gain_db = float(cue.get("gain_db", 0.0))
        gain_linear = 10.0 ** (gain_db / 20.0)

        clip = synth_fn() * gain_linear
        start_idx = int(start_s * SAMPLE_RATE)
        if start_idx >= total_samples:
            continue

        end_idx = min(total_samples, start_idx + clip.shape[0])
        mix[start_idx:end_idx] += clip[: end_idx - start_idx]

    # Soft limiter to keep studio peaks clean below 0 dBFS
    peak = float(np.max(np.abs(mix))) if mix.size else 0.0
    if peak > 0.92:
        mix = np.tanh(mix / max(peak, 1e-6) * 1.15) * 0.92

    pcm16 = np.clip(mix * 32767.0, -32768.0, 32767.0).astype("<i2")
    output_wav.parent.mkdir(parents=True, exist_ok=True)

    with wave.open(str(output_wav), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(pcm16.tobytes())

    return output_wav
