const $=id=>document.getElementById(id)
const config={roam:true,tts:false,voice:'3',speed:1,persona:'あなたはしなの。親しみやすい口調で自然な日本語を使い、返事は短めにしてね。',...JSON.parse(localStorage.config||'{}')}
const historyList=[]
let ready=false,busy=false,recorder,serial=0
const statusText=t=>$('status').textContent=t
function update(){
  $('send').disabled=busy||!ready||!$('model').value||!!recorder
  $('mic').disabled=busy
  $('current').textContent=$('model').value||'設定でモデルを選択'
}
function save(){
  localStorage.config=JSON.stringify(config)
  desk.state({roam:config.roam})
  update()
}
desk.onloaded(()=>{ready=true;save();statusText('右クリックでこの画面を開けます')})
$('toggle').onclick=()=>{
  $('prefs').hidden=!$('prefs').hidden
  $('toggle').textContent=$('prefs').hidden?'設定':'会話に戻る'
}
$('quit').onclick=()=>desk.quit()
for(const key of ['model','persona','roam','tts','speed','voice']){
  const el=$(key),field=el.type==='checkbox'?'checked':'value'
  if(key in config)el[field]=config[key]
  el.onchange=()=>{
    config[key]=el[field];save()
    if(key==='tts')config.tts?voices():stopSpeech()
  }
}
async function models(){
  $('model').replaceChildren()
  $('refresh').disabled=true
  try{
    const names=await desk.models()
    if(!names.length)throw Error('Ollama に会話モデルを追加してください')
    for(const n of names)$('model').add(new Option(n,n))
    $('model').value=names.includes(config.model)?config.model:names.find(n=>!n.includes('coder'))||names[0]
    config.model=$('model').value;save()
  }catch(e){$('note').textContent=e.message;statusText(e.message)}
  finally{$('refresh').disabled=false;update()}
}
$('refresh').onclick=models
async function voices(){
  $('note').textContent='VOICEVOX を準備中…'
  try{
    const list=await desk.voices()
    $('voice').replaceChildren()
    for(const {id,name} of list)$('voice').add(new Option(name,String(id)))
    $('voice').value=config.voice
    if(!$('voice').value)$('voice').selectedIndex=0
    config.voice=$('voice').value;save()
    $('note').textContent=''
  }catch(e){console.error(e.message);$('note').textContent=e.message}
}
function stopSpeech(){serial++;desk.state({stop:true})}
$('stop').onclick=stopSpeech
async function speak(text,preview=false){
  stopSpeech()
  const token=serial
  const mood=/悲し|つら|ごめん|残念|大丈夫|寂し/.test(text)?'sad':/怒|許せ|ぷんぷん/.test(text)?'angry':/うれし|嬉し|好き|楽し|ありがと|こんにちは|[!！]/.test(text)?'happy':'normal'
  let wav
  if(config.tts||preview){
    statusText('音声を合成中…')
    try{
      if(!$('voice').value)await voices()
      if(!$('voice').value)throw Error('VOICEVOX に接続できません')
      wav=await desk.speech(config.voice,text,config.speed)
      statusText('読み上げ中は停止ボタンで中断できます')
    }catch(e){$('note').textContent=e.message;statusText('読み上げ失敗 ・ '+e.message)}
  }
  if(serial===token)desk.state({mood,text,wav})
}
$('test').onclick=()=>speak('こんにちは、しなのです。今日もよろしくね！',true)
desk.onpreview(()=>$('test').click())
desk.onhide(()=>{if(recorder?.state==='recording')recorder.stop()})
function add(role,content){
  historyList.push({role,content})
  const el=document.createElement('article')
  el.className=role;el.textContent=content
  $('log').append(el);el.scrollIntoView()
}
$('send').onclick=async()=>{
  const text=$('input').value.trim()
  if(!text)return
  busy=true;update();stopSpeech()
  $('input').value='';add('user',text);statusText('考え中…')
  try{
    const result=await desk.chat(config.model,[{role:'system',content:config.persona},...historyList.slice(-13)])
    if(!result.trim())throw Error('空の応答です。モデルを変更してください')
    add('assistant',result);statusText('Shift + Enter で改行')
    await speak(result)
  }catch(e){statusText(e.message);historyList.pop();if(!$('input').value)$('input').value=text}
  finally{busy=false;update()}
}
$('input').onkeydown=e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('send').click()}
}
$('mic').onclick=async()=>{
  if(recorder){recorder.stop();return}
  stopSpeech()
  let stream
  try{
    stream=await navigator.mediaDevices.getUserMedia({audio:true})
    const rec=recorder=new MediaRecorder(stream),chunks=[]
    rec.ondataavailable=e=>chunks.push(e.data)
    rec.onstop=async()=>{
      stream.getTracks().forEach(t=>t.stop())
      busy=true;recorder=null;update();$('mic').textContent='音声入力';statusText('文字起こし中…')
      try{
        const text=await desk.listen(await new Blob(chunks).arrayBuffer())
        $('input').value+=text;statusText(text?'内容を確認して送信してください':'音声を聞き取れませんでした')
      }catch(e){statusText(e.message)}
      finally{busy=false;update()}
    }
    rec.start();update();$('mic').textContent='録音停止';statusText('録音中 ・ 最長60秒')
    setTimeout(()=>{if(rec.state==='recording')rec.stop()},60000)
  }catch(e){stream?.getTracks().forEach(t=>t.stop());recorder=null;statusText(e.message);update()}
}
update();models()
if(config.tts)voices()
