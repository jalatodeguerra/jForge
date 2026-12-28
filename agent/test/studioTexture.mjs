import assert from 'node:assert/strict';
import { JForgeClient } from '../src/client.mjs';

const client = new JForgeClient({ mode: 'headless' });
try {
  const { id } = await client.callTool('jforge_create_texture', { name: 'Card test', template: 'Moss' });
  const page = (expr) => client._getHeadless().cdp.evaluate(expr);
  const until = async (expr) => {
    for (let i = 0; i < 150; i++) {
      if (await page(expr)) return;
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    assert.fail('Timed out waiting for ' + expr);
  };
  for (const selector of ['.proj-card.active', '.asset-card-lg[title="Card test"]']) {
    await until(`!!document.querySelector('${selector}')`);
    await page(`document.querySelector('${selector}').click()`);
  }
  const slider = '[data-id="n_clump"] input[aria-label="Scale"]';
  await until(`!!document.querySelector('${slider}')`);
  await page(`(() => {
    const input = document.querySelector('${slider}');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 13);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await until(`__ff.P.geoGraph.nodes.find(n => n.id === 'n_clump').data.params.scale === 13`);
  assert.equal(await page('__ff.P.geoGraph.linkedTextureId'), id);
  await page(`[...document.querySelectorAll('button')].find(x => x.innerText === 'Save to library').click()`);
  await until(`__ff.lib.textures.get('${id}').nodes.find(n => n.id === 'n_clump').data.params.scale === 13`);
  assert.deepEqual(await page('[__ff.lib.textures.size, __ff.lib.listAssets().length]'), [1, 0]);
  console.log('Studio card edit updated the linked texture in place');
} finally {
  await client.close();
}
