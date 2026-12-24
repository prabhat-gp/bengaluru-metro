import fs from 'fs';
const X=(lon,z)=>(lon+180)/360*2**z,Y=(lat,z)=>{const r=lat*Math.PI/180;return(1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*2**z};
const lon=x=>77.5929+x/108480,lat=z=>12.9757-z/110640;
const sets={city:[14,-14500,-13500,18500,19500]};
const q=[],meta={};for(const[n,[z,x0,z0,x1,z1]]of Object.entries(sets)){const a=X(lon(x0),z),b=X(lon(x1),z),c=Y(lat(z0),z),d=Y(lat(z1),z);meta[n]={z,a,b,c,d,w:[x0,z0,x1,z1]};for(let x=Math.floor(a);x<=b;x++)for(let y=Math.floor(c);y<=d;y++)q.push([z,x,y])}
fs.writeFileSync('meta.json',JSON.stringify(meta));console.log('tiles',q.length);let bad=0;const t0=Date.now();
await Promise.all(Array.from({length:6},async()=>{while(q.length&&Date.now()-t0<80000){const[z,x,y]=q.pop(),f=`${z}_${x}_${y}.jpg`;if(fs.existsSync(f))continue;try{const r=await fetch(`https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg`,{signal:AbortSignal.timeout(12000)});if(!r.ok)throw r.status;fs.writeFileSync(f,Buffer.from(await r.arrayBuffer()))}catch(e){bad++;if(bad<3)console.log(e)}}}));console.log('bad',bad,'left',q.length,(Date.now()-t0)/1e3+'s');if(bad||q.length){console.log('Not complete: run it again, it goes on from here');process.exitCode=1}
