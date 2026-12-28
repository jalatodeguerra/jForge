import * as THREE from 'three';
import {
  alignEulerToVector,
  composeEulers,
  constField,
  defaultFieldContext,
  fbm3D,
  hashFloat1,
  mulberry32,
  noise3D,
  toBoolField,
  toFloatField,
  toVec3Field,
} from './fields';
import {
  cloneGeoCurves,
  cloneGeoMesh,
  cloneGeoPoints,
  cloneGeoSet,
  emptyGeoSet,
  type FieldContext,
  type GeoCurves,
  type GeoCurveSpline,
  type GeoField,
  type GeoInstanceItem,
  type GeoMaterialSpec,
  type GeoMesh,
  type GeoPoints,
  type GeoSet,
  type Vec3,
} from './types';

export const MAX_DISTRIBUTE_POINTS = 12_000;
export const MAX_INSTANCES = 8_000;
export const MAX_SUBDIVIDE_VERTS = 120_000;
export const MAX_REALIZED_TRIS = 250_000;

let _matSeq = 1;
/** One spec per plant kit material (see materialSpecFromThree). */
const kitSpecs = new WeakMap<THREE.Material, GeoMaterialSpec>();

export function defaultMaterial(name = 'Default', color = '#9aa3ad', opts: Partial<GeoMaterialSpec> = {}): GeoMaterialSpec {
  return {
    id: opts.id || `mat_${name}_${color}_${opts.roughness ?? 0.78}_${opts.metalness ?? 0}_${opts.flatShading ? 'f' : 's'}_${opts.emissive || ''}_${opts.emissiveIntensity ?? 0}`,
    name,
    color,
    roughness: opts.roughness ?? 0.78,
    metalness: opts.metalness ?? 0,
    emissive: opts.emissive,
    emissiveIntensity: opts.emissiveIntensity,
    doubleSide: opts.doubleSide ?? false,
    alphaTest: opts.alphaTest,
    vertexColors: opts.vertexColors ?? false,
    flatShading: opts.flatShading ?? false,
    threeMaterial: opts.threeMaterial,
    textureId: opts.textureId,
  };
}

function makeThreeMaterial(spec: GeoMaterialSpec): THREE.Material {
  if (spec.threeMaterial) {
    const c = spec.threeMaterial.clone();
    c.userData = { ...(c.userData || {}), own: true };
    if (spec.overrideThreeProps) {
      const std = c as THREE.MeshStandardMaterial;
      if ('color' in std && std.color && spec.color) {
        std.color.set(spec.color);
      }
      if ('roughness' in std && Number.isFinite(spec.roughness)) {
        std.roughness = spec.roughness;
      }
      if ('metalness' in std && Number.isFinite(spec.metalness)) {
        std.metalness = spec.metalness;
      }
      if ('emissive' in std && std.emissive) {
        if (spec.emissive && (spec.emissiveIntensity ?? 0) > 0) {
          std.emissive.set(spec.emissive);
          std.emissiveIntensity = spec.emissiveIntensity ?? 1;
        } else {
          std.emissive.set('#000000');
          std.emissiveIntensity = 0;
        }
      }
      c.side = spec.doubleSide ? THREE.DoubleSide : THREE.FrontSide;
      if (spec.flatShading !== undefined && 'flatShading' in std) {
        std.flatShading = spec.flatShading;
      }
      c.needsUpdate = true;
    } else if (spec.flatShading !== undefined && 'flatShading' in c) {
      (c as THREE.MeshStandardMaterial).flatShading = spec.flatShading;
      c.needsUpdate = true;
    }
    if (spec.vertexColors && 'vertexColors' in c) {
      (c as THREE.MeshStandardMaterial).vertexColors = true;
      if ('color' in c && (c as THREE.MeshStandardMaterial).color) {
        (c as THREE.MeshStandardMaterial).color.set(spec.color || '#ffffff');
      }
      c.needsUpdate = true;
    }
    return c;
  }
  const m = new THREE.MeshStandardMaterial({
    name: spec.name,
    color: new THREE.Color(spec.color || '#9aa3ad'),
    roughness: spec.roughness ?? 0.78,
    metalness: spec.metalness ?? 0,
    side: spec.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    vertexColors: Boolean(spec.vertexColors),
    flatShading: Boolean(spec.flatShading),
  });
  if (spec.emissive && (spec.emissiveIntensity ?? 0) > 0) {
    m.emissive = new THREE.Color(spec.emissive);
    m.emissiveIntensity = spec.emissiveIntensity ?? 1;
  }
  if (spec.alphaTest && spec.alphaTest > 0) {
    m.alphaTest = spec.alphaTest;
  }
  m.userData = { own: true };
  return m;
}

export function computeMeshNormals(m: GeoMesh): Float32Array {
  const vc = m.positions.length / 3;
  const normals = new Float32Array(vc * 3);
  const pos = m.positions;
  const idx = m.indices;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3;
    const b = idx[i + 1] * 3;
    const c = idx[i + 2] * 3;
    if (a + 2 >= pos.length || b + 2 >= pos.length || c + 2 >= pos.length) continue;
    const abx = pos[b] - pos[a];
    const aby = pos[b + 1] - pos[a + 1];
    const abz = pos[b + 2] - pos[a + 2];
    const acx = pos[c] - pos[a];
    const acy = pos[c + 1] - pos[a + 1];
    const acz = pos[c + 2] - pos[a + 2];
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    normals[a] += nx;
    normals[a + 1] += ny;
    normals[a + 2] += nz;
    normals[b] += nx;
    normals[b + 1] += ny;
    normals[b + 2] += nz;
    normals[c] += nx;
    normals[c + 1] += ny;
    normals[c + 2] += nz;
  }
  for (let i = 0; i < vc; i++) {
    const o = i * 3;
    const len = Math.hypot(normals[o], normals[o + 1], normals[o + 2]);
    if (len > 1e-8) {
      normals[o] /= len;
      normals[o + 1] /= len;
      normals[o + 2] /= len;
    } else {
      normals[o] = 0;
      normals[o + 1] = 1;
      normals[o + 2] = 0;
    }
  }
  m.normals = normals;
  return normals;
}

function materialSpecFromThree(mat: THREE.Material | undefined, hasVertexColor: boolean): GeoMaterialSpec {
  if (!mat) {
    return defaultMaterial('Material', '#9aa3ad', { vertexColors: hasVertexColor });
  }
  // Every part of a plant kit shares one material: keep it one, so exports hold a single copy
  const shared = mat.name === 'PlantKit' ? kitSpecs.get(mat) : undefined;
  if (shared && (shared.threeMaterial as THREE.MeshStandardMaterial).map === (mat as THREE.MeshStandardMaterial).map) return shared;
  const cloned = mat.clone();
  cloned.userData = { ...(cloned.userData || {}), own: true };
  const std = mat as THREE.MeshStandardMaterial;
  const color = std.color && typeof std.color.getHexString === 'function' ? `#${std.color.getHexString()}` : '#ffffff';
  const emissive = std.emissive && typeof std.emissive.getHexString === 'function' ? `#${std.emissive.getHexString()}` : undefined;
  const spec: GeoMaterialSpec = {
    id: `three_${_matSeq++}_${mat.uuid}`,
    name: mat.name || 'ThreeMaterial',
    color,
    roughness: Number.isFinite(std.roughness) ? std.roughness : 0.8,
    metalness: Number.isFinite(std.metalness) ? std.metalness : 0,
    emissive,
    emissiveIntensity: Number.isFinite(std.emissiveIntensity) ? std.emissiveIntensity : 0,
    doubleSide: mat.side === THREE.DoubleSide,
    alphaTest: mat.alphaTest || undefined,
    vertexColors: Boolean(mat.vertexColors || hasVertexColor),
    flatShading: Boolean((std as any).flatShading),
    threeMaterial: cloned,
  };
  if (mat.name === 'PlantKit') kitSpecs.set(mat, spec);
  return spec;
}

export function bufferGeoToGeoMesh(
  geo: THREE.BufferGeometry,
  material: GeoMaterialSpec,
  worldMatrix?: THREE.Matrix4,
  partName?: string
): GeoMesh {
  const posAttr = geo.getAttribute('position');
  if (!posAttr || posAttr.count === 0) {
    return {
      positions: new Float32Array(0),
      indices: new Uint32Array(0),
      material,
      attributes: {},
      partName,
    };
  }
  const vc = posAttr.count;
  const positions = new Float32Array(vc * 3);
  const v = new THREE.Vector3();
  const nMat = worldMatrix ? new THREE.Matrix3().getNormalMatrix(worldMatrix) : null;

  for (let i = 0; i < vc; i++) {
    v.fromBufferAttribute(posAttr, i);
    if (worldMatrix) v.applyMatrix4(worldMatrix);
    positions[i * 3] = Number.isFinite(v.x) ? v.x : 0;
    positions[i * 3 + 1] = Number.isFinite(v.y) ? v.y : 0;
    positions[i * 3 + 2] = Number.isFinite(v.z) ? v.z : 0;
  }

  let normals: Float32Array | undefined;
  const normAttr = geo.getAttribute('normal');
  if (normAttr && normAttr.count === vc) {
    normals = new Float32Array(vc * 3);
    for (let i = 0; i < vc; i++) {
      v.fromBufferAttribute(normAttr, i);
      if (nMat) v.applyMatrix3(nMat).normalize();
      const len = v.length();
      if (len > 1e-6 && Number.isFinite(len)) {
        normals[i * 3] = v.x / len;
        normals[i * 3 + 1] = v.y / len;
        normals[i * 3 + 2] = v.z / len;
      } else {
        normals[i * 3 + 1] = 1;
      }
    }
  }

  let uvs: Float32Array | undefined;
  const uvAttr = geo.getAttribute('uv');
  if (uvAttr && uvAttr.count === vc) {
    uvs = new Float32Array(vc * 2);
    for (let i = 0; i < vc; i++) {
      uvs[i * 2] = uvAttr.getX(i);
      uvs[i * 2 + 1] = uvAttr.getY(i);
    }
  }

  let colors: Float32Array | undefined;
  const colAttr = geo.getAttribute('color');
  if (colAttr && colAttr.count === vc) {
    colors = new Float32Array(vc * 3);
    for (let i = 0; i < vc; i++) {
      colors[i * 3] = colAttr.getX(i);
      colors[i * 3 + 1] = colAttr.getY(i);
      colors[i * 3 + 2] = colAttr.getZ(i);
    }
  }

  const idxAttr = geo.getIndex();
  let indices: Uint32Array;
  if (idxAttr && idxAttr.count > 0) {
    indices = new Uint32Array(idxAttr.count);
    for (let i = 0; i < idxAttr.count; i++) indices[i] = idxAttr.getX(i);
  } else {
    indices = new Uint32Array(vc);
    for (let i = 0; i < vc; i++) indices[i] = i;
  }

  const mesh: GeoMesh = {
    positions,
    normals,
    uvs,
    colors,
    indices,
    material,
    flatShading: material.flatShading,
    attributes: {},
    partName,
  };
  if (!mesh.normals) computeMeshNormals(mesh);
  return mesh;
}

export function threeObjectToGeoSet(obj: THREE.Object3D): GeoSet {
  const out = emptyGeoSet();
  obj.updateMatrixWorld(true);
  obj.traverse((child: any) => {
    if (!child.isMesh || !child.geometry?.attributes?.position) return;
    const geo = child.geometry as THREE.BufferGeometry;
    const hasVC = Boolean(geo.attributes.color);
    const partName = child.name || undefined;

    if (Array.isArray(child.material) && geo.groups && geo.groups.length > 0) {
      const fullIdx = geo.index
        ? Array.from(geo.index.array)
        : Array.from({ length: geo.attributes.position.count }, (_, i) => i);
      const specCache = new Map<number, GeoMaterialSpec>();
      for (const grp of geo.groups) {
        const mi = grp.materialIndex ?? 0;
        const rawMat = child.material[mi] || child.material[0];
        let spec = specCache.get(mi);
        if (!spec) {
          spec = materialSpecFromThree(rawMat, hasVC);
          specCache.set(mi, spec);
        }
        const subIdx = fullIdx.slice(grp.start, grp.start + grp.count);
        if (subIdx.length < 3) continue;
        // Remap referenced vertices to keep submesh compact
        const map = new Map<number, number>();
        const newIdx = new Uint32Array(subIdx.length);
        const origVerts: number[] = [];
        for (let i = 0; i < subIdx.length; i++) {
          const old = subIdx[i];
          let ni = map.get(old);
          if (ni === undefined) {
            ni = origVerts.length;
            map.set(old, ni);
            origVerts.push(old);
          }
          newIdx[i] = ni;
        }
        const sub = new THREE.BufferGeometry();
        const pos = geo.getAttribute('position');
        const np = new Float32Array(origVerts.length * 3);
        for (let i = 0; i < origVerts.length; i++) {
          const k = origVerts[i];
          np[i * 3] = pos.getX(k);
          np[i * 3 + 1] = pos.getY(k);
          np[i * 3 + 2] = pos.getZ(k);
        }
        sub.setAttribute('position', new THREE.BufferAttribute(np, 3));
        const nrm = geo.getAttribute('normal');
        if (nrm) {
          const nn = new Float32Array(origVerts.length * 3);
          for (let i = 0; i < origVerts.length; i++) {
            const k = origVerts[i];
            nn[i * 3] = nrm.getX(k);
            nn[i * 3 + 1] = nrm.getY(k);
            nn[i * 3 + 2] = nrm.getZ(k);
          }
          sub.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
        }
        const uv = geo.getAttribute('uv');
        if (uv) {
          const nu = new Float32Array(origVerts.length * 2);
          for (let i = 0; i < origVerts.length; i++) {
            const k = origVerts[i];
            nu[i * 2] = uv.getX(k);
            nu[i * 2 + 1] = uv.getY(k);
          }
          sub.setAttribute('uv', new THREE.BufferAttribute(nu, 2));
        }
        const col = geo.getAttribute('color');
        if (col) {
          const nc = new Float32Array(origVerts.length * 3);
          for (let i = 0; i < origVerts.length; i++) {
            const k = origVerts[i];
            nc[i * 3] = col.getX(k);
            nc[i * 3 + 1] = col.getY(k);
            nc[i * 3 + 2] = col.getZ(k);
          }
          sub.setAttribute('color', new THREE.BufferAttribute(nc, 3));
        }
        sub.setIndex(new THREE.BufferAttribute(newIdx, 1));
        out.meshes.push(bufferGeoToGeoMesh(sub, spec, child.matrixWorld, partName));
        sub.dispose();
      }
    } else {
      const mat = Array.isArray(child.material) ? child.material[0] : child.material;
      const spec = materialSpecFromThree(mat, hasVC);
      out.meshes.push(bufferGeoToGeoMesh(geo, spec, child.matrixWorld, partName));
    }
  });
  return out;
}

