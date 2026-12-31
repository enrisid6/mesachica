import React, {useEffect, useState} from 'react';
import {supabase} from './supabase';

const prefix='https://qjwqificdwnoxaudxjda.supabase.co/storage/v1/object/authenticated/portadas/';
export const coverRef=path=>prefix+path;

function useCover(src) {
  const [file,setFile]=useState(null);
  const path=src?.startsWith(prefix)?src.slice(prefix.length):'';
  useEffect(()=>{
    if(!supabase || !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpeg|png|webp|avif)$/.test(path))return;
    let url, active=true;
    supabase.storage.from('portadas').download(path).then(({data,error})=>{
      if(!active||error||!data||!/^image\/(jpeg|png|webp|avif)$/i.test(data.type))return;
      url=URL.createObjectURL(data);
      setFile({path,url});
    }).catch(()=>{});
    return ()=>{active=false;if(url)URL.revokeObjectURL(url)};
  },[path]);
  if(path)return file?.path===path?file.url:'';
  if(!src)return '';
  try{
    const url=new URL(src,location.href);
    return url.protocol==='https:' || url.origin===location.origin?url.href:'';
  }catch{return ''}
}

export function Cover({src,...props}) {
  const url=useCover(src);
  return url?<img {...props} src={url} referrerPolicy="no-referrer"/>:<span>{props.alt||'LMC'}</span>;
}

export function CoverPanel({src,lead=false,children}) {
  const url=useCover(src);
  const Tag=lead?'div':'span';
  const gradient=lead?'linear-gradient(180deg,transparent 45%,rgba(0,0,0,.6)),':'';
  return <Tag className={lead?'lead-image':'story-img'}
    style={{backgroundImage:url?gradient+'url('+JSON.stringify(url)+')':undefined}}>{children}</Tag>;
}
