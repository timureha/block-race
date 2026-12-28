import {createRoot} from 'react-dom/client';
import {prepareAccount} from './Account';
import './styles.css';
import './blockTextures.css';
import './boardScale.css';
void prepareAccount().then(()=>import('./App')).then(({default:App})=>createRoot(document.getElementById('root')!).render(<App/>));

// Keep the game at its intended scale without interfering with text editing or scrolling.
const preventZoom=(event:Event)=>{if(event.cancelable)event.preventDefault()};
window.addEventListener('wheel',event=>{if(event.ctrlKey||event.metaKey)preventZoom(event)},{passive:false});
window.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&['+','-','=','0','Add','Subtract'].includes(event.key))preventZoom(event)});
window.addEventListener('gesturestart',preventZoom,{passive:false});
window.addEventListener('gesturechange',preventZoom,{passive:false});
window.addEventListener('touchmove',event=>{if(event.touches.length>1)preventZoom(event)},{passive:false});
