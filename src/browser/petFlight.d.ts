type Point = {x:number;y:number};
export function petFlight(start:Point,velocity:Point,bounds:{
  left:number;right:number;top:number;bottom:number;
},scale?:number):Array<Point & {angle:number;squash:number}>;
