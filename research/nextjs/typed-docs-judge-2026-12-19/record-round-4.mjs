// Round-4 decisions made by comparing the changed passages with their saved sources.
import fs from 'node:fs';
import {writeV} from './write-verdict-rounds.mjs';
const slug='r4-patched',base='research/nextjs/typed-docs-judge-2026-12-19/',i=base+slug+'/verdicts/round-4.input/';
const c=JSON.parse(fs.readFileSync(i+'claims.json')).claims;
const positions=[['8ac29bef0f41',238],['cf52cfd5c3a5',119],['285e6d3f4d27',25],['ea65f04bc058',22],['cf52cfd5c3a5',257],['2f3a334d36e7',470],['79648e66b356',306],['848598f4d3d8',208],['d35b575e0f78',816],['d35b575e0f78',816],['3ca9e5fc0045',95],['8ac29bef0f41',238],['8ac29bef0f41',238],['f13b7501daa8',398],['6564fbd2c5af',236],['6564fbd2c5af',236],['75bc1d8025c5',229],['9622994566b3',189],['a45045bebccb',883],['ee8ffec84a94',38],['2afa4435ee71',453],['d8f1168d8da6',133],['ea65f04bc058',55],['258be5ad4bec',604],['c75b90f2cc3d',434],['c75b90f2cc3d',368],['c75b90f2cc3d',1625]];
if(c.length!==positions.length)throw Error('claim count mismatch');
const decisions=c.map((x,n)=>{const [f,l]=positions[n];return [x.id,'entails','cache/'+f+'.txt',l,fs.readFileSync(i+'cache/'+f+'.txt','utf8').split(/\r?\n/)[l-1].trim().split(/\s+/).slice(0,28).join(' '),''];});
console.log(await writeV(slug,decisions,[],4));
