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
  - The token is printed in the Output Log and saved in Saved/jForge/token.txt. Running the
    script again restarts the link. In the Python console, `import _jforge_link_state as j`
    then `j.stop()` stops it and `j.start(renew_token=True)` makes a new token.
  - jForge sends one mesh per LOD (bark and leaves as material slots). The link imports them to
    /Game/jForge/<Asset>/SM_<Asset> and sets LOD1+ as its LODs. A resend reimports in place.

Wind, impostors and the foliage shader are Godot-only for now: these engines get plain GLBs.
