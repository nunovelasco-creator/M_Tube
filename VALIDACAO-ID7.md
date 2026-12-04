# TubeHaus ID7: V3.4.5 Teste (validação em bancada)

- [eDrive / App Kit](https://github.com/cauliflowermossgrape/idrive7-apps/blob/main/apps/edrive/main.js): o App Kit gere geometria, foco e seleção no ecrã nativo.
- [RideTube](https://github.com/JustAnotherPU/ridetube/blob/3aa3667ee1e3d3543cb69e4885b1dc6fd28632b2/native/jap-ridetube-d/ytd.js): uma recusa transitória da ligação de áudio após uma troca pode recuperar com nova tentativa. A TubeHaus só repete uma vez, e não desliga ligações de outras aplicações.
- [BUBE](https://github.com/Drake1804/bube-releases/releases/tag/catalog): o áudio usa FFmpeg e saída ALSA direta; é referência, mas não foi integrado um serviço privilegiado que altere permissões de áudio no MGU.
- [Video Hub](https://github.com/NamelsMissing/mgu-apps/blob/dc748ba3bed76b93ef8c9e47627978606a01fbe4/apps/mgu_video_hub/main.js): separa ficheiro local, origem online e apresentação. O teste de som da TubeHaus passa pelo mesmo adaptador BMW que o streaming. O Video Hub consulta a velocidade para vídeo; esse caminho não foi copiado.

## Compilar e validar em bancada

```sh
python3 kit/tools/build.py --sdk-free tubehaus_mgu_check
for test in tests/*.js; do node "$test" || exit; done
```

A V3.4.5 é um teste da interface. A troca entre janela e ecrã inteiro do vídeo foi ensaiada com um leitor simulado, mas não está disponível nesta instalação da Store.

## Critérios ainda por confirmar

- No BMW, estacionado: ecrã e margens, seleção e clique do iDrive, miniaturas, tom local audível e áudio online.
- Vídeo no ecrã central: falta um caminho nativo que o mantenha sujeito às proteções do MGU sem a TubeHaus ler sinais do veículo.
- Shutdown: evita a pesquisa tardia após fechar e permite reabrir após erro de fecho. Ainda falta uma operação suportada para o MGU terminar só a TubeHaus; não equivale a matar o processo.
