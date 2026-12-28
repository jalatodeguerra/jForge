"""Runs the Unreal plugin outside Unreal, with fake_unreal standing in for the editor.

  python3 unrealHarness.py <jforge_unreal.py> <saved dir>

Prints {"port", "token"} and serves like the plugin would. One JSON command per line on stdin:
  {"cmd": "state"}                                   -> run what is queued, print everything made
  {"cmd": "edit", "asset", "scalar"|"vector", "value"} -> change a material instance, as a user would
  {"cmd": "file", "asset"}                           -> the file an asset was imported from (base64)
The process ends when stdin closes.
"""

import base64
import importlib.util
import json
import os
import sys

here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(here, "fake_unreal"))
sys.dont_write_bytecode = True
os.environ["FAKE_UE_SAVED"] = sys.argv[2]

import unreal  # noqa: E402  (the fake)

spec = importlib.util.spec_from_file_location("jforge_unreal", sys.argv[1])
plugin = importlib.util.module_from_spec(spec)
spec.loader.exec_module(plugin)
plugin.start(port=0)


def say(o):
    sys.stdout.write(json.dumps(o) + "\n")
    sys.stdout.flush()


shared = sys.modules["_jforge_link_state"]
say({"port": shared.state["server"].server_address[1], "token": shared.state["token"]})

for line in sys.stdin:
    c = json.loads(line)
    try:
        if c["cmd"] == "state":
            for tick in list(unreal.TICKS.values()):
                tick(0.016)
            say(unreal.state())
        elif c["cmd"] == "edit":
            mi = unreal.load_asset(c["asset"])
            if "vector" in c:
                mi.vectors[c["vector"]] = c["value"]
            else:
                mi.scalars[c["scalar"]] = c["value"]
            say({"ok": True})
        elif c["cmd"] == "file":
            say({"ok": True, "data": base64.b64encode(unreal.load_asset(c["asset"]).source).decode()})
        else:
            say({"ok": False, "error": "unknown command"})
    except Exception as e:  # noqa: BLE001
        say({"ok": False, "error": "%s: %s" % (type(e).__name__, e)})

plugin.stop()
