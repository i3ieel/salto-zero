# Changelog

## v0.9.6-beta.6

- As 12 armas agora são claramente diferentes no card inferior, na
  mão e no chão: pistola curta prateada sem coronha, Vespa compacta
  verde-água com carregador curvo, Rifle Vetor azul longo com luneta,
  escopeta de madeira de cano duplo, Rifle Prisma verde extralongo
  com bipé, Muralha dourada em caixa com três canos, lança-granadas
  verde de tambor, Cometa laranja de tubo gigante com aletas, Pulso
  Neon magenta de bobinas e cristal, Lança de Íons ciano de trilhos
  gêmeos, Plasma roxo de tanque bulboso e Congelante azul-claro de
  sino com cristais. Cards inferiores maiores e proporções reais
  preservadas, sem mudar dano, mecânicas, desempenho ou o resto
  aprovado da beta.5. Atualiza por cima preservando o save.

## v0.9.6-beta.5

- Promoção integral da versão privada final aprovada por Gabriel no
  POCO ("Ficou ótimo"), com tudo dela e só a identidade oficial:
  animação diagonal seguindo a mira andando, no ar e recarregando;
  elevadores da Aurora com painel de chamada ao lado do poço em cada
  andar (botão USAR visível e tocável, sem ficar embaixo dele),
  chamada registrada mesmo saindo dali, luz/seta de direção, espera
  para embarcar, uma viagem por vez e fila de chamadas do outro
  andar, com bots chamando pelo mesmo painel; multiplayer local com
  convidado suave (personagem e tiros respondendo na hora, correções
  do anfitrião sem puxão, pacotes menores só com o que mudou e
  diagnóstico com ping/variação/perda); e carregamento das partidas
  bem mais rápido, mantendo porcentagem real, botão Cancelar e todo
  o resto aprovado da beta.4. Atualiza por cima preservando o save.

## v0.9.6-beta.4

- Promoção da versão privada final aprovada por Gabriel no POCO,
  corrigindo de vez o fantasma/duplicação da beta.3: o conjunto de
  imagens da partida (mapa, personagens, textos, HUD e itens) fica
  protegido e conferido antes de começar, sem nada ser apagado por
  cima durante o preparo ou o combate. HUD, textos e personagens
  voltam ao normal e o carregamento ficou mais rápido, mantendo
  porcentagem real e botão Cancelar.
- Arma na mão sincronizada: modelo, mãos nas empunhaduras, animação,
  recuo, clarão e tiro são sempre da mesma arma equipada, para
  jogador, bots e multiplayer local. A espada só aparece no golpe.
- Pegar uma arma não troca mais sozinho: ela fica guardada e a troca
  é escolha do jogador nos cards. Com o inventário cheio, sai a mais
  fraca guardada, nunca a que está na mão.
- Armas, vida e escudo do mapa sempre visíveis nos pedestais, e
  andar normal com qualquer arma, sem deslizar.
- Elevadores da Aurora com grade de segurança nos conveses: sem a
  cabine no andar, atravessa andando sem cair nem enganchar (jogador
  e inimigos); parando no centro, embarca e sobe/desce normal.
- Diagnóstico em Configurações volta a registrar os quadros da
  partida. Atualiza por cima da beta.3 preservando o save.

## v0.9.6-beta.3

- Correção direta da beta.2 a partir dos três vídeos do Gabriel no
  POCO. Personagem não anda mais sozinho: nenhum toque/tecla fantasma
  atravessa pausa, morte, menu, carregamento ou fim de partida, e no
  multiplayer local um comando antigo do convidado para de valer se
  parar de chegar.
- Cair no espaço ou para fora do mapa agora mata e renasce normal
  (jogador, bots e multiplayer local), sem ficar vivo flutuando para
  sempre fora da nave.
- Informações da tela de volta: vida/escudo, feed de abates, arma,
  nome e barras sobre a cabeça não ficam mais pretos — os textos e o
  HUD ganharam espaço protegido na memória de vídeo e são preparados
  por último, sem o banco de animações apagar nada.
- Carregamento da partida mais rápido: animações, nomes, HUD e
  equipamentos já preparados são reaproveitados entre partidas em vez
  de refeitos, mantendo porcentagem real e botão Cancelar, sem
  preparar nada no meio do combate.
- Mira para baixo, recarga andando, auras, desempenho e menu limpo
  da beta.2 preservados. Atualiza por cima preservando o save.

## v0.9.6-beta.2

- Correção direta da beta.1 a partir do vídeo e do diagnóstico do
  Gabriel no POCO (59,6 FPS médios mantidos): removida a caixa
  técnica de diagnóstico (GL/FPS/p95/draws/bake/cache) da HUD, da
  partida e da pausa. O diagnóstico continua só em Configurações,
  simplificado e opcional; "Mostrar FPS" mostra apenas o contador
  normal de FPS, sem caixa técnica.
