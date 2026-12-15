import {expect,it} from 'vitest';
import {exerciseVariations,levelFromTest} from '../../src/lib/calistenia/profile';
it('calibra níveis e rejeita valores negativos ou inválidos',()=>{expect(levelFromTest([12,4,12,30,60])).toEqual({empurrada:2,puxada:1,pernas:2,core:2});expect(levelFromTest([-3,NaN,0,Infinity,-1])).toEqual({empurrada:0,puxada:0,pernas:0,core:0});});
it('liga apenas variações reais do catálogo',()=>{expect(exerciseVariations('Pushups')).toEqual({easier:'Incline_Push-Up',harder:'Push-Ups_-_Close_Triceps_Position'});expect(exerciseVariations('unknown')).toEqual({});});
