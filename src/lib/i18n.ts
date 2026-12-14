/**
 * Language: Portuguese (the source text) or English.
 * The app is written in Portuguese; in English mode one translator runs over the interface:
 * every text node and the aria-label / placeholder / title / alt attributes are looked up in the
 * dictionary below (exact text first, then templates with numbers or names inside).
 * Anything people write (chat, notes, comments, posts, video titles) sits inside [translate="no"]
 * and is never touched. Code that builds text outside the page (notifications) calls t().
 */

export type Lang = 'pt' | 'en';
export type LangPref = Lang | 'auto';
const KEY = 'misanthropy.lang';
const CHOICE = '812.language.explicit.v2';

export const langPref = (): LangPref => {
  try {
    const choice=localStorage.getItem(CHOICE);
    if(choice==='pt'||choice==='en')return choice;
    // Ignore preferences saved before this language screen revision; never infer from device locale.
    if(localStorage.getItem(KEY)!=='pt')localStorage.setItem(KEY,'pt');
  } catch { /* Portuguese remains the default even without storage */ }
  return 'pt';
};
// Portuguese unless English was chosen in Ajustes: a phone set to English must not flip the app
export const lang: Lang = (() => { try { return langPref() === 'en' ? 'en' : 'pt'; } catch { return 'pt'; } })();
/** locale for dates and numbers */
export const LOC = lang === 'en' ? 'en-US' : 'pt-BR';
/** Switching language reloads the app: every screen, date and number comes back in the new language. */
export function setLang(p: LangPref) {
  const choice=p==='en'?'en':'pt';
  localStorage.setItem(CHOICE,choice);
  localStorage.setItem(KEY,choice);
  location.reload();
}

