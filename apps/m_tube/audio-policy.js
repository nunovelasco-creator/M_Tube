'use strict';
// Accept only the explicit named BMW lifecycle state. Unknown numeric or ambiguous states deny audio.
function awake(value){try{const v=JSON.parse(value);return v==='FULL_ON_USER_ON'||!!(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===1&&v.powerStateDetailed==='FULL_ON_USER_ON');}catch(e){return false;}}
module.exports={awake:awake};
