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

## VÍDEO FINAL (v5, o que vale): `docs/video/insightFrota-anuncio.mp4`
Vídeo **narrado** de 84 s (v5.3; era 80 s), 1080×1920, 60 fps. A voz explica o sistema; não é só música. O guião está em `guiao-v5.txt` e a narração em `narracao-v5-afonso.mp3` (ElevenLabs, Afonso pt-PT, uma só geração, 1 035 créditos).
Ordem, seguindo a voz palavra a palavra (tempos da transcrição Scribe, que custou 0 créditos):
1. **Apresentação:** "Apresentamos o insightFrota: o sistema de GPS…", sobre o camião.
2. **Para que serve:** onde está, quanto falta, motoristas, alertas, custos.
3. **Dentro do sistema:**
   - entrar e criar a conta;
   - registar o camião e o motorista;
   - criar a viagem (distância pela estrada, distritos).
4. **App do motorista:**
   - PIN → Iniciar viagem → GPS ligado;
   - aviso por distrito, com a voz real da app "Chegou ao distrito de Mopeia";
   - "Está tudo bem?".
5. **Painel:**
   - o camião ao vivo;
   - alertas, custos em MT e relatórios;
   - entrega assinada.
6. **No fim:** o código da viagem (ecrã do ID na app) e a página do cliente, que acompanha sem conta.
7. **Final:** QR code.

Tudo o que aparece são ecrãs e gravações reais (`bash scripts/promo-video.sh`). Foram cortados os "A carregar…" e os ecrãs vazios de transição. No mapa ao vivo e no painel usam-se capturas paradas, sem a velocidade do GPS simulado.
- **Música (v5.2, a pedido do proprietário: "a instrumental deve ser boa"):**
  - `python3 musica.py 80 musica.wav 16.3 71.1` faz um amapiano/afro-house a 112 bpm, composto por código, sem direitos de terceiros e sem créditos.
  - Instrumentos: log drum, bombo 4/4, palmas, shaker com swing, piano elétrico FM a "bombear", e um gancho de pluck.
  - A estrutura segue as cenas: intro calma, a batida entra no registo (16,3 s), pausa com riser e o drop no logotipo (71,1 s).
  - A mistura é igual à da v5, com a música a `volume=0.5` e `ratio=4`.
  - A versão anterior (marimba) continua no histórico do git.
- **Efeitos:** `sfx.py`.
- **Voz:** a narração em dois blocos (0,8 s e 45,5 s) com a voz real da app "Mopeia" no meio (43,3 s).
- **Correções v5.1 (pedido do proprietário):**
  - o slogan passou a "Tu conduzes, tu rastreias.", na voz e no ecrã;
  - o vídeo já não fala nem mostra "empresa": a frase é "Começa assim: entras e crias a tua conta.".
  - As duas frases novas estão em `narracao-v5.1-correcao-afonso.mp3` (uma só geração, 86 créditos) e substituem os trechos 15,45–19,75 s e 69,30–71,50 s da narração. "Cria a tua conta grátis." passou para os 75,05 s.
  - No registo, o campo "Nome da empresa" foi tirado das imagens: a faixa de 78 px desse campo foi cortada e o resto do formulário subiu. Também se cortaram o trecho em que se escreve nesse campo e o "A carregar…" do painel.
- **Render:** `node render-final.cjs`. A mistura de som está no comentário no fim do ficheiro.
- **v5.3 (pedido do proprietário: explicar melhor o código no fim):**
  - frase nova em `narracao-v5.3-codigo-afonso.mp3` (uma só geração, 184 créditos): "E por fim, o código da viagem. Dás este código ao teu cliente. Ele abre o link, mete o código, e vê onde está o camião, quantos quilómetros faltam e a hora de chegada. Sem criar conta." Entra aos 64,10 s (ganho 0,70 para igualar a voz antiga) e substitui o trecho 64,1–70,75 s; o final ("insightFrota. Tu conduzes…") passa de 71,10 s para 75,00 s. O vídeo tem agora 83,9 s.
  - cenas novas: o código no ecrã do motorista (64,0) → "Dás o código ao cliente." com o cartão de partilha do painel e a mensagem do WhatsApp com o texto real da app (65,65) → "Abre o link, mete o código." (67,25) → "O cliente vê tudo." com a página pública ao vivo e marcas em **Onde está**, **Km que faltam** e **Hora de chegada**, ao ritmo da voz, e "✓ Sem criar conta" (69,25) → final (75,0).
  - no cartão de partilha, o link da captura local foi trocado pelo endereço real (`insightfrota.vercel.app/track?c…`).
  - música: `python3 musica.py 83.9 musica.wav 16.3 75.0`; efeitos: `python3 sfx.py 83.9 sfx.wav "w:7.7,w:16.0,w:20.3,w:22.8,w:24.5,w:31.0,i:37.9,w:39.7,w:47.0,w:53.4,w:56.3,w:58.6,w:60.3,w:63.7,w:65.35,w:66.95,w:68.9,w:74.7,i:75.1"`; mistura igual à v5.2 com `whole_dur=83.9`.
