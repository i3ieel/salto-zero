# SALTO ZERO — v0.2.0

Arena shooter 2D lateral original: estação orbital roxo/ciano/laranja, pulo duplo
com propulsor, mira travada e partida de **5 minutos** contra 5 bots — vence quem
fizer mais abates (empate é empate). Todo o conteúdo (arte, nomes, mapa,
personagens e sons) é original, desenhado e sintetizado em código — nenhum
asset externo.

## Arquitetura (e por quê)

- **HTML5 Canvas + JavaScript puro**, sem dependências, sem CDN, sem build.
  Funciona offline abrindo o arquivo, é leve no celular e pode ser encapsulado
  em Android (WebView/Capacitor ou similar) sem reescrever o jogo.
- `index.html` — telas compactas (menu, como jogar, configurações, pausa, fim),
  botões de toque e cards de armas.
- `style.css` — visual das telas, controles translúcidos e cards.
- `game.js` — o jogo inteiro: física, câmera com zoom configurável, IA dos bots,
  12 armas, mira travada, pickups que mudam de lugar, portais, partículas,
  desenho dos personagens/cenário em canvas e sons via WebAudio.
- Salvamento em `localStorage` (chave `salto-zero-save-v1`): configurações
  (incl. distância da câmera) e melhor resultado.
- Sem multiplayer, sem login, sem serviços externos ou pagos.

## Como rodar / testar

- **Jeito rápido:** abra `index.html` no navegador (celular deitado ou PC).
- **Servidor local:** `python3 -m http.server 8765` nesta pasta e abra
  `http://localhost:8765` (no celular, use o IP do computador na mesma rede).
- **Testes automáticos:**
  - `node --check game.js` — sintaxe.
  - `node tests/logic-test.mjs` — simula o loop real do jogo em Node (stubs de
    DOM/Canvas): direção sem pulo, pulo duplo, mira travada (escolha/troca/
    cobertura/giro limitado), inventário/cards, as 12 armas, spawn variando de
    lugar, portal com cooldown, câmera salva, pausa, bots por 90 s no mapa novo,
    fim aos 5 min e empate.
  - `node tests/headless-test.mjs [caminho-do-chrome]` — navegador headless de
    verdade via CDP (sem dependências npm): menu v0.2.0, configurações e como
    jogar cabendo em 844×390, jogar/mover/pular/atirar com mira travada, troca
    por card, pausa compacta, fim/empate, mobile landscape com multitouch
    (correr + atirar ao mesmo tempo), zero erros de console e screenshots em
    `screenshots/` (menu, settings, gameplay, gameplay-mobile, pause, end).
    Sem argumento, procura um Chromium headless em `/tmp/pw-browsers`
    (baixado pelo Playwright) e depois `/opt/meta-chromium/chrome`.

## Controles

- **Celular (deitado):** botões **◀ ▶** no canto inferior esquerdo (segurar para
  correr, nunca pula) · **PULAR** (toque de novo no ar = propulsor) · **ATIRAR**
  segurado no lado direito atira com **mira travada** no inimigo vivo/visível
  mais próximo dentro do alcance da arma (troca de alvo se ele morrer, sair de
  alcance ou de visão; sem alvo, atira para onde o personagem olha) · **cards**
  embaixo (ícone + balas) trocam de arma ao toque. Multitouch real: correr,
  pular e atirar ao mesmo tempo.
- **PC:** `A/D` ou setas correm · `W`/`Espaço` pula (2× = propulsor) · segurar
  **clique ou `J`/`F`** atira com a mesma mira travada (o mouse só aponta a
  direção quando não está atirando) · `Q/E`, roda do mouse, números ou clique
  no card trocam de arma · `R` recarrega · `P`/`Esc` pausa.
- A mira travada **não** é acerto perfeito instantâneo: a arma gira com
  velocidade limitada (mais lenta nas armas pesadas/de precisão) e há dispersão
  por arma, maior enquanto a trava ainda está alinhando.

## O que a v0.2 entrega

- **Menus compactos e minimalistas:** menu, como jogar, configurações e pausa
  cabem inteiros em landscape de celular (844×390) sem corte; a pausa é um
  cartão pequeno com o jogo visível ao fundo.
- **Câmera mais afastada** por padrão, com distância configurável
  (**Perto/Normal/Longe**) salva nas configurações.
- **12 armas originais** (normais + futuristas), várias ao mesmo tempo no
  inventário, cada uma com dano/cadência/dispersão/recuo/alcance/recarga/
  reserva/projétil/som e desenho próprios (na mão, com as duas mãos, e no chão):
  Pistola P-9, Submetralhadora Vespa, Rifle Vetor, Escopeta Fragmento,
  Rifle Prisma (precisão), Metralhadora Muralha, Lança-Granadas Arco (arco +
  explosão), Lançador Cometa (foguete), Pulso Neon (energia rápida),
  Lança de Íons (perfurante), Plasma Perseguidor (persegue o alvo) e
  Congelante Geada (lentidão). Pegar arma nova adiciona ao inventário; repetida
  soma munição. Cards embaixo mostram só ícone + quantidade de balas, com
  destaque da selecionada (roláveis com o inventário cheio, sem cobrir os
  botões).
- **Spawns que mudam de lugar:** armas, cura e escudo reaparecem sorteando
  outro ponto do mapa (e outra arma), incentivando explorar.
- **Personagens humanoides** (cabeça/tronco/braços/pernas proporcionais, arma
  segurada com as duas mãos na direção da mira, animações de correr/pular/
  propulsor/atirar/morrer): jogador branco/laranja e bots variados, incluindo
  robô e alienígena humanoides.
- **Arena maior (3400×1700)** com plataformas em vários níveis, **obstáculos
  sólidos e coberturas** que bloqueiam tiros e movimento, **5 portais** que
  teletransportam para outro portal aleatório (efeito visual/sonoro, cooldown
  anti-loop, bots também usam) e fundo animado em parallax (planeta com anel,
  estrelas cintilantes, estação, naves com luzes e partículas).
- **HUD superior compacto:** pausa discreta antes do indicador de vida/escudo
  (barras + %), tempo restante, posição no ranking e pontuação/líder no centro,
  arma atual com munição clip/reserva à direita; feed de abates, minimapa em
  telas altas, indicador de dano e marcador de mira travada no alvo.
- **5 bots** que navegam pelo mapa novo (sobem/descerem plataformas com pulo
  duplo, contornam coberturas, usam portais, pegam armas/cura/escudo, atiram
  com imprecisão humana, morrem e renascem).
- Sons sintetizados via WebAudio (tiro por arma, trava, portal, propulsor,
  pickup, dano, vitória/empate/derrota) e música ambiente simples; áudio só
  após a primeira interação.

## Limitações conhecidas

- 1 arena e 1 modo de jogo; sem multiplayer (bots apenas).
- A IA navega por heurística (não é pathfinding completo): ocasionalmente um
  bot pode demorar a achar o caminho para um nível distante.
- Balanceamento da mira travada × bots ajustado por simulação; o teste final é
  no celular do Gabriel.
- Sons e música são sintetizados simples, sem trilha produzida.

## Caminho para o jogo completo e Android

1. Testar no celular e ajustar controles/balanceamento pelo retorno do Gabriel.
2. Novas arenas, modos (equipes, captura), níveis de dificuldade e mais armas.
3. Empacotar para Android via Capacitor/WebView reaproveitando este mesmo
   código, com ícone/tela cheia/landscape travado (o coordenador cuida do
   build; sem publicação na i3-Store por enquanto).
4. Multiplayer só numa etapa futura (exigiria servidor e conta; fora do escopo).
