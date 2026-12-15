let grace=0;
export function noteResume(){grace=performance.now()+3000}
export function resuming(){return performance.now()<grace}
