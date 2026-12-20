import React, { useEffect, useRef, useState } from 'react';
import {
  applyPolyPreset,
  BUDGET_KEYS,
  clamp,
  commitControl,
  current,
  decimalsOf,
  finishControl,
  getObj,
  P,
  partsTotal,
} from '../engine/forgeEngine';
import type { ControlDef } from '../engine/types';
import { CurveEditor } from './CurveEditor';

export interface ExtendedControlDef extends Omit<ControlDef, 't'> {
  t: ControlDef['t'] | 't';
}

interface ControlRowProps {
  control: ExtendedControlDef;
}

const SliderControl: React.FC<{ control: ControlDef }> = ({ control }) => {
  const min = control.min ?? 0;
  const max = control.max ?? 1;
  const step = control.step ?? 0.01;
  const dec = decimalsOf(step);
  const obj = getObj(control);
  const rawVal = Number(obj?.[control.key] ?? min);
  const value = Number.isFinite(rawVal) ? rawVal : min;

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const doneRef = useRef(false);

  const fmt = (v: number) => Number(v).toFixed(dec);
  const fix = (v: number) => Number(Number(v).toFixed(dec));
  const pct = max > min ? ((clamp(value, min, max) - min) / (max - min)) * 100 : 0;

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const startEdit = () => {
    doneRef.current = false;
    setDraft(fmt(value));
    setEditing(true);
  };

  const endEdit = (ok: boolean) => {
    if (doneRef.current) return;
    doneRef.current = true;
    setEditing(false);
    if (ok) {
      const n = parseFloat(draft);
      if (Number.isFinite(n)) {
        const snapped = fix(clamp(Math.round(n / step) * step, min, max));
        commitControl(control, snapped);
        finishControl(control, snapped);
      }
    }
  };

  return (
    <div className="row">
      <div className="lbl">
        <span>{control.label}</span>
        {editing ? (
          <input
            ref={inputRef}
            className="num"
            type="text"
            inputMode="decimal"
            aria-label={`${control.label} value`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') {
                e.preventDefault();
                endEdit(true);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                endEdit(false);
              }
            }}
            onBlur={() => endEdit(true)}
          />
        ) : (
          <button
            type="button"
            className="val"
            title="Click to type a value"
            onClick={startEdit}
          >
            {fmt(value)}
          </button>
        )}
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={control.label}
        style={{ '--p': `${pct}%` } as React.CSSProperties}
        onChange={(e) => {
          const v = fix(Number(e.target.value));
          commitControl(control, v);
        }}
        onPointerUp={(e) => {
          const v = fix(Number((e.target as HTMLInputElement).value));
          finishControl(control, v);
        }}
        onKeyUp={(e) => {
          if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) {
            const v = fix(Number((e.target as HTMLInputElement).value));
            finishControl(control, v);
          }
        }}
      />
    </div>
  );
};

const ToggleControl: React.FC<{ control: ControlDef }> = ({ control }) => {
  const checked = Boolean(getObj(control)?.[control.key]);
  const handleToggle = () => {
    const next = !checked;
    commitControl(control, next);
    finishControl(control, next);
  };

  return (
    <div className="row inl">
      <div className="lbl">{control.label}</div>
      <button
        type="button"
        className="tog"
        role="switch"
        aria-checked={checked}
        aria-label={control.label}
        onClick={handleToggle}
      />
    </div>
  );
};

