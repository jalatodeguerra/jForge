jForge live links for Blender, Unity and Unreal
===============================================

Each plugin runs a small HTTP server on 127.0.0.1 inside the editor. jForge sends assets to it
(Export > Blender, Unity and Unreal…), and "Live sync" resends the open asset after every edit
(only while the editor is reachable and paired). "Sent" means the editor queued the import; if it
fails, the editor's status line or log says why. Every request needs the pairing token the plugin shows; nothing listens beyond this computer.

Blender 4.0+ (port 47654)
  - Edit > Preferences > Add-ons > Install… (4.2+: the ▾ menu > Install from Disk), pick
    jForge_blender_addon.zip, enable "jForge live link". The token is in the 3D View sidebar (N) > jForge.
  - Each asset goes into a collection "jForge <Asset>" under an empty of the same name. LOD1+
    sit in a "<…> LODs" child collection that is excluded from the view layer. A resend swaps
    the meshes and keeps the empty, so you can move it and live sync keeps your placement.

Unity 2021.3+ (port 47655)
  - Extract jForge_unity_link.zip into your project, so you have
    Assets/jForge/Editor/JForgeReceiver.cs. Install glTFast: Package Manager > + > Add package
    by name > com.unity.cloud.gltfast.
  - Window > jForge Link shows the token, port and status. Each project has its own token and
    port, so give a second open project another port.
  - If Unity reports that ZipArchive is missing (Api Compatibility Level ".NET Framework"),
    add Assets/csc.rsp containing the line  -r:System.IO.Compression.dll
  - Files land in Assets/jForge/<Asset>/ with <Asset>.prefab, which has a LODGroup using jForge's
    screen sizes. A resend overwrites the prefab, so instances in your scenes update.

Unreal Engine 5.1+ (port 47656)
  - Enable the Python Editor Script Plugin. Run jforge_unreal.py from Tools > Execute Python
    Script, or add it to Project Settings > Plugins > Python > Startup Scripts.
  - The token is saved in Saved/jForge/token.txt; startup logs the token file path, not the
    token. Running the script again restarts the link. In the Python console, `import _jforge_link_state as j`
    then `j.stop()` stops it and `j.start(renew_token=True)` makes a new token.
  - jForge sends one mesh per LOD. The link builds the LODs on one static mesh under
    /Game/jForge/<Asset>/. Interchange may put the mesh in <File>/StaticMeshes/ inside
    that folder. A resend reimports in place. If Unreal reports no imported paths, the
    receiver checks the task objects and the current file's outputs.

  Plants and placement (link version 3)

  Download the new receiver and run it again. Under Export → Blender, Unity and Unreal,
  expand Unreal options for this asset. The options persist with the asset.

  - Wind uses UV channels 2 (trunk weight and phase) and 3 (branch sway and flutter).
    The masked, two-sided M_jForge_Foliage material combines the GLB base colour and vertex
    colours. Set Strength, Speed and Direction (XY) in /Game/jForge/Materials/MPC_jForge_Wind.
    Each material slot has an MI_<Asset>_Foliage_<slot> instance. Set Tint, SeasonTint and
    WindAmplitude (cm) there. A resend refreshes texture files and preserves instance overrides.
  - Each LOD section uses the shared slot for its GLB material, even if a lower LOD drops
    or reorders materials. Wind applies across all LODs. Use distinct material names in
    custom GLBs to match slots reliably. Masked cards use M_jForge_Foliage_Card
    with AlphaCutoff and emission from the GLB. Download and run the current script again
    to use these settings with an existing v3 link.
  - Auto collision uses capsules on tree trunks, convex hulls on rocks and no simple
    collision on grass, bushes and other meshes. A trunk without a skeleton gets a narrow
    centre proxy when you request capsules or boxes.
  - For walkable forests, choose **Trunk only (single capsule)** (`trunk`). Each tree gets
    one upright capsule at the base of its thickest stem. Its radius comes from above
    the root flare, so the crown and overhanging branches stay clear. Other assets use
    Auto. Use **Trunk capsules** (`capsule`) for segmented collision along multiple stems.
    Download and rerun the current receiver to use the capsule for both simple and
    complex queries. It switches the tree Foliage Type from NoCollision to BlockAll,
    preserves custom profiles, and restores its overrides when you change presets.
    If your project uses a custom profile, check that it blocks Pawn.
  - No simple collision (`none`) removes the simple shapes. Complex queries may still hit
    the triangles, including grass cards, under the project's collision settings.
    No simple or complex collision (`disabled`) removes simple shapes and sets the mesh to
    Use Simple Collision As Complex, so neither query uses the triangles. Resending with
    a different mode restores the previous complexity setting if the override is still active.
  - Create Foliage Type adds FT_<Asset> for the brush. When Nanite is on, the receiver
    selects Preserve Area for plants on both older and newer Unreal versions.
    Grass defaults to no shadows. Enter descending screen sizes for LOD1 onwards, for example
    0.25, 0.08 for three LODs, or leave this blank for automatic sizing.
  - Seed variants builds one to six consecutive seeds for a single asset. Group sends use each
    member's settings and a single seed. For example, from a paired jForge session run
    `jforge-cli send --target unreal --variants 5 --foliage --nanite --collision capsule`.
  - Use Send instances to Unreal level in Scatter, or send a biome scene from Studio.
    This places the scene in the active level. Save the level in Unreal to keep it. A resend
    replaces the instances of each FT_Scene_ layer, so paint manually with FT_<Asset> instead.
    Studio scenes send one mesh per prototype at LOD0. Scatter sends each asset's LODs.
    Use an explicit send for scene placement. Check the Output Log for import errors.
    Placement uses the InstancedFoliageActor Python API. Use UE 5.6+ for these controls.

  Textures to Unreal (plugin version 2 and later)
  - "Send to Unreal" is in a texture's menu in the project screen, the "Unreal…" button of the
    Textures list, the PBR Channels box of the texture editor, and Export > "Textures: send to
    Unreal or zip…". It imports into /Game/jForge/<Name>/:
      T_<Name>_BC   base colour, sRGB
      T_<Name>_N    normal, Normalmap, sRGB off, DirectX (green is flipped unless the graph
                    already makes DirectX; pictures and recoloured maps are taken as OpenGL,
                    which you can override)
      T_<Name>_ORM  AO in red, roughness in green, metalness in blue; Masks, sRGB off
      T_<Name>_H    height, linear (optional; not used by the material)
      MI_<Name>     material instance of /Game/jForge/Materials/M_jForge_Surface
  - M_jForge_Surface is created once and never rewritten, so you can edit it. Delete it (and
    send again) to get a fresh one. Parameters: BaseColor, Normal, ORM, Tint, RoughnessScale,
    NormalStrength, TileSize and the static switch UseVertexColor.
  - TileSize is the texture's "Metres per tile" (default 2). The material divides the UVs by it:
    a mesh whose UVs run 1 unit per metre shows the texture at real size. A resend keeps your
    Tint and other values; TileSize only changes if you changed the size in jForge.
  - Two textures with the same name share one folder and material instance.

Blender and Unity receive plain GLBs. Impostors are available in the Godot export.
