"""
CreateFlow 3D Studio — Parallel Cloud Render Engine on Modal (Blender Cycles + Playwright + FFmpeg).
Always runs against isolated MODAL_PROFILE=createflow so it never touches fittcalapp.
"""

from __future__ import annotations

import importlib.util
import math
import os
import sys
from pathlib import Path

import modal

STUDIO_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(STUDIO_DIR))

from assemble import assemble_video  # noqa: E402
from sfx import render_sfx_timeline  # noqa: E402

ALLOWED_PROFILE = "createflow"

app = modal.App("createflow-3d-studio")

blender_image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("xorg", "libxkbcommon0", "libgl1", "libxi6", "libxxf86vm1", "libsm6")
    .uv_pip_install("bpy==4.5.0")
)

card_image = (
    modal.Image.debian_slim(python_version="3.11")
    .pip_install("playwright")
    .run_commands("playwright install chromium --with-deps")
)


def _configure_cycles(bpy_mod: object, samples: int) -> None:
    scene = bpy_mod.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"

    prefs = bpy_mod.context.preferences.addons["cycles"].preferences
    prefs.refresh_devices()

    selected_backend = None
    for backend in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = backend
            prefs.refresh_devices()
            matching = [d for d in prefs.devices if d.type == backend]
            if matching:
                for dev in prefs.devices:
                    dev.use = dev.type == backend
                selected_backend = backend
                break
        except Exception:
            continue

    scene.cycles.device = "GPU" if selected_backend else "CPU"


@app.function(image=card_image, timeout=300)
def render_html_cards(cards: dict[str, dict[str, object]]) -> dict[str, bytes]:
    """Renders 2x crisp UI cards from HTML strings using headless Chromium."""
    from playwright.sync_api import sync_playwright

    rendered: dict[str, bytes] = {}
    if not cards:
        return rendered

    with sync_playwright() as p:
        browser = p.chromium.launch()
        try:
            for filename, spec in cards.items():
                width = int(spec.get("width", 1280))
                height = int(spec.get("height", 720))
                html = str(spec.get("html", ""))
                page = browser.new_page(
                    viewport={"width": width, "height": height},
                    device_scale_factor=2,
                )
                page.set_content(html, wait_until="networkidle")
                rendered[filename] = page.screenshot(type="png")
                page.close()
        finally:
            browser.close()

    return rendered


@app.function(image=blender_image, gpu="L4", max_containers=8, timeout=900)
def render_blender_chunk(
    scene_code: str,
    assets: dict[str, bytes],
    frame_numbers: list[int],
    width: int,
    height: int,
    samples: int,
    fps: int,
) -> dict[int, bytes]:
    """Builds the Blender scene once per container and renders a batch of frames in Cycles."""
    import bpy

    assets_dir = Path("/tmp/cf_assets")
    assets_dir.mkdir(parents=True, exist_ok=True)
    for name, data in assets.items():
        (assets_dir / name).write_bytes(data)

    scene_path = Path("/tmp/cf_scene.py")
    scene_path.write_text(scene_code, encoding="utf-8")

    spec = importlib.util.spec_from_file_location("cf_scene_mod", str(scene_path))
    if spec is None or spec.loader is None:
        raise RuntimeError("Não foi possível carregar o módulo da cena Blender.")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)

    mod.build_scene(str(assets_dir), width, height, fps)
    _configure_cycles(bpy, samples)

    results: dict[int, bytes] = {}
    for frame in frame_numbers:
        out_file = Path(f"/tmp/frame_{frame:04d}.png")
        bpy.context.scene.frame_set(frame)
        bpy.context.scene.render.filepath = str(out_file)
        bpy.ops.render.render(write_still=True)
        results[frame] = out_file.read_bytes()

    return results


def _load_local_scene_module(scene_path: Path):
    spec = importlib.util.spec_from_file_location("local_scene_mod", str(scene_path))
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cena não encontrada ou inválida: {scene_path}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _assert_safe_profile() -> None:
    active_profile = os.environ.get("MODAL_PROFILE", "").strip()
    if active_profile != ALLOWED_PROFILE:
        raise SystemExit(
            f"[BLOQUEADO POR SEGURANÇA] MODAL_PROFILE atual='{active_profile or '(padrão)'}'. "
            f"Use 'MODAL_PROFILE={ALLOWED_PROFILE}' ou execute via .\\video-3d-studio\\run.ps1 "
            "para não consumir créditos de outra conta."
        )


