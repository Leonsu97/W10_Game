import * as T from 'three';
import {mergeGeometries} from './BufferGeometryUtils.js';
import {roomObstacles,stations,EXIT,LENGTH,ALTAR} from './world.js?v=5';

// One world, one camera and one depth buffer: props, characters and shadows
// all occupy the same coordinates as the collision simulation.
export class CinematicStage{
 constructor(canvas){
  this.canvas=canvas;this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});
  this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=T.PCFSoftShadowMap;
  this.renderer.outputColorSpace=T.SRGBColorSpace;this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.35;
  this.scene=new T.Scene();this.scene.background=new T.Color('#101b25');this.scene.fog=new T.Fog('#101b25',20,48);
  this.viewHeight=16.5;this.camera=new T.OrthographicCamera(-8,8,8,-8,.1,80);this.lastX=1;this.face=-Math.PI/2;
  this.materials={};this.rooms=[];this.doors=[];this.gates=[];this.markers=[];this.badges=[];this.keys=[];this.roomArt=[];
  this.scene.add(new T.HemisphereLight(0x9bb5cc,0x28201c,.8));
  this.moon=new T.DirectionalLight(0x8eb9eb,1.2);this.moon.position.set(9,9,-4);this.scene.add(this.moon);
  this.keyLight=new T.SpotLight(0xffd39a,95,24,.65,.65,1.6);this.keyLight.castShadow=true;this.keyLight.shadow.mapSize.set(2048,2048);this.keyLight.shadow.bias=-.0004;this.keyLight.shadow.normalBias=.025;this.scene.add(this.keyLight,this.keyLight.target);
  this.rim=new T.PointLight(0x9ccfff,12,13,2);this.scene.add(this.rim);
 }
 material(name,color,kind='wood',metal=0){
  if(this.materials[name])return this.materials[name];
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const c=canvas.getContext('2d');c.fillStyle=color;c.fillRect(0,0,256,256);
  let seed=19;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<1100;i++){const a=rand()*.1;c.strokeStyle=`rgba(${rand()>.5?'234,207,161':'12,16,18'},${a})`;c.lineWidth=rand()*2+.3;const x=rand()*256,y=rand()*256;c.beginPath();c.moveTo(x,y);c.lineTo(x+(kind==='wood'?rand()*100:rand()*3),y+rand()*3);c.stroke();}
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.anisotropy=4;
  return this.materials[name]=new T.MeshStandardMaterial({color:0xffffff,map:texture,bumpMap:texture,bumpScale:kind==='wood'?.006:.012,roughness:metal?.42:.82,metalness:metal});
 }
 wovenRug(){
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=512;const c=canvas.getContext('2d');c.fillStyle='#392321';c.fillRect(0,0,1024,512);
  for(const [inset,color,width] of [[12,'#9a805a',5],[25,'#203e40',15],[40,'#af9062',3],[58,'#796448',2]]){c.strokeStyle=color;c.lineWidth=width;c.strokeRect(inset,inset,1024-2*inset,512-2*inset);}
  const flower=(x,y,r)=>{c.save();c.translate(x,y);for(let i=0;i<8;i++){c.rotate(Math.PI/4);c.fillStyle=i%2?'#82734f':'#40615c';c.beginPath();c.ellipse(r*.45,0,r*.5,r*.16,0,0,7);c.fill();}c.fillStyle='#b2996c';c.beginPath();c.arc(0,0,r*.17,0,7);c.fill();c.restore();};
  for(let x=85;x<960;x+=80)for(let y=88;y<440;y+=65)flower(x+(Math.floor(y/65)%2)*25,y,22);
  for(let x=30;x<1000;x+=26){flower(x,26,9);flower(x,486,9);}for(let y=54;y<480;y+=26){flower(26,y,9);flower(998,y,9);}
  for(let i=0;i<512;i++){c.fillStyle=i%2?'#dfc58c0b':'#0808071c';c.fillRect(0,i,1024,1);}const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(4,4);return map;
 }
 box(parent,x,y,z,w,h,d,mat){
  let geometry;
  if(Math.min(w,h,d)>.09&&Math.max(w,h,d)<3.5){
   const bevel=Math.min(.025,Math.min(w,h,d)*.12),shape=new T.Shape();shape.moveTo(-w/2+bevel,-h/2+bevel);shape.lineTo(w/2-bevel,-h/2+bevel);shape.lineTo(w/2-bevel,h/2-bevel);shape.lineTo(-w/2+bevel,h/2-bevel);shape.closePath();
   geometry=new T.ExtrudeGeometry(shape,{depth:d-2*bevel,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:2,steps:1});geometry.translate(0,0,-d/2+bevel);
  }else geometry=new T.BoxGeometry(w,h,d);
  const m=new T.Mesh(geometry,mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;parent.add(m);return m;
 }
 sphere(parent,x,y,z,r,mat,scale=[1,1,1]){const m=new T.Mesh(new T.SphereGeometry(r,16,12),mat);m.position.set(x,y,z);m.scale.set(...scale);m.castShadow=m.receiveShadow=true;parent.add(m);return m;}
 rod(parent,a,b,r,mat){const va=new T.Vector3(...a),vb=new T.Vector3(...b),m=new T.Mesh(new T.CylinderGeometry(r,r,va.distanceTo(vb),10),mat);m.position.copy(va).add(vb).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),vb.sub(va).normalize());m.castShadow=true;parent.add(m);return m;}
 label(parent,text,x,y,z){const cv=document.createElement('canvas');cv.width=512;cv.height=96;const c=cv.getContext('2d');c.fillStyle='#132128ee';c.fillRect(0,0,512,96);c.strokeStyle='#bca478';c.strokeRect(3,3,506,90);c.fillStyle='#f4e2bb';c.font='28px Microsoft JhengHei';c.textAlign='center';c.fillText(text,256,60);const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;const mesh=new T.Mesh(new T.PlaneGeometry(2.0,.375),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));mesh.position.set(x,y,z);parent.add(mesh);return mesh;}
 makeRoom(level){
  const room=new T.Group();this.scene.add(room);this.rooms.push(room);
  this.gates[level]=[];this.markers[level]=[];this.badges[level]=[];
  // Keep the hand-painted reference in a shared orthographic screen plane.
  // This removes perspective parallax between the artwork and moving characters.
  const roomWidth=LENGTH+1,roomHeight=roomWidth/3,edgeWidth=8,floorHeight=6,topHeight=1.5;
  const floorY=roomHeight*.30-.78,roomBottom=floorY-roomHeight/2,roomTop=floorY+roomHeight/2;
  const roomMap=this.roomArt[level],backdropMaterial=new T.MeshBasicMaterial({map:roomMap,toneMapped:false});
  const addPatch=(w,h,x,y,u0,u1,v0,v1,order)=>{
   const geometry=new T.PlaneGeometry(w,h),uv=geometry.attributes.uv;
   for(let i=0;i<uv.count;i++){uv.setXY(i,u0+(u1-u0)*uv.getX(i),v0+(v1-v0)*uv.getY(i));}uv.needsUpdate=true;
   const mesh=new T.Mesh(geometry,backdropMaterial);mesh.position.set(x,y,-4.2);mesh.renderOrder=order;room.add(mesh);
  };
  addPatch(roomWidth,roomHeight,LENGTH/2,floorY,0,1,0,1,-10);
  const leftX=LENGTH/2-roomWidth/2-edgeWidth/2,rightX=LENGTH/2+roomWidth/2+edgeWidth/2;
  addPatch(edgeWidth,roomHeight,leftX,floorY,0,0,0,1,-11);
  addPatch(edgeWidth,roomHeight,rightX,floorY,1,1,0,1,-11);
  const floorCenter=roomBottom-floorHeight/2,topCenter=roomTop+topHeight/2;
  addPatch(roomWidth,floorHeight,LENGTH/2,floorCenter,0,1,0,.15,-9);
  addPatch(edgeWidth,floorHeight,leftX,floorCenter,0,0,0,.15,-9);
  addPatch(edgeWidth,floorHeight,rightX,floorCenter,1,1,0,.15,-9);
  addPatch(roomWidth,topHeight,LENGTH/2,topCenter,0,1,.85,1,-9);
  addPatch(edgeWidth,topHeight,leftX,topCenter,0,0,.85,1,-9);
  addPatch(edgeWidth,topHeight,rightX,topCenter,1,1,.85,1,-9);
  for(const [i,q] of stations[level].entries()){
   // A restrained brass marker replaces the duplicate wood console and gate.
   const canvas=document.createElement('canvas');canvas.width=canvas.height=192;
   const c=canvas.getContext('2d'),glow=c.createRadialGradient(96,96,28,96,96,94);
   glow.addColorStop(0,'rgba(255,215,145,.94)');glow.addColorStop(.45,'rgba(189,133,62,.74)');glow.addColorStop(1,'rgba(189,133,62,0)');
   c.fillStyle=glow;c.fillRect(0,0,192,192);c.beginPath();c.arc(96,96,46,0,Math.PI*2);c.fillStyle='#27202bbd';c.fill();
   c.lineWidth=5;c.strokeStyle='#efd39b';c.stroke();c.beginPath();c.arc(96,96,37,0,Math.PI*2);c.lineWidth=1.5;c.strokeStyle='#bd965e';c.stroke();
   c.fillStyle='#f7e4bd';c.font='bold 45px Georgia,serif';c.textAlign='center';c.textBaseline='middle';c.fillText(String(i+1),96,96);
   const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
   const badge=new T.Mesh(new T.PlaneGeometry(.56,.56),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false,side:T.DoubleSide}));
   badge.position.set(q.x,1.55,-4.0);badge.renderOrder=2;room.add(badge);this.badges[level].push(badge);
   const lampMat=new T.MeshStandardMaterial({color:0xffd393,emissive:0xe6a852,emissiveIntensity:1.25,metalness:.45,roughness:.28});
   const marker=this.sphere(room,q.x,1.55,-3.9,.07,lampMat);this.markers[level].push(marker);
   const halo=new T.Mesh(new T.TorusGeometry(.22,.012,8,32),new T.MeshStandardMaterial({color:0xe6c48d,emissive:0x805021,emissiveIntensity:.4,metalness:.7,roughness:.3}));
   halo.position.set(q.x,1.55,-3.88);room.add(halo);
   const gate=new T.Group();this.gates[level].push(gate);
   const light=new T.PointLight(0xffc77f,2.2,2.5,2);light.position.set(q.x,1.55,-3.7);room.add(light);
  }
  // The backdrop has the door and cabinets already; keep only a small animated key.
  const brass=new T.MeshStandardMaterial({color:0xf0ca83,emissive:0xa66a26,emissiveIntensity:.7,metalness:.82,roughness:.22});
  const key=new T.Group();key.position.set(ALTAR,.76,-3.8);
  const ring=new T.Mesh(new T.TorusGeometry(.15,.028,10,32),brass);key.add(ring);
  const stem=new T.Mesh(new T.CylinderGeometry(.023,.023,.32,12),brass);stem.position.set(.02,-.22,0);key.add(stem);
  const tooth=new T.Mesh(new T.BoxGeometry(.14,.045,.06),brass);tooth.position.set(.085,-.33,0);key.add(tooth);
  room.add(key);this.keys[level]=key;
  this.doors[level]=new T.Group();
 }
 async load(progress){
  const textures=new T.TextureLoader();let loaded=0;const tick=()=>progress(++loaded);
  this.roomArt=await Promise.all(['room-cinematic.jpg','room2-cinematic.jpg'].map(async file=>{const map=await textures.loadAsync(new URL(`./${file}?v=10`,import.meta.url).href);map.colorSpace=T.SRGBColorSpace;map.anisotropy=Math.min(8,this.renderer.capabilities.getMaxAnisotropy());map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;tick();return map;}));
  this.makeRoom(0);this.makeRoom(1);
  // Preserve the approved knitted-cloak character, in the world's depth buffer.
  // Cutout alpha (not blending) keeps boots opaque behind glass and in fog.
  const atlas=await new T.TextureLoader().loadAsync(new URL('./child-walk.png?v=7',import.meta.url).href);tick();
  atlas.colorSpace=T.SRGBColorSpace;atlas.magFilter=T.LinearFilter;atlas.minFilter=T.LinearFilter;atlas.generateMipmaps=false;
  const material=new T.MeshBasicMaterial({map:atlas,alphaTest:.5,alphaToCoverage:true,side:T.DoubleSide,toneMapped:false,color:0xe4e8e9});
  const model=new T.Group(),portrait=new T.Mesh(new T.PlaneGeometry(1,1),material);model.add(portrait);portrait.castShadow=true;
  portrait.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:atlas,alphaTest:.5,side:T.DoubleSide});
  const idle=await new T.TextureLoader().loadAsync(new URL('./child-cinematic.png?v=7',import.meta.url).href);idle.colorSpace=T.SRGBColorSpace;tick();
  this.child={model,portrait,atlas,idle};this.scene.add(model);
  const cv=document.createElement('canvas');cv.width=cv.height=64;const context=cv.getContext('2d'),gradient=context.createRadialGradient(32,32,0,32,32,32);gradient.addColorStop(0,'rgba(0,0,0,.48)');gradient.addColorStop(1,'rgba(0,0,0,0)');context.fillStyle=gradient;context.fillRect(0,0,64,64);
  this.contact=new T.Mesh(new T.PlaneGeometry(.85,.48),new T.MeshBasicMaterial({map:new T.CanvasTexture(cv),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));this.contact.rotation.x=-Math.PI/2;this.scene.add(this.contact);
  const enemyAtlas=await new T.TextureLoader().loadAsync(new URL('./warden-walk.png?v=8',import.meta.url).href);tick();enemyAtlas.colorSpace=T.SRGBColorSpace;enemyAtlas.minFilter=T.LinearFilter;enemyAtlas.generateMipmaps=false;
  const enemyMaterial=material.clone();enemyMaterial.map=enemyAtlas;
  const enemyModel=new T.Group(),enemyPortrait=new T.Mesh(new T.PlaneGeometry(1,1),enemyMaterial);enemyPortrait.castShadow=true;enemyPortrait.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:enemyAtlas,alphaTest:.5,side:T.DoubleSide});enemyModel.add(enemyPortrait);this.scene.add(enemyModel);this.enemy={model:enemyModel,portrait:enemyPortrait};
  this.enemyContact=this.contact.clone();this.enemyContact.material=this.contact.material.clone();this.enemyContact.scale.set(1.4,1.4,1);this.scene.add(this.enemyContact);this.resize();
 }
 floorPoint(x,y){const ray=new T.Raycaster();ray.setFromCamera(new T.Vector2(x/innerWidth*2-1,-y/innerHeight*2+1),this.camera);const point=new T.Vector3();if(!ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),-.06),point))return null;point.x=T.MathUtils.clamp(point.x,.5,LENGTH);point.z=T.MathUtils.clamp(point.z,.9,3.1);return point;}
 resize(){this.renderer.setSize(innerWidth,innerHeight,false);const halfH=this.viewHeight/2,halfW=halfH*innerWidth/innerHeight;this.camera.left=-halfW;this.camera.right=halfW;this.camera.top=halfH;this.camera.bottom=-halfH;this.camera.updateProjectionMatrix();}
 draw({player,warden,state,time,active,started,paused,reduced,doorTime=0}){
  const level=state.stage||0;this.rooms.forEach((r,i)=>r.visible=i===level);
  const px=started?player.position.x:4,cx=Math.max(2.8,Math.min(29,px+1.9));
  // A shared side-on camera, with only a shallow downward pitch for lane depth.
  // Never rotate individual portraits toward the camera: that twists their feet
  // away from the world's walking axis and gives each actor a different view.
  this.camera.position.set(cx,2.8,11.4);this.camera.lookAt(cx,1.55,1.15);
  this.keyLight.position.set(px-2,5.7,4);this.keyLight.target.position.set(px+1,0,1.6);this.rim.position.set(px+2,3,-1);
  const delta=player.position.x-this.lastX;if(Math.abs(delta)>.001)this.face=delta>0?-Math.PI/2:Math.PI/2;this.lastX=player.position.x;
  const walking=started&&!paused&&!reduced&&active<0&&player.userData.walking&&player.userData.grounded;
  const frame=walking?Math.floor((player.userData.walkDistance||0)*5)%6:1;
  const edges=[0,400,722,1074,1492,1805,2172],anchors=[180,545,903,1268,1630,1985];
  const left=edges[frame],right=edges[frame+1],height=1.86,scale=height/674,direction=this.face<0?1:-1;
  const portrait=this.child.portrait;portrait.scale.set((right-left)*scale,height,1);portrait.position.set(((left+right)/2-anchors[frame])*scale*direction,height/2,0);
  const uv=portrait.geometry.attributes.uv,u0=(direction>0?left:right)/2172,u1=(direction>0?right:left)/2172;
  uv.setXY(0,u0,1-22/724);uv.setXY(1,u1,1-22/724);uv.setXY(2,u0,1-696/724);uv.setXY(3,u1,1-696/724);uv.needsUpdate=true;
  const map=walking?this.child.atlas:this.child.idle;portrait.material.map=map;portrait.customDepthMaterial.map=map;
  if(!walking){portrait.scale.set(height*this.child.idle.image.width/this.child.idle.image.height,height,1);portrait.position.x=0;uv.setXY(0,direction>0?0:1,1);uv.setXY(1,direction>0?1:0,1);uv.setXY(2,direction>0?0:1,0);uv.setXY(3,direction>0?1:0,0);}
  this.child.model.position.copy(player.position);this.child.model.scale.y=player.scale.y;
  if(!started)this.child.model.position.set(4,.06,2);
  this.child.model.rotation.y=0;
  this.contact.position.set(this.child.model.position.x,.067,this.child.model.position.z);this.contact.material.opacity=Math.max(.12,1-Math.max(0,player.position.y-.06)*.65);
  this.canvas.dataset.character='original-knit-cloak';this.canvas.dataset.walkFrame=walking?String(frame):'idle';this.canvas.dataset.facing=direction>0?'right':'left';
  const enemyDirection=warden.userData.facing||1;
  const enemyFrame=reduced?1:Math.floor((warden.userData.walkDistance||0)*2.8)%6;
  const ew=2172/6,eh=608,enemyHeight=2.85,es=enemyHeight/eh,ep=this.enemy.portrait;
  ep.scale.set(ew*es,enemyHeight,1);ep.position.set(0,enemyHeight/2,0);
  // The source patrol sheet faces LEFT; the hero sheet faces RIGHT.
  const a=enemyFrame/6,b=(enemyFrame+1)/6,euv=ep.geometry.attributes.uv;
  const eu0=enemyDirection>0?b:a,eu1=enemyDirection>0?a:b;
  euv.setXY(0,eu0,1-74/724);euv.setXY(1,eu1,1-74/724);euv.setXY(2,eu0,1-682/724);euv.setXY(3,eu1,1-682/724);euv.needsUpdate=true;
  this.enemy.model.position.copy(warden.position);this.enemy.model.rotation.y=0;this.enemy.model.visible=started;
  this.enemyContact.position.set(warden.position.x,.068,warden.position.z);this.enemyContact.visible=started;
  this.canvas.dataset.warden='original-long-dress';this.canvas.dataset.wardenFacing=enemyDirection>0?'right':'left';this.canvas.dataset.wardenFrame=String(enemyFrame);this.canvas.dataset.view='shared-side-view';
  for(let i=0;i<3;i++){const done=state.clues[level][i];this.gates[level][i].position.y=done?3:0;this.markers[level][i].material.color.set(done?0x7ee6a5:0xffc568);this.markers[level][i].material.emissive.set(done?0x30a060:0xffa640);this.badges[level][i].visible=!done;}
  this.doors[level].rotation.y=-Math.min(1,doorTime/.95)*Math.PI*.55;this.keys[level].visible=!state.keys[level];this.keys[level].rotation.y=reduced?0:time;
  this.renderer.render(this.scene,this.camera);this.canvas.dataset.renderer='webgl-3d';this.canvas.dataset.drawCalls=this.renderer.info.render.calls;
 }
}
