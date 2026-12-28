import {createHash} from 'node:crypto';
import {readdirSync,readFileSync,writeFileSync,statSync} from 'node:fs';
import {join,sep} from 'node:path';

// Only static game resources belong to the update. Never ship native packages inside it.
const rows=['BR1'];
for(const name of readdirSync('dist',{recursive:true}).map(f=>f.split(sep).join('/')).sort()){
 const file=join('dist',name);
 if(!statSync(file).isFile()||!(/^(assets|blocks|sounds)\//.test(name)||/^(index\.html|favicon\.svg|game\.webmanifest|icon-\d+\.png)$/.test(name)))continue;
 if(!/^[a-zA-Z0-9._/-]+$/.test(name)||name.includes('..'))throw Error('Unsupported asset path '+name);
 const data=readFileSync(file);
 rows.push(createHash('sha256').update(data).digest('hex')+' '+data.length+' '+name);
}
writeFileSync('dist/game-update.txt',rows.join('\n')+'\n');
