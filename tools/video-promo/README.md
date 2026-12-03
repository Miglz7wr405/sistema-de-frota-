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

## VÍDEO FINAL (v4, o que vale): `docs/video/insightFrota-anuncio.mp4`
Vídeo de 88 s, 1080×1920, 60 fps, em duas partes, só com ecrãs reais. Não há conversas de WhatsApp desenhadas nem notificações inventadas, e não aparecem pagamentos nem chaves.
1. **Parte 1 — publicidade para o motorista:**
   - gancho;
   - PIN → Iniciar viagem → GPS ligado;
   - o camião a andar e a voz "Chegou ao distrito de Mopeia";
   - o copiloto "Está aí?";
   - a entrega com assinatura → "Concluída".
2. **Parte 2 — o sistema por dentro:** gravações reais do painel a ser usado, com os toques visíveis:
   - registar camião, motorista e viagem;
   - a viagem ao vivo;
   - o painel e o mapa ao vivo;
   - os alertas;
   - um abastecimento registado em MT;
   - os relatórios.
3. **Último:** a página real do cliente, que mete o código e acompanha sem conta. Depois, o final com o QR code.

Não se gastou nenhum crédito: a voz é a do Afonso já gravada (frases cortadas pelas pausas) e a música e os efeitos são gerados por código.
- **Capturas:** `bash scripts/promo-video.sh` gera `test-results/promo/`, com as gravações `g-*` e os clips `clip-*`.
- **No `final/assets/clips.js`:**
  - os loadings ("A carregar…") e o ecrã vazio após terminar a entrega foram cortados (o resto é a gravação tal como foi feita);
  - o mapa ao vivo e o painel usam as capturas paradas, porque nas gravações aparecia a velocidade do GPS simulado (~150 km/h).
- **Música e efeitos:**
  - `python3 musica.py 88 musica4.wav`;
  - `python3 sfx.py 88 sfx4.wav "w:3.2,w:9.0,w:17.3,w:22.0,i:7.6,w:28.3,i:28.9,w:30.7,w:34.6,w:39.2,w:46.2,w:52.4,w:56.6,w:58.8,w:63.8,w:67.0,w:75.0,i:75.6"`.
- **Render:** `node render-final.cjs`. A mistura de som está no comentário no fim do ficheiro.
