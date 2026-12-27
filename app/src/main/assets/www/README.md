# SALTO ZERO — v0.3.0

Arena shooter 2D lateral original: estação orbital roxo/ciano/laranja, pulo duplo
com propulsor, tiro por toque na direção do dedo e partida de **5 minutos**
contra 5 bots — vence quem fizer mais abates (empate é empate). Todo o conteúdo
(arte, nomes, mapa, personagens, sons e música) é original, desenhado e
sintetizado em código — nenhum asset externo.

## Arquitetura (e por quê)

- **HTML5 Canvas + JavaScript puro**, sem dependências, sem CDN, sem build.
  Funciona offline abrindo o arquivo, é leve no celular e é encapsulado em
  Android (WebView) sem reescrever o jogo.
- `index.html` — telas compactas (menu, como jogar, configurações, editor de
  layout, pausa, fim), controles de toque e cards de armas.
- `style.css` — visual das telas, controles translúcidos personalizáveis e cards.
- `game.js` — o jogo inteiro: física, câmera com zoom configurável, IA dos bots,
  12 armas, tiro por toque, pickups 3D que mudam de lugar, portais, partículas,
  desenho dos personagens/cenário em canvas, sons e música via WebAudio.
- Salvamento em `localStorage` (chave `salto-zero-save-v1`): configurações
  (câmera, tipo de controle, layout dos controles, volumes) e melhor resultado.
  Configurações de versões anteriores são migradas sem quebrar.
- Sem multiplayer, sem login, sem serviços externos ou pagos.

## Como rodar / testar

- **Jeito rápido:** abra `index.html` no navegador (celular deitado ou PC).
- **Servidor local:** `python3 -m http.server 8765` nesta pasta e abra
  `http://localhost:8765`.
- **Testes automáticos:**
  - `node --check game.js` — sintaxe.
  - `node tests/logic-test.mjs` — simula o loop real em Node (stubs de
    DOM/Canvas): 3 esquemas de controle (joystick para cima só pula no esquema
    certo), tiro por toque/arrastar/soltar, semiautomática, editor de layout
    arrastar/salvar/restaurar, recarga manual/automática, animações de pickup,
    configurações dentro da partida sem perder estado, ausência de paredes,
    inventário/cards, as 12 armas, spawn variando, portal, câmera, pausa,
    bots por 90 s, fim aos 5 min e empate.
  - `node tests/headless-test.mjs [caminho-do-chrome]` — navegador headless via
    CDP: menu v0.3.0, configurações/editor/como jogar em 844×390, jogar/mover/
    pular/atirar, áudio+música inicializando, troca por card, pausa →
    configurações → voltar sem perder a partida, fim/empate, mobile landscape
    com multitouch (correr + atirar por toque + pular), esquemas de controle,
    zero erros de console e screenshots em `screenshots/`.

## Controles

- **Três esquemas (configurações, trocável dentro da partida):**
  1. **Só joystick:** esquerda/direita corre (analógico); empurrar para cima
     pula e, no ar, aciona o propulsor. Sem botão PULAR.
  2. **Joystick + PULAR.**
  3. **Setas ◀ ▶ + PULAR** (padrão).
- **Atirar:** toque e segure na área do jogo — o personagem mira e atira na
  direção daquele ponto; arraste para mudar a mira, solte para parar. Toque em
  botões/cards/HUD não dispara. Semiautomáticas: um tiro por toque;
  automáticas: enquanto segurar. Crosshair discreta no ponto tocado.
- **Recarregar:** automático ao acabar o pente ou pelo botão **↻ RECARREGAR**,
  com animação, som e progresso no HUD/círculo sobre o personagem.
- **Personalizar controles:** nas configurações, arraste cada controle sobre a
  prévia do jogo, ajuste tamanho do selecionado e opacidade; salva no aparelho
  e tem botão PADRÃO para restaurar.
- **Cards** embaixo (ícone + balas) trocam de arma ao toque.
- **PC:** `A/D`/setas correm · `W`/`Espaço` pula (2× = propulsor) · mouse
  aponta e clique segurado atira naquela direção (ou `J`/`F`) · `Q/E`, roda,
  números ou card trocam de arma · `R` recarrega · `P`/`Esc` pausa.
- Multitouch real com vários dedos, áreas de toque generosas, feedback visual
  ao apertar, buffer de pulo e tolerância de borda (coyote time).

## O que a v0.3 entrega

- **Sem paredes/obstáculos sólidos:** circulação aberta e fluida; mapa grande
  (3400×1700) com plataformas em vários níveis e 5 portais.
- **Cenário mais trabalhado:** painéis, luzes sequenciais, cabos, antenas,
  janelas, treliças e tubulação das plataformas, naves/partículas animadas e
  primeiro plano em parallax — sem esconder personagens/itens.
- **Personagens e armas mais realistas:** armadura segmentada, capacete/visor
  com reflexo, articulações, luvas/botas com sola, sombreamento; armas com
  corpo, cano, carregador, mira, coronha e acabamento metálico/energia, na mão
  (apontando para a mira) e no chão.
- **Pickups 3D e maiores:** armas/cura/escudo com volume, sombra, pedestal
  luminoso, flutuação e brilho; spawns mudam de lugar a cada reaparecimento.
- **Animações:** recuo/clarão/cápsulas ao atirar, recarga (arma inclina,
  carregador cai e volta), pegar arma (ícone voa até os cards), escudo (bolha),
  cura (cruzes), dano, pouso, troca de arma, morte/respawn e portal.
- **Sons refeitos:** tiros fortes e distintos por categoria (pistola,
  automática, escopeta, precisão, explosiva, energia…), com limitador para não
  estourar e volume/pan por distância; recarga/pickup/pulo/dano coerentes.
- **Música de fundo de verdade:** loop original sintetizado (baixo, bateria,
  arpejo e pad) com volume separado; abaixa na pausa/configurações e volta à
  partida, sem cobrir os tiros.
- **Configurações dentro da partida** pela pausa, sem perder placar/tempo/
  inventário; menus compactos, câmera Perto/Normal/Longe, HUD superior
  compacto, pausa discreta antes da vida/escudo e cards ícone+balas mantidos.
- **12 armas originais** e **5 bots** com imprecisão humana que navegam,
  pegam itens, usam portais e recarregam.

## Limitações conhecidas

- 1 arena e 1 modo de jogo; sem multiplayer (bots apenas).
- A IA navega por heurística (não é pathfinding completo).
- Resposta dos controles, tiro por toque, som/música e realismo só se provam
  no celular do Gabriel (POCO); testes headless não substituem esse teste.
- Sem publicação na i3-Store e sem release público por enquanto (decisão dele).

## Caminho para o jogo completo

1. Testar no celular e ajustar controles/balanceamento pelo retorno do Gabriel.
2. Campanha em missões curtas (dois lados), novas arenas/modos, personalização
   e conquistas.
3. i3-Store somente com aprovação posterior dele.