function geoMeshToThreeMesh(m: GeoMesh, matCache: Map<string, THREE.Material>): THREE.Mesh {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m.positions), 3));
  if (m.normals && m.normals.length === m.positions.length) {
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(m.normals), 3));
  }
  if (m.uvs && m.uvs.length === (m.positions.length / 3) * 2) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(m.uvs), 2));
  }
  if (m.colors && m.colors.length === m.positions.length) {
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(m.colors), 3));
  }
  if (m.indices.length > 0) {
    geo.setIndex(new THREE.BufferAttribute(new Uint32Array(m.indices), 1));
  }
  if (!m.normals || m.normals.length !== m.positions.length) {
    geo.computeVertexNormals();
  }

  // Wind attribute transfer for glTF / Godot export compatibility
  const ww = m.attributes['wind_weight'];
  const wf = m.attributes['wind_flutter'];
  const vc = m.positions.length / 3;
  if ((ww && ww.length === vc) || (wf && wf.length === vc)) {
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vc * 2), 2));
    if (!geo.attributes.uv1) geo.setAttribute('uv1', geo.attributes.uv.clone());
    const uv2 = new Float32Array(vc * 2);
    const uv3 = new Float32Array(vc * 2);
    for (let i = 0; i < vc; i++) {
      uv2[i * 2] = ww ? Math.max(0, Math.min(1, ww[i])) : 0;
      uv2[i * 2 + 1] = 0;
      uv3[i * 2] = uv2[i * 2];
      uv3[i * 2 + 1] = wf ? Math.max(0, Math.min(1, wf[i])) : 0;
    }
    geo.setAttribute('uv2', new THREE.BufferAttribute(uv2, 2));
    geo.setAttribute('uv3', new THREE.BufferAttribute(uv3, 2));
  }

  const matKey = `${m.material.id}|${m.flatShading ? 1 : 0}|${m.colors ? 1 : 0}|${m.material.threeMaterial?.uuid || ''}`;
  let threeMat = matCache.get(matKey);
  if (!threeMat) {
    const spec: GeoMaterialSpec = {
      ...m.material,
      flatShading: m.flatShading ?? m.material.flatShading,
      vertexColors: Boolean(m.colors || m.material.vertexColors),
    };
    threeMat = makeThreeMaterial(spec);
    matCache.set(matKey, threeMat);
  }
  const mesh = new THREE.Mesh(geo, threeMat);
  mesh.name = m.partName || m.material.name || 'GeoMesh';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function appendTransformedMesh(
  target: GeoMesh[],
  src: GeoMesh,
  mat4: THREE.Matrix4,
  normalMat: THREE.Matrix3,
  trisBudget: { count: number }
): boolean {
  const triCount = Math.floor(src.indices.length / 3);
  if (triCount <= 0) return true;
  if (trisBudget.count + triCount > MAX_REALIZED_TRIS) return false;
  trisBudget.count += triCount;

  const vc = src.positions.length / 3;
  const pos = new Float32Array(vc * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < vc; i++) {
    v.set(src.positions[i * 3], src.positions[i * 3 + 1], src.positions[i * 3 + 2]).applyMatrix4(mat4);
    pos[i * 3] = v.x;
    pos[i * 3 + 1] = v.y;
    pos[i * 3 + 2] = v.z;
  }
  let normals: Float32Array | undefined;
  if (src.normals && src.normals.length === src.positions.length) {
    normals = new Float32Array(vc * 3);
    for (let i = 0; i < vc; i++) {
      v.set(src.normals[i * 3], src.normals[i * 3 + 1], src.normals[i * 3 + 2]).applyMatrix3(normalMat).normalize();
      normals[i * 3] = Number.isFinite(v.x) ? v.x : 0;
      normals[i * 3 + 1] = Number.isFinite(v.y) ? v.y : 1;
      normals[i * 3 + 2] = Number.isFinite(v.z) ? v.z : 0;
    }
  }
  const copyAttrs: Record<string, Float32Array> = {};
  for (const k of Object.keys(src.attributes)) copyAttrs[k] = new Float32Array(src.attributes[k]);
  target.push({
    positions: pos,
    normals,
    uvs: src.uvs ? new Float32Array(src.uvs) : undefined,
    colors: src.colors ? new Float32Array(src.colors) : undefined,
    indices: new Uint32Array(src.indices),
    material: src.material,
    flatShading: src.flatShading,
    attributes: copyAttrs,
    partName: src.partName,
  });
  return true;
}

function mergeSameMaterialMeshes(meshes: GeoMesh[]): GeoMesh[] {
  const buckets = new Map<string, GeoMesh[]>();
  for (const m of meshes) {
    if (m.positions.length === 0 || m.indices.length === 0) continue;
    // A plant kit trunk shares the leaves' material but keeps its own mesh: it sways as wood
    const key = `${m.partName === 'KitTrunk' || m.partName === 'ClimberStems' ? 'wood|' : ''}${m.material.id}|${m.flatShading ? 1 : 0}|${m.uvs ? 1 : 0}|${m.colors ? 1 : 0}|${m.attributes.wind_weight ? 1 : 0}|${m.material.threeMaterial?.uuid || ''}`;
    let list = buckets.get(key);
    if (!list) {
      list = [];
      buckets.set(key, list);
    }
    list.push(m);
  }
  const merged: GeoMesh[] = [];
  for (const list of buckets.values()) {
    if (list.length === 1) {
      merged.push(list[0]);
      continue;
    }
    let totalVerts = 0;
    let totalIdx = 0;
    for (const m of list) {
      totalVerts += m.positions.length / 3;
      totalIdx += m.indices.length;
    }
    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const hasUV = Boolean(list[0].uvs);
    const hasCol = Boolean(list[0].colors);
    const hasWW = Boolean(list[0].attributes.wind_weight);
    const hasWF = Boolean(list[0].attributes.wind_flutter);
    const uvs = hasUV ? new Float32Array(totalVerts * 2) : undefined;
    const colors = hasCol ? new Float32Array(totalVerts * 3) : undefined;
    const ww = hasWW ? new Float32Array(totalVerts) : undefined;
    const wf = hasWF ? new Float32Array(totalVerts) : undefined;
    const indices = new Uint32Array(totalIdx);

    let vOff = 0;
    let iOff = 0;
    for (const m of list) {
      const vc = m.positions.length / 3;
      positions.set(m.positions, vOff * 3);
      if (m.normals) normals.set(m.normals, vOff * 3);
      if (uvs && m.uvs) uvs.set(m.uvs, vOff * 2);
      if (colors && m.colors) colors.set(m.colors, vOff * 3);
      if (ww && m.attributes.wind_weight) ww.set(m.attributes.wind_weight, vOff);
      if (wf && m.attributes.wind_flutter) wf.set(m.attributes.wind_flutter, vOff);
      for (let i = 0; i < m.indices.length; i++) {
        indices[iOff + i] = m.indices[i] + vOff;
      }
      vOff += vc;
      iOff += m.indices.length;
    }
    const attributes: Record<string, Float32Array> = {};
    if (ww) attributes.wind_weight = ww;
    if (wf) attributes.wind_flutter = wf;
    merged.push({
      positions,
      normals,
      uvs,
      colors,
      indices,
      material: list[0].material,
      flatShading: list[0].flatShading,
      attributes,
      partName: list[0].partName,
    });
  }
  return merged;
}

export function geoSetToThreeGroup(
  geo: GeoSet,
  opts: { includeDebugCurvesAndPoints?: boolean; gpuInstancing?: boolean } = {}
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'GeoNodesOutput';
  const matCache = new Map<string, THREE.Material>();

  if (opts.gpuInstancing) {
    const directMeshes = mergeSameMaterialMeshes(geo.meshes);
    for (const m of directMeshes) {
      if (m.positions.length === 0 || m.indices.length === 0) continue;
      group.add(geoMeshToThreeMesh(m, matCache));
    }

    const protoMap = new Map<GeoSet, THREE.Matrix4[]>();
    const e = new THREE.Euler();
    const q = new THREE.Quaternion();
    const tv = new THREE.Vector3();
    const sv = new THREE.Vector3();
    const identity = new THREE.Matrix4();

    const collect = (list: GeoInstanceItem[], parentMat: THREE.Matrix4, depth: number) => {
      if (depth > 8) return;
      for (const it of list) {
        e.set(it.rotation[0], it.rotation[1], it.rotation[2], 'XYZ');
        q.setFromEuler(e);
        tv.set(it.position[0], it.position[1], it.position[2]);
        sv.set(it.scale[0], it.scale[1], it.scale[2]);
        const local = new THREE.Matrix4().compose(tv, q, sv);
        local.premultiply(parentMat);
        if (it.geo.meshes.length > 0) {
          let arr = protoMap.get(it.geo);
          if (!arr) {
            arr = [];
            protoMap.set(it.geo, arr);
          }
          arr.push(local);
        }
        if (it.geo.instances.length > 0) {
          collect(it.geo.instances, local, depth + 1);
        }
      }
    };

    if (geo.instances.length > 0) {
      collect(geo.instances, identity, 0);
    }

    for (const [proto, matrices] of protoMap) {
      const compactMeshes = mergeSameMaterialMeshes(proto.meshes);
      for (const m of compactMeshes) {
        if (m.positions.length === 0 || m.indices.length === 0) continue;
        const tmpMesh = geoMeshToThreeMesh(m, matCache);
        const inst = new THREE.InstancedMesh(tmpMesh.geometry, tmpMesh.material, matrices.length);
        inst.name = tmpMesh.name || 'GeoInstancedMesh';
        inst.castShadow = true;
        inst.receiveShadow = true;
        for (let i = 0; i < matrices.length; i++) {
          inst.setMatrixAt(i, matrices[i]);
        }
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingBox();
        inst.computeBoundingSphere();
        group.add(inst);
      }
    }

    if (opts.includeDebugCurvesAndPoints) {
      if (geo.curves && geo.curves.splines.length > 0) {
        const verts: number[] = [];
        for (const s of geo.curves.splines) {
          const n = s.points.length / 3;
          for (let i = 0; i < n - 1; i++) {
            verts.push(
              s.points[i * 3], s.points[i * 3 + 1], s.points[i * 3 + 2],
              s.points[(i + 1) * 3], s.points[(i + 1) * 3 + 1], s.points[(i + 1) * 3 + 2]
            );
          }
          if (s.closed && n > 2) {
            verts.push(
              s.points[(n - 1) * 3], s.points[(n - 1) * 3 + 1], s.points[(n - 1) * 3 + 2],
              s.points[0], s.points[1], s.points[2]
            );
          }
        }
        if (verts.length > 0) {
          const lg = new THREE.BufferGeometry();
          lg.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
          const lm = new THREE.LineBasicMaterial({ color: 0x00d6a3 });
          lm.userData = { own: true };
          const lines = new THREE.LineSegments(lg, lm);
          lines.name = 'CurvesDebug';
          group.add(lines);
        }
      }
      if (geo.points && geo.points.positions.length > 0) {
        const pg = new THREE.BufferGeometry();
        pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(geo.points.positions), 3));
        const pm = new THREE.PointsMaterial({ color: 0xf59e42, size: 0.08, sizeAttenuation: true });
        pm.userData = { own: true };
        const pts = new THREE.Points(pg, pm);
        pts.name = 'PointsDebug';
        group.add(pts);
      }
    }

    return group;
  }

  const realized = realizeInstances(geo);
  const compactMeshes = mergeSameMaterialMeshes(realized.meshes);
  for (const m of compactMeshes) {
    if (m.positions.length === 0 || m.indices.length === 0) continue;
    group.add(geoMeshToThreeMesh(m, matCache));
  }

  if (opts.includeDebugCurvesAndPoints) {
    if (realized.curves && realized.curves.splines.length > 0) {
      const verts: number[] = [];
      for (const s of realized.curves.splines) {
        const n = s.points.length / 3;
        for (let i = 0; i < n - 1; i++) {
          verts.push(
            s.points[i * 3], s.points[i * 3 + 1], s.points[i * 3 + 2],
            s.points[(i + 1) * 3], s.points[(i + 1) * 3 + 1], s.points[(i + 1) * 3 + 2]
          );
        }
        if (s.closed && n > 2) {
          verts.push(
            s.points[(n - 1) * 3], s.points[(n - 1) * 3 + 1], s.points[(n - 1) * 3 + 2],
            s.points[0], s.points[1], s.points[2]
          );
        }
      }
      if (verts.length > 0) {
        const lg = new THREE.BufferGeometry();
        lg.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
        const lm = new THREE.LineBasicMaterial({ color: 0x00d6a3 });
        lm.userData = { own: true };
        const lines = new THREE.LineSegments(lg, lm);
        lines.name = 'CurvesDebug';
        group.add(lines);
      }
    }
    if (realized.points && realized.points.positions.length > 0) {
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(realized.points.positions), 3));
      const pm = new THREE.PointsMaterial({ color: 0xf59e42, size: 0.08, sizeAttenuation: true });
      pm.userData = { own: true };
      const pts = new THREE.Points(pg, pm);
      pts.name = 'PointsDebug';
      group.add(pts);
    }
  }

  return group;
}

/* --------------------------------------------------------------- Primitives */

export function makeGridMesh(sizeX = 4, sizeZ = 4, vertsX = 16, vertsZ = 16): GeoSet {
  const vx = Math.max(2, Math.min(200, Math.round(vertsX)));
  const vz = Math.max(2, Math.min(200, Math.round(vertsZ)));
  const positions = new Float32Array(vx * vz * 3);
  const normals = new Float32Array(vx * vz * 3);
  const uvs = new Float32Array(vx * vz * 2);
  let k = 0;
  let uk = 0;
  for (let z = 0; z < vz; z++) {
    const fz = z / (vz - 1);
    for (let x = 0; x < vx; x++) {
      const fx = x / (vx - 1);
      positions[k] = (fx - 0.5) * sizeX;
      positions[k + 1] = 0;
      positions[k + 2] = (fz - 0.5) * sizeZ;
      normals[k] = 0;
      normals[k + 1] = 1;
      normals[k + 2] = 0;
      k += 3;
      uvs[uk++] = fx;
      uvs[uk++] = fz;
    }
  }
  const indices = new Uint32Array((vx - 1) * (vz - 1) * 6);
  let ii = 0;
  for (let z = 0; z < vz - 1; z++) {
    for (let x = 0; x < vx - 1; x++) {
      const a = z * vx + x;
      const b = a + 1;
      const c = a + vx;
      const d = c + 1;
      indices[ii++] = a;
      indices[ii++] = c;
      indices[ii++] = b;
      indices[ii++] = b;
      indices[ii++] = c;
      indices[ii++] = d;
    }
  }
  return {
    ...emptyGeoSet(),
    meshes: [{
      positions,
      normals,
      uvs,
      indices,
      material: defaultMaterial('Grid', '#7a8a68'),
      attributes: {},
      partName: 'Grid',
    }],
  };
}

export function makeCubeMesh(sizeX = 1, sizeY = 1, sizeZ = 1, segs = 1): GeoSet {
  const s = Math.max(1, Math.min(24, Math.round(segs)));
  const g = new THREE.BoxGeometry(sizeX, sizeY, sizeZ, s, s, s);
  const mesh = bufferGeoToGeoMesh(g, defaultMaterial('Cube', '#9aa3ad'), undefined, 'Cube');
  g.dispose();
  return { ...emptyGeoSet(), meshes: [mesh] };
}

export function makeCylinderMesh(
  radiusTop = 0.5,
  radiusBottom = 0.5,
  height = 1.5,
  radialSegments = 16,
  heightSegments = 1
): GeoSet {
  const g = new THREE.CylinderGeometry(
    Math.max(0, radiusTop),
    Math.max(0, radiusBottom),
    Math.max(0.01, height),
    Math.max(3, Math.min(64, Math.round(radialSegments))),
    Math.max(1, Math.min(32, Math.round(heightSegments)))
  );
  const mesh = bufferGeoToGeoMesh(g, defaultMaterial('Cylinder', '#9aa3ad'), undefined, 'Cylinder');
  g.dispose();
  return { ...emptyGeoSet(), meshes: [mesh] };
}

export function makeConeMesh(radius = 0.5, height = 1.4, radialSegments = 8): GeoSet {
  const g = new THREE.ConeGeometry(
    Math.max(0.01, radius),
    Math.max(0.01, height),
    Math.max(3, Math.min(64, Math.round(radialSegments)))
  );
  g.translate(0, Math.max(0.01, height) / 2, 0);
  const mesh = bufferGeoToGeoMesh(g, defaultMaterial('Cone', '#9aa3ad'), undefined, 'Cone');
  g.dispose();
  return { ...emptyGeoSet(), meshes: [mesh] };
}

export function makeIcosphereMesh(radius = 0.75, subdivisions = 2): GeoSet {
  const g = new THREE.IcosahedronGeometry(Math.max(0.01, radius), Math.max(0, Math.min(4, Math.round(subdivisions))));
  const mesh = bufferGeoToGeoMesh(g, defaultMaterial('Icosphere', '#9aa3ad'), undefined, 'Icosphere');
  g.dispose();
  return { ...emptyGeoSet(), meshes: [mesh] };
}

export function makeCurveLine(start: Vec3 = [0, 0, 0], end: Vec3 = [0, 2, 0], count = 12): GeoSet {
  const n = Math.max(2, Math.min(512, Math.round(count)));
  const points = new Float32Array(n * 3);
  const radii = new Float32Array(n).fill(1);
  const tilts = new Float32Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    points[i * 3] = start[0] + (end[0] - start[0]) * t;
    points[i * 3 + 1] = start[1] + (end[1] - start[1]) * t;
    points[i * 3 + 2] = start[2] + (end[2] - start[2]) * t;
  }
  return {
    ...emptyGeoSet(),
    curves: { splines: [{ points, radii, tilts, closed: false }], attributes: {} },
  };
}

