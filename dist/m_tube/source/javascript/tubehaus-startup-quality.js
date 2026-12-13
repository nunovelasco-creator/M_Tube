'use strict';
function cap(q){return Number(q)===360?360:Number(q)===480?480:720;}
function select(p,q){p=p||{};const ceiling=p.tubehausMaxQuality&&p.tubehausMaxQuality!=='auto'?Math.min(cap(q),cap(p.tubehausMaxQuality)):cap(q);return p.tubehausStartupQuality&&p.tubehausStartupQuality!=='auto'?Math.min(ceiling,cap(p.tubehausStartupQuality)):ceiling;}
module.exports={select};
