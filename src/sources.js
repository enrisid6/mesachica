export function sourceUrl(value) {
  const raw = String(value || '').trim();
  if (!raw || /[\s\\\u0000-\u001f\u007f]/.test(raw)) return '';
  const address = /^www\./i.test(raw) ? 'https://' + raw : raw;
  if (!/^https?:\/\/[^/?#@]+(?:[/?#]|$)/i.test(address)) return '';
  try {
    const url = new URL(address);
    if (!url.hostname || url.username || url.password) return '';
    return url.href;
  } catch {
    return '';
  }
}

export function readSources(form) {
  const titles = form.getAll('source_title');
  const links = form.getAll('source_url');
  return titles.flatMap((text, index) => {
    const title = text.trim();
    const raw = (links[index] || '').trim();
    if (!title && !raw) return [];
    const url = sourceUrl(raw);
    if (raw && !url) throw Error('Revisá el enlace de la fuente ' + (index + 1) + '. Usá una dirección http:// o https:// válida.');
    return [{title, url}];
  });
}
