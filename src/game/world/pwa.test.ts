import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import manifest from "../../app/manifest";

test("app installs with a stable root and correctly sized normal and adaptive icons", () => {
  const def = manifest();
  assert.deepEqual([def.id,def.start_url,def.scope,def.display],["/","/","/","standalone"]);
  assert.deepEqual(def.icons?.map(icon=>icon.purpose),["any","any","maskable"]);
  for (const icon of def.icons ?? []) {
    const bytes = readFileSync("public"+icon.src);
    assert.equal(bytes.toString("ascii",1,4),"PNG");
    assert.equal(bytes.readUInt32BE(16)+"x"+bytes.readUInt32BE(20),icon.sizes);
  }
});

function worker() {
  type Callback = (event: Record<string, unknown>) => void;
  const events = new Map<string,Callback>();
  const added: string[] = [], deleted: string[] = [];
  const fallback = new Response("offline screen");
  let network: () => Promise<Response> = () => Promise.resolve(new Response("network"));
  runInNewContext(readFileSync("public/omen-sw.js","utf8"),{
    self: {
      location:{origin:"https://example.test"},
      clients:{claim:async()=>undefined},
      addEventListener:(name: string, cb:Callback) => events.set(name,cb),
    },
    URL,Request: class extends Request {
      constructor(url:string,init?:RequestInit){super(new URL(url,"https://example.test"),init);}
    },Response,
    caches: {
      open:async()=>({add:async(request:Request)=>{added.push(request.url);},match:async()=>fallback}),
      keys:async()=>["workshop-omen-offline-v0","workshop-omen-offline-v1","unrelated-cache"],
      delete:async(key:string)=>{deleted.push(key);},
    },
    fetch:()=>network(),
  });
  function fire(name:string) {
    let work: Promise<unknown> | undefined;
    events.get(name)?.({waitUntil:(promise:Promise<unknown>)=>work=promise});
    return work;
  }
  function navigate(path:string, mode="navigate", method="GET") {
    let response: Promise<Response> | undefined;
    events.get("fetch")?.({
      request:{mode,method,url:new URL(path,"https://example.test").href},
      respondWith:(promise:Promise<Response>)=>response=promise,
    });
    return response;
  }
  return {fire,navigate,added,deleted,setNetwork:(fn:typeof network)=>{network=fn;}};
}

test("worker caches only the local offline page; never intercepts game bundles, posts or other origins", async () => {
  const sw=worker();
  await sw.fire("install");
  assert.deepEqual(sw.added,["https://example.test/pwa/offline.html"]);
  assert.equal(sw.navigate("/_next/static/main.js","cors"),undefined);
  assert.equal(sw.navigate("/save","navigate","POST"),undefined);
  assert.equal(sw.navigate("https://outside.test/"),undefined);
  await sw.fire("activate");
  assert.deepEqual(sw.deleted,["workshop-omen-offline-v0"]);
});

test("same-origin navigation is network-first, falling back only on a real connection failure", async () => {
  const sw=worker();
  assert.equal(await (await sw.navigate("/"))?.text(),"network");
  sw.setNetwork(()=>Promise.resolve(new Response("Not found",{status:404})));
  assert.equal((await sw.navigate("/missing"))?.status,404);
  sw.setNetwork(()=>Promise.reject(Error("offline")));
  assert.equal(await (await sw.navigate("/"))?.text(),"offline screen");
});
