# SALTO ZERO — v0.9.5-beta.1 (beta na i3-Store)

Novidades da v0.9.5: otimização profunda sem mudar visual nem mecânicas — imagem nítida sem o borrão da resolução dinâmica antiga, cenário parado pré-desenhado em camadas, brilhos/gradientes reutilizados, culling completo e reaproveitamento de partículas/projéteis. Atualizar por cima da v0.9.4 mantém save, campanha, perfil, personalização, layout e configurações. WebGL1 experimental continua desligado por padrão (só fundo, com fallback Canvas); o caminho oficial é o Canvas otimizado.

Histórico da v0.9.4: LAN suave com equipes (anfitrião escolhe ALIADO/OPONENTE), personalização filtrada por gênero, mapas mais legíveis e zoom de câmera contínuo por pinça de dois dedos (detalhes abaixo). Atualizar por cima da v0.9.3 mantém save, campanha, perfil, personalização, layout e configurações.

Histórico da v0.9.3: multiplayer local (LAN) corrigido — a sala
encontrada fica selecionada de verdade (o IP dela não é apagado pelo
campo manual vazio), o código de 6 caracteres e o teclado não quebram
mais o layout nem fazem a sala sumir, e os status explicam o que está
acontecendo. As caixas/coberturas sólidas que atrapalhavam andar foram
removidas de todos os mapas (plataformas, paredes e portas ficam).
Dez personalizações femininas novas e diversas na Personalização —
Capitã Aurora, Engenheira Solar, Piloto Neon, Guarda Prisma,
Exploradora do Deserto, Médica Orbital, Caçadora Lunar (ninja),
Rainha do Vazio (alienígena), Valquíria Cibernética e Embaixadora
Nebulosa (alienígena) — mesmo tamanho/hitbox/atributos, bots também
usam algumas e o visual vale no LAN. Armadilhas dos mapas: 24 no
total, só 3 por mapa, 9 tipos, com aviso visual e sonoro antes de
ativar (ciclo parado → aviso → ativa → recarregando), dano justo por
tempo dentro, bots desviando e sincronização determinística no LAN
(dano decidido pelo anfitrião). Tutorial em duas partes com dados
reais do jogo: "Como jogar" fora da partida (11 seções: menus,
configurações, personalização, perfil, campanha, local/LAN etc.) e
tutorial dentro da partida pelo menu de pausa (16 passos destacando
os botões reais do seu layout, torretas, mecha, espada e mais, com
Anterior/Próximo/Pular/Voltar). Com o tutorial aberto a partida fica
totalmente parada — bots, projéteis, dano, timers, eventos,
armadilhas, regeneração, imunidade, equipamentos, buffs e
nascimentos congelam; no LAN a pausa é compartilhada (quem abre pausa
os dois, o outro vê o aviso e não retoma sozinho, e só volta quando
quem abriu fechar — se os dois abrirem, só retoma quando os dois
fecharem). Save da v0.9.2 preservado.

