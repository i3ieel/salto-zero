/*
 * SALTO ZERO — dados de campanha (versão privada, conteúdo original)
 * ------------------------------------------------------------------
 * Arquivo SOMENTE de dados + validação. Não desenha, não altera o jogo
 * e não depende de game.js: pode ser carregado antes ou depois dele.
 *
 * Uso no navegador:
 *   <script src="campaign-data.js"></script>
 *   const dados = window.SALTO_CAMPAIGN_DATA;
 *   const resultado = dados.validate();            // { ok, errors, warnings }
 *   const missoes = dados.getCampaignMissions('campanha_principal');
 *   const liberada = dados.isCampaignUnlocked('campanha_inimiga', ['campanha_principal']);
 *
 * Uso no Node (testes):  const dados = require('./campaign-data.js');
 *
 * Convenções:
 * - IDs estáveis em snake_case, nunca reaproveitados (salvos no progresso).
 * - mapId / modeId / character referenciam os IDs já usados pelo jogo.
 * - objective.type é um dos valores de objectiveTypes; target é a meta
 *   numérica (abates, segundos, ondas, itens, painéis...).
 * - Diálogos em PT-BR: dialogue.before / dialogue.after são listas de
 *   { speaker, character, side, text }; dialogue.during é opcional e
 *   traz falas por gatilho abstrato (ex.: 'metade', 'chefe_fase_2').
 */
