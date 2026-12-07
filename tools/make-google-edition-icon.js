'use strict';
// M_Tube's own M-inspired identity, plus a separate G-edition badge.
// The badge is not an official Google logo and does not imply endorsement.
const fs=require('fs'),{Canvas}=require('../kit/runtime/canvas');
const c=new Canvas(140,140);
c.roundRect(2,2,136,136,22,'#111720');
c.strokeRoundRect(4,4,132,132,20,3,'#4b586a');
['#51b7e7','#2654a9','#e52b43'].forEach((col,i)=>c.convex([[15+i*19,67],[30+i*19,67],[49+i*19,29],[34+i*19,29]],col));
c.text('M_Tube',70,101,21,'#ffffff',{font:'bold',align:'center'});
c.roundRect(91,8,40,40,10,'#f3f6fb');
c.text('G',111,37,29,'#4285f4',{font:'bold',align:'center'});
['#4285f4','#ea4335','#fbbc05','#34a853'].forEach((col,i)=>c.fillRect(96+i*8,42,7,3,col));
fs.writeFileSync(process.argv[2],c.png(9));
