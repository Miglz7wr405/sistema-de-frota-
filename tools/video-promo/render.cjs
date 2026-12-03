// Render frame a frame: Chromium (Playwright) faz seek da timeline GSAP e tira um JPEG por frame; o FFmpeg junta e mistura o áudio.
// uso: node render.cjs <fps> <saida.mp4> [inicio_s] [fim_s]
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs'); const path = require('path');
const fps = Number(process.argv[2] || 60); const out = process.argv[3] || 'video.mp4';
(async () => {
  const dir = path.join(__dirname, 'frames'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await p.goto('file://' + path.join(__dirname, 'index.html')); await p.evaluate(() => window.__ready);
  const dur = await p.evaluate(() => window.__duration);
  const t0 = Number(process.argv[4] || 0), t1 = Number(process.argv[5] || dur);
  const n = Math.round((t1 - t0) * fps);
  for (let i = 0; i < n; i++) {
    await p.evaluate((t) => window.__seek(t), t0 + i / fps);
    await p.screenshot({ path: path.join(dir, `f${String(i).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 92 });
    if (i % 300 === 0) console.log('frame', i, '/', n);
  }
  await b.close();
  const A = path.join(__dirname, 'assets');
  // narração: até 23,9 s no sítio; o resto atrasado 1,3 s; o clip real "Chegou ao distrito de Mocuba" às 22,95 s
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(fps), '-i', path.join(dir, 'f%05d.jpg'),
    '-i', path.join(A, 'narracao.mp3'), '-i', path.join(A, 'mocuba-chegou.mp3'),
    '-filter_complex', `[1:a]atrim=0:23.9,asetpts=PTS-STARTPTS[a1];[1:a]atrim=23.9,asetpts=PTS-STARTPTS,adelay=25200|25200[a2];[2:a]adelay=22950|22950,volume=1.1[a3];[a1][a2][a3]amix=inputs=3:normalize=0,atrim=${t0}:${t1},asetpts=PTS-STARTPTS,apad,loudnorm=I=-16:TP=-1.5[a]`,
    '-map', '0:v', '-map', '[a]', '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'medium', '-crf', '20', '-r', String(fps),
    '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out], { stdio: 'inherit' });
  console.log('pronto', out);
})();
