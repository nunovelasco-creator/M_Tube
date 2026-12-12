'use strict';
// MGU launcher icon only. Internal UI branding is untouched.
const fs=require('fs'),{Canvas}=require('../kit/runtime/canvas');
const c=new Canvas(140,140),g=process.argv[3]==='google';
c.roundRect(2,2,136,136,24,'#303844');c.roundRect(5,5,130,130,21,'#101722');
for(let i=0;i<3;i++){const x=17+i*15;c.convex([[x,94],[x+11,94],[x+39,43],[x+28,43]],['#58c5f5','#285acb','#ed344c'][i]);}
c.convex([[68,35],[121,69],[68,103]],'#f3f5f8');c.convex([[76,49],[107,69],[76,89]],'#111923');
if(g){c.roundRect(98,7,34,34,9,'#f3f5f8');c.text('G',115,33,25,'#2864c7',{font:'bold',align:'center'});['#4285f4','#ea4335','#fbbc05','#34a853'].forEach((col,i)=>c.fillRect(103+i*6,36,5,2,col));}
fs.writeFileSync(process.argv[2],c.png(9));
