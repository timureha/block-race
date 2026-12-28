export type Redis=(...args:string[])=>Promise<any>;
export function connectRedis():Redis|undefined{
 const url=process.env.UPSTASH_REDIS_REST_URL,token=process.env.UPSTASH_REDIS_REST_TOKEN;
 const durable=!!(url&&token);
 if((url||token)&&(!durable||!/^https:\/\/[\w-]+\.upstash\.io\/?$/.test(url!)))throw Error('Check Upstash settings');
 async function redis(...command:string[]){
  const response=await fetch(url!,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(command),signal:AbortSignal.timeout(6000)});
  const data=await response.json();
  if(!response.ok||data.error)throw Error('Redis unavailable');
  return data.result;
 }
 return durable?redis:undefined;
}
