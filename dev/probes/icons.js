// Draws the panel icons from the logo (Premiere shows them in the Window › Extensions panel tab) and saves them to assets/.
const fs = require('fs'), path = require('path'), dir = path.join(US.host.extensionDir(), 'assets');
async function draw(size, file) {
  const svg = fs.readFileSync(path.join(dir, file), 'utf8').replace('<svg', `<svg width="${size}" height="${size}"`);
  const img = new Image(); img.src = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64'); await img.decode();
  const c = document.createElement('canvas'); c.width = c.height = size;
  c.getContext('2d').drawImage(img, 0, 0, size, size);
  return c;
}
async function save(c, name) { const b = await new Promise(r => c.toBlob(r, 'image/png')); fs.writeFileSync(path.join(dir, name), Buffer.from(await b.arrayBuffer())); }
await save(await draw(23, 'logo-small.svg'), 'icon-dark.png');
await save(await draw(46, 'logo-small.svg'), 'icon-dark@2x.png');
await save(await draw(256, 'logo.svg'), 'icon-256.png');
return fs.readdirSync(dir);
