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
