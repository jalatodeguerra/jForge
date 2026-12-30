import fs from 'node:fs';
import path from 'node:path';
import { readJsonFile, parseJsonFlag } from './args.mjs';
import { invalid } from './contract.mjs';
import { mergeNodes, object, resolveRecipe } from './recipe.mjs';
import { offlineCheck } from './catalog.mjs';

export function preparePatch(file, flags) {
  if (!flags.only) invalid('--only', 'Choose one item or named variant');
  const out = path.resolve(flags.out);
  if (fs.existsSync(out)) invalid('--out', 'Use a new recipe path');
  const doc = readJsonFile(file);
  const base = file === '-' ? process.cwd() : path.dirname(path.resolve(file));
  resolveRecipe(doc, file, flags.only);
  const [id, variantId] = flags.only.split('.');
  const item = doc.items.find(i => i.id === id);
  const target = variantId ? item.variants?.find(v => v.id === variantId) : item.source;
  if (!target) invalid('--only', 'For seeds and default variants, target the item ID');
  if (variantId && (flags.params || flags.texture || flags.preview)) invalid('--only', 'Patch these settings on the item');
  const fields = ['params', 'inputs', 'node-params', 'texture', 'preview'].filter(key => flags[key]);
  if (!fields.length) invalid('patch', 'Provide at least one patch object');
  for (const key of fields) {
    const values = parseJsonFlag(flags[key], '--' + key);
    if (!object(values) || !Object.keys(values).length) invalid('--' + key, 'Expected a non-empty object');
    if (key === 'texture' || key === 'preview') item[key] = { ...item[key], ...values };
    else if (key === 'node-params') target.nodeParams = mergeNodes(target.nodeParams, values);
    else target[key] = { ...target[key], ...values };
  }
  rebase(doc, base, out);
  const jobs = resolveRecipe(doc, out);
  offlineCheck(jobs);
  return {
    jobs,
    write() {
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, JSON.stringify(doc, null, 2) + '\n', { flag: 'wx' });
      return { out, target: flags.only, fields };
    },
  };
}

export function rebase(doc, base, out) {
  // Rebase relative dependencies without modifying any original graphs or kits.
  if (base !== path.dirname(out)) {
    for (const i of doc.items) {
      for (const source of [i.source, ...(i.bindings || []).map(b => b.texture)]) {
        for (const key of ['graphFile', 'kitFile']) {
          if (source[key] && !path.isAbsolute(source[key]))
            source[key] = path.relative(path.dirname(out), path.resolve(base, source[key])).split(path.sep).join('/');
        }
      }
    }
  }
}
