const fs=require('fs'),FM=require('../docs/fact.js');
const sh=JSON.parse(fs.readFileSync(process.env.HOME+'/Projects/kaoshi/docs/data/sh.json','utf8')).qs;
const pick=process.argv.slice(2).map(Number);
for(const i of pick){const q=sh[i];const t=q.sents.join('');const r=FM.analyze(t);
 console.log('\n####',i,q.s,q.t,'\n',t.slice(0,300));
 console.log('人/組織:',r.nodes.map(n=>`${n.name}(${n.type[0]}${n.roles.length?':'+n.roles.join('/'):''})→${n.code}`).join(' '));
 for(const e of r.edges) console.log(`  ${e.from} -[${e.kind}${e.money.length?' '+e.money.join('/'):''}]-> ${e.to}  句${e.sis.join(',')}`);
 console.log('  覆蓋',JSON.stringify(r.coverage).slice(0,120));}
