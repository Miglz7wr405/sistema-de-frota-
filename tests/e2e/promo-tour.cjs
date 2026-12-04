// Visita à app para o vídeo publicitário (parte 2, lado do patrão): ecrãs em alta resolução e DUAS gravações em movimento
// (ecrã do motorista e página da viagem no painel) enquanto o camião anda pela estrada REAL Quelimane → Beira e atravessa um distrito.
// GPS EMULADO a ~150 km/h, mostrado em câmara rápida no vídeo. Grava um ecrã de cada vez (mais imagens por segundo). Sem chaves, sem Plataforma, sem pagamentos.
// uso: bash scripts/promo-video.sh  → test-results/promo/
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const B = process.env.E2E_BASE ?? 'http://localhost:4173';
const OUT = path.resolve('test-results/promo') + '/';
const DPR = 2, VP = { width: 400, height: 860 };
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const fx = JSON.parse(fs.readFileSync('tests/e2e/fixtures/rotas-reais.json', 'utf8'));
const decode = (s) => { let i = 0, lat = 0, lng = 0; const out = []; while (i < s.length) { for (const k of [0, 1]) { let r = 0, sh = 0, b; do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32); const d = r & 1 ? ~(r >> 1) : r >> 1; if (k === 0) lat += d; else lng += d; } out.push([lng / 1e5, lat / 1e5]); } return out; };
const hav = (a, b) => { const R = 6371000, r = Math.PI / 180, dLat = (b[1] - a[1]) * r, dLng = (b[0] - a[0]) * r; const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLng / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const coords = decode(fx.rotas[0].polyline); const cum = [0]; for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + hav(coords[i - 1], coords[i]));
const at = (m) => { let i = 1; while (i < cum.length - 1 && cum[i] < m) i++; const f = (m - cum[i - 1]) / Math.max(1e-9, cum[i] - cum[i - 1]); const a = coords[i - 1], b = coords[i]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; };
const shot = (p, name) => p.screenshot({ path: OUT + name + '.png' });
const log = (...a) => console.log('[promo]', ...a);
// toque visível nas gravações (só nesta visita): um círculo azul onde o dedo toca
const TAPS = `addEventListener('pointerdown', (e) => { const d = document.createElement('div');
  d.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;left:' + (e.clientX - 24) + 'px;top:' + (e.clientY - 24) + 'px;width:48px;height:48px;border-radius:50%;background:rgba(23,105,232,.35);border:3px solid #1769E8;transition:transform .5s ease-out,opacity .5s ease-out';
  document.documentElement.appendChild(d); requestAnimationFrame(() => requestAnimationFrame(() => { d.style.transform = 'scale(1.9)'; d.style.opacity = '0'; })); setTimeout(() => d.remove(), 700); }, true);`;
const typeIn = async (loc, txt) => { await loc.click(); await loc.pressSequentially(txt, { delay: 75 }); };
const tapOn = async (loc) => { await loc.scrollIntoViewIfNeeded(); await loc.page().waitForTimeout(350); await loc.click(); };
const scrollSlow = async (pg, px, steps = 30) => { for (let i = 0; i < steps; i++) { await pg.mouse.wheel(0, px / steps); await pg.waitForTimeout(60); } };

/** Gravação de ecrã por CDP (frames na resolução do ecrã, com o tempo de cada frame). */
async function recorder(page, name) {
  const dir = OUT + name + '/'; fs.mkdirSync(dir, { recursive: true });
  const cdp = await page.context().newCDPSession(page); const frames = [];
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    const f = `${dir}f${String(frames.length).padStart(5, '0')}.jpg`; fs.writeFileSync(f, Buffer.from(data, 'base64'));
    frames.push({ f, t: metadata.timestamp }); try { await cdp.send('Page.screencastFrameAck', { sessionId }); } catch { /* fechado */ }
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: VP.width * DPR, maxHeight: VP.height * DPR, everyNthFrame: 1 });
  return { frames, async stop() { await cdp.send('Page.stopScreencast').catch(() => {}); fs.writeFileSync(dir + 'frames.json', JSON.stringify(frames)); return frames; } };
}

