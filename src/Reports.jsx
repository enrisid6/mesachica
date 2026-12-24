import React, {useState} from 'react';
import {Download} from 'lucide-react';
import {supabase} from './supabase';
import './reports.css';

export async function reportFields(report, userId) {
  let path = report.path;
  if (report.file) {
    const file = report.file;
    if (!/\.pdf$/i.test(file.name) || file.size > 10485760 ||
        await file.slice(0, 5).text() !== '%PDF-') {
      throw Error('Seleccioná un PDF válido de hasta 10 MB.');
    }
    path = userId + '/' + crypto.randomUUID() + '.pdf';
    const {error} = await supabase.storage.from('informes').upload(path, file, {
      contentType: 'application/pdf', cacheControl: '0'
    });
    if (error) throw Error('No se pudo subir el informe. Volvé a intentar.');
  }
  return {report_path: path, report_visible: Boolean(path && report.visible)};
}

export function ReportEditor({report, onChange, busy}) {
  const attached = Boolean(report.file || report.path);
  return <fieldset className="report-editor" disabled={busy}>
    <legend>Informe detallado</legend>
    {report.path && !report.file && <ReportDownload path={report.path} />}
    <label>{attached ? 'Reemplazar informe' : 'Adjuntar informe opcional'} · PDF de hasta 10 MB
      <input type="file" accept=".pdf,application/pdf" onChange={event => {
        const file = event.target.files[0];
        event.target.value = '';
        if (file) onChange({...report, file});
      }}/>
    </label>
    {report.file && <strong>{report.file.name}</strong>}
    <label className="featured-toggle">
      <input type="checkbox" checked={report.visible} disabled={!attached}
        onChange={event => onChange({...report, visible: event.target.checked})}/>
      Mostrar la descarga al final de la nota
    </label>
    <small>{report.visible ? 'Los lectores podrán descargarlo cuando la nota esté publicada.' :
      'La descarga queda oculta. Podés habilitarla después sin volver a subir el archivo.'}</small>
    {attached && <button type="button" className="outline"
      onClick={() => onChange({path:null, file:null, visible:false})}>Quitar informe</button>}
  </fieldset>;
}

export function ReportDownload({path}) {
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  async function download() {
    setLoading(true);
    setFailed(false);
    try {
      const {data,error} = await supabase.storage.from('informes').download(path);
      if (error || !data) throw Error();
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'Informe-La-Mesa-Chica.pdf';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }
  return <div className="report-download">
    <button className="primary" type="button" disabled={loading} onClick={download}>
      <Download size={17} aria-hidden="true"/>
      {loading ? 'Descargando…' : 'Descargar informe completo (PDF)'}
    </button>
    {failed && <small role="alert">No se pudo descargar el informe. Actualizá la página y volvé a intentar.</small>}
  </div>;
}
