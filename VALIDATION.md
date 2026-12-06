# M_Tube V1 — plano de validação

## Estado inicial

Os ensaios anteriores de bancada confirmaram compilação SDK-free, sintaxe Node 8, descodificação progressiva de fixtures com Chromium e FFmpeg, e testes de diagnóstico de erros de origem. O ensaio completo de regressão falhou numa asserção de catálogo desatualizada; foi alinhada com a dependência declarada do cluster-render e continua a verificar que uma preferência guardada não concede autorização a uma saída. A nova revisão precisa de voltar a executar a suite completa.

Foi reportado HTTP 403 no percurso SABR e a auditoria do resolver empacotado devolveu autenticação exigida para áudio e AV. A aquisição direta ainda não demonstrou reprodução real. O tom local foi audível no BMW; isso não comprova streaming. O utilizador confirmou cartões visíveis no HUD/DKOMBI, mas coexistência e prioridade das indicações originais continuam por validar.

## Critérios de aceitação

1. Build SDK-free, regressão offline completa, testes Node 8 e Chromium com os binários empacotados. Validar cancelamento e ausência de retentativa SABR perante HTTP 403.
2. Ensaio estacionado com uma origem autorizada real: primeira imagem, áudio audível, sincronização, reprodução contínua, seleção de qualidade e tempos de arranque. Confirmar que erros HTTP são apresentados com a fase correta.
3. Verificar pesquisa, miniaturas, mini-player, toque, iDrive, autoplay, comandos do volante, segundo plano, encerramento e reabertura.
4. Verificar HUD e DKOMBI em separado e em conjunto, com navegação e indicações originais intactas, incluindo revogação/limpeza. Ver plano de validação específico.
5. Só preparar a distribuição quando o SDK real e as interfaces físicas de apresentação/áudio estiverem qualificados. Não considerar uma fixture prova de reprodução no veículo. O uso de vídeo permanece estacionado; a visibilidade gráfica não é confirmação do estado estacionado.

## Revisão de transporte e desempenho

A CI da V1 confirmou regressão offline, Node 8, runtime empacotado e diagnóstico de origem. O Chrome genérico falhou o mínimo de 8 atualizações de imagem numa janela de 1,06 s (7 observadas). A revisão atual mantém o limiar e adiciona caminho rápido de cópia I420 quando resolução, formato e matriz limitada coincidem, com fallback para canvas. O relay preserva o estado HTTP da origem após a resolução do URL; recusa a continuação desse relay sem mudar de identidade, sem expor o URL. Testes novos isolam ambos os comportamentos. A validação real do fornecedor e do hardware continua pendente.

## Logs e interface

Definições inclui Logs técnicos persistentes (120 eventos, seis por página, limpar log) e Botões laterais com visibilidade individual dos seis atalhos opcionais e reposição. O botão Definições é obrigatório no menu lateral e não pode ser desativado. Os botões ativos são compactados a partir da primeira posição, sem lacunas. O fundo da barra lateral foi removido; o wallpaper ocupa toda a zona. O diagnóstico regista fases e códigos controlados de aquisição, transferência e reprodução; não guarda URLs, títulos ou credenciais. A arquitetura Bube continua a ser uma referência: aquisição direta através do resolver próprio, FFmpeg e renderização; áudio BMW playFile ainda exige ficheiro AAC completo no percurso nativo, e PCM progressivo exige qualificação física. Não equivale a uma cópia integral do Bube nem prova streaming real.

## Continuidade em segundo plano

A mudança de menu do iDrive não é um comando de paragem. Se a sessão audiovisual já dispõe de áudio independente, a perda da superfície central retira apenas a imagem e mantém o identificador da reprodução, a faixa, o relógio e a rota de som. O motor pode detetar a revogação antes do callback RHMI e notificar a sessão; esta transição é idempotente. HUD/DKOMBI continuam a receber progresso pelo temporizador independente quando configurados e quando a prioridade OEM permite. O retorno à aplicação restaura a imagem apenas sob autorização de apresentação válida. Power/Shutdown, perda da rota áudio ou fim da fila continuam a limpar a sessão. Testes cobrem a condição de corrida, avanço dos dois cartões e ausência de reabertura da rota. A confirmação física continua pendente.

