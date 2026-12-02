'use strict';
// ES2017 / Node 8 compatible; pure geometry, no renderer or vehicle access.
function valid(n) { return typeof n === 'number' && isFinite(n); }
function layout(view, video, mode) {
  if (!view || !video || ![view.x,view.y,view.width,view.height,video.width,video.height].every(valid) ||
      view.width <= 0 || view.height <= 0 || video.width <= 0 || video.height <= 0) {
    throw new RangeError('Invalid viewport or video dimensions');
  }
  if (['fit','fill','stretch'].indexOf(mode) < 0) throw new RangeError('Unknown display mode');
  var source = {x:0,y:0,width:video.width,height:video.height};
  var destination = {x:view.x,y:view.y,width:view.width,height:view.height};
  if (mode === 'fit') {
    var s = Math.min(view.width/video.width, view.height/video.height);
    destination.width = video.width*s; destination.height = video.height*s;
    destination.x += (view.width-destination.width)/2;
    destination.y += (view.height-destination.height)/2;
  } else if (mode === 'fill') {
    var z = Math.max(view.width/video.width, view.height/video.height);
    source.width = Math.min(video.width,view.width/z);
    source.height = Math.min(video.height,view.height/z);
    source.x = (video.width-source.width)/2;
    source.y = (video.height-source.height)/2;
  }
  return {source:source,destination:destination};
}
module.exports = {layout:layout};
