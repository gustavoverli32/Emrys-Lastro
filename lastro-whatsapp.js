// Estado local. Nunca gravar a descrição personalizada sobre a transação original.
const LastroWA=(()=>{
 const host='lastro-whatsapp-teste-gv32.vercel.app'
 const key='lastro-wa-v1',pausa='lastro-wa-pausa'
 const abc=/^\d{13}-[a-f0-9]{64}$/
 const finais=new Set(['teste','nomeada','desfeita','cancelada','expirado','esclarecer','audio_indisponivel','identificada'])
 const status={
  recebida:'Pedido recebido · aguardando a leitura dos cartões',
  aguardando:'Aguardando o lançamento do banco',pendente:'Compra encontrada · pendente no banco',
  incompleto:'Leitura incompleta. Vou conferir de novo.',cartao:'Cartão não encontrado nesta leitura',
  naoImportada:'Compra preservada no histórico',identificada:'Essa compra já tem um nome',
  expirado:'Prazo encerrado sem alteração',nomeada:'Nome salvo',desfeita:'Nome desfeito',
  cancelada:'Pedido cancelado',revisar:'Escolha a compra',teste:'Teste recebido · nenhuma compra alterada',
  esclarecer:'Confira o que entendi ou escreva a compra abaixo.',
  transcrevendo:'Transcrevendo áudio…',audio_indisponivel:'Não consegui ler o áudio. Envie por texto ou renove o acesso à mídia.'
 }
 const categorias=['mercado','compras','moradia','transporte','alimentacao','saude','lazer','educacao','servicos','outros']
 function valido(v){
  return Array.isArray(v)&&v.every(x=>x&&typeof x.id==='string'&&abc.test(x.id)&&
    Number.isSafeInteger(x.enviadoEm)&&Number(x.id.slice(0,13))===x.enviadoEm&&
    Object.hasOwn(status,x.estado)&&(x.frase==null||typeof x.frase==='string'&&x.frase.length<=400)&&
    (!x.opcoes||Array.isArray(x.opcoes)&&x.opcoes.every(s=>typeof s==='string'))&&
    (!x.apelido||x.estado==='nomeada'&&typeof x.apelido.nome==='string'&&typeof x.apelido.id==='string'&&(!x.apelido.categoria||categorias.includes(x.apelido.categoria)))&&
    (!x.pedido||typeof x.pedido.item==='string'&&typeof x.pedido.cartao==='string'&&(!x.pedido.categoria||categorias.includes(x.pedido.categoria))&&
      /^\d{4}-\d\d-\d\d$/.test(x.pedido.dia)&&Number.isSafeInteger(x.pedido.centavos)&&x.pedido.centavos>0&&
      x.pedido.expira===x.enviadoEm+259200000))
 }
 function combinar(m,a){
  const b=m.get(a.id)
  if(!b||b.cartao!==a.cartao||b.dia!==a.dia||b.centavos!==a.centavos){m.set(a.id,a);return}
  m.set(a.id,{...b,...a,nome:a.nome||b.nome,categoria:a.categoria||b.categoria})
 }
 function nomes(v){
  const m=new Map()
  for(const x of v)if(x.estado==='nomeada'&&x.apelido){
   const fonte=x.tipo==='muse'?'Muse':'WhatsApp'
   combinar(m,{...x.apelido,...(x.apelido.nome?{fonteNome:fonte}:{}),...(x.apelido.categoria?{fonteCategoria:fonte}:{})})
  }
  for(const a of m.values())a.sugerida=AgenteLastro.categoriaDaDescricao(a.nome)
  return m
 }
 function atualizar(anteriores,recebidos,banco,linhas,agora){
  const ativos=new Map(anteriores.map(r=>[r.id,r]))
  for(const x of recebidos){
   const previa=ativos.get(x.id)
   if(previa&&previa.estado!=='transcrevendo')continue
   let recebido={...x}
   // O servidor de voz também entrega a frase. Interpretar no iPhone permite
   // preservar o nome ditado mesmo se a fila ainda usar o formato anterior.
   if(x.tipo==='audio'&&x.frase&&x.frase.length<400&&!x.simulacao&&['aguardando','esclarecer'].includes(x.estado)){
    const r=AgenteLastro.decodificar(x.frase,x.enviadoEm)
    const p=r.pedido,anterior=x.pedido
    if(r.simulacao||r.estado==='teste'||p&&(!anterior||
      (p.dia===anterior.dia&&p.centavos===anterior.centavos&&p.cartao===anterior.cartao))){
     recebido={...x,...r}
    }
   }
   if(!banco&&recebido.estado==='aguardando'&&recebido.pedido)recebido.estado='recebida'
   ativos.set(x.id,recebido)
  }
  const mapa=nomes(anteriores)
  const novos=[]
  for(const x of [...ativos.values()].sort((a,b)=>a.enviadoEm-b.enviadoEm)){
   if(!x.apelido&&agora-x.enviadoEm>259200000)continue
   if(finais.has(x.estado)||!x.pedido){novos.push(x);continue}
   if(!banco){novos.push(x);continue}
   const r=AgenteLastro.conferir(x.pedido,banco,linhas,mapa,agora)
   // Depois de uma dúvida, nunca fechar automaticamente se uma das opções sumir.
   if(x.revisao&&r.estado==='nomeada'){
    r.estado='revisar';r.opcoes=[r.apelido.id];delete r.apelido
   }
   if(r.apelido)combinar(mapa,r.apelido)
   const {opcoes,...resto}=x
   novos.push({...resto,...r,revisao:x.revisao||r.estado==='revisar'})
  }
  return novos.reverse().map(x=>{
   if(x.frase&&agora-x.enviadoEm>=259200000){const {frase,...resto}=x;return resto}
   return x
  })
 }
 let itens=[],mapa=new Map(),erro='',ocupado=false,bancoAtual=null,ultima=0
 function carregar(){
  const arr=JSON.parse(lastroStore.getItem(key)||'[]')
  if(!valido(arr))throw Error()
  itens=arr.filter(x=>x.apelido||Date.now()-x.enviadoEm<259200000)
  mapa=nomes(itens)
 }
 function salvar(v){
  if(!valido(v))throw Error()
  const s=JSON.stringify(v)
  lastroStore.setItem(key,s)
  if(lastroStore.getItem(key)!==s)throw Error()
  itens=v;mapa=nomes(v)
 }
 const nome=t=>AgenteLastro.nomeExibido(t,mapa)
 function detalhes(t){
  const vinculo=mapa.get(t.id)
  const a=vinculo&&AgenteLastro.corresponde(t,vinculo)?vinculo:null
  const manual=t.banco&&(categorias.includes(t.catManual)||t.catManual==='cartao')?t.catManual:''
  const automatica=a?.categoria||a?.sugerida||t.cat||'outros'
  return {descricao:a?.nome||'',fonte:a?.fonteNome||'',fonteCategoria:a?.fonteCategoria||'',
   sugerida:!!a?.sugerida&&!a?.categoria,manual,automatica,cat:manual||automatica}
 }
 function projetar(t){
  if(!t.banco)return t
  const {cat}=detalhes(t)
  return cat===t.cat?t:{...t,cat}
 }
 const pausado=()=>lastroStore.getItem(pausa)==='1'
 async function chamada(device,acao,ids=[]){
  const at=Date.now(),nonce=lsHex(crypto.getRandomValues(new Uint8Array(16)))
  const bytes=new TextEncoder().encode(['lastro-wa-v1',host,location.origin,acao,at,nonce,JSON.stringify(ids)].join('|'))
  const sig=lsHex(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},device.key,bytes))
  const controle=new AbortController(),timer=setTimeout(()=>controle.abort(),18000)
  try{
   const res=await fetch('https://'+host+'/api/pedidos',{method:'POST',credentials:'omit',cache:'no-store',
     referrerPolicy:'no-referrer',redirect:'error',signal:controle.signal,headers:{'Content-Type':'application/json'},
     body:JSON.stringify({at,nonce,pub:device.pub,sig,acao,ids})})
   if(!res.ok)throw Error()
   return await res.json()
  }finally{clearTimeout(timer)}
 }
 // A caixa de entrada não depende do horário da leitura dos cartões.
 const intervalo=30000
 let timer=0,instalado=false,retorno=false,geracao=0,lidoEm=0,verificando=false,ultimaTentativa=0
 const ativa=()=>lsHosted&&!pausado()&&lsOfConfig()?.enabled
 const visivel=()=>ativa()&&!document.hidden&&navigator.onLine
 const recente=()=>bancoAtual&&Date.now()-lidoEm<60000?bancoAtual:null
 function interromper(){
  clearTimeout(timer);timer=0;geracao++;retorno=false
  if(!ativa()){bancoAtual=null;lidoEm=0}
 }
 function agendar(ms){
  clearTimeout(timer);timer=0
  if(visivel())timer=setTimeout(ciclo,ms)
 }
 function voltar(){
  if(!visivel())return interromper()
  if(ocupado||verificando){retorno=true;return}
  agendar(200)
 }
 function automatico(){
  if(instalado||!lsHosted)return
  instalado=true
  document.addEventListener('visibilitychange',voltar)
  for(const evento of ['pageshow','focus','online'])window.addEventListener(evento,voltar)
  for(const evento of ['pagehide','offline'])window.addEventListener(evento,interromper)
  voltar()
 }
 function proxima(){
  const rapido=retorno||itens.some(x=>x.estado==='transcrevendo'&&Date.now()-x.enviadoEm<300000)
  retorno=false
  agendar(rapido?5000:intervalo)
 }
 function conferirCartoes(){
  if(!visivel()||lsBusy||!itens.some(x=>x.estado==='recebida'&&x.pedido?.expira>Date.now()))return
  if(lsEdicaoAberta())return
  // Não iniciar uma leitura por mensagem nem repetir chamadas em caso de indisponibilidade.
  if(Date.now()-Math.max(lsLastAttempt,ultimaTentativa)<60000)return
  ultimaTentativa=Date.now()
  lsOfSync(true,lsOfConfig().from)
 }
 async function ciclo(){
  if(!visivel()||ocupado||verificando)return
  const sessao=geracao
  verificando=true
  try{
   const device=await lsDevice()
   if(!device||!visivel()||sessao!==geracao||ocupado)return
   await consultar(device)
  }catch{erro='Não consegui abrir a chave do aparelho.';desenhar()}
  finally{
   verificando=false
   if(!ocupado&&visivel()){conferirCartoes();proxima()}
  }
 }
 // Depois da gravação, a comparação pode terminar mesmo que o servidor
 // de mensagens esteja indisponível quando chegar a resposta do banco.
 function aplicar(pedidos,lote){
  carregar()
  const novas=atualizar(itens,pedidos,lote,ctx,Date.now())
  if(JSON.stringify(novas)===JSON.stringify(itens))return false
  const mudou=JSON.stringify([...nomes(novas)])!==JSON.stringify([...mapa])
  salvar(novas)
  if(mudou)render()
  return true
 }
 async function consultar(device,banco,automaticoBanco=false){
  if(!device||!ativa())return
  if(banco){
   bancoAtual=banco;lidoEm=Date.now()
   try{if(aplicar([],banco))desenhar()}
   catch{erro='Não consegui conferir os pedidos salvos neste iPhone.';desenhar();return}
   if(automaticoBanco&&Date.now()-ultima<15000)return
  }
  if(ocupado||!visivel())return
  const sessao=geracao
  ocupado=true
  let mudou=false
  try{
   const {pedidos}=await chamada(device,'buscar')
   if(!valido(pedidos)||pedidos.some(x=>x.apelido||!['aguardando','transcrevendo','esclarecer','teste','audio_indisponivel'].includes(x.estado)))throw Error()
   if(!visivel()||sessao!==geracao)return
   erro=''
   if(pedidos.length){
    // Uma compra pode ter ocorrido depois da leitura em memória.
    const lote=pedidos.some(x=>x.enviadoEm>lidoEm)?null:recente()
    mudou=aplicar(pedidos,lote)
   }
   ultima=Date.now()
   const ids=pedidos.filter(x=>x.estado!=='transcrevendo').map(x=>x.id)
   if(ids.length)await chamada(device,'confirmar',ids)
  }catch{if(sessao===geracao&&ativa())erro='Não consegui atualizar os pedidos. Vou tentar novamente.'}
  finally{
   ocupado=false
   desenhar(!mudou)
   if(!verificando&&visivel()){conferirCartoes();proxima()}
  }
 }
 function iniciar(){
  try{
   carregar()
   // Recuperar transcrições da versão anterior durante as 72 horas originais.
   if(!ativa())return
   const corrigidos=itens.map(x=>{
    if(x.estado!=='esclarecer'||x.tipo!=='audio'||x.simulacao||!x.frase||x.frase.length>=400||
       !/\bcompra feita\b/i.test(x.frase))return x
    const r=AgenteLastro.decodificar(x.frase,x.enviadoEm)
    return r.estado==='aguardando'&&r.pedido?{...x,...r,estado:'recebida'}:x
   })
   if(corrigidos.some((x,i)=>x!==itens[i]))salvar(corrigidos)
  }catch{erro='Não consegui ler os nomes deste aparelho.'}
 }
 const dia=s=>s.split('-').reverse().join('/')
 const situacao=x=>{
  if(x.estado==='nomeada'&&x.apelido?.categoria)return x.apelido.nome?'Nome e categoria salvos':'Categoria salva'
  if(x.estado==='desfeita'&&x.pedido?.somenteCategoria)return 'Categoria desfeita'
  if(x.estado==='identificada'&&x.pedido?.categoria)return 'Essa compra já tem uma identificação'
  return status[x.estado]
 }
 const descrever=x=>x.pedido?(lsHidden?'Compra no cartão':(x.apelido?.nome||(x.pedido.somenteCategoria&&CAT_NAMES[x.pedido.categoria])||x.pedido.titulo||x.pedido.item[0].toUpperCase()+x.pedido.item.slice(1))+' · '+fmt(x.pedido.centavos/100)):x.tipo==='audio'?'Mensagem de voz':'Mensagem de texto'
 const pendente=x=>!finais.has(x.estado)
 function textoStatus(){
  if(!lsOfConfig()?.enabled)return 'Ative o Open Finance no iPhone vinculado.'
  if(pausado())return 'Conferência pausada neste aparelho.'
  if(!navigator.onLine)return 'Sem internet. A busca será retomada ao reconectar.'
  if(erro)return erro
  return ultima?'Busca automática ativa · última busca em '+lsSyncTime(ultima):'Busca automática ativa · os pedidos expiram em 72 horas.'
 }
 function desenhar(soStatus=false){
  const b=ls('ls-wa')
  if(!b)return
  const visiveis=itens.filter(r=>pendente(r)||Date.now()-r.enviadoEm<259200000)
  const x=visiveis.find(x=>['revisar','pendente'].includes(x.estado))||visiveis[0]
  b.hidden=!(lsHosted&&lsOfConfig()?.enabled&&!pausado()&&(x||erro))
  if(!b.hidden){
   b.innerHTML=lsIcon('M4 17a9 9 0 1 1 4 3l-5 1zM8 12l3 3 5-6')+'<span><small>'+(x?.tipo==='muse'?'Muse':'WhatsApp')+' · '+(erro?'Verificar conexão':esc(situacao(x)))+'</small><b>'+esc(erro?'Revisar conexão':descrever(x))+'</b></span><strong>›</strong>'
  }
  const p=ls('ls-wa-painel')
  if(!p)return
  if(soStatus||p.querySelector('textarea:focus')){
   ls('wa-status').textContent=textoStatus()
   ls('wa-consultar').disabled=ocupado||lsBusy
   if(!soStatus&&p.querySelector('textarea:focus'))p.dataset.atualizar='1'
  }else painel()
 }
 function mudar(id,acao,opcao){
  try{
   carregar()
   const x=itens.find(r=>r.id===id)
   if(!x)return
   let alteracao
   if(acao==='desfazer'&&x.apelido)alteracao={estado:'desfeita',apelido:undefined}
   else if(acao==='cancelar'&&(pendente(x)||['esclarecer','audio_indisponivel','teste'].includes(x.estado)))alteracao={estado:'cancelada',opcoes:undefined,frase:undefined}
   else if(acao==='corrigir'&&['esclarecer','audio_indisponivel'].includes(x.estado)){
    const r=AgenteLastro.decodificar(opcao,x.enviadoEm)
    if(!r.pedido){erro='Use uma frase como “Ontem comprei um gás de 160 reais”.';return painel()}
    const estado=x.simulacao||r.estado==='teste'?'teste':recente()?'aguardando':'recebida'
    alteracao={...r,estado,frase:undefined}
   }
   else if(acao==='escolher'&&ativa()&&bancoAtual&&['revisar','pendente'].includes(x.estado)&&x.opcoes?.includes(opcao)){
    const r=AgenteLastro.conferir(x.pedido,bancoAtual,ctx,mapa,Date.now(),opcao,{confirmarPendente:true})
    if(r.estado!=='nomeada'){erro='Não foi possível confirmar essa compra. Atualize os cartões.';desenhar();return}
    alteracao={...r,opcoes:undefined}
   }
   if(alteracao){
    const proxima=itens.map(t=>t.id===id?{...t,...alteracao}:t)
    const leitura=recente()
    salvar(['corrigir','escolher'].includes(acao)&&leitura?atualizar(proxima,[],leitura,ctx,Date.now()):proxima)
    if(acao==='corrigir')conferirCartoes()
    erro='';render()
   }
  }catch{erro='Não foi possível salvar a alteração neste iPhone.'}
  desenhar()
 }
 function painel(){
  const parou=pausado(),cfg=lsOfConfig()
  const ajudaAberta=ls('wa-ajuda')?.open??!itens.length
  const rascunhos=new Map()
  for(const t of document.querySelectorAll('#ls-wa-painel textarea[data-pedido]')){
   if(t.value!==t.defaultValue)rascunhos.set(t.dataset.pedido,t.value)
  }
  const bloco=(x,i)=>{
   const p=x.pedido,origem=x.tipo==='muse'?'Muse':x.tipo==='audio'?'Áudio':'Texto'
   const t=x.apelido&&ctx.find(t=>t.id===x.apelido.id)
   const data=p?dia(p.dia):new Date(x.enviadoEm).toLocaleDateString('pt-BR')
   let detalhe='',acoes=''
   if(['esclarecer','audio_indisponivel'].includes(x.estado)){
    if(!lsHidden){
     detalhe='<label class="wa-frase">Corrigir a mensagem de '+esc(data)+'<textarea data-pedido="'+x.id+'" maxlength="400" rows="3" placeholder="Ontem comprei gás por 160 reais">'+esc(x.frase||'')+'</textarea></label>'
     acoes='<button type="button" class="wa-principal" data-wa="corrigir">Conferir correção</button>'
    }
    acoes+='<button type="button" class="wa-secundaria" data-wa="cancelar">Descartar</button>'
   }else if(x.apelido){
    detalhe=t&&AgenteLastro.corresponde(t,x.apelido)?'<small>Nome no banco · '+esc(lsHidden?'••••':t.nome)+'</small>':'<small>A compra original não está disponível nesta leitura.</small>'
    acoes='<button type="button" class="wa-secundaria" data-wa="desfazer">'+(!x.apelido.nome?'Desfazer categoria':x.apelido.categoria?'Desfazer nome e categoria':'Desfazer nome')+'</button>'
   }else if(pendente(x)){
    if(['revisar','pendente'].includes(x.estado)&&p){
     const opcoes=ativa()&&bancoAtual?(x.opcoes||[]).map((id,j)=>{
      const escolha=AgenteLastro.conferir(p,bancoAtual,ctx,mapa,Date.now(),id,{confirmarPendente:true})
      if(escolha.estado!=='nomeada')return ''
      const r=ctx.find(t=>t.id===id),c=cardById(r.cardId)
      const acao=p.somenteCategoria?'Confirmar categoria':p.categoria?'Confirmar descrição e categoria':'Confirmar descrição'
      const cartao=lsHidden?'Cartão':[c?.nome||'Cartão',c?.final?'final '+c.final:''].filter(Boolean).join(' · ')
      return '<button type="button" class="wa-escolha" data-wa="escolher" data-pos="'+j+'">'+
       '<small>'+esc(lsHidden?'Compra no cartão':r.nome)+' · '+fmt(r.valor)+'</small>'+
       '<small>'+esc(cartao)+(escolha.apelido.confirmadaPorUsuario?' · Pendente no banco':'')+'</small>'+
       '<strong class="wa-principal">'+acao+'</strong></button>'
     }).join(''):''
     acoes=opcoes||'<button type="button" class="wa-principal" data-wa="atualizar">'+lsIcon('M20 6v5h-5M4 18v-5h5M20 11a8 8 0 0 0-14-4M4 13a8 8 0 0 0 14 4')+'<span>Atualizar cartões para revisar</span></button>'
    }
    acoes+='<button type="button" class="wa-secundaria" data-wa="cancelar">Cancelar pedido</button>'
   }
   const frase=x.frase&&!lsHidden&&x.estado!=='esclarecer'&&Date.now()-x.enviadoEm<259200000?'<small class="wa-frase">“'+esc(x.frase)+'”</small>':''
   return '<article data-idx="'+i+'"><small>'+origem+' · '+esc(data)+(p?.categoria&&!p.somenteCategoria&&!lsHidden?' · '+esc(CAT_NAMES[p.categoria]):'')+(p?.cartao&&!lsHidden?' · '+esc(p.cartao):'')+'</small><b>'+esc(descrever(x))+'</b>'+frase+'<p>'+esc(situacao(x))+'</p>'+detalhe+
    (acoes?'<div class="wa-acoes">'+acoes+'</div>':'')+'</article>'
  }
  const sc=ls('ls-dialog').scrollTop
  lsDialog(itens.some(x=>x.tipo==='muse')?'WhatsApp e Muse':'WhatsApp', '<div id="ls-wa-painel">'+
   '<p id="wa-status" role="status">'+esc(textoStatus())+'</p>'+
   '<div class="wa-atalhos"><button id="wa-consultar" class="ls-action" '+(ocupado||lsBusy?'disabled':'')+'>'+(parou?'Retomar conferência':!cfg?.enabled?'Open Finance':'Conferir agora')+'</button>'+
   '<a class="wa-chat" href="https://wa.me/15556477836" target="_blank" rel="noopener noreferrer">Abrir conversa ↗</a></div>'+
   '<details id="wa-ajuda"'+(ajudaAberta?' open':'')+'><summary>Como enviar um pedido</summary>'+
   '<p>Envie um texto ou áudio de até 30 segundos. Por exemplo, “Ontem comprei gás por 160 reais”. Para simular, comece com “Teste”.</p>'+
   '<p>Diga hoje, ontem, anteontem ou uma data, como “dia 11”. Se você não indicar o cartão, o Lastro busca em todos os cartões sincronizados. Se houver dúvida, você escolhe a compra.</p>'+
   '<p>Para dar um nome, diga “A compra de hoje de 18,50 pode nomear como café da manhã”. O nome aparece em Gastos de hoje e em Cartão.</p>'+
   '<p>O Lastro busca pedidos ao abrir, ao voltar para o app e a cada 30 segundos enquanto estiver em uso.</p></details>'+
   '<div class="wa-lista">'+(itens.length?itens.map(bloco).join(''):'<small>Nenhum pedido recebido neste iPhone.</small>')+'</div>'+
   '<small>Você pode confirmar a descrição de uma compra pendente. O status bancário acompanha as atualizações do cartão. O acesso a áudios é temporário.</small>'+
   (!parou?'<button id="wa-pausar" class="ls-link">Pausar conferência no iPhone</button>':'')+'</div>')
  for(const t of document.querySelectorAll('#ls-wa-painel textarea[data-pedido]')){
   if(rascunhos.has(t.dataset.pedido))t.value=rascunhos.get(t.dataset.pedido)
   t.onblur=()=>{
    const p=t.closest('#ls-wa-painel')
    if(p?.dataset.atualizar)setTimeout(()=>{if(p.isConnected&&!p.querySelector('textarea:focus'))painel()},250)
   }
  }
  ls('ls-dialog').scrollTop=sc
  ls('wa-consultar').onclick=()=>{
   if(parou)lastroStore.removeItem(pausa)
   voltar()
   if(!cfg?.enabled)return lsFinance()
   const consulta=lsOfSync(false,cfg.from,true)
   desenhar()
   consulta.finally(desenhar)
  }
  if(ls('wa-pausar'))ls('wa-pausar').onclick=()=>{lastroStore.setItem(pausa,'1');interromper();desenhar()}
  ls('ls-wa-painel').querySelectorAll('[data-wa]').forEach(btn=>{
   const x=itens[Number(btn.closest('article').dataset.idx)]
   if(btn.dataset.wa==='atualizar')btn.onclick=()=>ls('wa-consultar').click()
   else btn.onclick=()=>mudar(x.id,btn.dataset.wa,btn.dataset.wa==='corrigir'?btn.closest('article').querySelector('textarea').value:x.opcoes?.[Number(btn.dataset.pos)])
  })
 }
 const instrucoesMuse='Use o conector personalizado privado Lastro que já criamos ou, se ainda não existir, crie um. A documentação está em https://lastro-whatsapp-teste-gv32.vercel.app/api/muse. Use só esse endereço HTTPS, sem redirecionamentos. O Lastro vai gerar a credencial aleatória no meu iPhone. Confirme se o campo do formulário seguro do conector recebe somente a chave, sem o prefixo Bearer. Se não existir um campo seguro, pare. Não peça a chave no chat, não a exiba nem a registre. Configure o cofre para aplicar a chave como Bearer no cabeçalho Authorization. Após conectar, faça só a ação teste com dados fictícios, devolva o codigoPublico iniciado por LS- e aguarde minha autorização. Depois, envie apenas pedidos explícitos para nomear ou categorizar compras. Pergunte em caso de dúvida. Não consulte nem solicite dados bancários.'
 // Só a impressão pública fica no iPhone entre as trocas de app.
 const pendenciaMuse='lastro-muse-vinculo-v1'
 function esperadoMuse(device){
  try{
   const r=JSON.parse(localStorage.getItem(pendenciaMuse)||'null')
   if(r&&r.aparelho===device.pub&&r.ate>Date.now()&&/^LS-[a-f0-9]{32}$/.test(r.codigo))return r.codigo
   if(r)localStorage.removeItem(pendenciaMuse)
  }catch{}
  return ''
 }
 async function copiarChaveMuse(device){
  if(!lsHosted||lsExample||!window.isSecureContext||!crypto.subtle||!navigator.clipboard?.writeText)throw Error()
  const bytes=crypto.getRandomValues(new Uint8Array(32))
  const chave=lsHex(bytes)
  bytes.fill(0)
  // No Safari, iniciar a gravação durante o toque, antes de qualquer await.
  const [,hash]=await Promise.all([
   navigator.clipboard.writeText(chave),
   crypto.subtle.digest('SHA-256',new TextEncoder().encode(chave))
  ])
  const codigo='LS-'+lsHex(hash).slice(0,32)
  localStorage.setItem(pendenciaMuse,JSON.stringify({codigo,aparelho:device.pub,ate:Date.now()+1800000}))
  if(esperadoMuse(device)!==codigo)throw Error()
 }
 async function muse(){
  lsDialog('Muse','<div id="ls-muse"><p role="status">Conferindo o vínculo deste iPhone…</p></div>')
  ls('ls-dialog').scrollTop=0
  const el=ls('ls-muse')
  const atual=()=>ls('ls-muse')===el
  let device
  function tela(cfg,aviso=''){
   if(!atual())return
   const ativo=cfg?.ativo===true
   const exemplo=lsExample
   const pronto=device&&cfg&&lsOfConfig()?.enabled
   const fluxo='<div class="muse-exemplo"><span>Exemplo de pedido</span><p>“Ontem comprei gás por 160 reais. Coloque em moradia.”</p><div><b>Gás</b><b>R$ 160,00</b></div><span>Ontem · Moradia</span></div>'
   const info='<p>O Muse pode enviar nomes e categorias. Só o iPhone confere os cartões. Se houver mais de uma compra possível, você escolhe.</p>'
   const pendente=pronto&&!ativo&&esperadoMuse(device)
   const instrucoes='<details class="muse-etapa" '+(pendente?'':'open')+'><summary>1. Preparar o conector</summary>'+
    '<p>Envie as instruções ao Muse para criar ou ajustar o conector Lastro. Confirme que há um campo de credencial no formulário.</p>'+
    '<button class="ls-link" id="muse-copiar">Copiar instruções</button>'+
    '<textarea aria-label="Instruções para o Muse" readonly hidden>'+esc(instrucoesMuse)+'</textarea></details>'+
    '<div class="muse-etapa"><b>2. Adicionar a chave no Muse</b>'+
    '<p>Confira o site no formulário do conector Lastro.</p><code>'+host+'</code>'+
    '<p>Cole a chave só no campo de credencial, sem “Bearer”. Toque em Conectar. Nunca cole a chave na conversa.</p>'+
    '<button class="ls-action" id="muse-gerar" type="button">Gerar e copiar chave</button>'+
    '<p id="muse-copia" role="status"></p></div>'
   const form='<form class="muse-etapa" id="muse-vinculo"><b>3. Confirmar no Lastro</b>'+
    '<label>Código público devolvido pelo Muse<input id="muse-codigo" required type="text" placeholder="LS-…" maxlength="35" autocapitalize="none" autocomplete="off" autocorrect="off" spellcheck="false"></label>'+
    '<button class="ls-action" type="submit" disabled>Autorizar por 30 dias</button></form>'
   const nota='<p class="muse-nota">O Muse recebe o que você escrever na conversa. O Lastro não envia extratos, saldos ou credenciais ao Muse. Os pedidos expiram em 72 horas.</p>'
   el.innerHTML=(ativo?'<div class="muse-selo">Conectado até '+esc(new Date(cfg.expira).toLocaleDateString('pt-BR'))+' · …'+esc(cfg.final)+'</div>':
    exemplo?'<div class="muse-selo">Demonstração · sem conexão</div>':'')+info+
    (ativo?'<p>'+(pausado()||!lsOfConfig()?.enabled?'A conferência está pausada neste iPhone.':'A próxima sincronização dos cartões vai conferir os pedidos.')+'</p>'+
     '<button id="muse-pedidos" class="ls-action">Ver pedidos e desfazer</button>'+fluxo+
     '<details><summary>Desconectar Muse</summary><p>Isso bloqueia novos pedidos e descarta os que ainda não chegaram ao iPhone. Os já recebidos continuam no histórico local.</p><button id="muse-revogar" class="ls-link">Confirmar desconexão</button></details>':
     exemplo?fluxo+'<p>Para autorizar o Muse, use o Lastro pelo ícone do iPhone vinculado ao Open Finance.</p>':
     pronto?instrucoes+form+'<details><summary>Ver exemplo</summary>'+fluxo+'</details>':
     '<p>Abra pelo ícone do iPhone vinculado e confira se o Open Finance está ativo.</p><button class="ls-link" id="muse-repetir">Conferir vínculo de novo</button>')+
    '<p id="muse-aviso" role="status">'+esc(aviso)+'</p>'+nota
   const msg=ls('muse-aviso')
   if(ls('muse-repetir'))ls('muse-repetir').onclick=muse
   if(ls('muse-pedidos'))ls('muse-pedidos').onclick=painel
   if(ls('muse-copiar'))ls('muse-copiar').onclick=async e=>{
    const btn=e.currentTarget
    try{await navigator.clipboard.writeText(instrucoesMuse);btn.textContent='Instruções copiadas'}
    catch{const campo=el.querySelector('textarea');campo.hidden=false;campo.select();btn.textContent='Selecione e copie o texto abaixo'}
   }
   async function alterar(botao,acao,ids){
    botao.disabled=true;msg.textContent='Aguarde…'
    try{
     const result=await chamada(device,acao,ids)
     if(result.ativo!==(acao==='muse-ativar'))throw Error()
     if(result.ativo){try{localStorage.removeItem(pendenciaMuse)}catch{}}
     tela(result,result.ativo?'Vínculo autorizado.':'Muse desconectado.')
     if(atual())ls('ls-dialog').scrollTop=0
    }catch{botao.disabled=false;msg.textContent='Não consegui confirmar a alteração. Reabra Muse para conferir o vínculo.'}
   }
   if(ls('muse-revogar'))ls('muse-revogar').onclick=e=>alterar(e.currentTarget,'muse-revogar',[])
   if(ls('muse-gerar')){
    const gerar=ls('muse-gerar'),copiar=ls('muse-copiar'),campo=ls('muse-codigo')
    const autorizar=ls('muse-vinculo').querySelector('button'),aviso=ls('muse-copia')
    const informar=texto=>{
     gerar.textContent='Gerar outra chave'
     gerar.className='ls-link'
     aviso.textContent=texto
    }
    if(pendente)informar('Chave já gerada. Use o código público do teste em até 30 minutos. Gerar outra chave invalida o código anterior.')
    gerar.onclick=async()=>{
     if(esperadoMuse(device)&&!window.confirm('Substituir a chave pendente? Você precisará colar a nova chave no formulário do Muse.'))return
     gerar.disabled=true;copiar.disabled=true;autorizar.disabled=true;campo.value=''
     aviso.textContent='';msg.textContent=''
     try{
      await copiarChaveMuse(device)
      informar('Chave copiada. Cole no formulário do Muse agora. Depois, copie o código LS- do teste para substituir a chave na área de transferência.')
      el.querySelector('details').open=false
     }catch{aviso.textContent='Não foi possível concluir a cópia. Confira a permissão de copiar no iPhone e tente de novo. Não cole nada ainda.'}
     finally{gerar.disabled=false;copiar.disabled=false}
    }
    const conferir=()=>{
     const codigo=campo.value.trim(),esperado=esperadoMuse(device)
     autorizar.disabled=true
     if(!esperado){msg.textContent='Gere a chave neste iPhone antes de validar o código. O prazo é de 30 minutos.';return false}
     if(!/^LS-[a-f0-9]{32}$/.test(codigo)){msg.textContent='Use o código público LS- do teste, com 32 caracteres depois do hífen.';return false}
     if(codigo!==esperado){msg.textContent='O código não corresponde à última chave. Confira o conector e repita o teste no Muse.';return false}
     msg.textContent='Código conferido neste iPhone.'
     autorizar.disabled=false
     return true
    }
    campo.onpaste=e=>{
     const valor=e.clipboardData?.getData('text/plain')?.trim()||''
     e.preventDefault()
     campo.value=/^LS-[a-f0-9]{32}$/.test(valor)?valor:''
     conferir()
    }
    campo.oninput=conferir
    ls('muse-vinculo').onsubmit=e=>{
     e.preventDefault()
     if(autorizar.disabled||!conferir())return
     gerar.disabled=true;campo.disabled=true
     alterar(autorizar,'muse-ativar',[campo.value.trim()]).finally(()=>{gerar.disabled=false;campo.disabled=false})
    }
   }
  }
  if(!lsHosted||lsExample)return tela()
  try{
   device=await lsDevice()
   if(!device||!atual())return tela()
   const cfg=await chamada(device,'muse-status')
   if(typeof cfg.ativo!=='boolean')throw Error()
   tela(cfg)
  }catch{tela(null,'Não consegui verificar este iPhone. Confira a internet e tente novamente.')}
 }
 return {automatico,interromper,muse,projetar,detalhes,nome,iniciar,desenhar,painel,consultar,atualizar,valido,key}
})()
if(typeof module!=='undefined')module.exports=LastroWA
