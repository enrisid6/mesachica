import React, {useRef, useState} from 'react';
import {ArrowUp, ArrowDown, ExternalLink, Plus, Trash2} from 'lucide-react';
import {sourceUrl} from './sources';
import './sources.css';

export function SourcesEditor({initial, busy}) {
  const [rows, setRows] = useState(() => (initial || []).map((item, id) => ({...item, id})));
  const nextId = useRef(rows.length);
  function add() {
    const id = nextId.current++;
    setRows([...rows, {id,title:'',url:''}]);
  }
  function move(index, delta) {
    const updated = rows.slice();
    updated.splice(index + delta, 0, updated.splice(index, 1)[0]);
    setRows(updated);
  }
  function change(id, key, value) {
    setRows(rows.map(row => row.id===id ? {...row,[key]:value} : row));
  }
  return <fieldset className="sources-editor" disabled={busy}>
    <legend>Fuentes consultadas</legend>
    <p>Las referencias aparecerán al final de la nota. Podés citar libros, entrevistas o documentos sin enlace.</p>
    {rows.map(({id,title,url},index) => {
      const number = index + 1;
      const valid = !url.trim() || Boolean(sourceUrl(url));
      return <div className="source-entry" key={id}>
        <div className="source-tools">
          <span className="eyebrow">Fuente {number}</span>
          {rows.length>1 && <>
            <button type="button" disabled={index===0} aria-label={'Subir fuente '+number}
              title="Subir" onClick={()=>move(index,-1)}><ArrowUp size={16}/></button>
            <button type="button" disabled={index===rows.length-1} aria-label={'Bajar fuente '+number}
              title="Bajar" onClick={()=>move(index,1)}><ArrowDown size={16}/></button>
          </>}
          <button type="button" aria-label={'Quitar fuente '+number} title="Quitar fuente"
            onClick={()=>setRows(rows.filter(row=>row.id!==id))}><Trash2 size={15}/> Quitar</button>
        </div>
        <label>Título o referencia
          <textarea rows="2" name="source_title" value={title}
            placeholder="Autor, título, medio o editorial, fecha y página"
            onChange={e=>change(id,'title',e.target.value)}/>
        </label>
        <label>Enlace (opcional)
          <input name="source_url" type="text" inputMode="url" autoCapitalize="none" spellCheck={false}
            placeholder="https://…" value={url} aria-invalid={!valid}
            ref={input=>{if(input)input.setCustomValidity(valid?'':'Ingresá un enlace válido con http:// o https://.');}}
            onChange={e=>change(id,'url',e.target.value)}/>
        </label>
        {!valid && <small role="alert">Revisá la dirección. Usá un enlace que empiece con https:// o http://.</small>}
      </div>;
    })}
    <button type="button" className="outline" onClick={add}><Plus size={15}/>Agregar fuente</button>
  </fieldset>;
}

export function ArticleSources({sources}) {
  if (!Array.isArray(sources)) return null;
  const entries = sources.map(item=>({
    title: String(item?.title || '').trim(), url: sourceUrl(item?.url)
  })).filter(item=>item.title || item.url);
  if (!entries.length) return null;
  return <section className="article-sources" aria-label="Fuentes consultadas">
    <h2>Fuentes consultadas</h2>
    <ol>{entries.map(({title,url},i)=><li key={i}>
      {url ? <a href={url} target="_blank" rel="noopener noreferrer" title="Abrir en otra pestaña">
        {title || url} <ExternalLink size={13} aria-hidden="true"/>
      </a> : title}
      {title && url && <span className="source-domain">{new URL(url).hostname.replace(/^www\./i,'')}</span>}
    </li>)}</ol>
  </section>;
}
