'use strict'
const {app, BrowserWindow, session, ipcMain, desktopCapturer, globalShortcut, screen, dialog, shell}=require('electron')
const path=require('node:path'), fs=require('node:fs'), fsp=fs.promises, {randomUUID}=require('node:crypto')
const {spawn,execFile}=require('node:child_process'), {pathToFileURL}=require('node:url'), readline=require('node:readline')
const modules=path.join(__dirname,'bin')
const testing=!app.isPackaged && process.argv.includes('--qa')
if(testing) app.setPath('userData', path.join(__dirname,'qa'))
const ui=file=>path.join(__dirname,'ui',file)
let main,note,crop,capture,folder,output,allowClose=false,dirty=false
const files=new Map(),choices=new Map()
const send=(...args)=>{if(main&&!main.isDestroyed())main.webContents.send('event',...args)}
const videos=()=>testing?path.join(__dirname,'qa'):path.join(app.getPath('videos'),'DogSC')
const storage=require('./storage.cjs')
const enqueueSave=storage.saves()
let changes=0
function fileInfo(name){
 const {filename,stat}=storage.mediaPath(folder,name)
 const id=randomUUID()
 files.set(id,filename)
 return {name,id,url:pathToFileURL(filename).href,bytes:stat.size}
}
async function newProject(){
 let date=new Date().toISOString().slice(0,19).replace(/[:T]/g,'-')
 const p=path.join(videos(),date+'-'+randomUUID().slice(0,6)+'.dogscwin')
 await fsp.mkdir(p,{recursive:true})
 return p
}
async function save(state){
 if(!folder||capture)throw Error('当前不能保存')
 const destination=folder,at=changes
 await enqueueSave(destination,state)
 if(folder===destination&&changes===at)dirty=false
 return destination
}
async function openProject(loc){
 if(!loc){
  const pick=await dialog.showOpenDialog(main,{title:'打开 DogSC Windows 工程文件',filters:[{name:'Windows.json',extensions:['json']}]})
  if(pick.canceled)return
  loc=pick.filePaths[0]
 }
 if(path.basename(loc)!=='Windows.json'||!path.dirname(loc).endsWith('.dogscwin'))throw Error('请在 .dogscwin 文件夹中选择 Windows.json')
 const obj=await storage.readProject(path.dirname(loc))
 if(obj.damaged){
  const choice=await dialog.showMessageBox(main,{type:'warning',message:'最新保存的工程读取失败',detail:'可以打开上一版。保存恢复版时会保留损坏文件的副本。',buttons:['打开上一版','取消'],cancelId:1})
  if(choice.response)return
 }
 const old=folder
 folder=path.dirname(loc)
 try {
  const media=obj.state.assets.map(asset=>fileInfo(asset.name))
  dirty=false;return {state:obj.state,media,folder}
 } catch(err){folder=old;throw err}
}
function contents(w){return w&&!w.isDestroyed()?w.webContents:null}
function protect(win){
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 win.webContents.on('will-navigate',e=>e.preventDefault())
 return win
}
function setMode(kind){
 main.setAlwaysOnTop(false)
 main.setContentProtection(false)
 main.setResizable(true)
 main.setMinimumSize(300,60)
 if(main.isMaximized())main.unmaximize()
 const {workArea:b}=screen.getDisplayMatching(main.getBounds())
 const [w,h]=kind==='editor'?[Math.min(1500,b.width),Math.min(950,b.height)]:kind==='island'?[454,68]:kind==='record'?[418,68]:[Math.min(876,b.width),Math.min(626,b.height)]
 main.setBounds({x:Math.round(b.x+(b.width-w)/2),y:Math.round(b.y+(['record','island'].includes(kind)?b.height-h-28:(b.height-h)/2)),width:w,height:h})
 main.setResizable(kind==='editor')
 if(kind==='editor')main.setMinimumSize(Math.min(b.width,960),Math.min(b.height,620))
 if(kind==='record'){main.setAlwaysOnTop(true,'floating');main.setContentProtection(true)}
}
function create(){
 main=protect(new BrowserWindow({title:'DogSC · Windows 非官方移植',show:false,frame:false,backgroundColor:'#fafaf9',autoHideMenuBar:true,
  webPreferences:{preload:ui('bridge.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,backgroundThrottling:false,spellcheck:false}}))
 setMode(testing?'home':'island')
 main.loadFile(ui('index.html'),testing?{search:'?qa'}:{})
 main.on('ready-to-show',()=>{if(!testing)main.show()})
 main.on('close',e=>{
  if(allowClose)return
  if(capture){e.preventDefault();send('stop');return}
  if(output){e.preventDefault();send('error','请先完成或取消导出');return}
  if(dirty){
   e.preventDefault()
   const choice=dialog.showMessageBoxSync(main,{type:'question',message:'要保存当前修改吗？',buttons:['保存并退出','取消','放弃修改'],defaultId:0,cancelId:1})
   if(choice===0)send('saveQuit')
   if(choice===2){allowClose=true;main.close()}
  }
 })
 main.on('closed',()=>{mcp.close();motion.close();note?.destroy();crop?.destroy();app.quit()})
 main.webContents.on('render-process-gone',()=>{capture?.stdin.end('q');app.exit(1)})
 if(testing)require('./tests/run.cjs')({main,app,send,startFolder:async()=>folder=await newProject(),videos,openProject,startCapture,command,fileInfo,folder:()=>folder,setMode})
}
function toggleNote(){
 if(contents(note)){note.close();return}
 note=protect(new BrowserWindow({width:460,height:264,minWidth:260,minHeight:150,alwaysOnTop:true,autoHideMenuBar:true,title:'DogSC · 悬浮备忘录',webPreferences:{sandbox:true}}))
 note.setContentProtection(true);note.loadFile(ui('note.html'));note.on('closed',()=>note=null)
}
function area(display){
 return new Promise(resolve=>{
  if(crop)return resolve(null)
  let answer=null
  main.hide()
  const o=crop=protect(new BrowserWindow({...display.bounds,frame:false,transparent:true,alwaysOnTop:true,skipTaskbar:true,enableLargerThanScreen:true,resizable:false,
    webPreferences:{sandbox:true,preload:ui('bridge.cjs')}}))
  function done(e,r){if(e.sender!==o.webContents)return;answer=r; o.close()}
  ipcMain.on('area',done)
  o.on('closed',()=>{ipcMain.off('area',done);crop=null;main.show();resolve(answer)})
  o.loadFile(ui('area.html'))
 })
}
async function targets(kind){
 const windows=kind==='window'
 choices.clear()
 const sources=await desktopCapturer.getSources({types:[windows?'window':'screen'],thumbnailSize:{width:320,height:192},fetchWindowIcons:false})
 const ids=[main,note].filter(Boolean).map(w=>w.getNativeWindowHandle().readUInt32LE())
 const rows=[]
 for(const s of sources){
  const hwnd=windows?Number(s.id.split(':')[1]):0
  if(windows && (!hwnd||ids.includes(hwnd)))continue
  const display=windows?null:screen.getAllDisplays().find(d=>String(d.id)===s.display_id)
  if(!windows&&!display)continue
  const key=randomUUID()
  choices.set(key,{hwnd,display})
  rows.push({key,name:s.name,thumb:s.thumbnail.toDataURL(),width:display?Math.round(display.size.width*display.scaleFactor):0,height:display?Math.round(display.size.height*display.scaleFactor):0})
 }
 return rows
}
function command(op){
 if(!capture||!['p','r','m','q'].includes(op))return
 if(capture.stdin.writable)capture.stdin.write(op)
}
async function startCapture(o,qaTarget){
 if(capture||output)throw Error('已在录制或导出')
 const target=qaTarget||choices.get(o.key)
 if(!target) throw Error('请重新选择窗口或显示器')
 const {hwnd,display}=target
 const p=display?screen.dipToScreenPoint({x:display.bounds.x+10,y:display.bounds.y+10}):{x:0,y:0}
 const rect=o.rect||[0,0,0,0]
 if(rect.length!==4||!rect.every(x=>Number.isInteger(x)&&x>=0&&x<65536))throw Error('选区无效')
 const args=[hwnd,p.x,p.y,...rect,o.fps===60?60:30,+!!o.system,+!!o.mic,+!!o.hevc,o.systemDevice||'',o.micDevice||'',main.getNativeWindowHandle().readUInt32LE()]
 const dest=await newProject()
 if(!testing)setMode('record')
 const child=capture=spawn(path.join(modules,'DogCapture.exe'),args,{cwd:dest,windowsHide:true})
 const result={path:dest}
 let error='',ready=false
 child.stderr.on('data',b=>error+=b.toString())
 child.stdin.on('error',()=>{})
 child.on('error',e=>error=e.message)
 const lines=readline.createInterface({input:child.stdout})
 lines.on('line',line=>{
  const [key,a,b]=line.split(' ')
  if(key==='ready'){ready=true;result.w=+a;result.h=+b;send('ready',[+a,+b])}
  if(key==='resize'&&ready)result.resized=true
  if(key==='done'){result.frames=+a;result.fps=+b}
 })
 for(const [key,op] of [['Control+Alt+M','mark'],['Control+Alt+S','stop'],['Control+Alt+P','pause']]){
  if(!globalShortcut.register(key,()=>send(op)))send('warning','快捷键已占用 '+key)
 }
 child.on('close',async code=>{
  globalShortcut.unregisterAll(); capture=null
  if(!testing)setMode('home')
  try {
   if(code!==0||!result.frames)throw Error('录制失败，请检查所选窗口、音频设备和编码格式。 '+error.trim().slice(0,240))
   folder=dest
   result.media=['screen.mp4','system.wav','mic.wav'].filter(n=>fs.existsSync(path.join(dest,n))).map(fileInfo)
   result.events=(await fsp.readFile(path.join(dest,'events.csv'),'utf8')).trim().split(/\r?\n/).filter(Boolean).map(l=>l.split(',').map(Number))
   send('finished',result)
  }catch(e){send('captureError',e.message)}
 })
}
function plan(request){
 return new Promise((resolve,reject)=>{
  const proc=spawn(path.join(modules,'DogPlanner.exe'),[],{windowsHide:true})
  const chunks=[]; let error=''
  proc.stdout.on('data',c=>chunks.push(c))
  proc.stderr.on('data',b=>error+=b)
  proc.on('error',reject);proc.stdin.on('error',()=>{})
  proc.once('close',code=>{
   if(code!==0)return reject(Error('运镜计算失败 '+code+' '+error.slice(0,160)))
   try{
    const buf=Buffer.concat(chunks), i=buf.indexOf(10), head=JSON.parse(buf.subarray(0,i).toString('utf8'))
    if(buf.length-i-1!==head.count*32)throw Error('运镜采样数据不完整')
    resolve({...head,rows:new Float32Array(buf.buffer.slice(buf.byteOffset+i+1,buf.byteOffset+buf.length))})
   }catch(e){reject(e)}
  })
  proc.stdin.end(JSON.stringify(request))
 })
}
async function beginOutput(ext){
 if(output||!['mp4','m4a','srt'].includes(ext))throw Error('导出参数错误')
 const name='DogSC-'+Date.now()+'.'+ext
 const picked=testing?{filePath:path.join(videos(),name)}:await dialog.showSaveDialog(main,{title:'导出',defaultPath:path.join(app.getPath('videos'),name),filters:[{name:ext.toUpperCase(),extensions:[ext]}]})
 if(picked.canceled)return false
 const protectedPaths=[...files.values()]
 if(folder)protectedPaths.push(storage.manifest(folder),storage.previous(folder),path.join(folder,'events.csv'))
 output=await storage.startOutput(picked.filePath,ext,protectedPaths)
 return true
}
async function finishOutput(ok){
 if(!output)return
 try{return await storage.finish(output,ok)}finally{output=null}
}
async function read(id,a,b){
 if(!files.has(id)||!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a<0||b<=a||b-a>128*1024*1024)throw Error('无效的素材范围')
 const f=await fsp.open(files.get(id),'r')
 try{const data=Buffer.alloc(b-a);const {bytesRead}=await f.read(data,0,data.length,a);if(bytesRead!==data.length)throw Error('素材读取不完整');return data}
 finally{await f.close()}
}
async function addMedia(kind){
 const exts={video:['mp4','mov','webm'],music:['wav','mp3','m4a','ogg','flac'],image:['png','jpg','jpeg','gif','webp'],srt:['srt']}
 if(!Object.hasOwn(exts,kind))throw Error('格式错误')
 const d=await dialog.showOpenDialog(main,{filters:[{name:'导入素材',extensions:exts[kind]}]})
 if(d.canceled)return
 const src=d.filePaths[0],ext=path.extname(src).toLowerCase()
 if(!exts[kind].includes(ext.slice(1)))throw Error('文件类型不匹配')
 if(kind==='srt')return fsp.readFile(src,'utf8')
 if(!folder)folder=await newProject()
 const filename=randomUUID()+ext
 await fsp.copyFile(src,path.join(folder,filename),fs.constants.COPYFILE_EXCL)
 return {...fileInfo(filename),label:path.basename(src)}
}
const exchange=require('./exchange.cjs')
async function macImport(){
 const pick=await dialog.showOpenDialog(main,{title:'选取 .dogscproject 文件夹中的 project.json',filters:[{name:'project.json',extensions:['json']}]})
 if(pick.canceled)return
 const ok=await dialog.showMessageBox(main,{type:'info',message:'以副本打开 Mac 工程',detail:'将复制主轨、相机和麦克风素材，转换切点、标记、缩放与字幕。部分特效、独立音轨和素材库不会带入。请逐帧检查遮挡区域。原工程不会修改。',buttons:['转换副本','取消'],cancelId:1})
 if(ok.response)return
 const dest=await newProject()
 const {mac,assets}=await exchange.readMac(pick.filePaths[0],dest)
 folder=dest
 return {mac,assets,files:assets.flatMap(a=>[a.screen,a.camera,a.mic].filter(Boolean).map(fileInfo))}
}
async function macExport(state){
 const ok=await dialog.showMessageBox(main,{type:'info',message:'导出 Mac 工程交换副本（实验）',detail:'仅保留 MP4 或 MOV 主轨、切点、标记、字幕、部分遮挡与手动缩放。自动运镜、叠加素材和其他特效可能变化或缺失。该功能尚未通过 Mac 真机验证，原 Windows 工程会保留。',buttons:['继续','取消'],cancelId:1})
 if(ok.response)return
 const pick=await dialog.showOpenDialog(main,{title:'选择存放新副本的文件夹',properties:['openDirectory']})
 if(pick.canceled)return
 return exchange.toMac(state,folder,path.join(pick.filePaths[0],'DogSC-'+Date.now()+'.dogscproject'))
}
const motion=require('./motion.cjs')
const mcp=require('./mcp.cjs').bridge(send)
const calls={
 timeline:request=>exchange.swift('--timeline',request),
 mcpOpen:()=>mcp.open(),mcpClose:()=>mcp.close(),mcpAnswer:(key,result)=>mcp.answer(key,result),
 motionOpen:()=>motion.open(main),motionFrame:motion.frame,motionClose:motion.close,
 home:()=>setMode('home'),island:()=>setMode('island'),
 devices:()=>new Promise((resolve,reject)=>execFile(path.join(modules,'DogCapture.exe'),['--devices'],{windowsHide:true},(e,out)=>e?reject(e):resolve(out.split(/\r?\n/).filter(Boolean).map(l=>l.split('\t'))))),
 propose:require('./assistant.cjs').propose,
 macImport,macExport,convertMac:(model,assets,p)=>exchange.intoWindows(model,assets,p),
 speech:bytes=>new Promise((resolve,reject)=>{
  const child=spawn(path.join(modules,'DogSpeech.exe'),[],{windowsHide:true,timeout:150000})
  let out='',err=''
  child.stdout.setEncoding('utf8').on('data',part=>out+=part);child.stderr.setEncoding('utf8').on('data',part=>err+=part)
  child.on('error',reject);child.stdin.on('error',()=>{});child.stdin.end(bytes)
  child.on('close',code=>{try{if(code!==0)throw Error(err||'语音识别已停止');resolve(JSON.parse(out))}catch(e){reject(e)}})
 }),
 solo:async()=>{folder=await newProject();setMode('record')},soloEnd:()=>setMode('home'),
 targets,area:key=>area(choices.get(key).display), capture:o=>startCapture(o),command,plan,read,save,open:()=>openProject(),addMedia,
 dirty:()=>{changes++;dirty=true},new:()=>{mcp.close();folder=null;files.clear();dirty=false;setMode('home')},
 editor:()=>setMode('editor'),note:toggleNote,close:()=>main.close(),mini:()=>main.minimize(),
 maximize:()=>main.isMaximized()?main.unmaximize():main.maximize(),
 folder:()=>folder&&shell.openPath(folder),upstream:()=>shell.openExternal('https://github.com/laogou717/dogsc'),
 beginOutput,finishOutput,write:async(pos,data)=>{
  if(!output||!Number.isSafeInteger(pos)||pos<0)throw Error('没有选定输出文件')
  const r=await output.handle.write(data,0,data.byteLength,pos)
  if(r.bytesWritten!==data.byteLength)throw Error('写入失败，请检查磁盘空间')
 },
 cam:async data=>{if(!folder)folder=await newProject();const n=randomUUID()+'.webm';await fsp.writeFile(path.join(folder,n),data,{flag:'wx'});return fileInfo(n)},
 recent:async()=>{const root=videos();await fsp.mkdir(root,{recursive:true})
  return (await fsp.readdir(root)).filter(n=>n.endsWith('.dogscwin')&&fs.existsSync(path.join(root,n,'Windows.json'))).sort().reverse().slice(0,15)},
 recentOpen:n=>{if(path.basename(n)!==n)throw Error('路径无效');return openProject(path.join(videos(),n,'Windows.json'))}
}
ipcMain.handle('action',(e,key,...args)=>{
 if(e.sender!==contents(main)||e.senderFrame!==main.webContents.mainFrame||!Object.hasOwn(calls,key))throw Error('请求未获授权')
 return calls[key](...args)
})
app.whenReady().then(()=>{
 session.defaultSession.setPermissionRequestHandler((wc,perm,done,info)=>done(wc===contents(main)&&perm==='media'&&info.mediaTypes.every(x=>['video','audio'].includes(x))))
 session.defaultSession.setPermissionCheckHandler((wc,perm)=>wc===contents(main)&&perm==='media')
 create()
})
app.on('will-quit',()=>{globalShortcut.unregisterAll();capture?.stdin.end('q')})
