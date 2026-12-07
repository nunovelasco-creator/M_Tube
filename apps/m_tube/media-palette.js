'use strict';
// A single shared palette for the main player, HUD and DKOMBI.
const colors={white:'#f3f6fb',ice:'#a6e8ff',blue:'#51b7e7',royal:'#2654a9',red:'#e52b43',amber:'#ffb347',green:'#50d690',violet:'#b48aff',silver:'#bac8d6',cyan:'#34d9d3'};
const names={M:['BMW M','BMW M'],white:['Branco','White'],ice:['Azul gelo','Ice blue'],blue:['Azul claro','Light blue'],royal:['Azul M','M blue'],red:['Vermelho M','M red'],amber:['Âmbar','Amber'],green:['Verde','Green'],violet:['Violeta','Violet'],silver:['Prata','Silver'],cyan:['Turquesa','Cyan']};
const schemes={M:[colors.blue,colors.royal,colors.red]};
const keys=Object.keys(colors);
function hex(key,fallback){return colors[key]||colors[fallback]||colors.white;}
function rgba(s){return [parseInt(s.slice(1,3),16),parseInt(s.slice(3,5),16),parseInt(s.slice(5,7),16),255];}
function gradient(key){return (schemes[key]||[hex(key,'blue'),hex(key,'blue'),hex(key,'blue')]).map(rgba);}
function label(key,pt){return names[key]?names[key][pt?0:1]:key;}
module.exports={colors,keys,hex,rgba,gradient,label};