- Mira para baixo coerente: jogador, bots e convidado LAN ganharam
  poses próprias de atirar para baixo agachado, correndo e no ar,
  com arma, mãos e corpo acompanhando a mira.
- Recarga andando de verdade: as pernas continuam correndo enquanto
  braços e arma recarregam (também parado e pulando), sem deslizar
  estático — para jogador, bots e LAN, que agora sincroniza a
  recarga e o agachamento.
- Desempenho, auras, menu limpo, loading com porcentagem/Cancelar,
  pedestais, destroços, armadilhas, barris e plataformas sólidas da
  beta.1 preservados. Atualiza por cima preservando o save.

## v0.9.6-beta.1

- Desempenho reconstruído por dentro, sem mudar a essência do jogo:
  tudo que a partida precisa é preparado antes dela começar, então o
  combate não fica preparando personagens, cenário e efeitos no meio
  do tiroteio. O desenho usa a GPU (WebGL) com retorno automático ao
  desenho normal se algo falhar, ritmo estável de 60 quadros e
  qualidade fixa durante a luta — sem cair para imagem borrada.
- Personagens animados de verdade com qualquer arma (corrida, pulo,
  mira, recarga, espada e morte) e auras de volta em todos os
  lutadores: verde ao curar, azul ao pegar escudo ou absorver dano e
  laranja só no período de imunidade ao renascer, coladas na silhueta
  e sem partes quadradas.
- Tela inicial limpa e sempre a mesma, mesmo depois de entrar e sair
  de um mapa. Ao iniciar a partida, o carregamento mostra a
  porcentagem real e tem botão Cancelar.
- Itens do mapa sobre pedestais baixos que não atrapalham a
  movimentação, sem círculo/sombra 3D; vida e escudo planos. O nome
  da arma some junto quando ela é coletada e nenhum item nasce dentro
  de parede ou plataforma.
- Torreta e mecha destruídos viram destroços reconhecíveis da mesma
  máquina. Armadilhas mais bonitas e legíveis, com nome e ícone do
  perigo. Barris explosivos no visual do jogo, com explosão nova.
- Plataformas sólidas por baixo: não dá mais para atravessar o chão
  pulando de uma plataforma para outra — sobe-se pelas aberturas,
  passagens e elevadores de cada mapa, e os bots usam essas rotas.
  Plataformas ao lado das portas da Aurora foram afastadas para não
  enganchar o pulo.
- Configurações mais limpas, com diagnóstico simplificado opcional
  (exportar/compartilhar só quando você tocar; nada é enviado
  sozinho e nenhum dado pessoal entra).
- Quem já jogava não perde nada: atualizar por cima da v0.9.5 mantém
  save, campanha, perfil, personalização, layout e configurações.

## v0.9.5-beta.1

- Otimização profunda de desempenho, sem mudar o visual nem as
  mecânicas: o jogo parou de derrubar a resolução interna até ficar
  borrado. No modo Qualidade a imagem fica nítida, perto da resolução
  real da tela, e a qualidade dinâmica agora corta primeiro o custo
  dos efeitos antes de mexer na resolução — com um piso alto, para
  nunca voltar à imagem lavada da versão anterior.
- O cenário parado (nave, salas, plataformas, paredes e fundo) agora
  é pré-desenhado em camadas reutilizáveis, do mesmo jeito que jogos
  grandes fazem: a cada quadro o jogo copia a parte visível em vez de
  redesenhar milhares de linhas e gradientes. Portas, elevadores,
  armadilhas, itens, personagens e efeitos continuam dinâmicos.
- Brilhos, gradientes, aura/contorno dos lutadores, minimapa, armas e
  textos reutilizam desenhos prontos em cache; só é desenhado o que a
  câmera realmente vê; partículas, projéteis e textos são
  reaproveitados em vez de criados e apagados sem parar. Menos
  travamento no tiroteio, nos eventos e com a aura ativa.
- Compatibilidade: o caminho oficial continua funcionando em GPUs
  diferentes (Adreno, Mali, PowerVR) pelo desenho otimizado atual.
  Um caminho WebGL experimental existe apenas para a camada de fundo
  e continua desligado por padrão, com retorno automático ao desenho
  normal se algo falhar — nada muda para quem joga.
- Quem já jogava não perde nada: atualizar por cima da v0.9.4 mantém
  save, campanha, perfil, personalização, layout e configurações.
- Cruzador Aurora, personagens, aura segunda pele, portas que abrem
  para cima, recarga no card, Assistência Preditiva 2.0, bots
  humanizados, espada automática e as 12 espadas/foices, campanha/
  chefes/dash/habilidades, torreta e mecha balanceados, 8 mapas,
  5 modos, 24 eventos, 24 armadilhas, tutorial com a partida parada,
  multiplayer local suave com equipes, personalização por gênero,
  mapas legíveis e zoom por pinça preservados. Sem teleportes.

## v0.9.4-beta.1

