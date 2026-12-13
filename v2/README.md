# M_Tube V2.0 — fundação independente

Desenvolvimento na branch main do repositório M_Tube, exclusivamente em v2/ e no workflow próprio de validação. Não modifica apps/m_tube, os providers existentes, PCM, player existente ou catálogo da Store.

## Estado desta entrega
Alpha de componentes testáveis, não uma aplicação MGU instalável. Não inclui código de motores ou acesso a serviços externos. As interfaces recebem apenas fontes autorizadas de adaptadores externos. Nenhuma seleção alternativa automática depois de recusa de autorização.

- Sessão: contrato de provider injetado, cancelamento e rejeição de resultados obsoletos.
- Buffer: intervalos temporais contíguos; cache LRU em memória com orçamento explícito e pinning.
- Sincronismo: decisão de renderização em função do relógio do áudio.
- Qualidade: política adaptativa sobre variantes já autorizadas, com histerese.
- Pré-carregamento: uma próxima fonte explicitamente autorizada; cancelamento e transferência de propriedade.
- Diagnóstico: métricas agregadas e eventos sem texto livre, URLs, credenciais ou identificadores de vídeo.

## DKOMBI V2
Preferências próprias persistentes, modelo de menu PT e renderer por porta injetada: tamanho individual de título, autor e tempo (px de referência para cartão 520×300), largura e espessura da barra, visibilidade independente de título/autor/barra/tempo, ajuste automático com escala mínima ou reticências, limites de caracteres. A geometria é limitada à área concedida pelo compositor; não altera HUD ou prioridade OEM. Testes usam medição de fonte e porta simuladas. Ainda falta ligar o menu e a porta ao MGU real.

## Visibilidade DKOMBI e HUD
Interruptor geral e interruptores independentes persistentes (geral desligado por defeito, seguindo a V1.7.3). Desligar conserva todos os ajustes individuais. O controlador impede novas apresentações e pede libertação de todas as camadas da M_Tube, incluindo fundo, capa e pré-visualização, mesmo com reprodução ativa. Se a porta não confirmar a libertação, indica release-pending e volta a tentar na atualização seguinte. Não controla instrumentos originais BMW nem a alimentação do HUD. A porta de apresentação/libertação real e o menu físico continuam por integrar; testes usam porta simulada.

## Próximos marcos
1. Portas de reprodução BMW e integração UI com identidade independente m_tube_v2 / m_tube_v2_g.
2. Cache em disco com limite global, recuperação de rede autorizada e testes de transferência real.
3. Relógio OAP/FFmpeg, mudança de qualidade e pré-carregamento de segmentos com testes em bancada.
4. Monitor visual de desempenho, exportação de relatório, validação no BMW estacionado.
5. Empacotamento independente após qualificação; nenhuma publicação automática.

A referência V1.7.3 publicada está no commit 6269279a6d66193dde5194a4ac3a6180f92bec07 de candidate/tubehaus-v13-provider-foundation. Não foi copiada nem incorporada. O código original mantém-se intacto. A main anterior a esta entrega é e555b8efd5b22084c9ce332c9aa8e00b8222613a.

Executar: node v2/tests/core.test.js (Node 8.17.0 ou posterior). Sem dependências runtime.

## Integração experimental Alpha 3
A camada de integração chama-se **M_Tube Playback Engine 2.0**. TubeHaus Engine V13 mantém o nome, versão e código técnico original. A preparação usa o commit V1.7.3 fixado, num checkout descartável; os dois IDs V2 têm preferências e pacotes próprios. Inclui ligação dos parâmetros DKOMBI/HUD ao menu e controlador existentes, cache privada transitória do próximo AAC (8 MiB; 60 segundos), recuperação de falhas de áudio transitórias com limite de três tentativas e sem mudança de provider, e recolha da diferença A/V através do relógio existente. A política adaptativa V2 e a cache global de segmentos de vídeo continuam por integrar; a validação física e a publicação na Store permanecem pendentes. Os artefactos de Actions são candidatos de qualificação, não releases públicas.

Os pacotes de qualificação são verificados quanto à identidade, versão, licenças, presença dos módulos e ausência de credenciais Google. Testar apenas com o BMW estacionado; manter a V1.7.3 instalada. Não existe garantia de compatibilidade física até à validação no veículo.
