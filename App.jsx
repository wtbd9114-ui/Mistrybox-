import React, { useEffect, useState } from 'react';
import { Routes, Route, Navigate, Link, useNavigate } from 'react-router-dom';
import { Sparkles, LogOut, LayoutDashboard, Package, Users, Settings, CreditCard, Plus, Check, X, RefreshCw } from 'lucide-react';
import { supabase, supabaseReady } from './supabase';

const money = n => `৳${Number(n || 0).toLocaleString('en-BD')}`;
function Brand({admin=false}) { return <header className="top"><Link to="/" className="brand"><Sparkles size={27} fill="white"/> <span>Mystery<b>Box</b></span></Link><strong>{admin?'Admin Portal':'Customer Portal'}</strong></header>; }
function Notice({children}) { return children ? <div className="notice">{children}</div> : null; }
function App(){
 const [session,setSession]=useState(null), [profile,setProfile]=useState(null), [loading,setLoading]=useState(true);
 useEffect(()=>{ if(!supabaseReady){setLoading(false);return;} supabase.auth.getSession().then(({data})=>setSession(data.session)); const {data:{subscription}}=supabase.auth.onAuthStateChange((_e,s)=>setSession(s)); return ()=>subscription.unsubscribe(); },[]);
 useEffect(()=>{ let live=true; async function load(){ if(!session?.user){setProfile(null);return;} const {data}=await supabase.from('profiles').select('*').eq('id',session.user.id).maybeSingle(); if(live)setProfile(data); } load(); return ()=>{live=false}; },[session]);
 if(loading) return <div className="center">Loading…</div>;
 if(!supabaseReady) return <><Brand/><main className="panel"><h1>Supabase connection required</h1><p>প্রথমে <code>.env</code> ফাইলে Supabase URL এবং anon key বসান। বিস্তারিত README.md-তে আছে।</p></main></>;
 return <><Routes>
  <Route path="/" element={session?<Navigate to="/account"/>:<AuthPage/>}/>
  <Route path="/account" element={session?<Account session={session} profile={profile}/>:<Navigate to="/"/>}/>
  <Route path="/admin" element={session?<Admin profile={profile}/>:<Navigate to="/"/>}/>
  <Route path="*" element={<Navigate to="/"/>}/>
 </Routes></>;
}
function AuthPage(){
 const [mode,setMode]=useState('login'),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[name,setName]=useState(''),[phone,setPhone]=useState(''),[address,setAddress]=useState(''),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false);
 async function submit(e){e.preventDefault();setBusy(true);setMsg('');try{
  if(mode==='login'){const {error}=await supabase.auth.signInWithPassword({email,password});if(error)throw error;}
  else {const {data,error}=await supabase.auth.signUp({email,password,options:{data:{full_name:name,phone,address}}});if(error)throw error;setMsg(data.session?'Account created.':'অ্যাকাউন্ট তৈরি হয়েছে। ইমেইল verification থাকলে inbox দেখুন।');}
 }catch(err){setMsg(err.message)}finally{setBusy(false)}}
 async function reset(){if(!email){setMsg('আগে Email Address লিখুন।');return;}const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:location.origin});setMsg(error?.message||'Password reset link পাঠানো হয়েছে (ইমেইল সেটিংস চালু থাকলে)।');}
 return <><Brand/><main className="panel auth"><h1>{mode==='login'?'Welcome back':'Create account'}</h1><Notice>{msg}</Notice><div className="tabs"><button className={mode==='login'?'active':''} onClick={()=>setMode('login')}>Login</button><button className={mode==='register'?'active':''} onClick={()=>setMode('register')}>Register</button></div><form onSubmit={submit}>
 {mode==='register'&&<><label>Full Name<input required value={name} onChange={e=>setName(e.target.value)}/></label><label>Mobile Number<input value={phone} onChange={e=>setPhone(e.target.value)} /></label><label>Address<input value={address} onChange={e=>setAddress(e.target.value)}/></label></>}
 <label>Email Address<input type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input type="password" minLength="6" required value={password} onChange={e=>setPassword(e.target.value)}/></label><button className="primary wide" disabled={busy}>{busy?'Please wait…':mode==='login'?'Login':'Create Account'}</button></form>{mode==='login'&&<button className="secondary wide forgot" onClick={reset}>Password ভুলে গেছেন?</button>}</main></>;
}
function Account({session,profile}){
 const [orders,setOrders]=useState([]),[notice,setNotice]=useState('');
 useEffect(()=>{supabase.from('orders').select('*, boxes(title)').eq('customer_id',session.user.id).order('created_at',{ascending:false}).then(({data,error})=>{if(error)setNotice(error.message);else setOrders(data||[])})},[session]);
 async function logout(){await supabase.auth.signOut()}
 return <><Brand/><main className="panel"><h1>My Account</h1><p className="muted">{session.user.email}</p><div className="profile"><b>{profile?.full_name||'Customer'}</b><br/>{profile?.phone||'Phone not added'}<br/>{profile?.address||'Address not added'}</div><h2>Order History</h2><Notice>{notice}</Notice>{orders.length===0?<p className="muted">এখনো কোনো অর্ডার নেই।</p>:orders.map(o=><div className="order" key={o.id}><b>{o.boxes?.title||'Mystery Box'}</b><p>{money(o.amount)} · <span className="status">{o.status}</span></p><small>Payment: {o.payment_method||'—'} · Txn: {o.transaction_id||'—'}</small><small>Order: {o.order_code}</small></div>)}{profile?.role==='admin'&&<Link className="secondary wide linkbtn" to="/admin">Open Admin Panel</Link>}<button className="secondary wide" onClick={logout}>Logout</button></main></>;
}
function Admin({profile}){
 const [tab,setTab]=useState('overview'),[stats,setStats]=useState({customers:0,orders:0,paid:0}),[orders,setOrders]=useState([]),[customers,setCustomers]=useState([]),[boxes,setBoxes]=useState([]),[settings,setSettings]=useState({bkash_number:'',nagad_number:'',website_notice:''}),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false),[boxForm,setBoxForm]=useState({title:'',description:'',price:'250',ticket_limit:'50',status:'draft'});
 const isAdmin=profile?.role==='admin';
 async function refresh(){setBusy(true);const [p,o,b,s]=await Promise.all([supabase.from('profiles').select('id',{count:'exact',head:true}),supabase.from('orders').select('*,profiles:customer_id(full_name,phone),boxes(title)').order('created_at',{ascending:false}),supabase.from('boxes').select('*').order('created_at',{ascending:false}),supabase.from('site_settings').select('*').eq('id',1).maybeSingle()]);setStats({customers:p.count||0,orders:o.data?.length||0,paid:o.data?.filter(x=>x.status==='paid').length||0});setOrders(o.data||[]);setBoxes(b.data||[]);if(s.data)setSettings(s.data);const {data:c}=await supabase.from('profiles').select('id,full_name,phone,address,role').order('created_at',{ascending:false});setCustomers(c||[]);setBusy(false);}
 useEffect(()=>{if(isAdmin)refresh()},[isAdmin]);
 if(!isAdmin)return <><Brand admin/><main className="panel"><h1>Access denied</h1><p>এই পেজটি শুধু admin account-এর জন্য।</p><Link to="/account">Back to account</Link></main></>;
 async function saveSettings(e){e.preventDefault();const {error}=await supabase.from('site_settings').upsert({...settings,id:1});setMsg(error?.message||'Website settings saved.');}
 async function updateOrder(id,status){const {error}=await supabase.from('orders').update({status}).eq('id',id);setMsg(error?.message||`Order marked ${status}.`);refresh();}
 async function createBox(e){e.preventDefault();const {error}=await supabase.from('boxes').insert({...boxForm,price:Number(boxForm.price),ticket_limit:Number(boxForm.ticket_limit)});setMsg(error?.message||'Mystery box created.');if(!error){setBoxForm({title:'',description:'',price:'250',ticket_limit:'50',status:'draft'});refresh();}}
 async function launchBox(id){const {error}=await supabase.from('boxes').update({status:'live'}).eq('id',id);setMsg(error?.message||'Box is now live.');refresh();}
 async function logout(){await supabase.auth.signOut()}
 return <><Brand admin/><main className="panel admin"><h1>Admin Control Panel</h1><p className="muted">Website, boxes, customers and payments</p><div className="stats"><div>Customers<strong>{stats.customers}</strong></div><div>Orders<strong>{stats.orders}</strong></div><div>Paid Orders<strong>{stats.paid}</strong></div></div><nav className="adminnav">{[['overview','Overview'],['boxes','Mystery Boxes'],['orders','Orders / Payments'],['customers','Customers'],['settings','Website Settings']].map(([v,l])=><button key={v} className={tab===v?'selected':''} onClick={()=>{setTab(v);setMsg('')}}>{l}</button>)}</nav><Notice>{msg}</Notice>
 {tab==='overview'&&<><h2>Recent Orders</h2><OrdersTable orders={orders.slice(0,6)} updateOrder={updateOrder}/></>}
 {tab==='orders'&&<><h2>Orders / Payments</h2><OrdersTable orders={orders} updateOrder={updateOrder}/></>}
 {tab==='customers'&&<><h2>Customers</h2><div className="tablewrap"><table><thead><tr><th>Name</th><th>Role</th><th>Mobile</th><th>Address</th></tr></thead><tbody>{customers.map(c=><tr key={c.id}><td>{c.full_name||'—'}</td><td>{c.role}</td><td>{c.phone||'—'}</td><td>{c.address||'—'}</td></tr>)}</tbody></table></div></>}
 {tab==='boxes'&&<><h2>Mystery Boxes</h2><form className="boxform" onSubmit={createBox}><label>Box Title<input required value={boxForm.title} onChange={e=>setBoxForm({...boxForm,title:e.target.value})}/></label><label>Description<input value={boxForm.description} onChange={e=>setBoxForm({...boxForm,description:e.target.value})}/></label><div className="twocol"><label>Ticket Price (৳)<input type="number" min="1" required value={boxForm.price} onChange={e=>setBoxForm({...boxForm,price:e.target.value})}/></label><label>Ticket Limit<input type="number" min="1" required value={boxForm.ticket_limit} onChange={e=>setBoxForm({...boxForm,ticket_limit:e.target.value})}/></label></div><button className="primary"><Plus size={17}/> Create Box</button></form>{boxes.map(b=><div className="order" key={b.id}><b>{b.title}</b><p>{money(b.price)} · {b.ticket_limit} tickets · {b.status}</p>{b.status!=='live'&&<button className="primary small" onClick={()=>launchBox(b.id)}>Launch box</button>}</div>)}</>}
 {tab==='settings'&&<form onSubmit={saveSettings}><label>bKash Number<input value={settings.bkash_number||''} onChange={e=>setSettings({...settings,bkash_number:e.target.value})}/></label><label>Nagad Number<input value={settings.nagad_number||''} onChange={e=>setSettings({...settings,nagad_number:e.target.value})}/></label><label>Website Notice<textarea rows="4" value={settings.website_notice||''} onChange={e=>setSettings({...settings,website_notice:e.target.value})}/></label><button className="primary wide">Save Website Settings</button></form>}
 <button className="secondary wide logout" onClick={logout}>Logout</button></main></>;
}
function OrdersTable({orders,updateOrder}){return <div className="tablewrap"><table><thead><tr><th>Customer / Box</th><th>Amount</th><th>Payment</th><th>Status</th><th>Actions</th></tr></thead><tbody>{orders.map(o=><tr key={o.id}><td>{o.profiles?.full_name||'Customer'}<small>{o.profiles?.phone||''}</small><small>{o.boxes?.title||'Mystery Box'}</small></td><td>{money(o.amount)}</td><td>{o.payment_method||'—'}<small>{o.transaction_id||'—'}</small></td><td>{o.status}</td><td className="actions">{o.status!=='paid'&&<button title="Verify payment" onClick={()=>updateOrder(o.id,'paid')}><Check size={16}/></button>}<button title="Reject" onClick={()=>updateOrder(o.id,'rejected')}><X size={16}/></button></td></tr>)}</tbody></table></div>}
export default App;