@app.local_entrypoint()
def main(
    scene: str = "video-3d-studio/scenes/createflow_launch.py",
    mode: str = "preview",
    chunk_size: int = 15,
    out_dir: str = "",
    music: str = "",
) -> None:
    _assert_safe_profile()

    if mode not in ("preview", "draft", "final"):
        raise SystemExit(f"Modo inválido '{mode}'. Use: preview, draft ou final.")

    scene_path = Path(scene).resolve()
    scene_code = scene_path.read_text(encoding="utf-8")
    mod = _load_local_scene_module(scene_path)

    meta = getattr(mod, "SCENE_META", {})
    scene_name = str(meta.get("name", scene_path.stem))
    fps = int(meta.get("fps", 30))
    start_frame = int(meta.get("start_frame", 1))
    end_frame = int(meta.get("end_frame", 240))
    full_w = int(meta.get("width", 1920))
    full_h = int(meta.get("height", 1080))
    preview_frames = [int(f) for f in meta.get("preview_frames", [start_frame, end_frame])]

    if mode == "preview":
        width, height, samples = min(1280, full_w), int(min(1280, full_w) * full_h / full_w), 24
        target_frames = preview_frames
    elif mode == "draft":
        width, height, samples = min(1280, full_w), int(min(1280, full_w) * full_h / full_w), 32
        target_frames = list(range(start_frame, end_frame + 1))
    else:
        width, height, samples = full_w, full_h, 64
        target_frames = list(range(start_frame, end_frame + 1))

    target_out = Path(out_dir) if out_dir else (STUDIO_DIR / "out" / f"{scene_name}_{mode}")
    cards_dir = target_out / "cards"
    frames_dir = target_out / "frames"
    cards_dir.mkdir(parents=True, exist_ok=True)
    frames_dir.mkdir(parents=True, exist_ok=True)

    html_cards = getattr(mod, "HTML_CARDS", {})
    assets: dict[str, bytes] = {}
    if html_cards:
        print(f"[1/4] Renderizando {len(html_cards)} card(s) HTML via Playwright no Modal...")
        assets = render_html_cards.remote(html_cards)
        for fname, png_bytes in assets.items():
            (cards_dir / fname).write_bytes(png_bytes)

    chunks = [target_frames[i : i + max(1, chunk_size)] for i in range(0, len(target_frames), max(1, chunk_size))]
    print(
        f"[2/4] Renderizando {len(target_frames)} frame(s) ({width}x{height} @ {samples} samples) "
        f"em {len(chunks)} lote(s) paralelos no Modal GPU L4..."
    )

    jobs = [(scene_code, assets, batch, width, height, samples, fps) for batch in chunks]
    all_frames: dict[int, bytes] = {}
    for batch_result in render_blender_chunk.starmap(jobs):
        all_frames.update(batch_result)

    for frame_num in sorted(all_frames):
        (frames_dir / f"frame_{frame_num:04d}.png").write_bytes(all_frames[frame_num])

    if mode == "preview":
        print(f"[3/4] Preview concluído! Confira os frames em: {frames_dir}")
        return

    duration_s = (end_frame - start_frame + 1) / float(fps)
    cues = getattr(mod, "AUDIO_CUES", [])
    sfx_wav = target_out / "sfx_mix.wav"
    print("[3/4] Sintetizando trilha de SFX procedural (48kHz stereo)...")
    render_sfx_timeline(cues, duration_s, sfx_wav)

    music_path = Path(music).resolve() if music else None
    output_mp4 = target_out / f"{scene_name}_{mode}.mp4"
    print(f"[4/4] Montando MP4 final via FFmpeg local em {output_mp4}...")
    assemble_video(
        frames_dir=frames_dir,
        output_mp4=output_mp4,
        fps=fps,
        sfx_wav=sfx_wav,
        music_path=music_path,
        duration=duration_s,
    )
    print(f"PRONTO! Vídeo salvo em: {output_mp4}")
