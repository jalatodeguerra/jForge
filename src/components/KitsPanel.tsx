import React, { useState } from 'react';
import { kitList, kitMakes, loadKitFiles, removePlantKit, setKitRole, type KitMakeId } from '../engine/forgeEngine';
import { KIT_ROLES, roleOf, type KitRole } from '../engine/plantKit';
import { useForgeStore } from '../store/useForgeStore';

/** Opens the file dialog for kit GLBs. */
export function pickKitFiles(done: (files: File[]) => void) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.glb,model/gltf-binary';
  inp.multiple = true;
  inp.onchange = () => {
    if (inp.files?.length) done([...inp.files]);
  };
  inp.click();
}

/** The loaded kits, in the sidebar and on the project page: load, make an asset from one, remove. */
export const KitsPanel: React.FC<{ variant: 'sidebar' | 'page' }> = ({ variant }) => {
  useForgeStore((s) => s.version);
  const openKitAssetInStudio = useForgeStore((s) => s.openKitAssetInStudio);
  const [armed, setArmed] = useState('');
  const [fresh, setFresh] = useState<string[]>([]);
  const [over, setOver] = useState(false);
  const kits = kitList();
  const page = variant === 'page';

  const load = async (files: File[]) => setFresh(await loadKitFiles(files));
  const make = (kitId: string, id: KitMakeId) => {
    setFresh([]);
    openKitAssetInStudio(kitId, id);
  };
  const hasFiles = (e: React.DragEvent) => Boolean(e.dataTransfer?.types?.includes('Files'));

  const addButton = (
    <button type="button" className={page ? 'btn sm' : 'lib-add-btn'} onClick={() => pickKitFiles(load)}>
      + Load kit
    </button>
  );

  return (
    <section
      className={`${page ? 'group-section' : 'lib-sec'} kits-sec${over ? ' drop-over' : ''}`}
      aria-label="Kits"
      onDragOver={(e) => {
        if (!hasFiles(e)) return;
        // Kept from the window's image drop handler
        e.preventDefault();
        e.stopPropagation();
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        e.stopPropagation();
        setOver(false);
        void load([...e.dataTransfer.files]);
      }}
    >
      {page ? (
        <div className="gs-hdr">
          <div className="gs-title">
            <span>Kits</span>
            <span className="gs-count">{kits.length}</span>
          </div>
          <div className="gs-actions">{addButton}</div>
        </div>
      ) : (
        <div className="sechd">
          <span>Kits ({kits.length})</span>
          {addButton}
        </div>
      )}

      {kits.length === 0 ? (
        <div className="empty">Load your own low poly models (.glb) to make trees, bushes, grass, water plants and rocks from them.</div>
      ) : (
        <div className={page ? 'kit-list page' : 'kit-list'}>
          {kits.map((kit) => {
            const makes = kitMakes(kit);
            return (
              <div key={kit.id} className={`kit-card${fresh.includes(kit.id) ? ' fresh' : ''}`} data-kit={kit.name}>
                <div className="kit-head">
                  <span className="kit-name" title={kit.name}>
                    {kit.name}
                  </span>
                  <button
                    type="button"
                    className={`kit-remove${armed === kit.id ? ' armed' : ''}`}
                    aria-label={`Remove kit ${kit.name}`}
                    onBlur={() => setArmed('')}
                    onClick={(e) => {
                      // Asks once more before the kit leaves the library
                      if (armed !== kit.id) {
                        e.currentTarget.focus();
                        setArmed(kit.id);
                        return;
                      }
                      setArmed('');
                      void removePlantKit(kit.id);
                    }}
                  >
                    {armed === kit.id ? 'Click again to remove' : 'Remove'}
                  </button>
                </div>
                {makes.length > 0 ? (
                  <div className="kit-makes" role="group" aria-label={`Make from ${kit.name}`}>
                    <span className="kit-makes-lbl">Make</span>
                    {makes.map((m) => (
                      <button key={m.id} type="button" className="kit-make" onClick={() => make(kit.id, m.id)}>
                        {m.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="kit-hint">No piece it can use. Set roles under Pieces.</div>
                )}
                <details className="kit-pieces">
                  <summary>Pieces ({kit.pieces.length})</summary>
                  {kit.pieces.map((p) => (
                    <label key={p.name} className="kit-piece">
                      <span title={`${p.name}, ${p.tris} triangles`}>{p.name}</span>
                      <select value={roleOf(kit, p)} onChange={(e) => setKitRole(kit.id, p.name, e.target.value as KitRole)}>
                        {Object.entries(KIT_ROLES).map(([label, value]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </details>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
