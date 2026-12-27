# SALTO ZERO — v0.6.0

Arena shooter 2D lateral original: pulo duplo com propulsor, joystick
direito de mira/tiro, **8 mapas** e **5 modos** (Arena Livre de 5 minutos,
Equipe x Equipe, Capturar o Núcleo, Defender a Área e Sobrevivência em
ondas) contra bots com personalidade. A Estação Aurora virou uma nave
inteira (salas, portas automáticas, elevadores, câmaras de descompressão e
gravidade baixa fora do casco), a aura de escudo/cura contorna o corpo, e
dá para personalizar o personagem (corpo masculino/feminino, cores,
acessórios, padrões, rastro do propulsor e skins de armas). Todo o conteúdo
(arte, nomes, mapas, personagens, sons e música) é original, desenhado e
sintetizado em código — nenhum asset externo.

## Arquitetura (e por quê)

- **HTML5 Canvas + JavaScript puro**, sem dependências, sem CDN, sem build.
  Funciona offline abrindo o arquivo, é leve no celular e é encapsulado em
  Android (WebView) sem reescrever o jogo.
- `index.html` — telas compactas (menu, personalizar, escolha de modo/mapa,
  como jogar, configurações, editor de layout, pausa, fim), controles de
  toque e cards de armas.
- `style.css` — visual das telas, controles translúcidos personalizáveis e cards.
- `game.js` — o jogo inteiro: física (incl. gravidade baixa fora da nave e
  flutuação submersa), câmera com zoom configurável, IA dos bots com
  personalidade, 12 armas com skins, aura contornando o corpo, portas/
  elevadores/câmaras de descompressão, eventos por mapa, objetos
  interativos (barris explosivos, painéis de atalho, plataformas de
  lançamento), iluminação dinâmica, pickups 3D que mudam de lugar, portais,
  partículas, desenho dos personagens/cenário em canvas, sons e música via
  WebAudio.
- Salvamento em `localStorage` (chave `salto-zero-save-v1`): configurações
  (câmera, tipo de controle, layout dos controles, volumes, qualidade
  gráfica, vibração, FPS, números de dano), personalização do personagem,
  modo/mapa escolhidos e melhor resultado. Saves de versões anteriores são
  migrados sem quebrar (padrão atual de visual para quem vem da v0.5).
- Sem multiplayer, sem login, sem serviços externos ou pagos.

## Como rodar / testar

- **Jeito rápido:** abra `index.html` no navegador (celular deitado ou PC).
- **Servidor local:** `python3 -m http.server 8765` nesta pasta e abra
  `http://localhost:8765`.
- **Testes automáticos:**
  - `node --check game.js` — sintaxe.
  - `node tests/logic-test.mjs` — simula o loop real em Node (stubs de
    DOM/Canvas): tudo da base (joystick 360°, semiautomática contínua, mira
    só “+”, máx. 5 armas, barrinha de recarga, durabilidade, escudo, layout,
    portal, câmera, pausa, bots, fim/empate) + v0.6: aura escudo/cura e
    reação ao impacto, salas/portas da nave, gravidade dentro/fora e cabo
    de segurança, descompressão, elevadores, personalização salvar/aplicar
    (masc/fem/cores/acessórios/rastro/skins), iluminação por qualidade,
    morte em partículas, marcador/números de dano, personalidades, eventos
    dos 8 mapas, interativos, os 5 modos completos, 8 mapas navegáveis por
    bots, vibração/FPS. **170/170** na v0.6.0.
  - `node tests/headless-test.mjs [caminho-do-chrome]` — navegador headless via
    CDP: menu v0.6.0, personalizar/modos/mapas/configurações em 844×390,
    jogar/mover/pular/atirar, semiautomática segurada, mira “+”, 5 cards,
    barrinha de recarga, nave/aura/gravidade, evento/modo núcleo, áudio+
    música, troca por card, pausa → configurações → voltar, fim/empate,
    mobile landscape com multitouch, esquemas de controle, zero erros de
    console e screenshots em `screenshots/`. **56/56** na v0.6.0.

## Controles

- **Três esquemas (configurações, trocável dentro da partida):**
  1. **Só joystick:** esquerda/direita corre (analógico); empurrar para cima
     pula e, no ar, aciona o propulsor. Sem botão PULAR.
  2. **Joystick + PULAR.**
  3. **Setas ◀ ▶ + PULAR** (padrão).
- **Atirar:** empurre o **joystick direito de mira** para qualquer direção —
  mira 360° e atira sem cobrir a tela (zona morta + limiar de tiro).
  Todas as armas repetem sozinhas na própria cadência enquanto mantiver o
  joystick pressionado, inclusive as de um tiro/semiautomáticas; soltar para.
  A mira na tela é só um “+” pequeno. Nas configurações, o tiro tocando na
  tela continua como opção e segue a mesma cadência. O joystick de mira
  entra no editor de layout.
- **Recarregar:** automático ao acabar o pente ou pelo botão **↻ RECARREGAR**,
  com animação, som, progresso no HUD e barrinha acima da cabeça (inteira,
  sem corte nas bordas).
- **Personalizar controles:** nas configurações, arraste cada controle sobre a
  prévia do jogo, ajuste tamanho do selecionado e opacidade; salva no aparelho
  e tem botão PADRÃO para restaurar.
