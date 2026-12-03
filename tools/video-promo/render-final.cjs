const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs'); const path = require('path');
const fps = 60; const F = path.join(__dirname, 'final');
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
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(fps), '-i', path.join(dir, 'f%05d.jpg'),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'medium', '-crf', '19', '-r', String(fps), path.join(F, 'video3.mp4')], { stdio: 'inherit' });
  console.log('pronto video3.mp4');
})();
// Mistura de som (v3): voz3.wav (narração reordenada) + musica3.wav (musica.py) com ducking + sfx3.wav (sfx.py), faixas em duração completa:
// ffmpeg -i voz3.wav -i musica3.wav -i sfx3.wav -filter_complex "[0:a]apad=whole_dur=71,atrim=0:71,asplit=2[voz][key];
//   [1:a]apad=whole_dur=71,atrim=0:71,volume=0.34[mus];[mus][key]sidechaincompress=threshold=0.02:ratio=7:attack=15:release=400[musd];
//   [2:a]apad=whole_dur=71,atrim=0:71,volume=0.38[sfx];[voz][musd][sfx]amix=inputs=3:normalize=0,loudnorm=I=-15:TP=-1.5:LRA=9[a]" -map "[a]" audio3.wav
// ffmpeg -i video3.mp4 -i audio3.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -shortest -movflags +faststart anuncio.mp4
