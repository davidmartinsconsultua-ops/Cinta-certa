'use strict';
const categories=['Despesas gerais','Supermercado','Restauração','Combustível','Transportes','Cultura','Saúde','Casa','Desporto','Outros'];
const key='conta-certa-despesas-v1';
const normalized=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function parseCents(s){
 s=String(s).trim().replace(/\s|€/g,'');
 if(!/^\d{1,9}(?:[.,]\d{1,2})?$/.test(s)&&!/^\d{1,3}(?:\.\d{3})+[,]\d{2}$/.test(s)) return null;
 if(s.includes(',')) s=s.replace(/\./g,'').replace(',','.');
 const [a,b='']=s.split('.'), cents=Number(a)*100+Number(b.padEnd(2,'0'));
 return cents>0 && cents<10000000000 ? cents:null;
}
function inferCategory(s){
 s=normalized(s);
 const rules=[
 ['Combustível',/\b(gasolina|gasoleo|diesel|repsol|prio|cepsa|bp|b7|adblue|combustivel)\b|\bgalp\b.*(?:litros|posto)|(?:litros|posto).*\bgalp\b/s],
 ['Cultura',/\b(cinema|uci|cineplace|teatro|museu|livraria|bilheteira|concerto|biblioteca)\b/],
 ['Supermercado',/\b(supermercado|hipermercado|mercadona|lidl|aldi|auchan|intermarche|pingo doce|continente|minipreco)\b/],
 ['Restauração',/\b(restaurante|pizzaria|pastelaria|hamburguer|mcdonald|cafeteria|burger king|cafe)\b/],
 ['Saúde',/\b(farmacia|clinica|dentista|hospital|otica)\b/],
 ['Transportes',/\b(portagem|cp comboios|metro|carris|bolt|uber|parque de estacionamento|via verde)\b/],
 ['Casa',/\b(leroy merlin|obramat|bricomarche|brico depot|ikea|jysk|robbialac)\b/],
 ['Desporto',/\b(decathlon|sport zone|sportzone|solinca|ginasio|hyrox)\b/]
 ];return rules.find(([,re])=>re.test(s))?.[0]||categories[0];
}
function inferAmount(text){
 const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean), samples=[];
 let prohibited=/\b(?:sub[ -]?total|troco|iva|imposto|desconto|poupanca|entregue|recebido|taxa|unitario|mbway|numerario)\b|\btotal\s+(?:liquido|sem iva|de iva|descontos?|il[ií]quido|artigos|poupanca|taxas|tributavel|s\/\s*iva)\b/;
 const number=/(?:^|[^\d.,%])((?:\d{1,3}(?:[. ]\d{3})+|\d+)[,.]\s*\d{2})(?![\d.,]|\s*%)/g;
 function amounts(s){return Array.from(s.matchAll(number),m=>parseCents(m[1].replace(/\s+(?=\d{3}\b)/g,'.'))).filter(Boolean);}
 for(let i=0;i<lines.length;i++){
  const l=normalized(lines[i]);
  if(prohibited.test(l))continue;
  const score=/\b(?:total\s+(?:(?:a|por)\s+pagar|com\s+iva|da\s+fatura|final|pago|documento|fatura)|valor\s+(?:a\s+pagar|total)|grand total|amount due)\b/.test(l)?4:/\btotal\b/.test(l)?3:/\b(?:valor|montante)\b/.test(l)?2:0;
  if(!score)continue;
  let found=amounts(l);
  if(!found.length&&/^\s*(?:eur\s*|€\s*)?\d[\d., ]*\s*(?:€|eur)?\s*$/i.test(lines[i+1]||'')) found=amounts(lines[i+1]);
  if(found.length===1)samples.push({score,cents:found[0]});
 }
 if(samples.length){
  const max=Math.max(...samples.map(x=>x.score)), values=new Set(samples.filter(x=>x.score===max).map(x=>x.cents));
  return values.size===1?[...values][0]:null;
 }
 if(lines.length<=2&&/^(?:(?:eur|€|valor\s*[:=]?)\s*)?\d[\d., ]*\s*(?:€|eur)?\s*$/is.test(lines.join(' ')))return parseCents(normalized(lines.join(' ')).replace(/eur|valor[:=]?/g,''));
 return null;
}
if(typeof module!=='undefined')module.exports={inferAmount,inferCategory,parseCents};
if(typeof document!=='undefined')init();
function init(){
 const $=id=>document.getElementById(id);
 const euro=new Intl.NumberFormat('pt-PT',{style:'currency',currency:'EUR'}), fmt=c=>euro.format(c/100);
 const dates=new Intl.DateTimeFormat('pt-PT',{day:'numeric',month:'short'});
 const pad=x=>String(x).padStart(2,'0');
 const today=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());};
 const iso=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
 const valid=x=>x&&typeof x.id==='string'&&x.id.length<=100&&Number.isSafeInteger(x.cents)&&x.cents>0&&x.cents<10000000000&&iso(x.date)&&categories.includes(x.cat)&&typeof x.note==='string'&&x.note.length<=100;
 const node=(t,txt,cls)=>{const n=document.createElement(t);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n;};
 let rows=[], blocked=false, revision=0, objectURL=null, editing=null, categoryTouched=false;
 try{const parsed=JSON.parse(localStorage.getItem(key)||'[]');if(!Array.isArray(parsed)||!parsed.every(valid))throw Error();rows=parsed;}catch{blocked=true;}
 const status=s=>{$('status').textContent=s;$('status').hidden=!s;};
 const moneyInput=c=>(c/100).toFixed(2).replace('.',',');
 const option=(select,txt,v=txt)=>{const n=node('option',txt);n.value=v;select.append(n);};
 option($('filter'),'Todas as categorias','');for(const c of categories){option($('cat'),c);option($('filter'),c);}
 $('month').value=today().slice(0,7);
 function render(){
  const m=$('month').value, filter=$('filter').value;
  const month=rows.filter(r=>!m||r.date.startsWith(m)).sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));
  const view=month.filter(r=>!filter||r.cat===filter);
  $('total').textContent=fmt(month.reduce((a,b)=>a+b.cents,0));$('count').textContent=month.length+(month.length===1?' despesa':' despesas');
  const sums=new Map();for(const r of month)sums.set(r.cat,(sums.get(r.cat)||0)+r.cents);
  $('breakdown').replaceChildren(...[...sums].sort((a,b)=>b[1]-a[1]).map(([c,v])=>node('span',c+' · '+fmt(v),'pill')));
  $('list').replaceChildren();
  if(!view.length)$('list').append(node('p',filter?'Sem despesas nesta categoria.':'Sem despesas neste mês.','empty'));
  for(const r of view){
   const row=node('div',undefined,'row'), info=node('div'), right=node('div',undefined,'right'), edit=node('button','Editar');
   info.append(node('strong',r.note||r.cat),node('p',dates.format(new Date(r.date+'T12:00:00'))+(r.note?' · '+r.cat:'')));
   edit.onclick=()=>open(r,true);right.append(node('strong',fmt(r.cents)),edit);row.append(info,right);$('list').append(row);
  }
 }
 function persist(next){if(blocked) return false;try{localStorage.setItem(key,JSON.stringify(next));rows=next;return true;}catch{return false;}}
 function release(){if(objectURL){URL.revokeObjectURL(objectURL);objectURL=null;}$('photo').removeAttribute('src');$('photoBox').hidden=true;$('ocrDetails').hidden=true;$('ocrText').textContent='';}
 function open(r=null,focus=false){
  revision++; release();status('');editing=r?.id||null;categoryTouched=false;$('remove').hidden=!editing;
  $('entry').hidden=false;$('amount').value=r?moneyInput(r.cents):'';$('cat').value=r?.cat||categories[0];$('date').value=r?.date||today();$('note').value=r?.note||'';
  $('save').disabled=false;if(focus)$('amount').focus();
 }
 function close(msg=''){revision++;release();$('entry').hidden=true;status(msg);}
 $('cat').onchange=()=>{categoryTouched=true;};
 $('remove').onclick=()=>{
  if(!editing||!window.confirm('Eliminar esta despesa do histórico?'))return;
  if(!persist(rows.filter(r=>r.id!==editing))){status('Não foi possível eliminar a despesa.');return;}
  close('Despesa eliminada.');render();
 };
 $('month').onchange=render;$('filter').onchange=render;
 $('manual').onclick=()=>open(null,true);$('take').onclick=()=>$('camera').click();$('gallery').onclick=()=>$('file').click();$('cancel').onclick=()=>close();
 $('entry').onsubmit=e=>{
  e.preventDefault();const cents=parseCents($('amount').value), date=$('date').value, cat=$('cat').value, note=$('note').value.trim();
  if(!cents||!iso(date)||!categories.includes(cat)){status('Confirma que o valor em euros e a data são válidos.');return;}
  if(rows.some(r=>r.id!==editing&&r.date===date&&r.cents===cents&&r.cat===cat&&r.note===note)&&!window.confirm('Já existe uma despesa igual. Queres mesmo guardar mais uma?'))return;
  const r={id:editing||Date.now().toString(36)+'-'+crypto.randomUUID(),date,cat,cents,note};
  if(!persist(editing?rows.map(x=>x.id===editing?r:x):[...rows,r])){status('Não foi possível guardar neste navegador. Não feches a app sem anotar esta despesa.');return;}
  $('month').value=date.slice(0,7);$('filter').value='';close('Despesa guardada.');render();
 };
 let workerPromise,tasks=Promise.resolve();
 function getWorker(){
  if(!workerPromise){
   if(!window.Tesseract)throw Error('Leitor indisponível');
   const dir=new URL('./ocr/',document.baseURI);
   workerPromise=Tesseract.createWorker('por',1,{workerPath:new URL('worker.min.js',dir).href,langPath:dir.href,corePath:new URL('tesseract-core-simd-lstm.wasm.js',dir).href,workerBlobURL:false,cacheMethod:'none'}).catch(e=>{workerPromise=null;throw e;});
  }
  return workerPromise;
 }
 async function imageInput(input){
  const f=input.files[0];input.value='';if(!f)return;
  open();const current=revision;
  if(f.size>28*1024*1024){status('A imagem é demasiado grande. Tira uma nova foto ou introduz a despesa manualmente.');return;}
  objectURL=URL.createObjectURL(f);const img=$('photo');img.src=objectURL;$('photoBox').hidden=false;
  status('A ler a imagem… Podes introduzir os dados manualmente se preferires.');
  try{
   await img.decode();if(current!==revision)return;
   const scale=Math.min(1,2100/Math.max(img.naturalWidth,img.naturalHeight));
   const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
   canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
   const payload=canvas.toDataURL('image/png');
   const job=tasks.then(async()=>{if(current!==revision)return null;return (await getWorker()).recognize(payload);});
   tasks=job.catch(()=>{});
   const result=await job;if(current!==revision||!result)return;
   const s=result.data.text,cents=inferAmount(s);
   if(cents&&!$('amount').value)$('amount').value=moneyInput(cents);
   if(!categoryTouched)$('cat').value=inferCategory(s);
   if(s.trim()){$('ocrText').textContent=s;$('ocrDetails').hidden=false;}
   status(cents?'Valor sugerido. Confirma o total e a categoria antes de guardar.':'Não consegui distinguir o total. Introduz o valor manualmente ou tenta uma foto mais nítida.');
  }catch{if(current===revision)status('Não foi possível ler esta imagem. Tenta uma foto JPG/PNG ou introduz os dados manualmente.');}
 }
 for(const id of ['camera','file'])$(id).onchange=e=>imageInput(e.target);
 $('backup').onclick=()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,expenses:rows},null,2)],{type:'application/json'}));
  const a=node('a');a.href=url;a.download='conta-certa-'+today()+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
 };
 $('restore').onclick=()=>$('import').click();
 $('import').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  try{
   if(f.size>8000000)throw Error();
   const b=JSON.parse(await f.text());
   if(b.version!==1||!Array.isArray(b.expenses)||!b.expenses.every(valid))throw Error();
   const merged=new Map(rows.map(r=>[r.id,r]));
   for(const r of b.expenses)if(!merged.has(r.id)){const {id,date,cat,cents,note}=r;merged.set(id,{id,date,cat,cents,note});}
   const added=merged.size-rows.length;
   if(!persist([...merged.values()]))throw Error();
   $('backupStatus').textContent=added===0?'Não há despesas novas nesta cópia.':added+' despesa(s) importada(s).';render();
  }catch{$('backupStatus').textContent='Não foi possível importar esta cópia. As despesas existentes não foram alteradas.';}
 };
 if(blocked)status('O armazenamento local não está disponível. Ativa-o antes de registar despesas.');
 render();
}
