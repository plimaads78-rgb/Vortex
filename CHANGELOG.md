# Registro de mudanças

## 1.8.1 — 11/12/2026

**Barra de tarefas e cor de tema**
- O Vortex fixado na barra de tarefas não ganha mais um segundo ícone ao trocar a cor: a cor de tema muda só a
  interface, e o ícone do Windows (barra de tarefas, atalhos, bandeja, janela) fica sempre o do instalador. Os atalhos
  que a 1.8.0 tinha trocado voltam sozinhos para o ícone do Vortex.
- Atualizar o Vortex não tira mais o ícone fixado da barra de tarefas: a versão nova é instalada no lugar da anterior,
  sem desinstalar antes.
- O painel animado não trava mais ao trocar a cor (inclusive arrastando no seletor de cor livre).

**Visual**
- Ícones de arquivo novos, no estilo da janela: folha de vidro escuro com o símbolo do tipo e a extensão numa etiqueta
  na cor do tema (lista, grade e detalhes).
- Player de áudio: as mesmas barras de vidro do painel principal, seguindo o volume real da música (calculado uma vez
  pelo Vortex), com a luz acompanhando a posição da faixa; a capa fica no canto. Sai o disco girando.

**Lote do X (Twitter)**
- O lote do post traz todas as fotos e vídeos mesmo no carrossel, que só desenha parte delas: a lista vem dos dados
  que a página do X já tem na tela, inclusive em abas abertas antes de instalar ou atualizar a extensão.
- Reserva: para posts públicos, a lista vem do serviço de embeds do próprio X. Se ainda faltar mídia, o lote avisa
  quantas o post tem e quantas carregaram.
- O lote da página (perfil, linha do tempo) também passa a enxergar os posts que já estavam na tela.

## 1.8.0 — 11/12/2026

**Cor de tema e painel “Luz líquida”**
- Escolha a cor do Vortex em Configurações › Aparência (8 cores prontas ou qualquer outra): muda na hora os botões, o
  marcador da barra lateral, a barra do painel, os players, o logo e o ícone na bandeja, na janela e nos atalhos do Menu
  Iniciar e da Área de trabalho.
- Painel principal novo: 50 barras de vidro canelado com um brilho que nada por trás e acende as barras por onde passa.
  O mouse conduz a luz; ao sair, ela fica onde parou. Baixando, as barras sobem e a luz acompanha o progresso real.

**Janela**
- Barra lateral nova, com ícones e contadores; recolha para uma faixa de ícones pelo botão ao lado da marca ou Ctrl+B.
- Versão do Vortex e do motor de vídeo no canto inferior direito (clique: histórico de versões).
- Com os detalhes abertos, o botão de novo download do painel vira só o ícone +.

**Lista**
- Seleção no padrão do Windows: Ctrl+clique, Shift+clique (Ctrl+Shift soma o intervalo), Shift+↑/↓, Ctrl+Espaço e
  Ctrl+A. Com itens marcados, o clique simples junta ou tira da seleção, sem desfazer o que já estava marcado.
- “Selecionar todos” e “Desmarcar todos” na barra de seleção.
- Lista estreita (detalhes abertos): tamanho, status, velocidade e horários num bloco de duas linhas à direita.
- Concluídos mostram a data e a hora em que terminaram no lugar da barra cheia.
- Ícones por tipo para arquivos sem prévia (compactado, programa, imagem de disco, PDF, planilha, código…).

**Player**
- Gestos de mouse: clique pausa/toca; duplo clique na esquerda/direita volta/avança 10 s (cada clique a mais soma 10 s);
  duplo clique no centro: tela cheia; segurar na direita: 2×; segurar na esquerda: volta rápido; roda: volume;
  Shift+roda: ±5 s.
- Zoom com Ctrl + roda (até 800%) em vídeos e imagens; arraste para mover e duplo clique para voltar.
- Tela cheia com um só botão (canto inferior direito), F, duplo clique ou Esc para sair.
- Áudio: capa do site ou a embutida no arquivo; sem capa, um disco que gira enquanto toca.