- Multiplayer local muito mais suave: o Jogador 2 não anda mais aos
  pulinhos. O anfitrião manda a partida de 20 a 30 vezes por segundo
  (conforme o desempenho), o outro celular desenha o movimento entre
  uma atualização e outra, prevê o próprio personagem e corrige sem
  tranco — teleporte só ao renascer. Pacotes atrasados são descartados
  e ações repetidas não executam duas vezes.
- Equipes no multiplayer local: no lobby, o anfitrião escolhe se o
  Jogador 2 entra como ALIADO ou OPONENTE (o padrão continua oponente,
  como antes). O convidado vê a escolha na hora e não altera mapa,
  modo nem equipe. Em Equipe x Equipe e Capturar o Núcleo é 5x5
  sempre: aliados jogam juntos com 3 bots contra 5; oponentes têm
  4 bots de cada lado. Em Arena Livre e Defender a Área, aliado vira
  partida de equipe 5x5 com placar de equipe; em Sobrevivência,
  aliado é cooperativo contra as ondas. Sem fogo amigo: tiro, espada
  automática, assistência e bots não acertam aliado, que aparece com
  marcador verde e o rótulo "Jogador 2 · ALIADO".
- Personalização por gênero: a tela começa escolhendo Feminino ou
  Masculino e só mostra os personagens e trajes daquele gênero.
  Trocar traje, cabelo, cor ou acessório nunca muda o personagem para
  o outro gênero, e cada gênero/personagem guarda o próprio visual.
  Quem já tinha um visual salvo não perde nada — ele é migrado e
  continua aparecendo para o outro jogador no multiplayer local.
- Mapas mais legíveis nos 8 cenários: fundo mais escuro e calmo,
  plataformas sólidas com a borda de cima clara, personagens com
  contorno e sombra mais fortes e o neon vivo só no que importa
  (itens, armadilhas, portas e eventos). Os nomes sobre os lutadores
  ficaram menores e sem duplicar. Colisão, layout e gameplay não
  mudaram, e o Cruzador Aurora continua o mesmo.
- Zoom de câmera por pinça: na partida, coloque dois dedos na área do
  jogo (fora dos joysticks, botões e cards) e afaste os dedos para
  aproximar a câmera ou junte para afastar. O zoom é contínuo e suave,
  com um pouquinho de embalo ao soltar, e vai um pouco além de Perto e
  Longe. Um indicador pequeno mostra o zoom e some sozinho, e a
  distância escolhida fica salva neste aparelho. Dá para pinçar
  segurando os joysticks com os polegares: movimento e tiro continuam,
  só os dedos da pinça não miram — e ao soltar um dedo, o outro não
  volta a atirar ou mover sozinho. Nas Configurações, Perto, Normal e
  Longe continuam como atalhos da mesma câmera e mostram onde a pinça
  deixou. O tutorial e o "Como jogar" explicam o gesto, e o zoom é só
  do seu aparelho: no multiplayer local, cada um usa o seu.
- Quem já jogava não perde nada: atualizar por cima da v0.9.3 mantém
  save, campanha, perfil, personalização, layout e configurações.
- Cruzador Aurora, personagens, aura segunda pele, portas que abrem
  para cima, recarga no card, Assistência Preditiva 2.0, bots
  humanizados, espada automática e as 12 espadas/foices, campanha/
  chefes/dash/habilidades, torreta e mecha balanceados, 8 mapas,
  5 modos, 24 eventos, 24 armadilhas e tutorial com a partida parada
  preservados. Sem teleportes.

## v0.9.3-beta.1

- Multiplayer local (LAN) corrigido: a sala encontrada fica
  selecionada de verdade e o botão ENTRAR usa o IP dela — antes o
  campo manual vazio apagava a seleção e o jogo dizia que faltava o
  IP. Digitar o código de 6 caracteres não quebra mais o layout com o
  teclado aberto, a sala não some da lista enquanto você digita e os
  status explicam claramente o que está acontecendo (procurando,
  sala selecionada, conectando, erro).
- Sem caixas atrapalhando: as caixas/coberturas sólidas foram
  removidas de todos os mapas, então dá para andar e correr sem
  travar nelas. Plataformas, paredes, portas que abrem para cima e
  elevadores continuam iguais. Partidas e saves antigos continuam
  compatíveis.
- Dez personalizações femininas novas na Personalização: Capitã
  Aurora, Engenheira Solar, Piloto Neon, Guarda Prisma, Exploradora
  do Deserto, Médica Orbital, Caçadora Lunar (ninja), Rainha do
  Vazio (alienígena), Valquíria Cibernética e Embaixadora Nebulosa
  (alienígena). Todas têm o mesmo tamanho, hitbox e atributos das
  outras — muda só o visual. Os bots também usam algumas delas e a
  sua escolha aparece para o outro jogador no multiplayer local.