export function makeCurveBezier(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3, resolution = 24): GeoSet {
  const n = Math.max(2, Math.min(256, Math.round(resolution)));
  const points = new Float32Array(n * 3);
  const radii = new Float32Array(n).fill(1);
  const tilts = new Float32Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const u = 1 - t;
    const b0 = u * u * u;
    const b1 = 3 * u * u * t;
    const b2 = 3 * u * t * t;
    const b3 = t * t * t;
    points[i * 3] = b0 * p0[0] + b1 * p1[0] + b2 * p2[0] + b3 * p3[0];
    points[i * 3 + 1] = b0 * p0[1] + b1 * p1[1] + b2 * p2[1] + b3 * p3[1];
    points[i * 3 + 2] = b0 * p0[2] + b1 * p1[2] + b2 * p2[2] + b3 * p3[2];
  }
  return {
    ...emptyGeoSet(),
    curves: { splines: [{ points, radii, tilts, closed: false }], attributes: {} },
  };
}

export function makeCurveCircle(radius = 1, resolution = 24): GeoSet {
  const n = Math.max(3, Math.min(256, Math.round(resolution)));
  const points = new Float32Array(n * 3);
  const radii = new Float32Array(n).fill(1);
  const tilts = new Float32Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    points[i * 3] = Math.cos(a) * radius;
    points[i * 3 + 1] = 0;
    points[i * 3 + 2] = Math.sin(a) * radius;
  }
  return {
    ...emptyGeoSet(),
    curves: { splines: [{ points, radii, tilts, closed: true }], attributes: {} },
  };
}

export function makeCurveSpiral(
  rotations = 2,
  radiusStart = 0.5,
  radiusEnd = 0.15,
  height = 2,
  resolution = 48
): GeoSet {
  const n = Math.max(4, Math.min(512, Math.round(resolution)));
  const points = new Float32Array(n * 3);
  const radii = new Float32Array(n).fill(1);
  const tilts = new Float32Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const a = t * rotations * Math.PI * 2;
    const r = radiusStart + (radiusEnd - radiusStart) * t;
    points[i * 3] = Math.cos(a) * r;
    points[i * 3 + 1] = t * height;
    points[i * 3 + 2] = Math.sin(a) * r;
  }
  return {
    ...emptyGeoSet(),
    curves: { splines: [{ points, radii, tilts, closed: false }], attributes: {} },
  };
}

/* ----------------------------------------------------------- Mesh/Geo Ops */

export function joinGeoSets(sets: GeoSet[]): GeoSet {
  const out = emptyGeoSet();
  const splines: GeoCurveSpline[] = [];
  const ptParts: GeoPoints[] = [];
  const instances: GeoInstanceItem[] = [];

  for (const s of sets) {
    if (!s) continue;
    for (const m of s.meshes) out.meshes.push(m);
    if (s.curves && s.curves.splines.length > 0) splines.push(...s.curves.splines);
    if (s.points && s.points.positions.length > 0) ptParts.push(s.points);
    for (const it of s.instances) instances.push(it);
    if (!out.skeleton && s.skeleton) out.skeleton = s.skeleton;
  }

  if (splines.length > 0) {
    out.curves = { splines, attributes: {} };
  }
  if (ptParts.length > 0) {
    let total = 0;
    for (const p of ptParts) total += p.positions.length / 3;
    const positions = new Float32Array(total * 3);
    const normals = new Float32Array(total * 3);
    const rotations = new Float32Array(total * 3);
    const scales = new Float32Array(total * 3);
    const radii = new Float32Array(total);
    const ids = new Int32Array(total);
    let off = 0;
    for (const p of ptParts) {
      const c = p.positions.length / 3;
      positions.set(p.positions, off * 3);
      normals.set(p.normals, off * 3);
      rotations.set(p.rotations, off * 3);
      scales.set(p.scales, off * 3);
      radii.set(p.radii, off);
      ids.set(p.ids, off);
      off += c;
    }
    out.points = { positions, normals, rotations, scales, radii, ids, attributes: {} };
  }
  out.instances = instances;
  return out;
}

export function transformGeoSet(geo: GeoSet, translate: Vec3, rotateDeg: Vec3, scale: Vec3): GeoSet {
  const mat = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(
      (rotateDeg[0] * Math.PI) / 180,
      (rotateDeg[1] * Math.PI) / 180,
      (rotateDeg[2] * Math.PI) / 180,
      'XYZ'
    )
  );
  const t = new THREE.Vector3(translate[0], translate[1], translate[2]);
  const s = new THREE.Vector3(scale[0], scale[1], scale[2]);
  mat.compose(t, q, s);
  const nMat = new THREE.Matrix3().getNormalMatrix(mat);
  const v = new THREE.Vector3();
  const out = cloneGeoSet(geo);

  for (const m of out.meshes) {
    const vc = m.positions.length / 3;
    for (let i = 0; i < vc; i++) {
      v.set(m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]).applyMatrix4(mat);
      m.positions[i * 3] = v.x;
      m.positions[i * 3 + 1] = v.y;
      m.positions[i * 3 + 2] = v.z;
    }
    if (m.normals) {
      for (let i = 0; i < vc; i++) {
        v.set(m.normals[i * 3], m.normals[i * 3 + 1], m.normals[i * 3 + 2]).applyMatrix3(nMat).normalize();
        m.normals[i * 3] = Number.isFinite(v.x) ? v.x : 0;
        m.normals[i * 3 + 1] = Number.isFinite(v.y) ? v.y : 1;
        m.normals[i * 3 + 2] = Number.isFinite(v.z) ? v.z : 0;
      }
    }
  }

  if (out.curves) {
    for (const sp of out.curves.splines) {
      const n = sp.points.length / 3;
      for (let i = 0; i < n; i++) {
        v.set(sp.points[i * 3], sp.points[i * 3 + 1], sp.points[i * 3 + 2]).applyMatrix4(mat);
        sp.points[i * 3] = v.x;
        sp.points[i * 3 + 1] = v.y;
        sp.points[i * 3 + 2] = v.z;
      }
    }
  }

  if (out.points) {
    const n = out.points.positions.length / 3;
    const e = new THREE.Euler();
    const pq = new THREE.Quaternion();
    for (let i = 0; i < n; i++) {
      v.set(out.points.positions[i * 3], out.points.positions[i * 3 + 1], out.points.positions[i * 3 + 2]).applyMatrix4(mat);
      out.points.positions[i * 3] = v.x;
      out.points.positions[i * 3 + 1] = v.y;
      out.points.positions[i * 3 + 2] = v.z;
      v.set(out.points.normals[i * 3], out.points.normals[i * 3 + 1], out.points.normals[i * 3 + 2]).applyMatrix3(nMat).normalize();
      out.points.normals[i * 3] = v.x;
      out.points.normals[i * 3 + 1] = v.y;
      out.points.normals[i * 3 + 2] = v.z;
      e.set(out.points.rotations[i * 3], out.points.rotations[i * 3 + 1], out.points.rotations[i * 3 + 2], 'XYZ');
      pq.setFromEuler(e).premultiply(q);
      e.setFromQuaternion(pq, 'XYZ');
      out.points.rotations[i * 3] = e.x;
      out.points.rotations[i * 3 + 1] = e.y;
      out.points.rotations[i * 3 + 2] = e.z;
    }
  }

  const e = new THREE.Euler();
  const iq = new THREE.Quaternion();
  for (const it of out.instances) {
    v.set(it.position[0], it.position[1], it.position[2]).applyMatrix4(mat);
    it.position = [v.x, v.y, v.z];
    e.set(it.rotation[0], it.rotation[1], it.rotation[2], 'XYZ');
    iq.setFromEuler(e).premultiply(q);
    e.setFromQuaternion(iq, 'XYZ');
    it.rotation = [e.x, e.y, e.z];
    it.scale = [it.scale[0] * scale[0], it.scale[1] * scale[1], it.scale[2] * scale[2]];
  }
  return out;
}

export function setPositionGeoSet(
  geo: GeoSet,
  selectionVal: any,
  positionVal: any,
  offsetVal: any
): GeoSet {
  const out = cloneGeoSet(geo);
  const selF = selectionVal === undefined ? constField('bool', true) : toBoolField(selectionVal, true);
  const hasPos = positionVal !== undefined && positionVal !== null;
  const posF = hasPos ? toVec3Field(positionVal) : null;
  const offF = toVec3Field(offsetVal, [0, 0, 0]);

  for (const m of out.meshes) {
    const vc = m.positions.length / 3;
    const norms = m.normals || computeMeshNormals(m);
    for (let i = 0; i < vc; i++) {
      const p: Vec3 = [m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]];
      const n: Vec3 = [norms[i * 3], norms[i * 3 + 1], norms[i * 3 + 2]];
      const uv: [number, number] = m.uvs ? [m.uvs[i * 2], m.uvs[i * 2 + 1]] : [0, 0];
      const ctx: FieldContext = { index: i, count: vc, position: p, normal: n, uv, attributes: m.attributes };
      if (!selF.eval(ctx)) continue;
      const base = posF ? posF.eval(ctx) : p;
      const off = offF.eval(ctx);
      m.positions[i * 3] = base[0] + off[0];
      m.positions[i * 3 + 1] = base[1] + off[1];
      m.positions[i * 3 + 2] = base[2] + off[2];
    }
    computeMeshNormals(m);
  }

  if (out.curves) {
    let globalIdx = 0;
    const totalPts = out.curves.splines.reduce((s, sp) => s + sp.points.length / 3, 0);
    for (let si = 0; si < out.curves.splines.length; si++) {
      const sp = out.curves.splines[si];
      const n = sp.points.length / 3;
      const len = splineLengthOf(sp);
      for (let i = 0; i < n; i++, globalIdx++) {
        const p: Vec3 = [sp.points[i * 3], sp.points[i * 3 + 1], sp.points[i * 3 + 2]];
        const ctx: FieldContext = {
          index: globalIdx,
          count: Math.max(1, totalPts),
          position: p,
          normal: [0, 1, 0],
          uv: [n > 1 ? i / (n - 1) : 0, 0],
          splineFactor: n > 1 ? i / (n - 1) : 0,
          splineLength: len,
          splineIndex: si,
          attributes: out.curves.attributes,
        };
        if (!selF.eval(ctx)) continue;
        const base = posF ? posF.eval(ctx) : p;
        const off = offF.eval(ctx);
        sp.points[i * 3] = base[0] + off[0];
        sp.points[i * 3 + 1] = base[1] + off[1];
        sp.points[i * 3 + 2] = base[2] + off[2];
      }
    }
  }

  if (out.points) {
    const pts = out.points;
    const n = pts.positions.length / 3;
    for (let i = 0; i < n; i++) {
      const p: Vec3 = [pts.positions[i * 3], pts.positions[i * 3 + 1], pts.positions[i * 3 + 2]];
      const nm: Vec3 = [pts.normals[i * 3], pts.normals[i * 3 + 1], pts.normals[i * 3 + 2]];
      const ctx: FieldContext = {
        index: i,
        count: n,
        position: p,
        normal: nm,
        uv: [0, 0],
        id: pts.ids[i],
        attributes: pts.attributes,
      };
      if (!selF.eval(ctx)) continue;
      const base = posF ? posF.eval(ctx) : p;
      const off = offF.eval(ctx);
      pts.positions[i * 3] = base[0] + off[0];
      pts.positions[i * 3 + 1] = base[1] + off[1];
      pts.positions[i * 3 + 2] = base[2] + off[2];
    }
  }

  for (let i = 0; i < out.instances.length; i++) {
    const it = out.instances[i];
    const ctx: FieldContext = {
      index: i,
      count: out.instances.length,
      position: it.position,
      normal: [0, 1, 0],
      uv: [0, 0],
      instanceIndex: i,
      id: it.id,
    };
    if (!selF.eval(ctx)) continue;
    const base = posF ? posF.eval(ctx) : it.position;
    const off = offF.eval(ctx);
    it.position = [base[0] + off[0], base[1] + off[1], base[2] + off[2]];
  }
  return out;
}

export function subdivideGeoSet(geo: GeoSet, level = 1): GeoSet {
  const lv = Math.max(0, Math.min(4, Math.round(level)));
  if (lv === 0) return geo;
  const out = cloneGeoSet(geo);

  for (let mi = 0; mi < out.meshes.length; mi++) {
    let m = out.meshes[mi];
    for (let step = 0; step < lv; step++) {
      const vc = m.positions.length / 3;
      const tc = m.indices.length / 3;
      if (vc + tc * 1.5 > MAX_SUBDIVIDE_VERTS) break;

      const posArr = Array.from(m.positions);
      const uvArr = m.uvs ? Array.from(m.uvs) : null;
      const colArr = m.colors ? Array.from(m.colors) : null;
      const midCache = new Map<string, number>();

      const getMid = (a: number, b: number): number => {
        const key = a < b ? `${a}_${b}` : `${b}_${a}`;
        const existing = midCache.get(key);
        if (existing !== undefined) return existing;
        const ni = posArr.length / 3;
        posArr.push(
          (posArr[a * 3] + posArr[b * 3]) * 0.5,
          (posArr[a * 3 + 1] + posArr[b * 3 + 1]) * 0.5,
          (posArr[a * 3 + 2] + posArr[b * 3 + 2]) * 0.5
        );
        if (uvArr) {
          uvArr.push(
            (uvArr[a * 2] + uvArr[b * 2]) * 0.5,
            (uvArr[a * 2 + 1] + uvArr[b * 2 + 1]) * 0.5
          );
        }
        if (colArr) {
          colArr.push(
            (colArr[a * 3] + colArr[b * 3]) * 0.5,
            (colArr[a * 3 + 1] + colArr[b * 3 + 1]) * 0.5,
            (colArr[a * 3 + 2] + colArr[b * 3 + 2]) * 0.5
          );
        }
        midCache.set(key, ni);
        return ni;
      };

      const newIdx = new Uint32Array(tc * 12);
      let k = 0;
      for (let i = 0; i < m.indices.length; i += 3) {
        const a = m.indices[i];
        const b = m.indices[i + 1];
        const c = m.indices[i + 2];
        const ab = getMid(a, b);
        const bc = getMid(b, c);
        const ca = getMid(c, a);
        newIdx[k++] = a; newIdx[k++] = ab; newIdx[k++] = ca;
        newIdx[k++] = b; newIdx[k++] = bc; newIdx[k++] = ab;
        newIdx[k++] = c; newIdx[k++] = ca; newIdx[k++] = bc;
        newIdx[k++] = ab; newIdx[k++] = bc; newIdx[k++] = ca;
      }

      m = {
        ...m,
        positions: new Float32Array(posArr),
        uvs: uvArr ? new Float32Array(uvArr) : undefined,
        colors: colArr ? new Float32Array(colArr) : undefined,
        indices: newIdx,
        attributes: {},
      };
      computeMeshNormals(m);
    }
    out.meshes[mi] = m;
  }
  return out;
}

