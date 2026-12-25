import { createServer } from './server.mjs';
import { execFile } from 'node:child_process';
import { join } from 'node:path';

const preview = process.argv[2] === 'preview';
const server = createServer(preview ? {key:''} : {});
let port = 8787;
const listen = () => server.listen(port, '127.0.0.1');
server.on('error', error => {
  if (error.code === 'EADDRINUSE' && port < 8797) {
    console.log('端口 ' + port + ' 已被占用，尝试下一个端口。');
    port++;
    listen();
    return;
  }
  console.error('服务启动失败，请检查端口和本机权限。', error.code);
  process.exitCode = 1;
});
server.once('listening', () => {
  const url = 'http://127.0.0.1:' + port + '/';
  console.log('服务已启动。浏览器未自动打开时请手动访问 ' + url);
  console.log('使用期间请保留这个窗口，关闭窗口即可停止服务。');
  if (process.argv.includes('--no-browser')) return;
  execFile(join(process.env.SystemRoot, 'explorer.exe'), [url], {
    windowsHide:true, env:{...process.env, DEEPSEEK_API_KEY:''}
  }, err => {
    if (err && err.code !== 1) console.log('请复制上方网址到浏览器打开。');
  });
});
listen();
