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

export const free:Item[]=[
 {id:'default',name:'Стандарт',category:'skin',price:0},
 {id:'classic',name:'Классика',category:'skin',price:0},
 {id:'bright',name:'Яркие',category:'skin',price:0},
 {id:'dark',name:'Тёмная',category:'theme',price:0},
 {id:'light',name:'Светлая',category:'theme',price:0},
 {id:'neon',name:'Неон',category:'theme',price:0},
 {id:'space',name:'Космос',category:'theme',price:0},
 {id:'none',name:'Без рамки',category:'frame',price:0}
];
