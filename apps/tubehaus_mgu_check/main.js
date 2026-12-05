'use strict';
const mgu=require('./kit/mgu'),record=require('./kit/record'),host=require('./native-host');
mgu.run({async start(ctx){
 const cluster=require('./cluster-service-ports').ports(ctx);
 const display=require('./native-display-port').create(ctx);
 const browser=require('./native-browser-ports').create(ctx,display);
 if(cluster||display)host.start(ctx,record,display,cluster,browser);
 else host.start(ctx,record);
}});
