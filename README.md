# Vortex

Gerenciador de downloads para Windows com aceleração multi-conexão, download de vídeos de mais de 1.800 sites e
extensão própria para os principais navegadores.

## Instalar

1. Abra **[Releases](../../releases/latest)** e baixe **`Vortex-Setup-x.y.z.exe`**.
2. Execute. O instalador já inclui FFmpeg e Deno e instala o WebView2 se o Windows não tiver.
3. Na primeira abertura, o assistente conecta o navegador em poucos passos.

Cada versão publicada é **instalada, aberta, testada e desinstalada automaticamente num Windows real** antes de chegar
ao Releases. O arquivo `.sha256` ao lado do instalador permite conferir a integridade do download.

## Recursos

**Downloads**
- Até 32 conexões por arquivo com divisão dinâmica, pausa e retomada.
- Fila reordenável, agendamento por data e hora, janela de horário e ação ao concluir.
- Organização automática por categoria e extensão, com perfis por site (pasta, qualidade e formato).
- Data do arquivo igual ao momento do download, aviso de arquivo repetido, checagem de espaço e **Renovar link**.

**Vídeos e áudio**
- YouTube, X, Instagram, Vimeo, TikTok e mais de 1.800 sites, detectados automaticamente.
- Qualidades reais com tamanho estimado; MP4, MKV, WEBM, MP3, M4A e OPUS; playlists com seleção.
- Nomes legíveis (`@autor - resumo #tags` em redes sociais) e **Salvar como GIF**.
- Motor de vídeo atualizado sozinho.

**No navegador**
- Botão **Baixar** que surge no canto do vídeo que você escolher, com painel de qualidade e formato.
- Em feeds (X, Instagram, TikTok e outros), baixa sempre o vídeo do post em que você clicou.
- "Copiar endereço da imagem" baixa a imagem na hora; "Salvar imagem como" continua no navegador.
- Atalho **Alt+S**: salva a imagem ou o vídeo que está sob o mouse.

**Redes sociais**
- Instagram, X, Facebook, Threads, Reddit, Bluesky, Pinterest e Tumblr: **Salvar imagem** sobre as imagens dos posts,
  na resolução original.
- Prévia de todas as mídias do post (carrossel, álbum, story, destaque) para baixar em lote, marcando o que quiser.
- Pasta própria por rede e por tipo (`Instagram\Imagens`, `X\Vídeos`…), nomes `@autor - resumo (2 de 5).jpg`,
  legenda num `.txt` e nada baixado duas vezes. Tudo ajustável em Configurações › Redes sociais.

**Telegram**
- Sua conta do Telegram dentro do Vortex (QR code ou telefone), com chave de aplicativo própria (my.telegram.org).
- Botão **Baixar** sobre as mídias das mensagens no Telegram Web e links `t.me` colados no Vortex.
- Downloads em partes paralelas com retomada; sessão guardada só no computador, protegida pelo Windows.

**Interface**
- Lista com colunas ou grade de miniaturas, prévia ao passar o mouse.
- Player próprio com anterior/próximo, ±10 s, velocidade e tela cheia de verdade (Esc sai).
- Seleção de vários downloads (caixinhas, Ctrl/Shift+clique, Ctrl+A) com ações em lote.
- `Ctrl+K` busca e comandos, `Ctrl+V` cola um link, arrastar links para a janela.
- Mini-janela de progresso, avisos curtos e configuráveis (duração, posição, sons) e bandeja do sistema.

## Extensão do navegador

Em **Configurações › Navegador › Onde usar o Vortex**:

| Navegador | Instalação |
| --- | --- |
| Tor Browser, Firefox ESR, Developer e Nightly | Automática e já conectada (feche o navegador antes) |
| Chrome, Edge, Brave, Opera, Opera GX e Vivaldi | Guiada: o Vortex abre a página de extensões e a pasta e copia o caminho |
| Firefox comum | Temporária, por `about:debugging` (a Mozilla só aceita extensões assinadas) |

Nos navegadores Chromium: ative o **Modo do desenvolvedor**, clique em **Carregar sem compactação**, cole o caminho
(`C:\Program Files\Vortex\extension`) e aprove a conexão na janela do Vortex. Downloads vindos do Tor Browser
passam pela rede Tor.

## Atualizações

O Vortex procura versões novas nos Releases deste repositório a cada 6 horas (dá para desligar em
Configurações › Avançado). Nada é instalado sem a sua confirmação: ele baixa, confere o SHA-256, instala em silêncio e
reabre mostrando as novidades. O histórico completo fica em [CHANGELOG.md](CHANGELOG.md) e dentro do próprio programa.

## Desinstalar

Use **Configurações › Aplicativos › Vortex** no Windows. O desinstalador pergunta se você quer apagar também
configurações e histórico; os arquivos baixados nunca são apagados. Para uma limpeza completa, use
`tools\Limpar-Vortex.bat`.

## Desenvolvimento

Requer Python 3.12 no Windows.

```
pip install -r requirements.txt
python run.py --debug
```

O instalador é gerado pelo GitHub Actions (`.github/workflows/build.yml`) com PyInstaller e Inno Setup.

```
vortex/
  http_engine.py    motor multi-conexão com divisão dinâmica e retomada
  video_engine.py   qualidades, formatos e downloads de vídeo (yt-dlp)
  engine_update.py  atualização automática do yt-dlp
  manager.py        fila, agendador, perfis, preferências e finalização
  service.py        estado da interface, eventos, área de transferência e pareamento
  server.py         ponte local 127.0.0.1 com a extensão
  desktop.py        janelas (WebView2), bandeja e API da interface
  updater.py        atualização do próprio Vortex pelos Releases
  ui/               interface em HTML, CSS e JS
extension/          extensão (Manifest V3); variantes Firefox e Tor geradas por tools/build_extensions.py
installer/          instalador Inno Setup
```
