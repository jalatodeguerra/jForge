jForge for Godot 4
==================

Two ways to get assets into a Godot 4.2+ project.

1. Editor plugin (recommended)
   - Extract jForge_godot_plugin.zip into your project root so you have res://addons/jforge/.
   - Project > Project Settings > Plugins > enable "jForge".
   - A "jForge" dock appears. Copy its pairing token.
   - "Open jForge" launches the desktop app (or a running local webapp). Click "..." beside it to set a custom desktop app path, a local `dist/` web build folder, or a local URL.
   - In jForge open Export > Godot connection, paste the token, then use "Send to Godot".
     Sending again overwrites the files, and "Live sync" resends after every edit.
   - Assets land in res://jforge/<Asset>/ and the scene opens in the editor.

2. Manual zip
   - Use Export > Export for Godot (.zip) and extract it into your project root.
   - You get res://jforge/<Asset>/<Asset>.tscn plus the GLBs, and res://addons/jforge/ with the
     runtime script and shader (no plugin needed).

What the scene does
-------------------
The root uses JForgeAsset (res://addons/jforge/jforge_asset.gd). It
   - switches LOD0/LOD1/LOD2 by distance with cross-fade (lod_distances, lod_fade, cull_distance).
     jForge fills lod_distances from the triangle counts, for Godot's default 75 degree camera,
   - replaces the imported materials with the jForge foliage shader: alpha cutout for leaf cards,
     vertex colour, and wind (Wind group in the Inspector). Exports carry per-vertex wind data
     (glTF TEXCOORD_2/3, CUSTOM0 in Godot), so the trunk sways, each main limb swings on its own
     phase (limb_sway) and leaves flutter. Older exports fall back to height-weighted sway,
   - raises leaf alpha in small mipmaps so distant leaf cards keep their coverage (mip_alpha_boost),
   - can turn shadows off.
Rocks export with wind off.

Collision: set it in Export > Godot connection. Trees get a StaticBody3D named Collision with
capsules along the trunk (or trunk and main limbs). Rocks get a convex hull from their lowest LOD.

Texture Maker
-------------
"Export Godot material (.zip)" gives albedo/normal/roughness/ao/height PNGs and a StandardMaterial3D .tres.
Extract into the project root; the material lands in res://jforge/materials/<Name>/.

Security note: the plugin only listens on 127.0.0.1, needs the pairing token, and only writes
files under res://jforge/ with extensions glb, tscn, tres, png, jpg, json.
