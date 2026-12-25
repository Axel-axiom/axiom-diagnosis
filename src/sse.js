// 解析 SSE 文本流：兼容 \r\n 换行、注释行（服务端心跳）、一个事件多行 data，以及结尾没有空行的最后一个事件。
// 每解析出一个事件，就把它的 data 文本交给 onData。
export function createSSEParser(onData){
  let buffer='';
  const flush=block=>{
    const data=block.split('\n').filter(line=>line.startsWith('data:')).map(line=>line.slice(5).replace(/^ /,'')).join('\n');
    if(data)onData(data);
  };
  return {
    push(text){
      let raw=buffer+text,hold='';
      // 末尾单独的 \r 可能和下一段开头的 \n 组成一个换行，先留着
      if(raw.endsWith('\r')){hold='\r';raw=raw.slice(0,-1);}
      buffer=raw.replace(/\r\n?/g,'\n');
      let cut;
      while((cut=buffer.indexOf('\n\n'))>=0){const block=buffer.slice(0,cut);buffer=buffer.slice(cut+2);flush(block);}
      buffer+=hold;
    },
    end(){const rest=buffer.replace(/\r\n?/g,'\n');buffer='';if(rest.trim())flush(rest);},
  };
}
