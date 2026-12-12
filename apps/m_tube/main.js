'use strict';
const mgu=require('./kit/mgu'),record=require('./kit/record'),host=require('./native-host');
mgu.run({async start(ctx){
 const cluster=require('./cluster-service-ports').ports(ctx);
 const display=require('./native-display-port').create(ctx);
 let app=null;
 const modes=require('./stream-engine-mode');
 const preferences=()=>app?app.data().prefs:{};
 const selected=()=>modes.route(preferences().streamEngine);
 const resolve=(id,kind,opts)=>modes.resolve(id,kind,opts,preferences());
 const engine=require('./bube-installed-engine').create({root:ctx.dataDir,bubeApi:true,continuous:false,resolve});
 const permitted=()=>!!(app&&selected()==='bube'&&app.data().prefs.pcmProgressive==='on');
 // Explicit experimental selection is not evidence of physical qualification.
 // The existing AudioManager must accept the request for a currently free route.
 const route=require('./carlife-pcm-lease').create({experimental:true,permitted,sig:ctx.signals});
 const candidate=require('./bube-installed-engine').create({root:ctx.dataDir,bubeApi:true,continuous:true,
  binary:'/var/opt/m-tube-player/current/m-tube-ytplay-pcm',
  audioHelper:'/var/opt/m-tube-player/current/m-tube-ytaudio',
  audioRoute:route});
 const progressive=Object.assign({},candidate,{available:()=>permitted()&&candidate.available()});
 app=host.start(ctx,record,display,cluster,null,null,engine,progressive);
}});
