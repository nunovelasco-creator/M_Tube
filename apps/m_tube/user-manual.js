'use strict';
// A local, paged guide. No network request or external viewer.
const pt=[
 ['Primeiros passos','Abre o M_Tube na MGU Store e usa Pesquisar para encontrar um vídeo.','Seleciona o título para ver o vídeo ou o botão com nota musical para ouvir só áudio.','Usa o iDrive, o toque ou os comandos multimédia do volante.','Vê vídeos e ajusta o HUD apenas com o veículo estacionado.'],
 ['Ecrã inteiro e zoom','Toca no vídeo ou pressiona o iDrive para alternar entre janela e ecrã inteiro.','Em ecrã inteiro, empurra o iDrive para cima para preencher o ecrã.','Empurra para baixo para regressar à proporção original.','A escolha do zoom fica guardada.'],
 ['Fila e reprodução automática','Ao iniciar nos resultados da pesquisa, a fila mantém a ordem desses resultados.','Em Favoritos, a fila contém apenas os favoritos; nas outras listas usa a lista selecionada.','Anterior e Seguinte aparecem na janela; os comandos do volante também mudam de faixa.','A próxima faixa pode ser preparada antecipadamente quando a ligação e o áudio o permitem.'],
 ['Biblioteca e históricos','Coração: adiciona ou retira um item dos Favoritos.','Gosto: guarda ou retira um item da Biblioteca local do M_Tube.','Música: histórico das faixas iniciadas apenas em áudio. Retomar: histórico de vídeos.','Os itens antigos sem indicação do tipo permanecem em Retomar.'],
 ['DKOMBI e HUD','Em Definições > DKOMBI e HUD, escolhe o destino e os elementos do cartão.','No HUD, abre o Editor visual de posição; arrasta o cartão e ajusta com + Zoom e - Zoom.','Escolhe duração de apresentação, tamanho, capa, fundo, título, autor e tempo.','A interface respeita as zonas e prioridades dos instrumentos BMW.'],
 ['Áudio e diagnóstico','Em Definições > Leitor e reprodução, escolhe o cliente de áudio disponível.','Bube FFmpeg / OAP usa a saída de áudio BMW. A qualidade pode ser ajustada no leitor.','Em Logs técnicos, consulta os eventos; Sobre inclui a versão e o teste de som local.','O botão de encerramento termina a sessão e liberta os recursos de reprodução.']
];
const en=[
 ['Getting started','Open M_Tube in the MGU Store and use Search to find a video.','Select the title to play video or the music-note button for audio only.','Use iDrive, touch or steering-wheel media controls.','Watch video and adjust HUD only while parked.'],
 ['Fullscreen and zoom','Tap the picture or press iDrive to switch between window and fullscreen.','In fullscreen, push iDrive up to fill the screen.','Push down to restore the original aspect ratio.','Your zoom choice is remembered.'],
 ['Queue and autoplay','Playback started from search follows the order of those search results.','Favorites use only favorites; other collections use their selected list.','Previous and Next are in window mode; steering-wheel controls also skip tracks.','The next track may be prepared in advance when the connection and audio allow.'],
 ['Library and history','Heart: add or remove a favorite.','Like: add or remove an item from the local M_Tube library.','Music: audio-only history. Resume: video playback history.','Legacy entries of unknown type remain in Resume.'],
 ['Cluster and HUD','In Settings > Cluster and HUD, choose the destination and card elements.','Open the visual HUD position editor; drag the card and use + Zoom and - Zoom.','Select display time, size, cover, background, title, artist and progress.','The interface respects BMW instrument areas and priority.'],
 ['Audio and diagnostics','In Settings > Playback, choose an available audio client.','Bube FFmpeg / OAP uses the BMW audio output. Playback quality is adjustable.','Technical logs show events; About includes the version and local sound test.','Shutdown ends the session and releases playback resources.']
];
module.exports={pt,en};