/* ───────── dictionary (Portuguese → English) ───────── */
const EN: Record<string, string> = {
  'Laboratório de vidro · experimental': 'Glass laboratory · experimental', 'Sem conexão': 'Offline', 'Não foi possível carregar': 'Unable to load', 'Nada por aqui': 'Nothing here', 'Começar': 'Get started', 'Refração da dock e da lente': 'Dock and lens refraction', 'Dispersão da lente em movimento': 'Moving lens dispersion', 'Sem desfoque': 'No blur', 'Ampliação no modo compatível': 'Magnification in compatibility mode',
  'Canal de atualização': 'Update channel', 'Estável': 'Stable', 'Beta': 'Beta', 'Beta recebe a versão após os testes automáticos; Estável só depois de promovida.': 'Beta receives versions after automated tests; Stable only after promotion.', 'Novidades da versão': 'What’s new',
  // navigation
  'Documentos': 'Documents', 'Consulta documental': 'Document research', 'Consultar fontes': 'Search sources', 'Fontes consultadas': 'Sources consulted', 'Resultados': 'Results', 'Cronologia': 'Timeline', 'Catálogo': 'Catalogue', 'Projetos': 'Projects', 'Notas de análise': 'Research notes', 'Mais recentes': 'Newest first', 'Mais antigos': 'Oldest first', 'Todas as fontes': 'All sources', 'Exportar PDF': 'Export PDF', 'Voltar aos cartões': 'Back to cards',
  'Hoje': 'Today', 'Ontem': 'Yesterday', 'Treino': 'Training', 'Chat': 'Chat', 'Clipes': 'Clips', 'Looksmax': 'Looksmax', 'Notas': 'Notes', 'Perfil': 'Profile',
  'Navegação': 'Navigation', 'Abrir navegação': 'Open navigation', 'Ação rápida': 'Quick action', 'Ajustes': 'Settings', 'Voltar': 'Back', 'Fechar': 'Close',
  // generic
  'Cancelar': 'Cancel', 'Mais tarde': 'Later', 'Tentar de novo': 'Try again', 'Instalar': 'Install', 'Atualizando': 'Updating', 'Atualizar': 'Update',
  'Abrir': 'Open', 'Salvar': 'Save', 'Salvo': 'Saved', 'Apagar': 'Delete', 'Apagar tudo': 'Delete all', 'Remover': 'Remove', 'Removido': 'Removed', 'Editar': 'Edit',
  'Copiar': 'Copy', 'Copiado': 'Copied', 'Compartilhar': 'Share', 'Limpar': 'Clear', 'Ver': 'View', 'Nada': 'Nothing', 'Novo': 'New', 'Nome': 'Name', 'Dia': 'Day',
  'Semana': 'Week', 'Data': 'Date', 'Cor': 'Color', 'Outro': 'Other', 'Outra': 'Other', 'Desfazer': 'Undo', 'Restaurar': 'Restore', 'Importar': 'Import', 'Enviar': 'Send',
  'Registrar': 'Log', 'Recarregar': 'Reload', 'Refazer': 'Redo', 'Colar': 'Paste', 'Pesquisar': 'Search', 'Pesquisa': 'Research', 'Mover': 'Move', 'OK': 'OK',
  'Fixar': 'Pin', 'Desafixar': 'Unpin', 'Marcar': 'Mention', 'Anexar': 'Attach', 'Galeria': 'Gallery', 'Câmera': 'Camera', 'Foto': 'Photo', 'Áudio': 'Audio',
  'vídeo': 'video', 'áudio': 'audio', 'Vídeo': 'Video', 'Escrever': 'Write', 'Mostrar menos': 'Show less', 'Diminuir': 'Decrease', 'Aumentar': 'Increase',
  'Concluir': 'Complete', 'Desmarcar': 'Uncheck', 'Escolher data': 'Pick a date', 'Lista': 'List', 'Bloco': 'Notebook', 'Geral': 'General', 'Fontes': 'Sources',
  'Falhou': 'Failed', 'Tempo esgotado': 'Timed out', 'Escreva algo': 'Write something', 'sem conexão': 'offline', 'agora': 'now', 'às': 'at',
  'Não deu:': 'Failed:', 'Tudo': 'All', 'Seção': 'Section', 'Temas': 'Topics', 'Tema': 'Topic', 'Postar': 'Post', 'Postado': 'Posted', 'Legenda': 'Caption',
  // errors / diagnostics
  'Diagnóstico': 'Diagnostics', 'Nenhum erro registrado. Tudo limpo.': 'No errors logged. All clear.', '· enviado para correção': '· sent for fixing',
  'Exportar JSON': 'Export JSON', 'Log em JSON': 'JSON log', 'Histórico': 'History', 'Exportar todos': 'Export all', 'Limpar registro': 'Clear log', 'Registro limpo': 'Log cleared',
  'Esta tela falhou.': 'This screen failed.', 'Seus dados estão salvos.': 'Your data is safe.', 'Não consegui salvar:': "Couldn't save:", 'Algo quebrou.': 'Something broke.',
  'Erro no app': 'App error', 'Operação falhou': 'Operation failed', 'Tela quebrou': 'Screen broke', 'Lentidão no servidor': 'Slow server', 'Falha de conexão': 'Connection failed',
  'Travada na interface': 'Interface freeze', 'Chat ao vivo caiu': 'Live chat dropped', 'sem mensagem': 'no message',
  'Um trecho do código quebrou. Nada do que você salvou foi perdido; se algo parou de responder, feche e abra a tela de novo.': 'A piece of code broke. Nothing you saved was lost; if something stopped responding, close and reopen the screen.',
  'Uma tarefa em segundo plano terminou com erro e ninguém tratou. Costuma ser algo pontual, como rede ou arquivo indisponível.': 'A background task ended with an unhandled error. Usually a one-off, like the network or a missing file.',
  'Esta tela não conseguiu ser desenhada. Seus dados estão salvos; toque em tentar de novo ou recarregue o app.': "This screen couldn't be drawn. Your data is safe; tap try again or reload the app.",
  'Uma chamada ao servidor demorou demais para responder. Normalmente é rede fraca (dados móveis, Wi-Fi ruim) ou o servidor sob carga.': 'A server call took too long. Usually a weak network (mobile data, bad Wi-Fi) or a busy server.',
  'Não deu para falar com o servidor. Verifique a internet; o app tenta de novo sozinho onde dá.': "Couldn't reach the server. Check your connection; the app retries on its own where it can.",
  'O app ficou sem responder por um instante (trabalho pesado na tela). Se acontecer sempre no mesmo lugar, o relatório mostra onde.': 'The app stopped responding for a moment (heavy work on screen). If it always happens in the same place, the report shows where.',
  'A conexão em tempo real do chat público caiu. O app reconecta sozinho e busca o que você perdeu.': 'The public chat live connection dropped. The app reconnects by itself and fetches what you missed.',
  'aparelho com pouca memória/CPU': 'low memory/CPU device',
  // updater
  'Você já está na versão mais recente': "You're on the latest version", 'Sem conexão com o GitHub agora': "Can't reach GitHub right now", 'Não foi possível instalar': "Couldn't install",
  'Instalação cancelada': 'Install cancelled', 'O Android recusou a instalação': 'Android refused the install', 'SHA-256 não confere, download descartado': "SHA-256 doesn't match, download discarded",
  'Falha no download': 'Download failed', 'Atualização disponível': 'Update available', 'Correções e melhorias de estabilidade.': 'Fixes and stability improvements.',
  'Baixar pelo GitHub': 'Download from GitHub', 'assinada': 'signed', 'Verificando assinatura e SHA-256': 'Checking signature and SHA-256', 'Instalando · o app reinicia sozinho': 'Installing · the app restarts by itself',
  'Permita "instalar apps" para o Misanthropy e volte': 'Allow "install apps" for Misanthropy and come back', 'Procurar atualização': 'Check for updates', 'Nenhum download pronto': 'No download ready',
  // reminders / notifications
  'Menções': 'Mentions', 'Quando alguém marca você no chat': 'When someone mentions you in the chat', 'Água, protocolos e treino': 'Water, protocols and training',
  'Aplicação registrada': 'Application logged', 'Hora da água': 'Water time', 'Hora da aplicação': 'Application time', 'Treinou hoje?': 'Trained today?',
  'Registre o treino para manter a sequência.': 'Log your training to keep the streak.', 'Apliquei': 'Applied',
  // files / media
  'arquivo não encontrado': 'file not found', 'canvas indisponível': 'canvas unavailable', 'gravação de áudio indisponível neste aparelho': 'audio recording unavailable on this device',
  'Gravação de áudio indisponível neste aparelho': 'Audio recording unavailable on this device', 'permita o microfone para gravar áudio': 'allow the microphone to record audio',
  'microfone indisponível': 'microphone unavailable', 'Salvar backup': 'Save backup', 'Falha ao salvar': 'Save failed', 'falha ao salvar': 'save failed',
  'Não consegui salvar o chat:': "Couldn't save the chat:", 'arquivo grande demais (máx. 50 MB no chat público)': 'file too large (max 50 MB in the public chat)',
  'arquivo grande demais (máx. 50 MB)': 'file too large (max 50 MB)', 'vídeo grande demais (máx. 50 MB)': 'video too large (max 50 MB)', 'arquivo indisponível': 'file unavailable', 'Arquivo indisponível': 'File unavailable',
  // training
  'No-gi': 'No-gi', 'Musculação': 'Weights', 'Judô': 'Judo', 'Calistenia': 'Calisthenics', 'Boxe': 'Boxing', 'Wrestling': 'Wrestling', 'Corrida': 'Running', 'Mobilidade': 'Mobility',
  'Branca': 'White', 'Cinza': 'Grey', 'Amarela': 'Yellow', 'Laranja': 'Orange', 'Verde': 'Green', 'Azul': 'Blue', 'Roxa': 'Purple', 'Marrom': 'Brown', 'Preta': 'Black', 'Coral': 'Coral', 'Vermelha': 'Red',
  'Leve': 'Light', 'Moderado': 'Moderate', 'Forte': 'Hard', 'Pesado': 'Heavy', 'Guerra': 'War',
  'dia seguido': 'day in a row', 'dias seguidos': 'days in a row', 'Sequência zerada': 'Streak reset', 'Registre o primeiro treino para começar a sequência': 'Log your first session to start the streak',
  'Faixa': 'Belt', '· desde': '· since', 'sequência · rec.': 'streak · best', 'esta semana': 'this week', 'no tatame': 'on the mat', 'Limpar filtro': 'Clear filter',
  '· últimos 30 dias': '· last 30 days', 'Nenhum treino neste dia.': 'No training on this day.', 'Nenhum treino ainda.': 'No training yet.', 'Registrar neste dia': 'Log on this day',
  'Registrar treino': 'Log training', 'Tarefas de treino': 'Training tasks', 'Limpar concluídas?': 'Clear completed?', 'Limpar feitas': 'Clear done', 'Adicionar tarefa': 'Add task',
  'Ex.: drillar raspagem de gancho 50x': 'E.g. drill hook sweep 50x', 'Apagar tarefa': 'Delete task', 'Treino atualizado': 'Training updated', 'Editar treino': 'Edit training',
  'Modalidade': 'Discipline', 'Duração': 'Duration', 'Intensidade': 'Intensity', 'O que rolou': 'What happened', 'Posições treinadas, finalizações, o que corrigir no próximo…': 'Positions drilled, submissions, what to fix next time…',
  'Apagar este treino?': 'Delete this session?', 'Apagar treino': 'Delete training', 'Sua faixa': 'Your belt', 'Graus': 'Stripes', 'Listras brancas na ponteira': 'White stripes on the tip', 'Graduado em': 'Promoted on',
  'Para desfazer, apague o treino no histórico': 'To undo, delete the session in the history', 'Treinei hoje': 'I trained today', 'Treino hoje': 'Training today', 'toque pra registrar': 'tap to log',
  'Semana de treino': 'Training week', 'meta da semana batida': 'weekly goal hit', 'Jornada': 'Journey', 'dia de treino': 'training day', 'dias de treino': 'training days', 'Sequência': 'Streak',
  'Dias por semana': 'Days per week', 'Treino do dia': "Today's training", 'Só se você ainda não registrou': "Only if you haven't logged yet", 'Lembrete de treino': 'Training reminder',
  'Avisar às': 'Remind at', 'Horário do lembrete de treino': 'Training reminder time', 'Campeonato': 'Competition',
  // home
  'Meta de água batida. Respeito.': 'Water goal hit. Respect.', 'Bom dia': 'Good morning', 'Boa tarde': 'Good afternoon', 'Boa noite': 'Good evening', 'Boa madrugada': 'Up late',
  'Água hoje': 'Water today', 'litros ·': 'liters ·', 'da meta': 'of goal', 'meta concluída': 'goal done', 'Cartões': 'Cards', 'Média de água': 'Water average', 'Média 7 dias': '7-day average',
  'Rotina de hoje': "Today's routine", 'Contadores': 'Counters', 'Crie sua própria contagem': 'Create your own count', 'Você define nome, passo e meta.': 'You set the name, step and goal.',
  'Quanto você bebeu?': 'How much did you drink?', 'Quantidade em ml': 'Amount in ml', 'Quantidade personalizada': 'Custom amount', 'Definir padrão': 'Set as default', 'Novo contador': 'New counter',
  'Editar contador': 'Edit counter', 'Ex.: Dias sem faltar no treino': 'E.g. Days without skipping training', 'Dias de jiu-jitsu': 'Jiu-jitsu days', 'Finalizações': 'Submissions', 'Flexões': 'Push-ups',
  'Dias sem doce': 'Days without sweets', 'Minoxidil (dias)': 'Minoxidil (days)', 'Valor atual': 'Current value', 'Passo por toque': 'Step per tap', 'Meta (0 = sem meta)': 'Goal (0 = no goal)',
  'Zerar': 'Reset', 'Apagar contador': 'Delete counter', 'Contador': 'Counter', 'Barras': 'Bars', 'Água': 'Water',
  // protocols / research
  'Protocolos': 'Protocols', 'Protocolo': 'Protocol', 'Protocolo ativo': 'Active protocol', 'Pesquisa em fóruns, estudos e vídeos': 'Research across forums, studies and videos',
  'Em alta': 'Trending', 'Recentes': 'Recent', 'Resultados para': 'Results for', 'também em inglês:': 'also in English:', 'falhou (': 'failed (', '). Os outros provedores seguem funcionando.': '). The other providers still work.',
  'Nenhum provedor respondeu. Verifique a conexão.': 'No provider answered. Check your connection.', 'Nada encontrado. Tente o termo em inglês ou abra direto:': 'Nothing found. Try the English term or open directly:',
  'Mandíbula e estrutura': 'Jaw and structure', 'Cílios, sobrancelha, olheiras': 'Lashes, brows, dark circles', 'Composição, sono, postura': 'Body composition, sleep, posture',
  'Toque no marcador de um resultado para guardar aqui.': 'Tap the bookmark on a result to keep it here.', 'Enviar para notas': 'Send to notes', 'Criado no bloco Geral': 'Created in the General notebook',
  'Compartilhar lista': 'Share list', 'Reddit': 'Reddit', 'Fóruns': 'Forums', 'Guias': 'Guides', 'Estudos': 'Studies', 'Vídeos': 'Videos', 'Salvos': 'Saved', 'Limpar busca': 'Clear search',
  '2x ao dia': '2x a day', '1–2x ao dia': '1–2x a day', '1x à noite': '1x at night', '1x ao dia': '1x a day', '1x por semana': '1x a week', '2–3x por semana': '2–3x a week', 'Toda manhã': 'Every morning', 'Noites alternadas': 'Alternate nights',
  'Shedding nas primeiras 2–8 semanas é comum. Avaliação real a partir de 4–6 meses.': 'Shedding in the first 2–8 weeks is common. Judge real results from 4–6 months.',
  'Fios velus viram terminais em meses; foto mensal com a mesma luz.': 'Vellus hairs turn terminal over months; take a monthly photo in the same light.',
  'Uso off-label. Pode escurecer pele/íris se escorrer: aplique com cotonete e pouca quantidade.': 'Off-label use. Can darken skin/iris if it runs: apply with a cotton swab, small amount.',
  'Corticoide: uso curto (dias). Uso prolongado no rosto afina a pele e causa rebote.': 'Corticosteroid: short use (days). Long use on the face thins the skin and rebounds.',
  'Medicamento de prescrição: acompanhe com médico e anote efeitos colaterais.': 'Prescription drug: follow up with a doctor and log side effects.',
  'Tretinoína 0,025%': 'Tretinoin 0.025%', 'Comece devagar; protetor solar obrigatório.': 'Start slow; sunscreen is mandatory.', 'Não aplique minoxidil logo após: espere ~24 h.': "Don't apply minoxidil right after: wait ~24 h.",
  'Registre o que você usa (dose, frequência, início) e faça check-ins de eficácia. O app calcula adesão e a evolução.': 'Log what you use (dose, frequency, start) and do effectiveness check-ins. The app tracks adherence and progress.',
  'Adesão': 'Adherence', 'aplicação': 'application', 'aplicações': 'applications', 'Novo protocolo': 'New protocol', 'Dê um nome ao protocolo': 'Name the protocol', 'Modelos': 'Templates',
  'Dose': 'Dose', 'Frequência': 'Frequency', 'Área': 'Area', 'Início': 'Start', 'Ativo': 'Active', 'Aparece na rotina de hoje': "Shows in today's routine", 'Lembrar às': 'Remind at', 'Horário': 'Time',
  'Adicionar horário de lembrete': 'Add reminder time', 'Permita notificações do Misanthropy para receber o lembrete': 'Allow Misanthropy notifications to get the reminder', 'Observações': 'Notes',
  'Marca, concentração, como aplica…': 'Brand, strength, how you apply it…', 'Check-in de eficácia': 'Effectiveness check-in', 'O que mudou? (opcional)': 'What changed? (optional)',
  'Registrar check-in': 'Log check-in', '· dia': '· day', 'Efeitos:': 'Effects:', 'Apagar check-in': 'Delete check-in', 'Pesquisar relatos sobre': 'Search reports about',
  'Check-ins e histórico de aplicações serão perdidos.': 'Check-ins and application history will be lost.', 'Apagar protocolo': 'Delete protocol',
  'Registro pessoal, não é orientação médica. Medicamentos de prescrição (finasterida, dutasterida, corticoides) pedem acompanhamento.': 'Personal log, not medical advice. Prescription drugs (finasteride, dutasteride, corticosteroids) need medical follow-up.',
  'Olhos': 'Eyes', 'Barba': 'Beard', 'Falhas e densidade': 'Patches and density', 'Couro cabeludo': 'Scalp', 'Sobrancelha': 'Eyebrows', 'Camada fina': 'Thin layer', 'Ervilha': 'Pea-sized',
  'Creatina': 'Creatine', 'Suplemento': 'Supplement', 'Piorou': 'Worse', 'Bom': 'Good', 'Excelente': 'Excellent',
  // chat
  'Pausar áudio': 'Pause audio', 'Tocar áudio': 'Play audio', 'Não salvo': 'Not saved', '· tentar de novo': '· try again', 'Descartar áudio': 'Discard audio', 'Enviar áudio': 'Send audio',
  'Limite de 15 minutos: toque em enviar': '15-minute limit: tap send', 'Áudio curto demais': 'Audio too short', 'Não enviei o áudio:': "Didn't send the audio:",
  'Mensagem · @ para marcar': 'Message · @ to mention', 'Mensagem': 'Message', 'Gravar áudio': 'Record audio', 'gravar agora': 'record now', 'fotos e vídeos': 'photos and videos',
  'mensagem de voz': 'voice message', 'Não consegui compartilhar': "Couldn't share", 'Copiar texto': 'Copy text', 'Texto copiado': 'Text copied', 'Some deste aparelho para sempre.': 'Gone from this device for good.',
  'carregando anteriores…': 'loading earlier…', 'Seu canto.': 'Your corner.', 'Fotos, vídeos, áudios e ideias. Tudo fica guardado só neste aparelho, sem conta e sem nuvem.': 'Photos, videos, voice notes and ideas. Everything stays on this device only, no account, no cloud.',
  'Chat público fora do ar:': 'Public chat is down:', 'Entre na conversa.': 'Join the conversation.',
  'O chat público junta todo mundo que tem o Misanthropy. Crie um perfil com nome e foto para falar, marcar e ser marcado.': 'The public chat brings together everyone who has Misanthropy. Create a profile with a name and photo to talk, mention and be mentioned.',
  'Criar meu perfil': 'Create my profile', 'Some para todo mundo.': 'Gone for everyone.', 'Não apaguei:': "Didn't delete:", 'sem conexão · mostrando o que já estava salvo': 'offline · showing what was already saved',
  'Ninguém falou nada ainda. Seja o primeiro.': 'Nobody has said anything yet. Be the first.', 'Fotos, vídeos e áudios até 50 MB · todo mundo no chat público vê': 'Photos, videos and audio up to 50 MB · everyone in the public chat sees them',
  'Ver perfil de': 'View profile of', 'Só quem enviou pode apagar': 'Only the sender can delete', 'Ir para as últimas mensagens': 'Jump to latest messages', 'Chat público': 'Public chat', 'Só eu': 'Just me',
  'todo mundo do app': 'everyone in the app', 'privado, no aparelho': 'private, on device', 'Meu perfil': 'My profile', 'Armazenamento do chat': 'Chat storage', 'Armazenamento': 'Storage', 'Apagar todo o chat?': 'Delete the whole chat?',
  'Mensagens, fotos, vídeos e áudios somem deste aparelho.': 'Messages, photos, videos and audio disappear from this device.', 'Apagar todo o chat': 'Delete the whole chat', 'Chat apagado': 'Chat deleted',
  'Tudo fica na memória interna privada do app, não no cache: o Android limpa o cache sozinho quando falta espaço, e isso apagaria suas fotos. Só some se você desinstalar o app ou apagar aqui.': "Everything lives in the app's private internal storage, not the cache: Android clears the cache when space runs low, which would wipe your photos. It only goes if you uninstall the app or delete it here.",
  'esse @ já tem dono': 'that @ is taken', 'o chat público ainda está sendo liberado no servidor. Tenta de novo daqui a pouco': 'the public chat is still being enabled on the server. Try again in a bit',
  '@ inválido: 3 a 20 letras minúsculas, números, _ ou .': 'invalid @: 3 to 20 lowercase letters, numbers, _ or .', 'crie seu perfil primeiro': 'create your profile first',
  'escreva algo ou escolha uma foto': 'write something or pick a photo', 'Alguém': 'Someone', 'marcou você': 'mentioned you', 'marcou você numa foto': 'mentioned you in a photo',
  'marcou você num vídeo': 'mentioned you in a video', 'marcou você num áudio': 'mentioned you in a voice message',
  // profile
  'Escolher foto de perfil': 'Choose profile photo', 'Nickname': 'Nickname', 'Como você aparece no chat': 'How you appear in the chat', 'Username': 'Username', 'Bio': 'Bio',
  'Uma linha sobre você': 'One line about you', 'Novo post': 'New post', 'Remover mídia': 'Remove media', 'tirar agora': 'take now', 'foto ou vídeo': 'photo or video', 'Ou só texto': 'Or just text',
  'O que está na sua cabeça?': "What's on your mind?", 'Diga algo sobre isso': 'Say something about it', 'Posts ficam no seu perfil e qualquer pessoa do app pode ver.': 'Posts stay on your profile and anyone in the app can see them.',
  'Apagar post': 'Delete post', 'Apagar post?': 'Delete post?', '· online': '· online', 'no chat': 'in the chat', 'Posts': 'Posts', 'Não carreguei os posts:': "Couldn't load posts:",
  'Seu perfil está vazio. Poste a primeira foto.': 'Your profile is empty. Post your first photo.', 'Nada postado ainda.': 'Nothing posted yet.', 'Não deu pra conectar:': "Couldn't connect:",
  'Seu perfil': 'Your profile', 'É como você aparece no chat público. As pessoas podem te marcar com @ e ver o que você posta.': 'This is how you appear in the public chat. People can mention you with @ and see what you post.',
  'Criar perfil': 'Create profile', 'Perfil criado. Bem-vindo.': 'Profile created. Welcome.', 'Editar perfil': 'Edit profile', 'Perfil salvo': 'Profile saved',
  // settings
  'Seu nome': 'Your name', 'Para a saudação': 'For the greeting', 'Meta diária': 'Daily goal', 'Meta diária de água': 'Daily water goal', 'Copo padrão (botão grande)': 'Default glass (big button)',
  'Atalhos:': 'Shortcuts:', 'Lembretes': 'Reminders', 'Experiência': 'Experience', 'Desfoque do vidro': 'Glass blur', 'Barra e painéis translúcidos · desligue para poupar bateria': 'Translucent bar and panels · turn off to save battery',
  'Vibração (háptico)': 'Vibration (haptics)', 'Vibração': 'Vibration', 'Dados': 'Data', 'Exportar backup (.json)': 'Export backup (.json)', 'Importar backup': 'Import backup', 'Diagnóstico de erros': 'Error diagnostics',
  'de água ·': 'of water ·', '· salvo no aparelho': '· saved on device', 'arquivo não é um backup do Misanthropy': 'file is not a Misanthropy backup', 'Os dados atuais serão trocados pelos do backup.': 'Your current data will be replaced by the backup.',
  'Backup inválido:': 'Invalid backup:', 'Backup restaurado': 'Backup restored', 'Apagar TUDO?': 'Delete EVERYTHING?', 'Treinos, água, notas, protocolos e ajustes. Sem volta. Exporte um backup antes.': 'Training, water, notes, protocols and settings. No way back. Export a backup first.',
  'Apagar todos os dados': 'Delete all data', 'Dados apagados': 'Data deleted', 'Permita notificações do Misanthropy nas configurações do Android': 'Allow Misanthropy notifications in Android settings', 'Beber água': 'Drink water',
  'Para sozinho quando bate a meta': 'Stops by itself when you hit the goal', 'Lembrete de água': 'Water reminder', 'Início dos lembretes de água': 'Water reminders start', 'Fim dos lembretes de água': 'Water reminders end',
  'Intervalo': 'Interval', 'Horários definidos em cada protocolo': 'Times set in each protocol', 'Lembretes de protocolos': 'Protocol reminders', 'Notificações bloqueadas no Android. Toque para permitir.': 'Notifications blocked in Android. Tap to allow.',
  'Backups automáticos': 'Automatic backups', 'cópia diária': 'daily copy', 'cópias diárias': 'daily copies', 'uma cópia por dia, últimos 14 dias': 'one copy a day, last 14 days',
  'Os dados atuais serão trocados por essa cópia.': 'Your current data will be replaced by this copy.', 'Não consegui ler essa cópia': "Couldn't read this copy", 'Fluidez ·': 'Smoothness ·',
  'medindo enquanto você rola a tela': 'measuring while you scroll', 'Idioma': 'Language', 'Automático': 'Automatic', 'Automático (idioma do celular)': 'Automatic (phone language)', 'Português': 'Português', 'English': 'English',
  // clips
  'Casa': 'Home', 'Social': 'Social', 'Painel': 'Dashboard', 'Conexões UX': 'UX Connections', 'Toque em um espaço': 'Tap a space', 'Buscar': 'Search', 'Conectando ao banco de dados': 'Connecting to the database', 'Buscando nas fontes': 'Searching sources', 'Criando layout': 'Building layout', 'Montando sessão de vídeos': 'Setting up video session', 'Nova pesquisa': 'New search', 'Conversas': 'Conversations', 'Descobrir': 'Discover', 'Contas': 'Accounts', 'Nenhuma publicação ainda': 'No posts yet', 'Varre a Comunidade, YouTube, TikTok, Reddit, Instagram, Pinterest e X, em português e inglês.': 'Sweeps the Community, YouTube, TikTok, Reddit, Instagram, Pinterest and X, in Portuguese and English.', 'Nada encontrado nos catálogos. Tente outras palavras.': 'Nothing found in the catalogues. Try other words.', 'Faça outra pesquisa ou volte para Para você.': 'Search again or go back to For you.', 'Puxando mais vídeos das fontes.': 'Pulling more videos from the sources.', 'Registrar água': 'Log water', 'Nova nota': 'New note', 'Nova publicação': 'New post',
  'Toque para abrir · segure o de trás para trazer à frente': 'Tap to open · hold the back one to bring it forward', 'Login oficial de cada rede. Os tokens ficam só neste celular, e o app fala direto com cada API.': "Each network's official login. Tokens stay on this phone; the app talks to each API directly.", 'Não conectado': 'Not connected', 'Conectar': 'Connect', 'Conectado': 'Connected', 'Sessão expirada': 'Session expired', 'Outras plataformas': 'Other platforms', 'Usuário e senha de app': 'Username and app password', 'Login oficial do seu servidor': "Your server's official login", 'Login oficial do Reddit': 'Official Reddit login', 'Login oficial do X': 'Official X login', 'Abrir a página de apps': 'Open the apps page', 'Aguardando autorização…': 'Waiting for authorization…', 'Carregando perfil…': 'Loading profile…', 'Servidor': 'Server', 'Client ID': 'Client ID', 'Senha de app': 'App password',
  'Publique nas comunidades de UX e receba as respostas aqui': 'Post to UX communities and get the replies here', 'No app do Bluesky: Configurações → Privacidade e segurança → Senhas de app → Adicionar.': 'In the Bluesky app: Settings → Privacy and security → App passwords → Add.', 'Use essa senha de app aqui, nunca a sua senha principal.': 'Use that app password here, never your main password.', 'Digite o seu servidor (ex.: mastodon.social).': 'Enter your server (e.g. mastodon.social).', 'A página oficial dele abre para você autorizar. Depois você volta direto para o app.': 'Its official page opens for you to authorize. Then you come straight back to the app.', 'Uma vez só: em reddit.com/prefs/apps toque em "create another app".': 'Just once: at reddit.com/prefs/apps tap "create another app".', 'Escolha o tipo "installed app" e use o redirect uri: app812://oauth': 'Pick the "installed app" type and use the redirect uri: app812://oauth', 'Copie o código embaixo do nome do app (client ID) e cole aqui.': 'Copy the code under the app name (client ID) and paste it here.', 'O Reddit vem recusando a criação de apps novos ("Max clients have been reached"). Se acontecer com você, o login do Reddit não está disponível.': 'Reddit has been refusing new apps ("Max clients have been reached"). If that happens, Reddit login is not available.', 'Uma vez só: no portal de desenvolvedor do X, abra o seu app → User authentication settings.': 'Just once: in the X developer portal, open your app → User authentication settings.', 'Ative OAuth 2.0, tipo "Native App", permissão "Read and write", callback: app812://oauth': 'Enable OAuth 2.0, type "Native App", permission "Read and write", callback: app812://oauth', 'Copie o OAuth 2.0 Client ID e cole aqui.': 'Copy the OAuth 2.0 Client ID and paste it here.', 'O acesso gratuito da API publica e lê o seu perfil, mas não lê respostas.': 'Free API access posts and reads your profile, but cannot read replies.', 'Continuar no X': 'Continue on X', 'Continuar no Reddit': 'Continue on Reddit', 'Continuar no Mastodon': 'Continue on Mastodon', 'Conectar X': 'Connect X', 'Conectar Reddit': 'Connect Reddit', 'Conectar Bluesky': 'Connect Bluesky', 'Conectar Mastodon': 'Connect Mastodon', 'Usuário (ex.: voce.bsky.social)': 'Username (e.g. you.bsky.social)', '· atualizado agora': '· updated now',
  'Para você': 'For you', 'Comunidade': 'Community', 'Rosto': 'Face', 'Mewing': 'Mewing', 'Pele': 'Skin', 'Cabelo': 'Hair', 'Corpo': 'Body', 'Blackpill': 'Blackpill', 'Estilo': 'Style',
  'Link não reconhecido. Use um link do YouTube, TikTok, Instagram ou Reddit.': 'Link not recognized. Use a YouTube, TikTok, Instagram or Reddit link.', 'Esse post do Reddit não tem vídeo': 'That Reddit post has no video',
  'Reel do Instagram': 'Instagram Reel', 'Vídeo do TikTok': 'TikTok video', 'Vídeo do Reddit': 'Reddit video', 'Vídeo do YouTube': 'YouTube video', 'Esse vídeo já está na Comunidade': 'That video is already in the Community',
  'Não foi possível publicar': "Couldn't publish", 'Não foi possível remover': "Couldn't remove", 'Comunidade indisponível': 'Community unavailable', 'Sem conexão agora. Tente de novo.': 'Offline right now. Try again.',
  'Nada novo por aqui agora.': 'Nothing new here right now.', 'Não foi possível carregar os comentários': "Couldn't load comments", 'Máximo de 500 caracteres': '500 characters max',
  'Esse comentário quebra as regras da comunidade': 'That comment breaks the community rules', 'Comentário não enviado': 'Comment not sent', 'Não foi possível apagar': "Couldn't delete",
  'Crie seu perfil na aba Chat para mandar vídeos lá': 'Create your profile in the Chat tab to send videos there', 'Enviado no Chat público': 'Sent to the public chat',
  'Remover da Comunidade?': 'Remove from the Community?', 'Os comentários continuam guardados, mas o vídeo some do feed.': 'Comments are kept, but the video leaves the feed.',
  'Nada salvo ainda': 'Nothing saved yet', 'Toque duas vezes num vídeo ou no marcador para guardar aqui. Fica só no seu celular.': 'Double-tap a video or tap the bookmark to keep it here. It stays on your phone only.',
  'Nenhum vídeo aqui ainda': 'No videos here yet', 'Toque em + e cole um link do YouTube, TikTok, Instagram ou Reddit para começar a Comunidade.': 'Tap + and paste a YouTube, TikTok, Instagram or Reddit link to start the Community.',
  'Montando seu feed…': 'Building your feed…', 'Não deu para carregar': "Couldn't load", 'Você chegou ao fim': "You've reached the end", 'Busque vídeos novos ou troque de tema.': 'Fetch new videos or switch topics.',
  'Buscar mais': 'Load more', '· da comunidade': '· from the community', 'Comentários': 'Comments', 'Comentar': 'Comment', 'Comentário': 'Comment', 'Mandar no Chat': 'Send to Chat', 'Remover meu vídeo': 'Remove my video',
  'Remover dos salvos': 'Remove from saved', 'Ativar som': 'Sound on', 'Silenciar': 'Mute', 'Não deu para tocar aqui': "Couldn't play here", 'O autor bloqueou a reprodução fora do app dele.': 'The author blocked playback outside their app.',
  'Abra direto no app oficial para assistir.': 'Open it in the official app to watch.', 'Crie seu perfil na aba Chat para comentar': 'Create your profile in the Chat tab to comment', 'Apagar comentário?': 'Delete comment?',
  'Seja o primeiro a comentar.': 'Be the first to comment.', 'Respeito acima de tudo: ofensas e incentivo a se machucar são bloqueados.': 'Respect above all: insults and encouraging self-harm are blocked.',
  'Apagar comentário': 'Delete comment', 'Adicione um comentário…': 'Add a comment…', 'Crie seu perfil no Chat para comentar': 'Create your profile in Chat to comment', 'Cole o link no campo': 'Paste the link in the field',
  'Crie seu perfil na aba Chat para publicar': 'Create your profile in the Chat tab to publish', 'Publicado na Comunidade': 'Published to the Community', 'Compartilhar vídeo': 'Share a video',
  'Cole o link de um vídeo do YouTube, TikTok, Instagram ou Reddit. Ele entra na aba Comunidade para todo mundo assistir e comentar.': 'Paste a YouTube, TikTok, Instagram or Reddit video link. It goes to the Community tab for everyone to watch and comment.',
  'Link do vídeo': 'Video link', 'Publicar na Comunidade': 'Publish to the Community', 'Mandar no chat': 'Send to chat', 'hoje': 'today',
  // notes
  'Técnica aprendida': 'Technique learned', 'Técnica:': 'Technique:', 'Plano da semana': 'Weekly plan', 'Ficha de musculação': 'Weights plan', 'Treino A': 'Workout A', 'Progressão calistenia': 'Calisthenics progression',
  'Competição': 'Competition', 'Rotina skincare': 'Skincare routine', 'Resumo de pesquisa:': 'Research summary:', 'Geral e Treino, salvas no aparelho': 'General and Training, saved on device',
  'Buscar nas notas': 'Search notes', 'Nada encontrado.': 'Nothing found.', 'Sem título': 'Untitled', '· editado': '· edited', 'Nota': 'Note', 'Título': 'Title', '· salvo automaticamente': '· saved automatically', 'Apagar nota?': 'Delete note?',
  'Seja bem-vindo': 'Welcome', 'dias': 'days', 'nenhum': 'none', 'nenhuma': 'none', 'copo': 'glass', 'copos': 'glasses', 'dia': 'day', 'tretinoína': 'tretinoin', 'treinos': 'sessions', 'treino': 'session',
};