- Armadilhas dos mapas, sem exagero: 24 no total, só 3 por mapa, em
  9 tipos diferentes combinando com cada cenário. Toda armadilha
  avisa antes de ativar (sinal visual e sonoro), fica ativa por um
  tempo, depois recarrega — dá para atravessar com timing. O dano é
  justo, por tempo dentro da área, e os bots tentam desviar. No
  multiplayer local elas são sincronizadas nos dois celulares e o
  dano é decidido pelo anfitrião, igual para os dois.
- Tutorial novo em duas partes, usando os dados reais do jogo (nada
  de texto de atualização): fora da partida, o "Como jogar" explica
  em 11 seções os menus, configurações, personalização, perfil,
  campanha, modos, mapas e o multiplayer local. Dentro da partida,
  pelo menu de pausa, o tutorial de mecânicas tem 15 passos que
  destacam os botões reais do seu layout (mover, pular, mirar,
  atirar, recarregar, usar torreta/mecha, espada, habilidade e
  mais), com Anterior, Próximo, Pular e Voltar.
- Com o tutorial aberto, a partida fica totalmente parada: bots,
  projéteis, dano, cronômetros, eventos, armadilhas, regeneração,
  imunidade de nascimento, torreta/mecha, buffs e nascimentos
  congelam — você não morre enquanto lê. No multiplayer local a
  pausa é compartilhada: quem abre o tutorial pausa os dois
  celulares, o outro vê o aviso de pausa e não consegue retomar
  sozinho; Pular mantém tudo parado e só volta ao jogo quando quem
  abriu fechar o tutorial (se os dois abrirem, só retoma quando os
  dois fecharem). Toques feitos durante a pausa são descartados, sem
  acumular comandos para quando o jogo voltar.
- Quem já jogava não perde nada: atualizar por cima da v0.9.2 mantém
  save, campanha, perfil, personalização, layout e configurações.
- Cruzador Aurora, personagens, aura segunda pele, portas que abrem
  para cima, recarga no card, Assistência Preditiva 2.0, bots
  humanizados, espada automática e as 12 espadas/foices, campanha/
  chefes/dash/habilidades, torreta e mecha balanceados, 8 mapas,
  5 modos e 24 eventos preservados. Sem teleportes.

## v0.9.2-beta.1

- Assistência Preditiva 2.0: a mira agora prevê onde o inimigo vai
  estar quando o tiro chegar (distância, velocidade da arma, corrida,
  pulo, queda e gravidade) e gruda suavemente no peito enquanto você
  segura a mira/tiro, acompanhando corrida, pulo, queda e dash. Solta
  ao puxar o joystick para longe, trocar de direção ou perder o
  inimigo atrás de parede — nunca trava na cabeça e arrastar o
  joystick vence a ajuda.
- Tiro que raspou pode corrigir um pouquinho no voo (magnetismo
  limitado, sem atravessar parede e sem virar teleguiado), área de
  ajuda maior com inimigo longe, na câmera Longe e com FPS baixo,
  tiro mais estável com o "+" no alvo, acerto por raspão só para os
  seus tiros e escolha do alvo pela chance real de acertar.
- Régua da assistência subida: Leve gruda pouquinho (parecida com a
  Normal antiga) e a Normal já é bem mais fácil (parecida com a Forte
  antiga, mais a previsão). Forte continua só em Difícil/Muito
  difícil e Muito forte só em Muito difícil, com os mesmos avisos e
  cadeados de antes.
- Sem círculo verde ao redor do inimigo: saiu a elipse que quebrava o
  visual dos personagens. Fica só o "+" verde com pontinho quando a
  mira está no alvo. A aura segunda pele continua igual.
- Bots mais humanos e combate mais justo: os bots erram de verdade
  (erro mínimo em toda rajada, mesmo no Muito difícil), preveem menos
  o seu movimento, giram a mira mais devagar, reagem um pouco mais
  devagar e fazem pausas reais entre rajadas — inclusive na torreta e
  no mecha. No máximo 2 bots focam um humano ao mesmo tempo (1 no
  Fácil) e o dano bot→humano cai um pouco no Difícil/Muito difícil.
- Matar ficou mais rápido com pistola e rifle: contra o escudo de
  bots, a pistola derrete o escudo 1,6× e o rifle 1,5× mais rápido.
  Outras armas, chefes e humano × humano no LAN não mudaram.
- Modo Qualidade mais leve: a resolução interna foi limitada e a
  qualidade dinâmica reage rápido quando o FPS cai (cortando efeitos
  caros e recuperando devagar), sem opção nova e sem mudar o visual
  de forma perceptível. Menos travamento no meio do tiroteio.
- Sobrevivência do jogador: você (e o convidado no LAN) nasce e
  renasce com escudo cheio (100) e 3 segundos de imunidade, mostrada
  pela aura laranja como segunda pele — atirar, usar a espada ou
  habilidade ofensiva encerra a imunidade na hora. Depois de 5
  segundos sem tomar dano, o escudo regenera +8/s até 100 e a vida
  +3/s até 100. Bots mantêm as regras anteriores.
