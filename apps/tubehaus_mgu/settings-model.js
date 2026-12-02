'use strict';
// Categories are from the upstream Android SettingsScreen.kt (TubeHaus 2.5.0).
// Only implemented functions are interactive; unavailable Android-specific features are not fake toggles.
const categories=[
 ['display','Ecrã e tema','Display & theme'],['language','Idioma e região','Language & region'],
 ['player','Leitor e reprodução','Player & playback'],['quality','Qualidade','Quality'],
 ['music','Música','Music'],['focus','Feeds e concentração','Feeds & focus'],
 ['home','Página inicial','Home page'],['integrations','Integrações','Integrations'],
 ['wellbeing','Bem-estar','Wellbeing'],['data','Os teus dados','Your data'],['about','Sobre','About']
];
const rows={
 display:[['font','Tamanho da letra','Text size',['normal','large']],['format','Formato de vídeo','Video format',['fit','fill','stretch']]],
 language:[['language','Idioma','Language']],
 player:[['autoplay','Reprodução automática','Autoplay',['on','off']],['background','Áudio em segundo plano','Background audio',['on','off']]],
 quality:[],
 music:[['audio','Abrir em modo áudio','Open as audio',['off','on']]],
 focus:[['hideThumbs','Ocultar miniaturas','Hide thumbnails',['off','on']]],
 home:[],
 integrations:[],
 wellbeing:[],
 data:[['server','Servidor TubeHaus (opcional)','Optional TubeHaus server']],
 about:[['version','Versão','Version']]
};
const defaults={font:'normal',format:'fit',autoplay:'on',background:'on',audio:'off',hideThumbs:'off'};
function valid(key,v){const r=Object.keys(rows).reduce((a,k)=>a.concat(rows[k]),[]).find(x=>x[0]===key);return !!(r&&r[3]&&r[3].indexOf(v)>=0);}
function values(input){const p=Object.assign({},defaults);for(const k of Object.keys(defaults))if(input&&valid(k,input[k]))p[k]=input[k];return p;}
module.exports={categories:categories,rows:rows,values:values,valid:valid};