(async () => {
  const browser = await chromium.launch();
  const [lng0, lat0] = at(0);
  const owner = await browser.newContext({ viewport: VP, deviceScaleFactor: DPR, geolocation: { latitude: lat0, longitude: lng0, accuracy: 8 }, permissions: ['geolocation'] });
  await owner.addInitScript(TAPS);
  const p = await owner.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const api = (url, method = 'POST', body = {}) => p.evaluate(async ([u, m, b]) => { const r = await fetch(u, { method: m, headers: { 'content-type': 'application/json' }, body: m === 'GET' ? undefined : JSON.stringify(b) }); return r.json(); }, [url, method, body]);

  // 9. criar conta
  await p.goto(B + '/register'); await p.waitForTimeout(1200);
  const gReg = await recorder(p, 'g-registo'); await p.waitForTimeout(800);
  // conta nova (ADR-032): nome, número de telefone (+258), "Criar uma palavra-passe" e número de BI
  await typeIn(p.getByLabel('Nome completo'), 'Carlos Mondlane'); await typeIn(p.getByLabel('Número de telefone'), '84 734 2190');
  await typeIn(p.getByLabel('Criar uma palavra-passe'), 'segredo-123'); await typeIn(p.getByLabel('Número de BI'), '110102734219B');
  await p.waitForTimeout(300); await shot(p, 'p09-registo');
  await tapOn(p.getByRole('button', { name: 'Criar conta' })); await p.waitForURL('**/app/dashboard');
  await p.waitForTimeout(2500); await gReg.stop();

  // 11. registar camião
  await p.goto(B + '/app/vehicles'); await p.waitForTimeout(1200);
  const gc = await recorder(p, 'g-camiao'); await p.waitForTimeout(800);
  await tapOn(p.getByRole('button', { name: 'Adicionar camião' }).first());
  await typeIn(p.getByLabel('Matrícula'), 'AFG 734 MP'); await typeIn(p.getByLabel('Marca'), 'Scania');
  await p.waitForTimeout(400); await shot(p, 'p11-camiao');
  await tapOn(p.getByRole('button', { name: 'Guardar' })); await p.getByText('AFG 734 MP').first().waitFor();
  await p.waitForTimeout(1500); await gc.stop();

  // 12. registar motorista (nome como no BI, telefone, BI) e 14. link + PIN para o WhatsApp
  await p.goto(B + '/app/drivers'); await p.waitForTimeout(1200);
  const gm = await recorder(p, 'g-motorista'); await p.waitForTimeout(800);
  await tapOn(p.getByRole('button', { name: 'Adicionar motorista' }).first());
  await typeIn(p.getByLabel('Nome').first(), 'Joaquim Sitoe'); await typeIn(p.getByLabel('Telefone'), '843456789'); await typeIn(p.getByLabel('N.º do BI'), '110100345678B');
  await p.waitForTimeout(400); await shot(p, 'p12-motorista');
  await tapOn(p.getByRole('button', { name: 'Guardar' }));
  await p.getByText('Joaquim Sitoe').first().waitFor(); await p.waitForTimeout(1500); await gm.stop();
  await p.getByText('Joaquim Sitoe').first().click();
  await p.getByRole('button', { name: 'Gerar link e PIN' }).click();
  await p.getByLabel('PIN (4 a 6 dígitos)').fill('2580');
  await p.getByRole('button', { name: 'Gerar link e PIN' }).last().click();
  const link = await p.locator('input[readonly]').inputValue();
  await p.waitForTimeout(500); await shot(p, 'p14-link-motorista');

  // 13. criar a viagem
  await p.goto(B + '/app/trips/new'); await p.waitForTimeout(1500);
  const gv = await recorder(p, 'g-viagem'); await p.waitForTimeout(800);
  const pick = async (idx, txt, opt) => { const i = p.getByPlaceholder('Escreva o nome da localidade').nth(idx); await typeIn(i, txt); await p.waitForTimeout(500); await tapOn(p.getByRole('button', { name: new RegExp('^' + opt) }).first()); };
  await pick(0, 'Quel', 'Quelimane'); await pick(1, 'Beir', 'Beira');
  await typeIn(p.getByLabel(/^Carga/), '30 t de cimento');
  await p.waitForTimeout(1200); await shot(p, 'p13-viagem');
  await tapOn(p.getByRole('button', { name: 'Só guardar' }));
  await p.waitForURL(/\/app\/trips\/[0-9a-f-]{36}$/); const tripUrl = p.url(); const tripId = tripUrl.split('/').pop();
  await p.waitForSelector('.maplibregl-canvas'); await p.waitForTimeout(3500); await scrollSlow(p, 500); await p.waitForTimeout(1500);
  await gv.stop(); await p.evaluate(() => window.scrollTo(0, 0));
  // link e código para o cliente ANTES de o motorista começar (o motorista vê o "ID da viagem")
  await p.getByRole('button', { name: 'Criar link para o cliente' }).click();
  await p.getByText(/FT-/).first().waitFor();
  const shareCode = (await p.getByText(/FT-[A-Z0-9]{4}-[A-Z0-9]{4}/).first().innerText()).match(/FT-[A-Z0-9]{4}-[A-Z0-9]{4}/)[0];
  log('código', shareCode);

  // ponto de partida da gravação: ~1,2 km antes de um distrito que tenha uma localidade perto (zoom + "Agora em …")
  const det = await api(`/api/trips/${tripId}`, 'GET');
  const ds = (det.districts ?? []).filter((d) => d.km > 8 && d.km < 300);
  const places = (det.places ?? []).filter((x) => x.importance >= 2).map((x) => x.km_from_origin);
  const target = ds.find((d) => places.some((k) => Math.abs(k - d.km) < 3)) ?? ds[0];
  if (!target) throw new Error('sem distritos na rota: ' + JSON.stringify(det.districts));
  // ~150 km/h (limite do servidor: 160): gravado em tempo real e mostrado acelerado no vídeo (o velocímetro fica fora do enquadramento)
  const START_M = Math.max(0, (target.km - 3.0) * 1000); let V = 150 / 3.6; const WARM_S = 30, RUN_S = 150, TRACK_S = 70, PANEL_S = 100;
  log('distrito alvo', target.name, 'km', target.km);

  // motorista: entra com o link e o PIN, inicia a viagem (GPS liga sozinho)
  const [ls, as] = at(START_M);
  const drvCtx = await browser.newContext({ viewport: VP, deviceScaleFactor: DPR, geolocation: { latitude: as, longitude: ls, accuracy: 6 }, permissions: ['geolocation'] });
  await drvCtx.addInitScript(TAPS);
  const d = await drvCtx.newPage(); d.on('pageerror', (e) => errs.push('[motorista] ' + e.message));
  await d.goto(link.replace(/^https?:\/\/[^/]+/, B));
  await d.evaluate(() => localStorage.setItem('if_assist_cycle', '9999,9999')); // sem "Está aí?" durante a gravação
  await d.getByLabel('Introduza o seu PIN').fill('2580'); await d.waitForTimeout(300); await shot(d, 'v-pin');
  await d.getByRole('button', { name: 'Entrar' }).click();
  await d.getByRole('button', { name: 'Iniciar viagem' }).waitFor(); await d.waitForTimeout(2500); await shot(d, 'v-iniciar');
  await d.getByRole('button', { name: 'Iniciar viagem' }).click();
  await d.getByText(/GPS a enviar/).first().waitFor({ timeout: 20000 });
  await d.mouse.click(200, 120); // toque: deixa a voz falar
  // aquecer (o motor do telemóvel fica a par da rota) e recarregar: o ecrã começa limpo, sem avisos acumulados
  let m = START_M;
  const drive = async (secs, onTick) => { const t = Date.now(); while ((Date.now() - t) / 1000 < secs) { m += V; const [lng, lat] = at(m); await drvCtx.setGeolocation({ latitude: lat, longitude: lng, accuracy: 6 }); await d.waitForTimeout(1000); if (onTick) await onTick(); } };
  await drive(WARM_S);
  await d.reload(); await d.getByText(/GPS a enviar/).first().waitFor({ timeout: 20000 }); await d.mouse.click(200, 120);
  await d.waitForSelector('.maplibregl-canvas', { timeout: 15000 });
  await d.evaluate(() => { const c = document.querySelector('.maplibregl-canvas').closest('.card'); window.scrollTo(0, c.getBoundingClientRect().top + window.scrollY - 250); });
  await p.goto(B + '/app/vehicles'); // o painel fica num ecrã leve enquanto se grava o motorista

  // 15a. gravar o ecrã do motorista (passa o distrito: "Falta pouco…" e "Chegou ao distrito de …", zoom ao chegar a uma localidade)
  const events = []; let lastCap = '';
  const r1 = await recorder(d, 'clip-motorista'); const t0 = Date.now();
  await drive(RUN_S, async () => {
    const cap = await d.locator('[data-testid=copiloto-texto]').first().innerText({ timeout: 300 }).catch(() => '');
    if (cap && cap !== lastCap) { lastCap = cap; events.push({ s: (Date.now() - t0) / 1000, km: m / 1000, text: cap }); log('aviso', ((Date.now() - t0) / 1000).toFixed(1), cap); }
  });
  await r1.stop();

  // 15c. página do cliente: mete o código e vê o camião a andar (sem conta)
  const cctx = await browser.newContext({ viewport: VP, deviceScaleFactor: DPR }); const cp = await cctx.newPage(); cp.on('pageerror', (e) => errs.push('[cliente] ' + e.message));
  await cp.goto(B + '/track'); await cp.getByPlaceholder('FT-XXXX-XXXX').fill(shareCode); await cp.waitForTimeout(300); await shot(cp, 'v-track-codigo');
  await cp.getByRole('button', { name: 'Acompanhar' }).click(); await cp.waitForSelector('.maplibregl-canvas', { timeout: 20000 });
  await drive(6);
  const r3 = await recorder(cp, 'clip-cliente'); const t2 = Date.now();
  await drive(TRACK_S);
  await r3.stop(); await cctx.close();

  // 15b. gravar a viagem no painel do patrão (camião a andar, km a subir, zoom automático)
  await p.goto(tripUrl); await p.waitForSelector('.maplibregl-canvas'); await p.getByText(/percorridos/).first().waitFor({ timeout: 20000 });
  await p.evaluate(() => window.scrollTo(0, 0));
  await drive(4);
  const r2 = await recorder(p, 'clip-painel'); const t1 = Date.now();
  await drive(PANEL_S);
  await r2.stop();
  await p.goto(B + '/app/live-map'); await p.waitForSelector('.maplibregl-canvas', { timeout: 15000 }); await drive(4);
  const gl = await recorder(p, 'g-mapa'); await drive(40); await gl.stop();
  await p.goto(B + '/app/dashboard'); await p.waitForSelector('.maplibregl-canvas', { timeout: 15000 }); await drive(3);
  const gd = await recorder(p, 'g-dashboard'); await drive(6); await scrollSlow(p, 700, 40); await drive(4); await gd.stop();
  // abranda para uma velocidade normal antes das capturas paradas (motorista, código, mapa ao vivo)
  V = 75 / 3.6; await drive(25);
  fs.writeFileSync(OUT + 'clip-eventos.json', JSON.stringify({ t0, t1, t2, events, target }));
  // motorista: em viagem (velocidade normal), copiloto "Está aí?" e ID da viagem
  await d.evaluate(() => window.scrollTo(0, 0)); await d.waitForTimeout(800); await shot(d, 'v-em-viagem');
  await d.evaluate(() => localStorage.setItem('if_assist_cycle', '9999,4')); await d.reload(); await d.mouse.click(200, 120);
  await d.getByTestId('copiloto-estou-aqui').waitFor({ timeout: 30000 });
  await d.getByTestId('copiloto').evaluate((e) => e.scrollIntoView({ block: 'center' })); await d.waitForTimeout(500); await shot(d, 'v-copiloto');
  await d.getByTestId('copiloto-estou-aqui').click(); await d.evaluate(() => localStorage.setItem('if_assist_cycle', '9999,9999'));
  await d.locator('#id-da-viagem').evaluate((e) => e.scrollIntoView({ block: 'center' })); await d.waitForTimeout(600); await shot(d, 'v-id');

  // 16. código para o cliente
  await p.goto(tripUrl); await p.getByText(/FT-/).first().waitFor();
  await p.evaluate(() => { const el = [...document.querySelectorAll('*')].find((x) => /Rastreamento do cliente/.test(x.textContent ?? '') && x.children.length < 30 && x.closest('.card')); el?.closest('.card')?.scrollIntoView({ block: 'start' }); window.scrollBy(0, -70); });
  await p.waitForTimeout(800); await shot(p, 'p16-codigo-cliente');

  // custos (dados de exemplo para o ecrã não ficar vazio)
  const veh = (await api('/api/vehicles', 'GET'))[0];
  await api('/api/expenses', 'POST', { trip_id: tripId, category: 'portagem', amount: 450, note: 'Portagem de Nicoadala' });
  await api('/api/maintenance-records', 'POST', { vehicle_id: veh.id, kind: 'Troca de óleo e filtros', done_at: new Date().toISOString().slice(0, 10), odometer_km: 184000, workshop: 'Oficina Central', amount: 12800 });

  // alertas de exemplo (BD de demonstração): uma paragem anormal e uma falta de sinal resolvida
  if (process.env.SYSTEM_DATABASE_URL) {
    const pg = require('pg'); const db = new pg.Client({ connectionString: process.env.SYSTEM_DATABASE_URL }); await db.connect();
    const t = (await db.query('select organization_id, vehicle_id, driver_id, code from trips where id = $1', [tripId])).rows[0];
    await db.query(`insert into alerts (organization_id, kind, severity, status, dedup_key, title, detail, vehicle_id, trip_id, driver_id, opened_at) values
      ($1, 'paragem_anormal', 'alta', 'aberto', 'demo-1', 'Paragem anormal: AFG 734 MP', 'Parado há 32 min perto de Mopeia, fora de uma localidade.', $2, $3, $4, now() - interval '6 minutes'),
      ($1, 'atraso', 'media', 'aberto', 'demo-2', 'Viagem atrasada: ' || $5, 'A chegada prevista passou 40 min da hora planeada.', $2, $3, $4, now() - interval '25 minutes')`,
      [t.organization_id, t.vehicle_id, tripId, t.driver_id, t.code]);
    await db.end();
  }
  // 10. painel, 17. mapa ao vivo, 18. alertas, 19. custos e relatórios
  for (const [u, n, wait] of [['/app/dashboard', 'p10-painel', '.maplibregl-canvas'], ['/app/live-map', 'p17-mapa-ao-vivo', '.maplibregl-canvas'], ['/app/alerts', 'p18-alertas', null], ['/app/costs', 'p19-custos', null], ['/app/reports', 'p19b-relatorios', null]]) {
    await p.goto(B + u); if (wait) await p.waitForSelector(wait, { timeout: 15000 }); await p.waitForTimeout(3500); await shot(p, n);
  }
  // gravações: alertas, custos (abastecimento registado pela interface), relatórios
  await p.goto(B + '/app/alerts'); await p.waitForTimeout(2500);
  const ga = await recorder(p, 'g-alertas'); await p.waitForTimeout(1500); await scrollSlow(p, 600, 40); await p.waitForTimeout(1500); await ga.stop();
  await p.goto(B + '/app/costs'); await p.waitForTimeout(2500);
  const gk = await recorder(p, 'g-custos'); await p.waitForTimeout(1000);
  await tapOn(p.getByRole('button', { name: 'Adicionar' }).first());
  await typeIn(p.getByLabel('Litros'), '320'); await typeIn(p.getByLabel('Valor (MZN)'), '27520'); await typeIn(p.getByLabel('Quilometragem'), '184200'); await typeIn(p.getByLabel('Posto'), 'Galp Quelimane');
  await p.waitForTimeout(500); await tapOn(p.getByRole('button', { name: 'Guardar' }));
  await p.getByText(/27\s?520/).first().waitFor({ timeout: 10000 }).catch(() => {}); await p.waitForTimeout(2500); await gk.stop();
  await p.goto(B + '/app/reports'); await p.waitForTimeout(3000);
  const gr = await recorder(p, 'g-relatorios'); await p.waitForTimeout(1500); await scrollSlow(p, 900, 50); await p.waitForTimeout(1500); await gr.stop();
  // motorista: confirmar entrega (nome, assinatura) — último passo da viagem
  await d.goto(link.replace(/^https?:\/\/[^/]+/, B)); await d.getByRole('button', { name: 'Confirmar entrega' }).waitFor({ timeout: 20000 });
  await d.getByRole('button', { name: 'Confirmar entrega' }).scrollIntoViewIfNeeded(); await d.waitForTimeout(1000);
  const ge = await recorder(d, 'g-entrega'); await d.waitForTimeout(800);
  await tapOn(d.getByRole('button', { name: 'Confirmar entrega' }));
  await typeIn(d.getByLabel('Nome de quem recebeu'), 'Ana Macuácua');
  const cv = await d.locator('canvas.touch-none').boundingBox();
  await d.mouse.move(cv.x + 40, cv.y + cv.height * 0.6); await d.mouse.down();
  for (let i = 0; i <= 40; i++) { const x = cv.x + 40 + i * (cv.width - 80) / 40; const y = cv.y + cv.height * (0.6 - 0.25 * Math.sin(i / 3)); await d.mouse.move(x, y); await d.waitForTimeout(25); }
  await d.mouse.up(); await d.waitForTimeout(600);
  await tapOn(d.getByRole('button', { name: 'Terminar viagem' }));
  await d.waitForTimeout(4000); await ge.stop();
  log('erros de página:', errs.length ? errs.slice(0, 5) : 'nenhum');
  await browser.close();
})().catch((e) => { console.error('[promo] FALHOU', e); process.exit(1); });
