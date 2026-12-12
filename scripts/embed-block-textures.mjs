import {readFile, writeFile} from 'node:fs/promises';

const names=['green','purple','yellow','blue','red','outline','outline2'];
const textures=await Promise.all(names.map(async name=>{
 const image=await readFile(new URL(`../public/blocks/block_${name}.png`,import.meta.url));
 if(image.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error(`Некорректный PNG: ${name}`);
 return `--block-${name}:url("data:image/png;base64,${image.toString('base64')}");`;
}));
await writeFile(new URL('../src/blockTextures.css',import.meta.url),`/* Generated from public/blocks by scripts/embed-block-textures.mjs. */\n:root{${textures.join('')}}\n`);
