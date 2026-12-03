// Render do anúncio único: Chromium faz seek da timeline GSAP frame a frame; FFmpeg junta e mistura voz + clip real + música com ducking.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs'); const path = require('path');
const fps = Number(process.argv[2] || 60); const out = process.argv[3] || 'anuncio.mp4';
const F = path.join(__dirname, 'final');
(async () => {
  const dir = path.join(F, 'frames'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  await p.goto('file://' + path.join(F, 'index.html')); await p.evaluate(() => window.__ready);
  const dur = await p.evaluate(() => window.__duration); const n = Math.round(dur * fps);
  for (let i = 0; i < n; i++) {
    await p.evaluate((t) => window.__seek(t), i / fps);
    await p.screenshot({ path: path.join(dir, `f${String(i).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 92 });
    if (i % 600 === 0) console.log('frame', i, '/', n);
  }
  await b.close();
  // voz: pausas abertas (+5 s depois de 22,6 s; +2 s depois de 36,7 s; +3 s depois de 41,5 s); clip real "Mopeia" às 23,2 s; música com ducking
  const fc = [
    '[1:a]atrim=0:22.6,asetpts=PTS-STARTPTS,adelay=400|400[a1]',
    '[1:a]atrim=22.6:36.7,asetpts=PTS-STARTPTS,adelay=28000|28000[a2]',
    '[1:a]atrim=36.7:41.5,asetpts=PTS-STARTPTS,adelay=44100|44100[a3]',
    '[1:a]atrim=41.5,asetpts=PTS-STARTPTS,adelay=51900|51900[a4]',
    '[2:a]adelay=23200|23200,volume=1.15[a5]',
    '[a1][a2][a3][a4][a5]amix=inputs=5:normalize=0,aresample=48000,aformat=channel_layouts=stereo,asplit=2[voz][key]',
    '[3:a]aresample=48000,volume=0.32[mus]',
    '[mus][key]sidechaincompress=threshold=0.02:ratio=8:attack=15:release=450[musd]',
    `[voz][musd]amix=inputs=2:normalize=0,atrim=0:${dur},apad,loudnorm=I=-15:TP=-1.5:LRA=9,aresample=48000[a]`,
  ].join(';');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(fps), '-i', path.join(dir, 'f%05d.jpg'),
    '-i', path.join(F, 'narracao.mp3'), '-i', path.join(F, 'assets', 'mopeia-chegou.mp3'), '-i', path.join(F, 'musica.wav'),
    '-filter_complex', fc, '-map', '0:v', '-map', '[a]', '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'medium', '-crf', '19', '-r', String(fps),
    '-c:a', 'aac', '-b:a', '192k', '-ac', '2', '-movflags', '+faststart', path.join(F, out)], { stdio: 'inherit' });
  console.log('pronto', out);
})();
