// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
import test from 'node:test';
import assert from 'node:assert/strict';
// The modules expect a browser; this is all they need to load.
globalThis.chrome={storage:{onChanged:{addListener(){}},local:{}},runtime:{getURL:x=>x}};globalThis.navigator??={};
const F=await import('../extension/js/formula.js'),C=await import('../extension/js/code.js');
const ok=(name,value,info='')=>test(name,()=>assert.ok(value,String(info)));

const st={'person.a':{state:'home',name:'A',raw:{battery:12}},'light.x':{state:'on',raw:{}},'light.y':{state:'off',raw:{}},'sensor.p':{state:'581.4',raw:{}}},ctx={entity:'person.a',lang:'nl',get:e=>st[e],isOn:e=>st[e]?.state==='on'};
const T=(s,w)=>ok(s,F.fillText(s,ctx)===w,F.fillText(s,ctx));
T('{{ state }}','home');T('{{ on("light.x","light.y") }} aan','1 aan');T('{{ states("sensor.p") | round }} W','581 W');T('{{ states("sensor.p") | round(1) }}','581,4');T('{{ "thuis" if state == "home" else "weg" }}','thuis');T('{{ attr("battery") + 3 }}','15');T("{{ 'a' ~ 'b' }}",'ab');T('{{ (2+3)*4 }}','20');T('{{ constructor }}','?');T('{{ 1 +','{{ 1 +');
ok('rule',F.truth('state == "home" and attr("battery") < 15',ctx));ok('rule not',!F.truth('not state == "home"',ctx));ok('or',F.truth('state == "x" or states("sensor.p") > 500',ctx));
for(const x of ['constructor("x")','states.constructor','window','fetch("x")','__proto__','a=1','toString()'])ok('blocked '+x,F.check(x)!==null);
ok('ents',F.entitiesIn({a:'{{ states("sensor.p") }} light.x foo.bar'}).join()==='sensor.p,light.x');
const it={type:'ha',zone:'bar',entity:'person.a',title:'Sam: thuis',opt:{photo:true,text:'{{ state }}',look:{bg:'#ffffff14',r:24},rules:[{if:'state == "home"',look:{line:'#3ddc97'}},{if:'state != "home"',look:{o:60}}],tap:{do:'service',service:'light.turn_on',entity:'light.x',data:{brightness_pct:40}},css:'color: red;\n& b { color: blue }'}};
const code=C.toCode(it);const back=C.fromCode(code,it);ok('round trip',JSON.stringify(back.opt)===JSON.stringify(it.opt)&&back.entity===it.entity&&back.title===it.title&&back.zone==='bar',code+JSON.stringify(back.opt));
const nl=C.fromCode('type: pil\napparaat: person.sam\nfoto: ja\ntekst: "{{ state }}"\nstijl:\n  afronding: 24\nregels:\n  - als: state == "home"\n    rand: "#35c98a"\n  - als: state != "home"\n    doorzichtig: 60%\ntikken: details');ok('Dutch',nl.type==='ha'&&nl.zone==='bar'&&nl.opt.rules[1].look.o===60&&nl.opt.tap.do==='details',JSON.stringify(nl));
const E=(s,code,line)=>{try{C.fromCode(s);ok('error '+code,false)}catch(e){ok('error '+code,e.code===code&&(!line||e.line===line),e.code+' '+e.line+' '+e.extra)}};
E('type: device\nentity: nope','entity',2);E('type: card\nname: x\nfoo: 1','unknown',3);E('type: card\n   name: x\n name: y','indent');E('type: card\ntext: "{{ foo( }}"','formula',2);E('type: device\nentity: light.x\ntap: explode','action',3);E('type: card\ncss: "background: url(http://x)"','css',2);E('type: card\nstyle:\n  background: "red;x"','color');E('type: shortcut\nurl: "javascript:alert(1)"','url',2);
const lk=C.fromCode('type: device\nentity: lock.door\ntap:\n  do: service\n  service: lock.unlock');ok('locks stay view only',!lk.opt?.tap,JSON.stringify(lk.opt));
ok('share hides local address',!C.toCode({type:'link',title:'x',url:'http://192.168.1.5:80/'},true).includes('192.168')&&C.toCode({type:'link',title:'x',url:'https://example.com/'},true).includes('example.com'));

