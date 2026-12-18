import * as T from 'three'
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js'
const renderer=new T.WebGLRenderer({alpha:true,antialias:true})
renderer.setPixelRatio(Math.min(devicePixelRatio*1.4,2))
renderer.setSize(320,340)
document.body.append(renderer.domElement)
const scene=new T.Scene(),camera=new T.OrthographicCamera(-.72,.72,1.49,-.04,.01,10)
camera.position.z=3
let area=await desk.area()
desk.onarea(a=>area=a)
const manager=new T.LoadingManager()
manager.addHandler(/.*/, {setPath(){},load:()=>new T.Texture()})
const model=await new FBXLoader(manager).loadAsync('Shinano/FBX/Shinano.fbx')
const materials={}
await Promise.all(['face','hair','body','costume'].map(async key=>{
  const map=await new T.TextureLoader().loadAsync('Shinano/PNG/Shinano_'+key+'.png')
  map.colorSpace=T.SRGBColorSpace
  materials['Shinano_'+key]=new T.MeshBasicMaterial({map,alphaTest:.45,side:T.DoubleSide})
}))
scene.add(model)
const face=model.getObjectByName('Body')
const keys=['vrc.Blink','vrc.v_aa','vrc.v_oh','mouth_smile','eye_joy','eyebrow_sad1','mouth_sad','eye_angry','eyebrow_angry1']
model.traverse(o=>{
  if(!o.isMesh)return
  const material=m=>materials[m.name.replace('_alpha','')]
  o.material=Array.isArray(o.material)?o.material.map(material):material(o.material)
  o.frustumCulled=false
  if(!o.morphTargetDictionary)return
  const keep=o===face?keys:o.name==='Body_base'?['Shrink_Foot','Shrink_Ankle','Shrink_Chest1','Shrink_Breast1','Shrink_Upper_arm','Shrink_Low_arm']:o.name==='Cloth_tights'?['Toe_highheels']:[]
  const dict=o.morphTargetDictionary
  for(const [name,attrs] of Object.entries(o.geometry.morphAttributes)){
    if(keep.length)o.geometry.morphAttributes[name]=keep.map(k=>attrs[dict[k]])
    else delete o.geometry.morphAttributes[name]
  }
  o.morphTargetInfluences=keep.map(()=>o===face?0:1)
  o.morphTargetDictionary=Object.fromEntries(keep.map((k,i)=>[k,i]))
})
// Apply rotations in the avatar's rest coordinate system, independent of FBX bone axes.
const joints={}
for(const name of ['Head','Spine','Upper_armL','Upper_armR','Lower_armL','Lower_armR','Upper_legL','Upper_legR','Lower_legL','Lower_legR']){
  const b=model.getObjectByName(name),q=b.quaternion.clone(),p=b.parent.getWorldQuaternion(new T.Quaternion())
  const inv=p.clone().invert(),e=new T.Euler()
  joints[name]=(x,y,z)=>b.quaternion.setFromEuler(e.set(x,y,z)).premultiply(inv).multiply(p).multiply(q)
}
const bubble=document.querySelector('#bubble')
let x=area.x+area.width-360,y=area.y+area.height-480,vy=0,vx=0,drag,pass=true
let roam=true,direction=0,step=0,turn=0,next=4,last=0,land=0,blink=3
let until=0,mood='',pages=[],began=0,audio,analyser,samples
const context=new AudioContext()
desk.onstate(async s=>{
  if('roam' in s)roam=s.roam
  if(s.stop){audio?.stop();until=0}
  if(!s.text)return
  audio?.stop();audio=analyser=null
  mood=s.mood
  pages=s.text.replace(/\s+/g,' ').match(/.{1,60}/gu)||[]
  began=performance.now()/1000
  until=began+Math.max(3,s.text.length*.14)
  if(s.wav){
    await context.resume()
    const buf=await context.decodeAudioData(s.wav)
    audio=context.createBufferSource()
    audio.buffer=buf
    analyser=context.createAnalyser()
    analyser.fftSize=512
    samples=new Uint8Array(512)
    audio.connect(analyser).connect(context.destination)
    began=performance.now()/1000
    until=began+buf.duration+.35
    audio.start()
    desk.playing()
  }
})
onmousemove=e=>{
  if(drag)return
  const dx=Math.abs(e.clientX-160),h=480-e.clientY
  const outside=h>320||dx>(h>223?53:h>100?85:55)
  if(pass!==outside)desk.pass(pass=outside)
}
onpointerdown=e=>{
  if(e.button===2)return desk.open()
  document.body.setPointerCapture(e.pointerId)
  drag={x:e.screenX-x,y:e.screenY-y,time:e.timeStamp}
  vy=vx=0
}
onpointermove=e=>{
  if(!drag)return
  const nx=e.screenX-drag.x
  vx=T.MathUtils.clamp((nx-x)*1000/Math.max(10,e.timeStamp-drag.time),-750,750)
  drag.time=e.timeStamp
  x=nx;y=e.screenY-drag.y
}
onpointercancel=onpointerup=e=>{
  if(!drag)return
  if(e.timeStamp-drag.time>90)vx=0
  drag=null;next=last+2;direction=0
}
ondblclick=()=>desk.open()
function frame(ms){
  requestAnimationFrame(frame)
  const t=ms/1000,dt=Math.min(.05,t-last)
  if(dt<.03)return
  last=t
  const floor=area.y+area.height-480,left=area.x-60,right=area.x+area.width-260
  const talking=t<until
  bubble.hidden=!talking
  if(talking)bubble.textContent=pages[Math.floor(pages.length*Math.max(0,t-began)/(until-began))]
  if(drag||talking||!roam||y<floor){direction=0;next=t+1}
  else if(t>next){
    direction=direction?0:x<left+160?1:x>right-160?-1:Math.random()<.5?1:-1
    next=t+2+Math.random()*5
  }
  land*=Math.exp(-dt*8)
  if(!drag){
    vy+=1800*dt;y+=vy*dt
    if(y>=floor){if(vy>200)land=1;y=floor;vy=0;vx*=Math.exp(-dt*9)}
    x+=(vx+direction*76)*dt
  }
  if(x<left||x>right){direction=0;vx=0}
  x=T.MathUtils.clamp(x,left,right);y=T.MathUtils.clamp(y,area.y-135,floor)
  if(x!==frame.x||y!==frame.y)desk.move(x,y)
  frame.x=x;frame.y=y
  turn=T.MathUtils.damp(turn,direction*1.28,6,dt)
  step+=dt*6
  const walk=Math.abs(turn)/1.28,breathe=Math.sin(t*2),happy=talking&&mood==='happy',sad=talking&&mood==='sad',angry=talking&&mood==='angry'
  const held=drag||y<floor
  model.rotation.set(0,turn,held?vx*.00025:0)
  model.position.y=.009*Math.abs(Math.sin(step))*walk-.03*land
  joints.Head(sad?.19:talking?.07*Math.sin(t*6):.04*breathe,.12*Math.sin(t*.9),happy?.13:.045*Math.sin(t*1.4))
  joints.Spine(.025*breathe+.2*land+(angry?.09:0),.07*Math.sin(step)*walk,.025*Math.sin(t))
  for(const side of ['L','R']){
    const sign=side==='L'?1:-1,swing=walk*Math.sin(step)*sign
    const wave=happy&&sign===1?.8+.18*Math.sin(t*9):0
    joints['Upper_arm'+side](.29*swing-.09,0,-sign*(1.27+.025*breathe-wave-(held?.58:0)))
    joints['Lower_arm'+side](0,-sign*(.17+(talking?.16+.12*breathe:0)),sign*wave*1.6)
    joints['Upper_leg'+side](-.31*swing-.32*land,0,held?sign*.14:0)
    joints['Lower_leg'+side](.46*Math.max(0,Math.cos(step)*sign)*walk+.62*land+(held?.44:0),0,0)
  }
  if(t>blink+.17)blink=t+2+Math.random()*4
  let mouth=talking?.45+.32*Math.sin(t*25):0
  if(talking&&analyser){
    analyser.getByteTimeDomainData(samples)
    mouth=Math.min(.95,Math.sqrt(samples.reduce((v,n)=>v+(n-128)**2,0)/512)/15)
  }
  const round=.3+.28*Math.sin(t*11)
  face.morphTargetInfluences=[Math.max(0,1-Math.abs(t-blink)*13),mouth*(1-round),mouth*round,happy?.7:.14,happy?.42:0,sad?.9:0,sad?.5:0,angry?.55:0,angry?.75:0]
  renderer.render(scene,camera)
}
last=performance.now()/1000-1;next=last+5;blink=last+4
frame(performance.now())
desk.ready()