Detalhes das novidades da v0.9.4 (frentes A+B + zoom por pinça,
prévias aprovadas pelo Gabriel e publicação liberada por ele):
**LAN suave (frente A)** — o anfitrião continua autoritativo, mas o
convidado não teleporta mais a cada snapshot: snapshot adaptativo
30/24/20 por segundo (FPS/falha de envio) com seq+timestamp, descarte
de pacote atrasado/fora de ordem, buffer de interpolação de
80–170ms (cresce com o jitter), extrapolação de no máximo 130ms em
perda/atraso, previsão local do próprio personagem com reconciliação
suave limitada (sem rubberband; teleporte só em respawn/erro enorme)
e inputs/ações do convidado com seq/ack (ação repetida não executa
duas vezes). Métricas em `SaltoFeatures.lanNetStats()`. **Equipes no
LAN (frente A)** — no lobby o anfitrião escolhe se o Jogador 2 entra
como **ALIADO** ou **OPONENTE** (padrão OPONENTE = comportamento da
v0.9.3); o convidado vê em tempo real e não altera mapa/modo/equipe.
Equipe x Equipe e Capturar o Núcleo: 5x5 sempre (aliado = humanos
juntos + 3 bots contra 5; oponente = cada um com 4 bots). Arena
Livre e Defender a Área: aliado vira partida de equipe 5x5 com
placar de equipe; oponente mantém todos-contra-todos. Sobrevivência:
aliado é coop (2 humanos + 1 bot aliado contra as ondas); oponente
põe o convidado liderando as ondas contra o anfitrião + 2 bots
aliados. Sem fogo amigo entre aliados; aliado humano tem losango
verde e rótulo único "Jogador 2 · ALIADO". Solo/campanha sem mudança.
Lobby compacto em tela baixa: mapa/modo lado a lado, ALIADO/OPONENTE
e CRIAR SALA/INICIAR visíveis sem rolar. **Personalização e mapas
(frente B)**: a Personalização começa pelo gênero (Feminino/Masculino) e
só mostra personagens/trajes daquele gênero — feminino: humana (base +
6 trajes) e as variantes femininas de ninja/alienígena/ciborgue (10
trajes novos no total); masculino: humano e os personagens
masculinos/neutros com seus trajes. Trocar traje/cabelo/cor/acessório
nunca muda o gênero, cada gênero/personagem guarda o próprio loadout
(save antigo migra sem perder o visual) e o look continua sincronizando
no LAN. Mapas mais legíveis nos 8 cenários, só no desenho (colisão,
layout e gameplay intactos, Cruzador Aurora preservado): fundo mais
escuro/dessaturado com véu suave e parallax mais lento, plataformas
sólidas com borda superior clara, personagens com contorno escuro e
sombra fortes, neon vivo só em itens/armadilhas/portas/eventos e
rótulos menores e únicos. Ganchos de captura p/ prévias futuras:
`__SALTO__.CAPTURE_SCENES` + `stageCaptureScene(id)`.
**Zoom de câmera por pinça (pedido do Gabriel antes de compilar)** —
na partida, dois dedos na área do jogo (fora de joysticks/botões/HUD/
cards) afastando aproximam e juntando afastam a câmera, contínuo e
suave (mola current/target/velocity em log da vista + inércia leve ao
soltar andando), um pouco além dos presets: vista de 920 a 1920
(Perto 1040 · Normal 1400 · Longe 1760). Indicador discreto com
zoom/faixa some sozinho; a preferência salva em `settings.cameraView`
(save antigo migra do preset, `settings.camera` continua como preset
mais próximo) e os presets das Configurações animam até o valor
exato mostrando onde a pinça deixou. Só os dedos da pinça são
cancelados (mira por toque deles para na hora; ao soltar um, o outro
não retoma tiro/movimento) — joystick de movimento, joystick de mira
e botões de outros dedos continuam. Bounds/overscan/lookahead/
anti-HUD e o cone da assistência acompanham a vista contínua (cone
interpola entre os fatores antigos dos presets). Zoom é só local:
nada de câmera entra no LAN. Como jogar e tutorial (passo novo)
explicam o gesto. Teste `tests/camera-pinch-test.mjs` (53 checks) +
prévia real headless `tests/capture-camera-pinch.mjs`.

Histórico da v0.9.2: Assistência Preditiva 2.0, bots humanizados,
sobrevivência humana com aura laranja, espada automática e coleção de
12 espadas/foices chunky (detalhes no CHANGELOG do wrapper).

Arena shooter 2D lateral original: pulo duplo com propulsor, joystick
direito de mira/tiro, **8 mapas** e **5 modos** (Arena Livre de 5 minutos,
Equipe x Equipe, Capturar o Núcleo, Defender a Área e Sobrevivência em
ondas) contra bots com personalidade. A Estação Aurora é a nave inteira —
o próprio mapa é o Cruzador Aurora (nave militar robusta: casco grosso em
camadas, proa evidente com AURORA-1 na placa, torre de comando com antena,
canhões externos decorativos e motores duplos grandes com chamas animadas
na popa), com 12 salas separadas por paredes de
verdade, portas planas 2D que abrem para cima com sensor
vermelho/amarelo/verde, elevadores, câmaras de descompressão e gravidade
baixa fora do casco. A aura só aparece ao coletar kit médico (verde,
regenerando), ao coletar escudo (azul), quando o escudo absorve dano no
impacto e na imunidade de nascimento do humano (laranja, 3s) — nunca
permanente — seguindo o corpo como uma segunda pele. Os
eventos de cada mapa têm efeito inconfundível no mapa, mas o aviso virou
uma pílula bem pequena no canto esquerdo (ícone, nome curto, segundos e
barrinha), sem cobrir a ação. Não há teleportes/portais em nenhum mapa:
a circulação é andando/pulando, por portas, elevadores e plataformas. O
jogador tem marcador permanente próprio (nome “VOCÊ”, seta laranja e anel
nos pés; dentro do mecha/torreta ele some inteiro e volta ao sair, para
não cobrir o nome do equipamento) e a corrida ficou mais calma (jogador 398 → 330 px/s; base dos
bots 338 → 280 px/s, com aceleração/frenagem e passada ajustadas). Os **8 personagens** (humano, humana, alienígena, robô, zumbi, mutante,
ciborgue e ninja) foram reconstruídos como combatentes 2D de perfil,
desenhados e animados por um rig articulado em código, com mira 360° de
verdade; os bots são o elenco inteiro com personalidades próprias e dá
para personalizar personagem, skin, cores, acessórios, padrões, rastro do
propulsor, skins de armas e a espada/foice da coleção de 12 modelos chunky. Personagens, armas e itens não dependem mais
de atlas nem de quadros recortados: tudo é desenhado/sintetizado em código.

