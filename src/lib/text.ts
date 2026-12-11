/** pt-BR count label: pl(1,'nota','notas') → "1 nota", pl(1200,'ml','ml') → "1.200 ml". */
export const pl = (n: number, one: string, many: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? one : many}`;
