'use strict';
const policy=require('./playback-policy');
const transient={'audio-network-timeout':'NETWORK_TIMEOUT','audio-transfer-io':'NETWORK_RESET','audio-http-408':'NETWORK_TIMEOUT','audio-http-502':'NETWORK_RESET','audio-http-503':'NETWORK_DISCONNECTED','audio-http-504':'NETWORK_TIMEOUT'};
function delay(reason,attempt,allowed){return policy.recovery(transient[reason],attempt,allowed);}
module.exports={delay};
