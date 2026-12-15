export const DOCKS:string[][][];
export const REFRACT:boolean;
export function createDock(host:HTMLElement,tabs:{label:string;icon:string;action?:boolean}[],opts:{onChange:(t:unknown,i:number)=>void}):{el:HTMLElement;destroy():void;select(i:number):void;refresh():void};
