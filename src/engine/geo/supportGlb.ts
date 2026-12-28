import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Support } from './climber';

/** Store only the support triangles. Preserve the authored scene origin, including nested transforms. */
export async function readSupport(file: File): Promise<Support> {
  const manager = new THREE.LoadingManager();
  manager.setURLModifier(url => {
    if (!/^(blob:|data:)/.test(url)) throw new Error('Embed the support buffers in the GLB.');
    return url;
  });
  // Only positions matter. Do not fetch or decode the building's materials.
  const loader = new GLTFLoader(manager).register(() => ({
    name: 'jforge_support', loadMaterial: async () => new THREE.MeshBasicMaterial(),
  }));
  const {scene} = await loader.parseAsync(await file.arrayBuffer(), '');
  scene.updateMatrixWorld(true);
  const positions: number[] = [], indices: number[] = [];
  const v = new THREE.Vector3();
  scene.traverse(obj => {
    if (!(obj instanceof THREE.Mesh)) return;
    const g = obj.geometry;
    const attr = g.attributes.position;
    const start = positions.length/3;
    for (let i=0; i<attr.count; i++) {
      v.fromBufferAttribute(attr,i).applyMatrix4(obj.matrixWorld);
      positions.push(v.x,v.y,v.z);
    }
    for (let i=0; i<(g.index?.count ?? attr.count); i++) indices.push(start + (g.index ? g.index.getX(i) : i));
    g.dispose();
    for (const mat of [obj.material].flat()) {
      for (const map of Object.values(mat)) if (map instanceof THREE.Texture) map.dispose();
      mat.dispose();
    }
  });
  if (!indices.length) throw new Error('No support triangles in this GLB.');
  return {name:file.name, positions, indices};
}
