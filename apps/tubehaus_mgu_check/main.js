'use strict';
const mgu=require('./kit/mgu'),record=require('./kit/record'),host=require('./native-host');
mgu.run({async start(ctx){const cluster=require('./cluster-service-ports').ports(ctx);if(cluster)host.start(ctx,record,null,cluster);else host.start(ctx,record);}});
