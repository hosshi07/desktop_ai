const {app,BrowserWindow,ipcMain,screen,Tray,Menu,nativeImage}=require('electron')
const fs=require('node:fs'), path=require('node:path'), {spawn}=require('node:child_process')
const smoke=process.argv.includes('--preview')
let pet,panel,tray,engine,quitting=false,allowed=[]
const show=()=>{panel.show(); panel.focus()}
if(!app.requestSingleInstanceLock()) app.quit()
else app.whenReady().then(()=>{
  app.on('second-instance',show)
  const webPreferences={preload:path.join(__dirname,'bridge.cjs'),backgroundThrottling:false,autoplayPolicy:'no-user-gesture-required'}
  panel=new BrowserWindow({width:450,height:690,minHeight:540,minWidth:390,autoHideMenuBar:true,webPreferences})
  panel.on('close',e=>{if(!quitting){e.preventDefault();panel.webContents.send('hide');panel.hide()}})
  pet=new BrowserWindow({width:320,height:480,transparent:true,frame:false,resizable:false,
    skipTaskbar:true,alwaysOnTop:true,show:false,hasShadow:false,webPreferences})
  for(const w of [panel,pet]){
    w.webContents.on('will-navigate',e=>e.preventDefault())
    w.webContents.setWindowOpenHandler(()=>({action:'deny'}))
    if(smoke) w.webContents.on('console-message',e=>{if(e.level!=='warning')console.error(e.message,e.lineNumber)})
  }
  pet.setIgnoreMouseEvents(true,{forward:true})
  pet.on('closed',()=>{if(!quitting)app.quit()})
  tray=new Tray(nativeImage.createFromPath(path.join(__dirname,'Shinano/PNG/Shinano_hair.png')).resize({width:32,height:32}))
  tray.setToolTip('しなの')
  tray.on('click',show)
  tray.setContextMenu(Menu.buildFromTemplate([{label:'会話と設定',click:show},{label:'終了',click:()=>app.quit()}]))
  pet.loadFile('pet.html')
  panel.loadFile('panel.html')
  screen.on('display-metrics-changed',()=>pet.webContents.send('area',screen.getPrimaryDisplay().workArea))
  if(smoke)setTimeout(async()=>{
    console.error(await panel.webContents.executeJavaScript('document.getElementById("status").textContent'))
    engine?.kill()
    app.exit(1)
  },30000)
})
app.on('before-quit',()=>{quitting=true;engine?.kill()})
ipcMain.handle('area',()=>screen.getPrimaryDisplay().workArea)
ipcMain.on('move',(_,x,y)=>pet.setPosition(Math.round(x),Math.round(y)))
ipcMain.on('pass',(_,v)=>pet.setIgnoreMouseEvents(v,{forward:true}))
ipcMain.on('open',show)
ipcMain.on('quit',()=>app.quit())
ipcMain.on('state',(_,data)=>pet.webContents.send('state',data))
ipcMain.on('ready',()=>{
  pet.showInactive()
  panel.webContents.send('loaded')
  if(smoke){
    pet.webContents.setAudioMuted(true)
    panel.webContents.send('preview')
  }
})
ipcMain.on('playing',async()=>{
  if(!smoke)return
  await sleep(850)
  for(const [name,w] of Object.entries({pet,panel}))
    fs.writeFileSync('preview-'+name+'.png',(await w.webContents.capturePage()).toPNG())
  app.quit()
})

const sleep=ms=>new Promise(r=>setTimeout(r,ms))
async function api(port,route,body){
  const response=await fetch('http://127.0.0.1:'+port+'/'+route,{
    redirect:'error',signal:AbortSignal.timeout(body===undefined?3000:180000),
    ...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})})
  if(!response.ok)throw Error((await response.text()).slice(0,250))
  return response
}
async function connect(port,route,start){
  try{return await (await api(port,route)).json()}catch{
    start()
    for(let i=0;i<40;i++){
      await sleep(500)
      try{return await (await api(port,route)).json()}catch{}
    }
    throw Error((port===11434?'Ollama':'VOICEVOX')+' を起動してください')
  }
}
ipcMain.handle('models',async()=>{
  const result=await connect(11434,'api/tags',()=>{
    spawn('ollama',['serve'],{windowsHide:true,stdio:'ignore',env:{...process.env,OLLAMA_HOST:'127.0.0.1:11434'}}).on('error',()=>{}).unref()
  })
  allowed=result.models.filter(m=>!m.remote_host&&!/cloud/i.test(m.name)).map(m=>m.name)
  return allowed
})
ipcMain.handle('chat',async(_,model,messages)=>{
  if(!allowed.includes(model))throw Error('モデルを選択してください')
  const r=await api(11434,'api/chat',{model,messages,stream:false,options:{num_predict:512}})
  return (await r.json()).message.content
})
ipcMain.handle('voices',async()=>{
  const speakers=await connect(50021,'speakers',()=>{
    const exe=path.join(__dirname,'runtime','windows-cpu','run.exe')
    if(!fs.existsSync(exe))throw Error('voice.ps1 で音声エンジンを導入してください')
    if(!engine){
      engine=spawn(exe,[],{cwd:path.dirname(exe),windowsHide:true,stdio:'ignore'})
      engine.on('error',()=>engine=null).on('exit',()=>engine=null)
    }
  })
  return speakers.flatMap(s=>s.styles.filter(t=>!t.type||['talk','streaming_talk'].includes(t.type)).map(t=>({id:t.id,name:s.name+' ・ '+t.name})))
})
ipcMain.handle('speech',async(_,id,text,speed)=>{
  const speaker=Number(id)
  const query=await (await api(50021,'audio_query?speaker='+speaker+'&text='+encodeURIComponent(text),{})).json()
  query.speedScale=Number(speed)
  return (await api(50021,'synthesis?speaker='+speaker,query)).arrayBuffer()
})
ipcMain.handle('listen',(_,audio)=>new Promise((resolve,reject)=>{
  const python=path.join(__dirname,'.venv','Scripts','python.exe')
  const p=spawn(fs.existsSync(python)?python:'python',['-X','utf8',path.join(__dirname,'listen.py')],{windowsHide:true,timeout:180000,env:{...process.env,HF_HUB_OFFLINE:'1'}})
  let out='',err=''
  p.stdout.setEncoding('utf8').on('data',d=>out+=d)
  p.stderr.setEncoding('utf8').on('data',d=>err+=d)
  p.on('error',reject).on('close',code=>code===0?resolve(out.trim()):reject(Error(err.slice(-240)||'音声認識エラー')))
  p.stdin.on('error',()=>{}).end(Buffer.from(audio))
}))
