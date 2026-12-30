import { saveBlob } from '../platform/saveFile';
import React, { useEffect, useState } from 'react';
import {
  BRIDGES,
  BRIDGE_IDS,
  bridgePluginZip,
  loadBridgeSettings,
  pingBridge,
  saveBridgeSettings,
  UNREAL_TEXTURE_VERSION,
  UNREAL_PLANT_VERSION,
  type BridgeId,
  type BridgePing,
} from '../engine/bridges';
import { unrealDefaults, type UnrealOptions } from '../engine/unrealLink';
import { exportBridge, getLastGeoEval, onEdited, P } from '../engine/forgeEngine';
import { useForgeStore } from '../store/useForgeStore';

const ZIP_NAMES: Record<BridgeId, string> = {
  blender: 'jForge_blender_addon.zip',
  unity: 'jForge_unity_link.zip',
  unreal: 'jForge_unreal_link.zip',
};

/** Port, token and connection state of one editor link. */
export function useBridgeLink(id: BridgeId) {
  const info = BRIDGES[id];
  const [s, setS] = useState(() => loadBridgeSettings(id));
  const [ping, setPing] = useState<BridgePing | null>(null);
  const [tick, setTick] = useState(0);

  const update = (patch: Partial<typeof s>) => {
    const n = { ...s, ...patch };
    setS(n);
    saveBridgeSettings(id, n);
  };

  useEffect(() => {
    let live = true;
    setPing(null);
    const t = window.setTimeout(() => {
      void pingBridge(id, s).then((p) => live && setPing(p));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [id, s.port, s.token, tick]);

  const ok = !!ping?.reachable && ping.auth;
  const outdated = ok && id === 'unreal' && ping.version < UNREAL_TEXTURE_VERSION;
  const status = !ping
    ? 'Checking…'
    : !ping.reachable
      ? `Not found. Is ${info.label} open with the jForge link running?`
      : !ping.auth
        ? 'Link found, but the token is missing or wrong.'
        : outdated
          ? 'Connected. Update the plugin (Download plugin) to send textures.'
          : 'Connected';
  return { s, update, ok, outdated, version: ping?.version, status, check: () => setTick((t) => t + 1) };
}

export function BridgeLinkFields({ link }: { link: ReturnType<typeof useBridgeLink> }) {
  const { s, update, ok, status, check } = link;
  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px', gap: 8 }}>
        <label style={{ display: 'grid', gap: 4 }}>
          Pairing token
          <input style={{ minWidth: 0 }} value={s.token} onChange={(e) => update({ token: e.target.value.trim() })} spellCheck={false} />
        </label>
        <label style={{ display: 'grid', gap: 4 }}>
          Port
          <input type="number" style={{ width: "100%", minWidth: 0, boxSizing: "border-box" }} defaultValue={s.port} min={1024}
            max={65535}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (v >= 1024 && v <= 65535) update({ port: v });
            }} />
        </label>
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <span data-k="status" style={{ color: ok ? '#B6F36B' : undefined, flex: 1 }}>
          {status}
        </span>
        <button type="button" className="btn sm" onClick={check}>
          Check
        </button>
      </div>
    </>
  );
}

