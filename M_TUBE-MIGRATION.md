# Migração de identidade M_Tube

- Repositório renomeado para `nunovelasco-creator/M_Tube`.
- Nova aplicação `m_tube` e componente `m-tube-player`, com executáveis `m-tube-ffmpeg` e `m-tube-qjs`.
- Sem alterações ao código binário, às licenças, às condições de utilização estacionada ou ao motor de aquisição aprovado na candidata.
- As aplicações antigas foram retiradas da árvore de desenvolvimento ativa; permanecem recuperáveis através do histórico Git e dos ramos anteriores. Os dados e pacotes instalados no MGU não foram alterados.
- O ID novo implica nova instalação, sem migração automática de favoritos, histórico ou preferências. Antes de uma publicação futura, validar migração de dados e coexistência/desinstalação do pacote anterior.
- O catálogo mantém `m_tube` excluída. As versões e metadados antigos de verificação não são certificados do novo pacote.
- Validação: manifesto, caminhos de runtime, build SDK-free, testes Node, integração real com fonte autorizada e hardware estacionado. Não publicar com testes pendentes.
