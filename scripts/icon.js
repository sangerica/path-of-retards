// Renders build/icon.svg to PNG. Run after changing the icon: node scripts/icon.js
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
(async () => { const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 512, height: 512 } }), d = path.join(__dirname, '../build');
  await p.setContent(`<body style="margin:0">${fs.readFileSync(d + '/icon.svg', 'utf8').replace('<svg', '<svg width="512" height="512"')}`);
  await p.screenshot({ path: d + '/icon.png', omitBackground: true }); await b.close(); })();