## Arquitetura (e por quê)

- **HTML5 Canvas + JavaScript puro**, sem dependências, sem CDN, sem build.
  Funciona offline abrindo o arquivo, é leve no celular e é encapsulado em
  Android (WebView) sem reescrever o jogo.
- `index.html` — telas compactas (menu, personalizar, escolha de modo/mapa,
  como jogar, configurações, editor de layout, pausa, fim), controles de
  toque e cards de armas.
- `style.css` — visual das telas, controles translúcidos personalizáveis e cards.
- Sem assets externos: o atlas antigo da v0.7 foi removido na v0.8;
  personagens, retratos, armas, itens e aura são desenhados em código.
- `game.js` — o jogo inteiro: física (incl. gravidade baixa fora da nave e
  flutuação submersa), câmera com zoom configurável, IA dos bots com
  personalidade, 12 armas com skins, aura segunda pele (contorno derivado
  das partes do rig, com cache por pose), paredes divisórias com colisão/cobertura e
  índice espacial, portas de lâminas que abrem para cima, elevadores/câmaras
  de descompressão, eventos visuais por mapa, objetos
  interativos (barris explosivos, painéis de atalho, plataformas de
  lançamento), iluminação dinâmica, pickups 3D que mudam de lugar,
  partículas, desenho dos personagens/cenário em canvas, sons e música via
  WebAudio.
- Salvamento em `localStorage` (chave `salto-zero-save-v1`): configurações
  (câmera, tipo de controle, layout dos controles, volumes, qualidade
  gráfica, vibração, FPS, números de dano), personalização do personagem,
  modo/mapa escolhidos e melhor resultado. Saves de versões anteriores são
  migrados sem quebrar (padrão atual de visual para quem vem da v0.5).
- `campaign-data.js` + `features.js`/`features.css` — campanha principal
  "Eco do Salto" (10 missões) e lado inimigo "A Voz do Vazio" (7, após a
  principal), 3 chefes, dash, espada sacada, habilidade por personagem,
  sequência de abates, armas raras, melhorias temporárias, torreta
  balanceada (20s/25s/260hp), mecha de combate novo (pernas articuladas,
  cabine blindada, piloto sem arma pessoal, braço-canhão; 520hp, 30s de
  uso, recarga 25s, respawn 30s), coberturas destrutíveis, perfil/XP e
  multiplayer local LAN (dois celulares no mesmo Wi-Fi, descoberta
  automática + código, anfitrião autoritativo, ponte nativa no wrapper).
  HUD do equipamento compacto: tempo/vida do mecha/torreta só numa pílula
  184×30 no canto esquerdo abaixo de vida/escudo (ícone + segundos +
  barrinha; últimos 5s e vida baixa avisam ali), sem cards grandes nem
  aviso longo; prompt pequeno “USAR · MECHA/TORRETA” junto do equipamento
  só dentro do raio real de uso, botão USAR aceso perto/dentro e estado
  curto (em uso/recarregando/destruído) só quando perto.
- Câmera acompanha além dos limites do mapa (laterais e topo da Aurora ao
  pular/flutuar) sem esconder o marcador atrás do HUD, com zoom contínuo
  por pinça de dois dedos na partida (920–1920 de vista, salvo) além dos
  presets Perto/Normal/Longe das Configurações. Mira equilibrada:
  assistência leve sem travar, joystick com ajuste fino, sinal no "+"
  sobre inimigo, bots mais humanos e dificuldade Fácil/Normal/Difícil
  persistida (Normal justo). Eventos expandidos: 3 por mapa (24 no
  total), sorteio sem repetir seguido, aviso de 4s no canto, 15–20s,
  efeitos reais nos personagens com proteção/counterplay, bots
  procurando abrigo e intensidade conforme a dificuldade.
