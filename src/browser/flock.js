// Identical formation in physical desktop pixels and CSS page pixels.
export function flock(cursor, slot, count, size, bounds) {
  const {left,top,right,bottom}=bounds;
  const gap=Math.min(size*.18,18);
  const step=count>1?Math.min(size+gap,(right-left)/(count-1)):0;
  const span=step*(count-1);
  const start=Math.max(left,Math.min(right-span,cursor.x-(span+size)/2));
  const above=cursor.y+gap>bottom;
  const depth=count===3 && slot===1?size*.26:0;
  const y=above?cursor.y-size-gap-depth:cursor.y+gap+depth;
  return {x:start+slot*step,y:Math.max(top,Math.min(bottom,y))};
}