/* templates: {0}, {1}… stand for anything (numbers, names) and are carried over as they are */
const TEMPLATES: [string, string][] = [
  ['{0} conectados', '{0} connected'], ['· {0} seguidores', '· {0} followers'],
  ['· atualizado {0} min', '· updated {0} min'], ['· atualizado {0} h', '· updated {0} h'], ['· atualizado {0} d', '· updated {0} d'],
  ['Misanthropy atualizado para v{0}', 'Misanthropy updated to v{0}'],
  ['Baixando · {0} de {1}', 'Downloading · {0} of {1}'],
  ['Faltam {0} ml para a meta de hoje.', '{0} ml left to hit today’s goal.'],
  ['Meta de hoje: {0} ml. Um copo agora.', "Today's goal: {0} ml. One glass now."],
  ['arquivo grande demais (máx. {0})', 'file too large (max {0})'],
  ['há {0} d', '{0} d ago'], ['há {0}', '{0} ago'],
  ['canal do chat: {0}', 'chat channel: {0}'],
  ['marcou você: {0}', 'mentioned you: {0}'],
  ['interface parada por {0} ms', 'interface stuck for {0} ms'],
  ['{0} · {1} de {2} feitos hoje', '{0} · {1} of {2} done today'],
  ['{0} · {1} de {2} nesta semana', '{0} · {1} of {2} this week'],
  ['Remover lembrete das {0}', 'Remove {0} reminder'],
  ['Apagar {0}?', 'Delete {0}?'], ['Apagar "{0}"?', 'Delete "{0}"?'],
  ['+{0} ml às {1}', '+{0} ml at {1}'],
  ['último {0}', 'last {0}'], ['próximo {0}', 'next {0}'],
  ['{0} de {1} treinos', '{0} of {1} sessions'],
  ['{0} dias de treino', '{0} training days'],
  ['Cartão {0}', 'Card {0}'],
  ['Copo padrão agora é {0} ml', 'Default glass is now {0} ml'],
  ['Não enviei {0}: {1}', "Didn't send {0}: {1}"],
  ['Não enviei: {0}', "Didn't send: {0}"],
  ['Fotos até {0} MB · vídeos até {1} MB', 'Photos up to {0} MB · videos up to {1} MB'],
  ['@{0} não existe', "@{0} doesn't exist"],
  ['Perfil de {0}', '{0}’s profile'],
  ['· ERRO AO SALVAR: {0}', '· SAVE ERROR: {0}'],
  ['{0} · última {1}', '{0} · last {1}'],
  ['quadro típico {0} ms · pior 5% {1} ms{2}', 'typical frame {0} ms · worst 5% {1} ms{2}'],
  ['Abrir no {0}', 'Open in {0}'],
  ['Este vídeo só toca no {0}', 'This video only plays on {0}'],
  ['{0} comentários', '{0} comments'], ['{0} comentário', '{0} comment'],
  ['{0} mil visualizações', '{0}K views'], ['{0} mi de visualizações', '{0}M views'], ['{0} visualizações', '{0} views'], ['{0} visualização', '{0} view'],
  ['{0} votos', '{0} votes'],
  ['{0} · editada {1} atrás', '{0} · edited {1} ago'],
  ['Movida para {0}', 'Moved to {0}'],
  ['{0} menções no chat{1}', '{0} mentions in the chat{1}'],
  ['{0} mil', '{0}K'],
  ['Misanthropy · v{0}', 'Misanthropy · v{0}'],
  ['{0} dias', '{0} days'], ['{0} dia', '{0} day'],
  ['{0} notas', '{0} notes'], ['{0} nota', '{0} note'],
  ['{0} treinos', '{0} sessions'], ['{0} treino', '{0} session'],
  ['{0} semanas', '{0} weeks'], ['{0} semana', '{0} week'],
  ['{0} aplicações', '{0} applications'], ['{0} aplicação', '{0} application'],
  ['{0} mensagens', '{0} messages'], ['{0} mensagem', '{0} message'],
  ['{0} fotos', '{0} photos'], ['{0} foto', '{0} photo'],
  ['{0} vídeos', '{0} videos'], ['{0} áudios', '{0} voice notes'],
  ['{0} posts', '{0} posts'], ['{0} copos', '{0} glasses'], ['{0} copo', '{0} glass'],
  ['{0} graus', '{0} stripes'], ['{0} grau', '{0} stripe'],
  ['{0} min atrás', '{0} min ago'], ['{0} registros de água', '{0} water logs'], ['{0} registro de água', '{0} water log'],
  ['{0} protocolos', '{0} protocols'], ['{0} protocolo', '{0} protocol'], ['{0} comentários', '{0} comments'], ['{0} contadores', '{0} counters'], ['meta {0} L', 'goal {0} L'], ['faltam {0} pra meta', '{0} to go'], ['faltam {0}', '{0} left'],
  ['Não consegui salvar: {0}', "Couldn't save: {0}"], ['Não consegui salvar o chat: {0}', "Couldn't save the chat: {0}"], ['Não enviei o áudio: {0}', "Didn't send the audio: {0}"],
  ['Chat público fora do ar: {0}', 'Public chat is down: {0}'], ['Não apaguei: {0}', "Didn't delete: {0}"], ['Não carreguei os posts: {0}', "Couldn't load posts: {0}"],
  ['Backup gerado: {0}', 'Backup created: {0}'], ['Falha ao exportar: {0}', 'Export failed: {0}'], ['Abrir {0}', 'Open {0}'], ['Cor {0}', 'Color {0}'],
  ['Não deu pra conectar: {0}', "Couldn't connect: {0}"], ['Backup inválido: {0}', 'Invalid backup: {0}'], ['Não deu: {0}', 'Failed: {0}'], ['{0} h atrás', '{0} h ago'], ['{0} d atrás', '{0} d ago'],
];
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const COMPILED = TEMPLATES.map(([pt, en]) => {
  const parts = pt.split(/\{\d\}/);
  const ids = [...pt.matchAll(/\{(\d)\}/g)].map((m) => +m[1]);
  // "{0} dias"-style counts only take a number, so ordinary words are never caught
  const num = /^\{0\} [^{ ]+$/.test(pt);
  return { re: new RegExp('^' + parts.map(escape).join(num ? '([\\d.,]+)' : '(.+?)') + '$', 's'), ids, en };
});

const memo = new Map<string, string | null>();
function lookup(s: string): string | null {
  const hit = EN[s];
  if (hit !== undefined) return hit;
  for (const c of COMPILED) {
    const m = c.re.exec(s);
    if (m) return c.ids.reduce((out, id, i) => out.replace(`{${id}}`, tr(m[i + 1])), c.en);
  }
  return null;
}

/** Translates one piece of interface text (keeps its surrounding spaces and punctuation). */
export function tr(s: string): string {
  if (lang === 'pt' || !s) return s;
  const m = memo.get(s);
  if (m !== undefined) return m ?? s;
  const lead = s.match(/^[\s·•|]*/)![0];
  const tail = s.slice(lead.length).match(/[\s:.,;!?…·)]*$/)![0];
  const core = s.slice(lead.length, s.length - tail.length);
  let out: string | null = null;
  if (/[A-Za-zÀ-ú]/.test(s)) {
    out = lookup(s.trim()) ?? lookup(s.slice(lead.length).trim());
    if (out !== null) out = lead + out + (s.match(/\s*$/)![0]);
    else if (core) { const c = lookup(core); if (c !== null) out = lead + c + tail; }
    // "222 mil visualizações · há 1 dia": each part on its own
    if (out === null && s.includes(' · ')) { const parts = s.split(' · '); const tp = parts.map(tr); if (tp.some((x, i) => x !== parts[i])) out = tp.join(' · '); }
  }
  memo.set(s, out);
  if (memo.size > 5000) memo.clear();
  return out ?? s;
}
/** t('Faltam {0} ml', 300): the Portuguese text is the key; for code that builds text outside the page. */
export function t(pt: string, ...args: (string | number)[]): string {
  const s = args.reduce<string>((acc, a, i) => acc.replace(`{${i}}`, String(a)), pt);
  return tr(s);
}

