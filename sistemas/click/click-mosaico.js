import { THREE } from "./vendor/click-deps.js";
import { centerClickMount } from "./click-geometria.js";
import { segment } from "./click-movimento.js";

const pitch = .0375;
const lengths = [0,56,94,132,170];
const slot = (sku, { white=false, cells=1, turn=0, grille=false }={}) => ({ sku,white,cells,turn,grille });
const face = (white=false) => slot("MD1912PT",{white});
const optic = (white=false) => slot("MD1910PT",{white,grille:true});
const orbital = (turn,grille=true) => slot("MS1915PT",{turn,grille});
const aimable = (white=false,turn=0) => slot("MS1914PT",{white,turn});
const blank = () => slot("MT1918PT");

// Faceplate coordinates in millimeters, read left to right or top to bottom.
const compositions = [
  { x:56,y:0,n:4,white:true, parts:[orbital(0),slot("MD1913PT",{cells:2}),orbital(3)] },
  { x:56,y:112,n:3, parts:[orbital(3,false),blank(),orbital(2,false)] },
  { x:0,y:0,n:4,vertical:true,white:true, parts:[face(true),slot("MD1916PT",{cells:2,white:true}),face(true)] },
  { x:226,y:0,n:1,white:true, parts:[optic(true)] },
  { x:56,y:56,n:2,white:true, parts:[aimable(true,1),aimable(true,1)] },
  { x:0,y:170,n:1, parts:[optic()] },
  { x:132,y:170,n:2,white:true, parts:[optic(),optic()] },
  { x:226,y:56,n:3,vertical:true, parts:[aimable(),blank(),aimable(false,2)] },
  { x:0,y:226,n:4,white:true, parts:[aimable(false,1),face(),aimable(false,1),face()] },
  { x:170,y:226,n:1, parts:[orbital(2)] },
  { x:226,y:188,n:2,vertical:true,white:true, parts:[slot("MD1913PT",{cells:2,white:true})] },
];

const yAxis = new THREE.Vector3(0,1,0);
const toMeters = (value) => value*.001002;

function makeGrille(outer,seatY) {
  const r=.00213;
  const half=.00015;
  const vertices=[];
  const indices=[];
  const edges=new Set();
  const strides=Array.from({length:6},(_,i)=>[r*Math.cos(Math.PI*i/3),r*Math.sin(Math.PI*i/3)]);

  function addEdge(a,b) {
    const key=[a,b].map((v)=>v.map((n)=>Math.round(n*1e7)).join(",")).sort().join("|");
    if (edges.has(key)) return;
    edges.add(key);
    const dx=b[0]-a[0], dz=b[1]-a[1];
    const magnitude=dx*dx+dz*dz;
    const mid=(a[0]*dx+a[1]*dz)/magnitude;
    const chord=mid*mid-(a[0]**2+a[1]**2-outer**2)/magnitude;
    if (chord<=0) return;
    const low=Math.max(0,-mid-Math.sqrt(chord));
    const high=Math.min(1,-mid+Math.sqrt(chord));
    if (high<=low) return;
    const offset=vertices.length/3;
    const normal=[-dz*half/Math.sqrt(magnitude),dx*half/Math.sqrt(magnitude)];
    for(const u of [low,high]) for(const face of [[-1,0],[1,0],[1,.00085],[-1,.00085]]) {
      vertices.push(a[0]+u*dx+normal[0]*face[0],seatY+face[1],a[1]+u*dz+normal[1]*face[0]);
    }
    for(const quad of [[0,1,2,3],[4,7,6,5],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]]) {
      const [x,y,z,w]=quad.map((index)=>offset+index);
      indices.push(x,y,z,x,z,w);
    }
  }

  for(let col=-5;col<=5;col++) for(let row=-5;row<=5;row++) {
    const x=1.5*r*col;
    const z=Math.sqrt(3)*r*(row+col/2);
    const points=strides.map(([a,b])=>[x+a,z+b]);
    for(let i=0;i<6;i++) addEdge(points[i],points[(i+1)%6]);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
    color:"#252525",roughness:.51,metalness:.23,side:THREE.DoubleSide,
  }));
  mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}

export function prepareMosaic(parent,copyPart) {
  const group=new THREE.Group();
  group.name="Mosaico Click";
  group.visible=false;
  parent.add(group);
  const grille=makeGrille(.0106,.014);
  const orbitalGrille=makeGrille(.0128,0);
  const orbitalAxis=new THREE.Vector3(.25882,.96593,0).normalize();
  orbitalGrille.position.set(-.00435,-.08184,0).addScaledVector(orbitalAxis,.006);
  orbitalGrille.quaternion.setFromUnitVectors(yAxis,orbitalAxis);
  const mounted=compositions.map(({x,y,n,white,vertical,parts},index)=>{
    const assembly=new THREE.Group();
    assembly.name="Composição "+(index+1);
    assembly.rotation.y=vertical ? Math.PI/2 : 0;
    group.add(assembly);

    const frame=copyPart("MM"+(1918+n)+"PT",{white,mosaic:true});
    if(n===3) frame.position.x=-.00062;
    assembly.add(frame);
    let position=0;
    for(const {sku,white,cells,turn,grille:hasGrille} of parts){
      const mount=new THREE.Group();
      mount.name="Encaixe "+sku;
      mount.position.set((position+cells/2-n/2)*pitch,-.0002,0);
      mount.rotateOnAxis(yAxis,turn*Math.PI/2);
      const module=copyPart(sku,{white,mosaic:true});
      if(hasGrille) module.add((sku==="MS1915PT" ? orbitalGrille : grille).clone());
      mount.add(centerClickMount(module));
      assembly.add(mount);
      position+=cells;
    }
    const center=new THREE.Vector3(
      toMeters(x+(vertical ? 28 : lengths[n]/2)-141),
      0,
      toMeters(141-y-(vertical ? lengths[n]/2 : 28)),
    );
    return {assembly,center,yaw:assembly.rotation.y,side:(x>140 || (x>0 && index%2===1)) ? 1 : -1};
  });

  return {
    draw(progress,space) {
      group.visible=progress>=0;
      if(!group.visible) return 0;
      const count=Math.min(1,progress)*mounted.length;
      mounted.forEach(({assembly,center,yaw,side},index)=>{
        const phase=THREE.MathUtils.clamp(count-index,0,1);
        assembly.visible=phase>0;
        if(!assembly.visible) return;
        const slide=segment(phase,0,.78);
        const seat=segment(phase,.48,1);
        const run=side>0 ? space.rightExit : space.leftExit;
        assembly.position.copy(center)
          .addScaledVector(space.right,side*(run+Math.abs(center.x))*(1-slide))
          .addScaledVector(space.up,.027*Math.sin(Math.PI*slide)**2);
        // Hold the entering group in front of the finished plate until it reaches its slot.
        assembly.position.y-=.147*(1-seat);
        assembly.rotation.set(.14*(1-seat),yaw+.23*side*(1-slide),.12*side*(1-slide));
      });
      return Math.floor(count+1e-7);
    },
  };
}