function UnrealSendOptions() {
  const [o, set] = useState(() => ({...unrealDefaults,...P.unreal}));
  const change = (patch: Partial<UnrealOptions>) => {
    P.unreal = {...o,...patch};
    set({...o,...patch});
    onEdited();
  };
  const scene = P.mode === 'nodes' && P.geoGraph?.kind === 'scene';
  return <details>
    <summary>Unreal options for this asset</summary>
    <div style={{display:'grid',gap:7,paddingTop:8}}>
      {([['wind','Foliage wind'],['foliage','Create Foliage Type'],['nanite','Nanite · preserve leaf area']] as const).map(([key,label]) =>
        <label key={key}><input type="checkbox" checked={o[key]} onChange={e=>change({[key]:e.target.checked})} /> {label}</label>)}
      <label>Collision <select className="tex-node-select" value={o.collision} onChange={e=>change({collision:e.target.value as UnrealOptions['collision']})}>
        <option value="auto">Auto by asset</option><option value="none">No simple collision</option>
        <option value="disabled">No simple or complex collision</option>
        <option value="trunk">Trunk only (single capsule)</option><option value="capsule">Trunk capsules</option>
        <option value="box">Trunk boxes</option><option value="convex">Convex pieces</option>
      </select></label>
      {o.collision === 'none' && <span>Complex traces can still hit mesh triangles.</span>}
      {o.collision === 'disabled' && <span>Use the latest Unreal receiver to exclude the mesh from both trace modes.</span>}
      {o.collision === 'trunk' && <span>One upright capsule per tree. Other assets use Auto. Update the Unreal receiver for foliage blocking.</span>}
      <label>Cast shadows <select className="tex-node-select" value={o.shadows} onChange={e=>change({shadows:e.target.value as UnrealOptions['shadows']})}>
        <option value="auto">Auto</option><option value="on">On</option><option value="off">Off</option>
      </select></label>
      {scene ? <span>Send places this scene as instances in the open Unreal level.</span> : <>
        <label>Seed variants <select className="tex-node-select" value={o.variants} onChange={e=>change({variants:Number(e.target.value)})}>
          {[1,2,3,4,5,6].map(n=><option key={n}>{n}</option>)}
        </select></label>
        {P.lodCount>1 && <label>LOD screen sizes
          <input type="text" aria-label="LOD screen sizes" placeholder="Auto (e.g. 0.25, 0.08)"
            defaultValue={o.screen.join(', ')} onBlur={e=>change({screen:e.target.value.trim() ? e.target.value.split(',').map(Number) : []})}/>
        </label>}
      </>}
    </div>
  </details>;
}

function BridgeCard({ id, inGroup }: { id: BridgeId; inGroup: boolean }) {
  const info = BRIDGES[id];
  const link = useBridgeLink(id);
  const { s, update, ok } = link;
  const meshReady = ok && (id !== 'unreal' || link.version >= UNREAL_PLANT_VERSION);
  const openTextureSend = useForgeStore((st) => st.openTextureSend);
  const hasMaps = id === 'unreal' && P.mode === 'nodes' && !!getLastGeoEval()?.pbrChannels;

  return (
    <section data-bridge={id} style={{ display: 'grid', gap: 8, padding: 12, border: '1px solid rgba(255,255,255,0.08)', borderRadius: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong>{info.label}</strong>
        <button type="button" className="btn sm" onClick={() => void saveBlob(bridgePluginZip(id), ZIP_NAMES[id])}>
          Download plugin
        </button>
      </div>
      <p style={{ margin: 0, opacity: 0.75, fontSize: 12 }}>{info.install}</p>
      <BridgeLinkFields link={link} />
      {id === 'unreal' && <UnrealSendOptions />}
      {id === 'unreal' && ok && link.version < UNREAL_PLANT_VERSION && <span>Update the Unreal plugin to v3 to send meshes.</span>}
      <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input type="checkbox" checked={s.live} onChange={(e) => update({ live: e.target.checked })} />
        Live sync: resend the open asset after every autosave{s.live && !ok ? ' (paused until connected)' : ''}
      </label>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="btn accent" disabled={!meshReady} onClick={() => void exportBridge(id)}>
          Send to {info.label}
        </button>
        {hasMaps && (
          <button type="button" className="btn" onClick={() => openTextureSend(null)}>
            Send textures…
          </button>
        )}
        {inGroup && (
          <button type="button" className="btn" disabled={!meshReady} onClick={() => void exportBridge(id, true)}>
            Send group
          </button>
        )}
      </div>
    </section>
  );
}

export function BridgesDialog({ onClose, inGroup }: { onClose: () => void; inGroup: boolean }) {
  return (
    <div className="tex-studio-modal-backdrop" role="dialog" aria-modal="true" aria-label="Blender, Unity and Unreal" onClick={onClose}>
      <div className="tex-studio-modal" style={{ maxWidth: 520, maxHeight: '90vh', overflow: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <div className="tex-studio-modal-hdr">
          <span>Blender, Unity and Unreal</span>
          <button type="button" className="btn sm" onClick={onClose}>
            Close
          </button>
        </div>
        <div style={{ padding: 16, display: 'grid', gap: 12, fontSize: 13 }}>
          <p style={{ margin: 0, opacity: 0.8 }}>
            Install the link in your editor, paste its pairing token here, then send. Unreal v3 includes foliage wind, collision and placement options.
          </p>
          {BRIDGE_IDS.map((id) => (
            <BridgeCard key={id} id={id} inGroup={inGroup} />
          ))}
        </div>
      </div>
    </div>
  );
}
