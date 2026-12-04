"""
CreateFlow 3D Launch Showcase — Blender Cycles + Pluy Monochrome Obsidian UI Cards.
Note: `bpy` is imported strictly inside `build_scene()` so the local orchestrator
can read metadata, HTML cards and audio cues without needing Blender locally.
"""

from __future__ import annotations

SCENE_META = {
    "name": "createflow_launch",
    "fps": 30,
    "start_frame": 1,
    "end_frame": 240,
    "width": 1920,
    "height": 1080,
    "preview_frames": [1, 60, 120, 180, 240],
}

HTML_CARDS = {
    "main_card.png": {
        "width": 1280,
        "height": 720,
        "html": """<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1280px;
    height: 720px;
    background: radial-gradient(circle at 20% 10%, #1c1c1e 0%, #0a0a0c 72%);
    color: #ececec;
    font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    padding: 40px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    border: 1px solid #262626;
  }
  .topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-bottom: 1px solid #222222;
    padding-bottom: 22px;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 14px;
    font-size: 26px;
    font-weight: 700;
    letter-spacing: -0.02em;
  }
  .dot {
    width: 14px;
    height: 14px;
    border-radius: 999px;
    background: #7ae6a0;
    box-shadow: 0 0 18px rgba(122, 230, 160, 0.65);
  }
  .pill {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 16px;
    padding: 8px 18px;
    border-radius: 999px;
    background: #161616;
    border: 1px solid #2a2a2a;
    color: #7ae6a0;
  }
  .grid {
    display: grid;
    grid-template-columns: 1.25fr 1fr;
    gap: 24px;
    margin: 26px 0;
    flex: 1;
  }
  .panel {
    background: #141416;
    border: 1px solid #242428;
    border-radius: 22px;
    padding: 28px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .tag {
    font-family: ui-monospace, monospace;
    font-size: 14px;
    text-transform: uppercase;
    letter-spacing: 0.12em;
    color: #8a8a8a;
  }
  .headline {
    font-size: 36px;
    font-weight: 700;
    line-height: 1.15;
    letter-spacing: -0.03em;
    margin-top: 12px;
  }
  .metric-row {
    display: flex;
    gap: 16px;
    margin-top: 18px;
  }
  .metric {
    flex: 1;
    background: #1a1a1d;
    border: 1px solid #2a2a2e;
    border-radius: 16px;
    padding: 16px 18px;
  }
  .metric-val {
    font-size: 30px;
    font-weight: 700;
    color: #f2f2f2;
  }
  .metric-lbl {
    font-family: ui-monospace, monospace;
    font-size: 13px;
    color: #7a7a7a;
    margin-top: 4px;
  }
  .channel-list {
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin-top: 16px;
  }
  .channel {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16px 18px;
    border-radius: 16px;
    background: #1a1a1d;
    border: 1px solid #28282c;
    font-size: 18px;
    font-weight: 600;
  }
  .status-ok {
    font-family: ui-monospace, monospace;
    font-size: 14px;
    color: #7ae6a0;
  }
  .footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-family: ui-monospace, monospace;
    font-size: 15px;
    color: #777777;
  }
</style>
</head>
<body>
  <div class="topbar">
    <div class="brand"><span class="dot"></span>CreateFlow Studio</div>
    <div class="pill">RADAR VIRAL · ATIVO</div>
  </div>

  <div class="grid">
    <div class="panel">
      <div>
        <div class="tag">Outlier Detectado</div>
        <div class="headline">Hook validado no seu tom autoral em 1 clique.</div>
      </div>
      <div class="metric-row">
        <div class="metric">
          <div class="metric-val" style="color:#7ae6a0">4.8x</div>
          <div class="metric-lbl">OUTLIER SCORE</div>
        </div>
        <div class="metric">
          <div class="metric-val">98%</div>
          <div class="metric-lbl">VOICE MATCH</div>
        </div>
      </div>
    </div>

    <div class="panel">
      <div>
        <div class="tag">Distribuição Multi-Canal</div>
        <div class="channel-list">
          <div class="channel"><span>X · Thread</span><span class="status-ok">● PRONTO</span></div>
          <div class="channel"><span>LinkedIn</span><span class="status-ok">● PRONTO</span></div>
          <div class="channel"><span>Instagram + Auto-DM</span><span class="status-ok">● ATIVO</span></div>
        </div>
      </div>
      <div class="tag">0% SLOP · FATOS REAIS</div>
    </div>
  </div>

  <div class="footer">
    <span>createflow.gabrielbolonhez.com</span>
    <span>MOTOR 3D PROCEDURAL · CYCLES</span>
  </div>
</body>
</html>""",
    },
    "badge_card.png": {
        "width": 900,
        "height": 420,
        "html": """<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 900px;
    height: 420px;
    background: linear-gradient(145deg, #171719 0%, #0d0d0f 100%);
    color: #ececec;
    font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    padding: 36px 42px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    border: 1px solid #2e2e33;
  }
  .label {
    font-family: ui-monospace, monospace;
    font-size: 18px;
    color: #7ae6a0;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .title {
    font-size: 46px;
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.1;
  }
  .sub {
    font-size: 22px;
    color: #9e9ea6;
  }
  .bar {
    height: 8px;
    border-radius: 999px;
    background: #232327;
    overflow: hidden;
  }
  .bar-fill {
    width: 84%;
    height: 100%;
    background: linear-gradient(90deg, #7ae6a0, #f2f2f2);
  }
</style>
</head>
<body>
  <div class="label">● APROVAÇÃO EM 1 CLIQUE</div>
  <div class="title">De referência viral a post agendado.</div>
  <div class="bar"><div class="bar-fill"></div></div>
  <div class="sub">Captura · Engenharia de Hook · Publicação + Auto-DM</div>
</body>
</html>""",
    },
}