const OptionsControl: React.FC<{ control: ControlDef }> = ({ control }) => {
  const ents = Object.entries(control.opts || {});
  const vals = ents.map((e) => e[1]);
  const curVal = getObj(control)?.[control.key];
  const idx = Math.max(
    0,
    vals.findIndex((v) => v === curVal)
  );
  const useSeg = ents.length <= 4 && ents.reduce((t, e) => t + e[0].length, 0) <= 30;

  const pick = (i: number) => {
    const v = vals[i];
    commitControl(control, v);
    finishControl(control, v);
  };

  return (
    <div className="row">
      <div className="lbl">{control.label}</div>
      {useSeg ? (
        <div className="seg full" role="group" aria-label={control.label}>
          {ents.map(([lbl], i) => (
            <button
              key={lbl}
              type="button"
              title={lbl}
              className={i === idx ? 'on' : ''}
              onClick={() => pick(i)}
            >
              {lbl}
            </button>
          ))}
        </div>
      ) : (
        <div className="sel-wrap">
          <select
            aria-label={control.label}
            value={idx}
            onChange={(e) => pick(Number(e.target.value))}
          >
            {ents.map(([lbl], i) => (
              <option key={lbl} value={i}>
                {lbl}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
};

const ColorControl: React.FC<{ control: ControlDef }> = ({ control }) => {
  const raw = String(getObj(control)?.[control.key] ?? '#ffffff');
  const val = raw.startsWith('#') ? raw : `#${raw}`;

  return (
    <div className="row inl">
      <div className="lbl">{control.label}</div>
      <div className="sw">
        <span className="hex">{val.replace('#', '')}</span>
        <label style={{ background: val }}>
          <input
            type="color"
            aria-label={control.label}
            value={val}
            onChange={(e) => {
              commitControl(control, e.target.value);
            }}
            onBlur={(e) => {
              finishControl(control, e.target.value);
            }}
          />
        </label>
      </div>
    </div>
  );
};

const TextControl: React.FC<{ control: ControlDef }> = ({ control }) => {
  const val = String(getObj(control)?.[control.key] ?? '');
  return (
    <div className="row">
      <div className="lbl">{control.label}</div>
      <input
        type="text"
        aria-label={control.label}
        value={val}
        style={{
          background: 'var(--panel)',
          border: '1px solid var(--line2)',
          borderRadius: 7,
          padding: '6px 10px',
          width: '100%',
        }}
        onChange={(e) => commitControl(control, e.target.value)}
        onBlur={(e) => finishControl(control, e.target.value)}
        onKeyDown={(e) => e.stopPropagation()}
      />
    </div>
  );
};

const BudgetInfoControl: React.FC<{ control: ControlDef }> = ({ control }) => {
  const t = partsTotal(current);
  let tot = 0;
  for (const k in t) tot += t[k];
  const rows = BUDGET_KEYS.filter(([k]) => t[k]);

  return (
    <div className="row">
      <div className="bud" data-info={control.key}>
        {rows.map(([k, label]) => (
          <div key={k}>
            <span>{label}</span>
            <b>{Math.round(t[k]).toLocaleString()} tris</b>
          </div>
        ))}
        <div style={{ borderTop: '1px solid var(--line)', paddingTop: 5 }}>
          <span>Total (this LOD)</span>
          <b>{Math.round(tot).toLocaleString()} tris</b>
        </div>
      </div>
    </div>
  );
};

const POLY_PRESETS: ['full' | 'mid' | 'low' | 'ultra', string][] = [
  ['full', 'Full'],
  ['mid', 'Mid'],
  ['low', 'Low'],
  ['ultra', 'Ultra'],
];

const PolyPresetsControl: React.FC<{ control: ControlDef }> = ({ control }) => {
  const t = partsTotal(current);
  let tot = 0;
  for (const k in t) tot += t[k];
  const d = P.polyDetail ?? 1;
  const activeKey =
    d >= 0.95 && P.nMode === 'default'
      ? 'full'
      : Math.abs(d - 0.55) < 0.03 && P.nMode === 'default'
        ? 'mid'
        : Math.abs(d - 0.25) < 0.03 && P.nMode === 'hard'
          ? 'low'
          : d <= 0.12 && P.nMode === 'hard'
            ? 'ultra'
            : '';

  return (
    <div className="row">
      <div className="lbl">
        <span>{control.label}</span>
        <span className="val" style={{ cursor: 'default', fontFamily: 'var(--mono)' }}>
          {Math.round(tot).toLocaleString()} tris
        </span>
      </div>
      <div className="seg full" role="group" aria-label={control.label}>
        {POLY_PRESETS.map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            data-poly-preset={k}
            className={activeKey === k ? 'on' : ''}
            onClick={() => applyPolyPreset(k)}
          >
            {lbl}
          </button>
        ))}
      </div>
    </div>
  );
};

export const ControlRow: React.FC<ControlRowProps> = ({ control }) => {
  if (control.show && !control.show()) return null;

  switch (control.t) {
    case 's':
      return <SliderControl control={control as ControlDef} />;
    case 'b':
      return <ToggleControl control={control as ControlDef} />;
    case 'o':
      return <OptionsControl control={control as ControlDef} />;
    case 'c':
      return <ColorControl control={control as ControlDef} />;
    case 'a':
      return (
        <div className="row">
          <button
            type="button"
            className={`abtn${control.accent ? ' accent' : ''}`}
            onClick={() => control.fn?.()}
          >
            {control.label}
          </button>
        </div>
      );
    case 't':
      return <TextControl control={control as ControlDef} />;
    case 'i':
      return control.key === 'polyPresets' ? (
        <PolyPresetsControl control={control as ControlDef} />
      ) : (
        <BudgetInfoControl control={control as ControlDef} />
      );
    case 'k':
      return <CurveEditor control={control as ControlDef} />;
    default:
      return null;
  }
};

export default ControlRow;