export function extrudeGeoSet(
  geo: GeoSet,
  selectionVal: any,
  offsetVal: any,
  offsetScale = 0.2,
  individual = true
): GeoSet {
  void individual;
  const out = cloneGeoSet(geo);
  const selF = selectionVal === undefined ? constField('bool', true) : toBoolField(selectionVal, true);
  const offF = offsetVal === undefined ? null : toVec3Field(offsetVal);

  for (let mi = 0; mi < out.meshes.length; mi++) {
    const m = out.meshes[mi];
    const tc = Math.floor(m.indices.length / 3);
    if (tc === 0) continue;
    const posOut: number[] = [];
    const uvOut: number[] = [];
    const colOut: number[] = [];
    const idxOut: number[] = [];
    const pushVert = (p: Vec3, uv: [number, number], col: Vec3 | null) => {
      const id = posOut.length / 3;
      posOut.push(p[0], p[1], p[2]);
      if (m.uvs) uvOut.push(uv[0], uv[1]);
      if (m.colors && col) colOut.push(col[0], col[1], col[2]);
      return id;
    };

    for (let t = 0; t < tc; t++) {
      const i0 = m.indices[t * 3];
      const i1 = m.indices[t * 3 + 1];
      const i2 = m.indices[t * 3 + 2];
      const p0: Vec3 = [m.positions[i0 * 3], m.positions[i0 * 3 + 1], m.positions[i0 * 3 + 2]];
      const p1: Vec3 = [m.positions[i1 * 3], m.positions[i1 * 3 + 1], m.positions[i1 * 3 + 2]];
      const p2: Vec3 = [m.positions[i2 * 3], m.positions[i2 * 3 + 1], m.positions[i2 * 3 + 2]];
      const uv0: [number, number] = m.uvs ? [m.uvs[i0 * 2], m.uvs[i0 * 2 + 1]] : [0, 0];
      const uv1: [number, number] = m.uvs ? [m.uvs[i1 * 2], m.uvs[i1 * 2 + 1]] : [1, 0];
      const uv2: [number, number] = m.uvs ? [m.uvs[i2 * 2], m.uvs[i2 * 2 + 1]] : [0, 1];
      const c0: Vec3 | null = m.colors ? [m.colors[i0 * 3], m.colors[i0 * 3 + 1], m.colors[i0 * 3 + 2]] : null;
      const c1: Vec3 | null = m.colors ? [m.colors[i1 * 3], m.colors[i1 * 3 + 1], m.colors[i1 * 3 + 2]] : null;
      const c2: Vec3 | null = m.colors ? [m.colors[i2 * 3], m.colors[i2 * 3 + 1], m.colors[i2 * 3 + 2]] : null;

      const e1x = p1[0] - p0[0], e1y = p1[1] - p0[1], e1z = p1[2] - p0[2];
      const e2x = p2[0] - p0[0], e2y = p2[1] - p0[1], e2z = p2[2] - p0[2];
      let nx = e1y * e2z - e1z * e2y;
      let ny = e1z * e2x - e1x * e2z;
      let nz = e1x * e2y - e1y * e2x;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;

      const cx = (p0[0] + p1[0] + p2[0]) / 3;
      const cy = (p0[1] + p1[1] + p2[1]) / 3;
      const cz = (p0[2] + p1[2] + p2[2]) / 3;
      const ctx: FieldContext = {
        index: t,
        count: tc,
        position: [cx, cy, cz],
        normal: [nx, ny, nz],
        uv: [(uv0[0] + uv1[0] + uv2[0]) / 3, (uv0[1] + uv1[1] + uv2[1]) / 3],
      };

      if (!selF.eval(ctx) || posOut.length / 3 > MAX_SUBDIVIDE_VERTS - 12) {
        const a = pushVert(p0, uv0, c0);
        const b = pushVert(p1, uv1, c1);
        const c = pushVert(p2, uv2, c2);
        idxOut.push(a, b, c);
        continue;
      }

      const d = offF ? offF.eval(ctx) : ([nx * offsetScale, ny * offsetScale, nz * offsetScale] as Vec3);
      const q0: Vec3 = [p0[0] + d[0], p0[1] + d[1], p0[2] + d[2]];
      const q1: Vec3 = [p1[0] + d[0], p1[1] + d[1], p1[2] + d[2]];
      const q2: Vec3 = [p2[0] + d[0], p2[1] + d[1], p2[2] + d[2]];

      const t0 = pushVert(q0, uv0, c0);
      const t1 = pushVert(q1, uv1, c1);
      const t2 = pushVert(q2, uv2, c2);
      idxOut.push(t0, t1, t2);

      // Side quads
      const edges: [[Vec3, [number, number], Vec3 | null], [Vec3, [number, number], Vec3 | null], [Vec3, [number, number], Vec3 | null], [Vec3, [number, number], Vec3 | null]][] = [
        [[p0, uv0, c0], [p1, uv1, c1], [q1, uv1, c1], [q0, uv0, c0]],
        [[p1, uv1, c1], [p2, uv2, c2], [q2, uv2, c2], [q1, uv1, c1]],
        [[p2, uv2, c2], [p0, uv0, c0], [q0, uv0, c0], [q2, uv2, c2]],
      ];
      for (const [A, B, C, D] of edges) {
        const a = pushVert(A[0], A[1], A[2]);
        const b = pushVert(B[0], B[1], B[2]);
        const c = pushVert(C[0], C[1], C[2]);
        const dv = pushVert(D[0], D[1], D[2]);
        idxOut.push(a, b, c, a, c, dv);
      }
    }

    const nm: GeoMesh = {
      positions: new Float32Array(posOut),
      uvs: m.uvs ? new Float32Array(uvOut) : undefined,
      colors: m.colors ? new Float32Array(colOut) : undefined,
      indices: new Uint32Array(idxOut),
      material: m.material,
      flatShading: m.flatShading,
      attributes: {},
      partName: m.partName,
    };
    computeMeshNormals(nm);
    out.meshes[mi] = nm;
  }
  return out;
}

export function deleteGeometry(
  geo: GeoSet,
  selectionVal: any,
  domain: 'face' | 'point' | 'instance' = 'face'
): GeoSet {
  const out = cloneGeoSet(geo);
  const selF = toBoolField(selectionVal, false);

  if (domain === 'instance') {
    out.instances = out.instances.filter((it, i) => {
      const ctx: FieldContext = {
        index: i,
        count: out.instances.length,
        position: it.position,
        normal: [0, 1, 0],
        uv: [0, 0],
        instanceIndex: i,
        id: it.id,
      };
      return !selF.eval(ctx);
    });
    return out;
  }

  if (domain === 'point' && out.points) {
    const p = out.points;
    const n = p.positions.length / 3;
    const keep: number[] = [];
    for (let i = 0; i < n; i++) {
      const ctx: FieldContext = {
        index: i,
        count: n,
        position: [p.positions[i * 3], p.positions[i * 3 + 1], p.positions[i * 3 + 2]],
        normal: [p.normals[i * 3], p.normals[i * 3 + 1], p.normals[i * 3 + 2]],
        uv: [0, 0],
        id: p.ids[i],
        attributes: p.attributes,
      };
      if (!selF.eval(ctx)) keep.push(i);
    }
    const k = keep.length;
    const positions = new Float32Array(k * 3);
    const normals = new Float32Array(k * 3);
    const rotations = new Float32Array(k * 3);
    const scales = new Float32Array(k * 3);
    const radii = new Float32Array(k);
    const ids = new Int32Array(k);
    for (let i = 0; i < k; i++) {
      const oi = keep[i];
      positions[i * 3] = p.positions[oi * 3];
      positions[i * 3 + 1] = p.positions[oi * 3 + 1];
      positions[i * 3 + 2] = p.positions[oi * 3 + 2];
      normals[i * 3] = p.normals[oi * 3];
      normals[i * 3 + 1] = p.normals[oi * 3 + 1];
      normals[i * 3 + 2] = p.normals[oi * 3 + 2];
      rotations[i * 3] = p.rotations[oi * 3];
      rotations[i * 3 + 1] = p.rotations[oi * 3 + 1];
      rotations[i * 3 + 2] = p.rotations[oi * 3 + 2];
      scales[i * 3] = p.scales[oi * 3];
      scales[i * 3 + 1] = p.scales[oi * 3 + 1];
      scales[i * 3 + 2] = p.scales[oi * 3 + 2];
      radii[i] = p.radii[oi];
      ids[i] = p.ids[oi];
    }
    out.points = { positions, normals, rotations, scales, radii, ids, attributes: {} };
    return out;
  }

  for (let mi = 0; mi < out.meshes.length; mi++) {
    const m = out.meshes[mi];
    const tc = Math.floor(m.indices.length / 3);
    const keptIdx: number[] = [];
    for (let t = 0; t < tc; t++) {
      const i0 = m.indices[t * 3];
      const i1 = m.indices[t * 3 + 1];
      const i2 = m.indices[t * 3 + 2];
      const cx = (m.positions[i0 * 3] + m.positions[i1 * 3] + m.positions[i2 * 3]) / 3;
      const cy = (m.positions[i0 * 3 + 1] + m.positions[i1 * 3 + 1] + m.positions[i2 * 3 + 1]) / 3;
      const cz = (m.positions[i0 * 3 + 2] + m.positions[i1 * 3 + 2] + m.positions[i2 * 3 + 2]) / 3;
      const nrm: Vec3 = m.normals
        ? [
            (m.normals[i0 * 3] + m.normals[i1 * 3] + m.normals[i2 * 3]) / 3,
            (m.normals[i0 * 3 + 1] + m.normals[i1 * 3 + 1] + m.normals[i2 * 3 + 1]) / 3,
            (m.normals[i0 * 3 + 2] + m.normals[i1 * 3 + 2] + m.normals[i2 * 3 + 2]) / 3,
          ]
        : [0, 1, 0];
      const ctx: FieldContext = {
        index: t,
        count: tc,
        position: [cx, cy, cz],
        normal: nrm,
        uv: [0, 0],
        attributes: m.attributes,
      };
      if (domain === 'point') {
        const d0 = selF.eval({ ...ctx, index: i0, position: [m.positions[i0 * 3], m.positions[i0 * 3 + 1], m.positions[i0 * 3 + 2]] });
        const d1 = selF.eval({ ...ctx, index: i1, position: [m.positions[i1 * 3], m.positions[i1 * 3 + 1], m.positions[i1 * 3 + 2]] });
        const d2 = selF.eval({ ...ctx, index: i2, position: [m.positions[i2 * 3], m.positions[i2 * 3 + 1], m.positions[i2 * 3 + 2]] });
        if (d0 || d1 || d2) continue;
      } else {
        if (selF.eval(ctx)) continue;
      }
      keptIdx.push(i0, i1, i2);
    }
    m.indices = new Uint32Array(keptIdx);
  }
  return out;
}

export function setShadeSmooth(geo: GeoSet, smooth: boolean): GeoSet {
  const out = cloneGeoSet(geo);
  const apply = (g: GeoSet) => {
    for (const m of g.meshes) {
      m.flatShading = !smooth;
      m.material = { ...m.material, flatShading: !smooth };
      computeMeshNormals(m);
    }
    g.instances = g.instances.map((it) => ({
      ...it,
      geo: setShadeSmooth(it.geo, smooth),
    }));
  };
  apply(out);
  return out;
}

function extractSubMeshByTris(src: GeoMesh, tris: number[], mat: GeoMaterialSpec): GeoMesh {
  const remap = new Map<number, number>();
  const pos: number[] = [];
  const norms: number[] | null = src.normals ? [] : null;
  const uvs: number[] | null = src.uvs ? [] : null;
  const cols: number[] | null = src.colors ? [] : null;
  const attrKeys = Object.keys(src.attributes || {});
  const attrOut: Record<string, number[]> = {};
  for (const k of attrKeys) attrOut[k] = [];
  const indices: number[] = [];

  for (let ti = 0; ti < tris.length; ti++) {
    const t = tris[ti] * 3;
    for (let k = 0; k < 3; k++) {
      const oldIdx = src.indices[t + k];
      let newIdx = remap.get(oldIdx);
      if (newIdx === undefined) {
        newIdx = pos.length / 3;
        remap.set(oldIdx, newIdx);
        pos.push(src.positions[oldIdx * 3], src.positions[oldIdx * 3 + 1], src.positions[oldIdx * 3 + 2]);
        if (norms && src.normals) {
          norms.push(src.normals[oldIdx * 3], src.normals[oldIdx * 3 + 1], src.normals[oldIdx * 3 + 2]);
        }
        if (uvs && src.uvs) {
          uvs.push(src.uvs[oldIdx * 2], src.uvs[oldIdx * 2 + 1]);
        }
        if (cols && src.colors) {
          cols.push(src.colors[oldIdx * 3], src.colors[oldIdx * 3 + 1], src.colors[oldIdx * 3 + 2]);
        }
        for (const ak of attrKeys) {
          attrOut[ak].push(src.attributes[ak][oldIdx] ?? 0);
        }
      }
      indices.push(newIdx);
    }
  }

  const attributes: Record<string, Float32Array> = {};
  for (const ak of attrKeys) attributes[ak] = new Float32Array(attrOut[ak]);

  return {
    positions: new Float32Array(pos),
    normals: norms ? new Float32Array(norms) : undefined,
    uvs: uvs ? new Float32Array(uvs) : undefined,
    colors: cols ? new Float32Array(cols) : undefined,
    indices: new Uint32Array(indices),
    material: mat,
    flatShading: src.flatShading,
    attributes,
    partName: src.partName,
  };
}

export function setMaterialGeoSet(
  geo: GeoSet,
  material: GeoMaterialSpec,
  selectionVal?: any
): GeoSet {
  const out = cloneGeoSet(geo);
  if (selectionVal === undefined) {
    for (const m of out.meshes) {
      m.material = { ...material, flatShading: m.flatShading ?? material.flatShading };
    }
  } else {
    const selF = toBoolField(selectionVal, true);
    const nextMeshes: GeoMesh[] = [];
    for (const m of out.meshes) {
      const tc = Math.floor(m.indices.length / 3);
      if (tc === 0) {
        nextMeshes.push(m);
        continue;
      }
      const norms = m.normals || computeMeshNormals(m);
      const selTris: number[] = [];
      const keepTris: number[] = [];
      for (let t = 0; t < tc; t++) {
        const i0 = m.indices[t * 3];
        const i1 = m.indices[t * 3 + 1];
        const i2 = m.indices[t * 3 + 2];
        const ax = m.positions[i0 * 3], ay = m.positions[i0 * 3 + 1], az = m.positions[i0 * 3 + 2];
        const bx = m.positions[i1 * 3], by = m.positions[i1 * 3 + 1], bz = m.positions[i1 * 3 + 2];
        const cx = m.positions[i2 * 3], cy = m.positions[i2 * 3 + 1], cz = m.positions[i2 * 3 + 2];
        const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
        const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
        let nx = e1y * e2z - e1z * e2y;
        let ny = e1z * e2x - e1x * e2z;
        let nz = e1x * e2y - e1y * e2x;
        const nl = Math.hypot(nx, ny, nz);
        if (nl > 1e-8) {
          nx /= nl; ny /= nl; nz /= nl;
        } else {
          nx = norms[i0 * 3]; ny = norms[i0 * 3 + 1]; nz = norms[i0 * 3 + 2];
        }
        const ctx: FieldContext = {
          index: t,
          count: tc,
          position: [(ax + bx + cx) / 3, (ay + by + cy) / 3, (az + bz + cz) / 3],
          normal: [nx, ny, nz],
          uv: m.uvs ? [m.uvs[i0 * 2], m.uvs[i0 * 2 + 1]] : [0, 0],
          attributes: m.attributes,
        };
        if (selF.eval(ctx)) selTris.push(t);
        else keepTris.push(t);
      }
      if (selTris.length === tc) {
        m.material = { ...material, flatShading: m.flatShading ?? material.flatShading };
        nextMeshes.push(m);
      } else if (selTris.length === 0) {
        nextMeshes.push(m);
      } else {
        nextMeshes.push(extractSubMeshByTris(m, keepTris, m.material));
        nextMeshes.push(
          extractSubMeshByTris(m, selTris, { ...material, flatShading: m.flatShading ?? material.flatShading })
        );
      }
    }
    out.meshes = nextMeshes;
  }
  out.instances = out.instances.map((it) => ({
    ...it,
    geo: setMaterialGeoSet(it.geo, material, selectionVal),
  }));
  return out;
}

export function mergeByDistance(geo: GeoSet, distance = 0.001): GeoSet {
  const d = Math.max(1e-6, distance);
  const inv = 1 / d;
  const out = cloneGeoSet(geo);

  for (let mi = 0; mi < out.meshes.length; mi++) {
    const m = out.meshes[mi];
    const vc = m.positions.length / 3;
    const grid = new Map<string, number>();
    const remap = new Uint32Array(vc);
    const posOut: number[] = [];
    const uvOut: number[] = [];
    const colOut: number[] = [];

    for (let i = 0; i < vc; i++) {
      const x = m.positions[i * 3];
      const y = m.positions[i * 3 + 1];
      const z = m.positions[i * 3 + 2];
      const key = `${Math.round(x * inv)}_${Math.round(y * inv)}_${Math.round(z * inv)}`;
      const existing = grid.get(key);
      if (existing !== undefined) {
        remap[i] = existing;
      } else {
        const ni = posOut.length / 3;
        grid.set(key, ni);
        remap[i] = ni;
        posOut.push(x, y, z);
        if (m.uvs) uvOut.push(m.uvs[i * 2], m.uvs[i * 2 + 1]);
        if (m.colors) colOut.push(m.colors[i * 3], m.colors[i * 3 + 1], m.colors[i * 3 + 2]);
      }
    }

    const idxOut: number[] = [];
    for (let i = 0; i < m.indices.length; i += 3) {
      const a = remap[m.indices[i]];
      const b = remap[m.indices[i + 1]];
      const c = remap[m.indices[i + 2]];
      if (a === b || b === c || c === a) continue;
      idxOut.push(a, b, c);
    }

    const nm: GeoMesh = {
      ...m,
      positions: new Float32Array(posOut),
      uvs: m.uvs ? new Float32Array(uvOut) : undefined,
      colors: m.colors ? new Float32Array(colOut) : undefined,
      indices: new Uint32Array(idxOut),
      attributes: {},
    };
    computeMeshNormals(nm);
    out.meshes[mi] = nm;
  }
  return out;
}

