import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = process.argv.includes('--dist') ? path.join(root, 'dist') : root;
const json = name => JSON.parse(fs.readFileSync(path.join(root,'data',name),'utf8'));
const projects = json('projects.json');
const media = json('images.json');
const sourceConfig = json('media-sources.json');
const archived = new Set(json('archived-media.json'));
const files = json('public-files.json');
const read = file => fs.readFileSync(path.join(output,file),'utf8');

test('CV and the two new projects are present in both static languages', () => {
  assert.equal(projects.length,10);
  assert.ok(!projects.some(p=>p.slug==='carhartt'));
  for(const prefix of ['', 'es/']) {
    const about=read(prefix+'about.html');
    assert.match(about,/2025–2026/);
    assert.match(about,/Vidrala Master Glass/);
    assert.match(about,/Boisbuchet/);
    assert.match(about,/AutoCAD/);
    assert.doesNotMatch(about,/Currently|Prácticas - Actualmente|&lt;br|Science Baccalaureate|Bachillerato Científico|IES Iturrama/);
    assert.match(read(prefix+'contact.html'),/mailto:baztarrikaidoia@gmail.com/);
    assert.match(read(prefix+'projects/mio.html'),/Acc[ée]sit/);
    assert.match(read(prefix+'projects/boisbuchet.html'),/Bound to the Lake/);
  }
});
test('every numbered original image appears once and in its original row', () => {
  for(const config of sourceConfig) {
    const entry=media[config.slug];
    for(const [group, folder] of Object.entries(config.groups)) {
      const originals=fs.readdirSync(path.join(root,'WEB_DESIGN/WORKS',folder)).filter(name=>/\.(png|jpe?g)$/i.test(name) && !archived.has(`WEB_DESIGN/WORKS/${folder}/${name}`));
      const images=entry.images.filter(item=>item.group===group);
      assert.equal(images.length,originals.length,config.slug+'/'+group);
      for(const name of originals) {
        const image=images.find(item=>item.source.endsWith('/'+name));
        assert.ok(image, config.slug+'/'+name);
        const [,row,position]=name.match(/^(\d+)(?:_(\d+))?/);
        assert.equal(image.row,Number(row));
        assert.equal(image.position,Number(position||0));
      }
    }
  }
  const rowSizes=slug=>Object.values(Object.groupBy(media[slug].images,x=>x.row)).map(row=>row.length);
  assert.deepEqual(rowSizes('ixa'),[3,1,3,1,2,2,1]);
  assert.deepEqual(rowSizes('mio'),[2,1,2,2,2,1]);
  assert.deepEqual(rowSizes('zizi'),[2,2,3]);
  assert.deepEqual(rowSizes('boisbuchet'),[2,2,2,2]);
  assert.deepEqual(rowSizes('harmony'),[2,2,2]);
  const dessauRows = group => Object.values(Object.groupBy(media.dessau.images.filter(item=>item.group===group),item=>item.row)).map(row=>row.length);
  assert.deepEqual(dessauRows('indoor'),[2,1,2,2]);
  assert.deepEqual(dessauRows('outdoor'),[1,2,1,2,2,1]);
});
test('Works respects the requested project order and names', () => {
  const expected=['dilin','zizi','dessau','mio','boisbuchet','harmony','sandalum','ixa','sweatshirt-design','auka'];
  for (const prefix of ['', 'es/']) {
    assert.deepEqual([...read(prefix+'works.html').matchAll(/data-project-link="([^"]+)"/g)].map(match=>match[1]),expected);
    const home = read(prefix+'index.html');
    assert.deepEqual([...home.matchAll(/data-project-link="([^"]+)"/g)].map(match=>match[1]), [...expected.filter(slug=>slug!=='sweatshirt-design'),'sweatshirt-design']);
    assert.match(home,/class="project-grid project-grid--home"/);
  }
  const spanish=read('es/works.html');
  assert.match(spanish,/<h2>Aldap<\/h2>/);
  assert.match(spanish,/<h2>Isabel<\/h2>/);
  assert.match(spanish,/<h2>Sudadera deportiva<\/h2>/);
  assert.deepEqual(projects.find(p=>p.slug==='harmony').groups,['aldap']);
  assert.deepEqual(projects.find(p=>p.slug==='sweatshirt-design').description.es,['Diseño de sudaderas deportivas para Mondragon Unibertsitatea']);
});
test('all generated pages contain real content, unique IDs, localized metadata and valid local references', () => {
  for(const file of files.filter(file=>file.endsWith('.html'))) {
    const html=read(file);
    assert.equal((html.match(/<h1(?:\s|>)/g)||[]).length,1,file);
    assert.ok(html.includes(`<html lang="${file.startsWith('es/')?'es':'en'}">`),file);
    assert.match(html,/<meta name="description" content="[^"]+"/);
    assert.match(html,/hreflang="es"/);
    assert.match(html,/hreflang="en"/);
    assert.match(html,/property="og:image"/);
    assert.doesNotMatch(html,/personal-logo/);
    assert.doesNotMatch(html,/Aztarna|aztarna|gallery-help|data-viewer-caption|<figcaption/);
    const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(match=>match[1]);
    assert.equal(new Set(ids).size,ids.length,`Duplicate IDs: ${file}`);
    for(const [,value] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      if(/^(https?:|mailto:|tel:|data:)/.test(value)) continue;
      const [resource,hash]=value.split('#');
      if(!resource && hash) { assert.ok(ids.includes(hash),file+': '+value); continue; }
      const resolved=resource.startsWith('/')?resource.slice(1):path.posix.normalize(path.posix.join(path.posix.dirname(file),resource.split('?')[0]));
      assert.ok(fs.existsSync(path.join(output,resolved)),`${file}: missing ${value}`);
    }
    for(const match of html.matchAll(/<img\b[^>]*>/g)) {
      if(match[0].includes('data-viewer-image')) continue;
      assert.match(match[0],/alt="[^"]+"/);
      assert.match(match[0],/width="\d+"/);
      assert.match(match[0],/height="\d+"/);
      assert.match(match[0],/srcset="/);
    }
    if(file.includes('/projects/') || file.startsWith('projects/')) {
      assert.match(html,/<article class="project-detail">/);
      assert.match(html,/<div class="project-copy"><p>/);
      assert.match(html,/<link rel="canonical"/);
    }
  }
});
test('public allowlist excludes original documents and development files', () => {
  for(const file of files) assert.ok(!/^(WEB_DESIGN|\.git|data|scripts|tests)\/|\.ps1$|\.pdf$/i.test(file),file);
  const variants=Object.values(media).flatMap(p=>[p.cover,...p.images]).flatMap(image=>image.variants);
  assert.ok(variants.every(image=>image.width<=2400));
  const largestCoverBytes=Object.values(media).reduce((sum,p)=>sum+fs.statSync(path.join(root,p.cover.variants.at(-1).src)).size,0);
  assert.ok(largestCoverBytes<8*1024*1024,'Covers exceed 8 MiB');
  assert.equal((read('sitemap.xml').match(/<url>/g)||[]).length,28);
});
