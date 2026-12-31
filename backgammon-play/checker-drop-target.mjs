// A legal destination is its existing triangle OR a visible checker on that point.
// Cache geometry at drag start; pointer motion never forces layout for every checker.
export function checkerDropZones(pieces,markers,key){
 const byPoint=new Map(Array.from(markers,marker=>[Number(marker.dataset[key]),marker]));
 return Array.from(pieces.querySelectorAll('.checker[data-drop-point]')).flatMap(node=>{
  const r=node.getBoundingClientRect(),rx=r.width/2,ry=r.height/2;
  if(!rx||!ry)return [];
  const point=Number(node.dataset.dropPoint);
  return [{cx:r.left+rx,cy:r.top+ry,rx,ry,marker:byPoint.get(point)||null}];
 });
}
export function checkerDropHit(zones,x,y){
 let closest=null,best=Infinity;
 for(const z of zones||[]){
  const d=((x-z.cx)/z.rx)**2+((y-z.cy)/z.ry)**2;
  if(d<=1&&d<best){closest=z;best=d;}
 }
 return closest?{hit:true,marker:closest.marker}:{hit:false,marker:null};
}
