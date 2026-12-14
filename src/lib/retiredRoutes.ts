/** Legacy navigation redirects without clearing stored data. */
export function retiredRoute(value:unknown):boolean{return value==='clips'||value==='ux'||value==='oauth'||value==='miauth';}
export function restoreTab<T extends string>(value:unknown,valid:readonly T[],home:T):T{return typeof value==='string'&&!retiredRoute(value)&&valid.includes(value as T)?value as T:home;}
