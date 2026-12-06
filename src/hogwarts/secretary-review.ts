/** Native UI handoff only. Never add task context, credentials or mutable destinations. */
export function secretaryReviewLink(review:'sources'|'outlook',preview=false,remote=false):string|null {
  if(preview||remote)return null;
  return review==='sources'?'http://127.0.0.1:8766/?view=sources':'http://127.0.0.1:8766/?view=today';
}
