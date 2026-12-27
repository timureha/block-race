import {createHash} from 'node:crypto';

// Keep the existing friend identifiers stable across renames and sessions.
export function publicId(id:string){
 return createHash('sha256').update('block-race:friend:'+id).digest('hex');
}