**Extensão**
- Áudio em sites de música (SoundCloud, Bandcamp, Audiomack, Mixcloud…): o popup mostra o que está tocando, com
  título e artista, e põe a faixa no topo dos áudios; uma pílula “Baixar o que está tocando” aparece na página enquanto
  há som; Alt+S também baixa. O arquivo sai como “Artista - Título.mp3”. Áudio protegido (DRM) é avisado.
- “Marcar todas / Desmarcar todas” no popup.
- Lote do post no X: GIFs e vídeos ainda sem player não somem mais da contagem; a lista e o tamanho original vêm do
  que a própria página carregou.
- TikTok: o botão funciona no feed “Para você” e aparece sobre as capas do Explorar, do perfil e da busca; posts de
  fotos também são reconhecidos.
- Botão direito sobre um link: só “Baixar link com Vortex” (sem “Salvar como GIF” nem “vídeo da página”).
- Link que abre uma página em vez de um arquivo: o Vortex procura o vídeo na página; sem mídia, avisa em vez de salvar
  um HTML.

**Primeira instalação**
- O assistente de boas-vindas traz um vídeo curto mostrando como instalar a extensão (navegadores baseados no Chrome e
  Firefox/Tor), também em Navegadores › Ver tutorial. Instalação nova abre o assistente no lugar do changelog.

## 1.7.0 — 10/12/2026

**Lote de imagens e vídeos do X (Twitter)**
- Baixe de uma vez as mídias de um perfil ou da página aberta (linha do tempo, busca, salvos, listas): pelo ícone da
  extensão (“Lote de mídias do X”), pelo atalho Alt+Shift+S na página ou pelo link no lote de um post.
- Fotos no tamanho original e vídeos/GIFs no MP4 de maior qualidade, lidos do que o próprio X carregou na aba (nada é
  pedido ao site); anúncios nunca entram. No perfil, “Só de @perfil” deixa reposts de fora; “Tudo nesta página” inclui.
- A lista cresce enquanto a página rola; “Rolar e carregar tudo” desce sozinho até o fim. O que já foi baixado vem
  desmarcado. Cada mídia recebe o nome do próprio post (“@autor - texto (1 de 3)”) e vai para X › Imagens/Vídeos.
- No Firefox, entram as mídias dos posts que passam pela tela.

**Painel principal animado**
- Barras de aurora em vermelho que sobem e descem (mais altas durante os downloads) e um brilho que segue o mouse pelo
  painel. Animações feitas pela placa de vídeo: nada de recálculo de layout por quadro; param com a janela escondida e
  com “Efeitos visuais leves” ou movimento reduzido do Windows.
- O pulso neon do marcador da barra lateral ficou bem mais leve (anima só a opacidade de uma camada própria).

**Lista**
- O menu ⋯ não fecha mais sozinho com o fim de uma rolagem suave da lista.

## 1.6.0 — 09/12/2026

**Botão sobre os vídeos (Instagram)**
- No visualizador de reels, o botão às vezes mandava o link do áudio do reel ("reel/audio") no lugar do post: o
  download falhava ou vinha só o áudio. O reel aberto agora é identificado pelo endereço da página, e links de áudio,
  perfil e afins nunca são tratados como post.
- Fim dos botões "fantasmas" fora do vídeo: mídias vizinhas já carregadas, cortadas pelo visualizador, transparentes ou
  atrás da janela aberta (a grade do Explorar atrás do reel) não ganham mais botão. O botão fica dentro da parte visível
  da mídia.
- O botão "Baixar" do painel de qualidades não encolhe mais quando a análise completa acrescenta qualidades: o painel
  rola e o botão fica sempre à vista.

**Lista de downloads**
- Colunas escolhidas em Exibição (Qualidade, Início, Fim…) que não cabem na largura da janela aparecem abaixo do nome
  de cada download, com rótulo, em vez de sumirem.
