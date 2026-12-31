// Run after npm run build. A temporary Chromium profile keeps this test out of real projects.
import assert from 'node:assert/strict';
import { HeadlessSession } from '../src/headless.mjs';

const app = new HeadlessSession();
const evaluate = code => app.cdp.evaluate(`(async () => { ${code} })()`);
const state = () => app.call('get_state', { includeGeoGraph: true, includeParams: false });
const library = () => app.call('list_library');
const go = id => evaluate(`await go('${id}')`);

async function inspect(id, expected, excluded) {
  const ui = await evaluate(`
    await until(() => el('#app').dataset.workspace === '${id}' && el('.studio-node-bar'));
    await click('Nodes', '#lib .lib-mode');
    await until(() => el('.node-palette details'));
    const labels = sel => all(sel).map(e => e.textContent.trim());
    const templates = labels('.studio-node-bar select[aria-label="Load modular graph template"] option').slice(1);
    el('#presetSel').click();
    await until(() => el('.pb-drawer'));
    const count = el('.pb-total-badge').textContent;
    el('.pb-drawer [aria-label="Close preset browser"]').click();
    return {
      nodes: labels('.node-palette details button'), templates, count: Number(count),
      panels: ['#lib', '#vp', '#insp'].map(s => all(s).length),
      primary: el('#btnExport').textContent.trim(),
    };
  `);
  assert.deepEqual(ui.panels, [1, 1, 1]);
  assert(ui.nodes.includes(expected), id + ' is missing ' + expected);
  for (const other of excluded) assert(!ui.nodes.includes(other), id + ' leaked ' + other);
  assert.equal(ui.count, ui.templates.length);
  assert.equal(ui.primary, id === 'materials' ? 'Export PBR (.zip)' : 'Export GLB');
  console.log(id, ui.nodes.length, 'nodes,', ui.count, 'templates');
  return ui.templates;
}

