import React, { useState } from 'react';
import { lib } from '../engine/forgeEngine';
import { defaultMaterialInputValue, type GeoMaterialInputValue } from '../engine/geo';
import { useForgeStore } from '../store/useForgeStore';

export interface GeoMaterialInputControlProps {
  label?: string;
  value: GeoMaterialInputValue;
  onChange: (next: GeoMaterialInputValue) => void;
  onEditTexture?: (texId: string) => void;
  compact?: boolean;
}

const safeHex = (v: unknown, fallback = '#7a8a78') =>
  typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : fallback;

export const GeoMaterialInputControl: React.FC<GeoMaterialInputControlProps> = ({
  label,
  value,
  onChange,
  onEditTexture,
  compact,
}) => {
  const version = useForgeStore((s) => s.version);
  void version;
  const [over, setOver] = useState(false);

  const val = defaultMaterialInputValue(value && typeof value === 'object' ? value : {});
  const projectId = lib.projectId || 'default';
  const textures = [...lib.textures.values()]
    .filter((t) => (t.projectId || 'default') === projectId)
    .sort((a, b) => a.name.localeCompare(b.name));
  const activeTex = val.mode === 'texture' && val.textureId ? lib.textures.get(val.textureId) : undefined;
  const missingTex = val.mode === 'texture' && Boolean(val.textureId) && !activeTex;

  const patch = (p: Partial<GeoMaterialInputValue>) => onChange({ ...val, ...p });

  return (
    <div
      className={`geo-mat-ctrl${compact ? ' compact' : ''}${over ? ' over' : ''}`}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('application/x-jforge-texture')) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          setOver(true);
        }
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        const id = e.dataTransfer.getData('application/x-jforge-texture');
        setOver(false);
        if (id && lib.textures.has(id)) {
          e.preventDefault();
          patch({ mode: 'texture', textureId: id });
        }
      }}
    >
      <div className="geo-mat-top">
        {label && <span className="geo-mat-lbl">{label}</span>}
        <select
          aria-label={label ? `${label} source` : 'Material source'}
          value={val.mode === 'texture' && val.textureId ? val.textureId : ''}
          onChange={(e) => {
            const id = e.target.value;
            if (!id) patch({ mode: 'pbr', textureId: '' });
            else patch({ mode: 'texture', textureId: id });
          }}
        >
          <option value="">Custom PBR</option>
          {missingTex && <option value={val.textureId}>(missing texture)</option>}
          {textures.map((t) => (
            <option key={t.id} value={t.id}>
              Texture: {t.name}
            </option>
          ))}
        </select>
      </div>

      {val.mode === 'texture' && activeTex ? (
        <div className="geo-mat-tex-row">
          {activeTex.thumb && <img src={activeTex.thumb} alt="" />}
          <span className="geo-mat-tex-name" title={activeTex.name}>
            {activeTex.name} <em>live</em>
          </span>
          {onEditTexture && (
            <button type="button" className="btn sm" onClick={() => onEditTexture(activeTex.id)}>
              Edit
            </button>
          )}
          <button
            type="button"
            className="iconbtn"
            title="Switch to Custom PBR"
            aria-label="Clear texture"
            onClick={() => patch({ mode: 'pbr', textureId: '' })}
          >
            ×
          </button>
        </div>
      ) : (
        <div className="geo-mat-sliders">
          <div className="geo-mat-color-row">
            <label className="geo-mat-swatch">
              <span>Color</span>
              <input
                type="color"
                aria-label={label ? `${label} color` : 'Material color'}
                value={safeHex(val.color, '#7a8a78')}
                onChange={(e) => patch({ color: e.target.value })}
              />
            </label>
            <label className="geo-mat-flat">
              <input
                type="checkbox"
                checked={Boolean(val.flatShading)}
                onChange={(e) => patch({ flatShading: e.target.checked })}
              />
              <span>Flat</span>
            </label>
          </div>

          <div className="geo-mat-slider-row">
            <span>Rough</span>
            <input
              type="range"
              aria-label={label ? `${label} roughness` : 'Roughness'}
              min={0}
              max={1}
              step={0.02}
              value={Math.min(1, Math.max(0, Number(val.roughness ?? 0.72)))}
              onChange={(e) => patch({ roughness: Number(e.target.value) })}
            />
            <small>{Number(val.roughness ?? 0.72).toFixed(2)}</small>
          </div>

          <div className="geo-mat-slider-row">
            <span>Metal</span>
            <input
              type="range"
              aria-label={label ? `${label} metalness` : 'Metalness'}
              min={0}
              max={1}
              step={0.02}
              value={Math.min(1, Math.max(0, Number(val.metalness ?? 0)))}
              onChange={(e) => patch({ metalness: Number(e.target.value) })}
            />
            <small>{Number(val.metalness ?? 0).toFixed(2)}</small>
          </div>

          <div className="geo-mat-slider-row">
            <span>Glow</span>
            <input
              type="range"
              aria-label={label ? `${label} glow` : 'Emissive glow'}
              min={0}
              max={4}
              step={0.05}
              value={Math.min(4, Math.max(0, Number(val.emissiveIntensity ?? 0)))}
              onChange={(e) => patch({ emissiveIntensity: Number(e.target.value) })}
            />
            <input
              type="color"
              className="geo-mat-em-swatch"
              title="Emissive color"
              aria-label={label ? `${label} emissive color` : 'Emissive color'}
              value={safeHex(val.emissive, '#000000')}
              onChange={(e) => patch({ emissive: e.target.value })}
            />
          </div>
        </div>
      )}
    </div>
  );
};
