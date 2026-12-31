import test from 'node:test';
import assert from 'node:assert/strict';
import * as groups from '../src/editorialCopy.js';
import {nextEdition} from '../src/editionCycle.js';

function memory(value=null) {
  return {getItem:()=>value,setItem:(_,v)=>{value=v}};
}

function tenDistinct(editions){
  for(const [group,variants] of Object.entries(groups)){
    for(const key of Object.keys(variants[0])){
      const rows=editions.map(e=>e[group][key]);
      assert.ok(rows.flat().every(t=>typeof t==='string' && t.trim().length>0));
      assert.equal(new Set(rows.map(r=>JSON.stringify(r))).size,10,group+'.'+key);
    }
  }
}

test('every editorial placement has ten different versions',()=>{
  for(const variants of Object.values(groups)) assert.equal(variants.length,10);
  const lines=Object.values(groups).flat().flatMap(item=>Object.values(item).flat());
  assert.equal(new Set(lines).size,lines.length,'repeated copy between different placements');
  tenDistinct(Array.from({length:10},(_,i)=>Object.fromEntries(
    Object.entries(groups).map(([group,variants])=>[group,variants[i]]))));
});

test('no repeat in any ten consecutive page loads, even across cycle boundaries',()=>{
  const browser={localStorage:memory()};
  const editions=Array.from({length:45},()=>nextEdition(browser));
  for(let i=0;i+10<=editions.length;i++)tenDistinct(editions.slice(i,i+10));
  for(const edition of editions) assert.equal(groups.manifestos[Number(edition.manifestNumber)-1],edition.manifestos);
});

test('corrupt, unavailable or read-only local storage does not break the page',()=>{
  for(const browser of [
    {localStorage:memory('not json')},
    {localStorage:memory('{"openings":[1,1,1,1,1,1,1,1,1,1]}')},
    {get localStorage(){throw Error('blocked')},sessionStorage:memory()},
    {localStorage:{getItem:()=>null,setItem(){throw Error('full')}},sessionStorage:memory()}
  ])tenDistinct(Array.from({length:10},()=>nextEdition(browser)));
  assert.ok(nextEdition({}).mastheads.motto);
});
