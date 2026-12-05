# M_Tube — Validação ID7 (V5)

Anteriormente TubeHaus MGU. O identificador interno de instalação permanece `tubehaus_mgu_check` para preservar a compatibilidade das atualizações.

Canal `store-check`, destinado a ensaios com o veículo estacionado. A versão normal no ramo `store` não é substituída.

- Entrada do leitor audiovisual ligada à apresentação nativa do renderer.
- Respeita a visibilidade e a perda de foco do sistema original, sem alterar firmware, prioridade do BMW ou acrescentar sinais de marcha.
- HUD e DKOMBI mantidos conforme V4.0.4.
- Reprodução YouTube real no veículo ainda por confirmar. A visibilidade gráfica não comprova o estado estacionado do veículo.

[Notas da validação V5](VALIDACAO-V5.md)

V5.0.1: substitui Promise.prototype.finally nas duas rotas de seleção de fonte por try/finally assíncrono, compatível com Node 8.16. O teste reproduz a ausência do método e verifica sucesso, erro e cancelamento. Reprodução física ainda por confirmar.

V5.0.2: diagnóstico de rede com fase e estado HTTP/tipo de resposta, sem alterar a seleção de fontes nem aceitar respostas antes recusadas. Não constitui validação de reprodução real.
