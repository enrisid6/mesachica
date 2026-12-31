import * as groups from './editorialCopy.js';

const storageKey = 'lmc.editions.v1';

// Each group follows its own shuffled order. Reusing the permutation guarantees
// every rolling window of ten loads contains all ten variants, including across cycles.
function order(size,random) {
  const ids=Array.from({length:size},(_,i)=>i);
  for(let i=size-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [ids[i],ids[j]]=[ids[j],ids[i]];
  }
  return ids;
}

function valid(ids,size) {
  return Array.isArray(ids) && ids.length===size && new Set(ids).size===size
    && ids.every(id=>Number.isInteger(id) && id>=0 && id<size);
}

function advance(previous,random) {
  const edition={}, next={};
  for(const [name,variants] of Object.entries(groups)){
    const ids=valid(previous[name],variants.length)?previous[name]:order(variants.length,random);
    const [current,...rest]=ids;
    edition[name]=variants[current];
    if(name==='manifestos') edition.manifestNumber=String(current+1).padStart(3,'0');
    next[name]=[...rest,current];
  }
  return {edition,next};
}

export function nextEdition(browser,random=Math.random) {
  for(const name of ['localStorage','sessionStorage']){
    try {
      const storage=browser[name];
      const raw=storage.getItem(storageKey);
      let previous;
      try { previous=JSON.parse(raw); } catch { previous=null; }
      const {edition,next}=advance(previous || {},random);
      storage.setItem(storageKey,JSON.stringify(next));
      return edition;
    } catch { /* Try the next store if this one is blocked or full. */ }
  }
  return advance({},random).edition;
}
