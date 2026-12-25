// 前端 SSE 解析：分包、\r\n、注释行（心跳）、多行 data、结尾残留
import test from 'node:test';import assert from 'node:assert/strict';
import {createSSEParser} from '../src/sse.js';
const collect=chunks=>{const out=[];const p=createSSEParser(d=>out.push(d));for(const c of chunks)p.push(c);p.end();return out;};
test('事件被任意切成多段也能完整解析',()=>{
 const text='data: {"a":1}\n\n: ping\n\ndata: {"b":2}\n\n';
 for(let i=1;i<text.length;i++)assert.deepEqual(collect([text.slice(0,i),text.slice(i)]),['{"a":1}','{"b":2}'],'在第 '+i+' 个字符处切开');
});
test('\\r\\n 换行，且 \\r 和 \\n 分在两段',()=>{
 assert.deepEqual(collect(['data: x\r\n\r\ndata: y\r','\n\r\n']),['x','y']);
});
test('注释行（心跳）被忽略；多行 data 合并；冒号后没有空格也可以',()=>{
 assert.deepEqual(collect([': ping\n\nevent: step\ndata: line1\ndata:line2\n\n']),['line1\nline2']);
});
test('流结束时最后一个事件没有空行结尾也能取到',()=>{
 assert.deepEqual(collect(['data: {"type":"result"}']),['{"type":"result"}']);
});
