# M_Tube — candidata de arquitetura Bube (V5)

Base: candidate/v5-streaming-errors. Referência pública: https://github.com/Drake1804/bube-releases/releases/tag/catalog (GPL-3.0-or-later; não foi importado código Bube nesta alteração).

O Bube documenta aquisição por yt-dlp e um player separado da interface. Nesta candidata, o player-source.js centraliza a aquisição direta por meio do resolver próprio, para vídeo FFmpeg, browser qualificado e áudio isolado. O native-host seleciona o modo direto no início da sessão, em vez de iniciar o protótipo SABR. A escolha de qualidade e as autorizações de apresentação e áudio existentes são preservadas. O fallback de áudio preexistente para ausência de formatos compatíveis não é aplicado a HTTP 403. O browser de produção e a rota PCM ainda dependem de contratos qualificados.

Não há nova dependência de Bube, YouTube Checks ou serviço de contas do Bube. Não se alteram os sinais, prioridades ou permissões BMW. Não copiar o tratamento de cookies ou o acesso privilegiado aos dispositivos do Bube. A release upstream relata vídeo até 720p e áudio experimental; não é prova de que a aquisição direta seja permitida para todos os vídeos ou de que o áudio funcione no MGU.

## Aceitação
- Build SDK-free, testes offline e regressões do leitor, sessão, UI e cartões.
- Novo teste tests/bube-source-contract.js: fonte comum, qualidade, cancelamento e ausência de retentativa SABR em HTTP 403.
- Teste físico estacionado: vídeo e áudio autorizados reais; tempo até primeiro frame, sincronização, áudio em segundo plano, autoplay, shutdown e coexistência com indicações originais. A recusa HTTP 403 deve ser reportada como tal, não como erro genérico.
- Não publicar na Store nem considerar a V5.2 concluída sem validação do hardware e aquisição real.

## Identidade

Nome público: M_Tube. Identificador interno `m_tube`; componente `m-tube-player`. Os nomes anteriores permanecem no histórico e nas notas de versões anteriores. O ícone gráfico original é preservado. A migração implica instalação independente; não há migração automática dos dados.