(function (global) {
  'use strict';

  var DATA = {
    schemaVersion: 1,
    version: '1.0.0',
    locale: 'pt-BR',
    title: 'SALTO ZERO — Campanhas',

    /* Referências válidas (espelham os IDs do jogo; não criam mapas novos) */
    maps: [
      { id: 'aurora',   name: 'Estação Aurora',     note: 'Cruzador Aurora: a nave militar inteira, salas e espaço lá fora.' },
      { id: 'hangar',   name: 'Hangar do Reator',   note: 'Núcleo de energia no centro, anéis de plataformas.' },
      { id: 'neon',     name: 'Terraços de Neon',   note: 'Telhados da cidade futurista, saltos longos.' },
      { id: 'gruta',    name: 'Gruta Prisma',       note: 'Caverna de cristais, escadarias diagonais.' },
      { id: 'gelo',     name: 'Lua de Gelo',        note: 'Terraços congelados sob aurora boreal, chão escorregadio.' },
      { id: 'deserto',  name: 'Colônia do Deserto', note: 'Dunas, domos da colônia e pirâmide de plataformas.' },
      { id: 'submersa', name: 'Estação Submersa',   note: 'Bolhas, corais e flutuação suave no fundo do oceano.' },
      { id: 'cidade',   name: 'Cidade Abandonada',  note: 'Telhados em ruínas de outro planeta, chuva e névoa.' }
    ],
    modes: [
      { id: 'arena',    name: 'Arena',        note: 'Todos contra todos; vence quem cumpre a meta de abates.' },
      { id: 'team',     name: 'Equipes',      note: 'Dois times; a meta é coletiva.' },
      { id: 'core',     name: 'Núcleo',       note: 'Capturar e segurar o núcleo de energia.' },
      { id: 'defend',   name: 'Defesa',       note: 'Proteger um ponto contra ondas de atacantes.' },
      { id: 'survival', name: 'Sobrevivência', note: 'Aguentar tempo ou ondas com vidas limitadas.' }
    ],
    characters: [
      { id: 'humano',     name: 'Humano',     faction: 'aurora' },
      { id: 'humana',     name: 'Humana',     faction: 'aurora' },
      { id: 'alienigena', name: 'Alienígena', faction: 'neutro' },
      { id: 'robo',       name: 'Robô',       faction: 'ambos' },
      { id: 'zumbi',      name: 'Zumbi',      faction: 'vazio' },
      { id: 'mutante',    name: 'Mutante',    faction: 'vazio' },
      { id: 'ciborgue',   name: 'Ciborgue',   faction: 'vazio' },
      { id: 'ninja',      name: 'Ninja',      faction: 'vazio' }
    ],
    difficulties: [
      { id: 'facil',   label: 'Fácil',   level: 1, botSkill: 0.35 },
      { id: 'normal',  label: 'Normal',  level: 2, botSkill: 0.55 },
      { id: 'dificil', label: 'Difícil', level: 3, botSkill: 0.75 },
      { id: 'extremo', label: 'Extremo', level: 4, botSkill: 0.92 }
    ],
    objectiveTypes: [
      { id: 'eliminations',  label: 'Abates',               unit: 'abates' },
      { id: 'team_score',    label: 'Pontos da equipe',     unit: 'pontos' },
      { id: 'survive_time',  label: 'Sobreviver (tempo)',   unit: 'segundos' },
      { id: 'survive_waves', label: 'Sobreviver (ondas)',   unit: 'ondas' },
      { id: 'capture_core',  label: 'Capturar o núcleo',    unit: 'capturas' },
      { id: 'defend_point',  label: 'Defender o ponto',     unit: 'segundos' },
      { id: 'collect_items', label: 'Coletar itens',        unit: 'itens' },
      { id: 'activate_panels', label: 'Ativar painéis',     unit: 'painéis' },
      { id: 'escort_drone',  label: 'Escoltar a sonda',     unit: 'pontos de rota' },
      { id: 'defeat_boss',   label: 'Derrotar o chefe',     unit: 'chefes' }
    ],

    /* ------------------------------------------------------------------ */
    /* Chefes                                                              */
    /* ------------------------------------------------------------------ */
    bosses: [
      {
        id: 'boss_titao_mk9',
        name: 'Titão MK-9',
        title: 'Robô de guerra do Hangar do Reator',
        character: 'robo',
        faction: 'vazio',
        homeMapId: 'hangar',
        scale: 1.9,
        hpMultiplier: 14,
        speedMultiplier: 0.62,
        description: 'Um robô de guerra de quase três metros, blindagem de placas rebitadas e um reator exposto nas costas. Foi construído para guardar o núcleo — e agora obedece a outra voz.',
        weakness: {
          id: 'reator_das_costas',
          label: 'Reator exposto nas costas',
          description: 'A placa traseira abre sempre que o Titão usa a rajada de mísseis. Acerte o núcleo laranja nas costas para dano triplo e para interromper o próximo ataque.',
          damageMultiplier: 3,
          hint: 'Espere a rajada, salte por cima dele e atire nas costas.'
        },
        resistances: [
          { type: 'frontal', label: 'Blindagem frontal', description: 'Tiros de frente causam metade do dano.' },
          { type: 'empurrao', label: 'Massa', description: 'Quase não sofre empurrão de explosões.' }
        ],
        attacks: [
          { id: 'rajada_misseis', name: 'Rajada de mísseis', telegraph: 'Ombros abrem e apitam por 0,8s.', pattern: '6 mísseis em arco que perseguem devagar.', cooldownSeconds: 9, opensWeakness: true },
          { id: 'pisao_sismico', name: 'Pisão sísmico', telegraph: 'Levanta a perna e o chão treme.', pattern: 'Onda de choque no chão dos dois lados; pule para evitar.', cooldownSeconds: 7, opensWeakness: false },
          { id: 'canhao_de_pulso', name: 'Canhão de pulso', telegraph: 'Linha de mira vermelha por 1s.', pattern: 'Um tiro pesado e rápido em linha reta.', cooldownSeconds: 5, opensWeakness: false },
          { id: 'chamada_drones', name: 'Chamada de drones', telegraph: 'Antena pisca e ele para de andar.', pattern: 'Convoca 2 robôs menores; só na fase 3.', cooldownSeconds: 16, opensWeakness: false }
        ],
        phases: [
          { id: 'fase_1', hpAbove: 0.66, label: 'Sentinela', behavior: 'Anda devagar pelo centro, alterna canhão de pulso e pisão sísmico.', attackIds: ['canhao_de_pulso', 'pisao_sismico'] },
          { id: 'fase_2', hpAbove: 0.33, label: 'Fúria do reator', behavior: 'Fica 30% mais rápido, libera a rajada de mísseis e expõe o reator após cada rajada.', attackIds: ['canhao_de_pulso', 'pisao_sismico', 'rajada_misseis'] },
          { id: 'fase_3', hpAbove: 0, label: 'Sobrecarga', behavior: 'Fumaça e faíscas; convoca drones e encadeia pisão + rajada. O reator fica aberto por mais tempo.', attackIds: ['pisao_sismico', 'rajada_misseis', 'chamada_drones'] }
        ],
        minions: [{ character: 'robo', count: 2, note: 'Drones menores da fase 3.' }],
        lines: {
          intro: 'UNIDADE MK-9 ATIVA. INTRUSO IDENTIFICADO. REMOVENDO.',
          phase2: 'REATOR EM 70%. PROTOCOLO DE FÚRIA LIBERADO.',
          phase3: 'DANOS CRÍTICOS. CHAMANDO REFORÇOS. NÃO VOU CAIR SOZINHO.',
          defeat: 'SISTEMAS... DESLIGANDO. O NÚCLEO... É DE VOCÊS...',
          taunts: ['BLINDAGEM INTACTA. TENTE DE NOVO.', 'VOCÊ É PEQUENO. O HANGAR É MEU.']
        },
        rewards: { xp: 600, unlocks: [{ type: 'badge', id: 'emblema_titao_caido', label: 'Emblema: Titão Caído' }] },
        arenaTips: ['Use os anéis de plataformas para ficar acima do pisão sísmico.', 'Guarde a arma mais forte para a janela do reator aberto.']
      },
      {
        id: 'boss_colosso_prisma',
        name: 'Colosso de Prisma',
        title: 'Mutante gigante da Gruta Prisma',
        character: 'mutante',
        faction: 'vazio',
        homeMapId: 'gruta',
        scale: 2.1,
        hpMultiplier: 12,
        speedMultiplier: 0.78,
        description: 'Um mutante enorme coberto de cristais que cresceram sobre a pele. Cada cristal guarda um pouco da energia do Salto — e ele sente dor toda vez que um quebra.',
        weakness: {
          id: 'cristais_do_peito',
          label: 'Cristais do peito',
          description: 'Três cristais brilhantes no peito funcionam como escudo. Quebre os três para deixá-lo atordoado por 4 segundos, recebendo dano dobrado.',
          damageMultiplier: 2,
          hint: 'Acerte os cristais brilhantes, não a pele de pedra.'
        },
        resistances: [
          { type: 'pele_de_pedra', label: 'Pele de pedra', description: 'Dano no corpo reduzido em 40% enquanto os cristais estiverem inteiros.' },
          { type: 'veneno', label: 'Sangue de cristal', description: 'Imune a efeitos de lentidão.' }
        ],
        attacks: [
          { id: 'arremesso_cristal', name: 'Arremesso de cristal', telegraph: 'Arranca um cristal do ombro e mira por 0,7s.', pattern: 'Projétil que explode em estilhaços ao bater.', cooldownSeconds: 6, opensWeakness: false },
          { id: 'investida', name: 'Investida', telegraph: 'Raspa o pé no chão e ruge.', pattern: 'Corre em linha reta; se bater na parede, fica atordoado por 2s.', cooldownSeconds: 10, opensWeakness: true },
          { id: 'chuva_estilhacos', name: 'Chuva de estilhaços', telegraph: 'Olha para o teto e os cristais brilham.', pattern: 'Estilhaços caem do teto em três pontos marcados.', cooldownSeconds: 12, opensWeakness: false },
          { id: 'rugido', name: 'Rugido sísmico', telegraph: 'Inspira fundo, peito acende.', pattern: 'Empurra quem estiver perto e chama zumbis da gruta; só na fase 3.', cooldownSeconds: 15, opensWeakness: false }
        ],
        phases: [
          { id: 'fase_1', hpAbove: 0.66, label: 'Guardião da gruta', behavior: 'Arremessa cristais de longe e protege o peito com o braço.', attackIds: ['arremesso_cristal'] },
          { id: 'fase_2', hpAbove: 0.33, label: 'Fera ferida', behavior: 'Passa a investir pelo mapa; bater na parede o deixa vulnerável.', attackIds: ['arremesso_cristal', 'investida', 'chuva_estilhacos'] },
          { id: 'fase_3', hpAbove: 0, label: 'Cristal rachado', behavior: 'Os cristais restantes pulsam; rugido chama zumbis e a chuva de estilhaços fica mais frequente.', attackIds: ['investida', 'chuva_estilhacos', 'rugido'] }
        ],
        minions: [{ character: 'zumbi', count: 3, note: 'Zumbis chamados pelo rugido da fase 3.' }],
        lines: {
          intro: 'GRRR... MINHA GRUTA. MEUS CRISTAIS. SAI!',
          phase2: 'VOCÊ QUEBROU... DOEU! AGORA EU QUEBRO VOCÊ!',
          phase3: 'A LUZ... ESTÁ SAINDO DE MIM... NÃO DEIXO!',
          defeat: 'Os cristais... ficaram quietos... finalmente... quietos...',
          taunts: ['PEDRA NÃO SENTE TIRO!', 'VEM CÁ, FORMIGA DE FERRO!']
        },
        rewards: { xp: 550, unlocks: [{ type: 'cosmetic', id: 'trail_estilhacos_prisma', label: 'Rastro: Estilhacos de Prisma' }] },
        arenaTips: ['Fique perto de uma parede quando ele raspar o pé: a investida vira sua chance.', 'As escadarias diagonais são o melhor ângulo para os cristais do peito.']
      },
      {
        id: 'boss_comandante_vorian',
        name: 'Comandante Vorian',
        title: 'Líder da Legião do Vazio',
        character: 'ciborgue',
        faction: 'vazio',
        homeMapId: 'aurora',
        scale: 1.15,
        hpMultiplier: 10,
        speedMultiplier: 1.12,
        description: 'Ex-oficial do Cruzador Aurora que atravessou o primeiro Salto e voltou diferente: metade homem, metade máquina, e convencido de que o Vazio enxerga mais longe que qualquer tripulação.',
        weakness: {
          id: 'elo_neural',
          label: 'Elo neural sobrecarregado',
          description: 'Depois de cada teleporte curto, o elo neural na nuca dele pisca por 1,5s. Acertar nesse instante causa dano dobrado e cancela o próximo teleporte.',
          damageMultiplier: 2,
          hint: 'Não atire no vazio: espere ele reaparecer e mire na nuca brilhante.'
        },
        resistances: [
          { type: 'escudo_pessoal', label: 'Escudo pessoal', description: 'Recarrega um escudo curto sempre que teleporta sem ser interrompido.' },
          { type: 'queda', label: 'Botas gravitacionais', description: 'Não sofre dano nem lentidão ao cair de grandes alturas.' }
        ],
        attacks: [
          { id: 'rajada_precisa', name: 'Rajada precisa', telegraph: 'Mira com o braço-máquina por 0,5s.', pattern: 'Três tiros rápidos e muito precisos.', cooldownSeconds: 4, opensWeakness: false },
          { id: 'salto_curto', name: 'Salto curto', telegraph: 'Some num clarão violeta.', pattern: 'Teleporta para trás ou acima do jogador; expõe o elo neural ao reaparecer.', cooldownSeconds: 6, opensWeakness: true },
          { id: 'lamina_do_vazio', name: 'Lâmina do Vazio', telegraph: 'Lâmina de energia acende no braço.', pattern: 'Avanço curto com corte em arco; dano alto de perto.', cooldownSeconds: 8, opensWeakness: false },
          { id: 'ordem_legiao', name: 'Ordem à Legião', telegraph: 'Levanta a mão e fala no comunicador.', pattern: 'Convoca 2 ninjas ou ciborgues; só nas fases 2 e 3.', cooldownSeconds: 18, opensWeakness: false },
          { id: 'pulso_zero', name: 'Pulso Zero', telegraph: 'Flutua e junta as mãos, luz violeta crescendo.', pattern: 'Explosão em anel que atravessa plataformas; fique atrás de parede. Só na fase 3.', cooldownSeconds: 14, opensWeakness: false }
        ],
        phases: [
          { id: 'fase_1', hpAbove: 0.66, label: 'O oficial', behavior: 'Luta como um soldado perfeito: rajada precisa e saltos curtos para manter distância.', attackIds: ['rajada_precisa', 'salto_curto'] },
          { id: 'fase_2', hpAbove: 0.33, label: 'O comandante', behavior: 'Chama a Legião e mistura a lâmina do Vazio quando o jogador se aproxima.', attackIds: ['rajada_precisa', 'salto_curto', 'lamina_do_vazio', 'ordem_legiao'] },
          { id: 'fase_3', hpAbove: 0, label: 'A voz do Vazio', behavior: 'Teleporta em sequência, usa o Pulso Zero e fala com duas vozes ao mesmo tempo.', attackIds: ['salto_curto', 'lamina_do_vazio', 'ordem_legiao', 'pulso_zero'] }
        ],
        minions: [
          { character: 'ninja', count: 2, note: 'Escolta da Legião na fase 2.' },
          { character: 'ciborgue', count: 2, note: 'Escolta da Legião na fase 3.' }
        ],
        lines: {
          intro: 'Você veio até a minha ponte, tripulante. O Vazio já me mostrou como isso termina.',
          phase2: 'Legião, a mim! Mostrem a ele o que o Salto faz com os fracos!',
          phase3: 'NÓS SOMOS MUITOS. NÓS SOMOS O SALTO. VOCÊ É SÓ... ECO.',
          defeat: 'Então... o eco venceu... Cuide da Aurora... ela ainda... sonha...',
          taunts: ['Eu já vi esse tiro. Desviei ontem.', 'A Aurora é minha. Você é só um passageiro.']
        },
        rewards: { xp: 1000, unlocks: [
          { type: 'badge', id: 'emblema_eco_vencedor', label: 'Emblema: Eco Vencedor' },
          { type: 'campaign', id: 'campanha_inimiga', label: 'Campanha inimiga: A Voz do Vazio' }
        ] },
        arenaTips: ['Paredes das salas do Cruzador bloqueiam o Pulso Zero.', 'Quando ele sumir, vire-se: ele quase sempre reaparece atrás de você.']
      }
    ],

    /* ------------------------------------------------------------------ */
    /* Campanhas                                                           */
    /* ------------------------------------------------------------------ */
    campaigns: [
      {
        id: 'campanha_principal',
        title: 'Eco do Salto',
        subtitle: 'Campanha principal — a tripulação do Cruzador Aurora',
        synopsis: 'O motor de Salto do Cruzador Aurora ligou sozinho e espalhou fragmentos de energia por oito mundos. Você é o tripulante de plantão: recupere os fragmentos, defenda a nave e descubra quem está chamando do outro lado.',
        playableCharacter: 'humano',
        unlock: { type: 'always', label: 'Disponível desde o início' },
        missionIds: [
          'sz_p01_despertar_no_cruzador', 'sz_p02_hangar_em_chamas',
          'sz_p03_sinal_nos_telhados', 'sz_p04_cristais_da_gruta',
          'sz_p05_silencio_no_gelo', 'sz_p06_dunas_da_colonia',
          'sz_p07_fundo_do_mar', 'sz_p08_cidade_que_nao_dorme',
          'sz_p09_o_titao_desperta', 'sz_p10_salto_zero'
        ]
      },
      {
        id: 'campanha_inimiga',
        title: 'A Voz do Vazio',
        subtitle: 'Campanha inimiga — a Legião do Comandante Vorian',
        synopsis: 'A mesma história, do outro lado do Salto. Você é Sombra, a ninja mais silenciosa da Legião do Vazio, cumprindo as ordens de Vorian — e começando a duvidar delas.',
        playableCharacter: 'ninja',
        unlock: {
          type: 'complete_campaign',
          campaignId: 'campanha_principal',
          label: 'Conclua a campanha principal "Eco do Salto" para liberar'
        },
        missionIds: [
          'sz_e01_infiltracao_neon', 'sz_e02_roubar_o_nucleo',
          'sz_e03_fome_da_gruta', 'sz_e04_gelo_partido',
          'sz_e05_mare_negra', 'sz_e06_a_cidade_e_nossa',
          'sz_e07_ultimo_salto'
        ]
      }
    ],

    /* ------------------------------------------------------------------ */
    /* Missões (lista plana; a ordem vive em campaigns[].missionIds)       */
    /* ------------------------------------------------------------------ */
    missions: [
      /* ---------------- Campanha principal ---------------- */
      {
        id: 'sz_p01_despertar_no_cruzador', campaignId: 'campanha_principal', order: 1,
        title: 'Despertar no Cruzador', subtitle: 'Primeiro plantão, primeiro problema',
        synopsis: 'O alarme toca às três da manhã do turno. Robôs de manutenção enlouqueceram nos conveses do Cruzador Aurora e a Capitã precisa do convés limpo.',
        mapId: 'aurora', modeId: 'arena', difficulty: 'facil', estimatedMinutes: 3,
        playerCharacter: 'humano', bossId: null,
        bots: { allies: 1, enemies: 4, skill: 0.35, respawn: true },
        allies: [{ character: 'humana', count: 1, name: 'Tenente Mara' }],
        enemies: [{ character: 'robo', count: 4, note: 'Robôs de manutenção fora de controle.' }],
        objective: { type: 'eliminations', target: 8, description: 'Desative 8 robôs de manutenção nos conveses do Cruzador.',
          secondary: [{ type: 'collect_items', target: 2, description: 'Recolha 2 kits médicos (opcional).' }] },
        modifiers: ['tutorial_suave'],
        rewards: { xp: 100, unlocks: [{ type: 'badge', id: 'emblema_primeiro_plantao', label: 'Emblema: Primeiro Plantão' }] },
        unlockRequirement: { previousMissionId: null },
        briefing: 'Use as salas e os conveses a seu favor. A Mara cobre o convés de cima.',
        dialogue: {
          before: [
            { speaker: 'Capitã Lívia Prado', character: 'humana', side: 'aliado', text: 'Tripulante, o motor de Salto ligou sozinho. E os robôs de manutenção... bom, ouça você mesmo.' },
            { speaker: 'Robô de manutenção', character: 'robo', side: 'inimigo', text: 'LIMPAR. LIMPAR. REMOVER TRIPULAÇÃO. LIMPAR.' },
            { speaker: 'Tenente Mara', character: 'humana', side: 'aliado', text: 'Eles acham que a gente é sujeira. Eu fico no convés de cima, você limpa o de baixo — com ironia e tudo.' },
            { speaker: 'Você', character: 'humano', side: 'jogador', text: 'Entendido. Ninguém vai me varrer da minha própria nave.' }
          ],
          during: [{ trigger: 'metade', speaker: 'Capitã Lívia Prado', character: 'humana', side: 'aliado', text: 'Metade dos robôs desativada. Continue, o convés está quase nosso de novo.' }],
          after: [
            { speaker: 'Tenente Mara', character: 'humana', side: 'aliado', text: 'Convés limpo. E olha isso: cada robô tinha um cristal violeta no peito. Isso não é peça da Aurora.' },
            { speaker: 'Capitã Lívia Prado', character: 'humana', side: 'aliado', text: 'Fragmentos do Salto. O motor espalhou energia por oito mundos — e algo do outro lado está usando isso. Prepare-se: vamos caçar fragmentos.' }
          ]
        }
      },
      {
        id: 'sz_p02_hangar_em_chamas', campaignId: 'campanha_principal', order: 2,
        title: 'Hangar em Chamas', subtitle: 'Segure o núcleo',
        synopsis: 'Ciborgues da Legião do Vazio invadiram o Hangar do Reator para roubar o núcleo de energia. Segure o centro até a Mara fechar as comportas.',
        mapId: 'hangar', modeId: 'defend', difficulty: 'facil', estimatedMinutes: 4,
        playerCharacter: 'humano', bossId: null,
        bots: { allies: 2, enemies: 5, skill: 0.4, respawn: true },
        allies: [{ character: 'humana', count: 1, name: 'Tenente Mara' }, { character: 'robo', count: 1, note: 'Robô sentinela aliado.' }],
        enemies: [{ character: 'ciborgue', count: 3 }, { character: 'ninja', count: 2 }],
        objective: { type: 'defend_point', target: 90, description: 'Defenda o núcleo do hangar por 90 segundos.',
          secondary: [{ type: 'eliminations', target: 6, description: 'Derrube 6 invasores (opcional).' }] },
        modifiers: [],
        rewards: { xp: 150, unlocks: [{ type: 'cosmetic', id: 'emblema_escudo_hangar', label: 'Emblema de escudo do Hangar' }] },
        unlockRequirement: { previousMissionId: 'sz_p01_despertar_no_cruzador' },
        briefing: 'O núcleo fica no centro, cercado pelos anéis de plataformas. Não deixe ninguém ficar parado nele.',
        dialogue: {
          before: [
            { speaker: 'Capitã Lívia Prado', character: 'humana', side: 'aliado', text: 'Invasores no Hangar do Reator. Eles querem o núcleo — sem ele, a Aurora não salta nem para a esquina.' },
            { speaker: 'Ciborgue da Legião', character: 'ciborgue', side: 'inimigo', text: 'O Comandante Vorian manda lembranças, Capitã. E pede o núcleo emprestado. Para sempre.' },
            { speaker: 'Você', character: 'humano', side: 'jogador', text: 'Vorian? O oficial que sumiu no primeiro Salto? Ele está vivo?' },
            { speaker: 'Tenente Mara', character: 'humana', side: 'aliado', text: 'Pergunta depois. Agora segura o centro que eu fecho as comportas!' }
          ],
          during: [{ trigger: 'ultimos_30s', speaker: 'Tenente Mara', character: 'humana', side: 'aliado', text: 'Trinta segundos para as comportas! Não deixa eles encostarem no núcleo!' }],
          after: [
            { speaker: 'Capitã Lívia Prado', character: 'humana', side: 'aliado', text: 'Núcleo a salvo. Então Vorian voltou... e trouxe um exército chamado Legião do Vazio.' },
            { speaker: 'Você', character: 'humano', side: 'jogador', text: 'Ele conhece cada convés desta nave. A gente precisa dos fragmentos antes dele.' }
          ]
        }
      },
      {
        id: 'sz_p03_sinal_nos_telhados', campaignId: 'campanha_principal', order: 3,
        title: 'Sinal nos Telhados', subtitle: 'Três antenas, um recado',
        synopsis: 'Um fragmento caiu nos Terraços de Neon e está transmitindo um sinal que só as antenas da cidade conseguem triangular. Ative os três painéis nos telhados.',
        mapId: 'neon', modeId: 'arena', difficulty: 'normal', estimatedMinutes: 4,
        playerCharacter: 'humano', bossId: null,
        bots: { allies: 1, enemies: 4, skill: 0.5, respawn: true },
        allies: [{ character: 'alienigena', count: 1, name: 'Zil, a cartógrafa' }],
        enemies: [{ character: 'ninja', count: 4, note: 'Ninjas da Legião patrulhando os telhados.' }],
        objective: { type: 'activate_panels', target: 3, description: 'Ative os 3 painéis de antena espalhados pelos telhados.',
          secondary: [{ type: 'eliminations', target: 5, description: 'Afaste 5 ninjas da Legião (opcional).' }] },
        modifiers: ['saltos_longos'],
        rewards: { xp: 180, unlocks: [{ type: 'cosmetic', id: 'trail_neon_urbano', label: 'Rastro: Neon Urbano' }] },
        unlockRequirement: { previousMissionId: 'sz_p02_hangar_em_chamas' },
        briefing: 'Cada painel leva alguns segundos para ativar. Limpe o telhado antes de começar.',
        dialogue: {
          before: [
            { speaker: 'Zil, a cartógrafa', character: 'alienigena', side: 'aliado', text: 'O fragmento canta numa frequência que meu povo ouvia nas histórias de dormir. Não é um bom sinal. Literalmente.' },
            { speaker: 'Você', character: 'humano', side: 'jogador', text: 'Três antenas e a gente descobre onde ele caiu. Você me guia, eu pulo.' },
            { speaker: 'Ninja da Legião', character: 'ninja', side: 'inimigo', text: 'Os telhados são da Legião. Volte para a sua nave, tripulante.' }
          ],
          after: [
            { speaker: 'Zil, a cartógrafa', character: 'alienigena', side: 'aliado', text: 'Triangulado! O fragmento maior caiu na Gruta Prisma. Mas... o sinal tem uma voz dentro. Repetindo um nome.' },
            { speaker: 'Você', character: 'humano', side: 'jogador', text: 'Deixa eu adivinhar: Vorian.' },
            { speaker: 'Zil, a cartógrafa', character: 'alienigena', side: 'aliado', text: 'Não. O seu nome.' }
          ]
        }
      },
      {
        id: 'sz_p04_cristais_da_gruta', campaignId: 'campanha_principal', order: 4,
        title: 'Cristais da Gruta', subtitle: 'O guardião acorda',
        synopsis: 'Na Gruta Prisma, o fragmento se fundiu aos cristais — e a um mutante gigante que dormia ali há séculos. Quebre os cristais do peito do Colosso.',
        mapId: 'gruta', modeId: 'survival', difficulty: 'normal', estimatedMinutes: 5,
        playerCharacter: 'humano', bossId: 'boss_colosso_prisma',
        bots: { allies: 1, enemies: 3, skill: 0.5, respawn: false },
        allies: [{ character: 'humana', count: 1, name: 'Tenente Mara' }],
        enemies: [{ character: 'mutante', count: 1, note: 'O Colosso de Prisma (chefe).' }, { character: 'zumbi', count: 2, note: 'Zumbis da gruta.' }],
        objective: { type: 'defeat_boss', target: 1, description: 'Derrote o Colosso de Prisma e recupere o fragmento da gruta.',
          secondary: [{ type: 'collect_items', target: 4, description: 'Colete 4 lascas de cristal (opcional).' }] },
        modifiers: ['chefe'],
        rewards: { xp: 350, unlocks: [{ type: 'badge', id: 'emblema_cacador_de_cristais', label: 'Emblema: Caçador de Cristais' }] },
        unlockRequirement: { previousMissionId: 'sz_p03_sinal_nos_telhados' },
        briefing: 'A pele dele é pedra; os cristais do peito, não. Quando ele raspar o pé, saia da frente — e deixe a parede fazer o resto.',
        dialogue: {
          before: [
            { speaker: 'Tenente Mara', character: 'humana', side: 'aliado', text: 'A gruta inteira está brilhando violeta. Isso é lindo e péssimo ao mesmo tempo.' },
            { speaker: 'Colosso de Prisma', character: 'mutante', side: 'inimigo', text: 'GRRR... MINHA GRUTA. MEUS CRISTAIS. SAI!' },
            { speaker: 'Você', character: 'humano', side: 'jogador', text: 'Ele está com o fragmento no peito. Mara, mira nos cristais brilhantes!' }
          ],
          during: [{ trigger: 'chefe_fase_2', speaker: 'Tenente Mara', character: 'humana', side: 'aliado', text: 'Ele vai investir! Fica perto da parede e pula na hora certa!' }],
          after: [
            { speaker: 'Colosso de Prisma', character: 'mutante', side: 'inimigo', text: 'Os cristais... ficaram quietos... finalmente... quietos...' },
            { speaker: 'Tenente Mara', character: 'humana', side: 'aliado', text: 'Ele só queria dormir em paz. O fragmento estava machucando ele. Vorian sabia disso... e não ligou.' },
            { speaker: 'Você', character: 'humano', side: 'jogador', text: 'Um fragmento recuperado. Faltam os outros — antes que machuquem mais alguém.' }
          ]
        }
      },
      {
        id: 'sz_p05_silencio_no_gelo', campaignId: 'campanha_principal', order: 5,
        title: 'Silêncio no Gelo', subtitle: 'Escolta sob a aurora',
        synopsis: 'A sonda que mapeia fragmentos caiu na Lua de Gelo. Escolte a sonda de reparo pelos terraços congelados enquanto a Legião tenta derrubá-la.',
        mapId: 'gelo', modeId: 'team', difficulty: 'normal', estimatedMinutes: 5,
        playerCharacter: 'humano', bossId: null,
        bots: { allies: 2, enemies: 4, skill: 0.55, respawn: true },
        allies: [{ character: 'alienigena', count: 1, name: 'Zil, a cartógrafa' }, { character: 'robo', count: 1, note: 'Robô sentinela aliado.' }],
        enemies: [{ character: 'ciborgue', count: 2 }, { character: 'ninja', count: 2 }],
        objective: { type: 'escort_drone', target: 4, description: 'Escolte a sonda de reparo pelos 4 pontos de rota dos terraços de gelo.',
          secondary: [{ type: 'defend_point', target: 30, description: 'Defenda a sonda parada por 30 segundos no total (opcional).' }] },
        modifiers: ['chao_escorregadio'],
        rewards: { xp: 220, unlocks: [{ type: 'cosmetic', id: 'trail_aurora_boreal', label: 'Rastro: Aurora Boreal' }] },
        unlockRequirement: { previousMissionId: 'sz_p04_cristais_da_gruta' },
        briefing: 'A sonda só anda com você por perto. O chão escorrega: freio cedo, mira com calma.',
        dialogue: {
          before: [
            { speaker: 'Zil, a cartógrafa', character: 'alienigena', side: 'aliado', text: 'Sem a sonda, somos cegos. Com ela, vemos cada fragmento do mapa. A Legião sabe disso.' },
            { speaker: 'Você', character: 'humano', side: 'jogador', text: 'Então a sonda chega ao outro lado. Nem que eu patine até lá.' },
            { speaker: 'Ciborgue da Legião', character: 'ciborgue', side: 'inimigo', text: 'Ordem do Comandante: a sonda não atravessa. Nada pessoal, tripulante.' }
          ],
          after: [
            { speaker: 'Zil, a cartógrafa', character: 'alienigena', side: 'aliado', text: 'Sonda no ar! E ela já achou dois fragmentos: um na Colônia do Deserto, outro no fundo do oceano.' },
            { speaker: 'Capitã Lívia Prado', character: 'humana', side: 'aliado', text: 'Ótimo trabalho. Mas a sonda também captou a Legião se movendo. Eles estão juntando fragmentos para um Salto maior.' }
          ]
        }
      },
      {
        id: 'sz_p06_dunas_da_colonia', campaignId: 'campanha_principal', order: 6,
        title: 'Dunas da Colônia', subtitle: 'O núcleo enterrado',
        synopsis: 'Colonos do deserto desenterraram um núcleo de fragmento e a Legião veio tomar. Capture o núcleo no topo da pirâmide de plataformas e segure-o.',
        mapId: 'deserto', modeId: 'core', difficulty: 'dificil', estimatedMinutes: 5,
        playerCharacter: 'humano', bossId: null,
        bots: { allies: 2, enemies: 4, skill: 0.65, respawn: true },
        allies: [{ character: 'humana', count: 1, name: 'Tenente Mara' }, { character: 'humano', count: 1, note: 'Colono voluntário.' }],
        enemies: [{ character: 'mutante', count: 2 }, { character: 'ciborgue', count: 2 }],
        objective: { type: 'capture_core', target: 3, description: 'Capture o núcleo da colônia 3 vezes antes da Legião.',
          secondary: [{ type: 'team_score', target: 15, description: 'Sua equipe soma 15 pontos (opcional).' }] },
        modifiers: [],
        rewards: { xp: 280, unlocks: [{ type: 'badge', id: 'emblema_defensor_da_colonia', label: 'Emblema: Defensor da Colônia' }] },
        unlockRequirement: { previousMissionId: 'sz_p05_silencio_no_gelo' },
        briefing: 'Quem segura o topo da pirâmide segura o núcleo. Suba pelas laterais, não pelo meio.',
        dialogue: {
          before: [
            { speaker: 'Colono voluntário', character: 'humano', side: 'aliado', text: 'A gente desenterrou essa coisa brilhando e, no dia seguinte, o céu encheu de naves pretas. Vocês chegaram na hora.' },
            { speaker: 'Mutante da Legião', character: 'mutante', side: 'inimigo', text: 'O núcleo é do Vazio! O Vazio tem fome!' },
            { speaker: 'Tenente Mara', character: 'humana', side: 'aliado', text: 'Pois vai ficar com fome. Tripulante: topo da pirâmide, agora!' }
          ],
          after: [
            { speaker: 'Colono voluntário', character: 'humano', side: 'aliado', text: 'A colônia está a salvo. Levem o núcleo — e voltem para o jantar quando isso acabar.' },
            { speaker: 'Capitã Lívia Prado', character: 'humana', side: 'aliado', text: 'Dois fragmentos nossos. O próximo está na Estação Submersa. Prepare o traje de mergulho, tripulante.' }
          ]
        }
      },
      {
        id: 'sz_p07_fundo_do_mar', campaignId: 'campanha_principal', order: 7,
        title: 'Fundo do Mar, Fundo do Medo', subtitle: 'Pressão máxima',
        synopsis: 'Na Estação Submersa, o fragmento está vazando energia e acordando tudo que dormia no escuro. Sobreviva às ondas e recolha as cápsulas de contenção.',
        mapId: 'submersa', modeId: 'survival', difficulty: 'dificil', estimatedMinutes: 6,
        playerCharacter: 'humano', bossId: null,
        bots: { allies: 1, enemies: 5, skill: 0.65, respawn: false },
        allies: [{ character: 'alienigena', count: 1, name: 'Zil, a cartógrafa' }],
        enemies: [{ character: 'zumbi', count: 3 }, { character: 'mutante', count: 2 }],
        objective: { type: 'survive_waves', target: 5, description: 'Sobreviva a 5 ondas na Estação Submersa.',
          secondary: [{ type: 'collect_items', target: 3, description: 'Recolha 3 cápsulas de contenção (opcional).' }] },
        modifiers: ['flutuacao_suave'],
        rewards: { xp: 320, unlocks: [{ type: 'cosmetic', id: 'trail_bolhas_profundas', label: 'Rastro: Bolhas Profundas' }] },
        unlockRequirement: { previousMissionId: 'sz_p06_dunas_da_colonia' },
        briefing: 'A flutuação deixa tudo mais lento, inclusive você. Use as bolhas para subir rápido e fugir do cerco.',
        dialogue: {
          before: [
            { speaker: 'Zil, a cartógrafa', character: 'alienigena', side: 'aliado', text: 'Meu povo diz que o oceano guarda o que o céu joga fora. Hoje ele guardou um fragmento... e coisas famintas.' },
            { speaker: 'Você', character: 'humano', side: 'jogador', text: 'Cinco ondas, três cápsulas e a gente sobe. Combinado?' },
            { speaker: 'Zil, a cartógrafa', character: 'alienigena', side: 'aliado', text: 'Combinado. E se algo com muitos dentes aparecer, eu nado e você atira. Justo.' }
          ],
          during: [{ trigger: 'onda_final', speaker: 'Capitã Lívia Prado', character: 'humana', side: 'aliado', text: 'Última onda no sonar! Aguentem, a cápsula de resgate já desceu!' }],
          after: [
            { speaker: 'Você', character: 'humano', side: 'jogador', text: 'Fragmento contido. Mas Capitã... tinha uma marca da Legião numa das cápsulas. Eles já estiveram aqui.' },
            { speaker: 'Capitã Lívia Prado', character: 'humana', side: 'aliado', text: 'Então eles têm fragmentos também. A corrida apertou: o próximo sinal vem da Cidade Abandonada.' }
          ]
        }
      },
      {
        id: 'sz_p08_cidade_que_nao_dorme', campaignId: 'campanha_principal', order: 8,
        title: 'Cidade que Não Dorme', subtitle: 'Chuva, névoa e Legião',
        synopsis: 'Nos telhados em ruínas da Cidade Abandonada, a Legião montou um posto avançado. Vence a equipe que dominar os telhados sob a chuva.',
        mapId: 'cidade', modeId: 'team', difficulty: 'dificil', estimatedMinutes: 5,
        playerCharacter: 'humano', bossId: null,
        bots: { allies: 3, enemies: 4, skill: 0.7, respawn: true },
        allies: [{ character: 'humana', count: 1, name: 'Tenente Mara' }, { character: 'alienigena', count: 1, name: 'Zil, a cartógrafa' }, { character: 'robo', count: 1 }],
        enemies: [{ character: 'ninja', count: 2 }, { character: 'ciborgue', count: 2 }],
        objective: { type: 'team_score', target: 20, description: 'Sua equipe marca 20 pontos antes da Legião.',
          secondary: [{ type: 'activate_panels', target: 2, description: 'Desligue 2 painéis do posto avançado (opcional).' }] },
        modifiers: ['chuva_e_nevoa'],
        rewards: { xp: 340, unlocks: [{ type: 'badge', id: 'emblema_telhados', label: 'Emblema: Dono dos Telhados' }] },
        unlockRequirement: { previousMissionId: 'sz_p07_fundo_do_mar' },
        briefing: 'A névoa esconde quem fica parado. Mova-se pelos telhados e nunca cruze a rua principal sozinho.',
        dialogue: {
          before: [
            { speaker: 'Tenente Mara', character: 'humana', side: 'aliado', text: 'Cidade inteira abandonada e a Legião escolheu logo aqui para montar base. Gosto duvidoso.' },
            { speaker: 'Ninja da Legião', character: 'ninja', side: 'inimigo', text: 'A Sombra manda avisar: os telhados já têm dona.' },
            { speaker: 'Zil, a cartógrafa', character: 'alienigena', side: 'aliado', text: 'Sombra... a ninja mais silenciosa da Legião. Se ela está aqui, Vorian está perto.' }
          ],
          after: [
            { speaker: 'Você', character: 'humano', side: 'jogador', text: 'Posto desmontado. Mas a Sombra escapou — e deixou um recado gravado num painel.' },
            { speaker: 'Sombra (gravação)', character: 'ninja', side: 'inimigo', text: 'Tripulante... você também ouve a voz quando dorme? O Titão já acordou no hangar. Boa sorte. Você vai precisar.' },
            { speaker: 'Capitã Lívia Prado', character: 'humana', side: 'aliado', text: 'O Titão MK-9. Nosso próprio robô de guerra, virado contra nós. Todos de volta à Aurora, agora!' }
          ]
        }
      },
      {
        id: 'sz_p09_o_titao_desperta', campaignId: 'campanha_principal', order: 9,
        title: 'O Titão Desperta', subtitle: 'Nosso guardião, nosso problema',
        synopsis: 'Vorian reprogramou o Titão MK-9, o robô de guerra que guardava o Hangar do Reator. Derrube a máquina antes que ela abra caminho para a Legião.',
        mapId: 'hangar', modeId: 'defend', difficulty: 'extremo', estimatedMinutes: 6,
        playerCharacter: 'humano', bossId: 'boss_titao_mk9',
        bots: { allies: 2, enemies: 3, skill: 0.75, respawn: true },
        allies: [{ character: 'humana', count: 1, name: 'Tenente Mara' }, { character: 'alienigena', count: 1, name: 'Zil, a cartógrafa' }],
        enemies: [{ character: 'robo', count: 3, note: 'O Titão MK-9 (chefe) e drones menores.' }],
        objective: { type: 'defeat_boss', target: 1, description: 'Derrote o Titão MK-9 no Hangar do Reator.',
          secondary: [{ type: 'survive_time', target: 180, description: 'Vença em menos de 3 minutos (opcional).' }] },
        modifiers: ['chefe'],
        rewards: { xp: 500, unlocks: [{ type: 'badge', id: 'emblema_titao_caido', label: 'Emblema: Titão Caído' }] },
        unlockRequirement: { previousMissionId: 'sz_p08_cidade_que_nao_dorme' },
        briefing: 'Blindagem de frente, reator nas costas. Espere a rajada de mísseis, salte por cima e atire no laranja.',
        dialogue: {
          before: [
            { speaker: 'Titão MK-9', character: 'robo', side: 'inimigo', text: 'UNIDADE MK-9 ATIVA. INTRUSO IDENTIFICADO. REMOVENDO.' },
            { speaker: 'Tenente Mara', character: 'humana', side: 'aliado', text: 'Ele guardou este hangar por vinte anos. Vorian só precisou sussurrar no ouvido dele.' },
            { speaker: 'Você', character: 'humano', side: 'jogador', text: 'Então a gente desliga o sussurro. Mara, Zil: fogo nas costas dele quando o reator abrir!' }
          ],
          during: [{ trigger: 'chefe_fase_3', speaker: 'Zil, a cartógrafa', character: 'alienigena', side: 'aliado', text: 'Ele chamou drones! Eu cuido dos pequenos, você termina o grandão!' }],
          after: [
            { speaker: 'Titão MK-9', character: 'robo', side: 'inimigo', text: 'SISTEMAS... DESLIGANDO. O NÚCLEO... É DE VOCÊS...' },
            { speaker: 'Capitã Lívia Prado', character: 'humana', side: 'aliado', text: 'O hangar é nosso. E a sonda achou o último fragmento: está na ponte do Cruzador. Vorian já está lá.' },
            { speaker: 'Você', character: 'humano', side: 'jogador', text: 'Então é na nossa casa que isso termina. Capitã, permissão para retomar a ponte?' },
            { speaker: 'Capitã Lívia Prado', character: 'humana', side: 'aliado', text: 'Permissão concedida, tripulante. Traga a Aurora de volta.' }
          ]
        }
      },
      {
        id: 'sz_p10_salto_zero', campaignId: 'campanha_principal', order: 10,
        title: 'Salto Zero', subtitle: 'A ponte do Cruzador Aurora',
        synopsis: 'Vorian juntou os fragmentos na ponte do Cruzador Aurora e vai forçar um Salto para dentro do Vazio, levando a nave inteira. É você, ele e a nave que vocês dois chamam de casa.',
        mapId: 'aurora', modeId: 'core', difficulty: 'extremo', estimatedMinutes: 7,
        playerCharacter: 'humano', bossId: 'boss_comandante_vorian',
        bots: { allies: 2, enemies: 4, skill: 0.85, respawn: true },
        allies: [{ character: 'humana', count: 1, name: 'Tenente Mara' }, { character: 'alienigena', count: 1, name: 'Zil, a cartógrafa' }],
        enemies: [{ character: 'ciborgue', count: 2, note: 'O Comandante Vorian (chefe) e escolta.' }, { character: 'ninja', count: 2 }],
        objective: { type: 'defeat_boss', target: 1, description: 'Derrote o Comandante Vorian e impeça o Salto Zero.',
          secondary: [{ type: 'capture_core', target: 1, description: 'Retome o núcleo da ponte (opcional).' }] },
        modifiers: ['chefe', 'gravidade_espacial_fora_da_nave'],
        rewards: { xp: 800, unlocks: [
          { type: 'badge', id: 'emblema_eco_vencedor', label: 'Emblema: Eco Vencedor' },
          { type: 'campaign', id: 'campanha_inimiga', label: 'Campanha inimiga: A Voz do Vazio' }
        ] },
        unlockRequirement: { previousMissionId: 'sz_p09_o_titao_desperta' },
        briefing: 'Ele teleporta e reaparece atrás de você: vire-se e mire no elo neural brilhante. Paredes bloqueiam o Pulso Zero.',
        dialogue: {
          before: [
            { speaker: 'Comandante Vorian', character: 'ciborgue', side: 'inimigo', text: 'Você veio até a minha ponte, tripulante. O Vazio já me mostrou como isso termina.' },
            { speaker: 'Você', character: 'humano', side: 'jogador', text: 'Esta ponte tem dona, Vorian. E a tripulação dela não vai saltar para lugar nenhum.' },
            { speaker: 'Comandante Vorian', character: 'ciborgue', side: 'inimigo', text: 'Eu também chamava esta nave de casa. Até o Vazio me mostrar o tamanho do universo. Você vai entender... ou vai cair.' },
            { speaker: 'Capitã Lívia Prado', character: 'humana', side: 'aliado', text: 'Tripulante, o motor está a 90%. Se ele completar o Salto, perdemos a Aurora. Acabe com isso!' }
          ],
          during: [
            { trigger: 'chefe_fase_2', speaker: 'Comandante Vorian', character: 'ciborgue', side: 'inimigo', text: 'Legião, a mim! Mostrem a ele o que o Salto faz com os fracos!' },
            { trigger: 'chefe_fase_3', speaker: 'Tenente Mara', character: 'humana', side: 'aliado', text: 'Ele está falando com duas vozes! O Vazio está usando ele — termina logo, pelo bem dele também!' }
          ],
          after: [
            { speaker: 'Comandante Vorian', character: 'ciborgue', side: 'inimigo', text: 'Então... o eco venceu... Cuide da Aurora... ela ainda... sonha...' },
            { speaker: 'Capitã Lívia Prado', character: 'humana', side: 'aliado', text: 'Motor desligado. Fragmentos contidos. A Aurora está a salvo — graças a você, tripulante.' },
            { speaker: 'Zil, a cartógrafa', character: 'alienigena', side: 'aliado', text: 'Mas a voz continua lá fora, esperando. E a Sombra escapou com um fragmento...' },
            { speaker: 'Você', character: 'humano', side: 'jogador', text: 'Então a história não acabou. Só mudou de lado. (Campanha inimiga liberada: A Voz do Vazio.)' }
          ]
        }
      },

      /* ---------------- Campanha inimiga ---------------- */
      {
        id: 'sz_e01_infiltracao_neon', campaignId: 'campanha_inimiga', order: 1,
        title: 'Infiltração Neon', subtitle: 'A Sombra entra em cena',
        synopsis: 'Antes de o tripulante pisar nos telhados, você já estava lá. Como Sombra, ative os painéis de antena para a Legião e apague seus rastros.',
        mapId: 'neon', modeId: 'arena', difficulty: 'normal', estimatedMinutes: 4,
        playerCharacter: 'ninja', bossId: null,
        bots: { allies: 1, enemies: 4, skill: 0.55, respawn: true },
        allies: [{ character: 'ciborgue', count: 1, note: 'Ciborgue de apoio da Legião.' }],
        enemies: [{ character: 'humano', count: 2 }, { character: 'robo', count: 2, note: 'Sentinelas da cidade.' }],
        objective: { type: 'activate_panels', target: 3, description: 'Ative os 3 painéis de antena para a Legião do Vazio.',
          secondary: [{ type: 'eliminations', target: 4, description: 'Derrube 4 sentinelas (opcional).' }] },
        modifiers: ['saltos_longos'],
        rewards: { xp: 200, unlocks: [{ type: 'badge', id: 'emblema_sombra_neon', label: 'Emblema: Sombra de Neon' }] },
        unlockRequirement: { previousMissionId: null },
        briefing: 'Você é rápida e silenciosa. Ative, suma, repita. Ninguém precisa saber que você esteve aqui.',
        dialogue: {
          before: [
            { speaker: 'Comandante Vorian', character: 'ciborgue', side: 'aliado', text: 'Sombra, os telhados de Neon guardam o caminho para o primeiro fragmento. Prepare o terreno para nós.' },
            { speaker: 'Sombra (você)', character: 'ninja', side: 'jogador', text: 'Três painéis, nenhum rastro. Como sempre, Comandante.' },
            { speaker: 'Comandante Vorian', character: 'ciborgue', side: 'aliado', text: 'E Sombra... se ouvir uma voz chamando seu nome, ignore. É só o Vazio testando você.' }
          ],
          after: [
            { speaker: 'Sombra (você)', character: 'ninja', side: 'jogador', text: 'Painéis ativos. Mas a voz chamou mesmo. E sabia meu nome de verdade — o de antes da Legião.' },
            { speaker: 'Comandante Vorian', character: 'ciborgue', side: 'aliado', text: 'Esqueça isso. Próxima ordem: o núcleo do hangar. Roube-o.' }
          ]
        }
      },
      {
        id: 'sz_e02_roubar_o_nucleo', campaignId: 'campanha_inimiga', order: 2,
        title: 'Roubar o Núcleo', subtitle: 'O outro lado do hangar',
        synopsis: 'Enquanto a tripulação defendia o Hangar do Reator, você tinha outra missão: capturar o núcleo por dentro, sem que ninguém percebesse quem levou.',
        mapId: 'hangar', modeId: 'core', difficulty: 'normal', estimatedMinutes: 5,
        playerCharacter: 'ninja', bossId: null,
        bots: { allies: 2, enemies: 4, skill: 0.6, respawn: true },
        allies: [{ character: 'ciborgue', count: 2 }],
        enemies: [{ character: 'humana', count: 1, name: 'Tenente Mara' }, { character: 'humano', count: 1 }, { character: 'robo', count: 2 }],
        objective: { type: 'capture_core', target: 3, description: 'Capture o núcleo do hangar 3 vezes para a Legião.',
          secondary: [{ type: 'team_score', target: 12, description: 'Sua equipe soma 12 pontos (opcional).' }] },
        modifiers: [],
        rewards: { xp: 240, unlocks: [{ type: 'cosmetic', id: 'trail_sombra_violeta', label: 'Rastro: Sombra Violeta' }] },
        unlockRequirement: { previousMissionId: 'sz_e01_infiltracao_neon' },
        briefing: 'Os anéis de plataformas são seu caminho. Capture, desapareça, capture de novo.',
        dialogue: {
          before: [
            { speaker: 'Tenente Mara', character: 'humana', side: 'inimigo', text: 'Segurem o centro! Ninguém encosta no núcleo!' },
            { speaker: 'Sombra (você)', character: 'ninja', side: 'jogador', text: 'Ela defende a nave como se fosse a casa dela. Eu já tive uma casa assim. Foco, Sombra.' },
            { speaker: 'Ciborgue da Legião', character: 'ciborgue', side: 'aliado', text: 'O Comandante quer o núcleo inteiro, Sombra. Sem arranhões.' }
          ],
          after: [
            { speaker: 'Sombra (você)', character: 'ninja', side: 'jogador', text: 'Núcleo capturado... e devolvido sem eles perceberem a troca. O falso vai enganar a Capitã por dias.' },
            { speaker: 'Comandante Vorian', character: 'ciborgue', side: 'aliado', text: 'Perfeito. Agora a gruta: o Colosso guarda um fragmento e não aceita visitas. Convença-o.' }
          ]
        }
      },
      {
        id: 'sz_e03_fome_da_gruta', campaignId: 'campanha_inimiga', order: 3,
        title: 'Fome da Gruta', subtitle: 'Aliados de pedra',
        synopsis: 'Na Gruta Prisma, a Legião não luta contra o Colosso — luta ao lado dele. Defenda os cristais dos caçadores de fragmentos da Aurora.',
        mapId: 'gruta', modeId: 'arena', difficulty: 'dificil', estimatedMinutes: 5,
        playerCharacter: 'ninja', bossId: null,
        bots: { allies: 3, enemies: 4, skill: 0.65, respawn: true },
        allies: [{ character: 'mutante', count: 1, note: 'Mutante da Legião.' }, { character: 'zumbi', count: 2 }],
        enemies: [{ character: 'humano', count: 2 }, { character: 'humana', count: 1 }, { character: 'alienigena', count: 1 }],
        objective: { type: 'eliminations', target: 12, description: 'Derrube 12 caçadores de fragmentos na gruta.',
          secondary: [{ type: 'collect_items', target: 3, description: 'Colete 3 lascas de cristal para o Comandante (opcional).' }] },
        modifiers: [],
        rewards: { xp: 300, unlocks: [{ type: 'badge', id: 'emblema_aliada_da_gruta', label: 'Emblema: Aliada da Gruta' }] },
        unlockRequirement: { previousMissionId: 'sz_e02_roubar_o_nucleo' },
        briefing: 'As escadarias diagonais escondem você. Ataque de cima e nunca fique entre o Colosso e a parede.',
        dialogue: {
          before: [
            { speaker: 'Colosso de Prisma', character: 'mutante', side: 'aliado', text: 'PEQUENA SOMBRA... VOCÊ NÃO QUEBRA CRISTAL. VOCÊ PODE FICAR.' },
            { speaker: 'Sombra (você)', character: 'ninja', side: 'jogador', text: 'Obrigada, grandão. Eu cuido dos caçadores, você cuida do seu sono.' },
            { speaker: 'Você (tripulante, ao longe)', character: 'humano', side: 'inimigo', text: 'Mara, mira nos cristais brilhantes!' },
            { speaker: 'Sombra (você)', character: 'ninja', side: 'jogador', text: 'Ele de novo. O tripulante que a voz chama pelo nome... igual a mim.' }
          ],
          after: [
            { speaker: 'Sombra (você)', character: 'ninja', side: 'jogador', text: 'A gruta resistiu, mas o Colosso caiu depois. Ele só queria dormir. O que a gente está fazendo, Comandante?' },
            { speaker: 'Comandante Vorian', character: 'ciborgue', side: 'aliado', text: 'O que for preciso. A Lua de Gelo é a próxima. Sem perguntas, Sombra.' }
          ]
        }
      },
      {
        id: 'sz_e04_gelo_partido', campaignId: 'campanha_inimiga', order: 4,
        title: 'Gelo Partido', subtitle: 'Emboscada sob a aurora',
        synopsis: 'A sonda da Aurora vai cruzar os terraços de gelo. Segure o ponto de emboscada e impeça a escolta de passar — ordens são ordens. Por enquanto.',
        mapId: 'gelo', modeId: 'defend', difficulty: 'dificil', estimatedMinutes: 5,
        playerCharacter: 'ninja', bossId: null,
        bots: { allies: 2, enemies: 4, skill: 0.7, respawn: true },
        allies: [{ character: 'ciborgue', count: 1 }, { character: 'ninja', count: 1 }],
        enemies: [{ character: 'humano', count: 1 }, { character: 'alienigena', count: 1, name: 'Zil, a cartógrafa' }, { character: 'robo', count: 2 }],
        objective: { type: 'defend_point', target: 90, description: 'Segure o ponto de emboscada por 90 segundos.',
          secondary: [{ type: 'eliminations', target: 8, description: 'Derrube 8 escoltantes (opcional).' }] },
        modifiers: ['chao_escorregadio'],
        rewards: { xp: 320, unlocks: [{ type: 'cosmetic', id: 'trail_gelo_partido', label: 'Rastro: Gelo Partido' }] },
        unlockRequirement: { previousMissionId: 'sz_e03_fome_da_gruta' },
        briefing: 'O gelo escorrega para todo mundo. Fique no alto dos terraços e deixe eles patinarem até você.',
        dialogue: {
          before: [
            { speaker: 'Zil, a cartógrafa', character: 'alienigena', side: 'inimigo', text: 'A sonda precisa atravessar! Tripulante, fica perto dela!' },
            { speaker: 'Sombra (você)', character: 'ninja', side: 'jogador', text: 'Eles protegem uma sonda como se fosse gente. A Legião nunca protegeu nada assim...' },
            { speaker: 'Ninja da Legião', character: 'ninja', side: 'aliado', text: 'Sombra, foco! O Comandante está ouvindo o canal.' }
          ],
          after: [
            { speaker: 'Sombra (você)', character: 'ninja', side: 'jogador', text: 'Emboscada cumprida, sonda atrasada. Mas eu deixei a cartógrafa escapar de propósito. Que ninguém saiba.' },
            { speaker: 'Comandante Vorian', character: 'ciborgue', side: 'aliado', text: 'Bom trabalho. A Estação Submersa guarda o próximo fragmento. Mergulhe, Sombra.' }
          ]
        }
      },
      {
        id: 'sz_e05_mare_negra', campaignId: 'campanha_inimiga', order: 5,
        title: 'Maré Negra', subtitle: 'O que o oceano guardou',
        synopsis: 'No fundo do oceano, o fragmento acordou coisas famintas — e elas não distinguem Legião de tripulação. Sobreviva e saia com as cápsulas.',
        mapId: 'submersa', modeId: 'survival', difficulty: 'dificil', estimatedMinutes: 6,
        playerCharacter: 'ninja', bossId: null,
        bots: { allies: 1, enemies: 5, skill: 0.7, respawn: false },
        allies: [{ character: 'mutante', count: 1, note: 'Mutante da Legião.' }],
        enemies: [{ character: 'zumbi', count: 3 }, { character: 'mutante', count: 2 }],
        objective: { type: 'survive_time', target: 150, description: 'Sobreviva por 150 segundos na Estação Submersa.',
          secondary: [{ type: 'collect_items', target: 3, description: 'Recolha 3 cápsulas de contenção (opcional).' }] },
        modifiers: ['flutuacao_suave'],
        rewards: { xp: 360, unlocks: [{ type: 'badge', id: 'emblema_mare_negra', label: 'Emblema: Maré Negra' }] },
        unlockRequirement: { previousMissionId: 'sz_e04_gelo_partido' },
        briefing: 'Use as bolhas para subir e os corais como cobertura. Aqui embaixo, quem para, vira comida.',
        dialogue: {
          before: [
            { speaker: 'Mutante da Legião', character: 'mutante', side: 'aliado', text: 'O Vazio tem fome aqui embaixo, Sombra. E não é a nossa fome.' },
            { speaker: 'Sombra (você)', character: 'ninja', side: 'jogador', text: 'Então a gente pega as cápsulas e sobe. Rápido e sem olhar para o escuro.' },
            { speaker: 'Voz do Vazio', character: 'alienigena', side: 'neutro', text: 'Sombra... você também ouve, não ouve? Ele não vai te proteger. Nós vamos.' }
          ],
          during: [{ trigger: 'metade', speaker: 'Sombra (você)', character: 'ninja', side: 'jogador', text: 'Sai da minha cabeça! Eu não sou de vocês. Eu não sou de ninguém!' }],
          after: [
            { speaker: 'Sombra (você)', character: 'ninja', side: 'jogador', text: 'Cápsulas recuperadas. Comandante... a voz falou comigo de novo. Disse que o senhor não vai me proteger.' },
            { speaker: 'Comandante Vorian', character: 'ciborgue', side: 'aliado', text: 'A voz mente para os fracos, Sombra. Você não é fraca. Cidade Abandonada, agora. Defenda nosso posto.' }
          ]
        }
      },
      {
        id: 'sz_e06_a_cidade_e_nossa', campaignId: 'campanha_inimiga', order: 6,
        title: 'A Cidade é Nossa', subtitle: 'Telhados sob a chuva',
        synopsis: 'O posto avançado da Legião na Cidade Abandonada está sob ataque da tripulação inteira. Segure os telhados — e decida de que lado você realmente está.',
        mapId: 'cidade', modeId: 'team', difficulty: 'extremo', estimatedMinutes: 5,
        playerCharacter: 'ninja', bossId: null,
        bots: { allies: 3, enemies: 4, skill: 0.8, respawn: true },
        allies: [{ character: 'ninja', count: 1 }, { character: 'ciborgue', count: 2 }],
        enemies: [{ character: 'humano', count: 1 }, { character: 'humana', count: 1, name: 'Tenente Mara' }, { character: 'alienigena', count: 1 }, { character: 'robo', count: 1 }],
        objective: { type: 'team_score', target: 20, description: 'Sua equipe marca 20 pontos antes da tripulação da Aurora.',
          secondary: [{ type: 'activate_panels', target: 2, description: 'Mantenha 2 painéis do posto ativos (opcional).' }] },
        modifiers: ['chuva_e_nevoa'],
        rewards: { xp: 420, unlocks: [{ type: 'badge', id: 'emblema_dona_dos_telhados', label: 'Emblema: Dona dos Telhados' }] },
        unlockRequirement: { previousMissionId: 'sz_e05_mare_negra' },
        briefing: 'A névoa é sua aliada: apareça, pontue, suma. A tripulação inteira veio — inclusive ele.',
        dialogue: {
          before: [
            { speaker: 'Tenente Mara', character: 'humana', side: 'inimigo', text: 'Posto da Legião à vista! Todo mundo pelos telhados!' },
            { speaker: 'Sombra (você)', character: 'ninja', side: 'jogador', text: 'Eles vieram todos. Até o tripulante. A voz chama o nome dele... e o meu. O que isso quer dizer?' },
            { speaker: 'Ciborgue da Legião', character: 'ciborgue', side: 'aliado', text: 'Quer dizer que a gente luta, Sombra. Ordens do Comandante!' }
          ],
          after: [
            { speaker: 'Sombra (você)', character: 'ninja', side: 'jogador', text: 'Posto perdido, mas deixei um recado no painel para o tripulante. Se ele ouvir a voz como eu, precisa saber do Titão.' },
            { speaker: 'Comandante Vorian', character: 'ciborgue', side: 'aliado', text: 'Você avisou o inimigo, Sombra? ...Não importa. O Salto Zero é hoje. Volte para a Aurora. Última ordem.' },
            { speaker: 'Sombra (você)', character: 'ninja', side: 'jogador', text: 'Última ordem. É. Talvez seja mesmo a última que eu obedeço.' }
          ]
        }
      },
      {
        id: 'sz_e07_ultimo_salto', campaignId: 'campanha_inimiga', order: 7,
        title: 'Último Salto', subtitle: 'A escolha da Sombra',
        synopsis: 'No Cruzador Aurora, o Titão MK-9 reprogramado guarda o caminho da ponte enquanto Vorian força o Salto Zero. Derrube o Titão — não por Vorian, mas para chegar à ponte e fazer sua escolha.',
        mapId: 'aurora', modeId: 'arena', difficulty: 'extremo', estimatedMinutes: 7,
        playerCharacter: 'ninja', bossId: 'boss_titao_mk9',
        bots: { allies: 1, enemies: 4, skill: 0.85, respawn: true },
        allies: [{ character: 'mutante', count: 1, note: 'Mutante que desertou com você.' }],
        enemies: [{ character: 'robo', count: 3, note: 'O Titão MK-9 (chefe) e drones.' }, { character: 'ciborgue', count: 1 }],
        objective: { type: 'defeat_boss', target: 1, description: 'Derrote o Titão MK-9 e abra caminho até a ponte do Cruzador.',
          secondary: [{ type: 'escort_drone', target: 2, description: 'Guie a sonda desertora por 2 pontos de rota (opcional).' }] },
        modifiers: ['chefe', 'gravidade_espacial_fora_da_nave'],
        rewards: { xp: 700, unlocks: [
          { type: 'badge', id: 'emblema_escolha_da_sombra', label: 'Emblema: A Escolha da Sombra' },
          { type: 'cosmetic', id: 'trail_eco_livre', label: 'Rastro: Eco Livre' }
        ] },
        unlockRequirement: { previousMissionId: 'sz_e06_a_cidade_e_nossa' },
        briefing: 'O mesmo ponto fraco de sempre: reator nas costas após a rajada. Desta vez, você luta pelo que escolheu.',
        dialogue: {
          before: [
            { speaker: 'Titão MK-9', character: 'robo', side: 'inimigo', text: 'UNIDADE MK-9 ATIVA. SOMBRA IDENTIFICADA. TRAIDORA. REMOVENDO.' },
            { speaker: 'Sombra (você)', character: 'ninja', side: 'jogador', text: 'Traidora? Eu só cansei de obedecer uma voz que nem é do Comandante. Sai da frente, grandão.' },
            { speaker: 'Comandante Vorian (rádio)', character: 'ciborgue', side: 'neutro', text: 'Sombra, o Salto Zero vai nos libertar! Não jogue isso fora por uma tripulação que nem te conhece!' },
            { speaker: 'Sombra (você)', character: 'ninja', side: 'jogador', text: 'Libertar? O senhor nem percebe que quem fala pela sua boca já não é o senhor.' }
          ],
          during: [{ trigger: 'chefe_fase_2', speaker: 'Sombra (você)', character: 'ninja', side: 'jogador', text: 'Reator aberto! É agora — pelas costas, como eu aprendi observando ele!' }],
          after: [
            { speaker: 'Titão MK-9', character: 'robo', side: 'inimigo', text: 'SISTEMAS... DESLIGANDO. SOMBRA... OBRIGADO...' },
            { speaker: 'Sombra (você)', character: 'ninja', side: 'jogador', text: 'Até o robô agradeceu. Caminho livre até a ponte. Tripulante... espero que você vença. E que a voz cale a boca para nós dois.' },
            { speaker: 'Voz do Vazio', character: 'alienigena', side: 'neutro', text: 'Eco livre... interessante. Nós nos vemos no próximo Salto, Sombra.' }
          ]
        }
      }
    ]
  };

  /* -------------------------------------------------------------------- */
  /* Ajudantes + validação simples                                         */
  /* -------------------------------------------------------------------- */
  function byId(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function idSet(list) {
    var set = {};
    list.forEach(function (item) { set[item.id] = true; });
    return set;
  }

  DATA.getCampaign = function (campaignId) { return byId(DATA.campaigns, campaignId); };
  DATA.getMission = function (missionId) { return byId(DATA.missions, missionId); };
  DATA.getBoss = function (bossId) { return byId(DATA.bosses, bossId); };
  DATA.getCampaignMissions = function (campaignId) {
    var campaign = DATA.getCampaign(campaignId);
    if (!campaign) return [];
    return campaign.missionIds.map(function (id) { return DATA.getMission(id); }).filter(Boolean);
  };
  /* completedCampaignIds: lista de IDs de campanhas já concluídas. */
  DATA.isCampaignUnlocked = function (campaignId, completedCampaignIds) {
    var campaign = DATA.getCampaign(campaignId);
    if (!campaign) return false;
    if (!campaign.unlock || campaign.unlock.type === 'always') return true;
    if (campaign.unlock.type === 'complete_campaign') {
      return (completedCampaignIds || []).indexOf(campaign.unlock.campaignId) !== -1;
    }
    return false;
  };
  /* completedMissionIds: lista de IDs de missões já concluídas. */
  DATA.isMissionUnlocked = function (missionId, completedMissionIds, completedCampaignIds) {
    var mission = DATA.getMission(missionId);
    if (!mission) return false;
    if (!DATA.isCampaignUnlocked(mission.campaignId, completedCampaignIds)) return false;
    var prev = mission.unlockRequirement && mission.unlockRequirement.previousMissionId;
    if (!prev) return true;
    return (completedMissionIds || []).indexOf(prev) !== -1;
  };

  DATA.validate = function () {
    var errors = [], warnings = [];
    var maps = idSet(DATA.maps), modes = idSet(DATA.modes),
        characters = idSet(DATA.characters), difficulties = idSet(DATA.difficulties),
        objectives = idSet(DATA.objectiveTypes),
        campaigns = idSet(DATA.campaigns), bosses = idSet(DATA.bosses),
        missions = idSet(DATA.missions);

    function checkUnique(list, label) {
      var seen = {};
      list.forEach(function (item) {
        if (!item.id) errors.push(label + ' sem id');
        else if (seen[item.id]) errors.push(label + ' com id duplicado: ' + item.id);
        seen[item.id] = true;
      });
    }
    checkUnique(DATA.campaigns, 'Campanha');
    checkUnique(DATA.missions, 'Missão');
    checkUnique(DATA.bosses, 'Chefe');
    checkUnique(DATA.maps, 'Mapa');
    checkUnique(DATA.modes, 'Modo');

    /* Campanhas: tamanho mínimo, referências e desbloqueio */
    DATA.campaigns.forEach(function (campaign) {
      var min = campaign.id === 'campanha_inimiga' ? 6 : 8;
      if (!campaign.missionIds || campaign.missionIds.length < min) {
        errors.push('Campanha ' + campaign.id + ' tem menos de ' + min + ' missões');
      }
      (campaign.missionIds || []).forEach(function (missionId) {
        var mission = DATA.getMission(missionId);
        if (!mission) errors.push('Campanha ' + campaign.id + ' referencia missão inexistente: ' + missionId);
        else if (mission.campaignId !== campaign.id) {
          errors.push('Missão ' + missionId + ' está na campanha ' + campaign.id + ' mas declara campaignId=' + mission.campaignId);
        }
      });
      if (campaign.unlock && campaign.unlock.type === 'complete_campaign' && !campaigns[campaign.unlock.campaignId]) {
        errors.push('Campanha ' + campaign.id + ' desbloqueia por campanha inexistente: ' + campaign.unlock.campaignId);
      }
      if (campaign.playableCharacter && !characters[campaign.playableCharacter]) {
        errors.push('Campanha ' + campaign.id + ' com personagem inexistente: ' + campaign.playableCharacter);
      }
    });
    var enemy = DATA.getCampaign('campanha_inimiga');
    if (!enemy || !enemy.unlock || enemy.unlock.type !== 'complete_campaign' || enemy.unlock.campaignId !== 'campanha_principal') {
      errors.push('Campanha inimiga deve desbloquear ao concluir a campanha principal');
    }

    /* Missões: referências, objetivo, recompensa e diálogos */
    DATA.missions.forEach(function (mission) {
      var tag = 'Missão ' + mission.id + ': ';
      if (!campaigns[mission.campaignId]) errors.push(tag + 'campaignId inexistente: ' + mission.campaignId);
      if (!maps[mission.mapId]) errors.push(tag + 'mapId inexistente: ' + mission.mapId);
      if (!modes[mission.modeId]) errors.push(tag + 'modeId inexistente: ' + mission.modeId);
      if (!difficulties[mission.difficulty]) errors.push(tag + 'difficulty inexistente: ' + mission.difficulty);
      if (mission.playerCharacter && !characters[mission.playerCharacter]) errors.push(tag + 'playerCharacter inexistente: ' + mission.playerCharacter);
      if (mission.bossId && !bosses[mission.bossId]) errors.push(tag + 'bossId inexistente: ' + mission.bossId);
      if (!mission.objective || !objectives[mission.objective.type]) errors.push(tag + 'objective.type inválido');
      else if (!(mission.objective.target > 0)) errors.push(tag + 'objective.target deve ser > 0');
      if (mission.objective && mission.objective.type === 'defeat_boss' && !mission.bossId) {
        errors.push(tag + 'objetivo defeat_boss sem bossId');
      }
      ((mission.objective && mission.objective.secondary) || []).forEach(function (sec) {
        if (!objectives[sec.type]) errors.push(tag + 'objetivo secundário inválido: ' + sec.type);
      });
      if (!mission.rewards || !(mission.rewards.xp > 0)) errors.push(tag + 'rewards.xp deve ser > 0');
      if (!mission.bots || mission.bots.enemies < 1) errors.push(tag + 'precisa de pelo menos 1 bot inimigo');
      var prev = mission.unlockRequirement && mission.unlockRequirement.previousMissionId;
      if (prev && !missions[prev]) errors.push(tag + 'previousMissionId inexistente: ' + prev);
      if (prev && DATA.getMission(prev) && DATA.getMission(prev).campaignId !== mission.campaignId) {
        errors.push(tag + 'previousMissionId de outra campanha: ' + prev);
      }
      ['before', 'after'].forEach(function (moment) {
        var lines = mission.dialogue && mission.dialogue[moment];
        if (!lines || !lines.length) errors.push(tag + 'diálogo "' + moment + '" vazio');
        (lines || []).forEach(function (line) {
          if (!line.speaker || !line.text) errors.push(tag + 'fala sem speaker/text em "' + moment + '"');
          if (line.character && !characters[line.character]) errors.push(tag + 'fala com character inexistente: ' + line.character);
        });
      });
      (mission.allies || []).concat(mission.enemies || []).forEach(function (group) {
        if (!characters[group.character]) errors.push(tag + 'grupo com character inexistente: ' + group.character);
        if (!(group.count > 0)) errors.push(tag + 'grupo com count inválido');
      });
      if (!mission.title || !mission.synopsis) warnings.push(tag + 'sem título ou sinopse');
    });

    /* Chefes: fases, ataques referenciados, ponto fraco e falas */
    if (DATA.bosses.length < 3) errors.push('São necessários pelo menos 3 chefes');
    DATA.bosses.forEach(function (boss) {
      var tag = 'Chefe ' + boss.id + ': ';
      if (!characters[boss.character]) errors.push(tag + 'character inexistente: ' + boss.character);
      if (boss.homeMapId && !maps[boss.homeMapId]) errors.push(tag + 'homeMapId inexistente: ' + boss.homeMapId);
      if (!boss.weakness || !boss.weakness.description) errors.push(tag + 'sem ponto fraco descrito');
      if (!boss.phases || boss.phases.length < 2) errors.push(tag + 'precisa de pelo menos 2 fases');
      var attackIds = idSet(boss.attacks || []);
      (boss.phases || []).forEach(function (phase) {
        (phase.attackIds || []).forEach(function (attackId) {
          if (!attackIds[attackId]) errors.push(tag + 'fase ' + phase.id + ' referencia ataque inexistente: ' + attackId);
        });
      });
      ['intro', 'phase2', 'phase3', 'defeat'].forEach(function (key) {
        if (!boss.lines || !boss.lines[key]) errors.push(tag + 'sem fala "' + key + '"');
      });
      if (!boss.rewards || !(boss.rewards.xp > 0)) errors.push(tag + 'rewards.xp deve ser > 0');
    });

    return { ok: errors.length === 0, errors: errors, warnings: warnings };
  };

  global.SALTO_CAMPAIGN_DATA = DATA;
  if (typeof module !== 'undefined' && module.exports) module.exports = DATA;
})(typeof window !== 'undefined' ? window : globalThis);
