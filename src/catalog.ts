export type Category='skin'|'theme'|'frame';
export type Item={id:string;category:Category|'effect';slot?:'landing'|'motion'|'full';name:string;price:number;pass?:boolean;badge?:number};
export const rewards:Item[]=[
 {id:'nova',category:'skin',name:'Сверхновая',price:0,badge:0},
 {id:'circuit',category:'skin',name:'Микросхема',price:0,badge:9},
 {id:'summit',category:'frame',name:'Вершина',price:0,badge:4},
 {id:'tide',category:'frame',name:'Прилив',price:0,badge:7},
 {id:'runes',category:'effect',slot:'landing',name:'Руны',price:0,badge:3},
 {id:'voltage',category:'effect',slot:'motion',name:'Разряд',price:0,badge:1},
 {id:'treasure',category:'effect',slot:'full',name:'Золотой ливень',price:0,badge:5},
];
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
 {id:'orbit',category:'effect',slot:'landing',name:'Орбита',price:35},
 {id:'prismwave',category:'effect',slot:'motion',name:'Спектр',price:55},
 {id:'fireworks',category:'effect',slot:'full',name:'Фейерверк',price:75},
 {id:'pulsar',category:'skin',name:'Пульсар',price:0,pass:true},
 ...rewards,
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
