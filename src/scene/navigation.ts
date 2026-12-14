import { Box3, InstancedMesh, Mesh, Vector3, type Object3D } from 'three';

// One walkable elevation per tile. Slabs, bridge decks, stair treads and the
// raised dais supply the actual floor heights, independent of wall cutaway.
const cell = .25;
const stride = 4096;
const key = (x:number,z:number) => Math.round(x/cell)*stride + Math.round(z/cell);
const radius = .35;
const spacing = .9;
const offsets = [1,-1,stride,-stride,stride+1,stride-1,-stride+1,-stride-1];
type Point = Pick<Vector3,'x'|'y'|'z'>;
type Entry = { id:number; score:number; cost:number };

export class CastleNavigation {
  private floor = new Map<number,Vector3>();

  private traffic = new Map<Vector3,Vector3[]>();

  // Reserve opposing approaches to narrow portals until the first walker
  // clears them. Same-direction traffic can follow with normal separation.
  plan(start:Vector3, goal:Vector3, peers:readonly Point[]) {
    this.traffic.delete(start);
    const path=this.route(start,goal,peers);
    if(!path.length)return path;
    const index=new Map(path.map((p,i)=>[p,i]));
    for(const other of this.traffic.values()){
      let previous=-1;
      for(const p of other){
        const i=index.get(p);
        if(i===undefined)continue;
        if(i<previous)return [];
        previous=i;
      }
    }
    this.traffic.set(start,path);
    return path;
  }

  release(position:Vector3) { this.traffic.delete(position); }

  constructor(root:Object3D) {
    root.updateWorldMatrix(true,true);
    const solids:Box3[] = [];
    root.traverse(mesh => {
      if (!(mesh instanceof Mesh) || mesh instanceof InstancedMesh || mesh.userData.underFloor || !mesh.layers.isEnabled(0) ||
          mesh.material.visible === false || mesh.material.opacity === 0) return;
      const geometry = mesh.geometry;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      const bounds = geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld);
      if (mesh.userData.walkSurface) {
        // Clip rotated decks to their local footprint.
        const inv = mesh.matrixWorld.clone().invert();
        const local = new Vector3();
        for(let x=Math.ceil(bounds.min.x/cell);x<=bounds.max.x/cell;x++){
          for(let z=Math.ceil(bounds.min.z/cell);z<=bounds.max.z/cell;z++){
            const p = new Vector3(x*cell,bounds.max.y,z*cell);
            local.copy(p).applyMatrix4(inv);
            const {min,max}=geometry.boundingBox!;
            if(local.x>=min.x && local.x<=max.x && local.z>=min.z && local.z<=max.z)
              this.floor.set(key(p.x,p.z),p);
          }
        }
      } else if (geometry.type==='BoxGeometry' || geometry.type==='CylinderGeometry') {
        solids.push(bounds);
      }
    });
    // AABB clearance in the walking band includes benches and desk tops,
    // but ignores carpets, floor trim and the lintels spanning doorways.
    for(const {min,max} of solids){
      for(let x=Math.ceil((min.x-radius)/cell);x<=(max.x+radius)/cell;x++){
        for(let z=Math.ceil((min.z-radius)/cell);z<=(max.z+radius)/cell;z++){
          const id=x*stride+z, p=this.floor.get(id);
          if(p && max.y>p.y+.32 && min.y<p.y+1.55) this.floor.delete(id);
        }
      }
    }
  }

  walkable(p:Point) {
    const tile=this.floor.get(key(p.x,p.z));
    return !!tile && Math.abs(tile.y-p.y)<.55;
  }

  nearest(p:Point, peers:readonly Point[]=[]) {
    const origin=key(p.x,p.z);
    for(let ring=0;ring<=32;ring++){
      let best:Vector3|undefined, distance=Infinity;
      for(let i=-ring;i<=ring;i++)for(let j=-ring;j<=ring;j++){
        if(Math.max(Math.abs(i),Math.abs(j))!==ring)continue;
        const tile=this.floor.get(origin+i*stride+j);
        if(!tile || Math.abs(tile.y-p.y)>.75 || peers.some(q=>tile.distanceToSquared(q)<spacing**2))continue;
        const d=tile.distanceToSquared(p);
        if(d<distance){best=tile;distance=d;}
      }
      if(best)return best.clone();
    }
  }

  // A* to an authored station. Never cut a blocked corner.
  route(start:Vector3, target:Vector3, peers:readonly Point[]=[]) {
    const dest=this.nearest(target,peers);
    const first=key(start.x,start.z);
    if(!dest || !this.floor.has(first))return [];
    const last=key(dest.x,dest.z);
    const blocked=new Set<number>();
    for(const p of peers){
      const center=key(p.x,p.z);
      for(let x=-4;x<=4;x++)for(let z=-4;z<=4;z++){
        const id=center+x*stride+z;
        if((this.floor.get(id)?.distanceToSquared(p)??Infinity)<spacing**2)blocked.add(id);
      }
    }
    const cost=new Map([[first,0]]), parent=new Map<number,number>();
    const trace=(end:number)=>{
      const path:Vector3[]=[];
      for(let at=end;at!==first;at=parent.get(at)!)path.push(this.floor.get(at)!);
      return path.reverse();
    };
    let closest=first;
    const open:Entry[]=[{id:first,score:0,cost:0}];
    while(open.length){
      const current=open.pop()!;
      const id=current.id;
      if(current.cost!==cost.get(id))continue;
      if(this.floor.get(id)!.distanceToSquared(dest)<this.floor.get(closest)!.distanceToSquared(dest))closest=id;
      if(id===last)return trace(id);
      const p=this.floor.get(id)!;
      const allowed=(k:number)=>!blocked.has(k)&&Math.abs((this.floor.get(k)?.y??Infinity)-p.y)<.55;
      for(const step of offsets){
        const n=id+step;
        if(!allowed(n))continue;
        if(Math.abs(step)!==stride && Math.abs(step)!==1){
          const dx=Math.sign(step)*stride;
          if(!allowed(id+dx)||!allowed(n-dx))continue;
        }
        const q=this.floor.get(n)!;
        const g=current.cost+p.distanceTo(q);
        if(g>=(cost.get(n)??Infinity))continue;
        cost.set(n,g);parent.set(n,id);
        const score=g+q.distanceTo(dest);
        let lo=0,hi=open.length;
        while(lo<hi){
          const mid=(lo+hi)>>>1;
          if(open[mid].score>score)lo=mid+1;else hi=mid;
        }
        open.splice(lo,0,{id:n,cost:g,score});
      }
    }
    // A peer may occupy the only approach to a desk. Stop on its
    // reachable side and never choose a substitute across a solid wall.
    if(peers.length && this.floor.get(closest)!.distanceToSquared(dest)<2.25){
      return trace(closest);
    }
    return [];
  }
}

export type Walker = {
  currentPos:Vector3;
  interaction?: { speech?:string; propId?:string };
  detour?:Vector3[];
  retryAt?:number;
};

// Sequential swept checks use the latest position of every other rig.
export function advanceWalker(walker:Walker, next:Vector3, peers:readonly Point[], distance:number){
  const p=walker.currentPos;
  const delta=next.clone().sub(p).clampLength(0,distance);
  const len=delta.lengthSq();
  for(const q of peers){
    const relative=new Vector3().subVectors(q,p);
    const t=len?Math.max(0,Math.min(1,relative.dot(delta)/len)):0;
    if(relative.addScaledVector(delta,-t).lengthSq()<.8**2)return false;
  }
  p.add(delta);
  return true;
}
