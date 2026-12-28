import React, { useEffect, useState } from 'react';
import {
  buildTextureZip,
  loadTexExportSettings,
  saveTexExportSettings,
  sendTexturesToUnreal,
  setTextureExportProps,
  sourceNormal,
  textureFileName,
  textureSource,
  TEXTURE_SIZES,
  type NormalConvention,
  type TexExportSettings,
  type TextureSource,
} from '../engine/forgeEngine';
import { saveBlob } from '../platform/saveFile';
import { BridgeLinkFields, useBridgeLink } from './BridgesDialog';

const NORMAL_NAMES = { opengl: 'OpenGL (+Y)', directx: 'DirectX (-Y)' };

/** Send a texture set to Unreal, or download it with chosen file names and packing. */
export function TextureSendDialog({ textureId, onClose }: { textureId: string | null; onClose: () => void }) {
  const link = useBridgeLink('unreal');
  const [src, setSrc] = useState<TextureSource | null>(null);
  const [auto, setAuto] = useState('');
  const [tile, setTile] = useState('');
  const [convention, setConvention] = useState<'auto' | NormalConvention>('auto');
  const [s, setS] = useState(loadTexExportSettings);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    try {
      const next = textureSource(textureId);
      const { traced } = sourceNormal(next);
      setSrc(next);
      setTile(String(next.tileSize));
      setConvention(next.convention ?? 'auto');
      setAuto({ opengl: 'OpenGL', directx: 'DirectX', flat: 'flat', unknown: 'OpenGL?' }[traced]);
    } catch (err: any) {
      setMessage({ text: err?.message || String(err), error: true });
    }
  }, [textureId]);

  const update = (patch: Partial<TexExportSettings>) => {
    const next = { ...s, ...patch };
    setS(next);
    saveTexExportSettings(next);
  };

  const run = async (work: () => Promise<string>) => {
    setBusy(true);
    setMessage({ text: 'Baking the maps…' });
    try {
      setMessage({ text: await work() });
    } catch (err: any) {
      setMessage({ text: err?.message || String(err), error: true });
    } finally {
      setBusy(false);
    }
  };

  const send = () =>
    run(async () => {
      const r = await sendTexturesToUnreal(textureId, { bridge: link.s });
      const note = r.normal.assumed ? ' The normal map was taken to be OpenGL; if it looks inside out, set it above and send again.' : '';
      return `Sent ${r.files.join(', ')} to Unreal. It imports into /Game/jForge/${r.imported[0]} now.${note}`;
    });

  const download = () =>
    run(async () => {
      const pack = await buildTextureZip(textureId);
      await saveBlob(new Blob([pack.bytes as BlobPart], { type: 'application/zip' }), pack.filename);
      return `Downloaded ${pack.filename}: ${pack.files.join(', ')}`;
    });

  const example = ['BC', 'N', 'ORM', 'H'].map((m) => textureFileName(s.pattern, src?.name || 'Name', m)).join(', ');
  const field: React.CSSProperties = { display: 'grid', gap: 4, alignContent: 'start', minWidth: 0 };
  const input: React.CSSProperties = { width: '100%', minWidth: 0, boxSizing: 'border-box' };
  const check: React.CSSProperties = { display: 'flex', gap: 8, alignItems: 'center' };
  const box: React.CSSProperties = { display: 'grid', gap: 8, padding: 12, border: '1px solid rgba(255,255,255,0.08)', borderRadius: 8 };
  const columns: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8 };

  return (
    <div className="tex-studio-modal-backdrop" role="dialog" aria-modal="true" aria-label="Export textures" onClick={onClose}>
      <div className="tex-studio-modal" style={{ maxWidth: 560, maxHeight: '92vh' }} onClick={(e) => e.stopPropagation()}>
        <div className="tex-studio-modal-hdr">
          <span>Export textures{src ? `: ${src.name}` : ''}</span>
          <button type="button" className="btn sm" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="tex-studio-modal-body" style={{ fontSize: 13, gap: 12 }} data-k="texsend">
          <div style={columns}>
            <label style={field}>
              Metres per tile
              <input
                type="number"
                data-k="tile"
                min={0.01}
                step={0.1}
                style={input}
                disabled={!src}
                value={tile}
                onChange={(e) => {
                  setTile(e.target.value);
                  const v = Number(e.target.value);
                  if (v > 0) setTextureExportProps(textureId, { tileSize: v });
                }}
              />
            </label>
            <label style={field}>
              Map size
              <select data-k="size" value={s.size} onChange={(e) => update({ size: Number(e.target.value) })}>
                {TEXTURE_SIZES.map((v) => (
                  <option key={v} value={v}>
                    {v} px
                  </option>
                ))}
              </select>
            </label>
            <label style={field}>
              Graph's normal map is
              <select
                data-k="convention"
                disabled={!src}
                value={convention}
                onChange={(e) => {
                  const v = e.target.value as 'auto' | NormalConvention;
                  setConvention(v);
                  setTextureExportProps(textureId, { normalConvention: v === 'auto' ? null : v });
                }}
              >
                <option value="auto">Auto{auto ? `: ${auto}` : ''}</option>
                <option value="opengl">{NORMAL_NAMES.opengl}</option>
                <option value="directx">{NORMAL_NAMES.directx}</option>
              </select>
            </label>
          </div>
          {auto === 'OpenGL?' && convention === 'auto' && (
            <p style={{ margin: 0, fontSize: 12, opacity: 0.75 }}>
              The graph cannot say how its normal map was made (a picture, or recoloured), so OpenGL is assumed. Choose DirectX above if that is wrong.
            </p>
          )}
          <label style={field}>
            File name pattern ({'{name}'} and {'{map}'})
            <input data-k="pattern" style={input} value={s.pattern} spellCheck={false} onChange={(e) => update({ pattern: e.target.value })} />
            <small data-k="example" style={{ opacity: 0.65, overflowWrap: 'anywhere' }}>
              {example}
            </small>
          </label>

          <section style={box} aria-label="Unreal Engine">
            <strong>Unreal Engine</strong>
            <p style={{ margin: 0, opacity: 0.75, fontSize: 12 }}>
              Imports base colour, DirectX normal and packed ORM, and creates or updates the material instance MI_{'{name}'}. Meshes with UVs
              of 1 unit = 1 m tile at real size.
            </p>
            <BridgeLinkFields link={link} />
            <label style={check}>
              <input type="checkbox" checked={s.height} onChange={(e) => update({ height: e.target.checked })} />
              Also send the height map
            </label>
            <div>
              <button type="button" className="btn accent" data-k="send" disabled={!src || busy || !link.ok || link.outdated} onClick={() => void send()}>
                Send to Unreal
              </button>
            </div>
          </section>

          <section style={box} aria-label="Zip">
            <strong>Zip</strong>
            <div style={columns}>
              <label style={field}>
                File names
                <select data-k="zipnames" value={s.zipNames} onChange={(e) => update({ zipNames: e.target.value as TexExportSettings['zipNames'] })}>
                  <option value="jforge">jForge (albedo, normal…)</option>
                  <option value="pattern">The pattern above</option>
                </select>
              </label>
              <label style={field}>
                Normal map in the zip
                <select data-k="zipnormal" value={s.zipNormal} onChange={(e) => update({ zipNormal: e.target.value as TexExportSettings['zipNormal'] })}>
                  <option value="graph">As the graph makes it</option>
                  <option value="opengl">{NORMAL_NAMES.opengl}</option>
                  <option value="directx">{NORMAL_NAMES.directx}</option>
                </select>
              </label>
            </div>
            <label style={check}>
              <input type="checkbox" data-k="height16" checked={s.height16} onChange={(e) => update({ height16: e.target.checked })} />
              16-bit grayscale height PNG
            </label>
            <label style={check}>
              <input type="checkbox" data-k="orm" checked={s.zipOrm} onChange={(e) => update({ zipOrm: e.target.checked })} />
              Pack AO, roughness and metalness into one ORM map (R, G, B)
            </label>
            <div>
              <button type="button" className="btn" data-k="zip" disabled={!src || busy} onClick={() => void download()}>
                Download zip
              </button>
            </div>
          </section>

          {message && (
            <p role="status" data-k="message" style={{ margin: 0, color: message.error ? 'var(--danger)' : '#B6F36B', overflowWrap: 'anywhere' }}>
              {message.text}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
