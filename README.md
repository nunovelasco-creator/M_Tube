# M_Tube V1

Aplicação multimédia independente para BMW MGU ID7, com interface de tema M, pesquisa, gestão de favoritos, fila de reprodução, áudio em segundo plano e integração multimédia DKOMBI/HUD.

**Estado: 1.0.0 — candidata de desenvolvimento.** A versão não está publicada na MGU Store e a reprodução real de áudio e vídeo no veículo continua por validar.

- Aplicação: `m_tube` (`apps/m_tube`).
- Motor próprio: `m-tube-player` (`native/m-tube-player`).
- Aquisição direta partilhada pelo áudio e vídeo, com os componentes FFmpeg, QuickJS e yt-dlp; arquitetura inspirada no Bube, sem dependência da aplicação Bube.
- Compilação de bancada: `python3 kit/tools/build.py --sdk-free m_tube`.
- A compilação SDK-free não é instalável. A validação física deverá ser realizada com o veículo estacionado.

[Arquitetura e requisitos](ARCHITECTURE.md) · [Validação e bloqueios](VALIDATION.md) · [Integração DKOMBI/HUD](VALIDACAO-HARDWARE-DKOMBI-HUD.md) · [Licenças e créditos](NOTICE.md)
