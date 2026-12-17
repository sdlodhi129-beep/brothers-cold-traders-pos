import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import "./style.css";

const KEY = "bct-pos-v1";
const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);
const initial = { products: [], sales: [], customers: [], expenses: [], settings: { shopName: "Brothers Cold Traders", currency: "PKR" } };
const money = n => new Intl.NumberFormat("en-PK", { maximumFractionDigits: 2 }).format(Number(n || 0));
const uid = () => (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const today = () => new Date().toISOString().slice(0,10);
const load = () => { try { const v=JSON.parse(localStorage.getItem(KEY)); return v && typeof v==="object" ? {...initial,...v,settings:{...initial.settings,...v.settings}} : initial; } catch { return initial; } };

function App() {
  const [db,setDb] = useState(load);
  const [session,setSession] = useState(null);
  const [authReady,setAuthReady] = useState(false);
  const [cloudReady,setCloudReady] = useState(false);
  const [loginEmail,setLoginEmail] = useState("");
  const [loginPassword,setLoginPassword] = useState("");
  const [authBusy,setAuthBusy] = useState(false);
  const [tab,setTab] = useState("home");
  const [search,setSearch] = useState("");
  const [modal,setModal] = useState("");
  const [editing,setEditing] = useState(null);
  const [notice,setNotice] = useState("");
  const [installPrompt,setInstallPrompt] = useState(null);
  const [paymentSale,setPaymentSale] = useState(null);
  const [paymentAmount,setPaymentAmount] = useState("");
  const [cart,setCart] = useState([]);
  const [billCustomer,setBillCustomer] = useState("");
  const [paid,setPaid] = useState("");
  const [form,setForm] = useState({});
  useEffect(()=>{ localStorage.setItem(KEY,JSON.stringify(db)); },[db]);
  useEffect(()=>{
    supabase.auth.getSession().then(({data})=>{setSession(data.session);setAuthReady(true);});
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,next)=>{setSession(next);setCloudReady(false);});
    return ()=>subscription.unsubscribe();
  },[]);
  useEffect(()=>{
    if(!session?.user || cloudReady) return;
    let active=true;
    (async()=>{
      const {data,error}=await supabase.from("pos_data").select("data").eq("user_id",session.user.id).maybeSingle();
      if(!active)return;
      if(error){setNotice("Cloud data load error: "+error.message);setCloudReady(true);return;}
      if(data?.data && typeof data.data==="object") setDb({...initial,...data.data,settings:{...initial.settings,...data.data.settings}});
      setCloudReady(true);
    })();
    return ()=>{active=false;};
  },[session,cloudReady]);
  useEffect(()=>{
    if(!session?.user || !cloudReady) return;
    const timer=setTimeout(async()=>{
      const {error}=await supabase.from("pos_data").upsert({user_id:session.user.id,data:db,updated_at:new Date().toISOString()},{onConflict:"user_id"});
      if(error)setNotice("Cloud save error: "+error.message);
    },900);
    return ()=>clearTimeout(timer);
  },[db,session,cloudReady]);
  const signIn=async()=>{setAuthBusy(true);const {error}=await supabase.auth.signInWithPassword({email:loginEmail,password:loginPassword});setAuthBusy(false);if(error)setNotice(error.message);};
  const signOut=async()=>{await supabase.auth.signOut();setCloudReady(false);};
  useEffect(()=>{
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(()=>{});
    const handler = e => { e.preventDefault(); setInstallPrompt(e); };
    window.addEventListener("beforeinstallprompt",handler);
    return ()=>window.removeEventListener("beforeinstallprompt",handler);
  },[]);
  const installApp = async () => {
    if (!installPrompt) { setNotice("Chrome menu se Add to Home screen / Install app select karein"); return; }
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };
  const printSale = sale => {
    const w=window.open("","_blank","width=420,height=700");
    if(!w) return setNotice("Pop-up allow karein, phir print karein");
    const rows=sale.items.map(i=>`<tr><td>${String(i.name).replace(/[<>&]/g,"")}</td><td>${i.qty} ${i.unit}</td><td>${money(i.price*i.qty)}</td></tr>`).join("");
    w.document.write(`<!doctype html><html><head><title>${sale.billNo}</title><style>body{font:12px monospace;width:72mm;margin:4mm auto;color:#000}h2,p{text-align:center;margin:5px 0}table{width:100%;border-collapse:collapse}td{padding:5px 0;border-bottom:1px dashed #aaa}.r{text-align:right}.total{font-weight:bold;font-size:16px;border-top:1px solid #000;padding-top:8px}@media print{@page{size:80mm auto;margin:3mm}}</style></head><body><h2>Brothers Cold Traders</h2><p>Sales Receipt</p><p>${sale.billNo}<br>${sale.date}<br>${String(sale.customerName).replace(/[<>&]/g,"")}</p><hr><table>${rows}</table><p class="r total">Total: Rs ${money(sale.total)}</p><p class="r">Paid: Rs ${money(sale.paid)}</p><p class="r">Due: Rs ${money(sale.total-sale.paid)}</p><hr><p>Thank you for your business!</p><script>window.onload=()=>window.print()<\/script></body></html>`);
    w.document.close();
  };
  const collectPayment = () => {
    const amount=Number(paymentAmount||0);
    if(!paymentSale || amount<=0 || amount>paymentSale.total-paymentSale.paid) return setNotice("Payment amount check karein");
    setDb(d=>({...d,sales:d.sales.map(s=>s.id===paymentSale.id?{...s,paid:Number(s.paid||0)+amount,payments:[...(s.payments||[]),{amount,date:today(),id:uid()}]}:s)}));
    setPaymentSale(null);setPaymentAmount("");setNotice("Payment receive ho gayi");
  };
  useEffect(()=>{ if(!notice) return; const t=setTimeout(()=>setNotice(""),2600); return ()=>clearTimeout(t); },[notice]);
  const products=db.products||[], sales=db.sales||[], customers=db.customers||[], expenses=db.expenses||[];
  const totalSales=sales.reduce((s,x)=>s+Number(x.total||0),0);
  const totalCost=sales.reduce((s,x)=>s+Number(x.cost||0),0);
  const totalExpenses=expenses.reduce((s,x)=>s+Number(x.amount||0),0);
  const receivable=sales.reduce((s,x)=>s+Math.max(0,Number(x.total||0)-Number(x.paid||0)),0);
  const stockValue=products.reduce((s,p)=>s+Number(p.stock||0)*Number(p.cost||0),0);
  const profit=totalSales-totalCost-totalExpenses;
  const filtered=(items,keys)=>items.filter(x=>keys.some(k=>String(x[k]??"").toLowerCase().includes(search.toLowerCase())));
  const open=(type,item=null)=>{setEditing(item);setForm(item?{...item}:{});setModal(type);};
  const update=(k,v)=>setForm(f=>({...f,[k]:v}));
  const saveProduct=()=>{ if(!form.name?.trim()) return setNotice("Product name zaroori hai"); const p={id:editing?.id||uid(),name:form.name.trim(),sku:form.sku||"",unit:form.unit||"piece",cost:Number(form.cost||0),price:Number(form.price||0),stock:Number(form.stock||0),minStock:Number(form.minStock||0),packName:form.packName||"crate",packSize:Math.max(1,Number(form.packSize||1)),wholesalePrice:Number(form.wholesalePrice??form.price??0)}; setDb(d=>({...d,products:editing?d.products.map(x=>x.id===p.id?p:x):[p,...d.products]}));setModal("");setNotice("Product save ho gaya");};
  const saveCustomer=()=>{if(!form.name?.trim())return setNotice("Customer name zaroori hai");const c={id:editing?.id||uid(),name:form.name.trim(),phone:form.phone||"",address:form.address||""};setDb(d=>({...d,customers:editing?d.customers.map(x=>x.id===c.id?c:x):[c,...d.customers]}));setModal("");setNotice("Customer save ho gaya");};
  const saveExpense=()=>{if(!form.title?.trim()||Number(form.amount)<=0)return setNotice("Expense details check karein");const e={id:editing?.id||uid(),title:form.title,amount:Number(form.amount),date:form.date||today(),note:form.note||""};setDb(d=>({...d,expenses:editing?d.expenses.map(x=>x.id===e.id?e:x):[e,...d.expenses]}));setModal("");setNotice("Expense save ho gaya");};
  const addCart=(p,mode="retail")=>{const packSize=mode==="wholesale"?Math.max(1,Number(p.packSize||1)):1;const unit=mode==="wholesale"?(p.packName||"crate"):p.unit;const price=mode==="wholesale"?Number(p.wholesalePrice??p.price*packSize):Number(p.price||0);const lineKey=`${p.id}:${mode}`;setCart(c=>{const found=c.find(x=>x.lineKey===lineKey);return found?c.map(x=>x.lineKey===lineKey?{...x,qty:x.qty+1}:x):[...c,{lineKey,productId:p.id,name:p.name,price,cost:Number(p.cost||0)*packSize,qty:1,unit,stockPerUnit:packSize,baseUnit:p.unit}];});};
  const cartTotal=cart.reduce((s,x)=>s+x.price*x.qty,0);
  const finishSale=()=>{if(!cart.length)return setNotice("Pehle products add karein");for(const line of cart){const p=products.find(x=>x.id===line.productId);const needed=cart.filter(x=>x.productId===line.productId).reduce((n,x)=>n+x.qty*Number(x.stockPerUnit||1),0);if(!p||p.stock<needed)return setNotice(`${line.name}: stock available nahi (required ${needed} ${p?.unit||"units"})`);}const amountPaid=Math.max(0,Math.min(cartTotal,Number(paid||0)));const sale={id:uid(),billNo:`BCT-${Date.now().toString().slice(-7)}`,date:today(),customerId:billCustomer||"",customerName:customers.find(c=>c.id===billCustomer)?.name||"Walk-in Customer",items:cart,total:cartTotal,cost:cart.reduce((s,x)=>s+x.cost*x.qty,0),paid:amountPaid};setDb(d=>({...d,sales:[sale,...d.sales],products:d.products.map(p=>{const used=cart.filter(x=>x.productId===p.id).reduce((n,x)=>n+x.qty*Number(x.stockPerUnit||1),0);return used?{...p,stock:p.stock-used}:p;})}));setCart([]);setPaid("");setBillCustomer("");setTab("sales");setNotice("Bill complete ho gaya");};
  const remove=(kind,id)=>{if(!confirm("Kya aap waqai delete karna chahte hain?"))return;setDb(d=>({...d,[kind]:d[kind].filter(x=>x.id!==id)}));setNotice("Record delete ho gaya");};
  const exportBackup=()=>{const blob=new Blob([JSON.stringify({...db,exportedAt:new Date().toISOString()},null,2)],{type:"application/json"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=`BCT-backup-${today()}.json`;a.click();URL.revokeObjectURL(a.href);};
  const importBackup=e=>{const file=e.target.files?.[0];if(!file)return;const r=new FileReader();r.onload=()=>{try{const x=JSON.parse(r.result);if(!Array.isArray(x.products)||!Array.isArray(x.sales))throw Error();setDb({...initial,...x,settings:{...initial.settings,...x.settings}});setNotice("Backup restore ho gaya");}catch{setNotice("Invalid backup file");}};r.readAsText(file);e.target.value="";};
  const exportCsv=()=>{const rows=[["Bill","Date","Customer","Total","Paid","Due"],...sales.map(s=>[s.billNo,s.date,s.customerName,s.total,s.paid,s.total-s.paid])];const csv=rows.map(r=>r.map(v=>`"${String(v??"").replaceAll('"','""')}"`).join(",")).join("\n");const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));a.download="BCT-sales.csv";a.click();URL.revokeObjectURL(a.href);};
  const nav=[["home","⌂","Dashboard"],["billing","＋","New Bill"],["products","▦","Products"],["sales","▤","Sales"],["customers","♙","Customers"],["expenses","↗","Expenses"],["reports","▥","Reports"],["settings","⚙","Settings"]];
  if(!authReady) return <div className="authscreen"><div className="authcard"><div className="brandmark">BCT</div><h1>Brothers Cold Traders</h1><p>Secure admin sign in</p><span className="hint">Loading...</span></div></div>;
  if(!session) return <div className="authscreen"><div className="authcard"><div className="brandmark">BCT</div><h1>Brothers Cold Traders</h1><p>POS Admin Login</p><label>Email address</label><input type="email" autoComplete="username" value={loginEmail} onChange={e=>setLoginEmail(e.target.value)} placeholder="Admin email"/><label>Password</label><input type="password" autoComplete="current-password" value={loginPassword} onChange={e=>setLoginPassword(e.target.value)} placeholder="Your password"/><button className="primary wide" disabled={authBusy} onClick={signIn}>{authBusy?"Signing in...":"Login"}</button><small>Use the email and password you created in Supabase Authentication.</small>{notice&&<div className="authnotice">{notice}</div>}</div></div>;
  return <div className="app">
    <header className="top"><div className="brandmark">BCT</div><div className="brand"><b>Brothers Cold Traders</b><small>Point of Sale & Shop Manager</small></div><button className="installbtn" onClick={installApp}>↓ Install App</button><span className="live">● {cloudReady?"Cloud synced":"Connecting..."}</span><button className="installbtn" onClick={signOut}>Logout</button></header>
    <main className="content">
      {tab==="home"&&<><div className="welcome"><div><span className="eyebrow">BUSINESS OVERVIEW</span><h1>Dashboard</h1><p>{new Date().toLocaleDateString("en-PK",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}</p></div><button className="primary" onClick={()=>setTab("billing")}>＋ New bill</button></div>
        <div className="stats"><Stat label="Total sales" value={`Rs ${money(totalSales)}`} icon="↗"/><Stat label="Gross profit*" value={`Rs ${money(totalSales-totalCost)}`} icon="◈"/><Stat label="Expenses" value={`Rs ${money(totalExpenses)}`} icon="−"/><Stat label="Net profit*" value={`Rs ${money(profit)}`} icon="◎"/><Stat label="Customer due" value={`Rs ${money(receivable)}`} icon="◷"/><Stat label="Stock value" value={`Rs ${money(stockValue)}`} icon="▦"/></div>
        <div className="panel"><div className="panelhead"><div><h2>Quick actions</h2><p>Rozana ke kaam yahan se karein</p></div></div><div className="quick">{[["billing","＋","Create bill"],["products","▦","Add product"],["customers","♙","Add customer"],["expenses","↗","Add expense"]].map(([t,i,l])=><button key={t} onClick={()=>t==="products"?open("product"):t==="customers"?open("customer"):t==="expenses"?open("expense"):setTab(t)}><span>{i}</span>{l}</button>)}</div></div>
        <div className="panel"><div className="panelhead"><div><h2>Low stock alerts</h2><p>Products at or below minimum level</p></div><button className="textbtn" onClick={()=>setTab("products")}>View all</button></div>{products.filter(p=>p.stock<=p.minStock).length?products.filter(p=>p.stock<=p.minStock).slice(0,5).map(p=><div className="rowitem" key={p.id}><div><b>{p.name}</b><small>{p.sku||"No SKU"}</small></div><span className="dangertext">{p.stock} {p.unit} left</span></div>):<Empty text="No low-stock products. Add inventory to get started."/>}</div>
        <div className="footnote">*Profit is calculated from recorded sale cost and expenses. Enter accurate purchase costs for reliable results.</div>
      </>}
      {tab==="billing"&&<><PageTitle title="New bill" sub="Choose retail piece or wholesale pack; stock is tracked in single units"/><div className="panel"><label>Find product</label><input placeholder="Search product name or SKU..." value={search} onChange={e=>setSearch(e.target.value)}/><div className="productpick">{filtered(products,["name","sku"]).map(p=><div className="pick productpickrow" key={p.id}><span><b>{p.name}</b><small>Retail Rs {money(p.price)} / {p.unit} · Stock {p.stock} {p.unit}</small><small>Wholesale Rs {money(p.wholesalePrice??p.price*(p.packSize||1))} / {p.packName||"crate"} ({p.packSize||1} {p.unit})</small><div className="pickactions"><button onClick={()=>addCart(p,"retail")} disabled={p.stock<=0}>＋ Retail</button><button onClick={()=>addCart(p,"wholesale")} disabled={p.stock<(p.packSize||1)}>＋ {p.packName||"Crate"}</button></div></span></div>)}</div>{!products.length&&<Empty text="No products yet. Add products first."/>}</div><div className="panel"><h2>Bill details</h2><label>Customer</label><select value={billCustomer} onChange={e=>setBillCustomer(e.target.value)}><option value="">Walk-in Customer</option>{customers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>{cart.length?cart.map(x=><div className="cartline" key={x.lineKey||x.productId}><div className="cartname"><b>{x.name} · {x.unit}</b><small>Rs {money(x.price)} / {x.unit} · uses {x.stockPerUnit||1} {x.baseUnit||x.unit} each</small></div><input aria-label="Quantity" type="number" min="1" step="1" value={x.qty} onChange={e=>setCart(c=>c.map(y=>(y.lineKey||y.productId)===(x.lineKey||x.productId)?{...y,qty:Math.max(1,Number(e.target.value)||1)}:y))}/><b>Rs {money(x.price*x.qty)}</b><button className="iconbtn" onClick={()=>setCart(c=>c.filter(y=>(y.lineKey||y.productId)!==(x.lineKey||x.productId)))}>×</button></div>):<Empty text="Tap Retail or Crate above to add products to the bill."/>}<div className="totalrow"><span>Total</span><b>Rs {money(cartTotal)}</b></div><label>Amount received (Rs)</label><input type="number" min="0" placeholder={String(cartTotal)} value={paid} onChange={e=>setPaid(e.target.value)}/><p className="hint">Remaining amount will be recorded as customer due / udhaar.</p><button className="primary wide" onClick={finishSale}>Complete sale</button></div></>}
      {tab==="products"&&<><PageTitle title="Products & inventory" sub={`${products.length} products in your catalogue`} action={<button className="primary" onClick={()=>open("product")}>＋ Add product</button>}/><Search value={search} set={setSearch} placeholder="Search products..."/><div className="panel">{filtered(products,["name","sku"]).map(p=><div className="record" key={p.id}><div className="recordmain"><b>{p.name}</b><small>{p.sku||"No SKU"} · Cost Rs {money(p.cost)} · Sale Rs {money(p.price)}</small><span className={p.stock<=p.minStock?"dangertext":"muted"}>Stock: {p.stock} {p.unit} {p.stock<=p.minStock?"· Low stock":""}</span></div><div className="actions"><button onClick={()=>open("product",p)}>Edit</button><button className="delete" onClick={()=>remove("products",p.id)}>Delete</button></div></div>)}{!products.length&&<Empty text="No products found. Add your first product."/>}</div></>}
      {tab==="sales"&&<><PageTitle title="Sales & bills" sub={`${sales.length} bills recorded`} action={<button className="primary" onClick={()=>setTab("billing")}>＋ New bill</button>}/><Search value={search} set={setSearch} placeholder="Search bill or customer..."/><div className="panel">{filtered(sales,["billNo","customerName","date"]).map(s=><div className="record" key={s.id}><div className="recordmain"><b>{s.billNo}</b><small>{s.date} · {s.customerName}</small><span>Paid Rs {money(s.paid)} · Due Rs {money(s.total-s.paid)}</span><div className="actions"><button onClick={()=>printSale(s)}>Print</button>{s.total>s.paid&&<button onClick={()=>{setPaymentSale(s);setPaymentAmount("");}}>Receive payment</button>}</div></div><strong>Rs {money(s.total)}</strong></div>)}{!sales.length&&<Empty text="No sales recorded yet."/>}</div></>}
      {tab==="customers"&&<><PageTitle title="Customers & udhaar" sub="Customer directory and outstanding balances" action={<button className="primary" onClick={()=>open("customer")}>＋ Add customer</button>}/><Search value={search} set={setSearch} placeholder="Search customers..."/><div className="panel">{filtered(customers,["name","phone"]).map(c=>{const due=sales.filter(s=>s.customerId===c.id).reduce((a,s)=>a+s.total-s.paid,0);return <div className="record" key={c.id}><div className="recordmain"><b>{c.name}</b><small>{c.phone||"No phone"} {c.address?`· ${c.address}`:""}</small><span className={due>0?"dangertext":"muted"}>Outstanding: Rs {money(due)}</span></div><div className="actions"><button onClick={()=>open("customer",c)}>Edit</button><button className="delete" onClick={()=>remove("customers",c.id)}>Delete</button></div></div>})}{!customers.length&&<Empty text="No customers added yet."/>}</div></>}
      {tab==="expenses"&&<><PageTitle title="Expenses" sub={`Total recorded: Rs ${money(totalExpenses)}`} action={<button className="primary" onClick={()=>open("expense")}>＋ Add expense</button>}/><div className="panel">{expenses.map(e=><div className="record" key={e.id}><div className="recordmain"><b>{e.title}</b><small>{e.date} {e.note?`· ${e.note}`:""}</small></div><strong>Rs {money(e.amount)}</strong><button className="delete" onClick={()=>remove("expenses",e.id)}>×</button></div>)}{!expenses.length&&<Empty text="No expenses recorded yet."/>}</div></>}
      {tab==="reports"&&<><PageTitle title="Reports" sub="Summary based on all recorded transactions"/><div className="stats"><Stat label="Sales revenue" value={`Rs ${money(totalSales)}`}/><Stat label="Cost of goods" value={`Rs ${money(totalCost)}`}/><Stat label="Gross profit" value={`Rs ${money(totalSales-totalCost)}`}/><Stat label="Expenses" value={`Rs ${money(totalExpenses)}`}/><Stat label="Net profit" value={`Rs ${money(profit)}`}/><Stat label="Outstanding" value={`Rs ${money(receivable)}`}/></div><div className="panel"><h2>Recent bills</h2>{sales.slice(0,10).map(s=><div className="rowitem" key={s.id}><div><b>{s.billNo}</b><small>{s.date} · {s.customerName}</small></div><b>Rs {money(s.total)}</b></div>)}{!sales.length&&<Empty text="Reports will appear after your first sale."/>}<button className="secondary wide" onClick={exportCsv}>Export sales CSV</button></div></>}
      {tab==="settings"&&<><PageTitle title="Settings & backup" sub="Manage your shop data"/><div className="panel"><h2>Shop details</h2><label>Shop name</label><input value={db.settings.shopName} onChange={e=>setDb(d=>({...d,settings:{...d.settings,shopName:e.target.value}}))}/><label>Currency</label><input value={db.settings.currency} onChange={e=>setDb(d=>({...d,settings:{...d.settings,currency:e.target.value}}))}/></div><div className="panel"><h2>Backup & restore</h2><p className="hint">Keep a backup regularly. Backups contain products, bills, customers and expenses.</p><button className="primary wide" onClick={exportBackup}>↓ Download full backup</button><label className="filelabel">↑ Restore from backup<input type="file" accept="application/json,.json" onChange={importBackup}/></label><button className="secondary wide" onClick={exportCsv}>Export sales as CSV</button></div><div className="panel"><h2>Data storage</h2><p className="hint">Data is saved on this device and synced to your Supabase account when internet is available. Download a backup regularly as an extra safety measure.</p><button className="delete wide" onClick={()=>{if(confirm("This permanently clears all app data on this device. Download a backup first. Continue?")){localStorage.removeItem(KEY);setDb(initial);setNotice("Local data cleared");}}}>Clear all app data</button></div></>}
    </main>
    <nav className="bottomnav">{nav.map(([t,ic,label])=><button key={t} className={tab===t?"active":""} onClick={()=>{setTab(t);setSearch("");}}><span>{ic}</span><small>{label}</small></button>)}</nav>
    {modal&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setModal("");}}><div className="dialog"><div className="dialoghead"><h2>{editing?"Edit": "Add"} {modal==="product"?"product":modal==="customer"?"customer":"expense"}</h2><button className="iconbtn" onClick={()=>setModal("")}>×</button></div>
      {modal==="product"&&<><Field label="Product name" value={form.name||""} set={v=>update("name",v)} placeholder="e.g. Frozen chicken"/><Field label="SKU / code" value={form.sku||""} set={v=>update("sku",v)}/><div className="two"><Field label="Purchase cost (Rs)" type="number" value={form.cost??""} set={v=>update("cost",v)}/><Field label="Sale price (Rs)" type="number" value={form.price??""} set={v=>update("price",v)}/></div><div className="two"><Field label="Stock quantity (single units)" type="number" value={form.stock??""} set={v=>update("stock",v)}/><Field label="Single unit name" value={form.unit||"piece"} set={v=>update("unit",v)}/></div><div className="two"><Field label="Pack name (e.g. crate)" value={form.packName||"crate"} set={v=>update("packName",v)}/><Field label="Units in one pack" type="number" value={form.packSize??1} set={v=>update("packSize",v)}/></div><Field label="Wholesale price per pack (Rs)" type="number" value={form.wholesalePrice??form.price??""} set={v=>update("wholesalePrice",v)}/><Field label="Low stock alert at (single units)" type="number" value={form.minStock??"0"} set={v=>update("minStock",v)}/><button className="primary wide" onClick={saveProduct}>Save product</button></>}
      {modal==="customer"&&<><Field label="Customer name" value={form.name||""} set={v=>update("name",v)}/><Field label="Phone number" value={form.phone||""} set={v=>update("phone",v)} type="tel"/><Field label="Address" value={form.address||""} set={v=>update("address",v)}/><button className="primary wide" onClick={saveCustomer}>Save customer</button></>}
      {modal==="expense"&&<><Field label="Expense title" value={form.title||""} set={v=>update("title",v)}/><Field label="Amount (Rs)" type="number" value={form.amount??""} set={v=>update("amount",v)}/><Field label="Date" type="date" value={form.date||today()} set={v=>update("date",v)}/><Field label="Note" value={form.note||""} set={v=>update("note",v)}/><button className="primary wide" onClick={saveExpense}>Save expense</button></>}
    </div></div>}
    {paymentSale&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setPaymentSale(null);}}><div className="dialog"><div className="dialoghead"><h2>Receive payment</h2><button className="iconbtn" onClick={()=>setPaymentSale(null)}>×</button></div><p className="hint">{paymentSale.billNo} · {paymentSale.customerName}</p><p className="hint">Remaining due: Rs {money(paymentSale.total-paymentSale.paid)}</p><label>Received amount (Rs)</label><input type="number" min="0" max={paymentSale.total-paymentSale.paid} value={paymentAmount} onChange={e=>setPaymentAmount(e.target.value)} placeholder="Enter amount"/><button className="primary wide" onClick={collectPayment}>Save payment</button></div></div>}
    {notice&&<div className="toast">{notice}</div>}
  </div>;
}
function Stat({label,value,icon="◈"}){return <div className="stat"><span className="staticon">{icon}</span><small>{label}</small><b>{value}</b></div>}
function PageTitle({title,sub,action}){return <div className="pagetitle"><div><h1>{title}</h1><p>{sub}</p></div>{action}</div>}
function Search({value,set,placeholder}){return <input className="search" placeholder={placeholder} value={value} onChange={e=>set(e.target.value)}/>}
function Empty({text}){return <div className="empty"><span>▤</span>{text}</div>}
function Field({label,value,set,type="text",placeholder=""}){return <label className="field">{label}<input type={type} value={value} placeholder={placeholder} onChange={e=>set(e.target.value)}/></label>}
createRoot(document.getElementById("root")).render(<App/>);