try {
  await app.start();
  await evaluate(`
    window.el = s => document.querySelector(s);
    window.all = s => [...document.querySelectorAll(s)];
    window.until = async test => {
      for (let i = 0; i < 120; i++) {
        if (test()) return;
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      throw Error('Timed out waiting for ' + test + ' in ' + document.body.innerText.slice(0, 180));
    };
    window.button = (label, scope = '') => all(scope + ' button').find(e => e.textContent.trim() === label);
    window.click = async (label, scope) => {
      await until(() => button(label, scope));
      button(label, scope).click();
      await Promise.resolve();
    };
    window.go = async id => {
      const selector = '.workspace-switch [data-workspace="' + id + '"]';
      await until(() => el(selector + ':enabled'));
      el(selector).click();
      await until(() => el(selector + '[aria-pressed=true]:enabled'));
    };
    window.enter = (input, value) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    window.firstProject = __ff.lib.projectId;
    window.otherProject = __ff.lib.createProject('Second project');
    __ff.lib.selectProject(firstProject);
    window.chooseProject = async id => {
      const select = el('[aria-label="Active project"]');
      select.value = id;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      await until(() => __ff.lib.projectId === id && el('.workspace-switch [aria-pressed=true]:enabled'));
    };
    await click('Quick Scratchpad');
  `);
  const geometry = await inspect('geometry', 'Tree Skeleton', ['Wood Planks', 'Scatter Layer']);
  assert(geometry.includes('Modular Tree'));
  // Add a material node to a geometry document, then switch without waiting for autosave.
  const mixed = await evaluate(`
    await click('+ Add Node', '.studio-node-bar');
    await until(() => el('.geo-add-menu input'));
    enter(el('.geo-add-menu input'), 'Wood Planks');
    await until(() => el('.geo-add-menu .tex-ctx-search-list'));
    if (el('.geo-add-menu .tex-ctx-item')) throw Error('Unfiltered Add Node search');
    await click('All nodes', '.geo-add-menu');
    await until(() => el('.geo-add-menu .tex-ctx-item'));
    const count = all('.node-palette details button').length;
    el('.geo-add-menu .tex-ctx-item').click();
    await go('materials');
    return count;
  `);
  assert(mixed > 200);
  const materials = await inspect('materials', 'Wood Planks', ['Tree Skeleton', 'Scatter Layer']);
  assert(materials.every(name => name.endsWith(' Material')));
  await evaluate(`
    const shape = el('.workspace-shape');
    shape.value = 'cube';
    shape.dispatchEvent(new Event('change', {bubbles:true}));
    await go('scenes');
  `);
  const scenes = await inspect('scenes', 'Scatter Layer', ['Tree Skeleton', 'Wood Planks']);
  assert(scenes.every(name => name.endsWith(' Scene')));
  assert.equal(new Set([...geometry, ...materials, ...scenes]).size,
    geometry.length + materials.length + scenes.length);
  await evaluate(`
    await click('Top view', '.dock-vp-tools');
    el('.scene-layers button').click();
    await until(() => el('.insp-node-tabs [aria-selected=true]')?.textContent === 'Node');
    await click('Preview', '#segLayout');
    await go('geometry');
  `);
  const tree = await state();
  assert.equal(tree.asset.graphKind, 'asset');
  assert(tree.geoGraph.nodes.some(n => n.data.nodeType === 'tex_planks'));
  await go('materials');
  assert.equal(await evaluate("return el('.workspace-shape').value"), 'cube');
  await evaluate(`
    await until(() => el('#btnUndo:enabled'));
    el('#btnUndo').click();
    await until(() => el('.workspace-shape')?.value === 'sphere');
  `);
  await go('scenes');
  assert.equal(await evaluate("return el('#segLayout .on').textContent"), 'Preview');
  await evaluate("await click('Graph', '#segLayout'); await until(() => button('Perspective', '.dock-vp-tools'))");
  await go('geometry');
  const again = await state();
  assert.equal(tree.asset.id, again.asset.id);
  assert.deepEqual(tree.geoGraph, again.geoGraph);
  assert.equal((await library()).assets.length, 3);

  // Linked Texture Maker records have no asset ID. Switching must not create a duplicate draft.
  const linked = await app.call('create_texture', { name: 'Linked wall', template: 'Brick Wall' });
  await go('materials');
  await evaluate(`
    await click('Edit', '.tex-lib-card');
    await until(() => el('#nameInp').value === 'Linked wall');
    const shape = el('.workspace-shape');
    shape.value = 'cylinder';
    shape.dispatchEvent(new Event('change', {bubbles:true}));
  `);
  await go('geometry');
  await go('materials');
  assert.equal((await state()).geoGraph.linkedTextureId, linked.id);
  assert.equal(await evaluate("return el('.workspace-shape').value"), 'cylinder');
  assert.equal((await library()).assets.length, 3);
  console.log('Mixed graphs, layout, camera, undo and linked texture switching passed');

  // Rendering nested generators for the full scene must not switch Studio into classic mode.
  await evaluate(`
    await click('Scenes', '#lib');
    await click('+ New Scene', '#lib');
    await until(() => el('#nameInp')?.value === 'Forest Scene' && el('#saved')?.textContent === 'Saved');
  `);
  assert.equal(await evaluate("return el('#segLayout .on').textContent"), 'Graph');
  await go('materials');
  await go('scenes');
  assert.equal(await evaluate("return el('#nameInp').value"), 'Forest Scene');
  assert.equal(await evaluate("return el('#segLayout .on').textContent"), 'Graph');
  console.log('Full forest retained Graph view');

  await go('geometry');
  await evaluate("await chooseProject(otherProject); await until(() => el('#saved')?.textContent === 'Saved')");
  const secondTree = await state();
  assert.equal(secondTree.asset.graphKind, 'asset');
  assert.notEqual(secondTree.asset.id, tree.asset.id);
  assert(!secondTree.geoGraph.nodes.some(n => n.data.nodeType === 'tex_planks'));
  await evaluate('await chooseProject(firstProject)');
  assert.equal((await state()).asset.id, tree.asset.id);
  console.log('Project switching kept Geometry active and isolated project documents');
} finally {
  await app.close();
}
