// Estado local. Nunca gravar a descrição personalizada sobre a transação original.
const LastroWA=(()=>{
 const host='lastro-whatsapp-teste-gv32.vercel.app'
 const key='lastro-wa-v1',pausa='lastro-wa-pausa'
 const abc=/^\d{13}-[a-f0-9]{64}$/
 const finais=new Set(['teste','nomeada','desfeita','cancelada','expirado','esclarecer','audio_indisponivel','identificada'])
 const status={
  aguardando:'Aguardando o lançamento do banco',pendente:'Aguardando confirmação do banco',
  incompleto:'Leitura incompleta. Vou conferir de novo.',cartao:'Cartão não encontrado nesta leitura',
  naoImportada:'Compra preservada no histórico',identificada:'Essa compra já tem um nome',
  expirado:'Prazo encerrado sem alteração',nomeada:'Nome salvo',desfeita:'Nome desfeito',
  cancelada:'Pedido cancelado',revisar:'Escolha a compra',teste:'Teste recebido · nenhuma compra alterada',
  esclarecer:'Confira o que entendi ou escreva a compra abaixo.',
  transcrevendo:'Transcrevendo áudio…',audio_indisponivel:'Não consegui ler o áudio. Envie por texto ou renove o acesso à mídia.'
 }
 function valido(v){
  return Array.isArray(v)&&v.every(x=>x&&typeof x.id==='string'&&abc.test(x.id)&&
    Number.isSafeInteger(x.enviadoEm)&&Number(x.id.slice(0,13))===x.enviadoEm&&
    Object.hasOwn(status,x.estado)&&(x.frase==null||typeof x.frase==='string'&&x.frase.length<=400)&&
    (!x.opcoes||Array.isArray(x.opcoes)&&x.opcoes.every(s=>typeof s==='string'))&&
    (!x.apelido||x.estado==='nomeada'&&typeof x.apelido.nome==='string'&&typeof x.apelido.id==='string')&&
    (!x.pedido||typeof x.pedido.item==='string'&&typeof x.pedido.cartao==='string'&&
      /^\d{4}-\d\d-\d\d$/.test(x.pedido.dia)&&Number.isSafeInteger(x.pedido.centavos)&&x.pedido.centavos>0&&
      x.pedido.expira===x.enviadoEm+259200000))
 }
 function nomes(v){return new Map(v.filter(x=>x.estado==='nomeada'&&x.apelido).map(x=>[x.apelido.id,x.apelido]))}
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
   ativos.set(x.id,recebido)
  }
  const mapa=nomes(anteriores)
  const novos=[]
  for(const x of [...ativos.values()].sort((a,b)=>a.enviadoEm-b.enviadoEm)){
   if(!x.apelido&&agora-x.enviadoEm>259200000)continue
   if(finais.has(x.estado)||!x.pedido){novos.push(x);continue}
   const r=AgenteLastro.conferir(x.pedido,banco,linhas,mapa,agora)
   // Depois de uma dúvida, nunca fechar automaticamente se uma das opções sumir.
   if(x.revisao&&r.estado==='nomeada'){
    r.estado='revisar';r.opcoes=[r.apelido.id];delete r.apelido
   }
   if(r.apelido)mapa.set(r.apelido.id,r.apelido)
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
 async function consultar(device,banco){
  if(!lsHosted||!device||pausado())return
  bancoAtual=banco
  if(ocupado)return
  ocupado=true;erro='';desenhar()
  try{
   const {pedidos}=await chamada(device,'buscar')
   if(!valido(pedidos)||pedidos.some(x=>x.apelido||!['aguardando','transcrevendo','esclarecer','teste','audio_indisponivel'].includes(x.estado)))throw Error()
   if(pausado()||!lsOfConfig()?.enabled)return
   carregar()
   const novas=atualizar(itens,pedidos,bancoAtual,ctx,Date.now())
   if(novas.length||itens.length)salvar(novas)
   ultima=Date.now()
   if(novas.length)render()
   const ids=pedidos.filter(x=>x.estado!=='transcrevendo').map(x=>x.id)
   if(ids.length)await chamada(device,'confirmar',ids)
   if(pedidos.some(x=>x.estado==='transcrevendo'&&Date.now()-x.enviadoEm<300000)){
    const lote=bancoAtual
    setTimeout(()=>{if(!document.hidden&&navigator.onLine&&lsOfConfig()?.enabled&&lote===bancoAtual&&Date.now()-ultima<120000)consultar(device,lote)},20000)
   }
  }catch{erro='Não consegui atualizar o WhatsApp. Tente de novo no iPhone vinculado.'}
  finally{ocupado=false;desenhar()}
 }
 function iniciar(){
  try{carregar()}catch{erro='Não consegui ler os nomes deste aparelho.'}
 }
 const dia=s=>s.split('-').reverse().join('/')
 const descrever=x=>x.pedido?(lsHidden?'Compra no cartão':(x.apelido?.nome||x.pedido.titulo||x.pedido.item[0].toUpperCase()+x.pedido.item.slice(1))+' · '+fmt(x.pedido.centavos/100)):x.tipo==='audio'?'Mensagem de voz':'Mensagem de texto'
 const pendente=x=>!finais.has(x.estado)
 function desenhar(){
  const b=ls('ls-wa')
  if(!b)return
  const visiveis=itens.filter(r=>pendente(r)||Date.now()-r.enviadoEm<259200000)
  const x=visiveis.find(x=>x.estado==='revisar')||visiveis[0]
  b.hidden=!(lsHosted&&lsOfConfig()?.enabled&&!pausado()&&(x||erro))
  if(!b.hidden){
   b.innerHTML=lsIcon('M4 17a9 9 0 1 1 4 3l-5 1zM8 12l3 3 5-6')+'<span><small>WhatsApp · '+(erro?'Verificar conexão':esc(status[x.estado]))+'</small><b>'+esc(erro?'Revisar conexão':descrever(x))+'</b></span><strong>›</strong>'
  }
  if(ls('ls-wa-painel')&&!ls('ls-wa-painel').querySelector('textarea:focus'))painel()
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
    alteracao={...r,estado:x.simulacao?'teste':r.estado,frase:undefined}
   }
   else if(acao==='escolher'&&bancoAtual&&x.estado==='revisar'&&x.opcoes.includes(opcao)){
    const r=AgenteLastro.conferir(x.pedido,bancoAtual,ctx,mapa,Date.now(),opcao)
    if(r.estado!=='nomeada'){erro='Não foi possível confirmar essa compra. Atualize os cartões.';desenhar();return}
    alteracao={...r,opcoes:undefined}
   }
   if(alteracao){
    const proxima=itens.map(t=>t.id===id?{...t,...alteracao}:t)
    salvar(acao==='corrigir'&&bancoAtual?atualizar(proxima,[],bancoAtual,ctx,Date.now()):proxima)
    erro='';render()
   }
  }catch{erro='Não foi possível salvar a alteração neste iPhone.'}
  desenhar()
 }
 function painel(){
  const parou=pausado(),cfg=lsOfConfig()
  const bloco=(x,i)=>{
   const p=x.pedido,origem=x.tipo==='audio'?'Áudio':'Texto'
   const t=x.apelido&&ctx.find(t=>t.id===x.apelido.id)
   const data=p?dia(p.dia):new Date(x.enviadoEm).toLocaleDateString('pt-BR')
   let extra=''
   if(['esclarecer','audio_indisponivel'].includes(x.estado)){
    extra=(!lsHidden?'<label class="wa-frase">Corrigir a mensagem de '+esc(data)+'<textarea maxlength="400" rows="3" placeholder="Ontem comprei gás por 160 reais">'+esc(x.frase||'')+'</textarea></label><button class="ls-link" data-wa="corrigir">Conferir correção</button> · ':'')+'<button class="ls-link" data-wa="cancelar">Descartar</button>'
   }else if(x.apelido){
    extra=t&&nome(t)===x.apelido.nome?'<small>Nome no banco · '+esc(lsHidden?'••••':t.nome)+'</small>':'<small>A compra original não está disponível nesta leitura.</small>'
    extra+='<button class="ls-link" data-wa="desfazer">Desfazer nome</button>'
   }else if(pendente(x)){
    if(x.estado==='revisar'){
     const opcoes=(x.opcoes||[]).map((id,j)=>{
      const r=ctx.find(t=>t.id===id),c=r&&cardById(r.cardId)
      if(!r||mapa.has(id)||r.local==='Pendente no banco'||bancoAtual?.protegidas?.includes(id))return ''
      return '<button class="wa-escolha" data-wa="escolher" data-pos="'+j+'">'+esc(lsHidden?'Compra':r.nome)+'<small>'+esc(c?.nome||'Cartão')+' · '+esc(lsHidden?'••••':c?.final||'')+' · '+fmt(r.valor)+'</small></button>'
     }).join('')
     extra+=bancoAtual&&opcoes?opcoes:'<small>Atualize os cartões para conferir as opções.</small>'
    }
    extra+='<button class="ls-link" data-wa="cancelar">Cancelar pedido</button>'
   }
   const frase=x.frase&&!lsHidden&&x.estado!=='esclarecer'&&Date.now()-x.enviadoEm<259200000?'<small class="wa-frase">“'+esc(x.frase)+'”</small>':''
   return '<article data-idx="'+i+'"><small>'+origem+' · '+esc(data)+(p?.cartao&&!lsHidden?' · '+esc(p.cartao):'')+'</small><b>'+esc(descrever(x))+'</b>'+frase+'<p>'+esc(status[x.estado])+'</p>'+extra+'</article>'
  }
  const sc=ls('ls-dialog').scrollTop
  lsDialog('WhatsApp', '<div id="ls-wa-painel"><p>Envie uma compra por texto ou áudio de até 30 segundos. O iPhone confere os cartões na próxima sincronização.</p>'+
   '<a class="wa-chat" href="https://wa.me/15556477836" target="_blank" rel="noopener noreferrer">Abrir conversa ↗</a>'+
   '<p>“Ontem comprei um gás de 160 reais.”</p>'+
   '<small>Você pode dizer hoje, ontem, anteontem ou a data, como “dia 11”. Sem indicar o cartão, a busca inclui todos os cartões sincronizados. Para dar um nome, diga “A compra de hoje de 18,50 pode nomear como café da manhã”. O nome aparece em Gastos de hoje e em Cartão. Se houver dúvida, você escolhe a compra. Para simular, comece com “Teste”.</small>'+
   '<p role="status">'+esc(erro||(!cfg?.enabled?'Ative o Open Finance no iPhone vinculado.':parou?'Conferência pausada neste aparelho.':ocupado?'Buscando pedidos…':ultima?'Conferido em '+lsSyncTime(ultima):'Os pedidos ficam disponíveis por 72 horas.'))+'</p>'+
   '<button id="wa-consultar" class="ls-action" '+(ocupado||lsBusy?'disabled':'')+'>'+(parou?'Retomar conferência':!cfg?.enabled?'Open Finance':'Conferir agora')+'</button>'+
   '<div class="wa-lista">'+(itens.length?itens.map(bloco).join(''):'<small>Nenhum pedido recebido neste iPhone.</small>')+'</div>'+
   '<small>A confirmação aparece aqui. O acesso a áudios é temporário. Se ele expirar, envie texto.</small>'+
   (!parou?'<button id="wa-pausar" class="ls-link">Pausar conferência no iPhone</button>':'')+'</div>')
  ls('ls-dialog').scrollTop=sc
  ls('wa-consultar').onclick=()=>{
   if(parou)lastroStore.removeItem(pausa)
   if(!cfg?.enabled)return lsFinance()
   const consulta=lsOfSync(false,cfg.from)
   desenhar()
   consulta.finally(desenhar)
  }
  if(ls('wa-pausar'))ls('wa-pausar').onclick=()=>{lastroStore.setItem(pausa,'1');bancoAtual=null;desenhar()}
  ls('ls-wa-painel').querySelectorAll('[data-wa]').forEach(btn=>{
   const x=itens[Number(btn.closest('article').dataset.idx)]
   btn.onclick=()=>mudar(x.id,btn.dataset.wa,btn.dataset.wa==='corrigir'?btn.closest('article').querySelector('textarea').value:x.opcoes?.[Number(btn.dataset.pos)])
  })
 }
 return {nome,iniciar,desenhar,painel,consultar,atualizar,valido,key}
})()
if(typeof module!=='undefined')module.exports=LastroWA
