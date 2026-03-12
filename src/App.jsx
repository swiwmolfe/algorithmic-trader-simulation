import { useState, useMemo, useEffect, useCallback } from "react";
import { useAuth, LoginScreen } from './auth.jsx';
import { saveStrategy as dbSaveStrategy, loadStrategies as dbLoadStrategies, deleteStrategy as dbDeleteStrategy,
         saveProblemSet as dbSaveProblemSet, loadProblemSets as dbLoadProblemSets, deleteProblemSet as dbDeleteProblemSet,
         saveResults as dbSaveResults, loadResults as dbLoadResults, clearResults as dbClearResults,
         listenCompState, submitCompEntry, loadMyCompSubmissions } from './db.js';
import AdminPanel from './admin.jsx';
import TeamPanel from './teams.jsx';

const PRE=[
  {id:1,n:"TWAP — All MO",bw:1,lb:0,lbb:1,tt:0,ap:0,lq:0,no:1,nu:1,cr:4,pr:"bp",po:0.01,cl:"nr",dt:0.10},
  {id:2,n:"TWAP — 50% LO",bw:1,lb:50,lbb:1.5,tt:0,ap:0,lq:0,no:1,nu:1,cr:4,pr:"bp",po:0.01,cl:"nr",dt:0.10},
  {id:3,n:"VWAP — All MO",bw:2,lb:0,lbb:1,tt:0,ap:0,lq:0,no:1,nu:1,cr:4,pr:"bp",po:0.01,cl:"nr",dt:0.10},
  {id:4,n:"VWAP — 50% LO",bw:2,lb:50,lbb:1.5,tt:0,ap:0,lq:0,no:1,nu:1,cr:4,pr:"bp",po:0.01,cl:"nr",dt:0.10},
  {id:5,n:"POV — All MO",bw:3,lb:0,lbb:1,tt:0,ap:0,lq:0,no:1,nu:1,cr:4,pr:"bp",po:0.01,cl:"nr",dt:0.10},
  {id:6,n:"POV — 50% LO",bw:3,lb:50,lbb:1.5,tt:0,ap:0,lq:0,no:1,nu:1,cr:4,pr:"bp",po:0.01,cl:"nr",dt:0.10},
  {id:7,n:"Static IS — All MO",bw:1,lb:0,lbb:1,tt:20,ap:0,lq:0,no:1,nu:1,cr:4,pr:"bp",po:0.01,cl:"nr",dt:0.10},
  {id:8,n:"Static IS — 50% LO",bw:1,lb:50,lbb:1.5,tt:20,ap:0,lq:0,no:1,nu:1,cr:4,pr:"bp",po:0.01,cl:"nr",dt:0.10},
  {id:11,n:"Adaptive SF — All MO",bw:1,lb:0,lbb:1,tt:20,ap:20,lq:0,no:1,nu:1,cr:4,pr:"bp",po:0.01,cl:"nr",dt:0.10},
  {id:12,n:"Adaptive SF — 50% LO",bw:1,lb:50,lbb:1.5,tt:20,ap:20,lq:0,no:1,nu:1,cr:4,pr:"bp",po:0.01,cl:"nr",dt:0.10},
  {id:13,n:"Market Close — All MO",bw:1,lb:0,lbb:1,tt:-20,ap:0,lq:0,no:1,nu:1,cr:4,pr:"bp",po:0.01,cl:"nr",dt:0.10},
  {id:15,n:"Price Inline — All MO",bw:1,lb:0,lbb:1,tt:0,ap:-20,lq:0,no:1,nu:1,cr:4,pr:"bp",po:0.01,cl:"nr",dt:0.10},
  {id:17,n:"Liquidity Driven — All MO",bw:1,lb:0,lbb:1,tt:0,ap:0,lq:20,no:1,nu:1,cr:4,pr:"bp",po:0.01,cl:"nr",dt:0.10},
  {id:19,n:"100% LB at Bid",bw:1,lb:100,lbb:2,tt:0,ap:0,lq:0,no:1,nu:0,cr:3,pr:"bo",po:0,cl:"nr",dt:0.10},
  {id:20,n:"99% LB + MO Cleanup",bw:1,lb:99,lbb:2,tt:0,ap:0,lq:0,no:1,nu:1,cr:3,pr:"bo",po:0,cl:"nr",dt:0.10},
];
const unpackPre=p=>({name:p.n,baseWeight:p.bw,limitBuyPct:p.lb,limitBuyBump:p.lbb,timeTilt:p.tt,aimPim:p.ap,liquidity:p.lq,noOverfill:p.no,noUnderfill:p.nu,cancelRounds:p.cr,priceRule:p.pr,priceOffset:p.po,cancelRule:p.cl,driftThreshold:p.dt});
const BWO=[{v:1,l:"Equal (TWAP)"},{v:2,l:"Hist Vol (VWAP)"},{v:3,l:"Live Vol (POV)"}];
const PRL=[{v:"bp",l:"Bid + offset"},{v:"bo",l:"Best Bid"},{v:"mp",l:"Mid + offset"},{v:"mm",l:"Mid − offset"},{v:"am",l:"Ask − offset"}];
const CRL=[{v:"nr",l:"After N rounds"},{v:"dr",l:"N rounds OR drift $X"},{v:"rp",l:"Replace every period"},{v:"nv",l:"Never"}];
const PMT=[{v:1,l:"Effective Spread"},{v:2,l:"Impl Shortfall"},{v:3,l:"VWAP"},{v:4,l:"Closing Price"}];
const PP=[{k:"requestedBuyPct",l:"Requested Buy %",s:"Buy%"},{k:"deadline",l:"Deadline (Period)",s:"Deadline"},{k:"underfillPenalty",l:"Underfill Penalty",s:"Penalty"},{k:"pmInfo",l:"PM Information",s:"PM Info"},{k:"riskAversion",l:"Risk Aversion",s:"Risk Av."},{k:"perfMetric",l:"Performance Metric",s:"Metric"}];
const DS={name:"",baseWeight:1,limitBuyPct:50,limitBuyBump:1.5,timeTilt:0,aimPim:0,liquidity:0,noOverfill:1,noUnderfill:1,cancelRounds:4,priceRule:"bp",priceOffset:0.01,cancelRule:"nr",driftThreshold:0.10};
const fmtP=(k,v)=>k==="requestedBuyPct"?`${(v*100).toFixed(0)}%`:k==="perfMetric"?(PMT.find(m=>m.v===v)?.l||v):""+v;

function sim(s,p){
  const N=100,rv=Math.round(p.requestedBuyPct*2222),sp=25.28,np=Math.min(Math.floor(p.deadline/2),20);
  const hw=Array.from({length:20},(_,i)=>{const t=i/19;return 0.7+0.8*(4*t*t-4*t+1)});
  const bw=s.baseWeight===2?hw:Array(20).fill(1);const res=[];
  for(let it=0;it<N;it++){let le=0,tc=0,mb=0,lb=0,mid=sp;const om=sp;
    for(let q=0;q<np;q++){mid+=(Math.random()-0.5)*0.04+p.pmInfo*0.015;
      const spr=0.04+Math.random()*0.06,ask=mid+spr/2,bid=mid-spr/2,ad=Math.round(20+Math.random()*80),rem=rv-le;
      if(rem<=0)continue;const ws=bw.slice(0,np).reduce((a,b)=>a+b,0);let w=bw[q]/ws;
      w*=Math.max(1+(s.timeTilt/100)*(1-2*q/(np-1||1)),0.01);
      if(s.aimPim)w*=Math.max(1+(s.aimPim/100)*((om-mid)/0.20),0.01);
      if(s.liquidity)w*=Math.max(1+(s.liquidity/100)*((ad-50)/50),0.01);
      if(s.noOverfill)w=Math.min(w,1);if(s.noUnderfill&&q===np-1)w=1;
      let lots=Math.max(0,Math.min(Math.round(w*rem),rem));
      const isLB=q<Math.round(s.limitBuyPct/100*np),bench=p.perfMetric===1?mid:p.perfMetric===2?om:mid;
      if(!isLB){tc+=lots*(ask-bench);le+=lots;mb+=lots}
      else{const bl=Math.min(Math.round(lots*s.limitBuyBump),rem);
        let lp=bid+0.01;if(s.priceRule==="bo")lp=bid;else if(s.priceRule==="bp")lp=bid+s.priceOffset;
        else if(s.priceRule==="mp")lp=mid+s.priceOffset;else if(s.priceRule==="mm")lp=mid-s.priceOffset;
        else if(s.priceRule==="am")lp=ask-s.priceOffset;
        const ep=lp>=ask?0.95:lp>=mid?0.55+0.40*((lp-mid)/(ask-mid)):lp>=bid?0.15+0.40*((lp-bid)/(mid-bid)):0.05;
        if(Math.random()<ep){const fl=Math.min(bl,Math.round(ad*(0.3+Math.random()*0.7)),rem);tc+=fl*(Math.min(lp,ask)-bench);le+=fl;lb+=fl}}}
    res.push({d:tc+p.underfillPenalty*Math.max(0,rv-le)+100*Math.max(0,le-rv),mb,lb,le,un:Math.max(0,rv-le)});}
  const ds=res.map(r=>r.d),avg=ds.reduce((a,b)=>a+b,0)/N,std=Math.sqrt(ds.reduce((a,r)=>a+(r-avg)**2,0)/N);
  return{avg,std,present:avg+p.riskAversion*std,avgMB:res.reduce((a,r)=>a+r.mb,0)/N,avgLB:res.reduce((a,r)=>a+r.lb,0)/N,avgExec:res.reduce((a,r)=>a+r.le,0)/N,avgUnder:res.reduce((a,r)=>a+r.un,0)/N,reqVol:rv};
}

