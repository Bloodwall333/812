import {useOnline} from '../lib/useOnline';
import { useState } from 'react';
import { Play } from '@phosphor-icons/react/Play';
import { MagnifyingGlass } from '@phosphor-icons/react/MagnifyingGlass';
import { Screen } from '../components/Screen';
import { SearchField, DesignState } from '../components/DesignSystem';
import { square } from '../lib/monitor';
import { isNative } from '../lib/native';

const themes=[
  ['Filosofia','Ideias, ética e existência','filosofia brasileira aula completa Clóvis de Barros','#53443e'],
  ['Netflix','Bastidores e análises','Netflix Brasil análise de séries ensaio em vídeo','#652332'],
  ['Psicologia','Cognição e comportamento','psicologia comportamento humano palestra','#283957'],
  ['Documentários','Histórias brasileiras','documentário brasileiro completo cultura Brasil','#354b42'],
];
export function Clips({active}:{active:boolean}){
  const online=useOnline();
  const [query,set]=useState(''),[error,report]=useState(false);
  const open=(topic:string)=>{
    if(!topic.trim())return;
    if(!isNative){report(true);return;}
    report(false);
    void square.videos({topic:topic.trim()}).catch(()=>report(true));
  };
  return <Screen active={active} title="Clipes" subtitle="Brasil · A partir de 12 minutos" glow="#584b75">
    <form style={{display:'flex',borderRadius:32,background:'#19191d',padding:12}} onSubmit={e=>{e.preventDefault();open(query)}}>
      <SearchField label="Buscar vídeos longos" placeholder="Pesquisar um tema" value={query} onChange={set} maxLength={100}/>
      <button aria-label="Pesquisar vídeos longos" type="submit"><MagnifyingGlass size={22}/></button>
    </form>
    {(!online||error)&&<DesignState kind={online?'error':'offline'} description={online?'Abra no aplicativo Android atualizado para reproduzir.':'Conecte-se para buscar vídeos.'} action={()=>open(query)}/>}
    <p style={{fontSize:13,color:'#aaaab4',lineHeight:1.5}}>Legendas em português quando disponíveis no player.</p>
    {themes.map(([label,description,topic,color])=><button key={label} onClick={()=>open(topic)} style={{display:'flex',justifyContent:'space-between',alignItems:'center',width:'100%',padding:'26px 22px',marginBottom:12,textAlign:'left',borderRadius:26,color:'white',border:'1px solid #ffffff16',background:'linear-gradient(115deg,'+color+',#101013 95%)'}}>
      <span><b style={{display:'block',fontSize:21,marginBottom:5}}>{label}</b><span style={{opacity:.75,fontSize:13}}>{description}</span></span>
      <Play size={21} weight="fill"/>
    </button>)}
  </Screen>;
}
