const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.goto('file://' + path.join(__dirname, 'index2.html')); await p.evaluate(() => window.__ready);
  const ts = process.argv.slice(2).map(Number);
  for (const t of ts) { await p.evaluate((x) => window.__seek(x), t); await p.screenshot({ path: `still-${t}.jpg`, type: 'jpeg', quality: 70 }); }
  console.log('erros:', errs.length ? errs : 'nenhum'); await b.close();
})();