function Sl({label,value,onChange,min,max,step,unit,sv}){
  return <div style={{marginBottom:12}}><div style={{display:"flex",justifyContent:"space-between",marginBottom:2}}>
    <span style={{fontSize:12,fontWeight:600,color:"#1a2a3a"}}>{label}</span>
    <span style={{fontSize:12,fontWeight:700,color:"#2563eb",fontFamily:"monospace"}}>{sv||value}{unit||""}</span>
  </div><input type="range" min={min} max={max} step={step} value={value} onChange={e=>onChange(parseFloat(e.target.value))} style={{width:"100%",accentColor:"#2563eb"}}/></div>;
}

function genD(s){const w=BWO.find(o=>o.v===s.baseWeight)?.l||"Equal";let d=s.limitBuyPct===0?`All MO, ${w}`:s.limitBuyPct===100?`All LO, ${w}`:`${s.limitBuyPct}%LO/${100-s.limitBuyPct}%MO, ${w}`;
  if(s.timeTilt)d+=`, Tilt${s.timeTilt>0?"+":""}${s.timeTilt}%`;if(s.aimPim)d+=`, ${s.aimPim>0?"AIM":"PIM"}${Math.abs(s.aimPim)}%`;if(s.liquidity)d+=`, Liq${s.liquidity>0?"+":""}${s.liquidity}%`;return d;}

function StratComp({data,cBg,cBd}){
  const summary=useMemo(()=>{const bs={};for(const r of data){if(!bs[r.sn])bs[r.sn]=[];bs[r.sn].push(r.present)}
    const s=Object.entries(bs).map(([n,v])=>({n,avg:v.reduce((a,b)=>a+b,0)/v.length,min:Math.min(...v),max:Math.max(...v),cnt:v.length,wins:0}));
    const bp={};for(const r of data){const k=`${r.bid}||${r.pl}`;if(!bp[k])bp[k]=[];bp[k].push(r)}
    for(const runs of Object.values(bp)){const b=runs.reduce((a,b)=>a.present<b.present?a:b);const f=s.find(x=>x.n===b.sn);if(f)f.wins++}
    s.sort((a,b)=>a.avg-b.avg);return s},[data]);
  const mx=Math.max(...summary.map(s=>s.avg))||1;
  return <>{summary.map((s,i)=><div key={s.n} style={{marginBottom:8,padding:"10px 12px",backgroundColor:i===0?"rgba(34,197,94,0.08)":cBg,borderRadius:8,border:i===0?"1px solid rgba(34,197,94,0.2)":cBd}}>
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:4}}>
      <div><span style={{fontSize:12,fontWeight:700,color:i===0?"#4ade80":"#e2e8f0"}}>{i===0?"★ ":""}{s.n}</span>
        <span style={{fontSize:10,color:"#64748b",marginLeft:8}}>{s.cnt} runs · {s.wins} wins</span></div>
      <span style={{fontSize:15,fontWeight:700,fontFamily:"monospace",color:i===0?"#4ade80":"#f59e0b"}}>{s.avg.toFixed(1)}</span></div>
    <div style={{height:5,backgroundColor:"rgba(255,255,255,0.06)",borderRadius:3,overflow:"hidden"}}>
      <div style={{height:"100%",width:`${(s.avg/mx)*100}%`,backgroundColor:i===0?"#4ade80":"#2563eb",borderRadius:3}}/></div>
    <div style={{display:"flex",gap:16,marginTop:3,fontSize:10,color:"#64748b",fontFamily:"monospace"}}>
      <span>Best:{s.min.toFixed(1)}</span><span>Worst:{s.max.toFixed(1)}</span><span>Range:{(s.max-s.min).toFixed(1)}</span></div>
  </div>)}</>;
}

const cBg="rgba(255,255,255,0.04)",cBd="1px solid rgba(255,255,255,0.07)";
const sP={padding:"10px 16px",borderRadius:8,border:"none",cursor:"pointer",background:"linear-gradient(135deg,#2563eb,#3b82f6)",color:"#fff",fontSize:12,fontWeight:600};
const sS={padding:"10px 16px",borderRadius:8,border:"1px solid rgba(255,255,255,0.12)",cursor:"pointer",backgroundColor:"rgba(255,255,255,0.05)",color:"#94a3b8",fontSize:12,fontWeight:600};
const sI={width:"100%",padding:"8px 12px",borderRadius:7,border:"1px solid rgba(255,255,255,0.1)",backgroundColor:"rgba(255,255,255,0.05)",color:"#e2e8f0",fontSize:14,fontWeight:600,outline:"none",boxSizing:"border-box"};
const sL={width:"100%",padding:"6px 8px",borderRadius:5,border:"1px solid #d1d5db",fontSize:12,backgroundColor:"#fff",color:"#1a2a3a",boxSizing:"border-box"};
const sF={padding:"5px 8px",borderRadius:5,border:"1px solid rgba(255,255,255,0.1)",backgroundColor:"rgba(255,255,255,0.05)",color:"#e2e8f0",fontSize:11};

function copyCSV(data,filename="export.csv"){if(!data?.length)return;const h=Object.keys(data[0]);
  const csv=[h.join(","),...data.map(r=>h.map(k=>{const v=r[k];return typeof v==="string"&&(v.includes(",")||v.includes('"'))?`"${v.replace(/"/g,'""')}"`:v}).join(","))].join("\n");
  const b=new Blob([csv],{type:"text/csv;charset=utf-8;"});const u=URL.createObjectURL(b);
  const a=document.createElement("a");a.href=u;a.download=filename;document.body.appendChild(a);a.click();document.body.removeChild(a);URL.revokeObjectURL(u)}

export default function App(){
  const { user, profile, loading, logout } = useAuth();

  // Show login if not authenticated
  if (loading) return <div style={{minHeight:"100vh",background:"#0c1220",display:"flex",alignItems:"center",justifyContent:"center",color:"#64748b",fontSize:13}}>Loading...</div>;
  if (!user) return <LoginScreen />;

  return <AppInner />;
}

