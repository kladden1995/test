import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();
const template=fs.readFileSync(path.join(root,'worker/handler.template.js'),'utf8');
const values={
  __HOME_HTML__:JSON.stringify(fs.readFileSync(path.join(root,'web/index.html'),'utf8')),
  __SITE_CSS__:JSON.stringify(fs.readFileSync(path.join(root,'web/style.css'),'utf8')),
  __SITE_JS__:JSON.stringify(fs.readFileSync(path.join(root,'web/site.js'),'utf8')),
  __HERO_B64__:JSON.stringify(fs.readFileSync(path.join(root,'web/overtuned-hero.jpg')).toString('base64')),
  __ADMIN_HTML__:JSON.stringify(fs.readFileSync(path.join(root,'web/admin.html'),'utf8')),
  __ADMIN_CSS__:JSON.stringify(fs.readFileSync(path.join(root,'web/admin.css'),'utf8')),
  __ADMIN_JS__:JSON.stringify(fs.readFileSync(path.join(root,'web/admin.js'),'utf8')),
};
let output=template;
for(const [key,value] of Object.entries(values))output=output.replace(key,value);
fs.mkdirSync(path.join(root,'worker'),{recursive:true});fs.writeFileSync(path.join(root,'worker/index.js'),output);
