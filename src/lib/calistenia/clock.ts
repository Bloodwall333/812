export type Clocks={until:number;hold:number;began:number};
/** Shift only active timestamps; never subtract elapsed pause time from an inactive timer. */
export function resumeClocks(c:Clocks,pausedAt:number,resumedAt:number):Clocks{
 const delta=Math.max(0,resumedAt-pausedAt);return {until:c.until?c.until+delta:0,hold:c.hold?c.hold+delta:0,began:c.began+delta};
}
export function elapsedSeconds(start:number,now:number){return Math.max(0,Math.floor((now-start)/1000));}
