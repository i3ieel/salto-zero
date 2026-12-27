# SALTO ZERO — v0.1.0

Arena shooter 2D lateral original: estação orbital roxo/ciano/laranja, pulo duplo
com propulsor, mira livre em qualquer direção e partida completa contra 5 bots.
Todo o conteúdo (arte, nomes, mapa, personagens e sons) é original, desenhado e
sintetizado em código — nenhum asset externo.

## Arquitetura (e por quê)

- **HTML5 Canvas + JavaScript puro**, sem dependências, sem CDN, sem build.
  Funciona offline abrindo o arquivo, é leve no celular e pode ser encapsulado
  depois em Android (WebView/Capacitor ou similar) sem reescrever o jogo.
- `index.html` — telas (menu, como jogar, configurações, pausa, fim) e botões de toque.
- `style.css` — visual das telas e dos controles translúcidos.
- `game.js` — o jogo inteiro: física, câmera, IA dos bots, 6 armas, pickups,
  partículas, desenho dos personagens/cenário em canvas e sons via WebAudio.
- Salvamento em `localStorage`: configurações e melhor resultado.
- Sem multiplayer, sem login, sem serviços externos ou pagos.

## Como rodar / testar

- **Jeito rápido:** abra `index.html` no navegador (celular deitado ou PC).
- **Servidor local:** `python3 -m http.server 8765` nesta pasta e abra
  `http://localhost:8765` (no celular, use o IP do computador na mesma rede).
- **Testes automáticos:**
  - `node tests/logic-test.mjs` — simula o loop real do jogo em Node (stubs de
    DOM/Canvas): movimento, pulo duplo, as 6 armas, bots lutando por ~75 s,
    morte/respawn, pausa, fim de partida e salvamento.
  - `node tests/headless-test.mjs [caminho-do-chrome]` — navegador headless de
    verdade via CDP (sem dependências npm): clica em Jogar, usa teclado/mouse e
    toque emulado, captura `screenshots/` e falha se houver erro de console.

## Controles

- **Celular (deitado):** joystick esquerdo move (empurrar para cima pula);
  arrastar à direita mira e atira; botões **PULAR** (2× = propulsor) e **ARMA**.
- **PC:** `A/D` ou setas correm · `W`/`Espaço` pula (2× = propulsor) ·
  mouse mira · clique atira · `Q/E` ou roda troca de arma · `R` recarrega ·
  `P`/`Esc` pausa.

## Escopo entregue na v0.1

- Menu com Jogar, Como jogar e Configurações (volume/mudo, música, sensibilidade
  da mira, tamanho e opacidade dos controles), versão visível **v0.1.0**.
- 1 arena orbital maior que a tela (2400×1350), plataformas em vários níveis,
  câmera que segue o jogador, planeta roxo/estrelas/estação desenhados em canvas.
- **5 bots** (soldados coloridos, robô e alienígena roxo) que sobem/descerem
  plataformas com pulo duplo, perseguem, atiram com imprecisão humana, pegam
  armas/cura, morrem e renascem. Dificuldade normal.
- **6 armas originais:** Pistola P-9, Rifle Vetor (automático), Escopeta
  Fragmento (7 projéteis), Lança de Íons (precisão, atravessa), Lançador Cometa
  (foguete explosivo em área) e Pulso Neon (energia rápida). Munição, recarga,
  inventário/troca e pickups que reaparecem.
- Vida + escudo, kits de cura e escudo no mapa, morte/respawn, placar de abates,
  cronômetro, vitória com **10 abates** ou maior placar em **4 minutos**, tela de
  fim com jogar de novo/menu.
- HUD: vida/escudo no topo esquerdo, tempo/placar no topo direito, minimapa,
  munição e armas embaixo, feed de abates, indicador de dano e hitmarker.
- Animações de correr/pular/atirar/morrer, partículas, clarão de tiro, impactos,
  explosões e números de dano.
- Sons sintetizados via WebAudio (tiro por arma, propulsor, pickup, dano,
  vitória/derrota) e música ambiente simples; áudio só após a primeira interação.

## Limitações conhecidas

- 1 arena e 1 modo de jogo; sem multiplayer (bots apenas).
- A IA navega por heurística (não é pathfinding completo): ocasionalmente um bot
  pode demorar a achar o caminho para um nível distante.
- Balanceamento inicial (dano/precisão dos bots) ainda sem teste no celular do
  Gabriel — pode precisar de ajuste fino depois do primeiro teste real.
- Sons e música são sintetizados simples, sem trilha produzida.

## Caminho para o jogo completo e Android

1. Testar no celular e ajustar controles/balanceamento pelo retorno do Gabriel.
2. Novas arenas, modos (equipes, captura), níveis de dificuldade e mais armas.
3. Empacotar para Android via Capacitor/WebView reaproveitando este mesmo código,
   com ícone/tela cheia/landscape travado; depois, se fizer sentido, publicar na
   i3-Store como os outros apps.
4. Multiplayer só numa etapa futura (exigiria servidor e conta; fora do escopo).
