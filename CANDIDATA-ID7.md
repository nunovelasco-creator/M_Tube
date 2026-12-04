# Candidata de desenvolvimento sobre a V3.4.5 original
Base: 219b9965656a20b3b9c8d97f0212b1b6a3007dda. Interface, recursos e comandos mantidos.
O teste de bancada liga a origem QuickJS por segmentos, o Player, o renderizador e a saída de som com o BMW simulado.
A app não lê velocidade, marcha ou outros sinais de condução, e não ativa vídeo sem confirmação da saída nativa.
Sem autorização nativa verificada nem transmissão real do YouTube validada. Esta candidata está excluída do catálogo.

## Referências separadas
- TubeHaus Android: referência para a obtenção e preparação da transmissão. A candidata passa primeiro pelo QuickJS para distinguir metadados segmentados de faixas diretas. A via segmentada continua limitada ao arranque; não é ainda uma migração completa do motor Android.
- Bube 0.1.10: referência apenas para apresentar a imagem. O Bube liga o ficheiro de fotogramas ao mgu-render e desenha-o como camada de vídeo na página do leitor. A TubeHaus já usa o mesmo contrato de fotogramas I420 do mgu-render, com implementação própria. O protocolo de desenho não prova que a saída do iDrive esteja disponível; essa ligação continua por validar.
- Sem alterações ao catálogo, ao layout ou às regras de apresentação do iDrive.