AUDIO_CUES = [
    {"time": 0.15, "sfx": "riser", "gain_db": -5.0},
    {"time": 1.75, "sfx": "whoosh", "gain_db": -3.0},
    {"time": 3.50, "sfx": "glass_ping", "gain_db": -2.0},
    {"time": 4.95, "sfx": "soft_click", "gain_db": -1.0},
    {"time": 6.30, "sfx": "sub_drop", "gain_db": -2.5},
]


def build_scene(assets_dir: str, width: int, height: int, fps: int) -> None:
    """Constructs the complete animated Blender Cycles scene."""
    import math
    from pathlib import Path
    import bpy

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.frame_start = SCENE_META["start_frame"]
    scene.frame_end = SCENE_META["end_frame"]
    scene.render.fps = fps
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100

    # Color management (AgX for Blender 4.x with Filmic fallback)
    try:
        scene.view_settings.view_transform = "AgX"
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        scene.view_settings.view_transform = "Filmic"
        scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.25

    # Obsidian world background
    world = bpy.data.worlds.new("ObsidianWorld")
    scene.world = world
    world.use_nodes = True
    bg_node = world.node_tree.nodes.get("Background")
    if bg_node:
        bg_node.inputs["Color"].default_value = (0.008, 0.009, 0.012, 1.0)
        bg_node.inputs["Strength"].default_value = 0.6

    # Helper to create Principled material safely across Blender 4.x inputs
    def make_material(name: str, color: tuple[float, float, float, float], metallic: float = 0.0, roughness: float = 0.35, transmission: float = 0.0):
        mat = bpy.data.materials.new(name=name)
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        if bsdf:
            bsdf.inputs["Base Color"].default_value = color
            bsdf.inputs["Metallic"].default_value = metallic
            bsdf.inputs["Roughness"].default_value = roughness
            if "Transmission Weight" in bsdf.inputs:
                bsdf.inputs["Transmission Weight"].default_value = transmission
            elif "Transmission" in bsdf.inputs:
                bsdf.inputs["Transmission"].default_value = transmission
            if "Coat Weight" in bsdf.inputs:
                bsdf.inputs["Coat Weight"].default_value = 0.35 if transmission > 0 else 0.1
        return mat

    def make_screen_material(name: str, img_path: Path, emission_strength: float = 1.6):
        mat = bpy.data.materials.new(name=name)
        mat.use_nodes = True
        nt = mat.node_tree
        bsdf = nt.nodes.get("Principled BSDF")
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(str(img_path))
        if bsdf:
            bsdf.inputs["Roughness"].default_value = 0.15
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
            if "Emission Color" in bsdf.inputs:
                nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
            elif "Emission" in bsdf.inputs:
                nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission"])
            if "Emission Strength" in bsdf.inputs:
                bsdf.inputs["Emission Strength"].default_value = emission_strength
        return mat

    # Studio Floor
    bpy.ops.mesh.primitive_plane_add(size=40.0, location=(0.0, 0.0, -1.65))
    floor = bpy.context.active_object
    floor.name = "ObsidianFloor"
    floor.data.materials.append(make_material("FloorMat", (0.015, 0.016, 0.02, 1.0), metallic=0.2, roughness=0.22))

    # Main Dashboard Slate (Chassis + Emissive UI Screen)
    assets_root = Path(assets_dir)
    main_card_path = assets_root / "main_card.png"
    badge_card_path = assets_root / "badge_card.png"

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 0.0))
    chassis = bpy.context.active_object
    chassis.name = "MainChassis"
    chassis.scale = (3.4, 0.11, 1.96)
    bevel = chassis.modifiers.new(name="Bevel", type="BEVEL")
    bevel.width = 0.04
    bevel.segments = 4
    chassis.data.materials.append(make_material("AnodizedMetal", (0.055, 0.058, 0.065, 1.0), metallic=0.88, roughness=0.24))

    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0.0, -0.058, 0.0), rotation=(math.radians(90.0), 0.0, 0.0))
    screen = bpy.context.active_object
    screen.name = "MainScreen"
    screen.scale = (3.24, 1.82, 1.0)
    screen.parent = chassis
    screen.matrix_parent_inverse = chassis.matrix_world.inverted()
    if main_card_path.exists():
        screen.data.materials.append(make_screen_material("MainScreenMat", main_card_path, emission_strength=1.55))

    # Subtle animated rotation on MainChassis
    chassis.rotation_euler = (math.radians(8.0), math.radians(-14.0), math.radians(-18.0))
    chassis.keyframe_insert(data_path="rotation_euler", frame=1)
    chassis.location = (0.0, 0.0, -0.15)
    chassis.keyframe_insert(data_path="location", frame=1)

    chassis.rotation_euler = (math.radians(3.0), math.radians(4.0), math.radians(6.0))
    chassis.keyframe_insert(data_path="rotation_euler", frame=130)
    chassis.location = (0.0, 0.0, 0.06)
    chassis.keyframe_insert(data_path="location", frame=130)

    chassis.rotation_euler = (math.radians(5.0), math.radians(-3.0), math.radians(-4.0))
    chassis.keyframe_insert(data_path="rotation_euler", frame=240)
    chassis.location = (0.0, 0.0, 0.0)
    chassis.keyframe_insert(data_path="location", frame=240)

    # Secondary Floating Badge Card
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(1.85, -0.9, -0.65))
    badge_body = bpy.context.active_object
    badge_body.name = "BadgeChassis"
    badge_body.scale = (1.85, 0.07, 0.88)
    badge_bevel = badge_body.modifiers.new(name="Bevel", type="BEVEL")
    badge_bevel.width = 0.03
    badge_bevel.segments = 3
    badge_body.data.materials.append(make_material("BadgeMetal", (0.07, 0.075, 0.085, 1.0), metallic=0.82, roughness=0.22))

    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(1.85, -0.938, -0.65), rotation=(math.radians(90.0), 0.0, 0.0))
    badge_screen = bpy.context.active_object
    badge_screen.name = "BadgeScreen"
    badge_screen.scale = (1.76, 0.82, 1.0)
    badge_screen.parent = badge_body
    badge_screen.matrix_parent_inverse = badge_body.matrix_world.inverted()
    if badge_card_path.exists():
        badge_screen.data.materials.append(make_screen_material("BadgeScreenMat", badge_card_path, emission_strength=1.45))

    badge_body.location = (2.8, -1.35, -1.25)
    badge_body.rotation_euler = (math.radians(10.0), 0.0, math.radians(-22.0))
    badge_body.keyframe_insert(data_path="location", frame=1)
    badge_body.keyframe_insert(data_path="rotation_euler", frame=1)

    badge_body.location = (1.42, -0.72, -0.42)
    badge_body.rotation_euler = (math.radians(4.0), math.radians(-2.0), math.radians(-10.0))
    badge_body.keyframe_insert(data_path="location", frame=95)
    badge_body.keyframe_insert(data_path="rotation_euler", frame=95)

    badge_body.location = (1.50, -0.78, -0.34)
    badge_body.rotation_euler = (math.radians(5.0), math.radians(1.0), math.radians(-6.0))
    badge_body.keyframe_insert(data_path="location", frame=240)
    badge_body.keyframe_insert(data_path="rotation_euler", frame=240)

    # Parallax Frosted Glass Monoliths
    glass_mat = make_material("FrostedGlass", (0.78, 0.88, 0.92, 1.0), metallic=0.0, roughness=0.14, transmission=0.86)
    glass_specs = [
        ("GlassA", (-2.35, 0.55, 0.85), (0.65, 0.65, 0.65), (18, 28, 12)),
        ("GlassB", (2.45, 0.85, 0.95), (0.48, 0.48, 0.48), (-15, 22, -25)),
        ("GlassC", (-1.95, -0.85, -0.90), (0.42, 0.42, 0.42), (10, -20, 32)),
    ]
    for gname, loc, scl, rot in glass_specs:
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
        obj = bpy.context.active_object
        obj.name = gname
        obj.scale = scl
        bmod = obj.modifiers.new(name="Bevel", type="BEVEL")
        bmod.width = 0.06
        bmod.segments = 4
        obj.data.materials.append(glass_mat)
        obj.rotation_euler = tuple(math.radians(a) for a in rot)
        obj.keyframe_insert(data_path="rotation_euler", frame=1)
        obj.keyframe_insert(data_path="location", frame=1)
        obj.rotation_euler = tuple(math.radians(a + 28) for a in rot)
        obj.location = (loc[0], loc[1], loc[2] + 0.24)
        obj.keyframe_insert(data_path="rotation_euler", frame=240)
        obj.keyframe_insert(data_path="location", frame=240)

    # 3-Point Studio Lighting
    def add_area_light(name: str, loc: tuple[float, float, float], rot_deg: tuple[float, float, float], energy: float, size: float, color: tuple[float, float, float]):
        ldata = bpy.data.lights.new(name=name, type="AREA")
        ldata.energy = energy
        ldata.size = size
        ldata.color = color
        lobj = bpy.data.objects.new(name=name, object_data=ldata)
        bpy.context.collection.objects.link(lobj)
        lobj.location = loc
        lobj.rotation_euler = tuple(math.radians(a) for a in rot_deg)
        return lobj

    add_area_light("KeyLight", (-3.8, -4.5, 3.6), (52, 0, -40), energy=260.0, size=3.5, color=(1.0, 0.97, 0.94))
    add_area_light("RimLight", (3.6, 3.4, 2.8), (118, 0, 138), energy=340.0, size=2.6, color=(0.72, 0.95, 0.85))
    add_area_light("TopFill", (0.0, -0.8, 5.2), (8, 0, 0), energy=140.0, size=5.0, color=(0.88, 0.92, 1.0))

    # Camera Target & Animated Camera with Depth of Field
    target = bpy.data.objects.new("CamTarget", None)
    bpy.context.collection.objects.link(target)
    target.location = (0.15, 0.0, -0.08)

    cam_data = bpy.data.cameras.new("MainCamera")
    cam_data.lens = 48.0
    cam_data.dof.use_dof = True
    cam_data.dof.focus_object = chassis
    cam_data.dof.aperture_fstop = 3.2

    cam = bpy.data.objects.new("MainCamera", cam_data)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam

    track = cam.constraints.new(type="TRACK_TO")
    track.target = target
    track.track_axis = "TRACK_NEGATIVE_Z"
    track.up_axis = "UP_Y"

    cam.location = (-1.6, -6.8, 1.35)
    cam.keyframe_insert(data_path="location", frame=1)
    cam.location = (0.35, -4.9, 0.45)
    cam.keyframe_insert(data_path="location", frame=140)
    cam.location = (1.15, -4.45, 0.25)
    cam.keyframe_insert(data_path="location", frame=240)
