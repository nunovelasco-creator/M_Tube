# DKOMBI/HUD — validação do BMW G31 ID7

Estado: **bloqueado para produção**. A candidata 3.5.1 mantém ambos os destinos desativados por defeito. O teste de aprovação abaixo não é um guia para instalar, mudar o firmware ou experimentar slots.

## O que as fontes permitem concluir

- O [README do renderer (revisão ac2f081)](https://github.com/robertnisipeanu/idrive-apps/blob/ac2f081406b5b23180cb8913b15a16a115306643/native/cluster-render/README.md#targets) documenta efeitos do próprio destino, independentemente da área da imagem. Em ID7, quando `panel` é mostrado, o quadrante retira o widget multimédia BMW. Para `hud`, o mecanismo de cedência descrito refere listas e pop-ups, não a orientação de uma rota. Alguns firmwares têm uma alternativa na qual DKOMBI e HUD não podem aparecer em simultâneo. Isto invalida qualquer autorização genérica baseada apenas em resolução, margem geométrica ou camada transparente.
- [Issue #142 do mesmo projeto](https://github.com/robertnisipeanu/idrive-apps/issues/142) regista que uma camada de imagem alterou a posição dos dígitos da velocidade e ocultou informações do cruise control adaptativo no HUD de um X3 ID7 (G01, versão do renderer 0.4.1 a 0.5.0). O ticket foi fechado sem uma validação publicada que demonstre resolução para aquele firmware. É evidência de risco, não uma confirmação de que o mesmo aconteça no G31.
- O [protocolo do serviço (revisão ac2f081)](https://github.com/robertnisipeanu/idrive-apps/blob/ac2f081406b5b23180cb8913b15a16a115306643/native/cluster-render/PROTOCOL.md#service-to-client) confirma eventos de destino e camada; os estados de apresentação não atestam que os indicadores originais permanecem intactos. A TubeHaus pode usar estes eventos para retirar uma camada, nunca como permissão para a apresentar.

## Evidência a recolher

Apenas num banco isolado com o mesmo firmware e configuração de ecrãs, ou num ensaio parado e supervisionado pelo responsável técnico. Não provocar alertas de trânsito/ADAS em circulação. Para funções não reproduzíveis em segurança com o carro parado, exigir uma reprodução controlada em bancada ou evidência documental para exatamente a mesma combinação; sem isso, a linha fica por validar. Não alterar slots, prioridades ou avisos BMW.

| Ensaio | Evidência mínima | Resultado que bloqueia |
| --- | --- | --- |
| Identificação, sem TubeHaus a desenhar | Registar ID7, versão exata MGU e DKOMBI, variante HUD, release/comportamento do renderer e tamanhos que anuncia. Capturar estado original dos dois ecrãs. Não registar VIN ou placas. | Versões desconhecidas, saída não confirmada ou nenhum estado original para controlo. |
| Ativação de DKOMBI e HUD, separados | Comparar OFF → DKOMBI → OFF → HUD → OFF. Usar imagens sincronizadas do quadrante e HUD, e registos de pedido/estado/remoção da camada. Comparar posição, visibilidade e conteúdo das indicações, não apenas a ausência de sobreposição de píxeis. | Perda ou deslocação de velocidade, indicação de assistência/ACC, navegação, avisos ou de elementos originais cuja coexistência seja exigida; qualquer reinício/falha gráfica. |
| Prioridade nativa | Ensaios de referência separados para navegação BMW, pop-up benigno disponível de origem e mensagens/assistência por fixture em bancada. Verificar os mesmos estados com o cartão multimédia. A comparação deve incluir as transições, não apenas o estado final. | Indicação nativa tapada, atrasada ou intermitente; camada retorna automaticamente enquanto existe conteúdo prioritário; fixture em falta. |
| Posição/escala e ambos os ecrãs | Só depois de aprovação individual, testar ambos e a gama de posições/escalas que se quer disponibilizar, por destino. A autorização fica limitada à geometria comprovada; alterações posteriores à configuração ou resolução invalidam-na. | Dependência indevida entre ecrãs, colisão nas posições extremas ou incapacidade de provar a configuração conjunta. |
| Perda de transporte e encerramento | Desativar a opção, mudar de faixa, Desligar/reabrir e simular desconexão do cliente na bancada. Documentar quando sai a imagem e quando volta o estado original. | Camada antiga permanece, é reenviada sem nova autorização, ou a disposição original não regressa após limpeza. |

**Decisão:** sem registo de aprovação por firmware, destino e área, nenhum destino é ativado no ponto de entrada normal. Uma aprovação DKOMBI não aprova HUD nem os dois em conjunto. Manter na candidata a pré-visualização/testes de software, sem a publicar na Store nem usar sinais do veículo como atalho.

## Alternativa: metadados nativos, sem camada gráfica

O [registo técnico do RideTube](https://github.com/JustAnotherPU/ridetube/blob/cad4a9b48996f5770949e2a9d8802cb42cea880a/native/jap-ridetube-d/README.md#playback) descreve título, artista e capa JPEG em metadados M4A (`moov/udta/meta/ilst`) apresentados pelo leitor BMW a partir de `playFile`. A leitura de `currentItemMetadata` em firmwares recentes não é uma API de escrita ou de posicionamento.

O teste `node tests/aac-native-metadata.js`, após o build local, acrescenta esses metadados ao tom AAC gerado já incluído. O validador aceita a imagem como metadados e continua a rejeitar um verdadeiro handler de vídeo e referências externas aos bytes. Uma verificação adicional com FFprobe reconheceu o título, a identificação do artista e a imagem com `attached_pic`. Isto não prova que o G31 apresente qualquer desses campos no DKOMBI ou no HUD: só valida o formato do ficheiro no lado da aplicação.

Esta alternativa poderia alimentar o widget multimédia original sem reservar uma camada, se o G31 mostrar estes metadados. O BMW continua a controlar o destino, o conteúdo visível e a posição. Não serve para oferecer modos independentes de HUD/DKOMBI, fundo sombreado, tamanho ou posicionamento, nem altera o estado de aprovação dos destinos personalizados. A candidata passou a enviar título/artista no próprio ficheiro de áudio por esta via, quando o formato suporta os campos. Em bancada o teste também transporta capa JPEG como metadados; a integração automática de capa ainda não é usada. A apresentação de qualquer destes dados nos destinos reais continua por comprovar.

## Regra de prioridade no HUD

A 3.5.1 só apresenta o cartão se, além da autorização existente para a área, o fornecedor de navegação validado confirmar espaço livre e notificar alterações. Orientação ativa, perda de ligação ou estado desconhecido retiram o HUD sem desligar o cartão DKOMBI. O estado «idle» do renderer não substitui essa confirmação. O teste de software injeta o fornecedor; ainda não há fornecedor confirmado no ponto de entrada do G31.

O [código do Redline](https://github.com/cauliflowermossgrape/idrive7-apps/blob/main/apps/redline/nav.js) distingue navegação BMW, CarPlay e Android Auto: o estado BMW pode ficar inativo enquanto há uma rota projetada. O normalizador da TubeHaus exige estados recentes dos três e não deduz espaço livre a partir de dados em falta. Este teste não confirma disponibilidade do serviço nem autorização de desenho no G31.

## Compatibilidade do cliente do Redline

`node tests/cluster-upstream-wire.js /caminho/cluster_render_client.js` usa o cliente upstream do cluster-render com um transporte simulado. Verifica que a TubeHaus cria a camada como oculta, envia a imagem estática RGBA antes de a tornar visível e remove o HUD quando o BMW reclama prioridade, mantendo a camada do DKOMBI. O teste não liga a um veículo nem substitui a validação do G31.
