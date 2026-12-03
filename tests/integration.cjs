const { _electron: electron } = require('playwright');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'test-output');

function fixture(animated = true, named = true) {
  const arrays = [new Float32Array([-0.6,-0.6,0, .6,-.6,0, 0,.6,0]), new Float32Array([0,1,2]),
    new Float32Array([-.7,0,0, 0,.4,0, .7,0,0]), new Float32Array([0,1.25]), new Float32Array([0,0,0, 0,.5,0])];
  let offset = 0;
  const views = arrays.map(a => { const v = {buffer:0,byteOffset:offset,byteLength:a.byteLength}; offset += a.byteLength; return v; });
  const binary = Buffer.concat(arrays.map(a => Buffer.from(a.buffer)));
  const data = { asset:{version:'2.0'}, scene:0, scenes:[{nodes:[0]}], nodes:[{mesh:0,name:'AnimatedTriangle'}],
    meshes:[{primitives:[{attributes:{POSITION:0},material:0}]}], materials:[{doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[.7,.2,.08,1],metallicFactor:0,roughnessFactor:.6}}],
    buffers:[{byteLength:binary.length}], bufferViews:views,
    accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[-.6,-.6,0],max:[.6,.6,0]},
      {bufferView:1,componentType:5126,count:3,type:'SCALAR',min:[0],max:[2]}, {bufferView:2,componentType:5126,count:3,type:'VEC3'},
      {bufferView:3,componentType:5126,count:2,type:'SCALAR',min:[0],max:[1.25]}, {bufferView:4,componentType:5126,count:2,type:'VEC3'}] };
  if(animated) data.animations = [{name:'Two second motion',samplers:[{input:1,output:2,interpolation:'LINEAR'}],channels:[{sampler:0,target:{node:0,path:'translation'}}]},
    {name:'Short motion',samplers:[{input:3,output:4,interpolation:'LINEAR'}],channels:[{sampler:0,target:{node:0,path:'translation'}}]}];
  if (animated && !named) data.animations.forEach(animation => delete animation.name);
  let json = Buffer.from(JSON.stringify(data));
  json = Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);
  const header = Buffer.alloc(20); header.writeUInt32LE(0x46546c67,0);header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+binary.length,8);header.writeUInt32LE(json.length,12);header.writeUInt32LE(0x4e4f534a,16);
  const binHeader=Buffer.alloc(8);binHeader.writeUInt32LE(binary.length,0);binHeader.writeUInt32LE(0x004e4942,4);
  return Buffer.concat([header,json,binHeader,binary]);
}
function probe(file) {
  return JSON.parse(execFileSync('ffprobe', ['-v','error','-count_frames','-show_streams','-show_format','-of','json',file],{encoding:'utf8'}));
}
(async () => {
  await fs.mkdir(out,{recursive:true});
  await fs.writeFile(path.join(out,'motion.glb'),fixture());
  await fs.writeFile(path.join(out,'still.glb'),fixture(false));
  const env={...process.env, GLB_TEST_USER_DATA:await fs.mkdtemp(path.join(out,'profile-'))}; delete env.ELECTRON_RUN_AS_NODE;
  const launch=()=>electron.launch(process.env.GLB_TEST_PACKAGED
    ? {executablePath:path.join(root,'dist','GLB-Reference-Renderer-win32-x64','GLB-Reference-Renderer.exe'),args:['--test-hidden'],env}
    : {args:[root,'--test-hidden'],env});
  let app=await launch();
  const errors=[];
  try {
    const page=await app.firstWindow();page.setDefaultTimeout(15000);page.on('pageerror',e=>{errors.push(e.message);console.log('PAGE ERROR',e.message);});
    page.on('console',message=>{if(message.type()==='error') console.log('CONSOLE',message.text());});
    await page.waitForLoadState('load');
    console.log('App interface loaded.');
    await page.waitForSelector('canvas',{state:'attached'});
    for (const windowSize of [[1380,900],[820,650]]) {
      await app.evaluate(({BrowserWindow},size)=>BrowserWindow.getAllWindows()[0].setSize(...size),windowSize);
      for (const format of ['Portrait · 1080p','Landscape · 1080p','Square · 1080','Portrait · 720p']) {
        await page.getByLabel('Video size').selectOption(format);
        await page.waitForFunction(()=>{const c=document.querySelector('canvas'),r=c.getBoundingClientRect();return r.width>0 && Math.abs(r.width/r.height-c.width/c.height)<.002;});
      }
    }
    await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(1380,900));
    console.log('PASS: displayed canvas matches render aspect in portrait, landscape, square and resized windows.');
    await page.locator('#model-file').setInputFiles(path.join(out,'motion.glb'));
    await page.getByRole('status').filter({hasText:'2 animations found'}).waitFor();
    assert.equal(await page.getByRole('spinbutton').inputValue(),'2');
    assert.equal(await page.getByRole('spinbutton').getAttribute('readonly'),'');
    await page.getByLabel('Video size').selectOption('Landscape · 720p');
    await page.getByRole('button',{name:/^front$/i}).click();
    const target=path.join(out,'motion.mp4');
    await app.evaluate(({dialog}, target) => {dialog.showSaveDialog=async (_w,options)=>{global.lastSaveOptions=options;return {canceled:false,filePath:target};};},target);
    await page.getByRole('button',{name:'Export MP4'}).click();
    await page.getByRole('status').filter({hasText:'Saved:'}).waitFor({timeout:120000});
    const save=await app.evaluate(()=>global.lastSaveOptions);
    assert.equal(path.basename(save.defaultPath),'Two second motion-Landscape-720p.mp4');
    const metadata=probe(target),stream=metadata.streams[0];
    assert.equal(stream.codec_name,'h264');assert.equal(stream.width,1280);assert.equal(stream.height,720);
    assert.equal(+stream.nb_read_frames,60);assert(Math.abs(+metadata.format.duration-2)<.001);
    const hashes=execFileSync(require('ffmpeg-static'),['-v','error','-i',target,'-f','framemd5','-'],{encoding:'utf8'}).split('\n').filter(x=>x && !x.startsWith('#')).map(x=>x.split(',').at(-1).trim());
    assert.notEqual(hashes[0],hashes.at(-1),'Animation must change between first and last frame');
    console.log('PASS: 2-second GLB → 60 animated H.264 frames, 2.000 seconds, correct default filename.');
    await page.getByLabel('Animation',{exact:true}).selectOption('1');
    assert.equal(await page.getByRole('spinbutton').inputValue(),'1.25');
    await page.getByLabel('Video size').selectOption('Portrait · 720p');
    assert.equal(await page.locator('.output strong').innerText(),'Short motion-Portrait-720p.mp4');
    await page.getByRole('button',{name:'Export MP4'}).click();
    await page.getByRole('status').filter({hasText:'Saved:'}).waitFor({timeout:120000});
    const short=probe(target);assert.equal(short.streams[0].height,1280);assert.equal(+short.streams[0].nb_read_frames,38);
    assert(Math.abs(+short.format.duration-1.25)<.001);
    assert.equal(path.basename(await app.evaluate(()=>global.lastSaveOptions.defaultPath)),'Short motion-Portrait-720p.mp4');
    console.log('PASS: alternate clip, portrait, overwrite, fractional 1.250-second duration.');
    const before=await fs.readFile(target);
    await page.getByRole('button',{name:'Export MP4'}).click();
    await page.getByRole('button',{name:'Cancel export'}).click({force:true});
    await page.getByRole('status').filter({hasText:'No partial video saved'}).waitFor({timeout:30000});
    assert.deepEqual(await fs.readFile(target),before);
    assert(!(await fs.readdir(out)).some(x=>x.startsWith('.glb-render-')));
    console.log('PASS: cancellation preserves existing file and removes partial output.');
    const dropped=await page.evaluateHandle(bytes=>{const transfer=new DataTransfer();transfer.items.add(new File([new Uint8Array(bytes)],'still.glb',{type:'model/gltf-binary'}));return transfer;},Array.from(fixture(false)));
    await page.locator('main').dispatchEvent('drop',{dataTransfer:dropped});
    await dropped.dispose();
    await page.getByRole('status').filter({hasText:'No animation found'}).waitFor();
    await page.getByRole('spinbutton').fill('0.5');
    await page.getByRole('button',{name:'Export MP4'}).click();
    await page.getByRole('status').filter({hasText:'Saved:'}).waitFor({timeout:120000});
    assert(Math.abs(+probe(target).format.duration-.5)<.001);
    assert.equal(path.basename(await app.evaluate(()=>global.lastSaveOptions.defaultPath)),'still-Portrait-720p.mp4');
    console.log('PASS: drag-and-drop static model with custom duration.');
    if (await fs.access(path.join(out,'Fox.glb')).then(()=>true,()=>false)) {
      await page.locator('#model-file').setInputFiles(path.join(out,'Fox.glb'));
      await page.getByRole('status').filter({hasText:'animations found'}).waitFor();
      const foxDuration=+(await page.getByRole('spinbutton').inputValue());
      await page.getByRole('button',{name:'Fit model'}).click();
      await page.getByRole('button',{name:'Export MP4'}).click();
      await page.getByRole('status').filter({hasText:'Saved:'}).waitFor({timeout:120000});
      assert(Math.abs(+probe(target).format.duration-foxDuration)<.001);
      const foxHashes=execFileSync(require('ffmpeg-static'),['-v','error','-i',target,'-f','framemd5','-'],{encoding:'utf8'}).split('\n').filter(x=>x && !x.startsWith('#')).map(x=>x.split(',').at(-1).trim());
      assert(new Set(foxHashes).size>5,'Skeletal animation should produce changing frames');
      console.log('PASS: Khronos Fox GLB skeletal animation loads and exports at its clip duration.');
    }
    const offline=await page.evaluate(async()=>{try{await fetch('https://example.com');return false;}catch{return true;}});
    assert(offline);assert.equal(await page.evaluate(()=>typeof window.require),'undefined');
    assert.deepEqual(errors,[]);console.log('PASS: remote access blocked, renderer isolated, no JavaScript exceptions.');
    await page.locator('#model-file').setInputFiles({name:'unnamed.glb',mimeType:'model/gltf-binary',buffer:fixture(true,false)});
    await page.getByRole('status').filter({hasText:'2 animations found'}).waitFor();
    assert.equal(await page.locator('.output strong').innerText(),'unnamed-Portrait-720p.mp4');
    await app.evaluate(({dialog})=>{dialog.showSaveDialog=async(_w,options)=>{global.lastSaveOptions=options;return {canceled:true};};});
    await page.getByRole('button',{name:'Export MP4'}).click();
    await page.getByRole('status').filter({hasText:'Export cancelled.'}).waitFor();
    assert.equal(path.basename(await app.evaluate(()=>global.lastSaveOptions.defaultPath)),'unnamed-Portrait-720p.mp4');
    console.log('PASS: unnamed animation falls back to GLB name instead of loader-generated animation name.');
    await page.getByLabel('Background color').fill('#123456');
    await page.getByRole('checkbox').check();
    await page.getByLabel('Frame rate').selectOption('24');
    await page.getByLabel('Video size').selectOption('Portrait · 1080p');
    await app.close(); app=await launch();
    const reopened=await app.firstWindow();
    await reopened.waitForSelector('canvas',{state:'attached'});
    assert.equal(await reopened.getByLabel('Background color').inputValue(),'#123456');
    assert(await reopened.getByRole('checkbox').isChecked());
    assert.equal(await reopened.getByLabel('Frame rate').inputValue(),'24');
    assert.equal(await reopened.getByLabel('Video size').inputValue(),'Portrait · 1080p');
    await reopened.locator('#model-file').setInputFiles(path.join(out,'still.glb'));
    await reopened.getByRole('status').filter({hasText:'No animation found'}).waitFor();
    assert.equal(await reopened.getByRole('spinbutton').inputValue(),'0.5');
    console.log('PASS: background, grid, frame rate, format and still duration survive a full app restart.');
    await fs.writeFile(path.join(out,'verification.json'),JSON.stringify({animated:metadata,short,checks:'All integration checks passed'},null,2));
  } catch (error) { console.log('Failure state:',await (await app.firstWindow()).locator('body').innerText());throw error;
  } finally { await app.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
