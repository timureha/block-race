export type Category='skin'|'theme'|'frame';
export type Item={id:string;category:Category;name:string;price:number};
export const catalog:Item[]=[
 {id:'jelly',category:'skin',name:'Мармелад',price:40},
 {id:'prism',category:'skin',name:'Кристалл',price:65},
 {id:'arcade',category:'skin',name:'Пиксели',price:85},
 {id:'lagoon',category:'theme',name:'Лагуна',price:50},
 {id:'sakura',category:'theme',name:'Сакура',price:75},
 {id:'ember',category:'theme',name:'Вулкан',price:95},
 {id:'laurel',category:'frame',name:'Лавр',price:25},
 {id:'ice',category:'frame',name:'Ледник',price:45},
 {id:'solar',category:'frame',name:'Затмение',price:70},
 {id:'royal',category:'frame',name:'Корона',price:100},
];
export const findItem=(id:unknown)=>catalog.find(item=>item.id===id);