- Sem login nem serviços externos/pagos; internet só para sockets da rede
  local no multiplayer LAN. Save/settings/customização da v0.8.3 migram
  na mesma chave; campanha/perfil começam novos no save oficial.

## Como rodar / testar

- **Jeito rápido:** abra `index.html` no navegador (celular deitado ou PC).
- **Servidor local:** `python3 -m http.server 8765` nesta pasta e abra
  `http://localhost:8765`.
- **Testes automáticos:**
  - `node --check game.js` — sintaxe.
  - `node tests/logic-test.mjs` — simula o loop real em Node (stubs de
    DOM/Canvas): tudo da base (joystick 360°, semiautomática contínua, mira
    só “+”, máx. 5 armas, barrinha de recarga, durabilidade, escudo, layout,
    câmera, pausa, bots, fim/empate) + v0.6: aura escudo/cura e
    reação ao impacto, salas/portas da nave, gravidade dentro/fora e cabo
    de segurança, descompressão, elevadores, personalização salvar/aplicar
    (masc/fem/cores/acessórios/rastro/skins), iluminação por qualidade,
    morte em partículas, marcador/números de dano, personalidades, eventos
    dos 8 mapas, interativos, os 5 modos completos, 8 mapas navegáveis por
    bots, vibração/FPS. **314/314** na v0.9.0-beta.1 (base v0.8.3 + campanha/chefes, dash/espada/habilidades, sequência, armas raras/buffs, torreta 20s/25s/260, mecha 520hp/30s/25s/30s, coberturas, perfil/XP, seletores, câmera nos limites, mira equilibrada + dificuldade, 24 eventos, HUD compacto do equipamento e migração do save v0.8.3).
  - `node tests/campaign-data-test.mjs` — dados da campanha: **10/10**.
  - `node tests/lan-two-process.mjs` — multiplayer local entre dois processos: **3/3**.
  - `node tests/headless-test.mjs [caminho-do-chrome]` — navegador headless via
    CDP: menu v0.9.0-beta.1, campanha/perfil/seletores/modos/mapas/configurações em 844×390,
    jogar/mover/pular/atirar, semiautomática segurada, mira “+”, 5 cards,
    barrinha de recarga, nave/aura/gravidade, evento/modo núcleo, áudio+
    música, troca por card, pausa → configurações → voltar, fim/empate,
    mobile landscape com multitouch, esquemas de controle, zero erros de
    console e screenshots em `screenshots/`. **104/104** na v0.9.0-beta.1, zero erros de console (base v0.8.3 + campanha/chefes, torreta/mecha com HUD compacto, perfil, seletores, lobby LAN e screenshots v09-*).

## O que a v0.8.3-beta.1 entrega

- **Estação Aurora vira o Cruzador Aurora** (opção 2 escolhida por
  Gabriel): nave militar robusta com casco externo grosso em camadas
  envolvendo as salas, proa evidente à direita, torre de comando com
  antena no topo, canhões externos decorativos sem colisão, motores
  duplos grandes na popa com chamas/brilho animados, janelões,
  placas/faixas do casco, luzes de navegação e AURORA-1 na placa da
  proa — legível sem atravessar o interior nem poluir o combate. A
  leitura de nave vale na panorâmica, na prévia de seleção/minimapa e
  no gameplay.
- **Jogabilidade ajustada ao novo casco:** 12 salas, conveses em
  y=600/900/1200/1500 contínuos sob as 8 portas planas que abrem para
  cima, vão só nos poços dos 2 elevadores (alinhados aos conveses,
  embarca/desembarca andando), câmaras de descompressão nas laterais,
  gravidade baixa e Tempestade Solar fora, cantos afunilados sólidos
  sem prender, spawns/armas/suprimentos todos sobre plataformas,
  bases/núcleo e zona de defesa dentro da nave, interativos nos
  conveses internos e rotas dos bots sem teleportes nem áreas isoladas.
- Todo o resto aprovado foi preservado: personagens/animações, aura nas
  curvas, armas próprias, aviso de evento no canto, marcador VOCÊ,
  velocidades 330/280, demais mapas/modos/mecânicas/controles e
  save/personalização.

## O que a v0.8.2-beta.1 entregou

