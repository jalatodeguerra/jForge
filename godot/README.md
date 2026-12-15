jForge for Godot 4
==================

Two ways to get assets into a Godot 4.2+ project.

1. Editor plugin (recommended)
   - Extract jForge_godot_plugin.zip into your project root so you have res://addons/jforge/.
   - Project > Project Settings > Plugins > enable "jForge".
   - A "jForge" dock appears. Copy its pairing token.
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
   - switches LOD0/LOD1/LOD2 by distance with cross-fade (lod_distances, lod_fade, cull_distance),
   - replaces the imported materials with the jForge foliage shader: alpha cutout for leaf cards,
     vertex colour, and height-weighted wind sway (Wind group in the Inspector),
   - can turn shadows off.
Rocks export with wind off.

Texture Maker
-------------
"Export Godot material (.zip)" gives albedo/normal/roughness/ao/height PNGs and a StandardMaterial3D .tres.
Extract into the project root; the material lands in res://jforge/materials/<Name>/.

Security note: the plugin only listens on 127.0.0.1, needs the pairing token, and only writes
files under res://jforge/ with extensions glb, tscn, tres, png, jpg, json.
