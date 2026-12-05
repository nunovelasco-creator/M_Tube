# TubeHaus MGU V4.0 — validação DKOMBI e HUD
Branch: `store-check`. App ID: `tubehaus_mgu_check`, versão técnica 4.0.4 (para a Store distinguir da anterior candidata).
Esta fonte não substitui a versão estável. A Store constrói a app com o SDK doador legítimo local. Dependência cluster-render 0.8.24, além das dependências anteriores; se não estiver disponível nas fontes, adicionar a fonte oficial do componente. Nenhum SDK BMW redistribuído.

Com o carro estacionado, em Definições > DKOMBI e HUD, selecionar DKOMBI e HUD, configurar capa e título/progresso, escolher Sempre visível ou o tempo pretendido. Em Definições > Sobre > Teste de som local, o teste envia os cartões físicos com capa local e relógio do leitor. Também podem ser testadas faixas em modo áudio real. O teste não entra no histórico e não usa a Internet. Não confirmar projeção física sem observação no carro.

O vídeo central e o streaming YouTube/SABR não estão concluídos. A entrada principal ainda não tem um contrato de apresentação nativo para vídeo. A CI do pacote exato Chromium ainda falha na sandbox. Não considerar esta fonte uma versão final nem alterar proteções do sistema.

Novo: Definições > DKOMBI e HUD > DKOMBI: cartão de exemplo. Mostra/Oculta o cartão físico sem som ou Internet, enquanto permaneces na página de configuração. O HUD continua independente.

Novo: coordenadas HUD de -250 a +250 px, tamanhos opcionais 20%/30%, e indicação do deslocamento aplicado quando a área disponível limita o pedido. A área BMW de velocidade mantém-se livre. Diagnóstico PCM reconhece MediaSink_Front e MediaSinkFront. O vídeo central ainda não está ativado.

Novo: corredor lateral direito até y378 (antes y310), para cartões de largura compatível. Experimentar tamanho 60% ou inferior, X +250 e Y +250. A referência geométrica é de G21 ID7; confirmar visualmente no G31 sem sobrepor informação BMW. O vídeo central ainda não está ativado.
