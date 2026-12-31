import {edition} from './edition';
import {SourcesEditor} from './Sources';
import {readSources} from './sources';
import PublicationActions from './PublicationActions';
import {publicationTime,scheduleLabel} from './scheduling';
import {Cover,coverRef} from './Cover';
import {ReportEditor,reportFields} from './Reports';
import React,{useEffect,useState} from 'react';
import {supabase} from './supabase';
import {CommentModeration} from './Comments';
import {articleCategories,themes,categoryOf,themeOf} from './editorial';

function AuthorFields({author={},onUpload}){const [photo,setPhoto]=useState(author.photo_url||''),[uploading,setUploading]=useState(false),[error,setError]=useState('');return <><label>Presentación / biografía<textarea name="bio" rows="5" defaultValue={author.bio}/></label><label>Qué hace / formación<input name="headline" maxLength="200" defaultValue={author.headline} placeholder="Estudiante de Ciencias Políticas · Analista"/></label><label>Temas de interés<input name="interests" maxLength="500" defaultValue={author.interests}/></label><label>Subir foto pública de perfil<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={uploading} onChange={async e=>{const file=e.target.files[0];if(!file)return;setUploading(true);setError('');try{setPhoto(await onUpload(file))}catch(err){setError(err.message)}finally{setUploading(false)}}}/></label>{uploading&&<p role="status">Subiendo foto…</p>}{error&&<p role="alert">{error}</p>}<label>Foto · URL pública<input type="url" name="photo_url" pattern="https?://.*" value={photo} onChange={e=>setPhoto(e.target.value)} placeholder="https://…"/></label><label>LinkedIn<input type="url" name="linkedin_url" pattern="https?://.*" defaultValue={author.linkedin_url}/></label><label>Sitio / portafolio<input type="url" name="website_url" pattern="https?://.*" defaultValue={author.website_url}/></label></>}
export default function Admin({session,onExit,onChange,onLogout}){
 const [report,setReport]=useState(null);
 const [catalogVersion,setCatalogVersion]=useState(0),[member,setMember]=useState(null),[loading,setLoading]=useState(true),[tab,setTab]=useState('Publicaciones'),[rows,setRows]=useState([]),[categories,setCategories]=useState([]),[authors,setAuthors]=useState([]),[team,setTeam]=useState([]),[editing,setEditing]=useState(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[filter,setFilter]=useState(''),[search,setSearch]=useState(''),[image,setImage]=useState(''),[media,setMedia]=useState([]);
 function canLeave(){return !editing||confirm('¿Salir del editor? Los cambios sin guardar se perderán.')}
 const privileged=['admin','editor'].includes(member?.role);
 async function load(){
  const results=await Promise.all([supabase.from('articles').select('*').order('updated_at',{ascending:false}),supabase.from('categories').select('*').order('name'),supabase.from('authors').select('*').order('name'),supabase.from('article_stats').select('article_id,views')]);
  for(const r of results)if(r.error)throw r.error;
  setRows(results[0].data.map(p=>({...p,views:results[3].data.find(s=>s.article_id===p.id)?.views||0})));setCategories(results[1].data);setAuthors(results[2].data);
 }
 async function run(task){setBusy(true);setNotice('');try{await task()}catch(e){setNotice(e.message||'No se pudo completar la operación.')}finally{setBusy(false)}}
 useEffect(()=>{let active=true;setLoading(true);supabase.from('editors').select('*').eq('user_id',session.user.id).maybeSingle().then(async({data,error})=>{if(!active)return;setMember(data);if(error)setNotice(error.message);if(data)try{await load();if(data.role==='admin'){const r=await supabase.from('editors').select('*');if(r.error)throw r.error;setTeam(r.data)}}catch(e){setNotice(e.message)}if(active)setLoading(false)});return()=>{active=false}},[session.user.id]);
 const visibleRows=rows.filter(p=>(!filter||p.status===filter)&&
   (p.title+' '+p.author).toLowerCase().includes(search.toLowerCase()));
 if(filter==='scheduled') visibleRows.sort((a,b)=>Date.parse(a.scheduled_at)-Date.parse(b.scheduled_at));

 useEffect(()=>{
   if(tab!=='Publicaciones'||editing||busy||!rows.some(p=>p.status==='scheduled'))return;
   const timer=setInterval(()=>{
     if(document.visibilityState==='visible' && rows.some(p=>p.status==='scheduled' && Date.parse(p.scheduled_at)<=Date.now())){
       load().catch(()=>setNotice('No pudimos actualizar la agenda. Usá Actualizar para volver a intentar.'));
     }
   },20000);
   return ()=>clearInterval(timer);
 },[rows,tab,editing,busy]);

 async function cancelSchedule(p){
   if(!confirm('¿Cancelar la publicación de «'+p.title+'» y volver a borrador?'))return;
   await run(async()=>{
     const {data,error}=await supabase.from('articles').update({status:'draft',scheduled_at:null})
       .eq('id',p.id).eq('status','scheduled').eq('updated_at',p.updated_at).select('id').maybeSingle();
     if(error)throw error;
     await load();
     if(!data)throw Error('La nota cambió o ya se publicó. Revisá el archivo.');
     setNotice('Programación cancelada. La nota quedó en Borradores.');
   });
 }
 function edit(p={}){setReport({path:p.report_path||null,visible:Boolean(p.report_visible),file:null});setEditing(p);setImage(p.image_url||'');setNotice('')}
 async function save(e){e.preventDefault();const f=new FormData(e.currentTarget),status=e.nativeEvent.submitter?.value||'draft';
  if(busy)return;
  if(editing.status==='scheduled'&&status!=='scheduled'&&!confirm(status==='published'
     ?'¿Publicar ahora en lugar de esperar al horario programado?'
     :'¿Cancelar la programación y guardar los cambios como borrador?'))return;
  await run(async()=>{
  const scheduled_at=status==='scheduled'?publicationTime(f.get('publication_time')):null;
  const payload={title:f.get('title').trim(),deck:f.get('deck').trim(),section:f.get('section'),theme:f.get('theme'),...(privileged?{featured:f.get('featured')==='on'}:{}),topic:f.get('topic').trim(),author_id:f.get('author_id')||null,coauthor_id:f.get('coauthor_id')||null,author:authors.find(a=>a.id===f.get('author_id'))?.name||member.display_name,image_url:image,image_credit:f.get('image_credit').trim(),image_alt:f.get('image_alt').trim(),body:f.get('body').trim(),read_minutes:Number(f.get('read_minutes')),status,scheduled_at,sources:readSources(f)};
  if(payload.coauthor_id&&(!payload.author_id||payload.author_id===payload.coauthor_id))throw Error('Elegí dos autores distintos, o dejá el segundo autor vacío.');
  if(!payload.title||!payload.body)throw Error('Completá título y texto.');
  if(report.file || report.path!== (editing.report_path||null) || report.visible!==Boolean(editing.report_visible)){
    Object.assign(payload,await reportFields(report,session.user.id));
  }
  let q=editing.id?supabase.from('articles').update(payload).eq('id',editing.id).eq('updated_at',editing.updated_at):supabase.from('articles').insert(payload);
  const {data,error}=await q.select().single();if(error)throw Error(error.code==='PGRST116'?'La nota cambió o no tenés permiso. Recargá antes de continuar.':error.message);if(!data)throw Error('La base no confirmó el guardado.');
  setEditing(null);
  setSearch('');setFilter(status==='scheduled'?'scheduled':'');
  const receipt=status==='scheduled'?'Publicación programada para el '+scheduleLabel(data.scheduled_at)+'.':
    status==='published'?'Publicación confirmada.':'Borrador guardado.';
  setNotice(receipt);
  try{await load();await onChange()}catch{setNotice(receipt+' Recargá para actualizar el listado.')}
 })}
 async function upload(file){if(!file)return;await run(async()=>{if(file.size>5242880||!['image/jpeg','image/png','image/webp','image/avif'].includes(file.type))throw Error('Usá JPG, PNG, WebP o AVIF de hasta 5 MB.');const path=`${session.user.id}/${crypto.randomUUID()}.${file.type.split('/')[1]}`;const {error}=await supabase.storage.from('portadas').upload(path,file,{cacheControl:'0'});if(error)throw error;setImage(coverRef(path))})}
 async function uploadAuthorPhoto(file){if(file.size>5242880||!['image/jpeg','image/png','image/webp','image/avif'].includes(file.type))throw Error('Usá JPG, PNG, WebP o AVIF de hasta 5 MB.');const path=`${session.user.id}/${crypto.randomUUID()}.${file.type.split('/')[1]}`;const {error}=await supabase.storage.from('editorial').upload(path,file);if(error)throw error;return supabase.storage.from('editorial').getPublicUrl(path).data.publicUrl}
 async function loadMedia(){
  const files=[];
  for(const bucketId of ['portadas','editorial']){
   const bucket=supabase.storage.from(bucketId);
   let folders=[session.user.id];
   if(privileged){
    const r=await bucket.list('',{limit:1000});if(r.error)throw r.error;
    folders=r.data.filter(x=>!x.id).map(x=>x.name);
   }
   for(const folder of folders){
    const r=await bucket.list(folder,{limit:1000,sortBy:{column:'created_at',order:'desc'}});if(r.error)throw r.error;
    for(const f of r.data.filter(x=>x.id)){
     const path=folder+'/'+f.name;
     files.push({bucketId,path,url:bucketId==='portadas'?coverRef(path):bucket.getPublicUrl(path).data.publicUrl});
    }
   }
  }
  setMedia(files)
 }
 useEffect(()=>{if(tab==='Imágenes'&&member)run(loadMedia)},[tab,member?.user_id]);
 useEffect(()=>{if(!editing)return;const warn=e=>{e.preventDefault();e.returnValue=''};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[editing]);
 async function catalog(e,type){e.preventDefault();const form=e.currentTarget,f=new FormData(form);await run(async()=>{const payload={name:f.get('name').trim(),...(type==='authors'?{...Object.fromEntries(['bio','headline','interests','photo_url','linkedin_url','website_url'].map(key=>[key,String(f.get(key)||'').trim()]))}: {})};const id=f.get('id');const {error}=await(id?supabase.from(type).update(payload).eq('id',id):supabase.from(type).insert(payload));if(error)throw error;await load();await onChange();form.reset();setCatalogVersion(v=>v+1);setNotice('Cambios guardados.')})}
 if(loading)return <main className="studio"><p role="status">Abriendo la redacción…</p></main>;
 if(!member)return <main className="studio"><h1>Acceso restringido</h1><p>Tu cuenta no tiene un rol editorial asignado.</p><p role="alert">{notice}</p><button className="outline" onClick={()=>{if(canLeave())onLogout()}}>Cerrar sesión</button></main>;
 return <main className="studio"><div className="studio-heading"><div><span className="eyebrow red">REDACCIÓN / {member.role==='writer'?'REDACTOR':member.role==='admin'?'ADMINISTRADOR':'EDITOR'}</span><h1>{edition.newsroom.title}<span className="red-dot">.</span></h1><p>{member.display_name} · {edition.newsroom.greeting}</p></div><div className="studio-buttons"><button className="outline" onClick={()=>{if(canLeave())onExit()}}>Ver portada</button><button className="outline" onClick={()=>{if(canLeave())onLogout()}}>Cerrar sesión</button></div></div>
 <div className="admin-stats">{[['En redacción',rows.filter(p=>p.status==='draft').length],['Programadas',rows.filter(p=>p.status==='scheduled').length],['Publicadas',rows.filter(p=>p.status==='published').length],['Categorías',articleCategories.length]].map(([label,n])=><div key={label}><strong>{n}</strong><span>{label}</span></div>)}</div>
 <nav className="admin-tabs">{['Publicaciones','Imágenes',...(privileged?['Categorías','Autores','Comentarios']:[]),...(member.role==='admin'?['Equipo']:[])].map(t=><button key={t} className={tab===t?'active':''} onClick={()=>{if(!canLeave())return;setTab(t);setEditing(null);setNotice('')}}>{t}</button>)}</nav>
 <div className="studio-card">{notice&&<div className="notice" role="status">{notice}</div>}
 {tab==='Publicaciones'&&<><div className="studio-card-head"><h2>{editing?(editing.id?'Editar nota':'Nueva nota'):'Archivo editorial'}</h2><button className="outline" disabled={busy} onClick={()=>{if(editing){if(canLeave())setEditing(null)}else edit()}}>{editing?'Volver al archivo':'+ Escribir una nota'}</button></div>
 {editing?<form className="editor" key={editing.id||'new'} onSubmit={save}><label>Título<input name="title" required maxLength="250" defaultValue={editing.title}/></label><label>Bajada<textarea name="deck" rows="2" defaultValue={editing.deck}/></label><div className="editor-grid"><label>Categoría<select name="section" defaultValue={categoryOf(editing)} required>{articleCategories.map(c=><option key={c}>{c}</option>)}</select></label><label>Autor<select name="author_id" defaultValue={editing.author_id||''}><option value="">{editing.author||member.display_name}</option>{authors.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label><label>Segundo autor (opcional)<select name="coauthor_id" defaultValue={editing.coauthor_id||''}><option value="">Sin segundo autor</option>{authors.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label><label>Temática<select name="theme" defaultValue={themeOf(editing)} required>{themes.map(t=><option key={t}>{t}</option>)}</select></label><label>Tema específico (opcional)<input name="topic" defaultValue={editing.topic}/></label><label>Minutos de lectura<input name="read_minutes" type="number" min="1" max="60" required defaultValue={editing.read_minutes||5}/></label></div><label>Subir portada (privada hasta su publicación)<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={busy} onChange={e=>upload(e.target.files[0])}/></label><label>Referencia de portada o URL externa<input type="url" value={image} onChange={e=>setImage(e.target.value)}/></label>{image&&<Cover className="admin-preview" src={image} alt="Vista previa de portada"/>}<div className="editor-grid"><label>Descripción de imagen<input name="image_alt" defaultValue={editing.image_alt}/></label><label>Crédito fotográfico<input name="image_credit" defaultValue={editing.image_credit}/></label></div>{privileged&&<label className="featured-toggle"><input type="checkbox" name="featured" defaultChecked={editing.featured}/> Destacar en la portada</label>}<label>Texto · separá párrafos con una línea en blanco<textarea name="body" rows="18" required defaultValue={editing.body}/></label><SourcesEditor initial={editing.sources} busy={busy}/><ReportEditor report={report} onChange={setReport} busy={busy}/><PublicationActions article={editing} privileged={privileged} busy={busy}/></form>:<><div className="admin-filters"><input aria-label="Buscar publicaciones" placeholder="Buscar por título o autor" value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Estado" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">Todos los estados</option><option value="draft">Borradores</option><option value="scheduled">Programadas</option><option value="published">Publicadas</option></select><button className="outline" disabled={busy} onClick={()=>run(load)}>Actualizar</button></div><div className="entries">{visibleRows.map(p=><div className="entry" key={p.id}><div><span className="eyebrow">{categoryOf(p)} / {themeOf(p)} / {p.status==='published'?'PUBLICADA':p.status==='scheduled'?'PROGRAMADA':'BORRADOR'}</span><h3>{p.title}</h3><p>{[p.author,authors.find(a=>a.id===p.coauthor_id)?.name].filter(Boolean).join(' y ')} · {new Date(p.updated_at).toLocaleString('es-AR')} · {Number(p.views||0).toLocaleString('es-AR')} visualizaciones</p>
 {p.status==='scheduled'&&<p className="schedule-date"><time dateTime={p.scheduled_at}>{scheduleLabel(p.scheduled_at)}</time></p>}</div>
 {(privileged||(p.created_by===session.user.id&&p.status==='draft'))&&<div className="schedule-controls">
 {privileged&&p.status==='scheduled'&&<button type="button" className="outline" disabled={busy} onClick={()=>cancelSchedule(p)}>Cancelar programación</button>}
 <button type="button" className="outline" disabled={busy} onClick={()=>edit(p)}>{p.status==='scheduled'?'Editar o reprogramar':'Editar'} ↗</button>
 </div>}</div>)}{!visibleRows.length&&<p className="empty">{rows.length?'No hay notas con estos filtros.':'El archivo está listo para la primera nota.'}</p>}</div></> }</>}
 {tab==='Imágenes'&&<><div className="studio-card-head"><h2>Archivo fotográfico</h2><button className="outline" disabled={busy} onClick={()=>run(loadMedia)}>Actualizar</button></div><p>Las portadas nuevas se muestran al publicar la nota. Las fotos de perfil y las imágenes del archivo anterior son públicas. Solo podés eliminar archivos sin uso.</p><div className="media-grid">{media.map(m=><div key={m.bucketId+m.path}><small>{m.bucketId==='portadas'?'Portada':'Archivo público'}</small><Cover src={m.url} alt="Archivo editorial" loading="lazy"/><button className="outline" onClick={()=>run(async()=>{await navigator.clipboard.writeText(m.url);setNotice('Enlace copiado.')})}>{m.bucketId==='portadas'?'Copiar referencia':'Copiar enlace'}</button><button className="outline" disabled={busy} onClick={()=>run(async()=>{if(!confirm('¿Eliminar este archivo?'))return;const {data,error}=await supabase.storage.from(m.bucketId).remove([m.path]);if(error)throw error;if(!data?.length)throw Error('El archivo está en uso o no tenés permiso para eliminarlo.');await loadMedia()})}>Eliminar</button></div>)}</div>{!media.length&&<p className="empty">Subí una portada desde el editor de notas para comenzar.</p>}</>}
 {['Categorías','Autores'].includes(tab)&&<><h2>{tab}</h2>{tab==='Autores'&&<p>Estos datos aparecen en la pestaña pública Autores. Podés subir una foto o pegar el enlace a una imagen pública.</p>}<form className="editor" onSubmit={e=>catalog(e,tab==='Autores'?'authors':'categories')}><label>Nombre<input required name="name"/></label>{tab==='Autores'&&<AuthorFields key={catalogVersion} onUpload={uploadAuthorPhoto}/>}<button className="primary" disabled={busy}>Agregar</button></form>{(tab==='Autores'?authors:categories).map(item=><form className={'editor '+(tab==='Autores'?'author-editor':'catalog-row')} key={item.id} onSubmit={e=>catalog(e,tab==='Autores'?'authors':'categories')}><input type="hidden" name="id" value={item.id}/><input aria-label="Nombre" required name="name" defaultValue={item.name}/>{tab==='Autores'&&<AuthorFields key={item.id+catalogVersion} author={item} onUpload={uploadAuthorPhoto}/>} <button className="outline" disabled={busy}>Guardar</button><button className="outline" type="button" disabled={busy} onClick={()=>run(async()=>{if(!confirm(`¿Eliminar ${item.name}? Las categorías usadas por notas no se pueden eliminar.`))return;const {error}=await supabase.from(tab==='Autores'?'authors':'categories').delete().eq('id',item.id);if(error)throw error;await load()})}>Eliminar</button></form>)}</>}
 {tab==='Comentarios'&&privileged&&<CommentModeration/>}
 {tab==='Equipo'&&<><h2>Equipo editorial</h2><p>Asigná roles a cuentas creadas en Supabase Auth. El UUID identifica la cuenta.</p><form className="editor" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);run(async()=>{const {error}=await supabase.from('editors').insert({user_id:f.get('user_id'),display_name:f.get('display_name'),role:f.get('role')});if(error)throw error;const r=await supabase.from('editors').select('*');if(r.error)throw r.error;setTeam(r.data);setNotice('Integrante agregado.')})}}><label>UUID de usuario<input name="user_id" required pattern="[0-9a-fA-F-]{36}"/></label><label>Nombre<input name="display_name" required/></label><label>Rol<select name="role"><option value="writer">Redactor</option><option value="editor">Editor</option><option value="admin">Administrador</option></select></label><button className="primary" disabled={busy}>Agregar al equipo</button></form>{team.map(m=><div className="entry" key={m.user_id}><div><h3>{m.display_name}</h3><small>{m.user_id}</small></div><select aria-label={`Rol de ${m.display_name}`} value={m.role} disabled={busy||m.user_id===session.user.id} onChange={e=>{const role=e.target.value;run(async()=>{const {error}=await supabase.from('editors').update({role}).eq('user_id',m.user_id);if(error)throw error;setTeam(team.map(t=>t.user_id===m.user_id?{...t,role}:t))})}}><option value="writer">Redactor</option><option value="editor">Editor</option><option value="admin">Administrador</option></select></div>)}</>}
 </div></main>
}
