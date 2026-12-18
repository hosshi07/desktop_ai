const {contextBridge,ipcRenderer:ipc}=require('electron')
const api={}
for(const name of ['models','chat','speech','voices','listen','area'])api[name]=(...a)=>ipc.invoke(name,...a)
for(const name of ['move','pass','open','quit','state','ready','playing'])api[name]=(...a)=>ipc.send(name,...a)
for(const name of ['state','loaded','area','preview','hide'])api['on'+name]=fn=>ipc.on(name,(_,data)=>fn(data))
contextBridge.exposeInMainWorld('desk',api)
