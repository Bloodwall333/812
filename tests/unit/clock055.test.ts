import {expect,it} from 'vitest';
import {resumeClocks,elapsedSeconds} from '../../src/lib/calistenia/clock';
it('preserva descanso, isometria e duração ao retomar',()=>{expect(resumeClocks({until:90000,hold:10000,began:5000},30000,60000)).toEqual({until:120000,hold:40000,began:35000});expect(elapsedSeconds(40000,60000)).toBe(20);expect(resumeClocks({until:0,hold:0,began:5000},30000,60000)).toEqual({until:0,hold:0,began:35000});});
it('não produz duração negativa',()=>expect(elapsedSeconds(60000,10000)).toBe(0));
