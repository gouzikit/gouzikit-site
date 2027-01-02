export const headers = {
  'Content-Type':'application/json; charset=utf-8',
  'Cache-Control':'private, no-store',
  'X-Content-Type-Options':'nosniff',
  'Cross-Origin-Resource-Policy':'same-origin',
};
export const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
export function sameOrigin(req) {
  const origin=new URL(req.url).origin;
  const site=req.headers.get('sec-fetch-site');
  return req.headers.get('origin')===origin && (!site||site==='same-origin');
}
/** 边缘缓存只读接口：时长取响应自己的 max-age，失败的响应不缓存。没有缓存环境时直接计算。 */
export async function cached(request,waitUntil,make){
  const store=globalThis.caches?.default,url=new URL(request.url);
  if(!store)return make();
  const key=new Request(url.origin+url.pathname),hit=await store.match(key);
  if(hit)return hit;
  const res=await make();
  if(res.ok&&/max-age=[1-9]/.test(res.headers.get('cache-control')||'')){
    const put=store.put(key,res.clone()).catch(()=>{});
    if(waitUntil)waitUntil(put);else await put;
  }
  return res;
}
export async function readJson(request,cap) {
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))throw Error();
  if(!request.body || Number(request.headers.get('content-length'))>cap)throw Error();
  const reader=request.body.getReader();
  let size=0,text='';
  const decoder=new TextDecoder('utf-8',{fatal:true});
  while(true){
    const {done,value}=await reader.read();
    if(done)break;
    if((size+=value.length)>cap){reader.cancel().catch(()=>{});throw Error();}
    text+=decoder.decode(value,{stream:true});
  }
  return JSON.parse(text+decoder.decode());
}