- Espada automática: com um inimigo bem perto, na sua frente e na
  direção da mira, a espada corta sozinha (recarga de 1,1s). Vem
  ligada por padrão nas Configurações; ligada, o botão ESPADA some
  da tela para o layout ficar limpo; desligando, o botão volta para
  o corte manual (recarga de 0,72s). No editor de controles o botão
  continua lá como fantasma para posicionar. Não funciona dentro de
  torreta/mecha, não atravessa parede e não gira para trás sozinha.
- Coleção de 12 espadas e foices na Personalização: Básica Aurora,
  Longa Vetor, Pesada Cruzador, Dupla Íon, Mágica Vazio, Elemental
  Solar, Tática Rubi, Venenosa Prisma, Gigante Titã, Lendária Aurora
  Prime, Foice Sombria e Foice Lunar — modelos chunky com brilho
  próprio, lâmina rígida (sem duplicar nem entortar), rastro em faixa
  de luz e mão presa no cabo. Todas têm o mesmo dano, alcance e
  recarga: muda só o visual. A escolha salva sozinha e vale também
  para o seu personagem no multiplayer local.
- Quem já jogava não perde nada: atualizar por cima da v0.9.1 mantém
  save, campanha, perfil, personalização, layout e configurações; a
  espada automática entra ligada e a espada começa na Básica Aurora.
- Cruzador Aurora, personagens, aura segunda pele, portas que abrem
  para cima, recarga no card, campanha/chefes/dash/habilidades,
  torreta e mecha balanceados, 8 mapas, 5 modos, 24 eventos, perfil
  e multiplayer local preservados. Sem teleportes.

## v0.9.1-beta.1

- Configurações sem palavras cortadas: "Difícil", "Qualidade" e todas
  as opções novas aparecem inteiras no celular em paisagem, com botões
  que se ajustam à largura da tela.
- Botão/gesto voltar do Android de verdade: em partida abre o menu de
  pausa (não fecha o jogo), fora de partida volta à tela anterior e na
  tela principal pergunta se você quer mesmo sair, num card do próprio
  jogo. Vale para configurações, editor de controles, campanha, perfil,
  multiplayer local e seletores.
- Botão verde USAR só quando precisa: some da tela longe de mecha e
  torreta, aparece suavemente ao entrar no raio de uso e continua
  visível dentro do equipamento para sair. No editor de controles ele
  continua lá como fantasma tracejado para você posicionar.
- Assistência de mira melhorada e configurável: Desligada, Leve,
  Normal, Forte e Muito forte, com magnetismo mais forte, área de
  ajuda maior, fricção ao passar pelo alvo, acompanhamento do
  movimento do inimigo, alvo estável e sinal claro no "+" com contorno
  no inimigo. Sem mudar dano nem área de acerto.
- Nova dificuldade Muito difícil e regra justa da assistência: Forte só
  pode ser usada em Difícil ou Muito difícil (o jogo pergunta qual você
  quer jogar e trava Fácil/Normal com cadeado); Muito forte só em Muito
  difícil (ao confirmar, o jogo muda a dificuldade sozinho e bloqueia
  as mais baixas). Baixar a assistência destrava tudo. A compensação é
  essa trava visível, sem aumento escondido.
- Campanha e multiplayer local respeitam a regra: no LAN, cada jogador
  usa a própria assistência no seu celular e a dificuldade dos bots é
  a maior exigida pelas assistências dos dois, mostrada no lobby.
- Quem já jogava não perde nada: save, campanha, perfil,
  personalização, layout dos controles e dificuldade continuam; a
  assistência começa em Normal.
- Cruzador Aurora, personagens, aura segunda pele, portas que abrem
  para cima, campanha/chefes, dash/espada/habilidades, torreta e mecha
  balanceados, eventos, mapas/modos e multiplayer local preservados.

## v0.9.0-beta.1

- Campanha com história: "Eco do Salto" com 10 missões, diálogos,
  objetivos variados e 3 chefes de fase; ao concluir, libera o lado
  inimigo "A Voz do Vazio" com mais 7 missões. Progresso salvo.
- Novos movimentos e combate: dash rápido, espada sacada das costas
  (botão ESPADA), habilidade especial de cada personagem, recompensas
  por sequência de abates, armas raras (incomum/rara/lendária),
  melhorias temporárias e coberturas destrutíveis.
- Torreta de verdade: design blindado com base giratória e cano pesado,
  20 segundos de uso por carga, recarga de 25 segundos, vida 260,
  piloto sem arma pessoal na mão e saída automática sem dano.
- Mecha novo: robô de combate com pernas mecânicas articuladas andando,
  cabine blindada com piloto visível sem arma pessoal, braço-canhão
  seguindo a mira, luzes/sensor e dano progressivo. Balanceado: vida
  520, 30 segundos de uso, recarga de 25 segundos e respawn de 30
  segundos. Bots também usam.
