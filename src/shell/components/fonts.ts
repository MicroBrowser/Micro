// Keep binary data out of preference snapshots and backups.
export type LocalFont={name:string;bytes:ArrayBuffer};
export function fontStore(owner:string,write?:LocalFont|null){
  return new Promise<LocalFont|undefined>((resolve,reject)=>{
    const request=indexedDB.open("micro-ui-fonts",1);
    request.onupgradeneeded=()=>request.result.createObjectStore("faces");
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result;
      const tx=db.transaction("faces",write===undefined?"readonly":"readwrite");
      const store=tx.objectStore("faces");
      const result=write===undefined?store.get(owner):undefined;
      if(write===null)store.delete(owner);
      else if(write)store.put(write,owner);
      tx.oncomplete=()=>resolve(result?.result);
      tx.onabort=()=>reject(tx.error);
      db.close();
    };
  });
}
export const maxBytes=8*1024*1024;
export async function decodeFont(file:LocalFont,preview=false){
  const {bytes,name}=file;
  if(!(bytes instanceof ArrayBuffer)||bytes.byteLength<12||bytes.byteLength>maxBytes)throw Error();
  const magic=new DataView(bytes);
  const kind=new Map([[0x00010000,"ttf"],[0x4f54544f,"otf"],[0x774f4646,"woff"],[0x774f4632,"woff2"]]).get(magic.getUint32(0));
  if(!kind||!name.toLowerCase().endsWith("."+kind))throw Error();
  if(kind.startsWith("woff")&&(bytes.byteLength<44||magic.getUint32(16)>32*1024*1024))throw Error();
  // Only expose the face after the browser has accepted the font.
  return new FontFace(preview?"MicroPreview":"MicroImported",bytes).load();
}
