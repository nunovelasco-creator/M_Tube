# TubeHaus V4.0 — integração de desenvolvimento

Base do leitor: candidate/player-on-345; base das opções do quadrante: candidate/351-dkombi-hud.
Não incluída no catálogo da Store. Não é uma versão de produção.

## Referências técnicas
- Redline: [navegação e cedência de prioridade](https://github.com/cauliflowermossgrape/idrive7-apps/blob/main/apps/redline/nav.js). A ausência de rota BMW não exclui CarPlay ou Android Auto; qualquer estado desconhecido mantém o HUD personalizado oculto.
- Music Assistant: [cartão multimédia](https://github.com/aurelmarius/bmw-test-apps/blob/main/apps/aurelm_music/cluster_card.js). Referência visual e de ciclo de atualização do título, artista, capa e progresso; a implementação própria conserva a autorização específica por destino.
- Bube: [projeto](https://github.com/Drake1804/bube-releases) e [guia de ensaio](https://github.com/Drake1804/bube-releases/blob/main/docs/CAR_GUIDE.md). Referência para separação de descodificação, renderização, áudio e ensaios. O próprio guia avisa que ensaios de áudio podem reiniciar o MGU e que o vídeo não tem interlock; não se copiam essas características. Não se adicionam dependências de Bube, YouTube Checks ou alterações de permissões de áudio.

## Integração
- Um estado de sessão comum mantém tipo de reprodução, faixa, posição e fila; Next/Previous e autoplay mantêm o tipo quando autorizado, e o fim de uma sessão antiga não cancela uma nova.
- DKOMBI/HUD usam o mesmo snapshot, com as opções independentes da 3.5.1 e limpeza imediata em Power/Shutdown.
- AAC utiliza o mesmo mecanismo de metadados nativos para áudio isolado e áudio de vídeo. Os campos são opcionais; a falha de tags nunca impede a reprodução.
- Host admite contratos explícitos e independentes do ecrã central e dos destinos multimédia. A entrada de produção permanece sem esses contratos enquanto não forem comprovados. A leitura de navegação só protege a prioridade do HUD, não é uma autorização de apresentação.
- Mantém-se o percurso SABR de bancada e a seleção direta suportada. A continuação real SABR e a reprodução integral ainda não foram comprovadas; não contorna recusas do fornecedor.
- O catálogo permanece excluído. Não substituir versões instaladas.

## Validação
Executar build sdk-free e todos os testes de software, incluindo a regressão de sessão e a composição combinada. Os testes usam adaptadores simulados, não são resultados do BMW. O ensaio do G31 deve ser supervisionado, estacionado, com comparação das indicações originais. Ver VALIDACAO-HARDWARE-DKOMBI-HUD.md e VALIDACAO-ID7.md. Não declarar 4K no painel: a fonte e a resolução real de saída são distintas.

## Especificação corrigida — 5 de dezembro de 2026

A qualidade predefinida é Auto (máxima disponível e compatível); 4K não é um critério de aceitação obrigatório. A seleção direta compara tanto as variantes separadas como as muxadas pela resolução e cadência, mantendo o formato e descodificador compatíveis. O caminho SABR experimental continua restrito a H.264 até 720p e à primeira resposta; isto é uma limitação da implementação presente, não um requisito do utilizador.

O motor pretendido para streaming é um browser real em segundo plano, como o [WebSabr da TubeHaus Android](https://github.com/biolend83/tubehaus/blob/android-app/android/src/main/kotlin/app/tubehaus/android/WebSabr.kt) e o carregamento progressivo do [AndroidPlayer](https://github.com/biolend83/tubehaus/blob/android-app/android/src/main/kotlin/app/tubehaus/android/AndroidPlayer.kt). QuickJS apenas interpreta dados de uma página; não implementa WebView, DOM, motor de browser nem reprodução progressiva. Um runtime de browser compatível com o MGU e uma saída progressiva autorizada ainda não estão demonstrados. O fornecedor deve permitir a reprodução; não simular um browser nem contornar recusas.

A referência física do HUD é [Redline hud.js](https://github.com/cauliflowermossgrape/idrive7-apps/blob/main/apps/redline/hud.js): camada de imagem no destino hud de cluster-render, calibração e transparência. Para o DKOMBI, o [Music Assistant](https://github.com/aurelmarius/bmw-test-apps/blob/main/apps/aurelm_music/cluster_card.js) usa o destino panel e um cartão na zona multimédia direita. Ambos os métodos estão representados no adaptador de bancada, mas falta ligar a superfície autorizada da instalação real, validar geometria e assegurar coexistência com as indicações nativas. Não assumir que os dois destinos são independentes em todos os firmwares.

Para imagem e som, a referência é a arquitetura de player independente do Bube, sem exigir a instalação do Bube ou YouTube Checks. O guia público do Bube ainda descreve som experimental; não é prova de compatibilidade de uma determinada saída no G31. A V4 mantém o leitor nativo e a sua própria sessão de áudio. Nenhum pacote de produção foi publicado.

## Browser real no MGU e preparação de áudio

A referência adicional [MGU Browser](https://github.com/pllanaio/mgu-browser) distribui Chromium x86_64 com bibliotecas privadas e sandbox, interface nativa e backend IPC. A versão descrita no README é experimental: recomenda 2 GiB livres, indica que o som BMW ainda não foi comprovado na versão atual e não garante streams de fornecedores. É uma base de avaliação de runtime, não uma dependência instalada nem uma integração TubeHaus já funcional. Não desligar a sandbox, assumir permissões do compositor ou reutilizar a sessão de outro browser.

A transferência AAC direta foi modificada para escrever incrementalmente um ficheiro temporário privado, evitando acumular a faixa em RAM. O limite de armazenamento por sessão é 64 MiB (em vez de 16 MiB em RAM); aplica-se também à extração do áudio de vídeo. O ficheiro completo continua a ser validado antes do playFile BMW. Isto não substitui uma saída PCM progressiva, que necessita de uma rota nativa de áudio comprovada. A entrada de produção e o catálogo não são alterados.

## Integração Chromium A/V

O novo browser-engine corre um Chromium real com perfil privado, CDP por pipes herdados e sandbox intacta. A página própria recebe um MP4 A/V direto autorizado do relay local, produz I420 e PCM S16_LE 48 kHz estéreo da mesma sessão. browser-session entrega o vídeo ao mecanismo de frames partilhados e o áudio a um porto explícito de saída. O relógio de reprodução é comum. A retirada da imagem pode preservar o áudio autorizado, sem reabrir o browser. Os testes com Chrome real, ficheiro H.264/AAC e transporte HTTPS simulado comprovam descodificação, transferência progressiva, PCM não nulo, frame não negro e encerramento. Os testes não usam o YouTube nem o BMW.

A integração de áudio nativo adicional é native-pcm-port: descobre CarLifeMedia e MediaSinkFront no AudioManager, pede apenas uma ligação livre, confirma a identidade e transmite PCM através de um executável ALSA qualificado fornecido pelo host. Não altera disponibilidade de fontes, não disputa ligações nem modifica os locks SmartX. O dispositivo documentado é plug:smartx:CarLifeMedia_CF_48_STEREO, conforme https://github.com/pllanaio/mgu-browser/blob/main/docs/AUDIO.md. O teste de AudioManager/PCM usa mocks; não prova o funcionamento do dispositivo, do binário ou dos altifalantes BMW. O runtime Chromium, o executável ALSA e as permissões reais de áudio e apresentação ainda têm de ser qualificados na instalação alvo.

O motor de browser integrado suporta nesta fase MP4 A/V muxado fornecido por um adaptador autorizado. Não está integrado no caminho SABR, nem resolve automaticamente todas as fontes adaptativas. A entrada main.js não fornece os contratos reais e a candidata continua excluída da Store. Não confundir o funcionamento do teste integrado com uma versão de instalação.

## Pistas independentes — avanço de 5 de dezembro

adaptive-browser-relay recebe duas pistas diretas autorizadas, mantém os dois relays HTTPS independentes e faz remux progressivo com FFmpeg para MP4 fragmentado. Chromium descodifica a saída; a sessão, o renderer I420 e o PCM são os mesmos da fonte combinada. O transporte é local, limitado a uma leitura da saída e com cancelamento dos dois inputs. Não implementa seek no MP4 fragmentado, ABR dinâmico nem SABR.

A seleção de qualidade continua a preferir a maior variante compatível e respeita a escolha manual. browser-direct-source aceita apenas metadados diretos e usa o resolver existente. Recusas, metadados segmentados ou desconhecidos não provocam tentativa de outro caminho. Os ensaios usam fixtures geradas e transporte simulado, não streams reais de YouTube. Os testes H.264/AAC em pistas distintas e combinadas passaram no run 47552270457; cobertura VP9/AV1 adicionada nesta revisão. Nenhuma ativação de produção ou contrato físico foi presumido.

## Projeção e relógio comum

HUD 800x480: o cartão fica contido na janela superior de projeção documentada pelo Redline (x 120–605, y 100–310), fora da área de velocidade documentada a partir de y 320. O tamanho e a posição continuam ajustáveis dentro destes limites; a geometria real do G31 ainda não foi medida. DKOMBI usa o cartão na zona direita da cena panel, de acordo com a referência Music Assistant. O estado inclui a duração efetiva reportada pelo browser quando disponível; caso contrário usa os metadados. O relógio de ambos os cartões usa a mesma sessão e atualiza em segundos.

A validação combinada usa o cliente original cluster-render fixado à revisão ac2f081406b5b23180cb8913b15a16a115306643 e um socket de serviço simulado. Não substitui os contratos de apresentação, instalação ou arbitragem reais e não implica que o HUD ou DKOMBI físicos tenham mostrado a imagem.

## HUD: tempo de apresentação

Definições > DKOMBI e HUD > HUD · Conteúdo > HUD: tempo de apresentação: Sempre visível (predefinição), 5, 10, 15, 20, 30 ou 60 s. A preferência é persistida no mesmo ficheiro das restantes opções. O prazo monotónico inicia-se com o primeiro relógio válido de cada nova faixa ou repetição deliberada, não durante o carregamento. A mudança para áudio em segundo plano, a pesquisa, o avanço da posição e a recuperação de prioridade não reiniciam o prazo. Uma alteração explícita da duração reavalia a janela; uma notificação BMW pode ocultar o cartão antes de expirar. A imagem estática de alinhamento permanece independente. DKOMBI não é afetado. O teste combinado usa o estado exato de cada frame, com a posição apresentada ao segundo, sem comparar com uma posição posterior.

## Qualificação do pacote real (sem instalação no veículo)

A referência upstream é o componente mgu-browser-engine 0.1.0, Debian Chromium 156.0.8078.79, publicado no release v0.10.0 de pllanaio/mgu-browser. A CI descarrega o artefacto de 181048639 bytes com SHA-256 fixado a 0b6a73c964354214262d01f2d9bec2d0ab253cac8d27de04708912e804ef0874, extrai-o sem privilégios nem hooks e usa o wrapper original. O FFmpeg é o binário do próprio componente tubehaus-player, em vez do FFmpeg genérico do runner, para remux. A fase Node 8 verifica disponibilidade e formatos do runtime. A fase de reprodução usa fixtures e o Chromium real extraído. Não copia o motor para a Store, não executa scripts de ativação, não desativa sandbox nem altera libs do BMW. Um bloqueio de sandbox ou incompatibilidade ABI deve ser registado como falha, não contornado. A execução no runner não equivale a uma instalação validada no veículo.

### Resultado da qualificação

Run 47553790022: o SHA-256 do pacote original confirmou-se; o ELF Chromium usa PT_INTERP absoluto em /var/opt/mgu-browser-engine/versions/0.1.0/engine/lib/ld-linux-x86-64.so.2. A CI recriou o prefixo privado no runner descartável. O Chromium 156.0.8078.79 e o FFmpeg estático 7.1.5 arrancaram com Node 8.16.2 e todos os demuxers, muxer MP4 e protocolos necessários foram confirmados. O ensaio completo do browser parou porque o helper chrome-sandbox não tem a configuração de instalação root:4755; o ensaio deliberadamente não executa código de ativação nem instala binários privilegiados. Este resultado não qualifica a reprodução do Chromium empacotado. A CI normal passa a testar o FFmpeg real da TubeHaus com o Chromium de bancada, independentemente do ensaio do pacote exato. Na instalação MGU é indispensável um runtime qualificado e a sandbox corretamente configurada pelo instalador de confiança, bem como as interfaces físicas autorizadas. Não desativar a sandbox como solução.

O catálogo da Store continua inalterado; main.js ainda não recebe contratos reais de vídeo, cluster e browser. Uma compilação SDK-free ou um pacote extraído em Linux não satisfaz o requisito de entrega final. O SDK de compilação real não está presente nesta branch. Não existe evidência de reprodução real de YouTube/SABR nem teste nos mostradores físicos do G31.

## Diagnóstico físico, candidato de validação

A página Definições > Sobre inclui Diagnóstico MGU (leitura). Código R (renderer: V suporta transporte de vídeo, R apenas renderer, - indisponível), P (dependências player), C (binário Chromium), S (helper sandbox com proprietário/modo esperados), K (cliente cluster-render instalado), A (CarLifeMedia/MediaSinkFront: + anunciado e livre, B ocupado, - ausente, ? leitura indisponível), V (contrato de vídeo fornecido ao host), H (contrato cluster fornecido ao host). + significa presença/contrato, não validação física. Só lê estados e ficheiros, sem ligar áudio, criar overlays ou alterar o sistema. O utilizador pode testar separadamente o som local, teclado, pesquisa e UI. Não recolhe VIN, credenciais, endereços de rede nem publica dados. A fonte de ensaio será separada da fonte estável.

## Ligação cluster-render na entrada normal

A entrada principal passa a ligar ao cliente cluster-render instalado, quando este está disponível e o SDK disponibiliza watch. O contrato serviceProtocol:1 é um pedido de camada estática ao serviço, não um grant OEM simulado. Geometrias 1920x720 panel e 800x480 hud, opção não exclusiva, sem contend, yield ativo, e proteção de orientação/slot existente. A preferência de saída e o temporizador são os mesmos da sessão. O teste usa o protocolo com serviço simulado; a projeção física continua por confirmar. Não foram adicionadas leituras de velocidade, caixa ou travão nesta alteração. A ligação de vídeo OEM e a fonte YouTube/SABR continuam em falta.

A primeira regressão do contrato de serviço detetou uma condição de corrida: os callbacks iniciais das subscrições podiam chegar antes de o objeto watch estar disponível, e snapshot apagava os valores das subscrições ainda em abertura. A correção mantém esses valores, sem os considerar atuais antes da confirmação de disponibilidade. A recuperação da navegação e do estado do serviço pode atualizar os cartões imediatamente. Não muda a geometria, as prioridades nativas ou as permissões de vídeo.

O teste de som local agora também envia o cartão de ensaio (título Teste de som local, relógio real do leitor e capa local tricolor) para os destinos que o utilizador escolheu, sem pedidos à Internet. Não entra no histórico, não altera os destinos selecionados e não inicia vídeo. A apresentação efetiva depende de cluster-render e das condições normais dos mostradores; não se trata de um teste de YouTube. A recuperação do HUD após uma cedência é feita na atualização regular para evitar reentrância.

## Correção do caminho físico de vídeo e cadência

O protocolo mgu-render exige /dev/shm/mgu-video-<name>, conforme kit/renderd/README.md. browser-session usava a pasta do perfil do Chromium por omissão para o frame file; passa a usar a localização normal de video-output (/dev/shm), com shmRoot explícito no host. A pasta de perfil continua privada e separada. A cadência do loop de pacotes passa a apontar para 25 atualizações por segundo, descontando o tempo de IPC e conversão; áudio sem imagem permanece com intervalo de 70 ms. Reutiliza-se o canvas e o buffer I420 em vez de realocar por frame. A medição verifica o avanço da sequência no ficheiro real em /dev/shm e a sua remoção quando a imagem é retirada. Não se trata de confirmação de 25 fps no MGU; a velocidade real depende do hardware. Nenhuma alteração às autorizações de apresentação ou ao catálogo Store.

### Continuidade de vídeo e desempenho
O ensaio 47555813205 validou imagem e som progressivos, mas não atingiu o mínimo de oito frames escritos por segundo de tempo de vídeo; a contagem exata não foi registada antes da asserção. Esta revisão usa Uint8Array.toBase64 quando disponível no Chromium (fallback anterior preservado) e ativa a página local privada do browser com Page.bringToFront, sem qualquer alteração ao foreground BMW. Mantém o mesmo limiar de medição e imprime a contagem mesmo em caso de falha. A sessão de vídeo retida em áudio pode voltar à imagem quando o contrato de apresentação nativo a permite; reutiliza o browser, rota PCM, identificação de faixa e relógio, recriando apenas o ficheiro I420. Um epoch impede o uso de pacotes de uma superfície anterior. Áudio iniciado autonomamente não se transforma em vídeo ao voltar à app. O teste combinado verifica revogação/retoma sem nova resolução ou abertura de áudio. Nada foi publicado na fonte de teste.

### Ensaio com instalação privada equivalente à distribuição
A revisão anterior confirmou os quatro formatos com Chrome 158: 9 frames/1,07 s (H264 muxed), 27/1,13 s (H264 separado), 18/1,08 s (VP9), 16/1,00 s (AV1). A falha do engine MGU 156 continua a ser a instalação incompleta do helper. O workflow do pacote exato passa a reproduzir a configuração oficial do engine_check.sh num runner descartável: árvore privada root-owned, sem escrita pelo utilizador do browser, checksum fixado antes de extração, modo 4755 apenas no helper Chromium original. Não executa hooks do pacote, não substitui bibliotecas globais e não desativa sandbox. O teste mantém o processo browser sem privilégios. Não constitui instalação ou autorização de vídeo no BMW.

## Preparação V4.2 — seleção do runtime instalado
O workflow 47557100522 passou os quatro jobs, incluindo o pacote Chromium MGU 156.0.8078.79 e FFmpeg 7.1.5 reais. H264 separado 25 frames/1,11 s; VP9 20/1,03 s; AV1 17/1,08 s. A versão exata do engine agora tem seletor de instalação no código: usa o prefixo do componente 0.1.0, valida binários e diretórios protegidos contra escrita pelo utilizador da app, e configura o helper de sandbox e a fonte de configuração do próprio componente. Não necessita da aplicação MGU Browser aberta. O host seleciona este runtime quando recebe um contrato browser válido sem caminho explícito. O teste com o pacote exato passa a confirmar o mesmo seletor. Não foram adicionadas leituras de velocidade, caixa ou travão. O SDK consultado não expõe uma interface documentada de autorização OEM para vídeo; o contrato externo de apresentação e a rota PCM física continuam em falta. A entrada principal não os simula. A fonte store-check permanece na 4.0.1: esta revisão ainda não é uma candidata instalável com vídeo real.

## Pré-visualização física DKOMBI
Definições > DKOMBI e HUD > Mostrar reprodução · DKOMBI > DKOMBI: cartão de exemplo. Alterna Mostrar/Ocultar exemplo na própria página, mesmo sem faixa, rede ou destino de reprodução configurado. Usa capa local, título de exemplo e progresso 1:15/3:00, seguindo as opções de conteúdo DKOMBI. Sai automaticamente quando se muda de página, perde foco, esconde ou encerra a app; não altera preferências persistidas nem a sessão multimédia. A imagem de alinhamento HUD mantém-se separada. O serviço de renderização decide se pode apresentar a camada; não é uma confirmação física até ao teste no carro.
