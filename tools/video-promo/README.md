# Vídeo publicitário para motoristas (vertical 9:16, 45 s)

Resultado: `docs/video/insightFrota-motoristas-vertical.mp4` (1080×1920, 60 fps).

## Refazer
1. **Capturas em alta resolução:** `E2E_DPR=2.5 E2E_VIDEO=1 E2E_SHOTS=/tmp/shots/ bash scripts/e2e.sh`. Depois copiar `v-pin.png`, `v-iniciar.png`, `08-motorista-em-viagem.png`, `v-copiloto.png` e `v-track.png` para `assets/`.
2. **Outros ficheiros em `assets/`:**
   - `camiao.jpg`: de `public/img/camiao-fundo.webp`;
   - `mocuba-chegou.mp3`: de `public/voz/`;
   - `narracao.mp3`: = `narracao-afonso.mp3`.
3. **Ferramentas:** `npm i gsap@3.12.5 playwright` nesta pasta (ou com `NODE_PATH`).
4. **Imagens-chave para conferir:** `node stills.cjs 2 14 23.5`.
5. **Render:** `node render.cjs 60 saida.mp4`.

## Notas
- A narração é do ElevenLabs, voz "Afonso" (pt-PT), `eleven_multilingual_v2`. Os tempos das cenas estão em `T` no `index.html` e seguem as palavras da narração.
- O clip "Chegou ao distrito de Mocuba" é a gravação real da app (voz Dinis).
- Não aparece nenhuma chave nem nenhum ecrã da Plataforma.

## Parte 2 (patrão, dentro da app) e vídeo completo
- **Captura:** `bash scripts/promo-video.sh` cria `test-results/promo/`. É uma visita automática com rotas reais, mapa real e GPS emulado; grava os clips do motorista e do painel em movimento.
- **Preparar `assets2/`:**
  - os PNG de `test-results/promo`;
  - `narracao2.mp3` (= `narracao2-afonso.mp3`);
  - `mopeia-chegou.mp3`;
  - `clips.js`, com as listas de frames, a janela e a velocidade da câmara rápida (ver o histórico da sessão).
- **Render:** `node render2.cjs 60 parte2.mp4`.
- **Juntar:** `ffmpeg -i insightFrota-motoristas-vertical.mp4 -i parte2.mp4 -filter_complex "[0:v][1:v]xfade=transition=fade:duration=0.5:offset=45.0[v];[0:a][1:a]acrossfade=d=0.5[a]" -map "[v]" -map "[a]" insightFrota-video-completo.mp4`
- **Resultado:** `docs/video/insightFrota-video-completo.mp4` (1080×1920, 60 fps, 1 min 56 s). Os clips em movimento estão acelerados (5× e 7×), e o vídeo diz isso no selo "▶▶".

## ANÚNCIO FINAL (o que vale): `docs/video/insightFrota-anuncio.mp4`
Um só anúncio de 73,5 s, na ordem: **motorista** (link e PIN → Iniciar viagem → voz dos distritos → "Está aí?" → ID da viagem) → **rastreamento** (cliente com o código, painel do patrão, mapa ao vivo) → **gestão** em montagem rápida → **um só final**.
1. **Capturas:** `bash scripts/promo-video.sh` (cria `test-results/promo/`).
2. **`final/assets/`:**
   - os PNG;
   - `camiao.jpg`;
   - `mopeia-chegou.mp3`;
   - `clips.js` (frames, janela e velocidade de cada clip, mais `CFG` com os toques e o código).
3. **Narração:** `narracao-anuncio-afonso.mp3` (ElevenLabs, Afonso pt-PT).
4. **Música:** `python3 musica.py 74 final/musica.wav` (composta por código; o plano grátis do ElevenLabs não gera música).
5. **Render:** `node render-final.cjs 60 anuncio.mp4`.
6. **Áudio:** fazê-lo à parte, como no histórico. Cada faixa é posta com a duração completa (apad + atrim) antes do amix, porque misturar faixas com atraso numa só passagem deixou um buraco no som.
