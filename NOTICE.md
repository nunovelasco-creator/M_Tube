# Créditos e licenças

O M_Tube utiliza componentes de terceiros e preserva os avisos de licença e atribuição aplicáveis.

- BMW MGU App Kit: [idrive7-apps](https://github.com/cauliflowermossgrape/idrive7-apps); ver `LICENSE-AppKit` e avisos nos ficheiros do kit.
- FFmpeg, dav1d, QuickJS e yt-dlp: ver `native/m-tube-player/LICENSES.txt` e `native/m-tube-player/BUILD-SOURCES.txt` para licenças e fontes correspondentes.
- Referências técnicas (não implicam dependência de aplicações instaladas): [Bube](https://github.com/Drake1804/bube-releases), [RideTube](https://github.com/JustAnotherPU/ridetube), [MGU Browser](https://github.com/pllanaio/mgu-browser), [cluster-render](https://github.com/robertnisipeanu/idrive-apps/tree/ac2f081406b5b23180cb8913b15a16a115306643/native/cluster-render), [Music Assistant](https://github.com/aurelmarius/bmw-test-apps), Redline no App Kit.

## Licença do projeto e proveniência

O código original do M_Tube, na medida em que os seus titulares podem conceder esta licença, é disponibilizado sob `GPL-3.0-or-later` (GNU GPL versão 3 ou, à escolha do destinatário, qualquer versão posterior). O texto integral da GPL versão 3 encontra-se em `LICENSE`. Os componentes de terceiros mantêm as suas licenças e avisos próprios, incluindo qualquer indicação `GPL-3.0-only`; não são relicenciados por este aviso. O conjunto distribuído respeita os termos aplicáveis aos seus componentes.

O descodificador nativo e funções de seleção/aquisição derivam do Bube ytplay, revisão `00e3c02`. O arquivo original é [bube-source-00e3c02.tar.gz](https://github.com/Drake1804/bube-releases/releases/download/catalog/bube-source-00e3c02.tar.gz), SHA-256 `feec375d27f8bba7e21ff99594a5ab0ea6f5023c6baceb08f04278636fb16f5a`. Preservam-se a cópia e licença originais em `third_party/bube-review`, os avisos `native/m-tube-player/BUBE-SOURCES.txt` e os ficheiros de fontes correspondentes à versão distribuída. As alterações do M_Tube incluem integração do processo com a aplicação, seleção H.264/AAC e adaptação do caminho de aquisição rápida, mantendo a proveniência no histórico Git. O Player 0.1.8 reempacota os mesmos binários de 0.1.7; não é uma nova compilação nativa. O arquivo de fontes correspondente mantém os mesmos bytes.