export function computeBoundingBox(geo: GeoSet): { boxGeo: GeoSet; min: Vec3; max: Vec3 } {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  const expand = (x: number, y: number, z: number) => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  };
  const realized = realizeInstances(geo);
  for (const m of realized.meshes) {
    for (let i = 0; i < m.positions.length; i += 3) {
      expand(m.positions[i], m.positions[i + 1], m.positions[i + 2]);
    }
  }
  if (realized.curves) {
    for (const s of realized.curves.splines) {
      for (let i = 0; i < s.points.length; i += 3) {
        expand(s.points[i], s.points[i + 1], s.points[i + 2]);
      }
    }
  }
  if (realized.points) {
    for (let i = 0; i < realized.points.positions.length; i += 3) {
      expand(realized.points.positions[i], realized.points.positions[i + 1], realized.points.positions[i + 2]);
    }
  }
  if (!Number.isFinite(minX)) {
    return { boxGeo: makeCubeMesh(0, 0, 0), min: [0, 0, 0], max: [0, 0, 0] };
  }
  const sx = Math.max(0.001, maxX - minX);
  const sy = Math.max(0.001, maxY - minY);
  const sz = Math.max(0.001, maxZ - minZ);
  const box = transformGeoSet(
    makeCubeMesh(sx, sy, sz, 1),
    [(minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5],
    [0, 0, 0],
    [1, 1, 1]
  );
  return { boxGeo: box, min: [minX, minY, minZ], max: [maxX, maxY, maxZ] };
}

export function storeNamedAttribute(geo: GeoSet, name: string, value: any): GeoSet {
  const key = String(name || 'attr').trim() || 'attr';
  const out = cloneGeoSet(geo);
  const f = toFloatField(value, 0);
  for (const m of out.meshes) {
    const vc = m.positions.length / 3;
    const arr = new Float32Array(vc);
    for (let i = 0; i < vc; i++) {
      arr[i] = f.eval({
        index: i,
        count: vc,
        position: [m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]],
        normal: m.normals ? [m.normals[i * 3], m.normals[i * 3 + 1], m.normals[i * 3 + 2]] : [0, 1, 0],
        uv: m.uvs ? [m.uvs[i * 2], m.uvs[i * 2 + 1]] : [0, 0],
        attributes: m.attributes,
      });
    }
    m.attributes[key] = arr;
  }
  if (out.points) {
    const n = out.points.positions.length / 3;
    const arr = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      arr[i] = f.eval({
        index: i,
        count: n,
        position: [out.points.positions[i * 3], out.points.positions[i * 3 + 1], out.points.positions[i * 3 + 2]],
        normal: [out.points.normals[i * 3], out.points.normals[i * 3 + 1], out.points.normals[i * 3 + 2]],
        uv: [0, 0],
        id: out.points.ids[i],
        attributes: out.points.attributes,
      });
    }
    out.points.attributes[key] = arr;
  }
  return out;
}

export function setWindAttribute(geo: GeoSet, weightVal: any, flutterVal: any): GeoSet {
  const g1 = storeNamedAttribute(geo, 'wind_weight', weightVal);
  return storeNamedAttribute(g1, 'wind_flutter', flutterVal);
}

/* --------------------------------------------------------------- Curve Ops */

function splineLengthOf(sp: GeoCurveSpline): number {
  const n = sp.points.length / 3;
  let len = 0;
  for (let i = 0; i < n - 1; i++) {
    len += Math.hypot(
      sp.points[(i + 1) * 3] - sp.points[i * 3],
      sp.points[(i + 1) * 3 + 1] - sp.points[i * 3 + 1],
      sp.points[(i + 1) * 3 + 2] - sp.points[i * 3 + 2]
    );
  }
  if (sp.closed && n > 2) {
    len += Math.hypot(
      sp.points[0] - sp.points[(n - 1) * 3],
      sp.points[1] - sp.points[(n - 1) * 3 + 1],
      sp.points[2] - sp.points[(n - 1) * 3 + 2]
    );
  }
  return len;
}

export function resampleCurve(geo: GeoSet, mode: 'count' | 'length' = 'count', count = 16, length = 0.25): GeoSet {
  if (!geo.curves || geo.curves.splines.length === 0) return geo;
  const out = cloneGeoSet(geo);
  const newSplines: GeoCurveSpline[] = [];

  for (const sp of out.curves!.splines) {
    const n = sp.points.length / 3;
    if (n < 2) continue;
    const totalPts = sp.closed ? n + 1 : n;
    const cumLen = new Float32Array(totalPts);
    for (let i = 1; i < totalPts; i++) {
      const a = (i - 1) % n;
      const b = i % n;
      cumLen[i] =
        cumLen[i - 1] +
        Math.hypot(
          sp.points[b * 3] - sp.points[a * 3],
          sp.points[b * 3 + 1] - sp.points[a * 3 + 1],
          sp.points[b * 3 + 2] - sp.points[a * 3 + 2]
        );
    }
    const totalLen = cumLen[totalPts - 1];
    if (totalLen < 1e-6) continue;
    const targetCount =
      mode === 'length'
        ? Math.max(2, Math.min(512, Math.round(totalLen / Math.max(0.01, length)) + 1))
        : Math.max(2, Math.min(512, Math.round(count)));

    const points = new Float32Array(targetCount * 3);
    const radii = new Float32Array(targetCount);
    const tilts = new Float32Array(targetCount);

    let seg = 0;
    for (let i = 0; i < targetCount; i++) {
      const d = (sp.closed ? i / targetCount : i / (targetCount - 1)) * totalLen;
      while (seg < totalPts - 2 && cumLen[seg + 1] < d) seg++;
      const l0 = cumLen[seg];
      const l1 = cumLen[seg + 1];
      const t = l1 > l0 ? Math.max(0, Math.min(1, (d - l0) / (l1 - l0))) : 0;
      const a = seg % n;
      const b = (seg + 1) % n;
      points[i * 3] = sp.points[a * 3] + (sp.points[b * 3] - sp.points[a * 3]) * t;
      points[i * 3 + 1] = sp.points[a * 3 + 1] + (sp.points[b * 3 + 1] - sp.points[a * 3 + 1]) * t;
      points[i * 3 + 2] = sp.points[a * 3 + 2] + (sp.points[b * 3 + 2] - sp.points[a * 3 + 2]) * t;
      radii[i] = sp.radii[a] + (sp.radii[b] - sp.radii[a]) * t;
      tilts[i] = sp.tilts[a] + (sp.tilts[b] - sp.tilts[a]) * t;
    }
    newSplines.push({ points, radii, tilts, closed: sp.closed });
  }
  out.curves = { splines: newSplines, attributes: out.curves!.attributes };
  return out;
}

export function setCurveRadius(geo: GeoSet, selectionVal: any, radiusVal: any): GeoSet {
  if (!geo.curves) return geo;
  const out = cloneGeoSet(geo);
  const selF = selectionVal === undefined ? constField('bool', true) : toBoolField(selectionVal, true);
  const radF = toFloatField(radiusVal, 0.1);
  let gIdx = 0;
  const total = out.curves!.splines.reduce((s, sp) => s + sp.points.length / 3, 0);

  for (let si = 0; si < out.curves!.splines.length; si++) {
    const sp = out.curves!.splines[si];
    const n = sp.points.length / 3;
    const len = splineLengthOf(sp);
    for (let i = 0; i < n; i++, gIdx++) {
      const ctx: FieldContext = {
        index: gIdx,
        count: Math.max(1, total),
        position: [sp.points[i * 3], sp.points[i * 3 + 1], sp.points[i * 3 + 2]],
        normal: [0, 1, 0],
        uv: [n > 1 ? i / (n - 1) : 0, 0],
        splineFactor: n > 1 ? i / (n - 1) : 0,
        splineLength: len,
        splineIndex: si,
      };
      if (selF.eval(ctx)) {
        sp.radii[i] = Math.max(0.001, radF.eval(ctx));
      }
    }
  }
  return out;
}

export function setCurveTilt(geo: GeoSet, selectionVal: any, tiltVal: any): GeoSet {
  if (!geo.curves) return geo;
  const out = cloneGeoSet(geo);
  const selF = selectionVal === undefined ? constField('bool', true) : toBoolField(selectionVal, true);
  const tiltF = toFloatField(tiltVal, 0);
  let gIdx = 0;
  const total = out.curves!.splines.reduce((s, sp) => s + sp.points.length / 3, 0);

  for (let si = 0; si < out.curves!.splines.length; si++) {
    const sp = out.curves!.splines[si];
    const n = sp.points.length / 3;
    const len = splineLengthOf(sp);
    for (let i = 0; i < n; i++, gIdx++) {
      const ctx: FieldContext = {
        index: gIdx,
        count: Math.max(1, total),
        position: [sp.points[i * 3], sp.points[i * 3 + 1], sp.points[i * 3 + 2]],
        normal: [0, 1, 0],
        uv: [n > 1 ? i / (n - 1) : 0, 0],
        splineFactor: n > 1 ? i / (n - 1) : 0,
        splineLength: len,
        splineIndex: si,
      };
      if (selF.eval(ctx)) sp.tilts[i] = tiltF.eval(ctx);
    }
  }
  return out;
}

/**
 * Sweep curves into meshes using Rotation-Minimizing Frames (parallel transport)
 * so tubes never twist or pinch on vertical/looping splines.
 */
export function curveToMesh(
  geo: GeoSet,
  profileGeo: GeoSet | null | undefined,
  sides = 8,
  baseRadius = 0.08,
  fillCaps = true
): GeoSet {
  const out = cloneGeoSet(geo);
  if (!out.curves || out.curves.splines.length === 0) return out;

  // Extract 2D profile loop (in XY plane)
  let profPts: [number, number][] = [];
  if (profileGeo && profileGeo.curves && profileGeo.curves.splines.length > 0) {
    const ps = profileGeo.curves.splines[0];
    const pn = ps.points.length / 3;
    if (pn >= 2) {
      for (let i = 0; i < pn; i++) {
        profPts.push([ps.points[i * 3], ps.points[i * 3 + 2] || ps.points[i * 3 + 1]]);
      }
    }
  }
  if (profPts.length < 3) {
    const segs = Math.max(3, Math.min(32, Math.round(sides)));
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      profPts.push([Math.cos(a) * baseRadius, Math.sin(a) * baseRadius]);
    }
  }
  const P = profPts.length;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const tmpT = new THREE.Vector3();
  const prevT = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const rotQ = new THREE.Quaternion();
  const tiltQ = new THREE.Quaternion();
  const pCur = new THREE.Vector3();
  const pPrev = new THREE.Vector3();
  const pNext = new THREE.Vector3();
  const nTilted = new THREE.Vector3();
  const bTilted = new THREE.Vector3();

  for (const sp of out.curves.splines) {
    const n = sp.points.length / 3;
    if (n < 2) continue;
    if (positions.length / 3 > MAX_SUBDIVIDE_VERTS) break;

    const baseVert = positions.length / 3;
    const rings = sp.closed ? n + 1 : n;
    let arcLen = 0;

    for (let i = 0; i < rings; i++) {
      const idx = i % n;
      const ip = i === 0 ? (sp.closed ? n - 1 : 0) : (i - 1) % n;
      const inx = i === n - 1 ? (sp.closed ? 0 : n - 1) : (i + 1) % n;

      pCur.set(sp.points[idx * 3], sp.points[idx * 3 + 1], sp.points[idx * 3 + 2]);
      pPrev.set(sp.points[ip * 3], sp.points[ip * 3 + 1], sp.points[ip * 3 + 2]);
      pNext.set(sp.points[inx * 3], sp.points[inx * 3 + 1], sp.points[inx * 3 + 2]);

      if (i > 0) arcLen += pCur.distanceTo(pPrev);

      tmpT.subVectors(pNext, pPrev);
      if (tmpT.lengthSq() < 1e-10) tmpT.set(0, 1, 0);
      else tmpT.normalize();

      if (i === 0) {
        const up = Math.abs(tmpT.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
        normal.crossVectors(up, tmpT).normalize();
        binormal.crossVectors(tmpT, normal).normalize();
        prevT.copy(tmpT);
      } else {
        rotQ.setFromUnitVectors(prevT, tmpT);
        normal.applyQuaternion(rotQ).normalize();
        binormal.crossVectors(tmpT, normal).normalize();
        prevT.copy(tmpT);
      }

      const tilt = sp.tilts[idx] || 0;
      if (Math.abs(tilt) > 1e-6) {
        tiltQ.setFromAxisAngle(tmpT, tilt);
        nTilted.copy(normal).applyQuaternion(tiltQ);
        bTilted.copy(binormal).applyQuaternion(tiltQ);
      } else {
        nTilted.copy(normal);
        bTilted.copy(binormal);
      }

      const r = Math.max(0.001, sp.radii[idx] ?? 1);
      for (let j = 0; j < P; j++) {
        const px = profPts[j][0] * r;
        const py = profPts[j][1] * r;
        positions.push(
          pCur.x + nTilted.x * px + bTilted.x * py,
          pCur.y + nTilted.y * px + bTilted.y * py,
          pCur.z + nTilted.z * px + bTilted.z * py
        );
        uvs.push(j / P, arcLen);
      }
    }

    for (let i = 0; i < rings - 1; i++) {
      const r0 = baseVert + i * P;
      const r1 = baseVert + (i + 1) * P;
      for (let j = 0; j < P; j++) {
        const jn = (j + 1) % P;
        indices.push(r0 + j, r1 + j, r0 + jn);
        indices.push(r0 + jn, r1 + j, r1 + jn);
      }
    }

    if (fillCaps && !sp.closed && P >= 3) {
      const startCenterIdx = positions.length / 3;
      positions.push(sp.points[0], sp.points[1], sp.points[2]);
      uvs.push(0.5, 0);
      for (let j = 0; j < P; j++) {
        const jn = (j + 1) % P;
        indices.push(startCenterIdx, baseVert + jn, baseVert + j);
      }
      const lastRing = baseVert + (rings - 1) * P;
      const endCenterIdx = positions.length / 3;
      const li = (n - 1) * 3;
      positions.push(sp.points[li], sp.points[li + 1], sp.points[li + 2]);
      uvs.push(0.5, arcLen);
      for (let j = 0; j < P; j++) {
        const jn = (j + 1) % P;
        indices.push(endCenterIdx, lastRing + j, lastRing + jn);
      }
    }
  }

  if (positions.length > 0 && indices.length > 0) {
    const mesh: GeoMesh = {
      positions: new Float32Array(positions),
      uvs: new Float32Array(uvs),
      indices: new Uint32Array(indices),
      material: defaultMaterial('CurveMesh', '#6b8e4e'),
      attributes: {},
      partName: 'CurveMesh',
    };
    computeMeshNormals(mesh);
    out.meshes.push(mesh);
  }
  out.curves = null;
  return out;
}

