# M_Tube V1 — arquitetura e requisitos

## Componentes

A interface existente é preservada: tema M/carbono, pesquisa, miniaturas, favoritos, listas, mini-player, seleção de qualidade, autoplay, comandos do volante, touch/iDrive e encerramento. `session.js` mantém uma sessão comum, fila, faixa, posição e estado. O cartão multimédia acompanha a mesma sessão; a mudança de faixa não deve reutilizar dados da anterior.

`player-source.js` centraliza aquisição direta por meio de `resolver.js`, tanto para áudio como para vídeo. A referência de arquitetura é o [Bube](https://github.com/Drake1804/bube-releases), que separa aquisição e reprodução; nenhum código ou binário do Bube foi importado nesta alteração. As respostas HTTP 403 e autenticação exigida são apresentadas como recusas, sem alterar identidades nem procurar outro percurso perante a recusa. O protótipo SABR permanece apenas para regressão de software; não é a rota inicial. O áudio conserva o fallback de formato compatível apenas quando aplicável.

O percurso nativo usa FFmpeg e fotogramas I420 para o renderer, com buffers limitados, cancelamento e relógio do áudio. O caminho browser experimental qualificado em bancada utiliza Chromium e PCM; a integração física autorizada do browser e PCM ainda não está comprovada. A resolução da fonte Auto e a resolução real do painel são distintas; não se promete 4K no MGU.

A integração com `cluster-render` 0.8.24 mantém pedidos por destino, prioridade das indicações BMW, navegação e encerramento das camadas. O HUD deve ceder a navegação BMW, CarPlay e Android Auto; estado desconhecido não permite apresentar a camada. Geometria e coexistência com instrumentos são verificadas separadamente no hardware. O adaptador central RHMI/renderer controla visibilidade e foco, mas isso não confirma o estado estacionado.

## Instalação

O identificador `m_tube` e componente `m-tube-player` são independentes. A instalação é nova e os dados de outras aplicações não são migrados automaticamente. O catálogo exclui `m_tube` até validação real. Não substituir nem remover componentes do veículo por pressuposto. O novo número de versão não certifica o funcionamento do streaming.
