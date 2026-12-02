#!/bin/sh
# Read-only diagnostic: no files written, no services restarted, no credentials read.
printf '\n=== PLATFORM ===\n'
uname -srm
for cmd in node ffmpeg ffprobe python3 python; do
  p=$(command -v "$cmd" 2>/dev/null) || p=
  printf '%s: %s\n' "$cmd" "${p:-not in PATH}"
done
if command -v node >/dev/null 2>&1; then node --version 2>/dev/null || true; fi
if command -v ffmpeg >/dev/null 2>&1; then ffmpeg -version 2>/dev/null | head -n 1; fi
printf '\n=== STORAGE / MEMORY ===\n'
df -h / /var/opt /dev/shm 2>/dev/null || true
grep -E '^(MemTotal|MemAvailable):' /proc/meminfo 2>/dev/null || true
printf '\n=== RENDERER ===\n'
for p in /run/mgu-render/render.sock /run/mgu-renderd/renderd.sock; do
  if [ -S "$p" ]; then printf '%s: available\n' "$p"; else printf '%s: absent\n' "$p"; fi
done
if [ -d /dev/dri ]; then ls /dev/dri; fi
printf '\n=== BMW SDK DONOR ===\n'
for p in /usr/lib/oap-mainapp/preinstalled_apps/x_call*; do
  if [ -e "$p" ]; then printf '%s\n' "$p"; fi
done
printf '\n=== SOME/IP SCHEMA ===\n'
catalog=/etc/oap/someip/someip-interfaces.json
if [ -r "$catalog" ]; then
  printf 'Catalog available\n'
  if command -v node >/dev/null 2>&1; then
    node - "$catalog" <<'NODE'
var fs=require('fs');
var wanted=['powerStateDetailed','statusCarSpeed2','statusGearboxDrive','DataPowerTrain2'];
try {
  var root=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
  var found=Object.create(null);
  function walk(x,depth) {
    if(!x||typeof x!=='object'||depth>35)return;
    Object.keys(x).forEach(function(k){
      if(wanted.indexOf(k)>=0 || (typeof x[k]==='string'&&wanted.indexOf(x[k])>=0)) {
        var name=wanted.indexOf(k)>=0?k:x[k];
        if(!found[name]){
          found[name]=true;
          var v=wanted.indexOf(k)>=0?x[k]:x;
          var keys=v&&typeof v==='object'?Object.keys(v).filter(function(z){return /^[A-Za-z0-9_]{1,80}$/.test(z);}).slice(0,30):[];
          console.log(name+': found; schema keys='+keys.join(','));
        }
      }
      if(x[k]&&typeof x[k]==='object')walk(x[k],depth+1);
    });
  }
  walk(root,0);
  wanted.forEach(function(k){if(!found[k])console.log(k+': not found');});
  // Print only known public enum identifiers and numeric values; no catalog dump.
  function enums(x,depth){
    if(!x||typeof x!=='object'||depth>35)return;
    Object.keys(x).forEach(function(k){
      var v=x[k];
      if(k==='FULL_ON_USER_ON' && typeof v==='number')console.log(k+'='+v);
      if(v==='FULL_ON_USER_ON'){
        Object.keys(x).forEach(function(n){if(/^(value|id|number|enumValue)$/.test(n)&&typeof x[n]==='number')console.log(v+'='+x[n]);});
        if(/^\d+$/.test(k))console.log(v+'='+k);
      }
      if(v&&typeof v==='object')enums(v,depth+1);
    });
  }
  enums(root,0);
} catch(e){console.log('Schema inspection failed: '+e.name);}
NODE
  fi
else
  printf 'Catalog not readable\n'
fi
printf '\n=== END (read only) ===\n'
