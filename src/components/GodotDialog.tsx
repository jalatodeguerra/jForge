import { saveBlob } from '../platform/saveFile';
import React, { useEffect, useState } from 'react';
import {
  godotPluginZip,
  loadGodotSettings,
  pingGodot,
  saveGodotSettings,
  type GodotPing,
  type GodotCollision,
} from '../engine/godotExport';
import { exportGodot } from '../engine/forgeEngine';

export function GodotDialog({ onClose, inGroup }: { onClose: () => void; inGroup: boolean }) {
  const [s, setS] = useState(loadGodotSettings);
  const [ping, setPing] = useState<GodotPing | null>(null);

  const update = (patch: Partial<typeof s>) => {
    const n = { ...s, ...patch };
    setS(n);
    saveGodotSettings(n);
  };

  useEffect(() => {
    let live = true;
    const t = window.setTimeout(() => {
      void pingGodot(s).then((p) => live && setPing(p));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [s.port, s.token]);

  const downloadPlugin = () => {
    void saveBlob(godotPluginZip(), 'jForge_godot_plugin.zip');
  };

  const status = !ping
    ? 'Checking…'
    : !ping.reachable
      ? 'Godot plugin not found. Is the editor open with the jForge plugin enabled?'
      : ping.auth
        ? 'Connected'
        : 'Plugin found, but the token is missing or wrong.';
  const ok = !!ping?.reachable && ping.auth;

  return (
    <div className="tex-studio-modal-backdrop" role="dialog" aria-modal="true" aria-label="Godot connection" onClick={onClose}>
      <div className="tex-studio-modal" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
        <div className="tex-studio-modal-hdr">
          <span>Godot connection</span>
          <button type="button" className="btn sm" onClick={onClose}>
            Close
          </button>
        </div>
        <div style={{ padding: 16, display: 'grid', gap: 12, fontSize: 13 }}>
          <p style={{ margin: 0, opacity: 0.8 }}>
            Install the jForge plugin in Godot 4.2+, enable it, then paste the pairing token from its dock.
          </p>
          <button type="button" className="btn sm" onClick={downloadPlugin}>
            Download Godot plugin (.zip)
          </button>
          <label style={{ display: 'grid', gap: 4 }}>
            Pairing token
            <input value={s.token} onChange={(e) => update({ token: e.target.value.trim() })} spellCheck={false} />
          </label>
          <label style={{ display: 'grid', gap: 4 }}>
            Port
            <input
              type="number"
              value={s.port}
              onChange={(e) => update({ port: Number(e.target.value) || 47653 })}
            />
          </label>
          <label style={{ display: 'grid', gap: 4 }}>
            Collision (also used by Export for Godot)
            <select value={s.collision} onChange={(e) => update({ collision: e.target.value as GodotCollision })}>
              <option value="none">None</option>
              <option value="trunk">Trunk capsules (rocks: convex hull)</option>
              <option value="limbs">Trunk and main limbs (rocks: convex hull)</option>
            </select>
          </label>
          <div style={{ color: ok ? '#B6F36B' : undefined }}>{status}</div>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input type="checkbox" checked={s.live} onChange={(e) => update({ live: e.target.checked })} />
            Live sync: resend the open asset after every autosave
          </label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn accent" disabled={!ok} onClick={() => void exportGodot('plugin')}>
              Send to Godot
            </button>
            {inGroup && (
              <button type="button" className="btn" disabled={!ok} onClick={() => void exportGodot('plugin', true)}>
                Send group
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
