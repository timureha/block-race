import {createContext} from 'react';

// Use public identity for profiles and the server's viewer-relative ID in rooms.
export const Viewer=createContext<string|undefined>(undefined);
export function roomName(p:{id:string;name:string},id:string){
 return p.id===id?'Вы':p.name;
}
