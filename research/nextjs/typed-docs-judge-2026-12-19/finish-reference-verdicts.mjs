// Manually selected source passages, not a grounding classifier.
import fs from 'node:fs';
import {writeV} from './write-verdict.mjs';
const base='research/nextjs/typed-docs-judge-2026-12-19/';
async function record(slug,rows){const i=base+slug+'/verdicts/round-3.input/';console.log(await writeV(slug,rows.map(([f,l,v='entails',n=''],j)=>['S'+(j+1),v,'cache/'+f+'.txt',l,fs.readFileSync(i+'cache/'+f+'.txt','utf8').split(/\r?\n/)[l-1].trim().split(/\s+/).slice(0,28).join(' '),n])));}
await record('best-practices',[
['710e8089a449',556],['f66d8e2f74a8',624],['49b794a1499d',101],['49b794a1499d',84],['49b794a1499d',594],['4eb4f952942d',764],['8ac29bef0f41',244,'overstates','XB-8 says always but skipped prefetch without loading applies to the default without Partial Prefetching. Add that condition.'],['8ac29bef0f41',389],['12112cfd7b4d',306],['8e0149e0c35d',315],['9fbcd807163b',380],['848598f4d3d8',280],['848598f4d3d8',500],['85b839bb489a',250],['2f3a334d36e7',542],['2f3a334d36e7',444],['c1c2fcf7b227',281],['909e85d8674f',507],['dfffbdcbf57a',353],['2afa4435ee71',419],['a45045bebccb',883],['677965898532',142],['d8f1168d8da6',218],['cf52cfd5c3a5',249],['c75b90f2cc3d',434],['c75b90f2cc3d',1766],['07d92a3de665',312],['258be5ad4bec',881],['1504be510b54',849],['8123d1e84f21',107],['258be5ad4bec',102],['3ca9e5fc0045',95]
]);
await record('learning-path',[
['c1c2fcf7b227',271],['804c423b8258',145],['804c423b8258',149],['2d9f1d7b6bb0',151],['9452f4a7e7da',753],['d35b575e0f78',191],['804c423b8258',149],['2f3a334d36e7',191],['e0d39af8e482',143],['804c423b8258',147],['2d9f1d7b6bb0',321],['804c423b8258',203],['804c423b8258',205],['e0d39af8e482',287],['e0d39af8e482',289],['e0d39af8e482',351],['804c423b8258',301]
]);
