// Núcleo sem rede. Pode rodar no iPhone depois de uma importação bem-sucedida.
// A mensagem dá origem a um pedido de identificação, nunca a um lançamento.
;(function (root) {
  'use strict'
  const DAY = 86400000
  const br = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' })
  const simples = s => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
  // Produto e estabelecimento são sinais diferentes. Não transformar "gasolina" em "gás".
  const tipos = [
    ['gás', /\b(?:gas(?: de cozinha)?|botijao(?: de gas(?: de cozinha)?)?|glp)\b/, /\b(?:gas|glp|botijao|ultragaz|supergasbras|nacionalgas|consigaz|liquigas|copagaz|supergas)\b/],
    ['gasolina', /\bgasolina\b/, /\b(?:posto|gasolina|combustiveis)\b/],
    ['mercado', /\b(?:mercado|supermercado)\b/, /\b(?:mercado|supermercado|supermercados|hortifruti)\b/],
    ['farmácia', /\bfarmacia\b/, /\b(?:farmacia|drogaria|drogasil)\b/],
    ['padaria', /\bpadaria\b/, /\b(?:padaria|panificadora)\b/],
    ['almoço', /\balmoco\b/, /\b(?:restaurante|lanchonete|refeicoes)\b/],
    ['ração', /\bracao(?: de (?:gato|cachorro))?\b/, /\b(?:pet|petshop|petz|cobasi|racoes)\b/],
    ['pizza', /\bpizza\b/, /\b(?:pizza|pizzaria)\b/],
    ['roupa', /\broupas?\b/, /\b(?:roupas|moda|vestuario|renner|riachuelo)\b/],
    ['café', /\bcafe\b/, /\b(?:cafe|cafeteria)\b/],
    ['Uber', /\b(?:corrida de )?uber\b/, /\buber\b/],
    ['remédio', /\b(?:remedios?|medicamentos?)\b/, /\b(?:farmacia|drogaria|drogasil)\b/],
    ['jantar', /\bjantar\b/, /\b(?:restaurante|lanchonete|refeicoes)\b/]
  ]
  const unidades = 'zero um dois tres quatro cinco seis sete oito nove dez onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove'.split(' ')
  const dezenas = ['','','vinte','trinta','quarenta','cinquenta','sessenta','setenta','oitenta','noventa']
  const centenas = ['','cento','duzentos','trezentos','quatrocentos','quinhentos','seiscentos','setecentos','oitocentos','novecentos']
  function porExtenso(s) {
    if (s === 'cem') return 100
    const words = s.split(' e ')
    let n = 0
    const h = centenas.indexOf(words[0])
    if (h > 0) {
      if (h === 1 && words.length === 1) return null
      n += h * 100
      words.shift()
    }
    const d = dezenas.indexOf(words[0])
    if (d > 0) { n += d * 10; words.shift() }
    if (!words.length) return n
    const u = unidades.indexOf(words[0])
    return words.length === 1 && u > 0 && (d < 0 || u < 10) ? n + u : null
  }

  // A data é sempre relativa ao envio em São Paulo, inclusive se o celular sincronizar dias depois.
  const meses='janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro'.split(' ')
  const diaEmLetras='primeiro|um|dois|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|treze|quatorze|quinze|dezesseis|dezessete|dezoito|dezenove|vinte(?: e (?:um|dois|tres|quatro|cinco|seis|sete|oito|nove))?|trinta(?: e um)?'
  const mesNome='(?: de ('+meses.join('|')+')(?: de (\\d{4}))?)?'
  const dataRE=new RegExp('\\b(?:(hoje|ontem|anteontem|antes de ontem)|(?:dia )?(\\d{1,2})\\/(\\d{1,2})(?:\\/(\\d{4}|\\d{2}))?|dia (\\d{1,2}|'+diaEmLetras+')'+mesNome+'|(\\d{1,2}) de ('+meses.join('|')+')(?: de (\\d{4}))?)\\b','g')
  function dataFalada(frase,enviadoEm){
    const datas=[...frase.matchAll(dataRE)]
    if(datas.length!==1)return null
    const [trecho,rel,d,m,a,num,mes,ano,dm,mm,aa]=datas[0]
    if(rel)return {trecho,dia:br.format(enviadoEm-(rel==='hoje'?0:rel==='ontem'?1:2)*DAY)}
    const hoje=br.format(enviadoEm)
    const [yy,mo,dd]=hoje.split('-').map(Number)
    const dia=Number(d||dm||num)||(num==='primeiro'?1:porExtenso(num||''))
    if(!dia||dia>31)return null
    const especifico=Boolean(m||mes||mm)
    let month=m?Number(m):especifico?meses.indexOf(mes||mm)+1:mo
    if(month<1||month>12)return null
    const anoLiteral=a||ano||aa
    let year=anoLiteral?Number(anoLiteral)+(anoLiteral.length===2?2000:0):yy
    if(!anoLiteral){
      if(!especifico&&dia>dd){if(--month===0){month=12;year--}}
      else if(especifico&&(month>mo||month===mo&&dia>dd))year--
    }
    if(year<2000||year>yy)return null
    const data=new Date(Date.UTC(year,month-1,dia))
    const iso=data.toISOString().slice(0,10)
    if(data.getUTCMonth()+1!==month||iso>hoje)return null
    return {trecho,dia:iso}
  }
  function dinheiro(frase){
    const valor=frase.replace(/^r\$\s*/,'').trim()
    const num=/^(\d{1,3}(?:\.\d{3})+|\d{1,6})(?:[,.](\d{2}))?(?: reais| real)?$/.exec(valor)
    if(num)return Number(num[1].replace(/\./g,''))*100+Number(num[2]||0)
    const falado=/^(.+?) (?:reais|real)(?: e (.+?) centavos?)?$/.exec(valor)
    const int=x=>/^\d{1,6}$/.test(x)?Number(x):porExtenso(x)
    const reais=int(falado?falado[1]:valor)
    const centavos=falado?.[2]?int(falado[2]):0
    if(reais==null||centavos==null||centavos>99)return 0
    return reais*100+centavos
  }
  const pedir = {estado:'esclarecer', aviso:'Diga o que comprou, a data e o valor. Por exemplo, “Ontem comprei gás por 160 reais”.'}
  // Recupera os acentos do trecho originalmente falado, sem guardar o resto do áudio no apelido.
  function rotulo(texto,nome){
    const origem=texto.normalize('NFC').replace(/\s+/g,' ').trim()
    const pos=simples(origem).lastIndexOf(nome)
    const trecho=pos<0?nome:origem.slice(pos,pos+nome.length)
    const limpo=tipos.find(([tipo])=>simples(tipo)===nome)?.[0]||trecho
    return limpo[0].toUpperCase()+limpo.slice(1)
  }
  function nomeCompleto(trecho,re){
    return re&&trecho.match(re)?.[0]===trecho
  }
  function interpretar(texto,enviadoEm){
    if(typeof texto!=='string'||texto.length>400||!Number.isSafeInteger(enviadoEm)||enviadoEm<0||enviadoEm>8640000000000000-3*DAY)return pedir
    let frase=simples(texto)
      .replace(/(\d),\s+(\d{2})(?=\s|$)/g,'$1,$2')
      .replace(/[.!]+$/,'').replace(/([a-z])\.(?=\s)/g,'$1')
      .replace(/,(?!\d)|[“”"!:;]/g,' ').replace(/\s+/g,' ').trim()
      .replace(/\bgaz\b/g,'gas').replace(/\bcatorze\b/g,'quatorze')
    if(!/\b(?:comprei|paguei|gastei|compra|nomeia|nomear|renomear|renomeia|identifica|identificar|chamar|chama)\b/.test(frase)||
      /\b(?:nao|nunca|amanha|vou|se|talvez|acho|ou|dinheiro|debito|estorno|pix|boleto|transferencia|parcelas?|vezes|devolvi|cancelei|pagamento|fatura|recebi)\b|[?+\-]/.test(frase))return pedir
    frase=frase.replace(/\bcompra feita\b/g,'compra')
    const data=dataFalada(frase,enviadoEm)
    if(!data)return pedir
    frase=frase.replace(data.trecho,' ').replace(/\s+/g,' ')
    const filtros=[...frase.matchAll(/\b(?:cartao(?: de credito| credito)?|credito)(?: ((?:itau )?(?:black|platinum|signature|final \d{4})|itau)\b)?/g)]
    if(filtros.length>1)return pedir
    const cartao=filtros[0]?.[1]||''
    if(filtros.length){
      const antes=frase.slice(0,filtros[0].index).replace(/\b(?:no|pelo|com o)\s*$/,'')
      frase=antes+' '+frase.slice(filtros[0].index+filtros[0][0].length)
    }
    frase=frase.replace(/\s+/g,' ').trim()
    const comando=/\b(?:(?:nomear|renomear|nomeia|renomeia|marcar|marca|colocar|coloca|identificar|identifica)(?: ela)? como|chamar de|chama de) ([a-z][a-z ]{1,38}?)(?: por favor)?$/.exec(frase)
    const natural=/\bcomprei (?:um |uma )?([a-z][a-z ]{1,38}?) (?:no valor de|por|de) (?=(?:r\$\s*)?\d|(?:um|dois|tres|quatro|cinco|seis|sete|oito|nove|dez\w*|onze|doze|treze|quatorze|quinze|vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta|noventa|cem|cento|\w+centos)\b)/.exec(frase)
    const itens=tipos.filter(([,re])=>re.test(frase))
    if(itens.length>1)return pedir
    let [nome,termo]=itens[0]||[]
    let livre=false,titulo
    if(comando||!nome||natural&&!nomeCompleto(natural[1],termo)){
      const trecho=(comando||natural)?.[1]?.trim()
      if(!trecho||/\b(?:e|mais|menos|outro|cartao|credito|reais|compras?|troco|duas|dois|cancelar|centavos?|paguei|comprei|por|valor)\b/.test(trecho))return pedir
      if(!nome||!nomeCompleto(trecho,termo)){
        nome=trecho
        livre=true
      }
      termo=comando?comando[0]:trecho
      titulo=rotulo(texto,trecho)
    }
    if(!titulo&&nome==='gás'&&/\bgas de cozinha\b/.test(frase))titulo='Gás de cozinha'
    const resto=frase.replace(termo,' ')
      .replace(/\b(?:ola lastro|oi lastro|por favor|que acabou|que tinha acabado|aqui de casa|la de casa|na minha casa|que eu fiz|que fiz|no valor de|com o|pra mim|para mim|fiz uma compra|fiz compra|essa compra|aquela compra|a compra|foi uma compra|pode ser|foi para)\b/g,' ')
      .replace(/\b(?:lastro|eu|fiz|comprei|paguei|gastei|compra|deu|custou|foi|era|como|pode|nomear|nomeia|renomear|renomeia|identificar|identifica|chamar|chama|colocar|coloca|marcar|marca|pra|para|por|de|do|da|no|na|num|pelo|pela|em|a|o|meu|minha|me|ela|ele|la|aquele|esse|essa|um|uma)\b(?!\s+(?:e|real|reais|centavos?)\b)/g,' ')
      .replace(/\s+/g,' ').trim()
    const valor=dinheiro(resto)
    if(!Number.isSafeInteger(valor)||valor<=0||valor>99999999)return pedir
    return {estado:'aguardando',pedido:{dia:data.dia,centavos:valor,cartao,item:nome,...(livre?{livre:true}:{}),...(titulo?{titulo}:{}),expira:enviadoEm+3*DAY}}
  }

  function confereCartao(c, filtro) {
    if (!filtro) return true
    const termos = simples(c.name).split(/\W+/)
    if (filtro === 'itau') return termos.includes('itau')
    if (filtro.startsWith('itau ') && !termos.includes('itau')) return false
    const nome = filtro.replace(/^itau /,'')
    return nome.startsWith('final ') ? c.last === nome.slice(6) : termos.includes(nome)
  }
  // A descrição confirmada é mais específica que a razão social de quem recebeu.
  // Uma sugestão não ocupa o campo de categoria explícita de um pedido.
  const regrasCategoria = [
    ['moradia', /\b(?:gas|glp|botijao|aluguel|condominio|conta de (?:agua|luz|energia)|energia eletrica|material de construcao|encanador|eletricista)\b/],
    ['transporte', /\b(?:gasolina|etanol|diesel|combustivel|gnv|abastecimento|uber|taxi|onibus|metro|pedagio|estacionamento|passagem de (?:trem|aviao)|seguro (?:do |de )?carro|oficina mecanica)\b/],
    ['mercado', /\b(?:supermercado|mercado(?! livre| pago)|hipermercado|hortifruti|sacolao|acougue|feira livre|mercearia)\b/],
    ['alimentacao', /\b(?:almoco|jantar|cafe|padaria|pao|ifood|restaurante|refeicao|lanchonete|lanche|pizza|pizzaria|hamburguer|sorvete|sushi|marmita|churrasco)\b/],
    ['saude', /\b(?:farmacia|drogaria|remedios?|medicamentos?|consulta medica|dentista|medico|hospital|exames?|plano de saude|fisioterapia)\b/],
    ['educacao', /\b(?:escola|faculdade|universidade|curso|mensalidade escolar|material escolar|livros?|aulas?)\b/],
    ['lazer', /\b(?:cinema|teatro|show|ingressos?|netflix|spotify|streaming|parque de diversoes|barzinho|videogame)\b/],
    ['servicos', /\b(?:internet|telefonia|plano de celular|corte de cabelo|cabeleireiro|barbearia|manicure|lavanderia|diarista)\b/],
    ['compras', /\b(?:roupas?|camisas?|camisetas?|calcas?|sapatos?|tenis|calcados?|racao|pet shop|brinquedos?|presentes?|mercado livre|eletronicos?|eletrodomesticos?)\b/]
  ]
  function categoriaDaDescricao(descricao){
    if(typeof descricao!=='string'||!descricao.trim())return ''
    const texto=simples(descricao).replace(/\buber eats\b/g,'ifood')
      .replace(/\bgas (?:natural veicular|veicular|do carro)\b/g,'gnv')
    let categoria=''
    for(const [chave,termos] of regrasCategoria){
      if(!termos.test(texto))continue
      if(categoria)return ''
      categoria=chave
    }
    return categoria
  }
  const igual = (t, a) => t.banco === true && t.id === a.id && t.cardId === a.cartao &&
    t.data === a.dia && Math.round(t.valor * 100) === a.centavos
  // Projeção para exibição. Não gravar o nome escolhido em t.nome, usado em Lastro.merge.
  const corresponde=(t,a)=>igual(t,a)&&(t.local!=='Pendente no banco'||a.confirmadaPorUsuario===true)
  function nomeExibido(t, apelidos) {
    const a = apelidos.get(t.id)
    return a && a.nome && corresponde(t,a) ? a.nome : t.nome
  }
  function conferir(pedido, banco, ctx, apelidos, agora, escolha = null, {confirmarPendente = false} = {}) {
    if (!Number.isSafeInteger(agora) || !Number.isSafeInteger(pedido.expira) || agora >= pedido.expira) return {estado:'expirado'}
    if (!banco || banco.skipped || !Array.isArray(ctx) || !Array.isArray(banco.cards) || !Array.isArray(banco.tx)) return {estado:'incompleto'}
    const soCategoria=pedido.somenteCategoria===true&&!!pedido.categoria
    const tipo = soCategoria?['categoria',null,null]:tipos.find(([nome]) => simples(nome) === simples(pedido.item))||
      (pedido.livre===true&&/^[a-z][a-z ]{1,38}$/.test(pedido.item)?[pedido.item,null,null]:null)
    if (!tipo) return pedir
    const cartoes = new Set(banco.cards.filter(c => confereCartao(c, pedido.cartao)).map(c => c.id))
    if (!cartoes.size) return {estado:'cartao'}
    // Usar apenas o lote atual, sem recuperar transações históricas ou comparar pelo vencimento.
    const candidatas = banco.tx.filter(r => cartoes.has(r.card) && r.kind === 'expense' &&
      r.amount === pedido.centavos && r.date === pedido.dia &&
      (!r.installment || /^1\/\d+$/.test(r.installment)))
    if (!candidatas.length) return {estado:'aguardando'}
    const opcoes = candidatas.map(r => 'of-'+r.id)
    const revisar = {estado:'revisar', opcoes}
    if (escolha === null && candidatas.length !== 1) return revisar
    const r = escolha === null ? candidatas[0] : candidatas.find(t => 'of-'+t.id === escolha)
    if (!r || !r.id) return revisar
    const id = 'of-'+r.id
    const titulo=typeof pedido.titulo==='string'&&/^[\p{L}][\p{L} ]{1,38}$/u.test(pedido.titulo)?pedido.titulo:''
    const nome=titulo||(pedido.livre?rotulo(pedido.item,pedido.item):'Compra de '+tipo[0])
    const a = {id, cartao:'of-'+r.card, dia:r.date, centavos:r.amount, nome:soCategoria?'':nome}
    // Se a importação reteve um mês protegido ou conciliou um manual, não criar um segundo registro.
    const t = ctx.find(t => igual(t,a))
    if (!t || banco.protegidas?.includes(id)) return {estado:'naoImportada'}
    // Um pedido só de categoria pode complementar um nome já salvo e vice-versa.
    const anterior=apelidos.get(id)
    if (anterior && igual(t,anterior) && (anterior.nome&&!soCategoria || anterior.categoria&&pedido.categoria)) return {estado:'identificada'}
    if (r.pending !== false || t.local === 'Pendente no banco') {
      if (escolha !== id || !confirmarPendente || r.pending !== true || t.local !== 'Pendente no banco')
        return {estado:'pendente', opcoes:[id]}
      // A escolha confirma apenas a descrição ou categoria deste lançamento.
      a.confirmadaPorUsuario=true
    }
    const lojista = simples(r.name)
    // A razão social costuma ser diferente do que foi comprado. Só um indício
    // conflitante ou uma parcela pede revisão depois de uma correspondência única.
    const conflito=tipo[2]&&tipos.some(x=>x[2].source!==tipo[2].source&&x[2].test(lojista))
    if (escolha === null && (conflito || r.installment)) return revisar
    // Chamar novamente com a escolha feita no iPhone apenas após revalidar as opções.
    if(pedido.categoria)a.categoria=pedido.categoria
    return {estado:'nomeada', apelido:a}
  }
  function decodificar(texto,quando){
    const inicio=/^\s*(?:(?:oi|ola)[\s!,.]+)?(?:teste(?: de (?:audio|voz))?|test|testando)\b[,.!:\s-]*/i
    const simulacao=typeof texto==='string'&&inicio.test(texto)
    const {pedido}=interpretar(simulacao?texto.replace(inicio,''):texto,quando)
    return pedido?{estado:simulacao?'teste':'aguardando',pedido}:{estado:'esclarecer',simulacao}
  }
  const api = {interpretar, decodificar, conferir, nomeExibido, corresponde, categoriaDaDescricao}
  if (typeof module !== 'undefined') module.exports = api
  else root.AgenteLastro = api
})(globalThis)
