// Wątek roboczy: pobieranie, rozpakowywanie i łączenie danych bez zatrzymywania obrazu.
import {createAreaLoader} from './area.js?v=151';
let load=null;
onmessage=async({data:{id,search,job}})=>{
  load||=createAreaLoader({search});
  try{postMessage({id,result:await load(job)})}catch(e){postMessage({id,error:e?.message||String(e)})}
};
