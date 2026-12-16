
(function(g){
 const cents=n=>Math.round((Number(n)||0)*100)
 const labels={'Mercado':'mercado','Transporte':'transporte','Alimentação':'alimentacao','Lazer':'lazer','Casa':'moradia','Saúde':'saude','Compras':'compras'}
 const same=s=>String(s).toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g,'')
 const storageKeys=Object.freeze({
  data:'orc-pro-v2',recs:'orc-pro-rec-v2',recsR:'orc-pro-recr-v1',
  finData:'orc-pro-fin-v2',cards:'orc-pro-cards-v1',ctx:'orc-pro-cardtx-v1'
 })
 const record=o=>!!o&&typeof o==='object'&&!Array.isArray(o)
 // A fatura já é uma linha da lista. Cartão, pagas e pendentes são subtotais.
 function monthTotals(month){
  const income=month.receitas.reduce((n,x)=>n+cents(x.valor),0)
  let paid=0,pending=0,card=0
  for(const row of month.despesas){
   const amount=cents(row.valor)
   if(row.status==='pago')paid+=amount
   else pending+=amount
   if(row.cc||row.cat==='cartao')card+=amount
  }
  const expenses=paid+pending
  return {income:income/100,expenses:expenses/100,paid:paid/100,pending:pending/100,card:card/100,balance:(income-expenses)/100}
 }
 // Reconhece os registros antigos pelo nome antes de uma eventual edição.
 function fillMonth(month,incomes,expenses){
  function fill(list,rules,extra,removed=[]){
   for(const rule of rules){
    if(list.some(x=>x.recurringId===rule.id)||removed.some(x=>x.recurringId===rule.id))continue
    const legacy=list.find(x=>!x.cc&&!x.recurringId&&x.nome===rule.nome)
    if(legacy)legacy.recurringId=rule.id
    else list.push({recurringId:rule.id,nome:rule.nome,valor:Number(rule.valor)||0,...extra(rule)})
   }
  }
  fill(month.receitas,incomes,()=>({}))
  fill(month.despesas,expenses,r=>({cat:r.cat||'outros',status:'pendente',obs:''}),month.despesasRetiradas)
  return month
 }
 function validFin(f){
  if(f==null)return true
  if(!record(f)||('numParcelas' in f&&(!Number.isInteger(Number(f.numParcelas))||f.numParcelas<0||f.numParcelas>1200)))return false
  if(['valorTotal','valorParcela','diaVencimento'].some(k=>k in f&&!Number.isFinite(Number(f[k]))))return false
  if(f.parcelas!=null&&(!record(f.parcelas)||Object.entries(f.parcelas).some(([n,p])=>
    !/^\d{1,4}$/.test(n)||!record(p)||p.comprovante!=null&&typeof p.comprovante!=='string')))return false
  return f.amortizacoes==null||Array.isArray(f.amortizacoes)&&f.amortizacoes.every(a=>
    record(a)&&/^[\w-]{1,100}$/.test(a.id)&&Number.isFinite(Number(a.valor))&&(!a.data||typeof a.data==='string'))
 }
 function valid(p){
  const id=s=>typeof s==='string'&&/^[\w-]{1,100}$/.test(s)
  const entry=x=>x&&typeof x.nome==='string'&&Number.isFinite(Number(x.valor))&&(!x.cat||/^[a-z_]+$/.test(x.cat))
  return !!p&&record(p.data)&&validFin(p.finData)&&
   Object.entries(p.data).every(([k,d])=>/^\d{4}-(0[1-9]|1[0-2])$/.test(k)&&Array.isArray(d?.receitas)&&d.receitas.every(entry)&&Array.isArray(d.despesas)&&d.despesas.every(entry)&&
     (d.despesasRetiradas===undefined||Array.isArray(d.despesasRetiradas)&&d.despesasRetiradas.every(x=>entry(x)&&!x.cc)))&&
   [p.recs,p.recsR].every(a=>a==null||Array.isArray(a)&&a.every(entry))&&
   (p.cards==null||Array.isArray(p.cards)&&p.cards.every(x=>x&&id(x.id)&&typeof x.nome==='string'&&/^#[0-9a-f]{6}$/i.test(x.cor)))&&
   (p.ctx==null||Array.isArray(p.ctx)&&p.ctx.every(x=>entry(x)&&id(x.id)&&id(x.cardId)&&/^\d{4}-\d\d-\d\d$/.test(x.data)&&Number(x.parcelas||1)>=1&&Number(x.parcelas||1)<=360))
 }
 // Read only the six Lastro sections. Never create a month or a card on disk here.
 function readSaved(store){
  const payload={data:{},recs:[],recsR:[],finData:null,cards:[],ctx:[]}
  const errors=[]
  for(const [name,key] of Object.entries(storageKeys)){
   try{
    const raw=store.getItem(key)
    if(raw===null||raw===undefined)continue
    const value=JSON.parse(raw)
    if(!valid({data:{},[name]:value}))throw Error()
    if(value!=null)payload[name]=value
   }catch{errors.push(name)}
  }
  return {payload,errors}
 }
 function summary(p){
  const months=Object.keys(p.data).filter(k=>p.data[k].receitas.length||p.data[k].despesas.length||p.data[k].despesasRetiradas?.length).sort()
  const count=k=>months.reduce((n,m)=>n+p.data[m][k].length,0)
  const f=p.finData,parts=Object.values(f?.parcelas||{})
  const payments=parts.filter(x=>x.pago).length
  const proofs=parts.filter(x=>x.comprovante).length
  const extra=f?.amortizacoes?.length||0
  const financed=!!(parts.length||extra||Number(f?.numParcelas)>0)
  const tx=p.ctx?.length||0,recurring=(p.recs?.length||0)+(p.recsR?.length||0)
  const cards=(p.cards||[]).filter(c=>tx||c.id!=='c1'||c.nome!=='Cartão principal'||c.final||c.limite||c.dia).length
  return {months,income:count('receitas'),expenses:count('despesas'),payments,proofs,extra,financed,tx,recurring,cards,
    found:!!(months.length||financed||tx||recurring||cards)}
 }
 function restore(store,payload){
  if(!valid(payload)||!summary(payload).found)throw Error('Backup vazio ou inválido.')
  const sections=Array.isArray(payload.wa)?{...storageKeys,wa:'lastro-wa-v1'}:storageKeys
  const changes=Object.entries(sections).filter(([n])=>Object.hasOwn(payload,n)&&payload[n]!=null)
   .map(([n,key])=>({key,before:store.getItem(key),after:JSON.stringify(payload[n])}))
  const written=[]
  try{
   for(const c of changes){
    store.setItem(c.key,c.after)
    written.push(c)
    if(store.getItem(c.key)!==c.after)throw Error()
   }
  }catch{
   for(const c of written.reverse()){
    if(c.before==null)store.removeItem(c.key)
    else store.setItem(c.key,c.before)
   }
   throw Error('Não foi possível gravar o backup. Verifique o espaço livre.')
  }
 }
 const monthPattern=/^\d{4}-(0[1-9]|1[0-2])$/
 function billKey(r){
  const due=r.billDue?.slice(0,7)
  return monthPattern.test(due)?due:monthPattern.test(r.billMonth)?r.billMonth:r.date.slice(0,7)
 }
 // O Itaú pode enviar parcelas pendentes sem a previsão que aparece no painel.
 // Para vencimento no primeiro dia, o próximo ciclo inclui as compras pendentes
 // desde o fechamento anterior. As parcelas agendadas vencem no mês seguinte.
 function withBillingPeriods(bank){
  const day=/^\d{4}-(0[1-9]|1[0-2])-\d\d$/
  const asOf=String(bank.updated||bank.read||'').slice(0,10)
  if(!day.test(asOf))return bank
  const shift=(ym,n)=>{
   const [y,m]=ym.split('-').map(Number)
   return new Date(Date.UTC(y,m-1+n,1)).toISOString().slice(0,7)
  }
  const anchors=new Map()
  for(const card of bank.cards){
   const bills=(card.bills||[]).map(b=>b.due).filter(d=>day.test(d)).sort()
   const last=bills.at(-1)
   const due=day.test(card.due)?card.due:last
   if(!due||!due.endsWith('-01'))continue
   const base=due.slice(0,7)
   const open=due>asOf&&due!==last?base:shift(base,1)
   if(open+'-01'<asOf||open>shift(asOf.slice(0,7),1)||last&&last.slice(0,7)>=open)continue
   const cutoff=bank.tx.reduce((d,t)=>t.card===card.id&&!t.pending&&t.billDue&&
    t.billDue.slice(0,7)===shift(open,-1)&&t.date>d?t.date:d,'')
   anchors.set(card.id,{open,cutoff,earliest:shift(open,-2)+'-01'})
  }
  const tx=bank.tx.map(t=>{
   if(t.billDue||t.billMonth||!t.pending||t.kind==='payment'||!day.test(t.date))return t
   const anchor=anchors.get(t.card)
   if(!anchor||t.date<=anchor.cutoff||t.date<anchor.earliest)return t
   const scheduled=t.date>asOf&&parseInt(t.installment,10)>1
   if(t.date>asOf&&!scheduled)return t
   const period=scheduled?shift(t.date.slice(0,7),1):anchor.open
   return {...t,billMonth:period,estimated:true}
  })
  return {...bank,tx}
 }
 function merge(cards,tx,bank,preserveHistory=false){
  let manual=tx.filter(t=>!t.banco), seen=new Set(),matches=0,ignored=0
  const previous=new Map(tx.filter(t=>t.banco).map(t=>[t.id,t]))
  const remote=bank.cards.map(c=>{
   const id='of-'+c.id,prior=cards.find(x=>x.id===id)
   const faturas=c.bills.map(b=>({data:b.due,valor:b.amount/100,...(b.book?{incluida:true}:{})}))
   if(preserveHistory)for(const f of prior?.faturas||[]){
    if(f.incluida&&!faturas.some(x=>x.data.slice(0,7)===f.data.slice(0,7)))faturas.push(f)
   }
   return {id,nome:c.name||'Itaú',cor:'#FF862E',banco:true,final:c.last,limite:c.limit==null?null:c.limit/100,disponivel:c.available==null?null:c.available/100,vencimento:c.due,faturas,leitura:bank.read,atualizacaoPluggy:bank.updated||null}
  })
  const entries=[]
  for(const r of bank.tx){
   if(r.kind==='payment'||r.amount===0){ignored++;continue}
   const id='of-'+r.id,old=previous.get(id)
   const amount=(r.kind==='refund'?-1:1)*r.amount
   const cycle=r.billDue||r.billMonth?{mesFatura:billKey(r),...(r.billDue?{vencimentoFatura:r.billDue}:{}),...(r.estimated?{estimada:true}:{})}:{}
   const twin=manual.find(t=>!seen.has(t.id)&&t.data===r.date&&same(r.name)===same(t.nome)&&cents(t.valor)===amount&&Number(t.parcelas||1)===1)
   if(twin){
    seen.add(twin.id);matches++
    if(cycle.mesFatura){
     const {estimada,vencimentoFatura,...saved}=twin
     manual[manual.indexOf(twin)]={...saved,...cycle,cartaoConciliado:'of-'+r.card}
    }
    continue
   }
   // Uma correção local só pertence à mesma compra, mesmo que o banco reutilize o ID.
   const mesma=old&&old.cardId==='of-'+r.card&&old.data===r.date&&cents(old.valor)===amount
   const preferencia=mesma&&old.catManual?{catManual:old.catManual}:{}
   entries.push({id,cardId:'of-'+r.card,nome:r.name,valor:amount/100,data:r.date,...cycle,...preferencia,cat:old?.cat||labels[r.cat]||'outros',local:r.pending?'Pendente no banco':'',parcelas:1,parcelaBanco:r.installment,quem:'Eu',banco:true})
  }
  // A janela de consulta do banco pode mudar. Mantenha compras antigas confirmadas.
  if(preserveHistory){
   const seenIds=new Set(bank.tx.map(r=>'of-'+r.id))
   for(const t of previous.values())if(!seenIds.has(t.id)&&t.local!=='Pendente no banco')entries.push(t)
   for(const c of cards)if(c.banco&&!remote.some(r=>r.id===c.id)&&entries.some(t=>t.cardId===c.id))remote.push(c)
  }
  return {cards:[...remote,...cards.filter(c=>!c.banco)],ctx:[...manual,...entries],matches,ignored}
 }
 // Compras pela data registrada, sem gerar parcelas futuras nem somar a fatura.
 // today já é a data local do aparelho. A aritmética em UTC evita mudanças de horário.
 function spending(tx,period,today,month){
  const offset=days=>{
   const d=new Date(today+'T00:00:00Z')
   d.setUTCDate(d.getUTCDate()+days)
   return d.toISOString().slice(0,10)
  }
  let start=today,end=today
  if(period==='yesterday')start=end=offset(-1)
  if(period==='week')start=offset(-6)
  if(period==='month'){
   start=month+'-01'
   const [y,m]=month.split('-').map(Number)
   const last=new Date(Date.UTC(y,m,0)).toISOString().slice(0,10)
   end=last<today?last:today
  }
  // A data de lançamento das parcelas seguintes não representa uma nova compra.
  const items=tx.filter(t=>t.data>=start&&t.data<=end&&cents(t.valor)!==0&&
    !(t.banco&&parseInt(t.parcelaBanco,10)>1))
   .sort((a,b)=>b.data.localeCompare(a.data))
  return {start,end,items,total:items.reduce((sum,t)=>sum+cents(t.valor),0)/100}
 }
 function syncTimes(cards){
  let read=0,updated=0
  for(const c of cards){
   if(!c.banco)continue
   const when=Date.parse(c.leitura)
   if(when>read){
    read=when
    updated=Date.parse(c.atualizacaoPluggy)||0
   }
  }
  return {read,updated}
 }
 // Substitui só o subtotal do cartão correspondente quando chega a fatura oficial.
 function monthlyCards(tx,installments,cards=[],filter='todos'){
  const totals=new Map(),reported=new Set()
  const include=id=>!filter||filter==='todos'||filter===id
  const add=(k,n)=>totals.set(k,(totals.get(k)||0)+n)
  for(const c of cards)if(c.banco&&include(c.id))for(const b of c.faturas||[]){
   if(!b.incluida)continue
   const k=b.data.slice(0,7)
   reported.add(c.id+'|'+k)
   add(k,cents(b.valor))
  }
  for(const t of tx){
   const id=t.cartaoConciliado||t.cardId
   if(!include(id))continue
   for(const p of installments(t))if(!reported.has(id+'|'+p.key))add(p.key,cents(p.valor))
  }
  return totals
 }
 function withInvoices(months,before,after){
  const result={...months}
  for(const key of new Set([...before.keys(),...after.keys()])){
   const old=before.get(key)||0, amount=after.get(key)||0
   if(amount===old)continue
   const month=result[key]||{receitas:[],despesas:[]}
   const list=month.despesas.slice(),idx=list.findIndex(e=>e.cc)
   const row=list[idx]
   if(row&&!before.has(key)&&cents(row.valor)!==amount)
    throw Error('Já há uma fatura sem compras detalhadas em '+key.slice(5)+'/'+key.slice(0,4)+'. Confira o histórico antes de importar.')
   if(amount===0){if(idx>=0)list.splice(idx,1)}
   else if(!row)list.push({nome:'Fatura do cartão',valor:amount/100,cat:'cartao',status:'pendente',obs:'',cc:true,detalhada:true})
   else if(cents(row.valor)!==amount)list[idx]={...row,valor:amount/100,status:'pendente',detalhada:true}
   result[key]={...month,despesas:list}
  }
  return result
 }
 function groups(expenses,rows){
  const vals=new Map()
  function add(k,n){vals.set(k,(vals.get(k)||0)+cents(n))}
  expenses.filter(e=>!e.cc).forEach(e=>add(e.cat||'outros',e.valor))
  rows.forEach(r=>add(r.t.cat||'outros',r.p.valor))
  return [...vals].sort((a,b)=>b[1]-a[1]).map(([cat,n])=>({cat,val:n/100}))
 }
 const api={valid,merge,billKey,withBillingPeriods,groups,cents,monthTotals,fillMonth,spending,syncTimes,monthlyCards,withInvoices,storageKeys,readSaved,summary,restore}
 if(typeof module!=='undefined')module.exports=api
 g.Lastro=api
})(globalThis)