export function curveToPoints(
  geo: GeoSet,
  mode: 'evaluated' | 'count' | 'length' = 'count',
  count = 16,
  length = 0.25
): GeoSet {
  const src = mode === 'evaluated' ? geo : resampleCurve(geo, mode, count, length);
  if (!src.curves || src.curves.splines.length === 0) return emptyGeoSet();

  const total = src.curves.splines.reduce((s, sp) => s + sp.points.length / 3, 0);
  const positions = new Float32Array(total * 3);
  const normals = new Float32Array(total * 3);
  const rotations = new Float32Array(total * 3);
  const scales = new Float32Array(total * 3);
  const radii = new Float32Array(total);
  const ids = new Int32Array(total);

  let k = 0;
  for (const sp of src.curves.splines) {
    const n = sp.points.length / 3;
    for (let i = 0; i < n; i++, k++) {
      const px = sp.points[i * 3];
      const py = sp.points[i * 3 + 1];
      const pz = sp.points[i * 3 + 2];
      positions[k * 3] = px;
      positions[k * 3 + 1] = py;
      positions[k * 3 + 2] = pz;

      const ip = Math.max(0, i - 1);
      const inx = Math.min(n - 1, i + 1);
      let tx = sp.points[inx * 3] - sp.points[ip * 3];
      let ty = sp.points[inx * 3 + 1] - sp.points[ip * 3 + 1];
      let tz = sp.points[inx * 3 + 2] - sp.points[ip * 3 + 2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;

      normals[k * 3] = tx;
      normals[k * 3 + 1] = ty;
      normals[k * 3 + 2] = tz;

      const rot = alignEulerToVector('Y', [tx, ty, tz]);
      rotations[k * 3] = rot[0];
      rotations[k * 3 + 1] = rot[1];
      rotations[k * 3 + 2] = rot[2];

      scales[k * 3] = 1;
      scales[k * 3 + 1] = 1;
      scales[k * 3 + 2] = 1;
      radii[k] = sp.radii[i] ?? 1;
      ids[k] = k;
    }
  }

  return {
    ...emptyGeoSet(),
    points: { positions, normals, rotations, scales, radii, ids, attributes: {} },
  };
}

/**
 * Spatial-grid organic vine/root generator hugging any target surface mesh.
 */
export function surfaceVines(
  targetGeo: GeoSet,
  opts: {
    count?: number;
    length?: number;
    step?: number;
    spiral?: number;
    upward?: number;
    noise?: number;
    offset?: number;
    seed?: number;
  } = {}
): GeoSet {
  const realized = realizeInstances(targetGeo);
  if (realized.meshes.length === 0) return emptyGeoSet();

  const count = Math.max(1, Math.min(48, Math.round(opts.count ?? 8)));
  const maxLen = Math.max(0.2, Math.min(30, opts.length ?? 4.5));
  const step = Math.max(0.04, Math.min(0.8, opts.step ?? 0.14));
  const spiralAmt = opts.spiral ?? 0.7;
  const upwardAmt = opts.upward ?? 0.9;
  const noiseAmt = opts.noise ?? 0.25;
  const offset = opts.offset ?? 0.02;
  const rng = mulberry32(Math.floor(opts.seed ?? 1) * 7919 + 31);

  // Collect triangles & compute bounding box
  interface Tri {
    ax: number; ay: number; az: number;
    bx: number; by: number; bz: number;
    cx: number; cy: number; cz: number;
    nx: number; ny: number; nz: number;
    area: number;
  }
  const tris: Tri[] = [];
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let totalArea = 0;

  for (const m of realized.meshes) {
    const tc = Math.floor(m.indices.length / 3);
    const stride = tc > 10_000 ? Math.ceil(tc / 10_000) : 1;
    for (let t = 0; t < tc; t += stride) {
      const i0 = m.indices[t * 3] * 3;
      const i1 = m.indices[t * 3 + 1] * 3;
      const i2 = m.indices[t * 3 + 2] * 3;
      const ax = m.positions[i0], ay = m.positions[i0 + 1], az = m.positions[i0 + 2];
      const bx = m.positions[i1], by = m.positions[i1 + 1], bz = m.positions[i1 + 2];
      const cx = m.positions[i2], cy = m.positions[i2 + 1], cz = m.positions[i2 + 2];
      const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
      const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;
      const len = Math.hypot(nx, ny, nz);
      if (len < 1e-6) continue;
      const area = len * 0.5;
      totalArea += area;
      tris.push({ ax, ay, az, bx, by, bz, cx, cy, cz, nx: nx / len, ny: ny / len, nz: nz / len, area });
      minX = Math.min(minX, ax, bx, cx); minY = Math.min(minY, ay, by, cy); minZ = Math.min(minZ, az, bz, cz);
      maxX = Math.max(maxX, ax, bx, cx); maxY = Math.max(maxY, ay, by, cy); maxZ = Math.max(maxZ, az, bz, cz);
    }
  }
  if (tris.length === 0) return emptyGeoSet();

  const span = Math.max(0.5, maxX - minX, maxY - minY, maxZ - minZ);
  const cell = Math.max(0.15, span / 18);
  const grid = new Map<string, number[]>();
  const keyOf = (x: number, y: number, z: number) => `${Math.floor(x / cell)}_${Math.floor(y / cell)}_${Math.floor(z / cell)}`;
  for (let i = 0; i < tris.length; i++) {
    const tr = tris[i];
    const gx0 = Math.floor(Math.min(tr.ax, tr.bx, tr.cx) / cell);
    const gx1 = Math.floor(Math.max(tr.ax, tr.bx, tr.cx) / cell);
    const gy0 = Math.floor(Math.min(tr.ay, tr.by, tr.cy) / cell);
    const gy1 = Math.floor(Math.max(tr.ay, tr.by, tr.cy) / cell);
    const gz0 = Math.floor(Math.min(tr.az, tr.bz, tr.cz) / cell);
    const gz1 = Math.floor(Math.max(tr.az, tr.bz, tr.cz) / cell);
    for (let x = gx0; x <= gx1; x++) {
      for (let y = gy0; y <= gy1; y++) {
        for (let z = gz0; z <= gz1; z++) {
          const k = `${x}_${y}_${z}`;
          let arr = grid.get(k);
          if (!arr) {
            arr = [];
            grid.set(k, arr);
          }
          arr.push(i);
        }
      }
    }
  }

  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const pC = new THREE.Vector3();
  const qP = new THREE.Vector3();
  const triObj = new THREE.Triangle();
  const closest = new THREE.Vector3();

  const findNearest = (px: number, py: number, pz: number): { x: number; y: number; z: number; nx: number; ny: number; nz: number } => {
    const gx = Math.floor(px / cell);
    const gy = Math.floor(py / cell);
    const gz = Math.floor(pz / cell);
    qP.set(px, py, pz);
    let bestD2 = Infinity;
    let best = { x: px, y: py, z: pz, nx: 0, ny: 1, nz: 0 };

    const checkList = (list: number[] | undefined) => {
      if (!list) return;
      for (let k = 0; k < list.length; k++) {
        const tr = tris[list[k]];
        pA.set(tr.ax, tr.ay, tr.az);
        pB.set(tr.bx, tr.by, tr.bz);
        pC.set(tr.cx, tr.cy, tr.cz);
        triObj.set(pA, pB, pC);
        triObj.closestPointToPoint(qP, closest);
        const d2 = closest.distanceToSquared(qP);
        if (d2 < bestD2) {
          bestD2 = d2;
          best = { x: closest.x, y: closest.y, z: closest.z, nx: tr.nx, ny: tr.ny, nz: tr.nz };
        }
      }
    };

    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          checkList(grid.get(`${gx + dx}_${gy + dy}_${gz + dz}`));
        }
      }
    }
    if (!Number.isFinite(bestD2)) {
      const lim = Math.min(tris.length, 400);
      for (let k = 0; k < lim; k++) {
        const tr = tris[k];
        pA.set(tr.ax, tr.ay, tr.az);
        pB.set(tr.bx, tr.by, tr.bz);
        pC.set(tr.cx, tr.cy, tr.cz);
        triObj.set(pA, pB, pC);
        triObj.closestPointToPoint(qP, closest);
        const d2 = closest.distanceToSquared(qP);
        if (d2 < bestD2) {
          bestD2 = d2;
          best = { x: closest.x, y: closest.y, z: closest.z, nx: tr.nx, ny: tr.ny, nz: tr.nz };
        }
      }
    }
    return best;
  };
  void keyOf;

  // Pick seed starts biased toward the lower 40% of the mesh
  const lowY = minY + (maxY - minY) * 0.35;
  const lowTris = tris.filter((t) => (t.ay + t.by + t.cy) / 3 <= lowY);
  const pool = lowTris.length >= 3 ? lowTris : tris;

  const splines: GeoCurveSpline[] = [];
  const steps = Math.max(4, Math.min(200, Math.round(maxLen / step)));

  for (let vi = 0; vi < count; vi++) {
    const startTri = pool[Math.floor(rng() * pool.length)];
    let sx = (startTri.ax + startTri.bx + startTri.cx) / 3;
    let sy = (startTri.ay + startTri.by + startTri.cy) / 3;
    let sz = (startTri.az + startTri.bz + startTri.cz) / 3;
    let hit = findNearest(sx, sy, sz);
    const spiralSign = rng() > 0.5 ? 1 : -1;
    const pts: number[] = [];

    for (let s = 0; s < steps; s++) {
      pts.push(hit.x + hit.nx * offset, hit.y + hit.ny * offset, hit.z + hit.nz * offset);

      // Compute tangent around the normal: up + spiral (normal × up) + 3D noise
      const upX = 0, upY = upwardAmt, upZ = 0;
      const sxv = hit.nz * spiralSign;
      const szv = -hit.nx * spiralSign;
      const nxv = noise3D(hit.x * 1.8 + vi * 7.3, hit.y * 1.8, hit.z * 1.8, Math.floor(opts.seed ?? 1)) * noiseAmt;
      const nyv = noise3D(hit.x * 1.8, hit.y * 1.8 + vi * 3.1, hit.z * 1.8, Math.floor(opts.seed ?? 1) + 19) * noiseAmt * 0.5;
      const nzv = noise3D(hit.x * 1.8, hit.y * 1.8, hit.z * 1.8 + vi * 5.7, Math.floor(opts.seed ?? 1) + 41) * noiseAmt;

      let dx = upX + sxv * spiralAmt + nxv;
      let dy = upY + nyv;
      let dz = upZ + szv * spiralAmt + nzv;

      // Project direction onto surface tangent plane
      const dot = dx * hit.nx + dy * hit.ny + dz * hit.nz;
      dx -= dot * hit.nx;
      dy -= dot * hit.ny;
      dz -= dot * hit.nz;
      const dl = Math.hypot(dx, dy, dz);
      if (dl < 1e-5) break;
      dx /= dl; dy /= dl; dz /= dl;

      sx = hit.x + dx * step;
      sy = hit.y + dy * step;
      sz = hit.z + dz * step;
      hit = findNearest(sx, sy, sz);
      if (hit.y > maxY + step) break;
    }

    const n = pts.length / 3;
    if (n >= 2) {
      const radii = new Float32Array(n);
      const tilts = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        radii[i] = 1 - 0.65 * (i / (n - 1));
      }
      splines.push({ points: new Float32Array(pts), radii, tilts, closed: false });
    }
  }
  void totalArea;
  return { ...emptyGeoSet(), curves: { splines, attributes: {} } };
}

/* ----------------------------------------------------- Points & Instancing */

export function distributePointsOnFaces(
  geo: GeoSet,
  opts: {
    mode?: 'random' | 'poisson';
    density?: number;
    distanceMin?: number;
    seed?: number;
  },
  selectionVal?: any,
  densityVal?: any
): GeoSet {
  const realized = realizeInstances(geo);
  if (realized.meshes.length === 0) return emptyGeoSet();

  const mode = opts.mode || 'random';
  const baseDensity = Math.max(0, opts.density ?? 10);
  const distMin = Math.max(0.01, opts.distanceMin ?? 0.25);
  const rng = mulberry32(Math.floor(opts.seed ?? 1) * 9973 + 17);
  const selF = selectionVal === undefined ? constField('bool', true) : toBoolField(selectionVal, true);
  const denF = densityVal === undefined ? constField('float', 1) : toFloatField(densityVal, 1);

  interface SampleTri {
    ax: number; ay: number; az: number;
    bx: number; by: number; bz: number;
    cx: number; cy: number; cz: number;
    na: Vec3; nb: Vec3; nc: Vec3;
    ua: [number, number]; ub: [number, number]; uc: [number, number];
    area: number;
    cum: number;
  }
  const tris: SampleTri[] = [];
  let totalArea = 0;

  for (const m of realized.meshes) {
    const norms = m.normals || computeMeshNormals(m);
    const tc = Math.floor(m.indices.length / 3);
    for (let t = 0; t < tc; t++) {
      const i0 = m.indices[t * 3];
      const i1 = m.indices[t * 3 + 1];
      const i2 = m.indices[t * 3 + 2];
      const ax = m.positions[i0 * 3], ay = m.positions[i0 * 3 + 1], az = m.positions[i0 * 3 + 2];
      const bx = m.positions[i1 * 3], by = m.positions[i1 * 3 + 1], bz = m.positions[i1 * 3 + 2];
      const cx = m.positions[i2 * 3], cy = m.positions[i2 * 3 + 1], cz = m.positions[i2 * 3 + 2];
      const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
      const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
      const area = Math.hypot(e1y * e2z - e1z * e2y, e1z * e2x - e1x * e2z, e1x * e2y - e1y * e2x) * 0.5;
      if (area < 1e-7) continue;
      totalArea += area;
      tris.push({
        ax, ay, az, bx, by, bz, cx, cy, cz,
        na: [norms[i0 * 3], norms[i0 * 3 + 1], norms[i0 * 3 + 2]],
        nb: [norms[i1 * 3], norms[i1 * 3 + 1], norms[i1 * 3 + 2]],
        nc: [norms[i2 * 3], norms[i2 * 3 + 1], norms[i2 * 3 + 2]],
        ua: m.uvs ? [m.uvs[i0 * 2], m.uvs[i0 * 2 + 1]] : [0, 0],
        ub: m.uvs ? [m.uvs[i1 * 2], m.uvs[i1 * 2 + 1]] : [1, 0],
        uc: m.uvs ? [m.uvs[i2 * 2], m.uvs[i2 * 2 + 1]] : [0, 1],
        area,
        cum: totalArea,
      });
    }
  }
  if (tris.length === 0 || totalArea <= 0) return emptyGeoSet();

  const targetCandidates = Math.min(
    MAX_DISTRIBUTE_POINTS * (mode === 'poisson' ? 3 : 1),
    Math.ceil(totalArea * baseDensity)
  );
  const posArr: number[] = [];
  const normArr: number[] = [];
  const rotArr: number[] = [];
  const sclArr: number[] = [];
  const radArr: number[] = [];
  const idArr: number[] = [];

  const grid = mode === 'poisson' ? new Map<string, number[]>() : null;
  const d2Min = distMin * distMin;
  const gCell = distMin;

  for (let i = 0; i < targetCandidates; i++) {
    if (idArr.length >= MAX_DISTRIBUTE_POINTS) break;
    const r = rng() * totalArea;
    let lo = 0;
    let hi = tris.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tris[mid].cum < r) lo = mid + 1;
      else hi = mid;
    }
    const tr = tris[lo];
    let u = rng();
    let v = rng();
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    const w = 1 - u - v;
    const px = tr.ax * w + tr.bx * u + tr.cx * v;
    const py = tr.ay * w + tr.by * u + tr.cy * v;
    const pz = tr.az * w + tr.bz * u + tr.cz * v;
    let nx = tr.na[0] * w + tr.nb[0] * u + tr.nc[0] * v;
    let ny = tr.na[1] * w + tr.nb[1] * u + tr.nc[1] * v;
    let nz = tr.na[2] * w + tr.nb[2] * u + tr.nc[2] * v;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const uv: [number, number] = [
      tr.ua[0] * w + tr.ub[0] * u + tr.uc[0] * v,
      tr.ua[1] * w + tr.ub[1] * u + tr.uc[1] * v,
    ];

    const ctx: FieldContext = {
      index: idArr.length,
      count: Math.max(1, targetCandidates),
      position: [px, py, pz],
      normal: [nx, ny, nz],
      uv,
      id: i,
    };
    if (!selF.eval(ctx)) continue;
    const df = Math.max(0, Math.min(1, denF.eval(ctx)));
    if (df < 1 && rng() > df) continue;

    if (grid) {
      const gx = Math.floor(px / gCell);
      const gy = Math.floor(py / gCell);
      const gz = Math.floor(pz / gCell);
      let ok = true;
      for (let dx = -1; dx <= 1 && ok; dx++) {
        for (let dy = -1; dy <= 1 && ok; dy++) {
          for (let dz = -1; dz <= 1 && ok; dz++) {
            const list = grid.get(`${gx + dx}_${gy + dy}_${gz + dz}`);
            if (!list) continue;
            for (let k = 0; k < list.length; k++) {
              const pi = list[k] * 3;
              const d2 = (px - posArr[pi]) ** 2 + (py - posArr[pi + 1]) ** 2 + (pz - posArr[pi + 2]) ** 2;
              if (d2 < d2Min) {
                ok = false;
                break;
              }
            }
          }
        }
      }
      if (!ok) continue;
      const gk = `${gx}_${gy}_${gz}`;
      const gl = grid.get(gk);
      if (gl) gl.push(idArr.length);
      else grid.set(gk, [idArr.length]);
    }

    const rot = alignEulerToVector('Y', [nx, ny, nz]);
    posArr.push(px, py, pz);
    normArr.push(nx, ny, nz);
    rotArr.push(rot[0], rot[1], rot[2]);
    sclArr.push(1, 1, 1);
    radArr.push(0.05);
    idArr.push(idArr.length);
  }

  return {
    ...emptyGeoSet(),
    points: {
      positions: new Float32Array(posArr),
      normals: new Float32Array(normArr),
      rotations: new Float32Array(rotArr),
      scales: new Float32Array(sclArr),
      radii: new Float32Array(radArr),
      ids: new Int32Array(idArr),
      attributes: {},
    },
  };
}

