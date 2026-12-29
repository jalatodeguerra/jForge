"""Tests that plugins/unreal/jforge_unreal.py logs only the token file path, never the token."""

import importlib.util
import json
import os
import shutil
import sys
import tempfile
import unittest
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
PLUGIN_PATH = os.path.join(REPO_ROOT, "plugins", "unreal", "jforge_unreal.py")

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(HERE, "fake_unreal"))
import unreal  # noqa: E402


def _load_plugin():
    spec = importlib.util.spec_from_file_location("jforge_unreal", PLUGIN_PATH)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _all_logs():
    return unreal.LOG["info"] + unreal.LOG["warning"] + unreal.LOG["error"]


class TestUnrealTokenLog(unittest.TestCase):
    def setUp(self):
        self.saved_dir = tempfile.mkdtemp(prefix="jforge-ue-token-test-")
        self.prev_saved = os.environ.get("FAKE_UE_SAVED")
        os.environ["FAKE_UE_SAVED"] = self.saved_dir
        for bucket in unreal.LOG.values():
            bucket.clear()
        unreal.TICKS.clear()
        self.plugin = _load_plugin()

    def tearDown(self):
        try:
            self.plugin.stop()
        finally:
            if self.prev_saved is None:
                os.environ.pop("FAKE_UE_SAVED", None)
            else:
                os.environ["FAKE_UE_SAVED"] = self.prev_saved
            shutil.rmtree(self.saved_dir, ignore_errors=True)

    def _read_token_file(self):
        path = os.path.join(self.saved_dir, "jForge", "token.txt")
        self.assertTrue(os.path.isfile(path), "Expected token file at %s" % path)
        with open(path, encoding="utf-8") as f:
            return path, f.read().strip()

    def _ping(self, port, token=None):
        req = urllib.request.Request("http://127.0.0.1:%d/ping" % port)
        if token is not None:
            req.add_header("X-JForge-Token", token)
        with urllib.request.urlopen(req, timeout=5) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))

    def test_start_and_renew_log_only_token_path(self):
        self.plugin.start(port=0)
        token_path, initial_token = self._read_token_file()
        self.assertTrue(initial_token, "Expected non-empty pairing token")

        expected_line = "pairing token file: %s" % token_path
        self.assertTrue(
            any("listening on 127.0.0.1:" in msg and expected_line in msg for msg in unreal.LOG["info"]),
            "Startup info log missing expected token file path. Got: %r" % (unreal.LOG["info"],),
        )
        for msg in _all_logs():
            self.assertNotIn(initial_token, msg, "Plaintext initial token leaked in log: %r" % (msg,))

        # Renewing token must also avoid logging either token value.
        self.plugin.start(port=0, renew_token=True)
        _, renewed_token = self._read_token_file()
        self.assertTrue(renewed_token, "Expected non-empty renewed pairing token")
        self.assertNotEqual(initial_token, renewed_token, "Expected renew_token=True to rotate token")

        for msg in _all_logs():
            self.assertNotIn(initial_token, msg, "Plaintext initial token leaked after renew: %r" % (msg,))
            self.assertNotIn(renewed_token, msg, "Plaintext renewed token leaked after renew: %r" % (msg,))

        info_with_path = [
            msg for msg in unreal.LOG["info"]
            if "listening on 127.0.0.1:" in msg and expected_line in msg
        ]
        self.assertEqual(len(info_with_path), 2, "Expected token file path logged on both starts")

    def test_ping_auth_with_token_file(self):
        self.plugin.start(port=0)
        _, token = self._read_token_file()
        shared = sys.modules["_jforge_link_state"]
        port = shared.state["server"].server_address[1]

        status, body = self._ping(port, token=token)
        self.assertEqual(status, 200)
        self.assertEqual(body.get("auth"), True)
        self.assertEqual(body.get("version"), 3)

        status, body = self._ping(port, token=None)
        self.assertEqual(status, 200)
        self.assertEqual(body.get("auth"), False)
        self.assertEqual(body.get("version"), 3)

        status, body = self._ping(port, token="wrong-token")
        self.assertEqual(status, 200)
        self.assertEqual(body.get("auth"), False)
        self.assertEqual(body.get("version"), 3)

    def test_wrapping_log_hook_works(self):
        seen = []
        orig_log = self.plugin._log

        def wrapped_log(msg):
            seen.append(msg)
            orig_log(msg)

        self.plugin._log = wrapped_log
        self.plugin.start(port=0)
        token_path, token = self._read_token_file()

        self.assertTrue(
            any("listening on 127.0.0.1:" in msg and token_path in msg for msg in seen),
            "Wrapped _log did not receive startup message with token file path: %r" % (seen,),
        )
        for msg in seen:
            self.assertNotIn(token, msg, "Plaintext token leaked to wrapped _log: %r" % (msg,))
        for msg in _all_logs():
            self.assertNotIn(token, msg, "Plaintext token leaked to unreal.LOG: %r" % (msg,))


if __name__ == "__main__":
    unittest.main()