- **Até 5 armas** no inventário, contando a pistola. Cards embaixo
  (ícone + balas, no máximo 5) trocam de arma ao toque. Se a arma atual
  acabar a munição ou quebrar, troca sozinho para outra utilizável. Pegar
  arma nova com o inventário cheio substitui a arma em uso (nunca a
  pistola); com a pistola na mão, substitui a mais fraca. Repetida restaura
  munição/durabilidade sem ocupar espaço. Bots seguem as mesmas regras.
- **PC:** `A/D`/setas correm · `W`/`Espaço` pula (2× = propulsor) · mouse
  aponta e clique segurado atira naquela direção (ou `J`/`F`) · `Q/E`, roda,
  números ou card trocam de arma · `R` recarrega · `P`/`Esc` pausa.
- Multitouch real com vários dedos, áreas de toque generosas, feedback visual
  ao apertar, buffer de pulo e tolerância de borda (coyote time).

## O que a v0.5 entrega

- **Armas de um tiro contínuas:** semiautomáticas mantêm dano/comportamento,
  mas repetem sozinhas na cadência de cada arma enquanto o joystick de mira
  (ou o toque, no modo opcional) estiver segurado. Soltar para de atirar.
- **Mira só com “+”:** sem círculo e sem linha pontilhada; símbolo pequeno,
  com contorno escuro, legível em fundo claro ou escuro.
- **Máximo de 5 armas** contando a pistola, com substituição ao pegar nova
  com inventário cheio e troca automática ao acabar a munição ou quebrar.
- **Barrinha de recarga** acima da cabeça do jogador e dos bots, presa à
  área visível para nunca ficar cortada.
- **Construções únicas por mapa**, atrás das plataformas e sem colisão:
  Estação Aurora (nave atracada, antenas de satélite, pontes e doca),
  Hangar do Reator (máquina do reator, guindaste móvel, tanques e
  tubulações), Terraços de Neon (pontes, caixas d’água e letreiros) e
  Gruta Prisma (cristais, plataforma de mineração, esteiras e arco).
  As prévias da escolha de mapa mostram essas construções.
- **Fundos mais vivos:** planeta girando com continentes/faixas e nuvens em
  velocidades próprias, satélite orbitando, meteoros, naves, antenas
  girando/piscando, guindaste e reator animados, letreiros com flicker,
  cristais brilhando e partículas próprias de cada tema.

## O que a v0.4.1 corrige

- **Tiros nascem na ponta da arma desenhada** em qualquer direção (frente,
  trás, cima, baixo e diagonais), para jogador e bots e nas 12 armas.
  Desenho, projétil, clarão, cápsulas, rastro e linha de mira usam a mesma
  geometria do cano; o rastro não atravessa mais o personagem nem desenha
  uma linha pontilhada até o chão.
- **Corrida na direção certa:** a fase das pernas acompanha o sinal e a
  velocidade do deslocamento, sem parecer andar para trás ao correr para a
  esquerda e sem deslizar o pé plantado. Mirando ao contrário do movimento,
  pernas e botas seguem o deslocamento e o tronco vira para a mira.

## O que a v0.4 entrega

- **Abertura profissional** com o nome animado (tocar pula) e **4 mapas**
  escolhíveis antes da partida, com prévia real de cada arena + Aleatório:
  **Estação Aurora** (orbital), **Hangar do Reator** (núcleo de energia),
  **Terraços de Neon** (cidade futurista) e **Gruta Prisma** (caverna de
  cristais). Último mapa lembrado; revanche no mesmo mapa ou troca no fim.
- **Joystick direito de mira/tiro** como forma principal; tiro por toque vira
  opção nas configurações.
- **Bots equilibrados:** lutam entre si, no máximo ~2 focando o jogador,
  reação/rajadas/imprecisão humanos. Na simulação de 90 s, só ~14% do dano
  dos bots foi no jogador.
- **Durabilidade das armas:** desgasta ao atirar, avisa aos 25%, quebra e
  troca sozinha; pistola nunca quebra; repetida restaura munição e
  durabilidade. Barra nos cards e no informativo da arma.
- **Escudo eficiente:** cada ponto absorve 1,5 de dano (cheio aguenta 15
  tiros de rifle), item enche +75, regenera até a metade após 6 s sem dano.
- **Portais 2D no chão:** base luminosa sobre a plataforma, sem mistura 3D.
- **Personagem/animação melhores e tronco seguindo a mira** (inclina
  frente/cima/baixo, pernas independentes), recuo, pouso, coleta, dano.
- **Áudio/trilha produzidos:** reverberação de arena, sons encorpados por
  categoria e trilha original com bateria, baixo filtrado, pads/cordas e
  melodia com eco — tema calmo no menu, intenso na partida, sem chiptune.
- Informativo da arma mais compacto e afastado da borda, com durabilidade.

## O que a v0.3 entregou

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

- 4 mapas e 1 modo de jogo; sem multiplayer (bots apenas).
- A IA navega por heurística (não é pathfinding completo).
- Resposta dos controles, joystick de mira, som/música, animações e dificuldade só se provam
  no celular do Gabriel (POCO); testes headless não substituem esse teste.
- Sem publicação na i3-Store e sem release público por enquanto (decisão dele).

## Caminho para o jogo completo

1. Testar no celular e ajustar controles/balanceamento pelo retorno do Gabriel.
2. Campanha em missões curtas (dois lados), novas arenas/modos, personalização
   e conquistas.
3. i3-Store somente com aprovação posterior dele.
