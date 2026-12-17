import { PNG } from 'pngjs'; import { readFileSync, writeFileSync } from 'node:fs';
const [a,b,out,x,y,w,h]=process.argv.slice(2);
const A=PNG.sync.read(readFileSync(a)), B=PNG.sync.read(readFileSync(b));
const o=new PNG({width:+w,height:+h*2+4});
for(let j=0;j<+h;j++)for(let i=0;i<+w;i++){for(let c=0;c<4;c++){o.data[(j*+w+i)*4+c]=A.data[((+y+j)*A.width+(+x+i))*4+c];o.data[((j+ +h+4)*+w+i)*4+c]=B.data[((+y+j)*B.width+(+x+i))*4+c];}}
writeFileSync(out,PNG.sync.write(o));