- HUD do mecha/torreta compacto: tempo e vida numa pílula pequena no
  canto esquerdo, marcador "VOCÊ" some dentro do equipamento, aviso
  pequeno "USAR" só quando você está perto e botão USAR aceso para
  entrar/sair. Sem cards grandes cobrindo a ação.
- Perfil do jogador com XP, nível, patente, estatísticas, recordes por
  mapa e histórico recente.
- Multiplayer local: dois celulares na mesma rede Wi-Fi, sala com
  descoberta automática e código de 6 caracteres (ou IP + código),
  bots completando a partida. Sem servidor na internet.
- Câmera corrigida nos limites: acompanha o personagem nas laterais e
  principalmente em cima da nave na Estação Aurora ao pular/flutuar,
  sem esconder atrás do HUD, em todos os mapas e distâncias.
- Mira equilibrada: assistência leve sem travar, joystick com ajuste
  fino, sinal discreto no "+" sobre inimigo, bots mais humanos (reação
  maior, erro persistente por rajada, menos previsão perfeita, pausas
  maiores) e dificuldade Fácil/Normal/Difícil nas configurações.
- Eventos expandidos: agora são 3 eventos por mapa (24 no total),
  sorteados sem repetir o mesmo seguido, com aviso de 4 segundos no
  canto, duração de 15 a 20 segundos e efeitos reais nos personagens
  (dreno de escudo, flutuação, zonas de impacto, vento, hologramas,
  miragens e mais), sempre com forma de se proteger e bots procurando
  abrigo. Intensidade conforme a dificuldade.
- Cruzador Aurora, personagens, aura segunda pele, portas que abrem
  para cima, recarga no card, armas próprias, aviso de evento no
  canto, sem teleportes, marcador VOCÊ, velocidades e seu visual/
  configurações salvas foram preservados.

Publicada em 2026-12-28 como prerelease na i3-Store (build
52328346973, APK 990.593 bytes, versionCode 13, mesma assinatura).

## v0.8.3-beta.1

- A Estação Aurora agora é o Cruzador Aurora: o mapa inteiro virou uma
  nave militar de verdade, com casco grosso em camadas envolvendo as
  salas, proa evidente com o nome AURORA-1, torre de comando com antena
  no topo, canhões externos, janelões, luzes de navegação e dois
  motores grandes atrás com chamas animadas. Dá para reconhecer a nave
  de longe, na escolha de mapa e durante a partida.
- Por dentro continuam as 12 salas com paredes e portas planas que
  abrem para cima, os 2 elevadores ligando os andares, as câmaras de
  descompressão para sair ao espaço e a gravidade baixa lá fora, com a
  Tempestade Solar. Spawns, armas, itens e objetivos dos modos foram
  ajustados ao novo casco, sem teleportes e sem áreas isoladas.
- Personagens, animações, aura nas curvas do corpo, armas com design
  próprio, marcador do jogador, velocidade mais calma e seu visual
  salvo foram preservados.

## v0.8.2-beta.1

- Aviso de evento bem menor e no canto: a Tempestade Solar e os outros
  eventos agora avisam numa pílula pequena no canto esquerdo da tela, só
  com ícone, nome curto, segundos restantes e uma barrinha fina. Nada de
  faixa larga no meio da tela atrapalhando enxergar o combate. Avisos
  parecidos (gravidade baixa, ondas) também ficaram compactos no canto.
  O efeito do evento no mapa continua o mesmo.
- Sem teleportes: os portais foram removidos de todos os mapas e modos.
  Ninguém muda de lugar de repente no meio do combate; a circulação agora
  é andando e pulando, por plataformas, portas e elevadores.
- Você sempre identificável: seu personagem ganhou marcador próprio e
  permanente — nome “VOCÊ”, setinha laranja acima da cabeça e anel nos
  pés — para não se perder no meio de muita gente. Os bots continuam só
  com nome e barrinha de vida, sem esse marcador.
- Corrida mais calma e controlável: a velocidade dos personagens diminuiu
  de forma equilibrada para você e para os bots, com aceleração, frenagem
  e ritmo das pernas ajustados para continuar responsivo sem deslizar.
- Estação Aurora sendo a própria nave: o mapa inteiro agora tem formato
  de nave espacial, com casco afunilado envolvendo as salas, proa pontuda
  com janelões e nome, motores com chama atrás, cúpula da ponte, quilha
  curva e espaço ao redor. As salas acompanham o contorno da nave, com
  portas que abrem para cima, elevadores, câmaras de descompressão e
  gravidade baixa lá fora.
- Personagens, animações, aura nas curvas do corpo e armas com design
  próprio das versões anteriores foram preservados, assim como seu visual
  e suas configurações salvas.

## v0.8.1-beta.1