- **Aviso de evento bem menor e no canto:** pílula de 184×30 no canto
  esquerdo abaixo do HUD de vida, só ícone, nome curto, segundos restantes
  e barrinha fina. Avisos semelhantes (gravidade/ondas/cabo) também
  compactos no canto e feed de abates menor, empilhados sem cobrir centro,
  personagens ou controles. Efeito visual do evento no mapa intacto.
- **Sem teleportes:** portais removidos dos 8 mapas/modos, da IA, do
  minimapa/prévia e do tutorial. Bots, spawns, itens e objetivos circulam
  andando/pulando, por portas, elevadores e plataformas, sem área isolada.
- **Jogador identificável:** marcador permanente só do jogador com nome
  “VOCÊ”, seta laranja pulsante acima da cabeça e anel laranja/branco nos
  pés, acompanhando corrida/pulo/agachamento/mira e sem confundir com aura.
- **Velocidade mais calma:** jogador 398 → 330 px/s e base dos bots
  338 → 280 px/s; aceleração 3900 → 3200, frenagem 3600 → 3000, ar
  2500 → 2100 e espaço 1900 → 1650, com fase/passada da corrida compensada
  para o pé plantado continuar sem deslizar.
- **Estação Aurora é a própria nave:** casco afunilado envolvendo as salas,
  proa pontuda à direita com janelões/nome, motores com chama na popa,
  cúpula da ponte, quilha curva e espaço ao redor. Conveses estreitos no
  topo/fundo e largos no meio; salas, paredes, portas para cima, elevadores,
  descompressão, gravidade baixa fora, Tempestade Solar, spawns, itens e
  objetivos dos modos ajustados ao contorno.

## O que a v0.8.1-beta.1 entregou

- Aura azul (escudo) e verde (cura) desenhada da máscara real da
  silhueta renderizada do personagem: contorno segunda pele seguindo
  cada curva da pose, sem oval/halo genérico e sem contorno permanente.
- Notificação de evento compacta (pílula no topo) e avisos semelhantes
  menores, sem duplicação no feed; efeito do evento no mapa intacto.
- Design individual das 12 armas na mão, no chão, nos cards e no HUD
  (silhueta/cor/detalhes próprios), mantendo empunhaduras, mira 360°,
  ponta do cano, recuo/recarga e skins.

## O que a v0.8.0-beta.1 entregou

- **Personagens reconstruídos do zero:** os 8 combatentes são desenhados em
  Canvas por um rig articulado próprio (`fighterRigPose`/`drawRigFigure`),
  sem atlas, sem quadros recortados e sem assets externos. Mesma anatomia,
  escala, altura, ponto dos pés e hitbox 36×64 para todos; cada personagem
  tem uniforme, equipamento, proteção/capacete ou acessório, cores e
  silhueta próprios. Robô é o único mecânico; ciborgue é majoritariamente
  humano; alienígena, zumbi e mutante são orgânicos, mas soldados; ninja é
  tecido.
- **Animações por partes:** idle com respiração, corrida com fase pelo
  deslocamento e pé plantado sem deslizar, impulsão/elevação/queda/pouso,
  propulsor no pulo duplo, agachamento ao mirar bem para baixo no chão
  (bots também podem usar ocasionalmente), tiro com recuo e clarão no cano,
  recarga com mão no carregador, flinch na direção do dano e morte com o
  corpo tombando antes de apagar na janela de respawn.
- **Mira 360° coerente:** tronco, cabeça e braços acompanham a mira; as mãos
  ficam nas empunhaduras e o projétil nasce na ponta real do cano nas 12
  armas, para jogador e bots.
- **Refinamento visual final:** arma na mão ~15% menor em comprimento e
  espessura (escala 0,80 → 0,68, empunhaduras/clarão/ejeção/aura
  acompanhando; ícones de chão/card/HUD no tamanho próprio), mãos/luvas com
  quatro dedos visíveis enrolados nas empunhaduras e polegar cruzando —
  luva padrão de tecido tático escuro tingido pelo detalhe, claras/escuras
  conforme a personalização —, coxa mais cheia afunilando até o joelho,
  panturrilha enchendo abaixo dele e joelheira de tecido alongada no eixo
  da canela, com tiras e costura, sem disco/junta circular.
- **Personalização preservada:** personagem, skins que recolorem o
  uniforme/equipamento, cores primária/detalhe/visor/luzes, capacete,
  antena, mochila, ombreiras, luvas, botas, cinto, emblema, padrão, rastro
  e cor/padrão das armas aparecem no novo desenho, na prévia grande e no
  retrato do HUD.