/* ───────── the page translator (English only) ───────── */
const ATTRS = ['aria-label', 'placeholder', 'title', 'alt'];
const skip = (el: Element | null) => !!el?.closest('[translate="no"], script, style, textarea, code, pre');
const done = new WeakMap<Node, string>();
function textNode(n: Text) {
  const v = n.data;
  if (done.get(n) === v) return;
  if (skip(n.parentElement)) return;
  const out = tr(v);
  if (out !== v) n.data = out;
  done.set(n, n.data);
}
function element(el: Element) {
  if (el.closest('[translate="no"]')) return; // a textarea's own text is the user's, its placeholder is ours
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v) { const out = tr(v); if (out !== v) el.setAttribute(a, out); }
  }
}
function walk(root: Node) {
  if (root.nodeType === 3) { textNode(root as Text); return; }
  if (root.nodeType !== 1) return;
  element(root as Element);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { if (n.nodeType === 3) textNode(n as Text); else element(n as Element); }
}
export function startTranslator() {
  document.documentElement.lang = lang === 'en' ? 'en' : 'pt-BR';
  if (lang === 'pt') return;
  walk(document.body);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') textNode(m.target as Text);
      else if (m.type === 'attributes') element(m.target as Element);
      else m.addedNodes.forEach(walk);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