export function meshToPoints(geo: GeoSet, mode: 'vertices' | 'faces' = 'vertices', selectionVal?: any): GeoSet {
  const realized = realizeInstances(geo);
  const selF = selectionVal === undefined ? constField('bool', true) : toBoolField(selectionVal, true);
  const posArr: number[] = [];
  const normArr: number[] = [];
  const rotArr: number[] = [];
  const sclArr: number[] = [];
  const radArr: number[] = [];
  const idArr: number[] = [];

  for (const m of realized.meshes) {
    const norms = m.normals || computeMeshNormals(m);
    if (mode === 'faces') {
      const tc = Math.floor(m.indices.length / 3);
      for (let t = 0; t < tc && idArr.length < MAX_DISTRIBUTE_POINTS; t++) {
        const i0 = m.indices[t * 3];
        const i1 = m.indices[t * 3 + 1];
        const i2 = m.indices[t * 3 + 2];
        const p: Vec3 = [
          (m.positions[i0 * 3] + m.positions[i1 * 3] + m.positions[i2 * 3]) / 3,
          (m.positions[i0 * 3 + 1] + m.positions[i1 * 3 + 1] + m.positions[i2 * 3 + 1]) / 3,
          (m.positions[i0 * 3 + 2] + m.positions[i1 * 3 + 2] + m.positions[i2 * 3 + 2]) / 3,
        ];
        const n: Vec3 = [
          (norms[i0 * 3] + norms[i1 * 3] + norms[i2 * 3]) / 3,
          (norms[i0 * 3 + 1] + norms[i1 * 3 + 1] + norms[i2 * 3 + 1]) / 3,
          (norms[i0 * 3 + 2] + norms[i1 * 3 + 2] + norms[i2 * 3 + 2]) / 3,
        ];
        const ctx: FieldContext = { index: t, count: tc, position: p, normal: n, uv: [0, 0] };
        if (!selF.eval(ctx)) continue;
        const rot = alignEulerToVector('Y', n);
        posArr.push(p[0], p[1], p[2]);
        normArr.push(n[0], n[1], n[2]);
        rotArr.push(rot[0], rot[1], rot[2]);
        sclArr.push(1, 1, 1);
        radArr.push(0.05);
        idArr.push(idArr.length);
      }
    } else {
      const vc = m.positions.length / 3;
      for (let i = 0; i < vc && idArr.length < MAX_DISTRIBUTE_POINTS; i++) {
        const p: Vec3 = [m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]];
        const n: Vec3 = [norms[i * 3], norms[i * 3 + 1], norms[i * 3 + 2]];
        const uv: [number, number] = m.uvs ? [m.uvs[i * 2], m.uvs[i * 2 + 1]] : [0, 0];
        const ctx: FieldContext = { index: i, count: vc, position: p, normal: n, uv };
        if (!selF.eval(ctx)) continue;
        const rot = alignEulerToVector('Y', n);
        posArr.push(p[0], p[1], p[2]);
        normArr.push(n[0], n[1], n[2]);
        rotArr.push(rot[0], rot[1], rot[2]);
        sclArr.push(1, 1, 1);
        radArr.push(0.05);
        idArr.push(idArr.length);
      }
    }
  }

  return {
    ...emptyGeoSet(),
    points: {
      positions: new Float32Array(posArr),
      normals: new Float32Array(normArr),
      rotations: new Float32Array(rotArr),
      scales: new Float32Array(sclArr),
      radii: new Float32Array(radArr),
      ids: new Int32Array(idArr),
      attributes: {},
    },
  };
}

export function instanceOnPoints(
  pointsGeo: GeoSet,
  instanceGeo: GeoSet,
  selectionVal?: any,
  rotationVal?: any,
  scaleVal?: any,
  opts: {
    alignToNormal?: boolean;
    pickRandom?: boolean;
    scaleJitter?: number;
    yawJitter?: number;
    seed?: number;
  } = {}
): GeoSet {
  const pts = pointsGeo?.points;
  if (!pts || pts.positions.length === 0 || !instanceGeo) return emptyGeoSet();
  const hasGeo = instanceGeo.meshes.length > 0 || Boolean(instanceGeo.curves) || instanceGeo.instances.length > 0;
  if (!hasGeo) return emptyGeoSet();

  const selF = selectionVal === undefined ? constField('bool', true) : toBoolField(selectionVal, true);
  const hasRot = rotationVal !== undefined && rotationVal !== null;
  const rotF = hasRot ? toVec3Field(rotationVal) : null;
  const sclF = scaleVal === undefined ? constField('vector', [1, 1, 1]) : toVec3Field(scaleVal, [1, 1, 1]);
  const align = opts.alignToNormal ?? true;
  const scaleJitter = opts.scaleJitter ?? 0;
  const yawJitter = opts.yawJitter ?? 0;
  const seed = opts.seed ?? 1;

  // Build candidate pool when pickRandom is enabled and instanceGeo has multiple separate meshes
  const pool: GeoSet[] =
    opts.pickRandom && instanceGeo.meshes.length > 1
      ? instanceGeo.meshes.map((m) => ({ ...emptyGeoSet(), meshes: [m] }))
      : [instanceGeo];

  const instances: GeoInstanceItem[] = [];
  const n = Math.min(pts.positions.length / 3, MAX_INSTANCES);

  for (let i = 0; i < n; i++) {
    const p: Vec3 = [pts.positions[i * 3], pts.positions[i * 3 + 1], pts.positions[i * 3 + 2]];
    const nm: Vec3 = [pts.normals[i * 3], pts.normals[i * 3 + 1], pts.normals[i * 3 + 2]];
    const ctx: FieldContext = {
      index: i,
      count: n,
      position: p,
      normal: nm,
      uv: [0, 0],
      instanceIndex: i,
      id: pts.ids[i],
      attributes: pts.attributes,
    };
    if (!selF.eval(ctx)) continue;

    let rot: Vec3 = align
      ? [pts.rotations[i * 3], pts.rotations[i * 3 + 1], pts.rotations[i * 3 + 2]]
      : [0, 0, 0];
    if (rotF) {
      const r = rotF.eval(ctx);
      rot = align ? composeEulers(rot, r) : r;
    }
    if (yawJitter > 0) {
      const yaw = (hashFloat1(i, seed + 11.3) - 0.5) * 2 * ((yawJitter * Math.PI) / 180);
      rot = composeEulers(rot, [0, yaw, 0]);
    }

    const s = sclF.eval(ctx);
    const j = scaleJitter > 0 ? 1 + (hashFloat1(i, seed + 31.7) - 0.5) * 2 * scaleJitter : 1;
    const scale: Vec3 = [
      pts.scales[i * 3] * s[0] * j,
      pts.scales[i * 3 + 1] * s[1] * j,
      pts.scales[i * 3 + 2] * s[2] * j,
    ];

    const pickIdx = pool.length > 1 ? Math.floor(hashFloat1(i, seed + 7.1) * pool.length) % pool.length : 0;
    instances.push({
      geo: pool[pickIdx],
      position: p,
      rotation: rot,
      scale,
      id: pts.ids[i],
    });
  }

  return {
    ...emptyGeoSet(),
    instances,
  };
}

export function transformInstances(
  geo: GeoSet,
  mode: 'translate' | 'rotate' | 'scale',
  selectionVal: any,
  vecVal: any,
  localSpace = true
): GeoSet {
  const out = cloneGeoSet(geo);
  const selF = selectionVal === undefined ? constField('bool', true) : toBoolField(selectionVal, true);
  const vF = toVec3Field(vecVal, mode === 'scale' ? [1, 1, 1] : [0, 0, 0]);

  for (let i = 0; i < out.instances.length; i++) {
    const it = out.instances[i];
    const ctx: FieldContext = {
      index: i,
      count: out.instances.length,
      position: it.position,
      normal: [0, 1, 0],
      uv: [0, 0],
      instanceIndex: i,
      id: it.id,
    };
    if (!selF.eval(ctx)) continue;
    const v = vF.eval(ctx);
    if (mode === 'translate') {
      if (localSpace) {
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(it.rotation[0], it.rotation[1], it.rotation[2], 'XYZ'));
        const dv = new THREE.Vector3(v[0], v[1], v[2]).applyQuaternion(q);
        it.position = [it.position[0] + dv.x, it.position[1] + dv.y, it.position[2] + dv.z];
      } else {
        it.position = [it.position[0] + v[0], it.position[1] + v[1], it.position[2] + v[2]];
      }
    } else if (mode === 'rotate') {
      const r: Vec3 = [(v[0] * Math.PI) / 180, (v[1] * Math.PI) / 180, (v[2] * Math.PI) / 180];
      it.rotation = localSpace ? composeEulers(it.rotation, r) : composeEulers(r, it.rotation);
    } else {
      it.scale = [it.scale[0] * v[0], it.scale[1] * v[1], it.scale[2] * v[2]];
    }
  }
  return out;
}

export function realizeInstances(geo: GeoSet): GeoSet {
  if (!geo.instances || geo.instances.length === 0) return geo;
  const meshes: GeoMesh[] = geo.meshes.map(cloneGeoMesh);
  const splines: GeoCurveSpline[] = geo.curves ? geo.curves.splines.map((s) => ({
    points: new Float32Array(s.points),
    radii: new Float32Array(s.radii),
    tilts: new Float32Array(s.tilts),
    closed: s.closed,
  })) : [];
  const trisBudget = { count: meshes.reduce((s, m) => s + Math.floor(m.indices.length / 3), 0) };

  const mat = new THREE.Matrix4();
  const nMat = new THREE.Matrix3();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const tv = new THREE.Vector3();
  const sv = new THREE.Vector3();

  const walk = (g: GeoSet, parentMat: THREE.Matrix4, depth: number) => {
    if (depth > 8) return;
    const nm = new THREE.Matrix3().getNormalMatrix(parentMat);
    for (const m of g.meshes) {
      if (!appendTransformedMesh(meshes, m, parentMat, nm, trisBudget)) return;
    }
    if (g.curves) {
      for (const sp of g.curves.splines) {
        const n = sp.points.length / 3;
        const pts = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
          tv.set(sp.points[i * 3], sp.points[i * 3 + 1], sp.points[i * 3 + 2]).applyMatrix4(parentMat);
          pts[i * 3] = tv.x;
          pts[i * 3 + 1] = tv.y;
          pts[i * 3 + 2] = tv.z;
        }
        splines.push({ points: pts, radii: new Float32Array(sp.radii), tilts: new Float32Array(sp.tilts), closed: sp.closed });
      }
    }
    for (const it of g.instances) {
      if (trisBudget.count >= MAX_REALIZED_TRIS) return;
      e.set(it.rotation[0], it.rotation[1], it.rotation[2], 'XYZ');
      q.setFromEuler(e);
      tv.set(it.position[0], it.position[1], it.position[2]);
      sv.set(it.scale[0], it.scale[1], it.scale[2]);
      const local = new THREE.Matrix4().compose(tv, q, sv);
      local.premultiply(parentMat);
      walk(it.geo, local, depth + 1);
    }
  };

  for (const it of geo.instances) {
    if (trisBudget.count >= MAX_REALIZED_TRIS) break;
    e.set(it.rotation[0], it.rotation[1], it.rotation[2], 'XYZ');
    q.setFromEuler(e);
    tv.set(it.position[0], it.position[1], it.position[2]);
    sv.set(it.scale[0], it.scale[1], it.scale[2]);
    mat.compose(tv, q, sv);
    nMat.getNormalMatrix(mat);
    walk(it.geo, mat, 1);
  }
  void nMat;

  return {
    meshes,
    curves: splines.length > 0 ? { splines, attributes: {} } : null,
    points: cloneGeoPoints(geo.points),
    instances: [],
    skeleton: geo.skeleton,
  };
}

/* -------------------------------------------------------------- Scene Ops */

function sceneSmooth01(edge0: number, edge1: number, x: number): number {
  const denom = Math.max(1e-6, edge1 - edge0);
  const t = Math.max(0, Math.min(1, (x - edge0) / denom));
  return t * t * (3 - 2 * t);
}

export interface TerrainMeshOpts {
  size?: number;
  height?: number;
  rough?: number;
  seed?: number;
  res?: number;
  color?: string;
  color2?: string;
  variation?: number;
  edgeFalloff?: number;
  material?: GeoMaterialSpec;
}

export function makeTerrainMesh(opts: TerrainMeshOpts = {}): GeoSet {
  const size = Math.max(4, Math.min(120, opts.size ?? 24));
  const height = Math.max(0, Math.min(30, opts.height ?? 2.5));
  const rough = Math.max(0, Math.min(1, opts.rough ?? 0.45));
  const seed = Math.floor(opts.seed ?? 1);
  const seg = Math.max(16, Math.min(96, Math.round(opts.res ?? 44)));
  const variation = Math.max(0, Math.min(1, opts.variation ?? 0.55));
  const edgeFalloff = Math.max(0, Math.min(0.45, opts.edgeFalloff ?? 0.14));

  const n = seg + 1;
  const half = size * 0.5;
  const step = size / seg;
  const heights = new Float32Array(n * n);
  const roughness = 0.28 + rough * 0.45;
  const freq = 1 / Math.max(8, size * 0.55);

  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = -half + i * step;
      const z = -half + j * step;
      const fbm = fbm3D(x * freq + 3.1, 0.37, z * freq - 1.7, {
        octaves: 4,
        roughness,
        lacunarity: 2.07,
        seed: seed * 13 + 5,
      });
      const e = Math.min(half - Math.abs(x), half - Math.abs(z));
      const mask = edgeFalloff > 0.001 ? sceneSmooth01(0, size * edgeFalloff, e) : 1;
      heights[j * n + i] = (fbm - 0.5) * 2 * height * 1.4 * mask;
    }
  }

  const at = (i: number, j: number) =>
    heights[Math.max(0, Math.min(seg, j)) * n + Math.max(0, Math.min(seg, i))];

  const positions = new Float32Array(n * n * 3);
  const normals = new Float32Array(n * n * 3);
  const uvs = new Float32Array(n * n * 2);
  const colors = new Float32Array(n * n * 3);
  const indices = new Uint32Array(seg * seg * 6);

  const c1 = new THREE.Color(opts.color || '#4b6333');
  const c2 = new THREE.Color(opts.color2 || '#72613b');
  const earth = new THREE.Color('#6f6048');
  const tmpC = new THREE.Color();

  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      const x = -half + i * step;
      const z = -half + j * step;
      const y = heights[k];
      positions[k * 3] = x;
      positions[k * 3 + 1] = y;
      positions[k * 3 + 2] = z;

      const dx = at(i + 1, j) - at(i - 1, j);
      const dz = at(i, j + 1) - at(i, j - 1);
      const len = Math.hypot(dx, 2 * step, dz) || 1;
      const nx = -dx / len;
      const ny = (2 * step) / len;
      const nz = -dz / len;
      normals[k * 3] = nx;
      normals[k * 3 + 1] = ny;
      normals[k * 3 + 2] = nz;

      uvs[k * 2] = ((i / seg) * size) / 4;
      uvs[k * 2 + 1] = ((j / seg) * size) / 4;

      const m = fbm3D(x / Math.max(6, size * 0.45), 0.5, z / Math.max(6, size * 0.45), {
        octaves: 2,
        roughness: 0.5,
        seed: seed * 7 + 91,
      });
      const fine = fbm3D(x / 2.3, 0.2, z / 2.3, { octaves: 1, seed: seed * 3 + 17 }) - 0.5;
      tmpC.copy(c1).lerp(c2, sceneSmooth01(0.25, 0.8, m) * variation);
      if (ny < 0.82) {
        tmpC.lerp(earth, sceneSmooth01(0.82, 0.58, ny) * 0.55);
      }
      tmpC.multiplyScalar(1 + fine * 0.16);
      colors[k * 3] = Math.max(0, Math.min(1, tmpC.r));
      colors[k * 3 + 1] = Math.max(0, Math.min(1, tmpC.g));
      colors[k * 3 + 2] = Math.max(0, Math.min(1, tmpC.b));
    }
  }

  let q = 0;
  for (let j = 0; j < seg; j++) {
    for (let i = 0; i < seg; i++) {
      const a = j * n + i;
      const b = a + 1;
      const c = a + n;
      const d = c + 1;
      indices[q++] = a;
      indices[q++] = c;
      indices[q++] = b;
      indices[q++] = b;
      indices[q++] = c;
      indices[q++] = d;
    }
  }

  const baseMat = opts.material
    ? { ...opts.material }
    : defaultMaterial('Terrain', '#ffffff', {
        id: `terrain_${seed}_${opts.color || '#4b6333'}_${opts.color2 || '#72613b'}`,
        vertexColors: true,
        roughness: 0.92,
        metalness: 0,
      });

  const geo: GeoSet = {
    meshes: [
      {
        positions,
        normals,
        uvs,
        colors,
        indices,
        material: baseMat,
        attributes: {},
        partName: 'Terrain',
      },
    ],
    curves: null,
    points: null,
    instances: [],
  };

  return opts.material ? setMaterialGeoSet(geo, opts.material) : geo;
}

