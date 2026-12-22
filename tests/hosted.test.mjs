import {test} from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import worker from "../worker/index.mjs";

test("Worker limits, secrets and browser integration",async t=>{
  const origin="https://vanshikar19.github.io";
  const env={GEMINI_API_KEY:"fictional-test-only",VISITOR:{limit:async()=>({success:true})}};
  env.SITE=env.VISITOR;
  let calls=0;
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    calls++;
    assert.equal(options.headers["x-goog-api-key"],env.GEMINI_API_KEY);
    if(url.includes("?")) return Response.json({models:[{name:"models/gemini-3-flash",supportedGenerationMethods:["generateContent"]}]});
    return Response.json({candidates:[{finishReason:"STOP",content:{parts:[{text:"Two weeks [1]."}]}}]});
  });
  const send=async(opts,source=origin)=>{
    const req=new Request("https://example.org/answer",{...opts,headers:{...opts.headers,Origin:source,"Content-Length":String(opts.body.length)}});
    return worker.fetch(req,env);
  };
  const ui={querySelector:()=>({})};
  const api=vm.runInNewContext(fs.readFileSync("web/hosted.js","utf8")+"\ngemini",{fetch:(_,opts)=>send(opts),$:()=>ui,status(){},setTimeout,clearTimeout,AbortController});
  const turn={q:"When?",search:"When?",hits:[[[0,0,"14 days"]]],flags:[]};
  await api.answer(turn,api.session());
  assert.equal(turn.answer,"Two weeks [1].");
  env.VISITOR={limit:async()=>({success:false})};
  await api.answer(turn,api.session());
  assert.match(turn.answer,/limit/);
  env.VISITOR=env.SITE;
  env.GEMINI_API_KEY="masked...1234";
  await api.answer(turn,api.session());
  assert.match(turn.answer,/unavailable/);
  assert.equal(calls,2);
  delete env.GEMINI_API_KEY;
  await api.answer(turn,api.session());
  assert.match(turn.answer,/unavailable/);
  assert.equal((await send({method:"POST",body:"{}"},"https://example.org")).status,403);
  assert.equal(calls,2);
});
