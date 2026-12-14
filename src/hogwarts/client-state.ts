/** Authorization denial clears private data; transport failures may retain a labeled stale view. */
export function snapshotAfterFailure<T>(snapshot:T|null,receivedAt:string,status:number) {
  return status===401||status===403?{snapshot:null,receivedAt:''}:{snapshot,receivedAt};
}
