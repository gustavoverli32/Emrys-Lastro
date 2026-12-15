
const lsExample=new URLSearchParams(location.search).has('exemplo')
const lsLocal=location.origin==='http://127.0.0.1:43818'&&!lsExample
const lsHosted=!lsExample&&(['https://emrys-lastro.web.app','https://emrys-lastro.firebaseapp.com'].includes(location.origin)||
 (location.origin==='https://gustavoverli32.github.io'&&location.pathname.startsWith('/Emrys-Lastro/')))
const lsService='lastro-openfinance-gv32.vercel.app'
const lsPreference='lastro-of-v1'
let lsLastAttempt=0,lsOfStatus='',lsOfStarted=false
const lsMemory=new Map()
let lsRefreshPending=false
function lsRefreshRecords(){
 if(lsRefreshPending)return
 lsRefreshPending=true
 queueMicrotask(()=>{lsRefreshPending=false;lsShowRecords(Lastro.readSaved(lastroStore).payload)})
}
const lastroStore=lsExample?{getItem:k=>lsMemory.get(k),setItem:(k,v)=>lsMemory.set(k,v),removeItem:k=>lsMemory.delete(k)}:{getItem:k=>localStorage.getItem(k),setItem(k,v){localStorage.setItem(k,v);lsRefreshRecords()},removeItem(k){localStorage.removeItem(k);lsRefreshRecords()}}
let lsHidden=false,lsSelected='',lsCurrent='dash',lsSession='',lsRev=0,lsBusy=false,lsTouch=Date.now(),lsRead=0
const ls=id=>document.getElementById(id)
const lsIcon=(d)=>'<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>'
const lsEye=()=>{ls('ls-eye').innerHTML=lsIcon('M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0'+(lsHidden?'M3 3L21 21':''));ls('ls-eye').ariaLabel=lsHidden?'Mostrar valores':'Ocultar valores'}
function lsHide(){lsHidden=!lsHidden;lsEye();render()}
function lsTitle(n){lsCurrent=n;ls('ls-title').textContent=({dash:'Visão geral',cartao:'Meus cartões',receitas:'Receitas',despesas:'Despesas',recorrentes:'Recorrentes',historico:'Histórico',financiamento:'Financiamento'})[n]}
function lsWarn(msg){ls('ls-notice').textContent=msg}
const lsCount=(n,one,many)=>n+' '+(n===1?one:many)
function lsShowRecords(payload){
 if(lsExample)return
 const s=Lastro.summary(payload),el=ls('ls-records')
 el.hidden=false
 el.querySelector('span').textContent=!s.found?'Dados deste aparelho':
  s.months.length?lsCount(s.months.length,'mês com registros','meses com registros'):
  s.financed?'Financiamento salvo':'Registros salvos'
}
function lsReview(){
 const {payload,errors}=Lastro.readSaved(lastroStore)
 if(errors.length)return lsReadProblem(errors)
 const s=Lastro.summary(payload)
 const row=(name,value)=>'<div class="ls-row"><span>'+name+'</span><b>'+value+'</b></div>'
 const date=k=>k.slice(5)+'/'+k.slice(0,4)
 const range=s.months.length>1?date(s.months[0])+' a '+date(s.months.at(-1)):s.months.length?date(s.months[0]):'Sem lançamentos'
 const details=row('Histórico',range)+row('Receitas',s.income)+row('Despesas',s.expenses)+
  row('Recorrentes',s.recurring)+row('Cartões',s.cards)+row('Compras',s.tx)+
  row('Parcelas pagas',s.financed?s.payments+' de '+(payload.finData.numParcelas||'—'):'Sem financiamento')+
  row('Amortizações',s.extra)+row('Comprovantes',s.proofs)
 lsDialog('Dados deste aparelho',s.found?
  (lsExample?'<p>Exemplo com dados fictícios.</p>':'<p>O Lastro abriu os registros deste aparelho. Não é preciso importar de novo.</p>')+details+
  '<div class="ls-review-actions">'+(s.months.length?'<button class="ls-link" onclick="lsClose();goTab(\'historico\')">Ver histórico →</button>':'')+
  (s.financed?'<button class="ls-link" onclick="lsClose();goTab(\'financiamento\')">Ver financiamento →</button>':'')+
  (s.tx?'<button class="ls-link" onclick="lsClose();goTab(\'cartao\')">Ver compras →</button>':'')+'</div>'+
  '<button class="ls-action" onclick="lsSaveCopy()">Salvar cópia</button><p id="ls-copy-info" role="status">No iPhone, escolha Salvar em Arquivos. A cópia inclui os comprovantes e os dados financeiros em texto legível. Guarde-a em um local privado.</p>':
  '<p>Não encontrei lançamentos ou financiamento nesta instalação. No iPhone, abra pelo mesmo ícone que usava antes da atualização. Mantenha o ícone e os dados do site.</p><p>Se tiver um arquivo de backup do Lastro, confira o resumo antes de restaurar.</p><p><a href="?exemplo=1">Explorar com dados de exemplo →</a></p>')
 ls('ls-dialog').insertAdjacentHTML('beforeend','<button class="ls-link" onclick="lsClose();openSyncModal()">Backup e restauração →</button>')
}
function lsReadProblem(errors){
 const labels={data:'histórico',recs:'despesas recorrentes',recsR:'receitas recorrentes',ctx:'compras',cards:'cartões',finData:'financiamento'}
 lsDialog('Confira os registros','<p>Não foi possível ler '+errors.map(n=>labels[n]).join(', ')+'. Os dados anteriores foram preservados. Salve uma cópia antes de tentar novamente.</p><button class="ls-action" onclick="lsSaveCopy(true)">Salvar cópia original</button><p id="ls-copy-info"></p><button class="ls-link" onclick="location.reload()">Tentar novamente</button>')
 const dlg=ls('ls-dialog')
 dlg.querySelector('.ls-icon').hidden=true
 dlg.oncancel=e=>e.preventDefault()
}
async function lsSaveCopy(raw=false){
 const info=ls('ls-copy-info')
 try{
  const body=raw?{sections:Object.fromEntries(Object.entries(Lastro.storageKeys).map(([n,k])=>[n,lastroStore.getItem(k)]))}:getBackupPayload()
  const file=new File([JSON.stringify(body)],'lastro-'+(raw?'original':'backup')+'-'+hoje()+'.json',{type:'application/json'})
  if(navigator.share&&navigator.canShare?.({files:[file]})){
   await navigator.share({files:[file]})
   if(info)info.textContent='Confira se a cópia foi salva no destino escolhido.'
  }else lsDownload(file)
 }catch(e){if(e.name!=='AbortError'&&info)info.textContent='Não consegui salvar a cópia. Verifique o espaço livre e tente novamente.'}
}
function lsDownload(file){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(file);link.download=file.name
 document.body.append(link);link.click();link.remove()
 setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
function lsStart(){
 lsEye()
 ls('ls-filter').innerHTML='<option value="">Todas as categorias</option>'+CATS.map(k=>'<option value="'+k+'">'+CAT_NAMES[k]+'</option>').join('')
 if(lsExample){
  const k=ck(),day=d=>k+'-'+String(d).padStart(2,'0')
  const items=[[14,'Café do Bairro',18.5,'alimentacao'],[14,'Uber',32.4,'transporte'],[13,'Mercado Central',218.9,'mercado'],[12,'Cinema',54,'lazer'],[11,'Restaurante Sabor',123.8,'alimentacao'],[10,'Supermercado',255.2,'mercado'],[9,'Posto Avenida',179,'transporte'],[8,'Teatro Municipal',161,'lazer'],[7,'Mercado Central',345.9,'mercado'],[6,'Pizzaria Napoli',83,'alimentacao'],[5,'Estacionamento',113.6,'transporte'],[3,'Bistrô do Parque',257.4,'alimentacao']]
  lastroStore.setItem('orc-pro-cards-v1',JSON.stringify([{id:'c1',nome:'Itaú Platinum',cor:'#FF862E',final:'4821',limite:5000,dia:20}]))
  lastroStore.setItem('orc-pro-cardtx-v1',JSON.stringify(items.map(([d,nome,valor,cat],i)=>({id:'t'+i,cardId:'c1',nome,valor,cat,data:day(d),parcelas:1,quem:'Eu',local:''}))))
  const months={[k]:{receitas:[{nome:'Salário',valor:6000}],despesas:[]}}
  ;[2520,3190,2680,3570,3180].forEach((n,i)=>{const d=new Date(cy,cm-5+i,1);months[fk(d.getMonth(),d.getFullYear())]={receitas:[{nome:'Salário',valor:6000}],despesas:[{nome:'Despesas',valor:6000-n,cat:'outros',status:'pago'}]}})
  lastroStore.setItem('orc-pro-v2',JSON.stringify(months))
  ls('ls-notice').innerHTML='Demonstração com dados fictícios. <a href="./index.html">Sair do exemplo</a>'
 }
 if(lsLocal){
  ;['pointerdown','keydown'].forEach(e=>document.addEventListener(e,()=>lsTouch=Date.now()))
  setInterval(async()=>{
   if(!lsSession||lsBusy)return
   if(Date.now()-lsTouch>=1800000){lsLock();return}
   if(Date.now()-lsTouch<65000)await lsApi('active').catch(()=>{})
   if(lsSession&&lsRead&&Date.now()-lsRead>3600000&&!document.querySelector('dialog[open],.modal-overlay[style*="flex"]'))lsSync()
  },60000)
 }
}
function lsDialog(title,body){
 const dialog=ls('ls-dialog')
 dialog.innerHTML='<div class="ls-between"><h2>'+title+'</h2><button class="ls-icon" aria-label="Fechar" onclick="lsClose()">×</button></div>'+body
 dialog.onclose=()=>{if(!dialog.open)dialog.replaceChildren()};if(!dialog.open)dialog.showModal()
}
function lsClose(){ls('ls-dialog').close();ls('ls-dialog').replaceChildren()}
function lsExpenseAudit(){
 const month=gd(), rows=month.despesas, removed=month.despesasRetiradas||[]
 const {expenses,paid,pending}=Lastro.monthTotals(month)
 const list=rows.map((x,i)=>{
  const kind=x.cc?'Fatura':x.recurringId?'Recorrente':'Avulsa'
  return `<button class="ls-row ls-expense-line" onclick="lsClose();openRowMenu('despesa',${i})">
   <span>${i+1}. ${esc(x.nome)}<small>${kind} · ${x.status==='pago'?'Paga':'Pendente'}</small></span>
   <b>${fmt(x.valor)}</b><em aria-hidden="true">›</em></button>`
 }).join('')
 const outside=removed.length?'<h3>Fora da soma deste mês</h3>'+removed.map((x,i)=>
  `<button class="ls-row ls-expense-line" onclick="lsMoveExpense(${i},true)"><span>${esc(x.nome)}<small>${fmt(x.valor)}</small></span><b>Restaurar</b></button>`).join(''):''
 lsDialog(MN[cm]+' de '+cy,`<div class="ls-audit">
  <div class="ls-between ls-audit-total"><span>${lsCount(rows.length,'despesa','despesas')}</span><b>${fmt(expenses)}</b></div>
  <div class="ls-between"><span>Pagas</span><b>${fmt(paid)}</b></div>
  <div class="ls-between"><span>Pendentes</span><b>${fmt(pending)}</b></div>
  <div class="ls-audit-items">${list}</div>${outside}</div>`)
 ls('ls-dialog').scrollTop=0
}
function lsMoveExpense(index,restore){
 const month=gd(), rows=month.despesas.slice(), removed=(month.despesasRetiradas||[]).slice()
 const [from,to]=restore?[removed,rows]:[rows,removed]
 if(!from[index]||from[index].cc)return
 to.push(from.splice(index,1)[0])
 const next={...month,despesas:rows}
 if(removed.length)next.despesasRetiradas=removed
 else delete next.despesasRetiradas
 data[ck()]=next
 try{saveMonth()}catch{
  data[ck()]=month
  lsDialog('Alteração não salva','<p>Confira o espaço livre no aparelho. A soma anterior foi mantida.</p>')
  return
 }
 render()
 lsExpenseAudit()
}
function lsQuick(){
 lsDialog('Novo lançamento','<div class="ls-options"><button onclick="lsClose();openCcSheet()">Compra no cartão <b>＋</b></button><button onclick="lsGo(0)">Despesa <b>↗</b></button><button onclick="lsGo(1)">Receita <b>↙</b></button><button onclick="lsClose();openSyncModal()">Backup e dados locais <b>→</b></button></div>')
}
function lsGo(r){lsClose();goTab(r?'receitas':'despesas');const el=ls(r?'rNome':'dNome');el.focus();el.scrollIntoView({block:'center'})}


function lsFilter(){
 const q=ls('ls-search').value.toLocaleLowerCase().trim(),cat=ls('ls-filter').value
 const rows=ccMonth(ck(),ccFilter)
 let n=0,sum=0
 ls('ccList').querySelectorAll('.item-card').forEach((el,i)=>{
  const r=rows[i]; if(!r)return
  const match=(!cat||r.t.cat===cat)&&[r.t.nome,r.t.local,r.t.quem,cardById(r.t.cardId)?.nome].join(' ').toLowerCase().includes(q)
  el.style.display=match?'':'none'
  if(match){n++;sum+=Lastro.cents(r.p.valor)}
 })
 ls('ls-found').textContent=q||cat?n+' resultado(s) · '+fmt(sum/100):''
}
function lsCard(i){
 const c=cards[i]
 if(!c)return '<h2>Meus cartões</h2><p>Cadastre seu primeiro cartão para ver as compras e parcelas do mês.</p><button class="ls-action" onclick="openCardSheet()">Adicionar cartão</button> <button class="ls-link" onclick="lsFinance()">Open Finance</button>'
 const total=ccTotal(ck(),c.id),bill=c.faturas?.find(b=>b.data.slice(0,7)===ck())
 const reported=c.banco&&bill
 const shown=reported?bill.valor:total
 const date=reported?bill.data.split('-').reverse().slice(0,2).join('/'):c.dia?'dia '+Math.min(c.dia,new Date(cy,cm+1,0).getDate()):c.vencimento?.split('-').reverse().slice(0,2).join('/')
 const name=esc(c.nome),itau=/ita[uú]/i.test(name)
 let due=0
 if(!c.banco)for(const t of ctx.filter(x=>x.cardId===c.id))for(const p of parcelasDe(t))if(p.key>=ck()&&!data[p.key]?.despesas?.some(x=>x.cc&&x.status==='pago'))due+=Lastro.cents(p.valor)
 const available=c.banco?c.disponivel:c.limite>0?c.limite-due/100:null
 const pct=c.limite>0&&available!=null?Math.min(100,Math.max(0,100-available/c.limite*100)):null
 return '<div class="ls-between"><h2>Meu cartão</h2>'+(cards.length>1?'<select aria-label="Cartão do painel" onchange="lsPick(+this.value)">'+cards.map((v,j)=>'<option value="'+j+'" '+(i===j?'selected':'')+'>'+esc(v.nome)+'</option>').join('')+'</select>':'<button class="ls-link" onclick="openCardSheet()">Gerenciar ›</button>')+'</div>'+
 '<div class="ls-cardrow"><button aria-label="Abrir compras deste cartão" onclick="lsView('+i+')" class="ls-plastic '+(itau?'itau':'')+'" style="--base:'+(/^#[0-9a-f]{6}$/i.test(c.cor)?c.cor:'#ff862e')+'"><strong>'+name+'</strong><i></i><span>••••　••••　••••　'+(lsHidden?'••••':esc(c.final||'••••'))+'</span></button>'+
 '<div><small>'+(reported?'Fatura informada':'Compras em '+MN[cm].slice(0,3).toLowerCase())+'</small><b>'+fmt(shown)+'</b><small>'+(date?'Venc. '+esc(date):'Vencimento a definir')+'</small></div></div>'+
 (pct==null?'':'<div class="ls-track"><div style="width:'+(lsHidden?0:pct)+'%"></div></div>')+
 '<div class="ls-between ls-credit"><span>'+(c.banco?'Limite disponível hoje':'Disponível estimado')+'</span><b>'+(available==null?'Não informado':fmt(available))+'</b></div>'+
 '<div class="ls-between ls-tools"><button class="ls-link" onclick="lsEdit('+i+')">'+(c.banco?'Ver faturas':'Limite e vencimento')+'</button><button class="ls-link" onclick="lsFinance()">'+(c.banco?'Open Finance':'Conectar Itaú')+' ↗</button></div>'
}
function lsPick(i){lsSelected=cards[i].id;setCcFilter(lsSelected)}
function lsView(i){lsPick(i);goTab('cartao')}
function lsEdit(i){
 const c=cards[i]
 if(c.banco)return lsDialog('Faturas do banco','<p>Os valores são os totais informados pela instituição para cada vencimento. Não indicam o saldo a pagar.</p>'+c.faturas.map(b=>'<div class="ls-row">'+esc(b.data.split('-').reverse().join('/'))+'<b>'+fmt(b.valor)+'</b></div>').join('')+'<button class="ls-link" onclick="lsFinance()">Gerenciar conexão →</button>')
 lsDialog('Dados do cartão','<form id="ls-config"><label>Nome do cartão<input required name="nome" maxlength="32" value="'+esc(c.nome)+'"></label><label>Limite total em reais<input name="limite" type="number" min="0.01" step="0.01" inputmode="decimal" value="'+esc(c.limite||'')+'"></label><label>Dia do vencimento<input name="dia" type="number" min="1" max="31" inputmode="numeric" value="'+esc(c.dia||'')+'"></label><label>Últimos quatro dígitos (opcional)<input name="final" maxlength="4" pattern="[0-9]{4}" inputmode="numeric" value="'+esc(c.final||'')+'"></label><p>O disponível estimado desconta as parcelas em aberto do mês selecionado e dos meses seguintes. O vencimento serve como lembrete.</p><button class="ls-action">Salvar cartão</button></form>')
 ls('ls-config').onsubmit=e=>{
  e.preventDefault()
  const v=Object.fromEntries(new FormData(e.target));if(!v.nome.trim())return
  Object.assign(c,{nome:v.nome.trim(),limite:Number(v.limite)||null,dia:Number(v.dia)||null,final:v.final})
  saveCards();lsClose();render()
 }
}
function lsRender(){
 const k=ck(),rows=ccMonth(k,'todos')
 if(ccFilter!=='todos')lsSelected=ccFilter
 let idx=Math.max(0,cards.findIndex(c=>c.id===lsSelected))
 ls('ls-card').innerHTML=ls('ls-cc-detail').innerHTML=lsCard(idx)
 const series=Array.from({length:6},(_,j)=>{
  const d=new Date(cy,cm+j-5,1),m=data[fk(d.getMonth(),d.getFullYear())]
  return {label:MN[d.getMonth()].slice(0,3),v:m?Lastro.monthTotals(m).balance:null}
 })
 const hi=Math.max(0,...series.map(x=>x.v)),lo=Math.min(0,...series.map(x=>x.v))
 ls('ls-trend').innerHTML=lsHidden?'':series.map((s,i)=>{
   const height=s.v==null?0:Math.round(Math.abs(s.v)/Math.max(hi,-lo,1)*100)
   return '<button aria-label="'+s.label+' '+(s.v==null?'sem dados':fmt(s.v))+'" title="'+(s.v==null?'Sem dados':fmt(s.v))+'" onclick="lsMonth('+(i-5)+')"><span><i style="height:'+height+'%;background:'+(s.v<0?'#ff9b82':'#83f4c1')+'"></i></span>'+s.label+'</button>'
 }).join('')
 ls('ls-recent').innerHTML='<div class="ls-between"><h2>Últimas compras</h2><button class="ls-link" onclick="setCcFilter(\'todos\');goTab(\'cartao\')">Ver todas ›</button></div>'+
 (rows.length?rows.slice(0,5).map(({t,p},i)=>'<button class="ls-row" onclick="lsPurchase('+i+')"><i style="--tone:'+(CAT_DOT[t.cat]||CAT_DOT.outros)+'">'+esc((CAT_NAMES[t.cat]||'Outros')[0])+'</i><span>'+esc(t.nome)+'<small>'+esc(t.data.slice(5).split('-').reverse().join('/'))+' · '+esc(CAT_NAMES[t.cat]||'Outros')+(p.total>1?' · '+p.num+'/'+p.total:'')+'</small></span><b>'+fmt(p.valor)+'</b> ›</button>').join(''):'<p>Suas compras e parcelas aparecem aqui.</p><button class="ls-link" onclick="openCcSheet()">＋ Registrar compra</button>')
 const groups=Lastro.groups(gd().despesas,rows),pos=groups.filter(g=>g.val>0),total=pos.reduce((s,g)=>s+g.val,0)
 const segs=pos.map(g=>({...g,frac:g.val/total,color:CAT_DOT[g.cat]||CAT_DOT.outros}))
 ls('ls-categories').innerHTML='<h2>Gastos por categoria</h2>'+(segs.length?'<div class="ls-chart"><div>'+donutSvg(segs,146,60,20)+'<b>'+fmtS(total)+'</b></div><div>'+segs.map((g,i)=>'<button onclick="lsBreakdown('+i+')"><i style="background:'+g.color+'"></i>'+esc(CAT_NAMES[g.cat]||'Outros')+'<b>'+Math.round(g.frac*100)+'%</b></button>').join('')+'</div></div>'+(groups.some(g=>g.val<0)?'<p>O gráfico inclui apenas categorias com gastos líquidos positivos.</p>':''):'<p>Registre uma despesa para acompanhar seus gastos.</p>')
 lsFilter()
}
function lsMonth(d){const date=new Date(cy,cm+d,1);cm=date.getMonth();cy=date.getFullYear();render()}
function lsPurchase(i){openCcSheet(ccMonth(ck(),'todos')[i].t.id)}
function lsBreakdown(i){
 const rows=ccMonth(ck(),'todos')
 const g=Lastro.groups(gd().despesas,rows).filter(g=>g.val>0)[i]
 const items=gd().despesas.filter(t=>!t.cc&&t.cat===g.cat).concat(rows.filter(r=>r.t.cat===g.cat).map(r=>({nome:r.t.nome,valor:r.p.valor})))
 lsDialog(esc(CAT_NAMES[g.cat]||'Outros'),'<p>'+MN[cm]+' · '+fmt(g.val)+'</p>'+items.map(t=>'<div class="ls-row">'+esc(t.nome)+'<b>'+fmt(t.valor)+'</b></div>').join(''))
}


function lsBankCategory(id){
 const row=ctx.find(t=>t.id===id)
 lsDialog('Compra sincronizada','<p>'+esc(row.nome)+' · '+fmt(row.valor)+'</p><label>Categoria<select id="ls-bankcat">'+CATS.map(k=>'<option value="'+k+'" '+(row.cat===k?'selected':'')+'>'+CAT_NAMES[k]+'</option>').join('')+'</select></label><p>Data e valor vêm da Pluggy. A categoria escolhida fica neste dispositivo.</p><button id="ls-category" class="ls-action">Salvar categoria</button>')
 ls('ls-category').onclick=()=>{row.cat=ls('ls-bankcat').value;saveCtx();lsClose();render()}
}
async function lsApi(action,v={}){
 const response=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json','X-Lastro':lsSession},body:JSON.stringify(action==='connect-token'?v:{rev:lsRev,...v})})
 const r=await response.json()
 if(r.locked){lsSession='';lsRead=0;if(action!=='lock')throw Error('Desbloqueie a conexão novamente.');return r}
 if(!response.ok)throw Error(r.error||'Falha na leitura da Pluggy.')
 if(r.token)lsSession=r.token
 if(r.rev)lsRev=r.rev
 return r
}
function lsLock(){
 if(lsSession)lsApi('lock').catch(()=>{})
 lsSession='';lsRead=0;lsClose();lsWarn('Conexão bloqueada. Os lançamentos continuam disponíveis localmente.')
}
const lsHex=buf=>Array.from(new Uint8Array(buf),n=>n.toString(16).padStart(2,'0')).join('')
function lsDeviceStore(action,value){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open('lastro-openfinance',1)
  request.onupgradeneeded=()=>request.result.createObjectStore('keys')
  request.onerror=()=>reject(request.error)
  request.onsuccess=()=>{
   const db=request.result,txn=db.transaction('keys',action==='get'?'readonly':'readwrite')
   const store=txn.objectStore('keys')
   const op=action==='add'?store.add(value,'device'):store[action]('device')
   txn.oncomplete=()=>{db.close();resolve(op.result)}
   txn.onabort=()=>{db.close();reject(txn.error)}
  }
 })
}
async function lsDevice(create=false){
 try{
  let keys=await lsDeviceStore('get')
  if(!keys&&create){
   const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify'])
   try{await lsDeviceStore('add',pair)}catch{}
   keys=await lsDeviceStore('get')
  }
  if(!keys)return null
  const bytes=await crypto.subtle.exportKey('raw',keys.publicKey)
  return {key:keys.privateKey,pub:lsHex(bytes),code:lsHex(await crypto.subtle.digest('SHA-256',bytes))}
 }catch{throw Error('Não foi possível abrir a chave do aparelho. Use o ícone do Lastro fora do modo privado.')}
}
async function lsReadBank(device){
 const at=Date.now(),nonce=lsHex(crypto.getRandomValues(new Uint8Array(16)))
 const bytes=new TextEncoder().encode(['lastro-read-v1',lsService,location.origin,at,nonce].join('|'))
 const sig=lsHex(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},device.key,bytes))
 let response,result
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),65000)
 try{
  response=await fetch('https://'+lsService+'/api/lastro',{
   method:'POST',mode:'cors',headers:{'Content-Type':'application/json'},credentials:'omit',
   referrerPolicy:'no-referrer',cache:'no-store',signal:controller.signal,redirect:'error',
   body:JSON.stringify({pub:device.pub,at,nonce,sig})
  })
  result=await response.json()
 }catch{throw Error('Não consegui acessar o servidor. Verifique a internet e tente novamente.')}
 finally{clearTimeout(timer)}
 if(!response.ok)throw Error(result.error||'Falha ao consultar a Pluggy.')
 const b=result.bank
 if(!b?.cards?.length||!Array.isArray(b.tx)||!b.read||b.tx.some(t=>!b.cards.some(c=>c.id===t.card)))
  throw Error('A Pluggy enviou dados incompletos. A consulta anterior foi mantida.')
 return b
}
function lsOfConfig(){
 try{
  const cfg=JSON.parse(lastroStore.getItem(lsPreference)||'null')
  if(/^\d{4}-(0[1-9]|1[0-2])$/.test(cfg?.from))return cfg
 }catch{}
 return null
}
async function lsOfPanel(){
 const cfg=lsOfConfig(),current=cards.find(c=>c.banco)
 lsDialog('Itaú via Open Finance','<p id="ls-of-opening">Conferindo este aparelho…</p>')
 try{
  const device=await lsDevice(true)
  if(!ls('ls-of-opening'))return
  if(!device)throw Error('Não consegui salvar a chave do aparelho.')
  const settings='https://vercel.com/gustavoverli32s-projects/lastro-openfinance-gv32/settings/environment-variables'
  const setup=`<section class="ls-of-setup">
   <p><b>1. Autorize o Itaú</b><br>Abra o <a href="https://meu.pluggy.ai/" target="_blank" rel="noreferrer">Meu Pluggy ↗</a> e autorize os cartões pelo app do banco.</p>
   <p><b>2. Vincule o MeuPluggy</b><br>No <a href="https://dashboard.pluggy.ai/" target="_blank" rel="noreferrer">Dashboard da Pluggy ↗</a>, abra sua aplicação → Demo → Conectar Conta. Escolha MeuPluggy e localize o item do Itaú.</p>
   <p><b>3. Autorize este aparelho</b><br>Em <a href="${settings}" target="_blank" rel="noreferrer">Variáveis da Vercel ↗</a>, salve as duas chaves da aplicação e o identificador do item (PLUGGY_ITEM_ID) em produção. Use o código abaixo em LASTRO_DEVICE. Depois faça um novo deploy.</p>
   <code id="ls-device-code">${device.code}</code>
   <button class="ls-link" id="ls-of-copy">Copiar código do aparelho</button>
   <p>O código é público. A chave privada fica neste aparelho. Nunca cole senhas ou chaves da Pluggy no Lastro.</p></section>`
  const status=cfg?(cfg.enabled?'Sincronização automática ativa':'Sincronização pausada'):'Conexão pessoal · Somente leitura'
  const last=current?.leitura?'Última leitura em '+new Date(current.leitura).toLocaleString('pt-BR')+'. ':''
  lsDialog('Itaú via Open Finance',`<div class="ls-of"><p><strong>${status}</strong><br>${last}O Meu Pluggy atualiza o banco a cada 24 horas. O Lastro consulta ao abrir e a cada hora com o app em uso.</p>
   ${cfg?'<details><summary>Configuração do aparelho</summary>'+setup+'</details>':setup}
   ${cfg?'<p>Compras desde '+cfg.from.slice(5)+'/'+cfg.from.slice(0,4)+'.</p>':'<label>Importar compras a partir de<input type="month" id="ls-of-from" value="'+hoje().slice(0,7)+'"></label>'}
   <p>Cartões e compras ficam salvos neste aparelho e nos backups. Os lançamentos manuais são preservados.</p>
   <button class="ls-action" id="ls-of-read" ${lsBusy?'disabled':''}>${cfg?.enabled?'Consultar agora':cfg?'Retomar sincronização':'Conectar e sincronizar'}</button>
   <p id="ls-of-message" role="status"></p>
   ${cfg?'<div class="ls-between">'+(cfg.enabled?'<button class="ls-link" id="ls-of-pause">Pausar</button>':'')+'<button class="ls-link" id="ls-of-forget">Desvincular aparelho</button></div>':''}</div>`)
  ls('ls-of-message').textContent=lsBusy?'Consultando a Pluggy…':lsOfStatus
  ls('ls-of-copy').onclick=async e=>{
   const button=e.currentTarget
   try{await navigator.clipboard.writeText(device.code);button.textContent='Código copiado'}
   catch{button.textContent='Selecione o código acima para copiar'}
  }
  ls('ls-of-read').onclick=()=>lsOfSync(false,cfg?.from||ls('ls-of-from')?.value)
  if(ls('ls-of-pause'))ls('ls-of-pause').onclick=()=>{
   if(lsBusy)return
   lastroStore.setItem(lsPreference,JSON.stringify({...cfg,enabled:false}))
   lsOfStatus='As compras já importadas continuam disponíveis.';lsOfPanel()
  }
  if(cfg)ls('ls-of-forget').onclick=async()=>{
   if(lsBusy||!confirm('Parar a sincronização e remover a chave deste aparelho? As compras já importadas serão mantidas. Para revogar o consentimento, use também o app do Itaú.'))return
   lastroStore.removeItem(lsPreference)
   try{await lsDeviceStore('delete');lsOfStatus='';lsClose();lsWarn('Aparelho desvinculado. Histórico mantido.')}
   catch{lsOfStatus='Sincronização interrompida. Remova o código do aparelho na Vercel.';lsOfPanel()}
  }
 }catch(e){if(ls('ls-of-opening'))ls('ls-of-opening').textContent=e.message}
}
function lsImportBank(bank,from){
 const {payload,errors}=Lastro.readSaved(lastroStore)
 if(errors.length)throw Error('Confira o histórico local antes de sincronizar.')
 if(JSON.stringify(payload.ctx)!==JSON.stringify(ctx)||payload.cards.length&&JSON.stringify(payload.cards)!==JSON.stringify(cards))
  throw Error('Os dados do cartão mudaram em outra janela. Reabra o Lastro antes de consultar.')
 const before=Lastro.monthlyCards(ctx,parcelasDe)
 // An old invoice with no purchase detail, or an independently entered invoice,
 // must not become a second charge when downloading the bank's transactions.
 const protectedMonths=new Set()
 const tx=bank.tx.filter(t=>{
  const month=t.date.slice(0,7)
  if(month<from)return false
  const rows=data[month]?.despesas||[]
  if(rows.some(x=>Number(x.valor)!==0&&(x.cc?!before.has(month):x.cat==='cartao'))){
   protectedMonths.add(month)
   return false
  }
  return true
 })
 const next=Lastro.merge(cards,ctx,{...bank,tx},true)
 const retained=ctx.filter(t=>t.banco&&(t.data.slice(0,7)<from||protectedMonths.has(t.data.slice(0,7))))
 for(const t of retained)if(!next.ctx.some(item=>item.id===t.id))next.ctx.push(t)
 const after=Lastro.monthlyCards(next.ctx,parcelasDe)
 const history=Lastro.withInvoices(payload.data,before,after)
 const view=Lastro.withInvoices(data,before,after)
 // Commit all three sections together. Never save other months generated just by viewing them.
 Lastro.restore(lastroStore,{data:history,cards:next.cards,ctx:next.ctx})
 const first=!cards.some(c=>c.banco)
 data=view;cards=next.cards;ctx=next.ctx
 if(first||!cards.some(c=>c.id===lsSelected))lsSelected=cards[0].id
 if(ccFilter!=='todos'&&!cards.some(c=>c.id===ccFilter))ccFilter='todos'
 render()
 return lsCount(bank.cards.length,'cartão','cartões')+' · '+lsCount(tx.filter(t=>t.kind!=='payment'&&t.amount).length,'lançamento consultado','lançamentos consultados')+
  (next.matches?' · '+lsCount(next.matches,'já registrado manualmente','já registrados manualmente'):'')+
  (bank.skipped?' · '+bank.skipped+' sem valor em reais ou dados completos.':'')+
  (protectedMonths.size?' Meses com fatura manual ou sem detalhes foram mantidos sem importar compras ('+
    [...protectedMonths].sort().map(k=>k.slice(5)+'/'+k.slice(0,4)).join(', ')+').':'')
}
async function lsOfSync(automatic,from){
 if(!lsHosted||lsBusy)return
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(from)){
  if(ls('ls-of-message'))ls('ls-of-message').textContent='Selecione o mês inicial.'
  return
 }
 lsBusy=true;lsLastAttempt=Date.now()
 if(ls('ls-of-read'))ls('ls-of-read').disabled=true
 if(ls('ls-of-message'))ls('ls-of-message').textContent='Consultando a Pluggy…'
 let ok=false
 try{
  const device=await lsDevice()
  if(!device)throw Error('Autorize este aparelho novamente em Open Finance.')
  const bank=await lsReadBank(device)
  if(automatic&&!lsOfConfig()?.enabled)return
  lsOfStatus=lsImportBank(bank,from)
  lastroStore.setItem(lsPreference,JSON.stringify({from,enabled:true,last:Date.now()}))
  ok=true
 }catch(e){lsOfStatus=e.message||'A consulta falhou. Tente novamente.'}
 finally{lsBusy=false}
 if(ls('ls-of-message')){
  if(ok)lsOfPanel()
  else{ls('ls-of-read').disabled=false;ls('ls-of-message').textContent=lsOfStatus}
 }else if(!ok||!automatic||lsOfStatus.includes('sem importar'))lsWarn(lsOfStatus)
}
function lsOfStart(){
 if(!lsHosted||lsOfStarted)return
 lsOfStarted=true
 const refresh=()=>{
  const cfg=lsOfConfig()
  if(!cfg?.enabled||document.hidden||!navigator.onLine||Date.now()-Math.max(cfg.last||0,lsLastAttempt)<3600000)return
  if(document.querySelector('dialog[open],.modal-overlay[style*="flex"]'))return
  lsOfSync(true,cfg.from)
 }
 if(lsOfConfig()?.enabled)refresh()
 document.addEventListener('visibilitychange',refresh)
 window.addEventListener('online',refresh)
 setInterval(refresh,60000)
}
async function lsFinance(message='',pendingItem=''){
 if(lsHosted)return lsOfPanel()
 const dashboard='<a href="https://dashboard.pluggy.ai/" target="_blank" rel="noreferrer">Dashboard da Pluggy ↗</a>'
 const guide='<p>1. No <a href="https://meu.pluggy.ai/" target="_blank" rel="noreferrer">Meu Pluggy ↗</a>, selecione Itaú via Open Finance e autorize os cartões no aplicativo do banco.</p><p>2. Entre no '+dashboard+' com a mesma conta e abra <b>Aplicações</b>. Selecione ou crie sua aplicação.</p>'
 const note='<p>O Meu Pluggy atualiza os dados diariamente. O Lastro consulta ao desbloquear e a cada hora de uso. Os lançamentos ficam no navegador e nos backups do Lastro.</p>'
 if(!lsLocal)return lsDialog('Itaú via Open Finance','<p>'+(lsExample?'Este é um exemplo sem conexão bancária. ':'')+'Abra <b>Iniciar Lastro.cmd</b> no computador para configurar a conexão local. No iPhone, use a importação de backup para transferir um retrato dos dados. A restauração substitui os dados do aparelho.</p>'+note+'<a href="https://docs.pluggy.ai/pt/docs/guides/meu-pluggy-personal-use" target="_blank" rel="noreferrer">Guia de uso pessoal ↗</a>')
 if(lsBusy)return lsWarn('Consultando a Pluggy…')
 try{
  if(!lsSession){
   const status=await lsApi('status'),create=!status.exists
   if(!status.configured)return lsDialog('Configurar a Pluggy',guide+'<p>3. Na pasta do Lastro, abra <b>Configurar Pluggy.cmd</b>. Informe as duas chaves da aplicação somente nessa janela do Windows.</p><p>4. Feche a janela do servidor e abra <b>Iniciar Lastro.cmd</b> novamente. Volte a Open Finance para conectar.</p><a href="https://docs.pluggy.ai/pt/docs/guides/meu-pluggy-personal-use" target="_blank" rel="noreferrer">Ver guia da Pluggy ↗</a>')
   lsDialog('Itaú via Open Finance',note+'<form id="ls-access"><label>'+(create?'Crie uma senha para o cofre':'Senha do cofre')+'<input type="password" name="pass" minlength="10" maxlength="256" required placeholder="10 caracteres ou mais" autocomplete="off"></label>'+(create?'<label>Confirme a senha<input name="again" type="password" required autocomplete="off"></label>':'')+'<p>Use uma senha exclusiva. Não digite sua senha bancária ou dados do cartão.</p><button class="ls-action">'+(create?'Criar cofre local':'Desbloquear e consultar')+'</button><small id="ls-error"></small></form>')
   ls('ls-access').onsubmit=async e=>{
    e.preventDefault()
    const form=e.target,v=Object.fromEntries(new FormData(form))
    if(create&&v.pass!==v.again){ls('ls-error').textContent='As senhas não conferem.';return}
    try{
     form.querySelector('button').disabled=true
     const r=await lsApi(create?'create':'unlock',{pass:v.pass})
     lsClose()
     if(r.connected){lsRead=Date.now();await lsSync()}else lsFinance()
    }catch(e){if(ls('ls-error'))ls('ls-error').textContent=e.message;else lsWarn(e.message)}
    finally{form.querySelector('button').disabled=false}
   }
   return
  }
  const active=lsRead!==0,c=cards.find(x=>x.banco)
  lsDialog('Itaú via Open Finance',(active?'<p>'+(c?.leitura?'Última leitura em '+new Date(c.leitura).toLocaleString('pt-BR')+'. ':'')+'A consulta busca os dados disponíveis na Pluggy.</p><button class="ls-action" onclick="lsSync()">Consultar agora</button>':'')+
   '<details '+(!active||message?'open':'')+'><summary>'+(active?'Trocar conexão':'Conectar o Meu Pluggy')+'</summary>'+
    '<p>Depois de autorizar o Itaú no <a href="https://meu.pluggy.ai/" target="_blank" rel="noreferrer">Meu Pluggy ↗</a>, abra o Connect e escolha <b>MeuPluggy</b>. Entre com a mesma conta.</p>'+
    '<p>A leitura substitui os cartões importados anteriormente e mantém os lançamentos manuais.</p>'+
    '<button class="ls-action" id="ls-widget" onclick="lsConnect()">Abrir Pluggy Connect</button><small id="ls-widget-info" role="status"></small>'+
    '<details '+(pendingItem?'open':'')+'><summary>Usar Item ID do Dashboard</summary><p>Em '+dashboard+' → Aplicações → sua aplicação → Demo → Itens Conectados, copie o ID do item do Itaú. Se necessário, clique em Conectar Conta e escolha MeuPluggy.</p>'+
    '<form id="ls-item" autocomplete="off"><label>Item ID do Itaú<input name="itemId" required maxlength="36" autocomplete="off"></label><button class="ls-action">Conectar e importar</button></form></details></details>'+
   '<p id="ls-error"></p><div class="ls-between"><button class="ls-link" onclick="lsLock()">Bloquear conexão</button>'+(active?'<button class="ls-link" onclick="lsDisconnect()">Desconectar</button>':'')+'</div>')
  ls('ls-widget-info').textContent=message
  ls('ls-item').elements.itemId.value=pendingItem
  ls('ls-item').onsubmit=e=>{e.preventDefault();lsSync({itemId:e.target.elements.itemId.value.trim()})}
 }catch(e){lsWarn(e.message)}
}
async function lsConnect(){
 if(lsBusy||!lsSession)return
 const session=lsSession,button=ls('ls-widget')
 button.disabled=true
 ls('ls-widget-info').textContent='Abrindo o Pluggy Connect…'
 try{
  const {accessToken}=await lsApi('connect-token')
  const {openConnect}=await import('/pluggy-widget.js')
  if(session!==lsSession||!button.isConnected)return
  lsClose()
  openConnect(accessToken,itemId=>{
   if(session===lsSession)lsSync({itemId})
  },msg=>{if(session===lsSession)lsFinance(msg)},()=>{if(session===lsSession)lsFinance()})
 }catch(e){
  button.disabled=false
  const msg=e instanceof TypeError?'Não consegui abrir o Connect. Confira o servidor local ou use o Item ID.':e.message
  if(!lsSession){lsClose();lsWarn(msg)}
  else if(button.isConnected)ls('ls-widget-info').textContent=msg
  else lsFinance(msg)
 }
}
function lsReplace(next){
 const a='orc-pro-cards-v1',b='orc-pro-cardtx-v1',oldA=lastroStore.getItem(a),oldB=lastroStore.getItem(b)
 try{lastroStore.setItem(a,JSON.stringify(next.cards));lastroStore.setItem(b,JSON.stringify(next.ctx))}
 catch(e){for(const [k,v] of [[a,oldA],[b,oldB]])v==null?lastroStore.removeItem(k):lastroStore.setItem(k,v);throw Error('Sem espaço para importar. Exporte um backup e confira o armazenamento.')}
 cards=next.cards;ctx=next.ctx;purchasesChanged=true;render()
}
async function lsSync(v){
 if(lsBusy)return
 lsBusy=true;lsWarn('Consultando a Pluggy…')
 const err=ls('ls-error')
 if(err)err.textContent='Aguarde a consulta…'
 try{
  const res=await lsApi(v?'connect':'sync',v)
  lsRead=Date.now()
  const next=Lastro.merge(cards,ctx,res.bank)
  if(v){lsSelected=next.cards[0].id;ccFilter=lsSelected}
  lsReplace(next);if(v||ls('ls-item'))lsClose()
  lsWarn('Conexão atualizada · '+res.bank.cards.length+' cartão(ões).'+(next.matches?' '+next.matches+' compra(s) idêntica(s) já lançada(s) manualmente.':'')+(res.bank.skipped?' '+res.bank.skipped+' lançamento(s) sem valor em reais ou dados completos.':''))
 }catch(e){
  if(lsRead)lsRead=Date.now()
  lsWarn(e.message)
  if(err)err.textContent=e.message
  else if(v&&lsSession)queueMicrotask(()=>lsFinance(e.message,v.itemId))
 }
 finally{lsBusy=false}
}
async function lsDisconnect(){
 if(lsBusy||!confirm('Remover a conexão e os lançamentos importados deste navegador? Os dados manuais e a configuração do Windows serão preservados. Revogue o consentimento também no Itaú.'))return
 try{await lsApi('disconnect');lsReplace({cards:cards.filter(c=>!c.banco),ctx:ctx.filter(t=>!t.banco)});lsLock();lsWarn('Conexão removida. Confira a autorização no Itaú.')}catch(e){lsWarn(e.message)}
}


function lsMore(){
 const actions=[['recorrentes','Recorrentes'],['financiamento','Financiamento'],['historico','Histórico']]
 lsDialog('Mais opções','<div class="ls-options">'+actions.map(([k,v])=>'<button data-page="'+k+'">'+v+' <b>→</b></button>').join('')+'<button onclick="lsFinance()">Open Finance <b>↗</b></button><button onclick="lsClose();openSyncModal()">Backup e dados locais <b>→</b></button></div>')
 ls('ls-dialog').querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>{lsClose();goTab(b.dataset.page)})
}


