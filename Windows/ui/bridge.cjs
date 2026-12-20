const {ipcRenderer,contextBridge}=require('electron')
contextBridge.exposeInMainWorld('host',{
 call:(action,...args)=>ipcRenderer.invoke('action',action,...args),
 events:cb=>ipcRenderer.on('event',(_,key,value)=>cb(key,value)),
 area:rect=>ipcRenderer.send('area',rect)
})
