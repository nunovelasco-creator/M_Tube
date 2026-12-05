# TubeHaus MGU V4.0 — fonte de validação
Branch: `store-v4-validation`. App ID: `tubehaus_mgu_check`.
Esta fonte expõe apenas a candidata de validação, não a versão estável (`tubehaus_mgu`). O pacote de instalação tem de ser construído pela Store com o SDK doador legítimo (`build.sdk: oap-sdk`). Nenhum SDK BMW é incluído e a CI SDK-free não é um pacote para instalar.

**Não é a versão final nem um leitor de vídeo físico ativado.** A entrada ainda não fornece contratos OEM de vídeo/cluster. Testar com o veículo estacionado: arranque, alinhamento da UI, toque, iDrive, teclado/pesquisa, miniaturas, Definições > Sobre > Diagnóstico MGU (leitura), e Teste de som local. O diagnóstico é read-only, sem alterações de configuração. Enviar uma fotografia do código R/P/C/S/K/A/V/H e do resultado do som. Ver V4-INTEGRACAO.md para legenda. Não instalar se a Store não conseguir compilar com o SDK real; não substituir o firmware nem remover proteções.