- **Aura segunda pele pelo rig:** verde ao coletar kit médico, azul ao
  coletar escudo e azul no impacto absorvido, seguindo cabeça, tronco,
  membros, mochila e arma na pose atual — sem bolha/círculo e sem contorno
  permanente.
- **Estado desta etapa:** código local pronto para revisão, ainda **sem
  compilar APK, sem publicar release e sem mexer na i3-Store**. A prova de
  toque, fluidez e leitura em tela real continua sendo o teste no POCO.

## O que a v0.7 entrega

- **Elenco da folha integrado:** os 8 personagens exatamente como nos
  modelos aprovados, com animações de parado/andar/correr/pular/
  propulsor/agachar (coletar/pouso)/atirar/recarregar/dano/morte/
  respawn/portal. Humano tem 8 quadros por ação; alienígena 3 e
  robô/zumbi/mutante/ninja 2, com ping-pong+bob; humana e ciborgue usam
  hero-transform (a folha não traz quadros deles) sem arma duplicada.
  Bots: Vex, Rubi, Toro, Nilo, Zora + Necro, Karg, Vera e Sombra, cada
  um com personalidade; Equipe/Capturar o Núcleo viraram 5 contra 5.
- **Mira 360° com arma da folha:** a arma gira na empunhadura da mão do
  quadro atual, braços acompanham, tronco inclina com a mira e o
  projétil/clarão nascem da ponta real do cano nas 12 armas (skins de
  cor/padrão preservadas). Armas/itens da folha também nos cards, HUD e
  pickups (kit médico, lata de energia).
- **Personalização do elenco:** personagem + 10 skins (recoloração só da
  armadura nos quadros de animação; modelo grande da skin na prévia),
  prévia grande com hero/retrato/capacete da folha e migração segura do
  save v0.6 (`bodyType`/`primary` → `character`/`skin`, mesma chave).
- **Aura só em coleta/impacto:** verde regenerando ao coletar kit médico,
  azul ao coletar escudo e azul reagindo no ponto quando o escudo absorve
  dano. Sem contorno permanente. A aura usa a máscara de silhueta do
  quadro atual (segunda pele), com cache de tingimento; sem atlas, volta
  a silhueta vetorial de reserva.
- **Paredes de verdade:** divisórias entre os cômodos da nave e casco
  lateral sólido; divisórias temáticas nos outros 7 mapas com vão de
  passagem. Colisão para lutadores (sem prender), projéteis param na
  parede, explosões respeitam cobertura e bots só atiram com visão livre.
- **Portas planas 2D que abrem para cima:** painel único de lâminas
  horizontais recolhendo na parede superior, trilhos finos no mesmo plano,
  sensor vermelho (fechada) / amarelo (movendo) / verde (aberta), abertura
  rápida para jogador e bots e nunca fecha em quem está no vão.
- **Recarga dentro do card:** "RECARREGANDO 62%", barra de recarga e
  durabilidade totalmente dentro do card da arma no canto superior.
- **Aurora em formato de nave:** o mapa é a nave (proa AURORA-1, cúpula,
  motores com chama, quilha/aleta, asas solares), salas no casco, exterior
  com gravidade baixa e fundo espacial vivo. Nenhuma navezinha decorativa
  dentro do hangar.
- **Eventos bem mais visuais nos 8 mapas:** banner grande com
  nome/descrição/mapa, contagem regressiva, barra de duração, alarmes nas
  bordas e efeito próprio (tempestade solar, sobrecarga com recarga rápida,
  apagão neon, ressonância, nevasca, tempestade de areia, correnteza e
  pulso EMP com gravidade instável), legível e escalado por qualidade.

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

## Tutorial dentro da partida: jogo parado

Ao abrir o tutorial pelo menu de pausa, a partida fica totalmente
congelada para o jogador não morrer lendo: bots, projéteis, dano,
timers da partida/campanha, eventos, armadilhas, regeneração/
imunidade, torreta/mecha, buffs e spawns não avançam. A explosão em
cadeia de barris usa timer da simulação, não relógio real. **Pular**
volta à tela de pausa e mantém o congelamento; **Voltar à partida**
retoma sem salto de tempo.

No multiplayer local, a pausa do tutorial é compartilhada: quem abre
pausa a partida dos dois celulares, o outro vê aviso e a tela de pausa
e não retoma sozinho. Só quem abriu retoma (Voltar à partida ou
CONTINUAR); se os dois abrirem, a partida só volta quando os dois
fecharem. Inputs enfileirados durante a leitura são descartados.