- O botão ⋯ no fim da linha abre um menu de opções (abrir, mostrar na pasta, mover, copiar link, baixar de novo,
  detalhes, excluir). O mesmo menu abre com o botão direito em qualquer parte da linha. O clique comum na linha abre
  os detalhes.
- Mover para outra pasta: leva o arquivo já baixado (com a legenda do post, se houver) e o Vortex continua abrindo,
  mostrando a prévia e a pasta do lugar novo. Funciona também para vários selecionados; em downloads que ainda não
  terminaram, muda o destino.
- Ao trocar a pasta de downloads nas configurações, o Vortex pergunta se leva junto os arquivos da lista que estão na
  pasta antiga (mantendo as subpastas), para que continuem funcionando.

**Visual**
- Marcador da aba ativa na barra lateral em vermelho neon (#f0303d), com brilho em movimento e linhas de frequência de
  rádio desenhadas só no espaço livre ao lado do nome (o texto continua limpo).

## 1.5.4 — 09/12/2026

**Stories abertos pela barra do feed**
- O Instagram passou a recusar a leitura dos stories ("reels_media 500"), e um story aberto pela barra do feed não deixa
  os dados na página — o botão mostrava "Não consegui ler as mídias deste story". Agora a extensão guarda, na própria
  aba, os stories que o Instagram carrega para mostrar na tela (só lê o que a página já recebeu; nada sai da aba) e usa
  esses dados primeiro, sem depender da API. Anúncios e stories de outros perfis continuam de fora.
- Abas do Instagram que já estavam abertas passam a guardar os stories carregados depois da atualização; se o aviso
  aparecer, recarregue a página (F5) uma vez — o próprio aviso agora diz isso.

## 1.5.3 — 09/12/2026

**Instagram: mais qualidades**
- O painel abre na hora com o que a página do Instagram entrega e, por trás, roda a análise completa do post (a das
  versões antigas). O que ela achar a mais (ex.: 1080p) entra na lista sozinho, com o aviso "Análise completa achou
  mais"; essas qualidades são baixadas pelo motor de vídeo, pelo link do post.
- Uma linha discreta no painel mostra o que a página trouxe ("Página: 2 arquivos + 5 trilhas DASH, até 720p") e o
  resultado da análise completa.

**Stories abertos pela barra do feed**
- Stories abertos pela barra do topo do feed (endereço sem o número da mídia) baixavam um anúncio patrocinado no lugar
  do story. Anúncios e stories de outros perfis nunca entram mais; o story aberto é achado pela imagem ou vídeo na
  tela e pela barra de progresso do topo. Sem certeza, abre o lote do perfil certo.
- O botão "Salvar imagem" não aparece mais sobre as prévias dos stories vizinhos nem na tela de carregamento.

**Pasta e escolhas**
- Vídeos do Instagram voltam para a pasta Instagram › Vídeos: no painel, "Salvar em" começa em "Automático
  (Instagram › Vídeos)"; outra pasta só vale se você escolher.
- "Lembrar estas escolhas" segue a configuração "Lembrar minhas escolhas".

## 1.5.2 — 09/12/2026

**YouTube: opções de download na hora**
- O painel de qualidades abre na hora: as qualidades, o título e a duração vêm do próprio player da página, sem
  esperar a análise do motor de vídeo (que agora só entra no download). Vale para vídeos, Shorts e vídeos embutidos.
  Se os dados do player não servirem (ao vivo, protegido, outro vídeo tocando), vale a análise completa de sempre.
- A pré-análise ao passar o mouse saiu do YouTube (rolando os Shorts, ela disparava uma análise por vídeo e pesava no
  computador) e, nos outros sites, não roda mais que duas ao mesmo tempo.
- Clipes (só o trecho) e vídeos com restrição de idade continuam pela análise completa, que avisa na hora se o
  YouTube pedir login.

**Qualidade igual para vídeo deitado e em pé**
- A qualidade agora vale pelo lado menor, como nos sites: num vídeo em pé, 1080×1920 é "1080p" (antes aparecia
  "1920p"). A escolha lembrada também: "1080p" baixa 1080×1920 num Short ou reel e 1920×1080 num vídeo deitado
  (antes, num vídeo em pé, podia vir 540×960).

**Instagram: todas as qualidades, inclusive a mais alta**
- Reels, vídeos de posts e stories voltam a mostrar todas as qualidades, como antes, no painel de sempre (qualidade,
  formato, pasta, "lembrar escolhas"). A mais alta (ex.: 1080p) o Instagram entrega com vídeo e áudio separados: o
  Vortex baixa os dois pelos links lidos na página e junta, sem consultar o Instagram de novo. Se os links expirarem
  na fila, ele lê de novo pelo link do post.
- Quando a qualidade escolhida já existe como arquivo único (com áudio), ela vai direto, com várias conexões.
- No lote, os vídeos vão na qualidade mais alta. "Baixar de novo" num vídeo de carrossel baixa a mídia certa.
- Vídeos de um mesmo carrossel não aparecem mais como "já baixado" uns pelos outros.

**Aviso falso de "extensão desatualizada"**
- Depois de atualizar o Vortex, a extensão se reinicia sozinha, mas as abas que já estavam abertas ficavam com a parte
  antiga do botão, desligada — e o botão acusava versão antiga mesmo com tudo certo. Agora a versão nova é colocada
  nessas abas na hora e a antiga sai de cena. Se ainda assim uma página ficar para trás, o aviso diz o que é de
  verdade ("Recarregue esta página") e traz o botão para recarregar.
- O aviso não aparece mais quando a extensão só demora a responder (estava "acordando"). Uma página também não
  consegue mais desligar o botão imitando esse aviso.
- No ícone da extensão, as versões aparecem certas; o aviso só surge se a extensão for de outra cópia/pasta.

## 1.5.1 — 09/12/2026

- Instagram: stories e destaques deixam de depender do endereço que o Instagram mais bloqueia ("web_profile_info",
  que respondia 404). A mídia aberta é lida pelo número dela (que está no endereço do story) e a lista completa vem
  pelo perfil dela; o número de cada perfil fica guardado, sem repetir a pergunta a cada story. Isso resolve o lote
  que funcionava na primeira vez e depois parava.
- Instagram: vídeos (reels, posts e stories) voltam a mostrar a escolha de qualidade, com as resoluções que o
  Instagram oferece. "Só áudio ou outros formatos" leva ao painel completo. "Sempre a melhor, sem perguntar" vale aqui.
- YouTube e outros sites: o painel "Analisando o vídeo…" não fica mais parado. A análise responde em partes (o
  navegador derrubava a conexão da extensão quando ela passava de uns 30 s) e a extensão pergunta de novo sozinha.
  Com o mouse parado sobre o vídeo, o Vortex já começa a analisar antes do clique.

## 1.5.0 — 09/12/2026

**Instagram**
- Stories, destaques, reels e vídeos de posts agora são lidos pela mesma API que o próprio Instagram usa na página,
  com os mesmos cabeçalhos do site. Se ela recusar, o Vortex usa os dados que o Instagram embute na página ao abrir o
  post ou o story; no story, ainda salva a mídia que está na tela. Vídeos vêm na maior qualidade entregue.
- O "Vídeo não reconhecido / indisponível" em reels e vídeos de posts deixa de acontecer quando a API responde: o
  yt-dlp fica só de reserva.
- Quando o Instagram recusa, o aviso mostra o diagnóstico (qual etapa e a resposta, por exemplo "429 Please wait a few
  minutes"), para saber se é bloqueio temporário, login ou mudança do site.

**Extensão em cada perfil do navegador**
- Em "Onde usar o Vortex", os navegadores baseados no Chrome mostram cada perfil (inclusive os perfis do Opera e do
  Opera GX), qual está aberto agora e a situação da extensão em cada um: instalada, desativada, versão antiga ou não
  instalada.
- "Instalar" abre a página de extensões direto naquele perfil, com o caminho já copiado: é só "Carregar sem
  compactação", Ctrl+V e Enter. A lista se atualiza sozinha quando a instalação aparece.

**Interface**
- "Limpar concluídos" pede confirmação.
- Uma só área para começar um download: sem downloads ativos, fica só o botão do painel "Pronto"; com downloads, o
  botão volta ao topo.

## 1.4.0 — 09/12/2026

**Player**
- Player próprio, no visual do Vortex, nos detalhes e no modo cinema: anterior e próximo da lista, voltar e avançar
  10 s, velocidade de 0,25× a 2×, volume, repetir e "ao terminar, tocar o próximo". A barra mostra o tempo ao passar o
  mouse, e os controles somem sozinhos enquanto o vídeo toca.
- Tela cheia de verdade: a janela inteira, sem a barra de título do Windows. Sair pelo botão **Sair da tela cheia**, pela
  tecla Esc ou F; **Fechar player** fecha só o vídeo (antes, o único X visível era o de fechar o programa).
- Atalhos: Espaço ou K (tocar/pausar), ← → (5 s), J e L (10 s), ↑ ↓ (volume no cinema), M (som), F (tela cheia),
  C (cinema), Shift+N e Shift+P (próximo e anterior), < e > (velocidade).

**Seleção de vários downloads**
- Caixinha em cada item, Ctrl+clique, Shift+clique (intervalo) e Ctrl+A (todos da lista à vista).
- Barra de ações para os selecionados: iniciar, pausar, baixar de novo, copiar os links e excluir (só da lista ou
  apagando também os arquivos). Delete exclui; Esc limpa a seleção.

**Correção**
- YouTube: quando o "Login do navegador (cookies)" estava escolhido em Configurações › Vídeos e o Vortex não conseguia
  lê-lo (com o navegador aberto, o Windows bloqueia o arquivo; o Chrome também protege os cookies), o vídeo falhava como
  se pedisse login ou fosse privado. Agora o Vortex tenta de novo sem o login do navegador e, se ainda assim não der,
  explica o motivo real. A verificação anti-robô do YouTube também ganhou uma mensagem própria.

## 1.3.0 — 09/12/2026

**Redes sociais**
- No Instagram, X, Facebook, Threads, Reddit, Bluesky, Pinterest e Tumblr, o botão do Vortex aparece também sobre as
  imagens dos posts: **Salvar imagem** baixa a imagem na resolução original. Sobre vídeos, o botão continua **Baixar**.
- Novo botão de grade ao lado: abre a prévia de todas as mídias do post (carrossel, álbum, story ou destaque), com
  miniaturas, tipo, duração e resolução. Marque o que quiser e baixe tudo de uma vez.
- Instagram: carrosséis completos (imagens e vídeos), stories e destaques, lidos com a sua sessão do navegador. Vídeos
  de carrossel vão direto, na melhor qualidade.
- X: fotos na resolução original, e posts com vários vídeos baixados um a um.
- Pasta própria para cada rede, separada por tipo: Vortex\Instagram\Imagens, Vortex\Instagram\Vídeos,
  Vortex\X\Imagens… Vale também para "Copiar endereço da imagem". Uma pasta escolhida na hora ou num perfil por site
  continua valendo.
- Mídias de um post com nomes legíveis: "@autor - resumo #tags (2 de 5).jpg".
- O que você já baixou aparece como "Já baixada" na prévia e não é baixado de novo (dá para marcar e baixar outra vez).
- A legenda do post é salva num .txt com o mesmo nome, ao lado das mídias.
- Atalho **Alt+S**: com o mouse sobre uma imagem ou um vídeo, salva na hora, sem clicar no botão.
- Nova aba **Configurações › Redes sociais**, com cada recurso explicado e com opção de desligar.

**Correção**
- O botão aparece mesmo quando o mouse para rapidamente sobre a mídia.

## 1.2.1 — 06/12/2026

- Depois de uma atualização, a janela do Vortex podia continuar mostrando a tela da versão anterior por algumas horas
  (na 1.2.0, a aba Telegram não aparecia em Configurações). Agora a tela é sempre a da versão instalada.

## 1.2.0 — 06/12/2026

**Telegram**
- Conecte a sua conta do Telegram ao Vortex (Configurações › Telegram), por QR code ou por telefone com código.
  Contas com verificação em duas etapas também funcionam.
- No Telegram Web (versões K e A), um botão **Baixar** aparece sobre a mídia de cada mensagem: vídeos, fotos, álbuns,
  áudios e arquivos. O botão respeita o canto e o modo escolhidos nas opções da extensão.
- Links de mensagens (`t.me/canal/123` e `t.me/c/…` de grupos de que você participa) são baixados ao colar no Vortex.
  O "Copiar link" de uma mensagem também oferece o download.
- Os downloads usam várias partes em paralelo, pausam e retomam, e vão para a pasta Telegram com o nome original do
  arquivo ou com "Chat - legenda".
- A chave do aplicativo (api_id e api_hash) é a sua, criada em my.telegram.org. A chave e a sessão ficam neste
  computador, protegidas pelo Windows. "Sair da conta" encerra a sessão também no Telegram.
- Chats em que o dono restringiu salvar o conteúdo não são baixados.

## 1.1.2 — 04/12/2026

- Escolha o canto do vídeo onde o botão **Baixar** fica: superior esquerdo (padrão), superior direito, inferior
  esquerdo ou inferior direito. Nos cantos de baixo, ele fica acima da barra de controles do player. Dá para mudar no
  menu ⋮ do próprio botão ou nas opções da extensão, e o "aparece perto do canto" segue o canto escolhido.

## 1.1.1 — 04/12/2026

- X e outras redes: posts que só abrem para quem está logado agora baixam. A extensão usa a sessão do próprio
  navegador, só na memória e só durante aquele download. Num feed, o download é sempre o do post clicado, e nunca o de
  outro vídeo já reproduzido na página.
- "Copiar endereço da imagem" também funciona no X, onde os endereços das imagens não terminam em .jpg e a cópia
  pode chegar antes do aviso da extensão.
- O menu ⋮ do botão traz as opções ali mesmo: quando o botão aparece, ocultar no vídeo ou no site. "Todas as opções"
  abre a página da extensão.
- Depois de uma atualização do Vortex, a extensão nos navegadores baseados no Chrome se recarrega sozinha. O ícone da
  extensão mostra as versões, e o botão avisa se o navegador ainda estiver com a parte antiga.
- Firefox e Tor Browser: o Vortex avisa quando a extensão instalada no navegador precisa ser reinstalada.

## 1.1.0 — 04/12/2026

**Botão sobre os vídeos**
- Fica oculto e surge quando o mouse chega perto do canto do vídeo. Nas opções da extensão dá para
  escolher "ao passar o mouse" ou "sempre visível".
- Novo × para ocultar o botão naquele vídeo e menu ⋮ com "Ocultar neste site". O ícone do Vortex no navegador traz o
  botão de volta.

**Redes sociais e feeds**
- No X, Instagram, TikTok, Facebook, Threads, Reddit e Bluesky, o vídeo baixado é sempre o do post em que você clicou,
  inclusive em posts com citação e no visualizador de mídia. Quando não dá para identificar o post, o Vortex avisa em
  vez de baixar outro vídeo.
- Nomes com o @ do autor também no Instagram. Links que não são de um post usam o título da página, sem
  "autor desconhecido", e a miniatura vem do próprio vídeo.
- Players dentro de frames: o Vortex usa o arquivo de vídeo encontrado na página e o nomeia com o título da aba.

**Imagens**
- "Copiar endereço da imagem" (botão direito no navegador) baixa a imagem na hora, em Imagens. No X, vem na
  resolução original.
- "Salvar imagem como" volta a ser do navegador. Capturar imagens baixadas pelo navegador virou opção da extensão,
  desligada por padrão.

**Tor Browser**
- A extensão instalada automaticamente se conecta ao Vortex e funciona nas janelas privadas do Tor Browser. A
  conexão com o Vortex é testada num Tor Browser de verdade antes de cada publicação.
- Firefox e Tor Browser recebem uma versão da extensão própria para eles.

**Interface**
- Configurações em janela flutuante: dá para arrastar pelo título e redimensionar pelo canto, ela lembra o tamanho e
  a posição, e todas as abas têm o mesmo tamanho.
- Com o painel de detalhes aberto, o topo, a faixa de destaque e a barra da lista se reorganizam sem sobreposição.
- Ícones redesenhados com traço uniforme. A engrenagem de Configurações e o calendário do Agendador ficaram mais
  claros.
- A seleção de navegadores em "Onde usar o Vortex" não volta mais a se marcar sozinha.

**Notificações**
- Avisos simples duram 1,5 s e avisos com botão ("Link copiado → Baixar", "Concluído → Abrir") duram 4 s. Com o
  mouse em cima, o aviso espera.
- Novas opções: duração de cada tipo, canto da tela, quais eventos avisam, e botões para testar.
- Cada link copiado é oferecido uma única vez, e links copiados pelo próprio Vortex não viram aviso.
- A mini-janela mostra só o progresso dos downloads.

## 1.0.0 — 04/12/2026

Primeira versão oficial do Vortex.

**Downloads**
- Até 32 conexões por arquivo com divisão dinâmica, pausa e retomada, inclusive depois de reiniciar o computador.
- Arquivos grandes são reservados de forma esparsa no NTFS: o disco não trava ao iniciar downloads de vários GB.
- Fila reordenável, agendamento por data e hora, janela de horário e ação ao concluir.
- Organização automática por categoria e extensão, com perfis por site criados por você (pasta, qualidade e formato).
- Data do arquivo igual ao momento do download, para o Explorer ordenar na ordem em que chegaram.
- Aviso de arquivo repetido, checagem de espaço em disco e **Renovar link** para links expirados.
- O Vortex roda com prioridade abaixo do normal: downloads e conversões nunca disputam o processador com você.

**Vídeos e áudio**
- YouTube, X, Instagram, Vimeo, TikTok e mais de 1.800 sites, detectados automaticamente.
- Qualidades reais com tamanho estimado e formatos MP4, MKV, WEBM, MP3, M4A e OPUS.
- Playlists com seleção dos vídeos e opção "sempre a melhor qualidade, sem perguntar".
- Nomes legíveis: em redes sociais, `@autor - resumo da publicação #tags`; nos demais sites, o título do vídeo.
- **Salvar como GIF** em qualidade máxima.
- Motor de vídeo (yt-dlp) atualizado sozinho, sem reinstalar o programa.

**Interface**
- Visual noir com vidro, lista com colunas, ordenação e densidade ajustáveis.
- Modo grade com miniaturas, como no Explorer, em três tamanhos.
- Painel de detalhes com player, modo cinema e prévia ao passar o mouse, sempre na proporção real da mídia.
- `Ctrl+K` para busca e comandos, `Ctrl+V` para colar um link, arrastar links para a janela.
- Mini-janela de progresso no canto da tela, avisos de 1,5 s com sons personalizáveis e bandeja do sistema.
- Efeitos visuais leves para notebooks na bateria.

**Extensão do navegador**
- Botão **Baixar** sobre o player, com painel de qualidade e formato, e botão flutuante arrastável.
- Lista das mídias da página por tipo e captura dos downloads do navegador.
- Conexão segura com aprovação na janela do Vortex.
- Chrome, Edge, Brave, Opera, Opera GX e Vivaldi com instalação guiada; Firefox ESR/Developer/Nightly e Tor Browser
  com instalação automática, já conectada.
- Downloads vindos do Tor Browser passam pela rede Tor.

**Atualizações e confiabilidade**
- Atualização automática com confirmação: baixa, confere o SHA-256, instala em silêncio e reabre mostrando as novidades.
- Histórico de versões em Configurações › Avançado.
- Vigia de travamentos com registro de diagnóstico em Configurações › Avançado.
- Cada versão é instalada, testada e desinstalada automaticamente num Windows real antes de ser publicada.
