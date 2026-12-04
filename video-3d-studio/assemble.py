"""FFmpeg video & audio assembly helper."""

from __future__ import annotations

import shutil
import subprocess
from pathlib import Path


def assemble_video(
    frames_dir: Path,
    output_mp4: Path,
    fps: int = 30,
    sfx_wav: Path | None = None,
    music_path: Path | None = None,
    duration: float | None = None,
) -> Path:
    """Encodes PNG frame sequence + SFX/music into a social-ready H.264 MP4."""
    ffmpeg_bin = shutil.which("ffmpeg")
    if not ffmpeg_bin:
        raise RuntimeError("FFmpeg não encontrado no PATH. Instale FFmpeg antes de montar o vídeo.")

    frames_pattern = str(Path(frames_dir) / "frame_%04d.png")
    output_mp4 = Path(output_mp4)
    output_mp4.parent.mkdir(parents=True, exist_ok=True)

    has_sfx = sfx_wav is not None and Path(sfx_wav).exists()
    has_music = music_path is not None and Path(music_path).exists()

    cmd: list[str] = [
        ffmpeg_bin,
        "-y",
        "-framerate",
        str(fps),
        "-start_number",
        "1",
        "-i",
        frames_pattern,
    ]

    if has_sfx:
        cmd.extend(["-i", str(sfx_wav)])
    if has_music:
        cmd.extend(["-i", str(music_path)])

    if has_sfx and has_music:
        fade_out_start = max(0.5, (duration or 8.0) - 0.9)
        filter_complex = (
            f"[2:a]volume=0.22,afade=t=in:st=0:d=0.6,afade=t=out:st={fade_out_start:.2f}:d=0.9[bg];"
            "[1:a][bg]amix=inputs=2:duration=first:normalize=0[aout]"
        )
        cmd.extend([
            "-filter_complex",
            filter_complex,
            "-map",
            "0:v",
            "-map",
            "[aout]",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-shortest",
        ])
    elif has_sfx or has_music:
        cmd.extend(["-map", "0:v", "-map", "1:a", "-c:a", "aac", "-b:a", "192k", "-shortest"])

    cmd.extend([
        "-c:v",
        "libx264",
        "-crf",
        "18",
        "-preset",
        "medium",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        str(output_mp4),
    ])

    subprocess.run(cmd, check=True)
    return output_mp4