export interface ScatterOnSurfaceOpts {
  enabled?: boolean;
  density?: number;
  seed?: number;
  minScale?: number;
  maxScale?: number;
  spacing?: number;
  maxSlope?: number;
  align?: number;
  sink?: number;
  clump?: number;
  clumpScale?: number;
  minHeight?: number;
  maxHeight?: number;
  maxCount?: number;
}

export function scatterOnSurface(
  terrain: GeoSet,
  asset: GeoSet,
  opts: ScatterOnSurfaceOpts = {},
  selection?: any
): { geometry: GeoSet; points: GeoSet } {
  const enabled = opts.enabled !== false;
  const density = Math.max(0, opts.density ?? 1.2);
  const maxCount = Math.max(1, Math.min(800, Math.round(opts.maxCount ?? 60)));
  const hasAsset = asset.meshes.length > 0 || asset.instances.length > 0;
  if (!enabled || terrain.meshes.length === 0 || !hasAsset || density <= 0) {
    return { geometry: emptyGeoSet(), points: emptyGeoSet() };
  }

  const seed = Math.floor(opts.seed ?? 1);
  const rng = mulberry32(seed * 7919 + 31);
  const minScale = Math.max(0.05, opts.minScale ?? 0.8);
  const maxScale = Math.max(minScale, opts.maxScale ?? 1.25);
  const spacing = Math.max(0, opts.spacing ?? 1.6);
  const maxSlopeDeg = Math.max(0, Math.min(90, opts.maxSlope ?? 35));
  const minNy = Math.cos((maxSlopeDeg * Math.PI) / 180);
  const align = Math.max(0, Math.min(1, opts.align ?? 0.2));
  const sink = Math.max(0, opts.sink ?? 0.05);
  const clump = Math.max(0, Math.min(1, opts.clump ?? 0.3));
  const clumpScale = Math.max(0.5, opts.clumpScale ?? 8);
  const minHeight = opts.minHeight ?? -100;
  const maxHeight = opts.maxHeight ?? 100;
  const selField = selection !== undefined ? toBoolField(selection, true) : null;

  interface TriRef {
    mesh: GeoMesh;
    i0: number;
    i1: number;
    i2: number;
    area: number;
    cumArea: number;
  }

  const tris: TriRef[] = [];
  let totalArea = 0;

  for (const m of terrain.meshes) {
    const pos = m.positions;
    const idx = m.indices;
    for (let t = 0; t + 2 < idx.length; t += 3) {
      const i0 = idx[t];
      const i1 = idx[t + 1];
      const i2 = idx[t + 2];
      const ax = pos[i1 * 3] - pos[i0 * 3];
      const ay = pos[i1 * 3 + 1] - pos[i0 * 3 + 1];
      const az = pos[i1 * 3 + 2] - pos[i0 * 3 + 2];
      const bx = pos[i2 * 3] - pos[i0 * 3];
      const by = pos[i2 * 3 + 1] - pos[i0 * 3 + 1];
      const bz = pos[i2 * 3 + 2] - pos[i0 * 3 + 2];
      const cx = ay * bz - az * by;
      const cy = az * bx - ax * bz;
      const cz = ax * by - ay * bx;
      const area = Math.hypot(cx, cy, cz) * 0.5;
      if (area <= 1e-8) continue;
      totalArea += area;
      tris.push({ mesh: m, i0, i1, i2, area, cumArea: totalArea });
    }
  }

  if (tris.length === 0 || totalArea <= 1e-6) {
    return { geometry: emptyGeoSet(), points: emptyGeoSet() };
  }

  const targetCount = Math.min(Math.max(1, Math.round((totalArea / 100) * density)), maxCount);
  const maxDraws = targetCount * 8;
  const cellSize = spacing > 0.001 ? spacing : 1;
  const spacingSq = spacing * spacing;
  const grid = new Map<string, [number, number][]>();

  const instances: GeoInstanceItem[] = [];
  const pPos: number[] = [];
  const pNor: number[] = [];
  const pRot: number[] = [];
  const pScl: number[] = [];
  const pRad: number[] = [];
  const pId: number[] = [];

  for (let draw = 0; draw < maxDraws && instances.length < targetCount; draw++) {
    const r = rng() * totalArea;
    let lo = 0;
    let hi = tris.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tris[mid].cumArea < r) lo = mid + 1;
      else hi = mid;
    }
    const tr = tris[lo];
    let r1 = Math.sqrt(rng());
    let r2 = rng();
    const w0 = 1 - r1;
    const w1 = r1 * (1 - r2);
    const w2 = r1 * r2;

    const pos = tr.mesh.positions;
    const x = pos[tr.i0 * 3] * w0 + pos[tr.i1 * 3] * w1 + pos[tr.i2 * 3] * w2;
    const y = pos[tr.i0 * 3 + 1] * w0 + pos[tr.i1 * 3 + 1] * w1 + pos[tr.i2 * 3 + 1] * w2;
    const z = pos[tr.i0 * 3 + 2] * w0 + pos[tr.i1 * 3 + 2] * w1 + pos[tr.i2 * 3 + 2] * w2;

    if (y < minHeight || y > maxHeight) continue;

    let nx = 0;
    let ny = 1;
    let nz = 0;
    if (tr.mesh.normals) {
      const nrm = tr.mesh.normals;
      nx = nrm[tr.i0 * 3] * w0 + nrm[tr.i1 * 3] * w1 + nrm[tr.i2 * 3] * w2;
      ny = nrm[tr.i0 * 3 + 1] * w0 + nrm[tr.i1 * 3 + 1] * w1 + nrm[tr.i2 * 3 + 1] * w2;
      nz = nrm[tr.i0 * 3 + 2] * w0 + nrm[tr.i1 * 3 + 2] * w1 + nrm[tr.i2 * 3 + 2] * w2;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      nx /= nLen;
      ny /= nLen;
      nz /= nLen;
    } else {
      const ax = pos[tr.i1 * 3] - pos[tr.i0 * 3];
      const ay = pos[tr.i1 * 3 + 1] - pos[tr.i0 * 3 + 1];
      const az = pos[tr.i1 * 3 + 2] - pos[tr.i0 * 3 + 2];
      const bx = pos[tr.i2 * 3] - pos[tr.i0 * 3];
      const by = pos[tr.i2 * 3 + 1] - pos[tr.i0 * 3 + 1];
      const bz = pos[tr.i2 * 3 + 2] - pos[tr.i0 * 3 + 2];
      nx = ay * bz - az * by;
      ny = az * bx - ax * bz;
      nz = ax * by - ay * bx;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      nx /= nLen;
      ny /= nLen;
      nz /= nLen;
    }

    if (ny < minNy) continue;

    if (clump > 0.001) {
      const cv = fbm3D(x / clumpScale, 0.5, z / clumpScale, {
        octaves: 2,
        roughness: 0.55,
        seed: seed + 17,
      });
      if (cv < clump * 0.65) continue;
    }

    if (selField) {
      const uv = tr.mesh.uvs
        ? ([
            tr.mesh.uvs[tr.i0 * 2] * w0 + tr.mesh.uvs[tr.i1 * 2] * w1 + tr.mesh.uvs[tr.i2 * 2] * w2,
            tr.mesh.uvs[tr.i0 * 2 + 1] * w0 + tr.mesh.uvs[tr.i1 * 2 + 1] * w1 + tr.mesh.uvs[tr.i2 * 2 + 1] * w2,
          ] as [number, number])
        : ([0, 0] as [number, number]);
      if (
        !selField.eval({
          index: instances.length,
          count: targetCount,
          position: [x, y, z],
          normal: [nx, ny, nz],
          uv,
        })
      ) {
        continue;
      }
    }

    if (spacing > 0.001) {
      const gx = Math.floor(x / cellSize);
      const gz = Math.floor(z / cellSize);
      let tooClose = false;
      for (let dz = -1; dz <= 1 && !tooClose; dz++) {
        for (let dx = -1; dx <= 1 && !tooClose; dx++) {
          const bucket = grid.get(`${gx + dx},${gz + dz}`);
          if (!bucket) continue;
          for (const [px, pz] of bucket) {
            const ddx = x - px;
            const ddz = z - pz;
            if (ddx * ddx + ddz * ddz < spacingSq) {
              tooClose = true;
              break;
            }
          }
        }
      }
      if (tooClose) continue;
      const key = `${gx},${gz}`;
      const bucket = grid.get(key);
      if (bucket) bucket.push([x, z]);
      else grid.set(key, [[x, z]]);
    }

    const s = minScale + rng() * (maxScale - minScale);
    const yaw = rng() * Math.PI * 2;
    const alignRot = align > 0.001 ? alignEulerToVector('Y', [nx, ny, nz], 'auto', align) : ([0, 0, 0] as Vec3);
    const rot = composeEulers(alignRot, [0, yaw, 0]);
    const id = instances.length;

    instances.push({
      geo: asset,
      position: [x, y - sink, z],
      rotation: rot,
      scale: [s, s, s],
      id,
    });

    pPos.push(x, y, z);
    pNor.push(nx, ny, nz);
    pRot.push(rot[0], rot[1], rot[2]);
    pScl.push(s, s, s);
    pRad.push(Math.max(0.1, spacing * 0.5));
    pId.push(id);
  }

  const geoPoints: GeoPoints = {
    positions: new Float32Array(pPos),
    normals: new Float32Array(pNor),
    rotations: new Float32Array(pRot),
    scales: new Float32Array(pScl),
    radii: new Float32Array(pRad),
    ids: new Int32Array(pId),
    attributes: {},
  };

  return {
    geometry: { meshes: [], curves: null, points: null, instances },
    points: { meshes: [], curves: null, points: geoPoints, instances: [] },
  };
}

export interface SeasonClimateOpts {
  autumnHue?: string;
  snowColor?: string;
  snowSlope?: number;
}

export function applySeasonClimate(
  geo: GeoSet,
  season: number,
  snow: number,
  opts: SeasonClimateOpts = {}
): GeoSet {
  const sAmt = Math.max(0, Math.min(1, season));
  const snAmt = Math.max(0, Math.min(1, snow));
  if (sAmt <= 0.001 && snAmt <= 0.001) return geo;

  const autumnC = new THREE.Color(opts.autumnHue || '#c86a24');
  const winterC = new THREE.Color('#7f8a90');
  const snowC = new THREE.Color(opts.snowColor || '#eef4fa');
  const snowSlope = Math.max(0.05, Math.min(0.95, opts.snowSlope ?? 0.55));
  const snowEdge = Math.min(0.99, snowSlope + 0.25);

  const memo = new Map<GeoSet, GeoSet>();

  const processSet = (src: GeoSet, depth: number): GeoSet => {
    if (depth > 8) return src;
    const cached = memo.get(src);
    if (cached) return cached;

    const meshes = src.meshes.map((m) => {
      if (m.material.threeMaterial) return m;
      const cloned = cloneGeoMesh(m);
      const vc = cloned.positions.length / 3;
      const baseC = new THREE.Color(cloned.material.color || '#888888');
      const cols =
        cloned.colors && cloned.colors.length === vc * 3
          ? cloned.colors
          : new Float32Array(vc * 3);
      if (!cloned.colors || cloned.colors.length !== vc * 3) {
        for (let i = 0; i < vc; i++) {
          cols[i * 3] = baseC.r;
          cols[i * 3 + 1] = baseC.g;
          cols[i * 3 + 2] = baseC.b;
        }
      }
      const nrm = cloned.normals;
      for (let i = 0; i < vc; i++) {
        let r = cols[i * 3];
        let g = cols[i * 3 + 1];
        let b = cols[i * 3 + 2];

        if (sAmt > 0.001 && g > r * 1.04 && g > b * 1.02) {
          if (sAmt <= 0.5) {
            const t = sAmt * 2;
            const lum = 0.35 + (r + g + b) * 0.35;
            r = r + (autumnC.r * lum - r) * t;
            g = g + (autumnC.g * lum - g) * t;
            b = b + (autumnC.b * lum - b) * t;
          } else {
            const t = (sAmt - 0.5) * 2;
            const lum = 0.3 + (r + g + b) * 0.32;
            const ar = autumnC.r * lum;
            const ag = autumnC.g * lum;
            const ab = autumnC.b * lum;
            r = ar + (winterC.r * lum - ar) * t;
            g = ag + (winterC.g * lum - ag) * t;
            b = ab + (winterC.b * lum - ab) * t;
          }
        }

        if (snAmt > 0.001) {
          const ny = nrm ? nrm[i * 3 + 1] : 0;
          if (ny > snowSlope) {
            const f = sceneSmooth01(snowSlope, snowEdge, ny) * snAmt;
            r = r + (snowC.r - r) * f;
            g = g + (snowC.g - g) * f;
            b = b + (snowC.b - b) * f;
          }
        }

        cols[i * 3] = Math.max(0, Math.min(1, r));
        cols[i * 3 + 1] = Math.max(0, Math.min(1, g));
        cols[i * 3 + 2] = Math.max(0, Math.min(1, b));
      }
      cloned.colors = cols;
      cloned.material = {
        ...cloned.material,
        color: '#ffffff',
        vertexColors: true,
        id: `${cloned.material.id}_sc_${Math.round(sAmt * 100)}_${Math.round(snAmt * 100)}`,
      };
      return cloned;
    });

    const instances = src.instances.map((it) => ({
      ...it,
      geo: processSet(it.geo, depth + 1),
    }));

    const out: GeoSet = {
      meshes,
      curves: src.curves,
      points: src.points,
      instances,
      skeleton: src.skeleton,
    };
    memo.set(src, out);
    return out;
  };

  return processSet(geo, 0);
}

export function arrangeGeometryList(
  items: GeoSet[],
  layout: 'row' | 'grid' | 'ring' = 'row',
  spacing = 3.2
): GeoSet {
  const valid = items.filter((g) => g.meshes.length > 0 || g.instances.length > 0);
  if (valid.length === 0) return emptyGeoSet();
  const gap = Math.max(0.25, spacing);
  const meta = valid.map((geo) => {
    const bb = computeBoundingBox(geo);
    const w = Math.max(0.4, bb.max[0] - bb.min[0]);
    const d = Math.max(0.4, bb.max[2] - bb.min[2]);
    return { geo, w, d, minY: bb.min[1] };
  });

  const instances: GeoInstanceItem[] = [];
  if (layout === 'grid') {
    const cols = Math.ceil(Math.sqrt(meta.length));
    const rows = Math.ceil(meta.length / cols);
    const maxDim = Math.max(...meta.map((m) => Math.max(m.w, m.d)));
    const cell = maxDim * 0.5 + gap;
    for (let i = 0; i < meta.length; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const x = (c - (cols - 1) * 0.5) * cell;
      const z = (r - (rows - 1) * 0.5) * cell;
      instances.push({
        geo: meta[i].geo,
        position: [x, 0, z],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        id: i,
      });
    }
  } else if (layout === 'ring') {
    const radius = Math.max(gap, (meta.length * gap) / (Math.PI * 2));
    for (let i = 0; i < meta.length; i++) {
      const a = (i / meta.length) * Math.PI * 2;
      instances.push({
        geo: meta[i].geo,
        position: [Math.cos(a) * radius, 0, Math.sin(a) * radius],
        rotation: [0, -a + Math.PI * 0.5, 0],
        scale: [1, 1, 1],
        id: i,
      });
    }
  } else {
    const totalW =
      meta.reduce((sum, m) => sum + m.w, 0) + gap * Math.max(0, meta.length - 1);
    let cursor = -totalW * 0.5;
    for (let i = 0; i < meta.length; i++) {
      const x = cursor + meta[i].w * 0.5;
      cursor += meta[i].w + gap;
      instances.push({
        geo: meta[i].geo,
        position: [x, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        id: i,
      });
    }
  }

  return { meshes: [], curves: null, points: null, instances };
}

export { cloneGeoCurves, cloneGeoPoints, cloneGeoMesh, defaultFieldContext };
export type { GeoField };