function AppInner(){
  const { user, profile, logout } = useAuth();
  const[pg,setPg]=useState("strats");
  const[strats,setStrats]=useState([]);
  const[pSets,setPSets]=useState([]);
  const[allR,setAllR]=useState([]);
  const[eS,setES]=useState(null);
  const[sTab,setSTab]=useState("p");
  const[sPre,setSPre]=useState(false);
  const[psV,setPsV]=useState([{p:"deadline",v:"6, 20, 40"},{p:"riskAversion",v:"0, 50, 100"}]);
  const[psB,setPsB]=useState({name:"",requestedBuyPct:0.5,deadline:40,underfillPenalty:0.3,pmInfo:0,riskAversion:0,perfMetric:2});
  const[simS,setSimS]=useState([]);
  const[simP,setSimP]=useState(-1);
  const[simR,setSimR]=useState(false);
  const[rView,setRView]=useState("matrix");
  const[rFS,setRFS]=useState("all");
  const[rFP,setRFP]=useState("all");
  const[rFV,setRFV]=useState("all");
  const[rSort,setRSort]=useState("present");
  const[rAsc,setRAsc]=useState(true);
  const[selR,setSelR]=useState(null);
  const[compSel,setCompSel]=useState(-1);
  const[compH,setCompH]=useState([]);
  const[compPin,setCompPin]=useState("");
  const[compUnlocked,setCompUnlocked]=useState(false);
  const[compData,setCompData]=useState(null);
  const[compPinErr,setCompPinErr]=useState(false);
  const[liveCompState,setLiveCompState]=useState(null);
  const[dbLoaded,setDbLoaded]=useState(false);

  // Load data from Firestore on mount
  useEffect(()=>{
    if(!user) return;
    Promise.all([
      dbLoadStrategies(user.uid).then(setStrats),
      dbLoadProblemSets(user.uid).then(setPSets),
      dbLoadResults(user.uid).then(setAllR),
      loadMyCompSubmissions(user.uid).then(subs=>{
        setCompH(subs.map(s=>({_id:s._id,rd:s.round,role:s.playerRole,sn:s.strategyName,
          present:s.presentDisutility,avg:s.avgDisutility,std:s.stdDisutility,
          avgExec:s.avgExec,reqVol:s.reqVol,ts:"loaded",
          pl:`Loaded from previous session`})));
      }),
    ]).then(()=>setDbLoaded(true)).catch(()=>setDbLoaded(true));
    const unsub = listenCompState(setLiveCompState);
    return ()=>unsub();
  },[user]);

  // When competition state changes, refresh submission history
  useEffect(()=>{
    if(!user) return;
    if(liveCompState?.round===0||!liveCompState){
      // Competition was reset — clear local history
      setCompH([]);
    } else {
      // Reload my submissions to stay in sync
      loadMyCompSubmissions(user.uid).then(subs=>{
        setCompH(subs.map(s=>({_id:s._id,rd:s.round,role:s.playerRole,sn:s.strategyName,
          present:s.presentDisutility,avg:s.avgDisutility,std:s.stdDisutility,
          avgExec:s.avgExec,reqVol:s.reqVol,ts:"loaded",
          pl:`R${s.round} P${s.playerRole}`})));
      }).catch(()=>{});
    }
  },[liveCompState?.round, liveCompState?.status]);

  // Persist helpers
  const persistStrategy=async(s)=>{const id=await dbSaveStrategy(user.uid,s);return id};
  const persistProblemSet=async(ps)=>{const id=await dbSaveProblemSet(user.uid,ps);return id};

  const ENC_CR="6f421a41501b0202181b48471603091f165b48110e091605181b5c5f16030c1f164c48110e091604181b485a1603081f164b59110e09141144541a0905441448164b5c110e081411444d1a0906151a51441b02031a0f141150551a090509141141491a0904170f1f164951110e09141146581a0904151a43591b020249154311465d1a0905151a43401b0200181b5a431603081d02151a57581b020104151a46441b02031a0e141144501a0904151a41551b0203181b485e1603094e18421a41501b0202181b484716030c1f165b48110e091605181b5c5f16030b03181b4d431603081d03151a435d1b0203181b4a521603081f164955110e08451f4f1b4a571603091f16494c110e0c141156491a0904170e1f165d54110e0d081f164c48110e091604181b485a1603081f164b59110e09141144541a0905441448164b5c110e0b1411444d1a0905151a51441b02031a0e141150551a090509141141491a0904170c06181b485a1603081f164b59110e0d081f164955110e08451f4f1b4a5716030a1f16494c110e0b141156491a0904170f1f165d54110e08081f164c48110e09160701151a435d1b02031a0a141146581a090009141144541a0905441448164b5c110e0b1411444d1a0907151a51441b02031a0e141150551a090509141141491a0904170c06181b485a1603081d010c141146581a090009141144541a0905441448164b5c110e0b1411444d1a0900151a51441b02031a0e141150551a090509141141491a0904170c06181b485a1603081d03151a41551b020704151a43591b020249154311465d1a0906151a43401b0206181b5a431603081d03151a57581b020204151a46441b02031a0d0d1f164951110e08141146581a090009141144541a0905441448164b5c110e0a1411444d1a0905151a51441b02031a08141150551a090509141141491a0904151a435d1b02031a0e141146581a09060c141144541a0906441448164b5c110e0a1411444d1a0906151a51441b02031a0a141150551a090509141141491a0904151a435d1b02031a0e141146581a09060c141144541a0906441448164b5c110e0a1411444d1a0907151a51441b02031a0f141150551a090509141141491a0904151a435d1b02031a0e141146581a09060c141144541a0906441448164b5c110e0a1411444d1a0900151a51441b02031a01141150551a090509141141491a0904151a435d1b02031a0e141146581a09060c141144541a0906441448164b5c110e0a1411444d1a0901151a51441b0202181b5c5f16030903181b4d431603081f164951110e091604181b4a5216030a06181b485e16030a4e18421a41501b0207181b48471603091f165b48110e091607181b5c5f16030a03181b4d431603081d03151a435d1b0202181b4a521603090304151a43591b020049154311465d1a0900151a43401b0201181b5a431603091f165d54110e0d081f164c48110e09160201151a435d1b02031a0c0d1f164b59110e08081f164955110e0d451f4f1b4a5716030c1f16494c110e0a141156491a0904170c1f165d54110e0a0c1f164c48110e09160201151a435d1b02031a0a141146581a090d09141144541a0906441448164b5c110e0d1411444d1a0900151a51441b02031a01141150551a09060d141141491a0904151a435d1b02031a0d0d1f164b59110e0d081f164955110e0d451f4f1b4a5716030c1f16494c110e0c141156491a0904170e1f165d54110e0d141141491a0904170006181b485a1603081d0c0c141146581a09030c141144541a0905441448164b5c110e0c1411444d1a0905151a51441b02031a0a141150551a09060d141141491a0904170b1f164951110e09160701151a41551b020a04151a43591b020249154311465d1a0901151a43401b0201181b5a431603081d07151a57581b020100151a46441b02031a0a141144501a0904170c06181b4a5216030103181b485e16030a4e18421a41501b0206181b484716030b1f165b48110e091600181b5c5f16030a07181b4d431603081d07151a435d1b02031a0d0d1f164b59110e00081f164955110e0a451f4f1b4a5716030d1f16494c110e0d141156491a0904170b1f165d54110e0b0c1f164c48110e091600181b485a1603081d000c141146581a090d09141144541a0900441448164b5c110e0c1411444d1a0901151a51441b02031a0a141150551a09060d141141491a0904170b1f164951110e09160701151a41551b020a04151a43591b020749154311465d1a0902151a43401b0202181b5a431603081d02151a57581b020704151a46441b0203181b485a1603081f164b59110e0e0d1f164955110e08451f4f1b4a5716030e1f16494c110e0b141156491a090417091f165d54110e0d141141491a0904170b1f164951110e09160601151a41551b020704151a43591b020249154311465d1a0902151a43401b0200181b5a431603081d00151a57581b020204151a46441b02031a0c0d1f164951110e08141146581a090d09141144541a0907441448164b5c110e0f1411444d1a0900151a51441b02031a0a141150551a090709141141491a0904170f1f164951110e09160201151a41551b020204151a43591b020249154311465d1a0902151a43401b0206181b5a431603081d07151a57581b020704151a46441b0202181b485a1603081d010c141146581a090509081f164955110e0a451f4f1b4a5716030f1f16494c110e08141156491a0904170d1f165d54110e0d141141491a0904170d06181b485a1603091f164b59110e09141144541a0907441448164b5c110e0e1411444d1a0906151a51441b02031a0c141150551a090509141141491a0904170d06181b485a1603091f164b59110e0b0d1f164955110e0a451f4f1b4a5716030f1f16494c110e0a141156491a0904170d1f165d54110e0b081f164c48110e09160601151a435d1b0202181b4a5216030e03181b485e16030b4e18421a41501b0204181b484716030c1f165b48110e091606181b5c5f16030b03181b4d431603081d010c141144501a0905151a41551b020401151a43591b020049154311465d1a0903151a43401b0206181b5a431603081d01151a57581b020704151a46441b02031a0c0d1f164951110e08141146581a090509081f164955110e0a451f4f1b4a571603001f16494c110e08141156491a090417001f165d54110e0b081f164c48110e09141144501a0904170b1f164b59110e0b0d1f164955110e0a451f4f1b4a571603001f16494c110e0b141156491a090417091f165d54110e0d081f164c48110e09160601151a435d1b0203181b4a5216030e03181b485e16030c4e18421a41501b020b181b484716030b1f165b48110e091607181b5c5f16030907181b4d431603081d0c0c141144501a0904170006181b4a521603090304151a43591b020749154311465d1a090c151a43401b0207181b5a431603081d01151a57581b020204151a46441b0203181b485a1603081d03151a41551b020401151a43591b020249154311465d1a090c151a43401b0206181b5a431603081d01151a57581b020200151a46441b02031a0e141144501a0904170f1f164b59110e09141144541a0906441448164b5c110e001411444d1a0905151a51441b02031a0f141150551a09050d141141491a0904151a435d1b0203181b4a5216030903181b485e1603094e18421a41501b020a181b484716030a1f165b48110e091605181b5c5f16030907181b4d431603081f164951110e091600181b4a5216030903181b485e1603094e18421a41501b020a181b484716030b1f165b48110e091605181b5c5f16030907181b4d431603081f164951110e09160601151a41551b020204151a43591b020249154311465d1a090d151a43401b0207181b5a431603081d02151a57581b020200151a46441b0203181b485a1603081d03151a41551b020204151a43591b020249154311465d1a090d151a43401b0206181b5a431603081d02151a57581b020200151a46441b0203181b485a1603091f164b59110e08081f164955110e08451f4f1b4a5716030903181b48471603091f165b48110e091602181b5c5f16030907181b4d431603081d03151a435d1b0203181b4a5216030c03181b485e1603094e18421a41501b020204151a43401b0201181b5a431603081d07151a57581b020200151a46441b02031a0e141144501a0904151a41551b020704151a43591b020249154311465d1a0905091411444d1a0907151a51441b02031a0f141150551a09050d141141491a0904170f1f164951110e09141146581a090009141144541a0905441448164b5c110e08081f16494c110e0d141156491a090417001f165d54110e080c1f164c48110e091604181b485a1603081f164b59110e0d081f164955110e08451f4f1b4a5716030903181b484716030d1f165b48110e08141150551a09050d141141491a0904170f1f164951110e09141146581a090009141144541a09054465";

  const unlockComp=(pin)=>{
    try{
      const hex=ENC_CR;
      let str="";
      for(let i=0;i<hex.length;i+=2){str+=String.fromCharCode(parseInt(hex.substr(i,2),16)^pin.charCodeAt((i/2)%pin.length))}
      const data=JSON.parse(str);
      if(Array.isArray(data)&&data.length===50&&data[0].rd===1){setCompData(data);setCompUnlocked(true);setCompPinErr(false)}
      else{setCompPinErr(true)}
    }catch(e){setCompPinErr(true)}
  };

  const compProb=useMemo(()=>{
    if(!compData) return null;
    const rd=liveCompState?.round||0;
    const role=profile?.playerRole||0;
    if(!rd||!role) return null;
    const c=compData.find(x=>x.rd===rd&&x.pt===role);
    return c?{requestedBuyPct:c.bp,deadline:c.dl,underfillPenalty:c.up,pmInfo:c.pi,riskAversion:c.ra,perfMetric:c.pm}:null;
  },[compData,liveCompState,profile]);

  const uS=(k,v)=>setES(p=>({...p,[k]:v}));
  const pv=s=>s.split(",").map(x=>x.trim()).filter(Boolean).map(Number).filter(n=>!isNaN(n));

  const savS=async()=>{if(!eS?.name?.trim())return;
    const id=eS._id||Date.now().toString();const s={...eS,_id:id};
    setStrats(p=>{const i=p.findIndex(x=>x._id===s._id);if(i>=0){const n=[...p];n[i]=s;return n}return[...p,s]});
    await dbSaveStrategy(user.uid,s).catch(()=>{});
    setPg("strats")};

  const genPS=()=>{if(!psB.name.trim())return;const av=psV.filter(v=>pv(v.v).length>0);
    const base={requestedBuyPct:psB.requestedBuyPct,deadline:psB.deadline,underfillPenalty:psB.underfillPenalty,pmInfo:psB.pmInfo,riskAversion:psB.riskAversion,perfMetric:psB.perfMetric};
    const axes=av.map(v=>({k:v.p,vals:pv(v.v)}));let combos=[{}];
    for(const a of axes){const n=[];for(const c of combos)for(const v of a.vals)n.push({...c,[a.k]:v});combos=n}
    const probs=combos.map(c=>{const p={...base,...c};p.label=axes.map(a=>PP.find(pp=>pp.k===a.k)?.s+"="+fmtP(a.k,c[a.k])).join(", ");return p});
    const ps={_id:Date.now().toString(),name:psB.name,vd:axes.map(a=>PP.find(pp=>pp.k===a.k)?.s).join(" × "),probs,cnt:probs.length};
    setPSets(p=>[...p,ps]);dbSaveProblemSet(user.uid,ps).catch(()=>{});setPsB(p=>({...p,name:""}))};

  const totPrev=useMemo(()=>{const a=psV.filter(v=>pv(v.v).length>0);return a.reduce((t,v)=>t*pv(v.v).length,a.length>0?1:0)},[psV]);

  const runBatch=()=>{if(simS.length===0||simP<0)return;setSimR(true);
    setTimeout(()=>{const ps=pSets[simP],sts=simS.map(i=>strats[i]),bid=Date.now(),nr=[];
      for(const st of sts)for(const pr of ps.probs){const r=sim(st,pr);nr.push({_id:`${bid}-${st._id}-${pr.label}`,bid,bn:ps.name,sn:st.name,pl:pr.label,prob:pr,...r,ts:new Date().toLocaleTimeString()})}
      setAllR(p=>[...nr,...p]);dbSaveResults(user.uid,nr).catch(()=>{});setSimR(false);setPg("results")},50)};

  const mats=useMemo(()=>{const m={};for(const r of allR){if(!m[r.bid])m[r.bid]={bid:r.bid,bn:r.bn,ss:[],ps:[],d:{}};const b=m[r.bid];
    if(!b.ss.includes(r.sn))b.ss.push(r.sn);if(!b.ps.includes(r.pl))b.ps.push(r.pl);b.d[`${r.sn}||${r.pl}`]=r}return Object.values(m)},[allR]);

  const filtR=useMemo(()=>{let r=[...allR];if(rFS!=="all")r=r.filter(x=>x.sn===rFS);
    if(rFP!=="all"&&rFV!=="all")r=r.filter(x=>String(x.prob[rFP])===rFV);
    r.sort((a,b)=>rAsc?a[rSort]-b[rSort]:b[rSort]-a[rSort]);return r},[allR,rFS,rFP,rFV,rSort,rAsc]);

  const uStrats=useMemo(()=>[...new Set(allR.map(r=>r.sn))],[allR]);

  const expAll=()=>{copyCSV(allR.map(r=>({Strategy:r.sn,"Problem Set":r.bn,Problem:r.pl,"Buy%":r.prob.requestedBuyPct,Deadline:r.prob.deadline,Penalty:r.prob.underfillPenalty,"PM Info":r.prob.pmInfo,"Risk Av.":r.prob.riskAversion,Metric:PMT.find(m=>m.v===r.prob.perfMetric)?.l,"Req Vol":r.reqVol,"MO Lots":r.avgMB.toFixed(1),"LO Lots":r.avgLB.toFixed(1),Executed:r.avgExec.toFixed(1),Underfill:r.avgUnder.toFixed(1),"Avg Disutil":r.avg.toFixed(4),"Std Dev":r.std.toFixed(4),"Present Disutil":r.present.toFixed(4)})),"all_results.csv")};

  const expMat=(br)=>{const rows=br.ss.map(sn=>{const row={Strategy:sn};br.ps.forEach(pl=>{const r=br.d[`${sn}||${pl}`];row[pl]=r?r.present.toFixed(2):""});return row});
    const oRow={Strategy:"OPTIMAL"};br.ps.forEach(pl=>{let b="",bv=1e9;br.ss.forEach(s=>{const r=br.d[`${s}||${pl}`];if(r&&r.present<bv){bv=r.present;b=s}});oRow[pl]=b});rows.push(oRow);
    copyCSV(rows,"results_matrix.csv")};

  // Synced competition timer from admin
  const[compT,setCompT]=useState(0);
  const compRoundOpen=liveCompState?.status==="open"&&liveCompState?.openedAt;
  const compTimedOut=compRoundOpen&&compT<=0;

  useEffect(()=>{
    if(!compRoundOpen){setCompT(0);return}
    const dur=liveCompState.duration||180;
    const tick=()=>{
      const elapsed=Math.floor((Date.now()-liveCompState.openedAt)/1000);
      setCompT(Math.max(0,dur-elapsed));
    };
    tick();
    const id=setInterval(tick,1000);
    return ()=>clearInterval(id);
  },[liveCompState?.openedAt,liveCompState?.status]);

  const submitComp=()=>{if(compSel<0||!compProb||compTimedOut)return;const s=strats[compSel],r=sim(s,compProb);
    const rd=liveCompState?.round||0;
    const role=profile?.playerRole||0;
    const pl=`Buy${(compProb.requestedBuyPct*100).toFixed(0)}% DL${compProb.deadline} Pen${compProb.underfillPenalty} Info${compProb.pmInfo} Risk${compProb.riskAversion} ${PMT.find(m=>m.v===compProb.perfMetric)?.l}`;
    const entry={rd,role,sn:s.name,prob:compProb,pl,...r};
    setCompH(p=>[...p,{_id:Date.now(),...entry,ts:new Date().toLocaleTimeString()}]);
    submitCompEntry(user.uid,{
      round:rd,playerRole:role,strategyName:s.name,
      presentDisutility:r.present,avgDisutility:r.avg,stdDisutility:r.std,
      avgExec:r.avgExec,reqVol:r.reqVol,
      displayName:user.displayName,email:user.email,
      teamId:profile?.teamId||null,
    }).catch(()=>{});
    setCompSel(-1)};

  const nB=a=>({flex:1,padding:"9px 2px",border:"none",cursor:"pointer",fontSize:9.5,fontWeight:600,backgroundColor:a?"rgba(37,99,235,0.15)":"transparent",color:a?"#60a5fa":"#475569",letterSpacing:"0.03em",textTransform:"uppercase",borderTop:a?"2px solid #2563eb":"2px solid transparent"});
  const wp={minHeight:"100vh",background:"linear-gradient(145deg,#0c1220 0%,#162032 40%,#1a2842 100%)",fontFamily:"system-ui,sans-serif",color:"#e2e8f0",display:"flex",flexDirection:"column"};

  return <div style={wp}>
    <div style={{padding:"10px 16px",borderBottom:"1px solid rgba(255,255,255,0.06)",background:"rgba(0,0,0,0.25)",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
      <div style={{display:"flex",alignItems:"center",gap:8}}>
        <div style={{width:26,height:26,borderRadius:6,background:"linear-gradient(135deg,#2563eb,#7c3aed)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,fontWeight:700}}>λ</div>
        <div><div style={{fontSize:13,fontWeight:700}}>Algorithmic Trader Simulation</div><div style={{fontSize:9,color:"#64748b"}}>FINA 4983 · Market Microstructure</div></div>
      </div>
      <div style={{display:"flex",alignItems:"center",gap:8}}>
        <span style={{fontSize:10,color:"#64748b"}}>{user?.displayName||user?.email}</span>
        {profile?.isInstructor&&<span style={{fontSize:9,padding:"2px 6px",backgroundColor:"rgba(37,99,235,0.2)",borderRadius:4,color:"#60a5fa"}}>Instructor</span>}
        <button onClick={logout} style={{fontSize:10,color:"#64748b",background:"none",border:"none",cursor:"pointer",textDecoration:"underline"}}>Sign out</button>
      </div>
    </div>

    <div style={{flex:1,overflowY:"auto",paddingBottom:62}}>

      {/* STRATEGIES LIST */}
      {pg==="strats"&&<div style={{padding:"12px 16px"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
          <span style={{fontSize:14,fontWeight:700}}>Strategies ({strats.length})</span>
          <button onClick={()=>{setES({...DS,name:"New Strategy"});setSTab("p");setPg("edit")}} style={sP}>+ New</button></div>
        {strats.length===0&&<div style={{padding:24,textAlign:"center",color:"#475569",fontSize:12}}>No strategies yet.</div>}
        {strats.map(s=><div key={s._id} style={{padding:"8px 10px",marginBottom:5,borderRadius:7,backgroundColor:cBg,border:cBd,display:"flex",alignItems:"center"}}>
          <div onClick={()=>{setES({...s});setSTab("p");setPg("edit")}} style={{cursor:"pointer",flex:1}}>
            <div style={{fontSize:12,fontWeight:600}}>{s.name}</div>
            <div style={{fontSize:10,color:"#64748b",marginTop:1}}>{genD(s)}</div></div>
          <button onClick={e=>{e.stopPropagation();setES({...s,_id:null,name:s.name+" (copy)"});setSTab("p");setPg("edit")}} title="Duplicate" style={{background:"none",border:"none",color:"#64748b",cursor:"pointer",fontSize:12,padding:"2px 4px"}}>⧉</button>
          <button onClick={e=>{e.stopPropagation();setStrats(p=>p.filter(x=>x._id!==s._id));dbDeleteStrategy(user.uid,s._id).catch(()=>{})}} title="Delete" style={{background:"none",border:"none",color:"#64748b",cursor:"pointer",fontSize:14,padding:"2px 6px"}}>×</button>
        </div>)}
      </div>}

      {/* EDIT STRATEGY */}
      {pg==="edit"&&eS&&<div style={{padding:"10px 16px"}}>
        <input value={eS.name} onChange={e=>uS("name",e.target.value)} placeholder="Strategy name..." style={sI}/>
        <div style={{display:"flex",marginTop:8}}>
          {[{id:"p",l:"Parameters"},{id:"pr",l:"Price"},{id:"c",l:"Cancel"}].map((t,i)=>
            <button key={t.id} onClick={()=>setSTab(t.id)} style={{flex:1,padding:"7px",border:"1px solid rgba(255,255,255,0.1)",borderBottom:sTab===t.id?"2px solid #2563eb":"1px solid rgba(255,255,255,0.1)",backgroundColor:sTab===t.id?"rgba(37,99,235,0.1)":"transparent",color:sTab===t.id?"#60a5fa":"#64748b",fontSize:11,fontWeight:600,cursor:"pointer",borderRadius:i===0?"7px 0 0 0":i===2?"0 7px 0 0":"0"}}>{t.l}</button>)}
        </div>
        <div style={{backgroundColor:"rgba(255,255,255,0.97)",borderRadius:"0 0 8px 8px",padding:"12px 10px",color:"#1a2a3a",maxHeight:280,overflowY:"auto"}}>
          {sTab==="p"&&<>
            <div style={{marginBottom:12}}><span style={{fontSize:12,fontWeight:600,color:"#1a2a3a",display:"block",marginBottom:2}}>Base Weight</span>
              <select value={eS.baseWeight} onChange={e=>uS("baseWeight",parseFloat(e.target.value))} style={sL}>{BWO.map(o=><option key={o.v} value={o.v}>{o.l}</option>)}</select></div>
            <Sl label="Limit Buy %" value={eS.limitBuyPct} onChange={v=>uS("limitBuyPct",v)} min={0} max={100} step={1} unit="%"/>
            <Sl label="LB Bump" value={eS.limitBuyBump} onChange={v=>uS("limitBuyBump",v)} min={1} max={3} step={0.1} unit="x"/>
            <Sl label="Time Tilt" value={eS.timeTilt} onChange={v=>uS("timeTilt",v)} min={-50} max={50} step={1} unit="%"/>
            <Sl label="AIM/PIM" value={eS.aimPim} onChange={v=>uS("aimPim",v)} min={-50} max={50} step={1} unit="%"/>
            <Sl label="Liquidity" value={eS.liquidity} onChange={v=>uS("liquidity",v)} min={-50} max={50} step={1} unit="%"/>
            {[["No Overfill","noOverfill"],["No Underfill","noUnderfill"]].map(([l,k])=>
              <div key={k} style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
                <span style={{fontSize:12,fontWeight:600,color:"#1a2a3a"}}>{l}</span>
                <button onClick={()=>uS(k,eS[k]===1?0:1)} style={{width:40,height:20,borderRadius:10,border:"none",cursor:"pointer",position:"relative",backgroundColor:eS[k]===1?"#2563eb":"#d1d5db"}}>
                  <div style={{width:14,height:14,borderRadius:7,backgroundColor:"#fff",position:"absolute",top:3,left:eS[k]===1?22:4,transition:"left 0.2s",boxShadow:"0 1px 2px rgba(0,0,0,0.2)"}}/></button></div>)}</>}
          {sTab==="pr"&&<>
            <div style={{marginBottom:12}}><span style={{fontSize:12,fontWeight:600,display:"block",marginBottom:2}}>Price Rule</span>
              <select value={eS.priceRule} onChange={e=>uS("priceRule",e.target.value)} style={sL}>{PRL.map(o=><option key={o.v} value={o.v}>{o.l}</option>)}</select></div>
            {eS.priceRule!=="bo"&&<Sl label="Offset" value={eS.priceOffset} onChange={v=>uS("priceOffset",v)} min={0} max={0.25} step={0.01} sv={`$${eS.priceOffset.toFixed(2)}`}/>}
            <div style={{padding:8,backgroundColor:"#eff6ff",borderRadius:6,fontSize:12,color:"#1e3a5f",fontFamily:"monospace"}}>
              Price = {eS.priceRule==="bo"?"Bid":eS.priceRule==="bp"?`Bid+$${eS.priceOffset.toFixed(2)}`:eS.priceRule==="mp"?`Mid+$${eS.priceOffset.toFixed(2)}`:eS.priceRule==="mm"?`Mid−$${eS.priceOffset.toFixed(2)}`:`Ask−$${eS.priceOffset.toFixed(2)}`}</div></>}
          {sTab==="c"&&<>
            <div style={{marginBottom:12}}><span style={{fontSize:12,fontWeight:600,display:"block",marginBottom:2}}>Cancel Rule</span>
              <select value={eS.cancelRule} onChange={e=>uS("cancelRule",e.target.value)} style={sL}>{CRL.map(o=><option key={o.v} value={o.v}>{o.l}</option>)}</select></div>
            {(eS.cancelRule==="nr"||eS.cancelRule==="dr")&&<Sl label="Rounds" value={eS.cancelRounds} onChange={v=>uS("cancelRounds",v)} min={1} max={10} step={1}/>}
            {eS.cancelRule==="dr"&&<Sl label="Drift $" value={eS.driftThreshold||0.10} onChange={v=>uS("driftThreshold",v)} min={0.01} max={0.50} step={0.01} sv={`$${(eS.driftThreshold||0.10).toFixed(2)}`}/>}</>}
        </div>
        <div style={{marginTop:6,padding:"6px 8px",backgroundColor:cBg,borderRadius:6,border:cBd,fontSize:10,color:"#94a3b8"}}>{genD(eS)}</div>
        <div style={{display:"flex",gap:6,marginTop:8}}>
          <button onClick={savS} style={{...sP,flex:1}}>Save</button>
          <button onClick={()=>setSPre(!sPre)} style={{...sS,flex:1}}>{sPre?"Hide":"Load"} Preloaded</button>
          <button onClick={()=>setPg("strats")} style={sS}>Back</button></div>
        {sPre&&<div style={{marginTop:6,backgroundColor:"rgba(0,0,0,0.3)",borderRadius:7,border:cBd,maxHeight:160,overflowY:"auto"}}>
          {PRE.map(p=><button key={p.id} onClick={()=>{setES({...DS,...unpackPre(p),_id:null,name:p.n});setSPre(false)}} style={{display:"block",width:"100%",padding:"6px 10px",border:"none",cursor:"pointer",backgroundColor:"transparent",color:"#cbd5e1",fontSize:11,textAlign:"left",borderBottom:"1px solid rgba(255,255,255,0.04)"}}
            onMouseOver={e=>e.currentTarget.style.backgroundColor="rgba(37,99,235,0.12)"} onMouseOut={e=>e.currentTarget.style.backgroundColor="transparent"}>
            <span style={{color:"#60a5fa",fontFamily:"monospace",marginRight:6,fontSize:10}}>#{p.id}</span>{p.n}</button>)}</div>}
      </div>}

      {/* PROBLEM SETS */}
      {pg==="probs"&&<div style={{padding:"12px 16px"}}>
        <div style={{fontSize:14,fontWeight:700,marginBottom:10}}>Problem Sets</div>
        {/* Quick templates */}
        <div style={{marginBottom:10}}>
          <div style={{fontSize:10,fontWeight:600,color:"#94a3b8",marginBottom:4}}>Quick Templates</div>
          <div style={{display:"flex",flexWrap:"wrap",gap:4}}>
            {[
              {n:"Deadline Sweep",v:[{p:"deadline",v:"4, 10, 20, 30, 40"}]},
              {n:"Risk Aversion Sweep",v:[{p:"riskAversion",v:"0, 25, 50, 75, 100"}]},
              {n:"Deadline × Risk",v:[{p:"deadline",v:"6, 20, 40"},{p:"riskAversion",v:"0, 50, 100"}]},
              {n:"Buy% × Deadline",v:[{p:"requestedBuyPct",v:"0.1, 0.3, 0.6, 1"},{p:"deadline",v:"6, 20, 40"}]},
              {n:"Penalty × Info",v:[{p:"underfillPenalty",v:"0, 0.3, 0.7, 1"},{p:"pmInfo",v:"0, 0.5, 1"}]},
              {n:"All Metrics",v:[{p:"perfMetric",v:"1, 2, 3, 4"}]},
              {n:"Full Sweep (3×3×3)",v:[{p:"deadline",v:"6, 20, 40"},{p:"underfillPenalty",v:"0, 0.5, 1"},{p:"riskAversion",v:"0, 50, 100"}]},
            ].map(t=><button key={t.n} onClick={()=>{setPsB(p=>({...p,name:t.n}));setPsV(t.v)}} style={{padding:"4px 10px",borderRadius:5,fontSize:10,cursor:"pointer",border:"1px solid rgba(255,255,255,0.1)",backgroundColor:"rgba(255,255,255,0.03)",color:"#94a3b8"}}>{t.n}</button>)}
          </div>
        </div>
        <div style={{backgroundColor:"rgba(255,255,255,0.97)",borderRadius:8,padding:"12px 10px",color:"#1a2a3a",marginBottom:12}}>
          <div style={{fontSize:11,fontWeight:700,color:"#1e40af",marginBottom:8}}>Generate Problem Set</div>
          <div style={{marginBottom:6}}><label style={{fontSize:10,fontWeight:600,display:"block",marginBottom:2}}>Set Name</label>
            <input value={psB.name} onChange={e=>setPsB(p=>({...p,name:e.target.value}))} placeholder="e.g. Deadline × Risk Aversion" style={sL}/></div>
          <div style={{fontSize:10,fontWeight:600,color:"#475569",marginBottom:4}}>Base Values</div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:4,marginBottom:8}}>
            {PP.map(pp=><div key={pp.k}><label style={{fontSize:9.5,color:"#6b7b8d"}}>{pp.l}</label>
              {pp.k==="perfMetric"?<select value={psB[pp.k]} onChange={e=>setPsB(p=>({...p,[pp.k]:parseFloat(e.target.value)}))} style={{...sL,padding:"4px 6px",fontSize:11}}>
                {PMT.map(m=><option key={m.v} value={m.v}>{m.l}</option>)}</select>:
                <input type="number" value={psB[pp.k]} onChange={e=>setPsB(p=>({...p,[pp.k]:parseFloat(e.target.value)||0}))} style={{...sL,padding:"4px 6px",fontSize:11}}/>}</div>)}</div>
          <div style={{fontSize:10,fontWeight:600,color:"#475569",marginBottom:4}}>Vary Parameters ({psV.length}/6)</div>
          {psV.map((v,i)=><div key={i} style={{display:"flex",gap:4,marginBottom:4,alignItems:"center"}}>
            <select value={v.p} onChange={e=>setPsV(p=>p.map((r,j)=>j===i?{...r,p:e.target.value}:r))} style={{...sL,width:130,flex:"0 0 auto",padding:"4px 6px",fontSize:11}}>
              {PP.map(pp=><option key={pp.k} value={pp.k}>{pp.l}</option>)}</select>
            <input value={v.v} onChange={e=>setPsV(p=>p.map((r,j)=>j===i?{...r,v:e.target.value}:r))} placeholder="comma-separated" style={{...sL,flex:1,padding:"4px 6px",fontSize:11}}/>
            <button onClick={()=>setPsV(p=>p.filter((_,j)=>j!==i))} style={{background:"none",border:"none",color:"#dc2626",cursor:"pointer",fontSize:14,padding:"0 3px"}}>×</button></div>)}
          {psV.length<6&&<button onClick={()=>setPsV(p=>[...p,{p:PP.find(pp=>!p.some(v=>v.p===pp.k))?.k||PP[0].k,v:""}])} style={{fontSize:10,color:"#2563eb",background:"none",border:"none",cursor:"pointer",padding:0,marginBottom:6}}>+ Add parameter</button>}
          <div style={{fontSize:10,color:"#64748b",marginBottom:6,padding:"4px 6px",backgroundColor:"#f1f5f9",borderRadius:4}}>
            {totPrev>0?<>Generates <strong>{totPrev} problems</strong></>:<>Add values to vary</>}</div>
          <button onClick={genPS} disabled={!psB.name.trim()||totPrev===0} style={{...sP,width:"100%",opacity:psB.name.trim()&&totPrev>0?1:0.4}}>Generate</button></div>
        {pSets.map(ps=><div key={ps._id} style={{padding:"8px 10px",marginBottom:5,borderRadius:7,backgroundColor:cBg,border:cBd}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <div><div style={{fontSize:12,fontWeight:600}}>{ps.name}</div>
              <div style={{fontSize:10,color:"#64748b"}}>{ps.cnt} problems · {ps.vd}</div></div>
            <button onClick={()=>{setPSets(p=>p.filter(x=>x._id!==ps._id));dbDeleteProblemSet(user.uid,ps._id).catch(()=>{})}} style={{background:"none",border:"none",color:"#64748b",cursor:"pointer",fontSize:14}}>×</button></div>
          <div style={{display:"flex",flexWrap:"wrap",gap:2,marginTop:4}}>
            {ps.probs.slice(0,18).map((p,j)=><span key={j} style={{fontSize:8,padding:"1px 4px",backgroundColor:"rgba(37,99,235,0.12)",borderRadius:2,color:"#94a3b8"}}>{p.label}</span>)}
            {ps.probs.length>18&&<span style={{fontSize:8,color:"#475569"}}>+{ps.probs.length-18}</span>}</div></div>)}
      </div>}

      {/* SIMULATE */}
      {pg==="sim"&&<div style={{padding:"12px 16px"}}>
        <div style={{fontSize:14,fontWeight:700,marginBottom:10}}>Batch Simulation</div>
        {strats.length===0||pSets.length===0?<div style={{padding:24,textAlign:"center",color:"#475569",fontSize:12}}>Create strategies and a problem set first.</div>:<>
          <div style={{fontSize:11,fontWeight:600,color:"#94a3b8",marginBottom:4}}>Strategies</div>
          <div style={{display:"flex",flexWrap:"wrap",gap:4,marginBottom:2}}>
            {strats.map((s,i)=><button key={s._id} onClick={()=>setSimS(p=>p.includes(i)?p.filter(x=>x!==i):[...p,i])} style={{padding:"5px 10px",borderRadius:5,fontSize:10.5,fontWeight:600,cursor:"pointer",border:simS.includes(i)?"1px solid #2563eb":"1px solid rgba(255,255,255,0.1)",backgroundColor:simS.includes(i)?"rgba(37,99,235,0.2)":"rgba(255,255,255,0.03)",color:simS.includes(i)?"#60a5fa":"#94a3b8"}}>{s.name}</button>)}</div>
          <button onClick={()=>setSimS(simS.length===strats.length?[]:strats.map((_,i)=>i))} style={{fontSize:9,color:"#60a5fa",background:"none",border:"none",cursor:"pointer",marginBottom:10,padding:0}}>{simS.length===strats.length?"Deselect":"Select"} all</button>
          <div style={{fontSize:11,fontWeight:600,color:"#94a3b8",marginBottom:4}}>Problem Set</div>
          {pSets.map((ps,i)=><button key={ps._id} onClick={()=>setSimP(i)} style={{display:"block",width:"100%",padding:"7px 10px",borderRadius:5,fontSize:11,textAlign:"left",cursor:"pointer",border:simP===i?"1px solid #2563eb":"1px solid rgba(255,255,255,0.1)",backgroundColor:simP===i?"rgba(37,99,235,0.15)":"rgba(255,255,255,0.03)",color:simP===i?"#60a5fa":"#94a3b8",marginBottom:3}}>
            <span style={{fontWeight:600}}>{ps.name}</span><span style={{marginLeft:6,fontSize:10,color:"#475569"}}>{ps.cnt} problems</span></button>)}
          {simS.length>0&&simP>=0&&<div style={{padding:"8px 10px",backgroundColor:cBg,borderRadius:7,border:cBd,margin:"10px 0",fontSize:11,color:"#94a3b8"}}>
            <strong style={{color:"#e2e8f0"}}>{simS.length}</strong> × <strong style={{color:"#e2e8f0"}}>{pSets[simP].cnt}</strong> × 100 iters = <strong style={{color:"#f59e0b"}}>{(simS.length*pSets[simP].cnt*100).toLocaleString()}</strong> runs</div>}
          <button onClick={runBatch} disabled={simR||simS.length===0||simP<0} style={{...sP,width:"100%",marginTop:4,opacity:(simR||simS.length===0||simP<0)?0.4:1}}>{simR?"Running...":"▶ Run Batch"}</button></>}
      </div>}

      {/* RESULTS */}
      {pg==="results"&&<div style={{padding:"12px 16px"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}>
          <span style={{fontSize:14,fontWeight:700}}>Results ({allR.length})</span>
          <div style={{display:"flex",gap:4}}>
            {allR.length>0&&<button onClick={expAll} style={{...sS,padding:"5px 10px",fontSize:10}}>Export CSV</button>}
            {allR.length>0&&<button onClick={()=>{setAllR([]);dbClearResults(user.uid).catch(()=>{})}} style={{...sS,padding:"5px 10px",fontSize:10}}>Clear</button>}</div></div>
        {allR.length===0?<div style={{padding:24,textAlign:"center",color:"#475569",fontSize:12}}>No results yet.</div>:<>
          <div style={{display:"flex",gap:0,marginBottom:10}}>
            {[{id:"matrix",l:"Matrix"},{id:"table",l:"Table"},{id:"compare",l:"Compare"}].map((v,i)=>
              <button key={v.id} onClick={()=>setRView(v.id)} style={{flex:1,padding:"6px",fontSize:10.5,fontWeight:600,cursor:"pointer",border:"1px solid rgba(255,255,255,0.1)",backgroundColor:rView===v.id?"rgba(37,99,235,0.15)":"transparent",color:rView===v.id?"#60a5fa":"#64748b",borderRadius:i===0?"5px 0 0 5px":i===2?"0 5px 5px 0":"0"}}>{v.l}</button>)}</div>

          {rView==="matrix"&&mats.map(br=><div key={br.bid} style={{marginBottom:14}}>
            <div style={{padding:"7px 10px",backgroundColor:cBg,borderRadius:"7px 7px 0 0",border:cBd,borderBottom:"none",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div><div style={{fontSize:12,fontWeight:600}}>{br.bn}</div>
                <div style={{fontSize:10,color:"#64748b"}}>{br.ss.length} × {br.ps.length}</div></div>
              <button onClick={()=>expMat(br)} style={{...sS,padding:"3px 8px",fontSize:9}}>Export</button></div>
            <div style={{overflowX:"auto",border:cBd,borderRadius:"0 0 7px 7px"}}>
              <table style={{borderCollapse:"collapse",width:"100%",fontSize:10,fontFamily:"monospace"}}>
                <thead><tr style={{backgroundColor:"rgba(255,255,255,0.06)"}}>
                  <th style={{padding:"5px 6px",textAlign:"left",color:"#64748b",fontWeight:600,fontSize:9,position:"sticky",left:0,backgroundColor:"#1a2842",zIndex:1,minWidth:80}}>Strategy</th>
                  {br.ps.map((l,j)=><th key={j} style={{padding:"5px 4px",textAlign:"center",color:"#64748b",fontWeight:500,fontSize:8,whiteSpace:"nowrap",minWidth:48}}>{l}</th>)}</tr></thead>
                <tbody>
                  {br.ss.map((sn,si)=><tr key={si} style={{borderTop:"1px solid rgba(255,255,255,0.04)"}}>
                    <td style={{padding:"5px 6px",fontWeight:600,color:"#cbd5e1",fontSize:9.5,position:"sticky",left:0,backgroundColor:"#162032",zIndex:1,whiteSpace:"nowrap",fontFamily:"system-ui"}}>{sn}</td>
                    {br.ps.map((pl,pi)=>{const r=br.d[`${sn}||${pl}`];if(!r) return <td key={pi}/>;
                      const vals=br.ss.map(s=>br.d[`${s}||${pl}`]?.present).filter(v=>v!=null);
                      const mn=Math.min(...vals),mx=Math.max(...vals),rng=mx-mn||1;
                      const isO=r.present===mn;
                      const t=(r.present-mn)/rng; // 0=best, 1=worst
                      const bg=isO?"rgba(34,197,94,0.18)":t<0.33?"rgba(34,197,94,0.06)":t<0.66?"rgba(245,158,11,0.06)":"rgba(248,113,113,0.06)";
                      const cl=isO?"#4ade80":t<0.33?"#86efac":t<0.66?"#fcd34d":"#fca5a5";
                      return <td key={pi} onClick={()=>setSelR(selR===r._id?null:r._id)} style={{padding:"5px 3px",textAlign:"center",cursor:"pointer",backgroundColor:bg,color:cl,fontWeight:isO?700:400}}>{r.present.toFixed(1)}</td>})}</tr>)}
                  <tr style={{borderTop:"2px solid rgba(255,255,255,0.1)"}}>
                    <td style={{padding:"5px 6px",fontWeight:700,color:"#f59e0b",fontSize:9.5,position:"sticky",left:0,backgroundColor:"#162032",zIndex:1,fontFamily:"system-ui"}}>Optimal ★</td>
                    {br.ps.map((pl,pi)=>{let b="",bv=1e9;br.ss.forEach(s=>{const r=br.d[`${s}||${pl}`];if(r&&r.present<bv){bv=r.present;b=s}});
                      return <td key={pi} style={{padding:"5px 3px",textAlign:"center",color:"#f59e0b",fontSize:8,fontWeight:600}}>{b.length>10?b.slice(0,10)+"…":b}</td>})}</tr>
                </tbody></table></div>
            {selR&&allR.filter(x=>x._id===selR&&x.bid===br.bid).map(r=><div key={r._id} style={{margin:"6px 0",padding:"8px 10px",backgroundColor:"rgba(37,99,235,0.08)",borderRadius:7,border:"1px solid rgba(37,99,235,0.2)"}}>
              <div style={{fontSize:10,fontWeight:600,marginBottom:4}}>{r.sn} vs {r.pl}</div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:6,fontSize:10,fontFamily:"monospace"}}>
                <div><div style={{color:"#64748b",fontSize:8}}>Requested</div>{r.reqVol}</div>
                <div><div style={{color:"#64748b",fontSize:8}}>Executed</div><span style={{color:r.avgUnder>5?"#f87171":"#4ade80"}}>{r.avgExec.toFixed(0)}</span></div>
                <div><div style={{color:"#64748b",fontSize:8}}>MO/LO</div>{r.avgMB.toFixed(0)}/{r.avgLB.toFixed(0)}</div>
                <div><div style={{color:"#64748b",fontSize:8}}>Underfill</div><span style={{color:r.avgUnder>5?"#f87171":"#4ade80"}}>{r.avgUnder.toFixed(1)}</span></div>
                <div><div style={{color:"#64748b",fontSize:8}}>Avg Disutil</div>{r.avg.toFixed(2)}</div>
                <div><div style={{color:"#64748b",fontSize:8}}>Std Dev</div>{r.std.toFixed(2)}</div>
                <div><div style={{color:"#f59e0b",fontSize:8}}>Present</div><span style={{color:"#f59e0b",fontWeight:700}}>{r.present.toFixed(2)}</span></div></div></div>)}
          </div>)}

          {rView==="table"&&<>
            <div style={{display:"flex",gap:4,marginBottom:8,flexWrap:"wrap"}}>
              <select value={rFS} onChange={e=>setRFS(e.target.value)} style={sF}><option value="all">All strategies</option>{uStrats.map(s=><option key={s} value={s}>{s}</option>)}</select>
              <select value={rFP} onChange={e=>{setRFP(e.target.value);setRFV("all")}} style={sF}><option value="all">All params</option>{PP.map(pp=><option key={pp.k} value={pp.k}>{pp.l}</option>)}</select>
              {rFP!=="all"&&<select value={rFV} onChange={e=>setRFV(e.target.value)} style={sF}><option value="all">All</option>
                {[...new Set(allR.map(r=>String(r.prob[rFP])))].sort((a,b)=>Number(a)-Number(b)).map(v=><option key={v} value={v}>{fmtP(rFP,Number(v))}</option>)}</select>}
              <select value={rSort} onChange={e=>setRSort(e.target.value)} style={sF}><option value="present">Present</option><option value="avg">Avg</option><option value="std">Std</option></select>
              <button onClick={()=>setRAsc(p=>!p)} style={{...sF,cursor:"pointer"}}>{rAsc?"↑":"↓"}</button></div>
            <div style={{fontSize:10,color:"#64748b",marginBottom:4}}>{filtR.length} of {allR.length}</div>
            <div style={{overflowX:"auto"}}><table style={{borderCollapse:"collapse",width:"100%",fontSize:10}}>
              <thead><tr style={{backgroundColor:"rgba(255,255,255,0.06)"}}>
                {["Strategy","Problem","Avg","Std","Present","Exec","Under"].map(h=><th key={h} style={{padding:"5px 5px",textAlign:h==="Strategy"||h==="Problem"?"left":"right",color:h==="Present"?"#f59e0b":"#64748b",fontWeight:600,fontSize:9}}>{h}</th>)}</tr></thead>
              <tbody>{filtR.slice(0,150).map(r=><tr key={r._id} style={{borderTop:"1px solid rgba(255,255,255,0.04)"}}>
                <td style={{padding:"4px 5px",color:"#cbd5e1",fontSize:10,whiteSpace:"nowrap"}}>{r.sn}</td>
                <td style={{padding:"4px 5px",color:"#94a3b8",fontSize:9,whiteSpace:"nowrap"}}>{r.pl}</td>
                <td style={{padding:"4px 5px",textAlign:"right",fontFamily:"monospace",color:"#94a3b8"}}>{r.avg.toFixed(1)}</td>
                <td style={{padding:"4px 5px",textAlign:"right",fontFamily:"monospace",color:"#94a3b8"}}>{r.std.toFixed(1)}</td>
                <td style={{padding:"4px 5px",textAlign:"right",fontFamily:"monospace",color:"#f59e0b",fontWeight:600}}>{r.present.toFixed(1)}</td>
                <td style={{padding:"4px 5px",textAlign:"right",fontFamily:"monospace",color:"#94a3b8"}}>{r.avgExec.toFixed(0)}</td>
                <td style={{padding:"4px 5px",textAlign:"right",fontFamily:"monospace",color:r.avgUnder>5?"#f87171":"#4ade80"}}>{r.avgUnder.toFixed(1)}</td>
              </tr>)}</tbody></table></div></>}

          {rView==="compare"&&<StratComp data={allR} cBg={cBg} cBd={cBd}/>}
        </>}</div>}

      {/* TEAM */}
      {pg==="team"&&<TeamPanel />}

      {/* ADMIN (instructors only) */}
      {pg==="admin"&&profile?.isInstructor&&<AdminPanel />}

      {/* COMPETITION */}
      {pg==="comp"&&<div style={{padding:"12px 16px"}}>
        <div style={{fontSize:14,fontWeight:700,marginBottom:10}}>Competition</div>

        {/* Must be on a team */}
        {!profile?.teamId&&<div style={{padding:"40px 20px",textAlign:"center"}}>
          <div style={{fontSize:32,marginBottom:12}}>👥</div>
          <div style={{fontSize:13,fontWeight:600,marginBottom:4}}>Join a Team First</div>
          <div style={{fontSize:11,color:"#64748b",marginBottom:16}}>You need to be on a team with an assigned player role before you can compete.</div>
          <button onClick={()=>setPg("team")} style={sP}>Go to Teams</button>
        </div>}

        {/* On a team but PIN not entered */}
        {profile?.teamId&&!compUnlocked&&<div style={{padding:"40px 20px",textAlign:"center"}}>
          <div style={{fontSize:32,marginBottom:12}}>🔒</div>
          <div style={{fontSize:13,fontWeight:600,marginBottom:4}}>Competition Locked</div>
          <div style={{fontSize:11,color:"#64748b",marginBottom:6}}>You are Player {profile.playerRole} on your team.</div>
          <div style={{fontSize:11,color:"#64748b",marginBottom:16}}>Enter the PIN provided by your instructor to access competition rounds.</div>
          <div style={{display:"flex",gap:8,maxWidth:280,margin:"0 auto"}}>
            <input type="password" value={compPin} onChange={e=>setCompPin(e.target.value)} onKeyDown={e=>e.key==="Enter"&&unlockComp(compPin)}
              placeholder="Enter PIN..." style={{...sI,flex:1,textAlign:"center",fontSize:18,letterSpacing:"0.2em"}}/>
            <button onClick={()=>unlockComp(compPin)} style={{...sP,padding:"10px 20px"}}>Unlock</button>
          </div>
          {compPinErr&&<div style={{color:"#f87171",fontSize:11,marginTop:8}}>Incorrect PIN. Try again.</div>}
        </div>}

        {/* Unlocked and on a team */}
        {profile?.teamId&&compUnlocked&&<>
          {/* Status bar */}
          <div style={{padding:"12px 14px",backgroundColor:cBg,borderRadius:8,border:cBd,marginBottom:12}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div style={{fontSize:13,color:"#cbd5e1"}}>Player <strong style={{color:"#60a5fa",fontSize:15}}>{profile.playerRole}</strong></div>
              <div style={{fontSize:13,color:liveCompState?.status==="open"?"#4ade80":"#f59e0b",fontWeight:700}}>
                {liveCompState?.status==="open"?`Round ${liveCompState.round} Open`:"Waiting for instructor..."}
              </div>
            </div>
          </div>

          {/* No round open */}
          {(!liveCompState||liveCompState.status!=="open")&&<div style={{padding:"30px 20px",textAlign:"center"}}>
            <div style={{fontSize:28,marginBottom:8}}>⏳</div>
            <div style={{fontSize:14,fontWeight:600,color:"#94a3b8"}}>Waiting for Next Round</div>
            <div style={{fontSize:12,color:"#475569",marginTop:4}}>Your instructor will open the next round. Stay on this page.</div>
          </div>}

          {/* Already submitted this round */}
          {liveCompState?.status==="open"&&compH.some(h=>h.rd===liveCompState.round)&&<div style={{padding:"30px 20px",textAlign:"center"}}>
            <div style={{fontSize:28,marginBottom:8}}>✅</div>
            <div style={{fontSize:14,fontWeight:600,color:"#4ade80"}}>Round {liveCompState.round} Submitted</div>
            <div style={{fontSize:12,color:"#64748b",marginTop:4}}>
              Your result: <strong style={{color:"#f59e0b",fontSize:14}}>{compH.find(h=>h.rd===liveCompState.round)?.present?.toFixed(1)}</strong> Present Disutility
            </div>
            <div style={{fontSize:11,color:"#475569",marginTop:8}}>Waiting for next round...</div>
          </div>}

          {/* Round is open, not yet submitted, time remaining */}
          {liveCompState?.status==="open"&&!compH.some(h=>h.rd===liveCompState.round)&&compT>0&&<>
            {/* Timer */}
            <div style={{textAlign:"center",marginBottom:12}}>
              <div style={{fontSize:42,fontWeight:700,fontFamily:"monospace",color:compT<=30?"#f87171":compT<=90?"#f59e0b":"#4ade80"}}>{Math.floor(compT/60)}:{String(compT%60).padStart(2,"0")}</div>
              <div style={{fontSize:12,color:"#64748b"}}>Round {liveCompState.round} · Player {profile.playerRole}</div>
            </div>

            {/* Problem display */}
            <div style={{backgroundColor:"rgba(255,255,255,0.97)",borderRadius:8,padding:"14px 12px",color:"#1a2a3a",marginBottom:12}}>
              <div style={{fontSize:15,fontWeight:700,color:"#1e40af",marginBottom:10}}>Your Problem</div>
              {compProb?<>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:4,fontSize:13,color:"#1e293b",marginBottom:12}}>
                  <span><strong>Buy:</strong> {(compProb.requestedBuyPct*100).toFixed(0)}%</span>
                  <span><strong>Deadline:</strong> {compProb.deadline}</span>
                  <span><strong>Penalty:</strong> {compProb.underfillPenalty}</span>
                  <span><strong>PM Info:</strong> {compProb.pmInfo}</span>
                  <span><strong>Risk Av:</strong> {compProb.riskAversion}</span>
                  <span><strong>Metric:</strong> {PMT.find(m=>m.v===compProb.perfMetric)?.l}</span>
                </div>
              </>:<div style={{fontSize:12,color:"#64748b"}}>No problem found for your role this round.</div>}
            </div>

            {/* Strategy selection and submit */}
            <div style={{fontSize:12,fontWeight:600,color:"#94a3b8",marginBottom:6}}>Select Strategy</div>
            {strats.map((s,i)=><button key={s._id} onClick={()=>setCompSel(i)} style={{display:"block",width:"100%",padding:"8px 10px",borderRadius:6,fontSize:11,textAlign:"left",cursor:"pointer",border:compSel===i?"2px solid #2563eb":"1px solid rgba(255,255,255,0.1)",backgroundColor:compSel===i?"rgba(37,99,235,0.2)":"rgba(255,255,255,0.03)",color:compSel===i?"#60a5fa":"#94a3b8",marginBottom:3}}>
              <div style={{fontWeight:600}}>{s.name}</div><div style={{fontSize:9,color:"#64748b"}}>{genD(s)}</div></button>)}
            {strats.length===0&&<div style={{padding:12,textAlign:"center",color:"#475569",fontSize:11}}>No strategies created yet! Go to Strats tab.</div>}
            <button onClick={submitComp} disabled={compSel<0||!compProb} style={{...sP,width:"100%",marginTop:10,padding:"12px",fontSize:14,opacity:compSel>=0&&compProb?1:0.4,background:compSel>=0?"linear-gradient(135deg,#16a34a,#22c55e)":"linear-gradient(135deg,#2563eb,#3b82f6)"}}>Submit Strategy</button>
          </>}

          {/* Round open but time's up and not submitted */}
          {liveCompState?.status==="open"&&!compH.some(h=>h.rd===liveCompState.round)&&compT<=0&&compRoundOpen&&<div style={{padding:"30px 20px",textAlign:"center"}}>
            <div style={{fontSize:28,marginBottom:8}}>⏰</div>
            <div style={{fontSize:14,fontWeight:600,color:"#f87171"}}>Time's Up!</div>
            <div style={{fontSize:12,color:"#475569",marginTop:4}}>You did not submit a strategy for Round {liveCompState.round}.</div>
          </div>}

          {/* Submission history */}
          {compH.length>0&&<>
            <div style={{fontSize:12,fontWeight:700,marginBottom:6}}>Submission History</div>
            {compH.slice().reverse().map(r=><div key={r._id} style={{padding:"8px 10px",marginBottom:5,borderRadius:7,backgroundColor:cBg,border:cBd}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:2}}>
                <span style={{fontSize:11,fontWeight:700,color:"#60a5fa"}}>R{r.rd}·P{r.role} <span style={{fontWeight:400,color:"#64748b"}}>{r.sn}</span></span>
                <span style={{fontSize:16,fontWeight:700,fontFamily:"monospace",color:"#f59e0b"}}>{r.present.toFixed(1)}</span></div>
              <div style={{fontSize:9,color:"#475569"}}>{r.pl}</div>
              <div style={{display:"flex",gap:10,marginTop:2,fontSize:9,color:"#64748b",fontFamily:"monospace"}}>
                <span>Avg:{r.avg.toFixed(1)}</span><span>Std:{r.std.toFixed(1)}</span><span>Exec:{r.avgExec.toFixed(0)}/{r.reqVol}</span></div></div>)}
            <button onClick={()=>copyCSV(compH.map(r=>({Round:r.rd,Role:r.role,Strategy:r.sn,Problem:r.pl,"Avg Disutil":r.avg.toFixed(4),"Std Dev":r.std.toFixed(4),"Present Disutil":r.present.toFixed(4),Executed:r.avgExec.toFixed(1),"Req Vol":r.reqVol})),"competition_results.csv")} style={{...sS,width:"100%",marginTop:4}}>Export Competition Results</button>
          </>}
        </>}
      </div>}

    </div>

    <div style={{position:"fixed",bottom:0,left:0,right:0,display:"flex",background:"rgba(12,18,32,0.95)",borderTop:"1px solid rgba(255,255,255,0.08)",backdropFilter:"blur(12px)"}}>
      <button onClick={()=>setPg("strats")} style={nB(pg==="strats"||pg==="edit")}><div style={{fontSize:14}}>📊</div>Strats</button>
      <button onClick={()=>setPg("probs")} style={nB(pg==="probs")}><div style={{fontSize:14}}>🎯</div>Problems</button>
      <button onClick={()=>setPg("sim")} style={nB(pg==="sim")}><div style={{fontSize:14}}>⚡</div>Simulate</button>
      <button onClick={()=>setPg("results")} style={nB(pg==="results")}><div style={{fontSize:14}}>📈</div>Results</button>
      <button onClick={()=>setPg("team")} style={nB(pg==="team")}><div style={{fontSize:14}}>👥</div>Team</button>
      <button onClick={()=>setPg("comp")} style={nB(pg==="comp")}><div style={{fontSize:14}}>🏆</div>Compete</button>
      {profile?.isInstructor&&<button onClick={()=>setPg("admin")} style={nB(pg==="admin")}><div style={{fontSize:14}}>⚙️</div>Admin</button>}
    </div>
  </div>;
}