- Aura de verdade como segunda pele: o contorno azul do escudo e o verde
  da cura agora seguem as curvas exatas do corpo na pose atual —
  capacete, ombros, braços, arma, pernas e botas — correndo, pulando,
  agachando e mirando, sem aquele brilho oval ao redor do personagem.
  Continua aparecendo só ao coletar escudo/kit médico e quando o escudo
  absorve o dano.
- Aviso de evento compacto: a notificação da Tempestade Solar e dos
  outros eventos virou uma pílula pequena no topo da tela, com nome,
  descrição curta, contagem e barrinha de duração, sem cobrir a ação.
  O efeito do evento no mapa continua o mesmo. Avisos semelhantes
  (gravidade, ondas) também ficaram menores e sem duplicação.
- Cada arma com design próprio: as 12 armas ganharam silhueta, cor e
  detalhes reconhecíveis na mão e no chão — pistola compacta,
  submetralhadora com supressor, rifle com luneta, escopeta de madeira
  com cano duplo, rifle de precisão com bipé, metralhadora pesada com
  cano triplo, lança-granadas de tambor, lançador de tubo enorme,
  pulso de bobinas, lança de íons com trilhos, plasma com tanque e
  congelante com sino e cristais. Skins de arma continuam valendo.
- Personagens e animações aprovados da v0.8 intactos, assim como
  mecânicas, mapas, modos, bots, controles e seu visual salvo.

## v0.8.0-beta.1

- Personagens reconstruídos do zero: humano, humana, alienígena, robô,
  zumbi, mutante, ciborgue e ninja agora são combatentes 2D de perfil
  desenhados e animados por um rig articulado em código, com proporções
  de soldado sci-fi, mesma escala/altura/ponto dos pés e silhuetas
  legíveis. Só o robô é mecânico; o ciborgue é majoritariamente humano.
- Animações novas e independentes por partes do corpo: parado com
  respiração, corrida com pernas/joelhos/braços/tronco/cabeça e pés sem
  deslizar, impulsão, elevação, queda e aterrissagem, propulsor no pulo
  duplo, tiro com recuo e clarão, recarga com a mão no carregador, dano
  com reação na direção do impacto e morte tombando o corpo.
- Mira de verdade em 360° mantida e refinada: tronco, cabeça, braços e
  mãos acompanham a direção, as mãos ficam nas empunhaduras e o tiro
  nasce da ponta real do cano em qualquer direção. Mirar bem para baixo
  no chão agora agacha o personagem.
- Aura como segunda pele do corpo novo: verde só ao regenerar com o kit
  médico, azul só ao pegar escudo e quando o escudo absorve o dano no
  impacto — fora isso, nenhum contorno permanente.
- Personalização completa adaptada aos personagens novos (personagem,
  skin, cores, capacete, antena, mochila, ombreiras, luvas, botas,
  cinto, emblema, padrão, rastro do propulsor e skins de armas), com
  prévia grande e retrato no HUD usando o desenho novo. Seu visual salvo
  continua valendo.
- Todo o resto foi preservado: mecânicas, combate, 12 armas, física,
  8 mapas (Estação Aurora em formato de nave, portas para cima, paredes
  divisórias, gravidade fora do casco), 5 modos, bots com personalidade,
  eventos visuais, interface e controles Android. O pacote ficou mais
  leve, sem os arquivos de imagem antigos dos personagens.

## v0.7.0-beta.1

- Os personagens da folha entraram no jogo: humano, humana, alienígena,
  robô, zumbi, mutante, ciborgue e ninja, exatamente com os modelos
  aprovados, animados para parar, andar, correr, pular, usar o propulsor,
  agachar ao coletar/pousar, atirar, recarregar, tomar dano, morrer,
  renascer e passar por portal.
- Personalização nova: escolha o personagem e a skin dele (humano
  vermelho/verde/azul/dourado, ciborgue branco e armaduras coloridas do
  robô), com prévia grande do modelo e retrato. Seu visual salvo da
  versão anterior é convertido automaticamente, sem perder nada.
- Os bots agora são o elenco inteiro: Vex, Rubi, Toro, Nilo e Zora
  ganharam Necro (zumbi), Karg (mutante), Vera (ciborgue) e Sombra
  (ninja), cada um com personalidade e estilo próprios. Equipe x Equipe
  e Capturar o Núcleo viraram 5 contra 5.
- Mira de verdade em 360°: a arma gira na mão do personagem e o tiro
  nasce da ponta do cano em qualquer direção, sem arma duplicada.
- Aura como segunda pele do corpo: verde só ao regenerar com o kit
  médico, azul só ao pegar escudo e quando o escudo absorve o dano no
  impacto — fora isso, nenhum contorno permanente.
- Estação Aurora em formato de nave inteira, com salas separadas por
  paredes de verdade (tiros não atravessam), portas planas que abrem
  para cima com sensor vermelho/amarelo/verde, elevadores, câmaras de
  descompressão e gravidade baixa fora da nave.