## Prioridade musical face ao Android Auto

Requisito V1: ao abrir M_Tube, pedir foco de música para pausar a fonte anterior, incluindo Android Auto; manter a reserva entre faixas, mudanças de menu e segundo plano, e libertá-la após Shutdown e limpeza do áudio. Não forçar reprodução no telefone: a plataforma decide se retoma. Chamadas, navegação e avisos OEM conservam prioridade. `music-focus.js` implementa o ciclo de vida mediante um adaptador verificado, com testes de aquisição tardia e libertação; `native-host` aceita esse adaptador explicitamente. O MGU atual ainda não fornece um adaptador confirmado para foco musical ao nível da aplicação, pelo que o arranque regista FOCUS_PORT_UNVERIFIED e mantém o percurso nativo existente. Não se alteram ligações de terceiros nem se inventam métodos SOME/IP. A pausa e exclusividade Android Auto no hardware continuam por implementar/qualificar.

Definições → Logs técnicos → Diagnóstico áudio: consulta apenas as três listas existentes do AudioManager (fontes, destinos e ligações). Regista a classificação do nome da fonte e IDs da ligação ativa ao destino frontal, sem nomes livres nem dados pessoais. Comparar Android Auto a tocar, M_Tube aberto, reprodução iniciada e após Shutdown. O resultado indica uma rota anunciada, não comprova pausa no telefone nem uma reserva de foco. Referência pública: https://github.com/NamelsMissing/mgu-apps/tree/main/apps/mgu_audio_diagnostics (diagnóstico de leitura). Nenhuma API de controlo de foco musical confirmada.

## Paridade HUD/DKOMBI e duração da reprodução

A posição é a do adaptador ativo, não um contador gráfico. A duração real do AAC validado passa agora de aac-file para audio-source-session e para o snapshot comum. A mesma informação alimenta os dois cartões, incluindo quando o vídeo passa para áudio de fundo; duração de pesquisa é apenas fallback. Teste de paridade compara as imagens efetivamente enviadas aos dois destinos com 50%, 60% e 100% de progresso, usando duração real diferente da metadata. A integração futura do Bube deve preservar o contrato position()/duration(), identidade da sessão e atualização independente da página. HUD/DKOMBI continuam sujeitos à prioridade de navegação e avisos BMW e às preferências de destino/duração. A confirmação no MGU continua pendente.

## Temporizador exclusivamente HUD

A preferência `hudMediaVisibility` (sempre, 5/10/15/20/30/60 segundos) limita unicamente o HUD por reprodução. O DKOMBI não tem temporizador: mantém o cartão e a barra de progresso enquanto a sessão toca, mesmo após expiração do HUD ou navegação para outro menu, se o destino DKOMBI estiver ativo e o renderer BMW autorizar a camada. Uma faixa nova rearma o HUD; perder foco visual, alterar posição ou atualizar os metadados não rearma o mesmo cartão. Os dois destinos libertam as respetivas camadas ao terminar a sessão/Shutdown. Regressão adicional verifica a mesma camada DKOMBI durante mais 60 segundos depois de expirar o HUD.

## Visual polish and public previews

Carbon theme now uses graphite bevels and red focus/selection accents. Existing control geometry, sidebar compaction, and permanent Settings are unchanged. Public English guide and gallery differentiate intended features from qualified results. The gallery workflow renders real UI code with offline sample data; it is not a live playback test.

## Provider availability (Bube source comparison)

Original Bube revision 00e3c02: `native/ytplay/src/resolve.py` exports `available_at` and `ytplay.c` waits for provider availability before opening the media. M_Tube now preserves the latest declared availability of selected audio/video formats and defers the first transfer using a cancellable monotonic timer (maximum 120 s, longer waits fail closed). No retry, alternative identity or authorization bypass is introduced. Logs: SOURCE_WAIT, SOURCE_AVAILABLE, SOURCE_WAIT_LIMIT. Tests cover paired streams, expiry, cancellation and HTTP 403 without retry. This is a targeted source compatibility fix, not a full native Bube port or proof of real streaming. The existing native audio route still requires completed AAC preparation; physical validation remains outstanding.
