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
