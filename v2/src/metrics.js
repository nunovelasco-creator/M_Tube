'use strict';
var names=['resolveMs','audioStartMs','firstFrameMs','bufferAudioSeconds','bufferVideoSeconds','audioVideoDeltaMs','transferBytesPerSecond','fps','cpuPercent','rssBytes','temperatureC','cacheBytes','stalls'];
var events=['START','READY','STOP','CANCEL','ERROR','BUFFER_LOW','BUFFER_READY','SEEK','QUALITY_CHANGE','NETWORK_LOST','NETWORK_RESTORED'];
function create(clock){clock=clock||Date.now;var values={},journal=[];
 return {set:function(k,v){if(names.indexOf(k)<0||!Number.isFinite(v))return false;values[k]=v;return true;},
 event:function(k){if(events.indexOf(k)<0)return false;journal.push({at:clock(),event:k});if(journal.length>120)journal.shift();return true;},
 snapshot:function(){return {metrics:Object.assign({},values),events:journal.map(function(e){return Object.assign({},e);})};}};
}
module.exports={create:create};
