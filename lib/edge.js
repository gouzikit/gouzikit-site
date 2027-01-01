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
