// Local review data only. Monetary values are integer cents; no external payment or logistics calls.
export const mallStatuses={pending_payment:'商城订单已生成待客户付款',awaiting_transfer:'商城订单已付款待总部调货',preparing:'商城订单已付款正在备货',ready_pickup:'商品已备妥待客户到站自提',awaiting_dispatch:'商品已备妥待站点安排配送',assigned:'配送任务已指派待专职配送员接单',accepted:'专职配送员已接单待交接取货',delivering:'商品已交接正在配送途中',shipped:'商品已交快递待客户确认收货',awaiting_customer:'商品已交付待客户确认收货',completed:'客户已确认商城订单收货完成',refunded:'商城订单退款已模拟执行待核对退货库存'};
export const deliveryMethods={express:'快递发货',pickup:'社区服务站自提',local:'社区配送到家'};
export const uid=prefix=>prefix+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
export const requireValue=(ok,message)=>{if(!ok)throw Error(message);};
export const cents=value=>{const s=String(value??'').trim();requireValue(/^(0|[1-9]\d*)(\.\d{1,2})?$/.test(s),'请填写不小于零、最多两位小数的金额');const n=Math.round(Number(s)*100);requireValue(Number.isSafeInteger(n),'金额过大，请核对');return n;};
export const ownerId=c=>c.customer||'C01';
export const courierFor=(d,id)=>d.couriers?.find(x=>x.id===id);
export function commerceSeed(){return {
 products:[{id:'G01',name:'宠物清洁湿巾',caption:'日常清洁 · 独立规格',icon:'drop',description:'用于演示商品规格、库存和三种交付流程。包装、名称和金额均为模拟资料。',variants:[{id:'SKU01',label:'80 片 / 包',price:2900,stocks:{HQ:24,A:6,B:4}},{id:'SKU02',label:'160 片 / 双包装',price:4900,stocks:{HQ:16,A:0,B:2}}],active:true},{id:'G02',name:'宠物日常喂食碗',caption:'日常用品 · 轻松打理',icon:'paw',description:'虚拟演示商品，不对应真实商家、材质承诺或实际商品售价。',variants:[{id:'SKU03',label:'小号 · 奶油色',price:3900,stocks:{HQ:18,A:3,B:3}},{id:'SKU04',label:'大号 · 鼠尾草绿',price:5900,stocks:{HQ:10,A:0,B:1}}],active:true},{id:'G03',name:'外出清洁袋',caption:'随行用品 · 社区日常',icon:'bag',description:'仅展示自营实物商城的购买及履约交互，不真实销售或发货。',variants:[{id:'SKU05',label:'6 卷 / 盒',price:1900,stocks:{HQ:20,A:8,B:5}}],active:true}],
 carts:{C01:[],C02:[]},mallOrders:[],transfers:[],mallTickets:[],couriers:[{id:'D01',name:'小陆（专职配送）',site:'A',active:true},{id:'D02',name:'小安（专职配送）',site:'B',active:true}]
};}
export function hydrateCommerce(d){const base=commerceSeed();for(const [k,v]of Object.entries(base))d[k]??=v;return d;}
export function skuFor(d,id){for(const product of d.products||[]){const variant=product.variants.find(v=>v.id===id);if(variant)return {product,variant};}return null;}
export function visibleMall(d,role,c={}){if(role==='hq')return d.mallOrders;if(role==='station')return d.mallOrders.filter(o=>o.site===(c.site||'A'));if(role==='worker')return d.mallOrders.filter(o=>o.courier===(c.worker||'W01'));return d.mallOrders.filter(o=>o.owner===ownerId(c));}
export function cartLines(d,customer='C01'){return (d.carts[customer]||[]).map(x=>{const sku=skuFor(d,x.sku);return sku?{...x,...sku,total:sku.variant.price==null?null:sku.variant.price*x.qty}:null;}).filter(Boolean);}
export function mallQuote(d,customer,method,site){
 const lines=cartLines(d,customer);requireValue(lines.length,'购物车为空，请先选择商品');requireValue(deliveryMethods[method]&&['A','B'].includes(site),'请选择有效的交付方式和服务站点');
 const fee=d.settings?.mallFees?.[method];requireValue(Number.isSafeInteger(fee)&&fee>=0,'运费规则尚未配置，请由总部设置，不能按零元代替');
 const allocations=[];for(const l of lines){requireValue(l.product.active&&Number.isSafeInteger(l.variant.price)&&l.variant.price>=0,'商品暂未上架或价格待配置，请返回调整商品');requireValue(Number.isSafeInteger(l.qty)&&l.qty>0,'请核对商品数量');let left=l.qty;for(const source of (method==='express'?['HQ']:[site,'HQ'])){const take=Math.min(left,l.variant.stocks[source]||0);if(take)allocations.push({sku:l.sku,source,qty:take});left-=take;}requireValue(left===0,'商品可用库存不足，请减少数量或选择其他商品');}
 const subtotal=lines.reduce((sum,l)=>sum+l.total,0);requireValue(Number.isSafeInteger(subtotal)&&Number.isSafeInteger(subtotal+fee),'金额超出可处理范围，请调整订单');
 return {lines:lines.map(l=>({sku:l.sku,name:l.product.name,spec:l.variant.label,price:l.variant.price,qty:l.qty,total:l.total})),allocations,subtotal,fee,total:subtotal+fee,needsTransfer:method!=='express'&&allocations.some(a=>a.source==='HQ')};
}
function validPhone(s){return /^(1[3-9]\d{9}|0\d{2,3}-?\d{7,8})$/.test(String(s||'').trim());}
export function actCommerce(d,role,type,x={},c={}){
 if(!['cart_add','cart_update','mall_checkout','mall_pay','mall_ready','mall_dispatch','mall_accept','mall_depart','mall_delivered','mall_thirdparty','mall_ship','mall_pickup','mall_confirm','stock_transfer','transfer_ship','transfer_receive','product_save','mall_ticket','mall_ticket_resolve'].includes(type))return null;
 const need=requireValue,o=d.mallOrders.find(o=>o.id===x.order),customer=ownerId(c),hq=()=>need(role==='hq','此操作需总部有权岗位处理');
 const own=()=>need(o&&visibleMall(d,role,c).some(v=>v.id===o.id),'当前身份无权操作此商城订单');
 const site=()=>{own();need(role==='station'&&o.site===(c.site||'A'),'此操作由负责站点处理');};
 const log=t=>{d.logs.unshift({time:new Date().toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}),role:role==='hq'?'总部':role==='station'?'站点':role==='worker'?'专职配送':'客户',text:t});if(o)o.history.push(t);};
 const safeQty=n=>{const qty=Number(n);need(Number.isSafeInteger(qty)&&qty>=0,'数量须为不小于零的整数');return qty;};
 if(type==='cart_add'||type==='cart_update'){
  need(role==='customer','请使用客户身份选择商品');const found=skuFor(d,x.sku);need(found?.product.active,'商品已下架，请重新选择');const cart=d.carts[customer]??=[],line=cart.find(l=>l.sku===x.sku),qty=type==='cart_add'?(line?.qty||0)+(safeQty(x.qty||1)):safeQty(x.qty);need(Number.isSafeInteger(qty),'商品数量过大，请调整');
  if(!qty)d.carts[customer]=cart.filter(l=>l.sku!==x.sku);else if(line)line.qty=qty;else cart.push({sku:x.sku,qty});return {message:qty?'已更新购物车':'已移除商品'};
 }
 if(type==='mall_checkout'){
  need(role==='customer','请使用客户身份下单');const q=mallQuote(d,customer,x.method,x.site);need(x.method==='pickup'||x.address?.trim(),'请填写演示收货地址');need(x.terms,'请确认商品、费用和交付安排');
  const signature=JSON.stringify([q.lines,x.method,x.site,x.address||'',q.total]),existing=d.mallOrders.find(n=>n.owner===customer&&n.status==='pending_payment'&&n.signature===signature);if(existing)return {message:'已找到同一份待付款订单，请继续付款',mallOrder:existing};
  const n={id:uid('SC'),owner:customer,site:x.site,method:x.method,address:x.method==='pickup'?'社区 '+x.site+' 服务站自提（演示）':x.address.trim(),...q,status:'pending_payment',createdAt:new Date().toISOString(),history:['客户核对商品、费用及交付安排，已生成演示待付款订单'],signature,pickupCode:Math.random().toString(36).slice(2,8).toUpperCase(),settingsDemo:!!d.settings.demo};d.mallOrders.unshift(n);log('客户创建商城待付款订单 '+n.id);return {message:'订单已生成，请确认后模拟付款',mallOrder:n};
 }
 if(type==='mall_pay'){
  own();need(role==='customer'&&o.status==='pending_payment','当前商城订单不可付款，请勿重复支付');need(!x.fail,'模拟支付未成功，订单仍待付款；请核对后重试');
  for(const a of o.allocations){const found=skuFor(d,a.sku);need(found?.product.active&&(found.variant.stocks[a.source]||0)>=a.qty,'付款前库存已变化，请返回购物车调整，未扣款');}
  for(const a of o.allocations)skuFor(d,a.sku).variant.stocks[a.source]-=a.qty;
  o.status=o.needsTransfer?'awaiting_transfer':'preparing';o.paid=o.total;o.paidAt=new Date().toISOString();
  if(o.needsTransfer)d.transfers.unshift({id:uid('TR'),order:o.id,site:o.site,items:o.allocations.filter(a=>a.source==='HQ').map(a=>({sku:a.sku,qty:a.qty})),status:'requested',reservedForOrder:true});
  const cart=d.carts[customer]||[];for(const l of o.lines){const line=cart.find(v=>v.sku===l.sku);if(line)line.qty=Math.max(0,line.qty-l.qty);}d.carts[customer]=cart.filter(l=>l.qty>0);log('客户已模拟支付商城订单 '+o.id+'；库存已按订单预留');
 }else if(type==='mall_ready'){
  site();need(o.status==='preparing','当前商品尚未到齐或已经交接');need(x.handover,'请确认商品规格、数量及包装均已核对');need(o.method!=='express','快递订单由总部登记交寄');o.status=o.method==='pickup'?'ready_pickup':'awaiting_dispatch';log('负责站点已核对备妥商品 '+o.id);
 }else if(type==='mall_dispatch'){
  site();need(o.method==='local'&&o.status==='awaiting_dispatch','仅备妥待安排的社区配送订单可派送');
  if(x.channel==='staff'){const w=courierFor(d,x.courier);need(w?.active&&w.site===o.site,'请选择本站在岗专职配送员，照护人员不兼任配送');o.courier=w.id;o.channel='staff';o.status='assigned';}
  else{need(x.channel==='thirdparty'&&x.provider?.trim()&&x.tracking?.trim()&&x.handover,'请填写第三方配送方和演示单号，并确认交接');o.channel='thirdparty';o.provider=x.provider.trim();o.tracking=x.tracking.trim();o.status='delivering';}log('站点安排商城配送 '+o.id+'，原已付费用保持不变');
 }else if(['mall_accept','mall_depart','mall_delivered'].includes(type)){
  own();need(role==='worker'&&courierFor(d,c.worker)?.active,'仅已分配的专职配送员可操作');
  if(type==='mall_accept'){need(o.status==='assigned','配送任务不待接单');o.status='accepted';}
  if(type==='mall_depart'){need(o.status==='accepted'&&x.handover,'请先接单并完成商品数量、规格及包装交接核对');o.status='delivering';}
  if(type==='mall_delivered'){need(o.status==='delivering'&&x.proof?.trim(),'请填写实际模拟交付情况');o.proof=x.proof.trim();o.status='awaiting_customer';}log('专职配送处理 '+o.id+'：'+mallStatuses[o.status]);
 }else if(type==='mall_thirdparty'){
  site();need(o.channel==='thirdparty'&&o.status==='delivering'&&x.proof?.trim(),'请核对第三方反馈并填写模拟交付记录');o.proof=x.proof.trim();o.status='awaiting_customer';log('站点录入第三方模拟交付反馈 '+o.id+'，不代表真实接口回传');
 }else if(type==='mall_ship'){
  hq();need(o?.method==='express'&&o.status==='preparing','当前订单尚不可交寄');need(x.provider?.trim()&&x.tracking?.trim()&&x.handover,'请填写快递公司、演示单号并核对交寄');o.provider=x.provider.trim();o.tracking=x.tracking.trim();o.status='shipped';log('总部登记模拟快递交寄 '+o.id);
 }else if(type==='mall_pickup'){
  site();need(o.method==='pickup'&&o.status==='ready_pickup','当前订单尚不可自提核销');need(x.code===o.pickupCode&&x.handover,'请核对客户自提凭证和商品交接情况');o.status='awaiting_customer';o.proof='站点已核对演示自提凭证并交接商品';log('站点核销模拟自提 '+o.id);
 }else if(type==='mall_confirm'){
  own();need(role==='customer'&&['awaiting_customer','shipped'].includes(o.status),'当前订单尚不可确认收货');need(x.handover,'请本人核对商品交付后确认');o.status='completed';log('客户模拟确认商城订单收货 '+o.id);
 }else if(type==='stock_transfer'){
  hq();need(['A','B'].includes(x.site),'请选择接收站点');const q=safeQty(x.qty),v=skuFor(d,x.sku)?.variant;need(q>0&&v&&(v.stocks.HQ||0)>=q,'总部可用库存不足或数量无效');v.stocks.HQ-=q;d.transfers.unshift({id:uid('TR'),site:x.site,items:[{sku:x.sku,qty:q}],status:'requested',reservedForOrder:false});log('总部创建模拟补货调拨，已预留对应商品');
 }else if(['transfer_ship','transfer_receive'].includes(type)){
  const t=d.transfers.find(t=>t.id===x.transfer);need(t,'调拨记录不存在');need(x.handover,'请核对调拨商品、数量及交接情况');
  if(type==='transfer_ship'){hq();need(t.status==='requested','此调拨已发出，请勿重复发货');t.status='in_transit';}
  else{need(role==='station'&&t.site===(c.site||'A'),'仅接收站点可确认到货');need(t.status==='in_transit','此调拨尚未发出或已收货');t.status='received';if(!t.reservedForOrder)for(const i of t.items)skuFor(d,i.sku).variant.stocks[t.site]+=i.qty;const order=d.mallOrders.find(o=>o.id===t.order);if(order&&!d.transfers.some(v=>v.order===order.id&&v.status!=='received'))order.status='preparing';}log('模拟调拨 '+t.id+'：'+(t.status==='received'?'站点已核对到货':'总部已核对发出'));
 }else if(type==='product_save'){
  hq();const item=skuFor(d,x.sku);need(item,'商品规格不存在');const price=cents(x.price);need(x.name?.trim()&&x.reason?.trim(),'请填写商品名称及调整说明');item.product.name=x.name.trim();item.variant.price=price;item.product.active=!!x.active;log('总部维护演示商品 '+item.product.id+'，已确认订单保留原价格快照');
 }else if(type==='mall_ticket'){
  own();need(role==='customer'&&o.paid!=null&&o.status!=='refunded','请关联本人已付款订单');need(validPhone(x.phone)&&x.text?.trim(),'请填写有效回访电话和售后诉求');d.mallTickets.unshift({id:uid('MS'),order:o.id,owner:o.owner,site:o.site,phone:x.phone,text:x.text.trim(),status:'客户已提交商城售后待总部回访',stage:'open'});log('客户提交本机商城售后申请 '+o.id);
 }else if(type==='mall_ticket_resolve'){
  hq();const t=d.mallTickets.find(t=>t.id===x.ticket),order=d.mallOrders.find(o=>o.id===t?.order);need(t&&order&&x.result?.trim(),'请选择售后并填写事实核对与处理结果');need(t.stage!=='closed','此售后已结案');
  if(x.operation==='approve'){need(t.stage==='open','此售后当前不待审批');const amount=cents(x.amount);const refunded=order.refunded||0;need(amount<=order.paid-refunded,'退款不能超过尚未退还的实际已付金额');t.amount=amount;t.stage='approved';t.status='商城售后退款已审批待有权岗位模拟执行';}
  else if(x.operation==='execute'){need(t.stage==='approved','请先审批退款方案，再执行');const other=order.refunded||0;need(t.amount<=order.paid-other,'其他售后已退款，请重新核对本次金额');t.stage='executed';t.status='商城退款已模拟执行待回访及退货库存核对';order.refunded=(order.refunded||0)+t.amount;if(order.refunded===order.paid)order.status='refunded';order.restockPending=true;}
  else if(x.operation==='close'){need(x.callback==='已完成回访'&&t.stage!=='approved','请完成回访并执行已批准决定后再结案');t.stage='closed';t.status='商城售后已处理并完成回访';}
  else {need(x.operation==='follow','请选择有效处理步骤');t.status='总部客服正在核对商城售后';}t.result=x.result.trim();t.callback=x.callback||'待回访';log('总部处理商城售后 '+t.id+'：'+t.result);
 }
 return {message:'已保存本机演示记录，不执行真实交易或物流'};
}
