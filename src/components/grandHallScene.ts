import * as THREE from 'three';
import type { Agent, AgentWorkTask } from '../shared/types';

function panoramaTexture(width=2048,height=1024){
 const c=document.createElement('canvas');c.width=width;c.height=height;const x=c.getContext('2d')!;
 const sky=x.createLinearGradient(0,0,0,height*.62);sky.addColorStop(0,'#071b3a');sky.addColorStop(.38,'#245b8f');sky.addColorStop(.68,'#e8834f');sky.addColorStop(1,'#ffd38a');x.fillStyle=sky;x.fillRect(0,0,width,height*.62);
 // sun + glow
 const sunX=width*.68,sunY=height*.52;const glow=x.createRadialGradient(sunX,sunY,10,sunX,sunY,360);glow.addColorStop(0,'rgba(255,240,190,.95)');glow.addColorStop(.18,'rgba(255,170,80,.55)');glow.addColorStop(1,'rgba(255,140,60,0)');x.fillStyle=glow;x.fillRect(0,0,width,height*.75);
 x.fillStyle='#fff0bd';x.beginPath();x.arc(sunX,sunY,54,0,Math.PI*2);x.fill();
 // clouds
 x.globalAlpha=.32;for(let i=0;i<28;i++){const cx=(i*173)%width,cy=50+(i*67)%330;x.fillStyle=i%2?'#ffd9b0':'#9fc7e8';x.beginPath();x.ellipse(cx,cy,120+(i%5)*35,13+(i%3)*7,0,0,Math.PI*2);x.fill();}x.globalAlpha=1;
 // distant headland
 x.fillStyle='rgba(10,35,55,.72)';x.beginPath();x.moveTo(0,height*.60);x.lineTo(width*.22,height*.55);x.lineTo(width*.38,height*.60);x.lineTo(0,height*.64);x.fill();
 // ocean
 const sea=x.createLinearGradient(0,height*.60,0,height);sea.addColorStop(0,'#f2a65e');sea.addColorStop(.18,'#39749b');sea.addColorStop(1,'#071f3d');x.fillStyle=sea;x.fillRect(0,height*.60,width,height*.40);
 for(let i=0;i<260;i++){const y=height*.61+((i*47)%380);const len=24+(i%9)*18;const xx=(i*211)%width;x.strokeStyle=i%4?'rgba(190,225,255,.28)':'rgba(255,205,130,.65)';x.lineWidth=1+(i%3);x.beginPath();x.moveTo(xx,y);x.lineTo(xx+len,y+Math.sin(i)*2);x.stroke();}
 // sun reflection path
 for(let i=0;i<90;i++){const y=height*.61+i*4.2;const spread=30+i*2.2;x.strokeStyle=`rgba(255,${190-(i%50)},110,${.65-i*.005})`;x.lineWidth=2;x.beginPath();x.moveTo(sunX-spread+((i*37)%50),y);x.lineTo(sunX+spread-((i*29)%50),y);x.stroke();}
 const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;return tex;
}
function palm(scale=1,dark='#071522'){
 const g=new THREE.Group();const trunkMat=new THREE.MeshStandardMaterial({color:'#2b1d16',roughness:.9});
 const leafMat=new THREE.MeshStandardMaterial({color:dark,roughness:.85,side:THREE.DoubleSide});
 let px=0;for(let i=0;i<7;i++){const seg=new THREE.Mesh(new THREE.CylinderGeometry(.09-i*.006,.12-i*.006,.85,7),trunkMat);px+=i*.055;seg.position.set(px,.42+i*.78,0);seg.rotation.z=-.08;g.add(seg);}
 const top=new THREE.Group();top.position.set(px+.25,5.75,0);
 for(let i=0;i<11;i++){const leaf=new THREE.Mesh(new THREE.ConeGeometry(.16,2.7,5),leafMat);leaf.scale.z=.18;leaf.position.set(Math.cos(i)*.85,.25,Math.sin(i)*.85);leaf.rotation.z=Math.cos(i)*1.15;leaf.rotation.x=-Math.sin(i)*1.15;top.add(leaf);}
 g.add(top);g.scale.setScalar(scale);return g;
}
export interface GrandHallRefs{group:THREE.Group;update:(t:number)=>void}
export function buildGrandHallPanorama(opts:{mobile:boolean;floorMat:THREE.Material;goldMat:THREE.Material;glassMat:THREE.Material;darkMat:THREE.Material}):GrandHallRefs{
 const g=new THREE.Group();const tex=panoramaTexture(opts.mobile?1024:2048,opts.mobile?512:1024);
 const backdropMat=new THREE.MeshBasicMaterial({map:tex});
 const north=new THREE.Mesh(new THREE.PlaneGeometry(110,34),backdropMat);north.position.set(0,10,-38);g.add(north);
 const west=new THREE.Mesh(new THREE.PlaneGeometry(80,30),backdropMat);west.position.set(-42,9,-4);west.rotation.y=Math.PI/2;g.add(west);
 const east=west.clone();east.position.x=42;east.rotation.y=-Math.PI/2;g.add(east);
 // vast outer marble hall / future open floor
 const floor=new THREE.Mesh(new THREE.BoxGeometry(58,.32,42),opts.floorMat);floor.position.set(0,-.43,3);floor.receiveShadow=true;g.add(floor);
 const ledMat=new THREE.MeshBasicMaterial({color:new THREE.Color('#FDE68A').multiplyScalar(1.35)});
 [[0,20.5,54,.12],[0,-15.5,54,.12],[-27,2.5,.12,36],[27,2.5,.12,36],[0,15,34,.09],[-14,17.5,.09,6],[14,17.5,.09,6]].forEach(([x,z,w,d])=>{const s=new THREE.Mesh(new THREE.BoxGeometry(w,.035,d),ledMat);s.position.set(x,-.24,z);g.add(s);});
 // tall panoramic window shell: columns, rails, glass
 const glass=new THREE.Mesh(new THREE.PlaneGeometry(54,11),opts.glassMat);glass.position.set(0,5.5,-15.8);g.add(glass);
 [-27,27].forEach(x=>{const side=new THREE.Mesh(new THREE.PlaneGeometry(37,11),opts.glassMat);side.position.set(x,5.5,2.5);side.rotation.y=Math.PI/2;g.add(side);});
 for(let x=-27;x<=27;x+=4.5){const col=new THREE.Mesh(new THREE.BoxGeometry(.16,11,.16),opts.darkMat);col.position.set(x,5.5,-15.75);g.add(col);}
 [0.1,3.7,7.4,11].forEach(y=>{const rail=new THREE.Mesh(new THREE.BoxGeometry(54,.12,.12),opts.goldMat);rail.position.set(0,y,-15.72);g.add(rail);});
 [-27,27].forEach(x=>{for(let z=-15;z<=20;z+=5){const col=new THREE.Mesh(new THREE.BoxGeometry(.16,11,.16),opts.darkMat);col.position.set(x,5.5,z);g.add(col);} [0.1,5.5,11].forEach(y=>{const rail=new THREE.Mesh(new THREE.BoxGeometry(.12,.12,37),opts.goldMat);rail.position.set(x,y,2.5);g.add(rail);});});
 // warm sunset light entering hall
 const sun=new THREE.DirectionalLight('#ffb36b',opts.mobile?1.5:2.0);sun.position.set(18,13,-30);sun.target.position.set(-4,0,12);g.add(sun,sun.target);
 const warm=new THREE.PointLight('#ffbf78',opts.mobile?1.4:2.2,55,1.4);warm.position.set(0,7,-10);g.add(warm);
 // palms outside + inside future hall
 [[-24,-20,1.25],[-15,-22,1],[-4,-21,1.35],[9,-22,1.05],[21,-20,1.3],[-31,-6,1.2],[31,-4,1.15],[-23,17,.85],[23,17,.85]].forEach(([x,z,s])=>{const p=palm(s);p.position.set(x,-.25,z);g.add(p);});
 // planters in open central/south space, leaving vast free floor
 [[-19,15],[19,15],[-19,20],[19,20]].forEach(([x,z])=>{const box=new THREE.Mesh(new THREE.BoxGeometry(3,.55,1.1),opts.darkMat);box.position.set(x,.02,z);g.add(box);});
 return {group:g,update:(t)=>{tex.offset.x=Math.sin(t*.015)*.004;warm.intensity=(opts.mobile?1.4:2.2)+Math.sin(t*.7)*.08;}};
}
export function drawAgentWorkScreen(canvas:HTMLCanvasElement,agent:Agent,task:AgentWorkTask|undefined,allTasks:AgentWorkTask[]){
 const x=canvas.getContext('2d')!;const w=canvas.width,h=canvas.height;
 const grad=x.createLinearGradient(0,0,w,h);grad.addColorStop(0,'#061426');grad.addColorStop(1,'#0b2d4a');x.fillStyle=grad;x.fillRect(0,0,w,h);
 x.fillStyle='#f3d27a';x.fillRect(0,0,w,5);
 x.fillStyle='#fff';x.font='700 25px system-ui';x.fillText(`${agent.codeNumber??''} ${agent.name}`,18,38);
 x.fillStyle='#9fd8ff';x.font='600 16px system-ui';x.fillText(`${agent.role} · ${agent.department}`,18,62);
 const status=task?.status??'IN_CODA';x.fillStyle=status==='COMPLETATO'?'#4ade80':status==='IN_CORSO'?'#fbbf24':status.includes('BLOCCATO')?'#fb7185':'#93c5fd';
 x.font='800 18px system-ui';x.fillText(`${task?.kind??'LAVORO'} · ${status}`,18,94);
 const wrap=(text:string,y:number,max=5)=>{const words=text.replace(/\s+/g,' ').split(' ');let line='',lines=0;x.font='16px ui-monospace,monospace';x.fillStyle='#e2e8f0';for(const word of words){if((line+' '+word).length>58){x.fillText(line,18,y);y+=21;line=word;if(++lines>=max)break;}else line=line?line+' '+word:word;}if(line&&lines<max)x.fillText(line,18,y);return y+24;};
 let y=wrap(task?.title??agent.currentTask,124,2);
 y=wrap(task?.output??task?.input??agent.currentTask,y+4,6);
 x.fillStyle='#f3d27a';x.font='700 15px system-ui';x.fillText('PROVA',18,Math.min(h-48,y+8));
 x.fillStyle='#cbd5e1';x.font='14px system-ui';x.fillText((task?.proof.join(' · ')||'in attesa esecuzione server').slice(0,76),18,Math.min(h-24,y+32));
 const mine=allTasks.filter(t=>t.agentId===agent.id);x.fillStyle='#94a3b8';x.font='13px system-ui';x.fillText(`coda ${mine.filter(t=>t.status==='IN_CODA').length} · fatti ${mine.filter(t=>t.status==='COMPLETATO').length} · click PC = lavoro vero`,18,h-8);
}
