// Render frame a frame: Chromium (Playwright) faz seek da timeline GSAP e tira um JPEG por frame; o FFmpeg junta e mistura o áudio.
// uso: node render.cjs <fps> <saida.mp4> [inicio_s] [fim_s]
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs'); const path = require('path');
const fps = Number(process.argv[2] || 60); const out = process.argv[3] || 'video.mp4';
(async () => {
  const dir = path.join(__dirname, 'frames2'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await p.goto('file://' + path.join(__dirname, 'index2.html')); await p.evaluate(() => window.__ready);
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
  // narração 2: pausas abertas depois de 33,0 s (+4 s) e de 38,6 s (+3 s); clip real "Chegou ao distrito de Mopeia" às 34,3 s
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(fps), '-i', path.join(dir, 'f%05d.jpg'),
    '-i', path.join(__dirname, 'assets2', 'narracao2.mp3'), '-i', path.join(__dirname, 'assets2', 'mopeia-chegou.mp3'),
    '-filter_complex', `[1:a]atrim=0:33.0,asetpts=PTS-STARTPTS,adelay=500|500[a1];[1:a]atrim=33.0:38.6,asetpts=PTS-STARTPTS,adelay=37500|37500[a2];[1:a]atrim=38.6,asetpts=PTS-STARTPTS,adelay=46100|46100[a4];[2:a]adelay=34300|34300,volume=1.1[a3];[a1][a2][a4][a3]amix=inputs=4:normalize=0,atrim=${t0}:${t1},asetpts=PTS-STARTPTS,apad,loudnorm=I=-16:TP=-1.5[a]`,
    '-map', '0:v', '-map', '[a]', '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'medium', '-crf', '20', '-r', String(fps),
    '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out], { stdio: 'inherit' });
  console.log('pronto', out);
})();
