'use strict';
// Catalog mapped from official Android SettingsScreen.kt, 2.5.0.
// Screen only exposes rows with implemented behaviour.
const categories=[
 ['google','Conta Google','Google account'],
 ['display','Ecrã e tema','Display & theme'],['language','Idioma e região','Language & region'],
 ['player','Leitor e reprodução','Player & playback'],['quality','Qualidade','Quality'],
 ['music','Música','Music'],['focus','Feeds e concentração','Feeds & focus'],
 ['home','Página inicial e feeds','Home & feeds'],['integrations','Integrações','Integrations'],
 ['sidebar','Botões laterais','Sidebar buttons'],['logs','Logs técnicos','Technical logs'],['clusterMedia','DKOMBI','Cluster'],['hudSettings','HUD','Head-up display'],['wellbeing','Bem-estar','Wellbeing'],['data','Os teus dados','Your data'],['about','Sobre','About']
];

const rows={
  "display": [
    [
      "theme",
      "Tema",
      "Theme",
      [
        "carbon",
        "dark",
        "light"
      ],
      "carbon"
    ],
    [
      "font",
      "Tamanho da letra",
      "Text size",
      [
        "normal",
        "large"
      ],
      "normal"
    ],
    [
      "logo",
      "Logótipo na barra superior",
      "Logo in top bar",
      [
        "on",
        "off"
      ],
      "on"
    ],
    [
      "musicTab",
      "Separador Música",
      "Music tab",
      [
        "on",
        "off"
      ],
      "on"
    ],
    [
      "beside",
      "Conteúdo ao lado do vídeo",
      "Beside video",
      [
        "next",
        "comments"
      ],
      "next",
      "engine"
    ]
  ],
  "language": [
    [
      "language",
      "Idioma",
      "Language",
      [
        "pt-PT",
        "en",
        "es",
        "fr",
        "de",
        "it",
        "nl",
        "pl"
      ],
      "pt-PT"
    ],
    [
      "region",
      "Região dos conteúdos",
      "Region",
      [
        "PT",
        "GB",
        "US",
        "ES",
        "FR",
        "DE",
        "BR"
      ],
      "PT",
      "region"
    ]
  ],
  "player": [
    [
      "autoplay",
      "Reprodução automática",
      "Autoplay",
      [
        "on",
        "off"
      ],
      "on"
    ],
    [
      "resume",
      "Retomar reprodução",
      "Resume playback",
      [
        "on",
        "off"
      ],
      "on"
    ],
    [
      "speed",
      "Velocidade de reprodução",
      "Playback speed",
      [
        "0.5",
        "0.75",
        "1",
        "1.25",
        "1.5",
        "2"
      ],
      "1",
      "engine"
    ],
    [
      "channelSpeed",
      "Memorizar velocidade por canal",
      "Remember channel speed",
      [
        "off",
        "on"
      ],
      "off",
      "engine"
    ],
    [
      "captions",
      "Legendas",
      "Captions",
      [
        "off",
        "on"
      ],
      "off",
      "engine"
    ],
    [
      "captionSize",
      "Tamanho das legendas",
      "Caption size",
      [
        "small",
        "normal",
        "large"
      ],
      "normal",
      "engine"
    ],
    [
      "captionBg",
      "Fundo das legendas",
      "Caption background",
      [
        "on",
        "off"
      ],
      "on",
      "engine"
    ],
    [
      "captionPosition",
      "Posição das legendas",
      "Caption position",
      [
        "bottom",
        "top"
      ],
      "bottom",
      "engine"
    ],
    [
      "buffer",
      "Buffer de reprodução",
      "Playback buffer",
      [
        "auto",
        "10",
        "30",
        "60"
      ],
      "auto",
      "engine"
    ],
    [
      "heatmap",
      "Momentos mais vistos",
      "Most replayed",
      [
        "off",
        "on"
      ],
      "off",
      "provider"
    ],
    [
      "summary",
      "Resumo do vídeo",
      "Video at a glance",
      [
        "off",
        "on"
      ],
      "off",
      "provider"
    ],
    [
      "ambient",
      "Modo ambiente",
      "Ambient mode",
      [
        "off",
        "on"
      ],
      "off",
      "engine"
    ]
  ],
  "quality": [
    [
      "quality",
      "Qualidade de vídeo (auto = máxima)",
      "Video quality (auto = highest)",
      [
        "auto",
        "360",
        "480",
        "720",
        "1080",
        "1440",
        "2160"
      ],
      "auto",
      "videoQuality"
    ],
    [
      "mobileQuality",
      "Qualidade com dados móveis",
      "Mobile data quality",
      [
        "360",
        "480",
        "720",
        "auto"
      ],
      "480",
      "engine"
    ],
    [
      "codec",
      "Codec de vídeo",
      "Video codec",
      [
        "auto",
        "h264",
        "vp9",
        "av1"
      ],
      "h264",
      "engine"
    ],
    [
      "audioQuality",
      "Qualidade de áudio",
      "Audio quality",
      [
        "auto",
        "low",
        "medium",
        "high"
      ],
      "auto",
      "engine"
    ]
  ],
  "music": [
    [
      "audio",
      "Só áudio para música",
      "Audio only for music",
      [
        "off",
        "on"
      ],
      "off"
    ],
    [
      "normalize",
      "Normalização de volume",
      "Loudness matching",
      [
        "off",
        "on"
      ],
      "off",
      "engine"
    ],
    [
      "equalizer",
      "Equalizador e efeitos",
      "Equalizer and effects",
      null,
      null,
      "engine"
    ],
    [
      "lyrics",
      "Letras das músicas",
      "Lyrics",
      [
        "off",
        "on"
      ],
      "off",
      "provider"
    ],
    [
      "lyricsPosition",
      "Posição das letras",
      "Lyrics position",
      [
        "side",
        "below"
      ],
      "side",
      "provider"
    ],
    [
      "clearMusicHistory",
      "Limpar histórico de música",
      "Clear music history",
      null,
      null,
      "library"
    ]
  ],
  "focus": [
    [
      "calm",
      "Modo calmo",
      "Calm mode",
      [
        "off",
        "on"
      ],
      "off"
    ],
    [
      "hideThumbs",
      "Ocultar miniaturas",
      "Hide thumbnails",
      [
        "off",
        "on"
      ],
      "off"
    ],
    [
      "hideComments",
      "Ocultar comentários",
      "Hide comments",
      [
        "off",
        "on"
      ],
      "off",
      "provider"
    ],
    [
      "hideWatched",
      "Ocultar vídeos vistos",
      "Hide watched videos",
      [
        "off",
        "on"
      ],
      "off"
    ],
    [
      "hideShorts",
      "Ocultar separador Shorts",
      "Hide Shorts",
      [
        "off",
        "on"
      ],
      "off"
    ],
    [
      "hideRelated",
      "Ocultar vídeos relacionados",
      "Hide related videos",
      [
        "off",
        "on"
      ],
      "off"
    ],
    [
      "homeOff",
      "Desativar feed inicial",
      "Disable home feed",
      [
        "off",
        "on"
      ],
      "off"
    ],
    [
      "subsFeedOff",
      "Mostrar apenas canais subscritos",
      "Subscriptions channels only",
      [
        "off",
        "on"
      ],
      "off",
      "provider"
    ],
    [
      "dimWatched",
      "Atenuar vídeos vistos",
      "Fade watched videos",
      [
        "off",
        "on"
      ],
      "off",
      "provider"
    ],
    [
      "groupDays",
      "Período dos grupos",
      "Group feed days",
      [
        "7",
        "30"
      ],
      "7",
      "provider"
    ],
    [
      "subsHideAll",
      "Mostrar apenas os meus grupos",
      "Only subscription groups",
      [
        "off",
        "on"
      ],
      "off",
      "provider"
    ],
    [
      "notifications",
      "Notificações de novos vídeos",
      "New upload notifications",
      [
        "off",
        "on"
      ],
      "off",
      "provider"
    ],
    [
      "bellOff",
      "Ocultar sino de notificações",
      "Hide notification bell",
      [
        "off",
        "on"
      ],
      "off",
      "provider"
    ],
    [
      "immersive",
      "Informações sob o vídeo",
      "Information under video",
      null,
      null,
      "engine"
    ]
  ],
  "home": [
    [
      "homeResume",
      "Continuar a ver",
      "Continue watching",
      [
        "on",
        "off"
      ],
      "on"
    ],
    [
      "homeFavorites",
      "Favoritos na página inicial",
      "Home favorites",
      [
        "on",
        "off"
      ],
      "on"
    ],
    [
      "homeLater",
      "Ver mais tarde na página inicial",
      "Home watch later",
      [
        "on",
        "off"
      ],
      "on"
    ],
    [
      "homeRecommendations",
      "Recomendações",
      "Recommendations",
      [
        "on",
        "off"
      ],
      "on"
    ],
    [
      "homeSubscriptions",
      "Novas subscrições",
      "Subscription uploads",
      [
        "on",
        "off"
      ],
      "on"
    ]
  ],
  "integrations": [
    [
      "sponsor",
      "SponsorBlock",
      "SponsorBlock",
      [
        "off",
        "on"
      ],
      "off",
      "provider"
    ],
    [
      "sponsorCategories",
      "Categorias SponsorBlock",
      "SponsorBlock categories",
      null,
      null,
      "provider"
    ],
    [
      "dearrow",
      "DeArrow",
      "DeArrow",
      [
        "off",
        "on"
      ],
      "off",
      "provider"
    ],
    [
      "dearrowThumbs",
      "Miniaturas DeArrow",
      "DeArrow thumbnails",
      [
        "off",
        "on"
      ],
      "off",
      "provider"
    ],
    [
      "dislikes",
      "Return YouTube Dislike",
      "Return YouTube Dislike",
      [
        "off",
        "on"
      ],
      "off",
      "provider"
    ]
  ],
  "wellbeing": [
    [
      "watchTime",
      "Tempo de visualização",
      "Watch time",
      null,
      null,
      "engine"
    ],
    [
      "breakReminder",
      "Lembrete de pausa",
      "Break reminder",
      [
        "off",
        "30",
        "60",
        "90"
      ],
      "off",
      "engine"
    ],
    [
      "bedtime",
      "Lembrete de hora de dormir",
      "Bedtime reminder",
      null,
      null,
      "engine"
    ],
    [
      "dailyReminder",
      "Limite diário",
      "Daily reminder",
      [
        "off",
        "30",
        "60",
        "120"
      ],
      "off",
      "engine"
    ],
    [
      "kids",
      "Modo infantil",
      "Kids mode",
      null,
      null,
      "provider"
    ]
  ],
  "data": [
    [
      "historyOff",
      "Pausar histórico",
      "Pause watch history",
      [
        "off",
        "on"
      ],
      "off"
    ],
    [
      "learnOff",
      "Pausar aprendizagem",
      "Pause learning",
      [
        "off",
        "on"
      ],
      "off",
      "provider"
    ],
    [
      "learned",
      "Interesses e recomendações",
      "Learned interests",
      null,
      null,
      "provider"
    ],
    [
      "import",
      "Importar dados",
      "Import data",
      null,
      null,
      "library"
    ],
    [
      "takeout",
      "Importar Google Takeout",
      "Import Google Takeout",
      null,
      null,
      "library"
    ],
    [
      "manageSubs",
      "Gerir subscrições",
      "Manage subscriptions",
      null,
      null,
      "library"
    ],
    [
      "export",
      "Exportar dados",
      "Export data",
      null,
      null,
      "library"
    ],
    [
      "clearHistory",
      "Limpar histórico",
      "Clear history",
      null,
      null,
      "library"
    ],
    [
      "profiles",
      "Perfis",
      "Profiles",
      null,
      null,
      "library"
    ],
    [
      "server",
      "Servidor M_Tube opcional",
      "Optional M_Tube server",
      null,
      null,
      "provider"
    ]
  ],
  "about": [
    [
      "version",
      "Versão",
      "Version",
      null,
      null,
      "info"
    ],
    [
      "update",
      "Procurar atualizações",
      "Check for updates",
      null,
      null,
      "store"
    ],
    [
      "engineUpdate",
      "Atualizar motor multimédia",
      "Update media engine",
      null,
      null,
      "store"
    ],
    [
      "changelog",
      "Novidades",
      "What's new",
      null,
      null,
      "info"
    ],
    [
      "source",
      "Código-fonte",
      "Source code",
      null,
      null,
      "info"
    ],
    [
      "disclaimer",
      "Informação legal",
      "Disclaimer",
      null,
      null,
      "info"
    ]
  ]
};
rows.quality.unshift(['videoCacheFrames','Cache adaptativa de vídeo','Adaptive video cache',['12','24','36','48'],'24','videoQuality']);
rows.player.push(['fullscreenZoom','Zoom em ecrã inteiro','Fullscreen zoom',['off','on'],'off']);
rows.player.unshift(['streamEngine','Motor de streaming','Streaming engine',require('./stream-engine-mode').modes,'auto']);
rows.player.push(['sabrTransport','Transporte SABR (experimental)','SABR transport (experimental)',['off','on'],'off']);
rows.player.splice(5,0,['fullscreenBarTransparency','Fullscreen: transparência da barra','Fullscreen: bar transparency',Array.from({length:21},(_,i)=>i*5+'%'),'25%']);
rows.player.unshift(['muxedTrial','Fonte MP4 combinada (teste)','Combined MP4 source (test)',['off','on'],'off']);
rows.player.unshift(['pcmProgressive','PCM CarLife (teste experimental)','CarLife PCM (experimental test)',['off','on'],'off']);
rows.player.unshift(['audioTransport','Cliente HTTPS do áudio','Audio HTTPS client',['node','python','ffmpeg'],'node']);
rows.player.unshift(['oapProgressive','Áudio OAP progressivo (experimental)','Progressive OAP audio (experimental)',['off','on'],'off']);
rows.about.splice(1,0,['userManual','Manual de utilização','User guide',null,null,'info'],['audioProbe','Teste de som local','Local sound test',null,null,'audioProbe'],['mguDiagnostics','Diagnóstico MGU (leitura)','MGU diagnostics (read-only)',null,null,'mguDiagnostics']);
rows.display.unshift(['backgroundStyle','Fundo','Background',['m-dashboard','m-carbon','flow','blue-flakes','weave-duo','hexa','midnight','m-redline','aurora','titanium','m-stripes','obsidian'],'m-dashboard']);
const palette=require('./media-palette');
rows.display.find(r=>r[0]==='theme')[3].push('midnight','graphite','motorsport');
rows.display.splice(2,0,['mediaPalette','Paleta de cores','Color palette',null,null,'info']);
rows.display.push(['progressColor','Barra de tempo','Time bar',['M'].concat(palette.keys),'M'],['bufferColor','Barra de buffer','Buffer bar',['M'].concat(palette.keys),'M'],['mediaTextColor','Texto multimédia','Media text',palette.keys,'white']);
const layerSteps=['off','on'], pct=['20%','30%','40%','50%','60%','70%','80%','90%','100%','110%','120%'];
const offsets=Array.from({length:501},(_,i)=>String(i-250));
rows.clusterMedia=[
 ['clusterMediaDestination','Mostrar reprodução em','Show playback on',['off','kombi','hud','both'],'off','clusterMedia'],
 ['kombiCover','DKOMBI: capa','Cluster: artwork',layerSteps,'on','clusterMedia'],
 ['kombiShade','DKOMBI: fundo com a capa','Cluster: shaded artwork',layerSteps,'off','clusterMedia'],
 ['kombiProgress','DKOMBI: título e tempo','Cluster: title and progress',layerSteps,'on','clusterMedia'],
 ['kombiPreview','DKOMBI: cartão de exemplo','Cluster: sample card',null,null,'clusterMedia'],
 ['hudCover','HUD: capa','HUD: artwork',layerSteps,'off','clusterMedia'],
 ['hudShade','HUD: fundo com a capa','HUD: shaded artwork',layerSteps,'off','clusterMedia'],
 ['hudTitle','HUD: nome da música','HUD: track title',layerSteps,'on','clusterMedia'],
 ['hudArtist','HUD: autor','HUD: artist',layerSteps,'on','clusterMedia'],
 ['hudProgress','HUD: barra de progresso e tempo','HUD: progress and time',layerSteps,'on','clusterMedia'],
 ['hudMediaVisibility','HUD: tempo de apresentação','HUD: display duration',['always','5','10','15','20','30','60'],'always','clusterMedia'],
 ['hudAlignment','HUD: imagem de alinhamento','HUD: alignment image',null,null,'clusterMedia'],
 ['hudMediaSize','HUD: tamanho (legado)','HUD: size (legacy)',pct,'60%','clusterMedia'],
 ['hudMediaWidth','HUD: comprimento','HUD: width',['auto'].concat(pct),'auto','clusterMedia'],
 ['hudMediaHeight','HUD: altura','HUD: height',['auto'].concat(pct),'auto','clusterMedia'],
 ['hudMediaText','HUD: tamanho da letra','HUD: text size',['normal','large','extra'],'large','clusterMedia'],
 ['hudMediaX','HUD: posição horizontal','HUD: horizontal position',offsets,'0','clusterMedia'],
 ['hudMediaY','HUD: posição vertical','HUD: vertical position',offsets,'0','clusterMedia'],
 ['hudMediaDiagonal','HUD: deslocamento diagonal','HUD: diagonal movement',null,null,'clusterMedia'],
 ['hudShadeTransparency','HUD: transparência do fundo','HUD: background transparency',Array.from(new Set([...Array.from({length:21},(_,i)=>i*5),52])).sort((a,b)=>a-b).map(n=>n+'%'),'52%','clusterMedia']
];
// Separate artwork shade geometry; existing card dimensions and display grant remain unchanged.
const shadeSizes=Array.from({length:100},(_,i)=>(i+1)+'%');
const shadePositions=Array.from({length:201},(_,i)=>String(i-100));
rows.clusterMedia.push(
 ['kombiShadeTransparency','DKOMBI: transparência da sombra','Cluster: shade transparency',Array.from(new Set([...Array.from({length:21},(_,i)=>i*5),52])).sort((a,b)=>a-b).map(n=>n+'%'),'52%','clusterMedia'],
 ['kombiShadeWidth','DKOMBI: largura da sombra','Cluster: shade width',shadeSizes,'27%','clusterMedia'],
 ['kombiShadeHeight','DKOMBI: altura da sombra','Cluster: shade height',shadeSizes,'41%','clusterMedia'],
 ['kombiShadeX','DKOMBI: posição horizontal','Cluster: shade horizontal',shadePositions,'0','clusterMedia'],
 ['kombiShadeY','DKOMBI: posição vertical','Cluster: shade vertical',shadePositions,'0','clusterMedia'],
 ['kombiShadeDiagonal','DKOMBI: deslocamento diagonal','Cluster: shade diagonal shift',shadePositions,'0','clusterMedia']
);
rows.clusterMedia.push(['kombiShadePositionX','Shade X','Shade X',['auto',...Array.from({length:1921},(_,i)=>String(i))],'1135','clusterMedia'],['kombiShadePositionY','Shade Y','Shade Y',['auto',...Array.from({length:721},(_,i)=>String(i))],'190','clusterMedia'],['kombiShadeSpace','Shade canvas','Shade canvas',['full'],'full','clusterMedia']);
// Exact coordinates saved by the visual editor; legacy offsets remain supported.
rows.clusterMedia.push(['hudPositionX','HUD X','HUD X',['auto',...Array.from({length:801},(_,i)=>String(i))],'auto','clusterMedia'],['hudPositionY','HUD Y','HUD Y',['auto',...Array.from({length:481},(_,i)=>String(i))],'auto','clusterMedia']);
rows.sidebar=[
 ['railHome','Página inicial','Home',['on','off'],'on'],
 ['railSubscriptions','Subscrições','Subscriptions',['on','off'],'on'],
 ['musicTab','Música','Music',['on','off'],'on'],
 ['railLibrary','Biblioteca','Library',['on','off'],'on'],
 ['railFavorites','Favoritos','Favorites',['on','off'],'on'],
 ['railResume','Retomar','Resume',['on','off'],'on'],
 ['railHistory','Histórico','History',['on','off'],'on']
];
// One music switch, shown only in the sidebar editor.
rows.display=rows.display.filter(r=>r[0]!=='musicTab');
rows.logs=[];
rows.google=[['googleStatus','Estado da conta','Account status',null,null,'googleAccount'],['googleSignIn','Iniciar sessão Google','Sign in with Google',null,null,'googleAccount'],['googleSignOut','Terminar sessão / cancelar','Sign out / cancel',null,null,'googleAccount']];
// Consolidate home and feed controls without changing persisted preference keys.
rows.home=rows.home.concat(rows.focus);rows.focus=[];
// Group ordinary playback, TubeHaus controls and experimental diagnostics.
categories.push(['tubehausAdvanced','TubeHaus / SABR','TubeHaus / SABR'],['playbackTests','Testes de reprodução','Playback tests']);
rows.playbackTests=rows.player.filter(r=>['oapProgressive','audioTransport','pcmProgressive','muxedTrial'].includes(r[0]));
rows.player=rows.player.filter(r=>!['oapProgressive','audioTransport','pcmProgressive','muxedTrial','sabrTransport'].includes(r[0]));
rows.tubehausAdvanced=[
 ['sabrPlayerInfo','Player instalado','Installed player',null,null,'info'],
 ['sabrTransport','Transporte SABR (experimental)','SABR transport (experimental)',['off','on'],'off'],
 ['tubehausStartupQuality','Qualidade de arranque','Startup quality',['auto','360','480','720'],'auto'],
 ['tubehausMaxQuality','Qualidade máxima','Maximum quality',['auto','360','480','720','1080','1440','2160'],'auto'],
 ['tubehausCodec','Codec de vídeo','Video codec',['auto','h264','vp9','av1'],'auto'],
 ['tubehausAudioQuality','Qualidade de áudio','Audio quality',['auto','high'],'auto'],
 ['tubehausAdaptive','Qualidade adaptativa','Adaptive quality',['on','off'],'on'],
 ['tubehausPrefetch','Pré-carregamento seguinte','Next track prefetch',['on','off'],'on'],
 ['sabrStartupSeconds','Buffer inicial de áudio','Initial audio buffer',['2','3','4','8'],'4'],
 ['sabrDiskMB','Limite de vídeo em disco','Video disk limit',['256','512','1024','2048'],'512'],
 ['sabrStats','Estatísticas de streaming','Streaming statistics',null,null,'info'],
 ['sabrClearCache','Limpar cache inativa','Clear inactive cache',null,null,'info'],
 ['sabrReset','Repor configurações SABR','Reset SABR settings',null,null,'info']
];
const playbackChildren=['tubehausAdvanced','quality','music','playbackTests'];
const all=Object.keys(rows).reduce((a,k)=>a.concat(rows[k]),[]);
const defaults={tubehausServer:''};all.forEach(r=>{if(r[3])defaults[r[0]]=r[4];});
function find(key){return all.find(r=>r[0]===key);}
function valid(key,v){if(key==='tubehausServer')return v===''||require('./tubehaus-external').validOrigin(v);const r=find(key);return !!(r&&r[3]&&r[3].indexOf(v)>=0);}
function values(input){const p=Object.assign({},defaults);for(const k of Object.keys(defaults))if(input&&valid(k,input[k]))p[k]=input[k];if(input&&input.streamEngine)p.streamEngine=require('./stream-engine-mode').normalize(input.streamEngine);if(input&&input.hudProgress==='off'){if(!valid('hudTitle',input.hudTitle))p.hudTitle='off';if(!valid('hudArtist',input.hudArtist))p.hudArtist='off';}return p;}
function available(key,capabilities){if(key==='tubehausServer')return true;const r=find(key);return !!(r&&(!r[5]||r[5]==='info'||capabilities&&capabilities[r[5]]===true));}
module.exports={categories:categories,playbackChildren:playbackChildren,rows:rows,values:values,valid:valid,find:find,available:available};
