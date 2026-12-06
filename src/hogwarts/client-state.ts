/** Authorization denial clears private data; transport failures may retain a labeled stale view. */
export function snapshotAfterFailure<T>(snapshot:T|null,receivedAt:string,status:number) {
  return status===401||status===403?{snapshot:null,receivedAt:''}:{snapshot,receivedAt};
}
export function initialPreview(search:string){
  const params=new URLSearchParams(search);const requested=params.get('preview')??'';
  return {preview:params.get('mode')!=='live',state:['connected','empty','stale','offline'].includes(requested)?requested:'connected'};
}
