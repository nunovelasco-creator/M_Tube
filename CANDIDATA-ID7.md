# Candidata de desenvolvimento sobre a V3.4.5 original
Base: 219b9965656a20b3b9c8d97f0212b1b6a3007dda. Interface, recursos e comandos mantidos.
O teste de bancada liga a origem QuickJS por segmentos, o Player, o renderizador e a saída de som com o BMW simulado.
A app não lê velocidade, marcha ou outros sinais de condução, e não ativa vídeo sem confirmação da saída nativa.
Sem autorização nativa verificada nem transmissão real do YouTube validada. Esta candidata está excluída do catálogo.

## Referências separadas
- TubeHaus Android: referência para a obtenção e preparação da transmissão. A candidata passa primeiro pelo QuickJS para distinguir metadados segmentados de faixas diretas. A via segmentada continua limitada ao arranque; não é ainda uma migração completa do motor Android.
- Bube 0.1.10: referência apenas para apresentar a imagem. O Bube liga o ficheiro de fotogramas ao mgu-render e desenha-o como camada de vídeo na página do leitor. A TubeHaus já usa o mesmo contrato de fotogramas I420 do mgu-render, com implementação própria. O protocolo de desenho não prova que a saída do iDrive esteja disponível; essa ligação continua por validar.
- Sem alterações ao catálogo, ao layout ou às regras de apresentação do iDrive.

## Diferença confirmada ao comparar a Bube 0.1.10 com a TubeHaus
O pacote Bube declara mgu-render e usa-o diretamente; a App Kit da
TubeHaus tentava primeiro o socket comunitário, que pode pertencer a
outro renderizador quando os dois estão instalados. A candidata passa
a escolher primeiro o mgu-render nas ligações nativas, sem alterar a
seleção de clientes legados ou a configuração explícita. O ensaio
`tests/renderer-socket-preference.js` cobre os dois presentes, fallback
e escolha explícita. Esta correção não dá permissão de vídeo e não muda
o catálogo. O caminho de vídeo continua desativado sem uma saída
nativa validada. Fonte: arquivo oficial da Bube `bube-source-00e3c02`.

## O ponto de entrada ainda não deixa testar no automóvel
`tests/packaged-video-entry.js` arranca o código empacotado e distingue
as duas situações. Na entrada normal, até com mgu-render disponível e
em primeiro plano, não é aberto o leitor: `main.js` não fornece uma
ligação verificada à apresentação de vídeo do ID7. Com essa ligação
explicitamente simulada, o mesmo ponto da aplicação abre o leitor
QuickJS e retira o vídeo ao perder o primeiro plano. Um teste
instalável desta candidata sem a ligação real daria, portanto, o
mesmo resultado negativo antes de tentar ler uma faixa do YouTube.
