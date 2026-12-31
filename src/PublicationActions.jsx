import React,{useState} from 'react';
import {CalendarClock} from 'lucide-react';
import {argentinaTime,publicationTime,scheduleLabel} from './scheduling';
import './scheduling.css';

export default function PublicationActions({article,privileged,busy}) {
  const scheduled = article.status==='scheduled';
  const live = article.status==='published';
  const [later,setLater]=useState(scheduled);
  const [local,setLocal]=useState(()=>scheduled?argentinaTime(article.scheduled_at):'');
  let preview='', problem='';
  if (later && local) {
    try { preview=scheduleLabel(publicationTime(local)); }
    catch (error) { problem=error.message; }
  }
  return <>
    {privileged && !live && <section className="publication-time" aria-label="Horario de publicación">
      <button type="button" className="schedule-toggle" aria-expanded={later}
        aria-controls="publication-details" disabled={busy} onClick={()=>setLater(!later)}>
        <CalendarClock size={19} aria-hidden="true"/>
        Programar publicación
        <span>{later?'−':'+'}</span>
      </button>
      <div id="publication-details" hidden={!later}>
        <label>Fecha y hora de Argentina
          <input type="datetime-local" name="publication_time" disabled={!later||busy}
            value={local} onChange={e=>setLocal(e.target.value)}
            aria-describedby="schedule-preview" aria-invalid={!!problem}/>
        </label>
        <p id="schedule-preview" aria-live="polite" className={problem?'schedule-error':''}>
          {problem || (preview?'Se publicará el '+preview+'.':'Elegí una fecha y hora futuras. La nota quedará oculta hasta entonces.')}
        </p>
        {scheduled && <p>El horario anterior sigue vigente hasta que guardes los cambios.</p>}
      </div>
    </section>}
    <div className="editor-actions">
      <button className="outline" disabled={busy} value="draft" type="submit">
        {live?'Despublicar y guardar borrador':scheduled?'Cancelar programación y guardar borrador':'Guardar borrador'}
      </button>
      {privileged && <button className="primary" disabled={busy||(later&&!preview)} type="submit" value={later?'scheduled':'published'}>
        {later?(scheduled?'Guardar programación':'Confirmar programación'):live?'Guardar publicación':'Publicar ahora'}
      </button>}
    </div>
  </>;
}
