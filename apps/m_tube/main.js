'use strict';
const mgu=require('./kit/mgu'),record=require('./kit/record'),host=require('./native-host');
mgu.run({async start(ctx){
 const cluster=require('./cluster-service-ports').ports(ctx);
 const display=require('./native-display-port').create(ctx);
 const engine=require('./bube-installed-engine').create({root:ctx.dataDir,bubeApi:true,continuous:false});
 host.start(ctx,record,display,cluster,null,null,engine);
}});
