import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readSources,sourceUrl} from '../src/sources.js';

function form(...items) {
  const data = new FormData();
  for(const [title, url] of items) {
    data.append('source_title',title);
    data.append('source_url',url);
  }
  return data;
}

test('Keep ordered print, online and link-only citations',()=>{
  const items = readSources(form(
    ['  Entrevista, 12 de junio  ',''],['',' '],
    ['Informe', 'https://example.org/n?a=1&b=2#p3'],['','www.example.org/info']
  ));
  assert.deepEqual(items,[
    {title:'Entrevista, 12 de junio',url:''},
    {title:'Informe',url:'https://example.org/n?a=1&b=2#p3'},
    {title:'',url:'https://www.example.org/info'}
  ]);
  assert.deepEqual(readSources(form()),[]);
  assert.deepEqual(readSources(form(['  ',''])),[]);
});

test('Only allow safe web links without credentials',()=>{
  for(const url of ['data:text/plain,hello','javascript:void(0)','//example.org','https://name@example.org','not a link','https://']) {
    assert.equal(sourceUrl(url),'');
    assert.throws(()=>readSources(form(['Informe',url])),/fuente 1/);
  }
});
