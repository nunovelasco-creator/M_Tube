'use strict';
function createPlaybackController(ports, options) {
  'use strict';
  var now=options.now, maxAge=options.maxAgeMs || 1000, interval=options.intervalMs || 100;
  var observation=null, generation=0, active=false, timer=null, disposed=false;
  function allowed(){
    var age=observation?now()-observation.at:Infinity;
    return !disposed && observation && age>=0 && age<=maxAge &&
      observation.gear==='P' && typeof observation.speedKmh==='number' &&
      isFinite(observation.speedKmh) && observation.speedKmh===0 &&
      observation.foreground===true && observation.awake===true;
  }
  function stop(){
    generation++;
    active=false;
    if(timer!==null){ports.clearInterval(timer);timer=null;}
    try {ports.blank();} finally {ports.stop();}
  }
  function observe(s){
    observation=s?{gear:s.gear,speedKmh:s.speedKmh,foreground:s.foreground,awake:s.awake,at:now()}:null;
    if(!allowed()&&active)stop();
  }
  function start(media){
    if(!allowed()){stop();return Promise.reject(new Error('Fresh parked and foreground state required'));}
    stop();
    active=true;
    var token=generation;
    timer=ports.setInterval(function(){if(!allowed())stop();},interval);
    return Promise.resolve().then(function(){
      if(token!==generation||!allowed())throw new Error('Session no longer permitted');
      // Adapter must enforce cancellation and never present a frame unless mayPresent() is true.
      return ports.start(media,function(){return token===generation&&active&&allowed();});
    }).then(function(){
      if(token!==generation||!allowed())throw new Error('Session invalidated');
    }).catch(function(err){if(token===generation)stop();throw err;});
  }
  function dispose(){disposed=true;observation=null;stop();}
  return {observe:observe,start:start,stop:stop,dispose:dispose,allowed:function(){return !!allowed();}};
}
module.exports={createPlaybackController:createPlaybackController};
