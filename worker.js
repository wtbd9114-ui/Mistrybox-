const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
async function sb(env,path,options={},service=false){
 const key=service?env.SUPABASE_SERVICE_ROLE_KEY:env.SUPABASE_ANON_KEY;
 if(!env.SUPABASE_URL||!env.SUPABASE_ANON_KEY||!env.SUPABASE_SERVICE_ROLE_KEY)throw Error('Supabase Worker secrets are not configured.');
 const h=new Headers(options.headers||{});h.set('apikey',key);h.set('authorization',options.accessToken?`Bearer ${options.accessToken}`:`Bearer ${key}`);
 const r=await fetch(env.SUPABASE_URL.replace(/\/$/,'')+path,{...options,headers:h});const tx=await r.text();let d;try{d=tx?JSON.parse(tx):null}catch{d=tx}if(!r.ok)throw Error(d?.message||d?.msg||d?.error_description||d?.error||`Supabase error ${r.status}`);return d;
}
const body=async r=>{try{return await r.json()}catch{throw Error('Invalid JSON body')}};
const token=r=>(r.headers.get('authorization')||'').replace(/^Bearer\s+/,'');
async function userOf(r,e){const t=token(r);if(!t)throw Error('Login required');return sb(e,'/auth/v1/user',{accessToken:t});}
async function adminOf(r,e){const u=await userOf(r,e);const p=await sb(e,`/rest/v1/profiles?id=eq.${u.id}&select=role`,{},true);if(p?.[0]?.role!=='admin')throw Error('Admin access required');return u;}
const q=s=>encodeURIComponent(String(s));
async function route(r,e){const u=new URL(r.url),p=u.pathname,m=r.method;if(m==='OPTIONS')return new Response(null,{status:204});
 if(p==='/api/config'&&m==='GET')return json({supabaseUrl:e.SUPABASE_URL||'',supabaseAnonKey:e.SUPABASE_ANON_KEY||''});
 if(p==='/api/public'&&m==='GET'){
  const [boxes,wins,settings,orders]=await Promise.all([
   sb(e,'/rest/v1/mystery_boxes?is_active=eq.true&select=id,title,description,price,stock,image_url,announcement_at&order=created_at.desc',{},true),
   sb(e,'/rest/v1/announcements?is_published=eq.true&select=winning_serial,announcement_at,message&order=announcement_at.desc',{},true),
   sb(e,'/rest/v1/site_settings?id=eq.1&select=site_notice,bkash_number,nagad_number',{},true),
   sb(e,"/rest/v1/orders?select=id&status=eq.paid",{},true)
  ]);return json({boxes,winners:wins,notice:settings?.[0]?.site_notice||'',paymentNumbers:{bKash:settings?.[0]?.bkash_number||'',Nagad:settings?.[0]?.nagad_number||''},orders:orders.length});
 }
 if(p==='/api/register'&&m==='POST'){
  const b=await body(r);if(!b.email||!b.password||!b.full_name||!b.phone||!b.address)throw Error('সব তথ্য পূরণ করুন');
  const cfg=await sb(e,'/auth/v1/signup',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:b.email,password:b.password,data:{full_name:b.full_name,phone:b.phone,address:b.address}})});
  return json({message:cfg.session?'Account created':'Verification email sent. Email verify করে login করুন।',session:cfg.session,user:cfg.user},201);
 }
 if(p==='/api/profile'&&m==='GET'){
  const u=await userOf(r,e);const rows=await sb(e,`/rest/v1/profiles?id=eq.${u.id}&select=*`,{},true);return json({profile:rows?.[0]||null,email:u.email});
 }
 if(p==='/api/my-data'&&m==='GET'){
  const u=await userOf(r,e);const [orders,tickets]=await Promise.all([
   sb(e,`/rest/v1/orders?user_id=eq.${u.id}&select=*,mystery_boxes(title)&order=created_at.desc`,{},true),
   sb(e,`/rest/v1/issued_tickets?user_id=eq.${u.id}&select=*,serial_pool(serial),mystery_boxes(title)&order=issued_at.desc`,{},true)
  ]);return json({orders,tickets});
 }
 if(p==='/api/order'&&m==='POST'){
  const u1=await userOf(r,e),b=await body(r);if(!b.box_id||!b.payment_method||!b.sender_number||!b.transaction_id)throw Error('Payment information is required');
  const prof=(await sb(e,`/rest/v1/profiles?id=eq.${u1.id}&select=*`,{},true))[0];if(!prof?.full_name||!prof?.phone||!prof?.address)throw Error('Profile name, phone and address complete করুন');
  const boxes=await sb(e,`/rest/v1/mystery_boxes?id=eq.${q(b.box_id)}&is_active=eq.true&select=*`,{},true);const box=boxes?.[0];if(!box||box.stock<1)throw Error('এই Mystery Box এখন available নয়');
  const rows=await sb(e,'/rest/v1/rpc/create_pending_order',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({p_user_id:u1.id,p_box_id:box.id,p_full_name:prof.full_name,p_phone:prof.phone,p_delivery_address:prof.address,p_payment_method:b.payment_method,p_sender_number:b.sender_number,p_transaction_id:b.transaction_id})},true);
  return json({order:rows,message:'Order submitted. Admin payment verification-এর পর Ticket দেওয়া হবে।'},201);
 }
 if(p==='/api/admin'&&m==='GET'){
  await adminOf(r,e);const [boxes,serials,orders,users,wins,settings]=await Promise.all([
   sb(e,'/rest/v1/mystery_boxes?select=*&order=created_at.desc',{},true),sb(e,'/rest/v1/serial_pool?select=*&order=id.asc',{},true),
   sb(e,'/rest/v1/orders?select=*,mystery_boxes(title)&order=created_at.desc',{},true),sb(e,'/rest/v1/profiles?select=*&order=created_at.desc',{},true),
   sb(e,'/rest/v1/announcements?select=*&order=announcement_at.desc',{},true),sb(e,'/rest/v1/site_settings?id=eq.1&select=*',{},true)
  ]);return json({boxes,serials,orders,users,winners:wins,settings:settings?.[0]||{}});
 }
 if(p==='/api/admin/box'&&m==='POST'){
  await adminOf(r,e);const b=await body(r);if(!b.title||Number(b.price)<1)throw Error('Box title and valid price required');
  const rows=await sb(e,'/rest/v1/mystery_boxes',{method:'POST',headers:{'content-type':'application/json','prefer':'return=representation'},body:JSON.stringify({title:String(b.title).slice(0,100),description:String(b.description||'').slice(0,1500),price:Number(b.price),stock:Math.max(0,Number(b.stock)||0),image_url:String(b.image_url||''),is_active:!!b.is_active,announcement_at:b.announcement_at||null})},true);return json({box:rows[0]},201);
 }
 if(p==='/api/admin/box'&&m==='PUT'){
  await adminOf(r,e);const b=await body(r);const rows=await sb(e,`/rest/v1/mystery_boxes?id=eq.${q(b.id)}`,{method:'PATCH',headers:{'content-type':'application/json','prefer':'return=representation'},body:JSON.stringify({title:b.title,description:b.description,price:Number(b.price),stock:Number(b.stock),image_url:b.image_url||'',is_active:!!b.is_active,announcement_at:b.announcement_at||null})},true);return json({box:rows[0]});
 }
 if(p==='/api/admin/serials'&&m==='PUT'){
  await adminOf(r,e);const b=await body(r);if(!Array.isArray(b.serials)||b.serials.length>100)throw Error('Select serials');
  // Few grouped requests: Cloudflare limits subrequests per call. Issued serials stay unchanged.
  const issued=await sb(e,'/rest/v1/issued_tickets?select=serial_id',{},true);const used=new Set(issued.map(t=>t.serial_id));const groups=new Map();
  for(const x of b.serials){if(used.has(Number(x.id)))continue;const k=JSON.stringify({box_id:x.box_id||null,is_enabled:!!x.is_enabled});if(!groups.has(k))groups.set(k,[]);groups.get(k).push(Number(x.id));}
  for(const [k,ids] of groups)await sb(e,`/rest/v1/serial_pool?id=in.(${ids.join(',')})`,{method:'PATCH',headers:{'content-type':'application/json'},body:k},true);
  return json({saved:true});
 }
 if(p==='/api/admin/order/approve'&&m==='POST'){
  await adminOf(r,e);const b=await body(r);const out=await sb(e,'/rest/v1/rpc/approve_order_issue_ticket',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({p_order_id:b.order_id})},true);return json({result:out});
 }
 if(p==='/api/admin/order/reject'&&m==='POST'){
  await adminOf(r,e);const b=await body(r);const out=await sb(e,'/rest/v1/rpc/reject_order_restore_stock',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({p_order_id:b.order_id,p_reason:String(b.reason||'Payment could not be verified')})},true);return json({order:out});
 }
 if(p==='/api/admin/announcement'&&m==='POST'){
  await adminOf(r,e);const b=await body(r);if(!b.winning_serial||!b.announcement_at)throw Error('Serial and announcement date required');
  const serial=await sb(e,`/rest/v1/serial_pool?serial=eq.${q(b.winning_serial)}&select=id`,{},true);if(!serial.length)throw Error('Serial not found in fixed 100');const issued=await sb(e,`/rest/v1/issued_tickets?serial_id=eq.${serial[0].id}&select=id`,{},true);if(!issued.length)throw Error('এই Serial এখনো কোনো customer-কে issue করা হয়নি');
  const rows=await sb(e,'/rest/v1/announcements',{method:'POST',headers:{'content-type':'application/json','prefer':'return=representation'},body:JSON.stringify({box_id:b.box_id||null,winning_serial:b.winning_serial,announcement_at:b.announcement_at,message:String(b.message||'').slice(0,500),is_published:!!b.is_published})},true);return json({announcement:rows[0]},201);
 }
 if(p==='/api/admin/settings'&&m==='PUT'){
  await adminOf(r,e);const b=await body(r);const rows=await sb(e,'/rest/v1/site_settings?id=eq.1',{method:'PATCH',headers:{'content-type':'application/json','prefer':'return=representation'},body:JSON.stringify({bkash_number:String(b.bkash_number||''),nagad_number:String(b.nagad_number||''),site_notice:String(b.site_notice||'').slice(0,1000),updated_at:new Date().toISOString()})},true);return json({settings:rows[0]});
 }
 return json({error:'Not found'},404);
}
export default {async fetch(request,env){if(!new URL(request.url).pathname.startsWith('/api/'))return env.ASSETS.fetch(request);try{return await route(request,env)}catch(err){return json({error:err.message||'Server error'},400)}}};