- Eventos de cada mapa bem mais visuais, com aviso grande, contagem
  regressiva e efeito inconfundível; e a recarga agora fica inteirinha
  dentro do card da arma, sem vazar para fora.

## v0.6.0-beta.1

- A Estação Aurora virou uma nave inteira: ponte de comando, hangar,
  engenharia/reator, enfermaria, carga, corredores e janelões, com portas
  automáticas com sensor, elevadores e câmaras de descompressão. Fora da
  nave, gravidade do espaço: queda lenta, saltos altos e flutuação.
- Aura nova de escudo (ciano) e cura (verde) contornando o corpo, forte ao
  coletar e reagindo no ponto do impacto. Morte em partículas da cor da
  armadura e marcador de acerto/eliminação na mira.
- Personalização completa: corpo masculino/feminino, cores, capacete,
  antena, mochila/propulsor, ombreiras, luvas, botas, cinto, emblema,
  padrões de armadura, rastro do propulsor e skins de armas, com prévia
  animada e botão aleatório.
- 4 mapas novos (Lua de Gelo, Colônia do Deserto, Estação Submersa e
  Cidade Abandonada) — total de 8 mapas + aleatório — e 4 modos novos:
  Equipe x Equipe, Capturar o Núcleo, Defender a Área e Sobrevivência em
  ondas, além da Arena Livre clássica.
- Bots com personalidade (nome, visual e estilo próprios), eventos
  temporários em cada mapa, barris explosivos, painéis que abrem atalhos,
  plataformas de lançamento e iluminação dinâmica.
- Configurações novas: qualidade gráfica (desempenho/qualidade), vibração
  ao tomar dano/eliminar, contador de FPS e números de dano ligáveis.

## v0.5.0-beta.1

- Armas de um tiro agora repetem sozinhas na própria cadência enquanto
  você segura o joystick de mira; a mira na tela virou só um “+”.
- Você carrega no máximo 5 armas (contando a pistola): ao acabar a
  munição ou quebrar, troca sozinho; pegar arma nova com o inventário
  cheio substitui a em uso (ou a mais fraca, com a pistola na mão).
- Recarga com barrinha acima da cabeça, sem ficar cortada.
- Cada mapa ganhou construções próprias (nave e antenas, reator e
  guindaste, pontes e letreiros, cristais e mineração) e fundos bem
  mais animados, com o planeta girando de verdade.

## v0.4.1-beta.1

- Correção: os tiros agora nascem na ponta da arma em qualquer direção,
  sem parecer que saem do chão.
- Correção: as pernas acompanham a direção da corrida, sem movimento de
  andar para trás.

## v0.4.0-beta.1

- Abertura animada do nome do jogo (tocar pula) e 4 mapas escolhíveis
  (Estação Aurora, Hangar do Reator, Terraços de Neon, Gruta Prisma)
  + Aleatório, com revanche/troca de mapa no fim da partida.
- Joystick direito de mira/tiro como forma principal (tiro por toque vira
  opção), bots equilibrados sem focar só no jogador, durabilidade das
  armas, escudo mais eficiente, portais 2D no chão, tronco seguindo a
  mira, animações/modelo melhores, sons e trilha produzidos e
  informativo da arma mais compacto.

# SALTO ZERO — changelog

<!-- A primeira seção ## vira as notas da release (publish-release.yml).
     Escrever em linguagem do jogador: o que entrou/melhorou. -->

## v0.3.0-beta.1

- Controles refeitos: resposta muito melhor, 3 tipos (só joystick,
  joystick + pular, setas + pular) e layout personalizável arrastando os
  botões na tela.
- Tiro novo: toque e segure na tela na direção do alvo (sem mira travada e
  sem botão ATIRAR).
- Sem paredes/obstáculos: circulação aberta, cenário mais detalhado e
  pickups 3D bem maiores.
- Personagem e armas mais realistas, animações de tiro/recarga/coleta,
  sons de disparo refeitos e música de fundo com volume próprio.
- Recarga visível (automática e pelo botão ↻) e configurações acessíveis
  dentro da partida, sem perder o placar.

## v0.2.0-beta.1

- Controles novos: botões de direção no lugar do joystick, botão ATIRAR com
  mira travada no inimigo mais próximo e cards de armas embaixo da tela.
- 12 armas normais e futuristas, inventário com várias armas e spawns que
  mudam de lugar pelo mapa.
- Cenário maior, com coberturas, obstáculos, portais e fundo animado;
  personagens mais humanoides.
- Partida de 5 minutos: vence quem tiver a maior pontuação.
- Menus menores e minimalistas, câmera mais afastada com opção de distância
  e informações completas na parte superior da tela.

## v0.1.0-beta.1

- Primeira versão jogável de teste (beta): núcleo da arena, controles
  na tela e bots. Em teste no celular — pode ter falhas.
