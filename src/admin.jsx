import { useState, useEffect, useMemo } from 'react';
import { useAuth } from './auth.jsx';
import { loadTeams, createTeam, deleteTeam, setCompState, listenCompState, listenAllCompSubmissions, loadAllCompSubmissions, clearAllCompSubmissions } from './db.js';

const PMT=[{v:1,l:"Eff Spread"},{v:2,l:"Impl Short"},{v:3,l:"VWAP"},{v:4,l:"Close Price"}];
const sP={padding:"10px 16px",borderRadius:8,border:"none",cursor:"pointer",background:"linear-gradient(135deg,#2563eb,#3b82f6)",color:"#fff",fontSize:12,fontWeight:600};
const sS={padding:"10px 16px",borderRadius:8,border:"1px solid rgba(255,255,255,0.12)",cursor:"pointer",backgroundColor:"rgba(255,255,255,0.05)",color:"#94a3b8",fontSize:12,fontWeight:600};
const sL={width:"100%",padding:"6px 8px",borderRadius:5,border:"1px solid #d1d5db",fontSize:12,backgroundColor:"#fff",color:"#1a2a3a",boxSizing:"border-box"};
const cBg="rgba(255,255,255,0.04)",cBd="1px solid rgba(255,255,255,0.07)";

function copyCSV(data,filename="export.csv"){if(!data?.length)return;const h=Object.keys(data[0]);
  const csv=[h.join(","),...data.map(r=>h.map(k=>{const v=r[k];return typeof v==="string"&&(v.includes(",")||v.includes('"'))?`"${v.replace(/"/g,'""')}"`:v}).join(","))].join("\n");
  const b=new Blob([csv],{type:"text/csv;charset=utf-8;"});const u=URL.createObjectURL(b);
  const a=document.createElement("a");a.href=u;a.download=filename;document.body.appendChild(a);a.click();document.body.removeChild(a);URL.revokeObjectURL(u)}

export default function AdminPanel() {
  const { profile } = useAuth();
  const [tab, setTab] = useState("comp");
  const [teams, setTeams] = useState([]);
  const [newTeam, setNewTeam] = useState("");
  const [compState, setCS] = useState(null);
  const [submissions, setSubs] = useState([]);
  const [courseSection, setCourseSection] = useState("FINA4983-Spring2026");

  useEffect(() => {
    let unsub1, unsub2;
    try {
      unsub1 = listenCompState((s) => setCS(s));
      unsub2 = listenAllCompSubmissions((s) => setSubs(s));
    } catch(e) { console.error("Admin listener error:", e); }
    return () => { if(unsub1)unsub1(); if(unsub2)unsub2(); };
  }, []);

  useEffect(() => { loadTeams(courseSection).then(setTeams); }, [courseSection]);

  const refreshTeams = () => loadTeams(courseSection).then(setTeams);

  const handleCreateTeam = async () => {
    if (!newTeam.trim()) return;
    await createTeam(newTeam.trim(), courseSection);
    setNewTeam("");
    refreshTeams();
  };

  const [adminTimer, setAdminTimer] = useState(0);
  useEffect(() => {
    if (!compState?.openedAt || compState?.status !== "open") { setAdminTimer(0); return; }
    const tick = () => {
      const elapsed = Math.floor((Date.now() - compState.openedAt) / 1000);
      const remaining = Math.max(0, (compState.duration || 180) - elapsed);
      setAdminTimer(remaining);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [compState?.openedAt, compState?.status]);
  const openRound = async (round) => {
    await setCompState({ round, status: "open", courseSection, openedAt: Date.now(), duration: 180 });
  };
  const closeRound = async () => {
    if (compState) await setCompState({ ...compState, status: "closed" });
  };
  const resetComp = async () => {
    if (!confirm("Reset competition? This will delete ALL submissions and leaderboard data. This cannot be undone.")) return;
    await setCompState({ round: 0, status: "closed", courseSection });
    await clearAllCompSubmissions();
    setSubs([]);
  };

  // Scoring: for each round, rank players within each role, then average ranks per team
  const scoring = useMemo(() => {
    try {
      if (!submissions.length || !teams.length) return { rounds: {}, rankings: {}, teamScores: [] };

      const rounds = {};
      for (const s of submissions) {
        if (!s.round || !s.playerRole) continue;
        const key = `${s.round}`;
        if (!rounds[key]) rounds[key] = {};
        if (!rounds[key][s.playerRole]) rounds[key][s.playerRole] = [];
        rounds[key][s.playerRole].push(s);
      }

      const rankings = {};
      for (const [rd, roles] of Object.entries(rounds)) {
        for (const [role, subs] of Object.entries(roles)) {
          const sorted = [...subs].sort((a, b) => (a.presentDisutility||0) - (b.presentDisutility||0));
          sorted.forEach((s, i) => {
            if (!s.uid) return;
            if (!rankings[s.uid]) rankings[s.uid] = [];
            rankings[s.uid].push({ round: parseInt(rd), role: parseInt(role), rank: i + 1, total: sorted.length, disutility: s.presentDisutility });
          });
        }
      }

      const teamScores = teams.map(team => {
        const members = team.members || [];
        const memberUids = members.map(m => m.uid);
        const roundAverages = {};

        for (const [rd] of Object.entries(rounds)) {
          const memberRanks = [];
          for (const uid of memberUids) {
            const r = (rankings[uid] || []).find(x => x.round === parseInt(rd));
            if (r) memberRanks.push(r.rank);
          }
          if (memberRanks.length > 0) {
            roundAverages[rd] = memberRanks.reduce((a, b) => a + b, 0) / memberRanks.length;
          }
        }

        const roundAvgValues = Object.values(roundAverages);
        const overallAvg = roundAvgValues.length > 0 ? roundAvgValues.reduce((a, b) => a + b, 0) / roundAvgValues.length : Infinity;

        return { teamName: team.name, teamId: team._id, members, roundAverages, overallAvg, roundCount: roundAvgValues.length };
      }).sort((a, b) => a.overallAvg - b.overallAvg);

      return { rounds, rankings, teamScores };
    } catch(e) {
      console.error("Scoring error:", e);
      return { rounds: {}, rankings: {}, teamScores: [] };
    }
  }, [submissions, teams]);

  const nB = (a) => ({ flex: 1, padding: "8px", fontSize: 11, fontWeight: 600, cursor: "pointer", border: "1px solid rgba(255,255,255,0.1)", backgroundColor: a ? "rgba(37,99,235,0.15)" : "transparent", color: a ? "#60a5fa" : "#64748b", borderRadius: 6 });

  if (!profile?.isInstructor) return <div style={{padding:40,textAlign:"center",color:"#f87171"}}>Access denied. Instructor only.</div>;

  return (
    <div style={{padding:"12px 16px"}}>
      <div style={{fontSize:16,fontWeight:700,marginBottom:12}}>Instructor Dashboard</div>

      <div style={{display:"flex",gap:6,marginBottom:14}}>
        {[{id:"comp",l:"Competition Control"},{id:"teams",l:"Teams"},{id:"scores",l:"Leaderboard"},{id:"subs",l:"All Submissions"}].map(t =>
          <button key={t.id} onClick={()=>setTab(t.id)} style={nB(tab===t.id)}>{t.l}</button>
        )}
      </div>

      {/* COMPETITION CONTROL */}
      {tab==="comp"&&<div>
        <div style={{padding:"12px",backgroundColor:cBg,borderRadius:8,border:cBd,marginBottom:12}}>
          <div style={{fontSize:13,fontWeight:600,marginBottom:8}}>Current State</div>
          <div style={{fontSize:12,color:"#94a3b8",marginBottom:12}}>
            {compState ? <>Round <strong style={{color:"#e2e8f0"}}>{compState.round}</strong> — Status: <strong style={{color:compState.status==="open"?"#4ade80":"#f59e0b"}}>{compState.status}</strong>
              {compState.status==="open"&&adminTimer>0&&<span style={{marginLeft:12,fontSize:18,fontWeight:700,fontFamily:"monospace",color:adminTimer<=30?"#f87171":adminTimer<=90?"#f59e0b":"#4ade80"}}>{Math.floor(adminTimer/60)}:{String(adminTimer%60).padStart(2,"0")}</span>}
              {compState.status==="open"&&adminTimer===0&&<span style={{marginLeft:12,color:"#f87171",fontWeight:600}}>Time's up!</span>}
            </> : "No competition active"}
          </div>
          <div style={{fontSize:12,fontWeight:600,marginBottom:6}}>Open Round:</div>
          <div style={{display:"flex",flexWrap:"wrap",gap:4,marginBottom:10}}>
            {[1,2,3,4,5,6,7,8,9,10].map(r =>
              <button key={r} onClick={()=>openRound(r)} style={{
                padding:"8px 14px",borderRadius:6,fontSize:12,fontWeight:600,cursor:"pointer",
                border:compState?.round===r&&compState?.status==="open"?"2px solid #4ade80":"1px solid rgba(255,255,255,0.1)",
                backgroundColor:compState?.round===r?"rgba(34,197,94,0.15)":"rgba(255,255,255,0.03)",
                color:compState?.round===r?"#4ade80":"#94a3b8",
              }}>R{r}</button>
            )}
          </div>
          <div style={{display:"flex",gap:8}}>
            <button onClick={closeRound} style={sS}>Close Current Round</button>
            <button onClick={resetComp} style={{...sS,color:"#f87171",borderColor:"rgba(248,113,113,0.3)"}}>Reset Competition</button>
          </div>
        </div>
        <div style={{fontSize:11,color:"#64748b"}}>
          Submissions this round: <strong style={{color:"#e2e8f0"}}>{submissions.filter(s=>s.round===compState?.round).length}</strong>
        </div>
      </div>}

      {/* TEAMS */}
      {tab==="teams"&&<div>
        <div style={{display:"flex",gap:8,marginBottom:12}}>
          <input value={newTeam} onChange={e=>setNewTeam(e.target.value)} placeholder="New team name..." style={{flex:1,padding:"8px 12px",borderRadius:7,border:"1px solid rgba(255,255,255,0.1)",backgroundColor:"rgba(255,255,255,0.05)",color:"#e2e8f0",fontSize:13,outline:"none"}} onKeyDown={e=>e.key==="Enter"&&handleCreateTeam()}/>
          <button onClick={handleCreateTeam} style={sP}>Create Team</button>
          <button onClick={refreshTeams} style={sS}>Refresh</button>
        </div>
        {teams.length===0&&<div style={{padding:20,textAlign:"center",color:"#475569",fontSize:12}}>No teams yet for {courseSection}</div>}
        {teams.map(t=><div key={t._id} style={{padding:"10px 12px",marginBottom:6,borderRadius:8,backgroundColor:cBg,border:cBd,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div>
            <div style={{fontSize:13,fontWeight:600}}>{t.name}</div>
            <div style={{fontSize:10,color:"#64748b",marginTop:2}}>
              {(t.members||[]).length===0?"No members yet":(t.members||[]).map(m=>`${m.displayName||m.email} (P${m.playerRole})`).join(" · ")}
            </div>
          </div>
          <button onClick={async()=>{if(!confirm(`Delete team "${t.name}"?`))return;await deleteTeam(t._id);refreshTeams()}} style={{background:"none",border:"none",color:"#64748b",cursor:"pointer",fontSize:16,padding:"2px 6px"}}>×</button>
        </div>)}
      </div>}

      {/* LEADERBOARD */}
      {tab==="scores"&&<div>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
          <div style={{fontSize:13,fontWeight:600}}>Team Rankings</div>
          <button onClick={()=>{
            copyCSV((scoring.teamScores||[]).map((t,i)=>({
              Rank:i+1,Team:t.teamName,Members:(t.members||[]).map(m=>m.displayName||m.email).join("; "),
              "Avg Rank":t.overallAvg===Infinity?"N/A":t.overallAvg.toFixed(2),
              Rounds:t.roundCount,
              ...Object.fromEntries(Object.entries(t.roundAverages||{}).map(([r,v])=>[`Round ${r}`,v.toFixed(2)]))
            })),"leaderboard.csv")
          }} style={{...sS,padding:"5px 10px",fontSize:10}}>Export CSV</button>
        </div>
        {scoring.teamScores.length===0&&<div style={{padding:20,textAlign:"center",color:"#475569",fontSize:12}}>No scores yet.</div>}
        {scoring.teamScores.map((t,i)=><div key={t.teamId} style={{
          padding:"10px 12px",marginBottom:6,borderRadius:8,
          backgroundColor:i===0?"rgba(34,197,94,0.08)":i===1?"rgba(37,99,235,0.06)":cBg,
          border:i===0?"1px solid rgba(34,197,94,0.2)":cBd,
        }}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <div>
              <span style={{fontSize:16,fontWeight:700,color:i===0?"#4ade80":i===1?"#60a5fa":"#e2e8f0",marginRight:8}}>#{i+1}</span>
              <span style={{fontSize:13,fontWeight:600,color:"#e2e8f0"}}>{t.teamName}</span>
              <span style={{fontSize:10,color:"#64748b",marginLeft:8}}>{t.members.length} members · {t.roundCount} rounds</span>
            </div>
            <div style={{fontSize:20,fontWeight:700,fontFamily:"monospace",color:i===0?"#4ade80":"#f59e0b"}}>
              {t.overallAvg===Infinity?"—":t.overallAvg.toFixed(2)}
            </div>
          </div>
          <div style={{display:"flex",gap:6,marginTop:6,flexWrap:"wrap"}}>
            {Object.entries(t.roundAverages).map(([rd,avg])=>
              <span key={rd} style={{fontSize:9,padding:"2px 6px",backgroundColor:"rgba(255,255,255,0.06)",borderRadius:3,color:"#94a3b8",fontFamily:"monospace"}}>
                R{rd}: {avg.toFixed(1)}
              </span>
            )}
          </div>
        </div>)}
      </div>}

      {/* ALL SUBMISSIONS */}
      {tab==="subs"&&<div>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
          <div style={{fontSize:13,fontWeight:600}}>All Submissions ({submissions.length})</div>
          <button onClick={()=>{
            copyCSV(submissions.map(s=>({
              Round:s.round,Role:s.playerRole,Student:s.displayName||s.email||s.uid,
              Strategy:s.strategyName,
              "Present Disutility":s.presentDisutility?.toFixed(4),
              "Avg Disutility":s.avgDisutility?.toFixed(4),
              "Std Dev":s.stdDisutility?.toFixed(4),
            })),"all_submissions.csv")
          }} style={{...sS,padding:"5px 10px",fontSize:10}}>Export CSV</button>
        </div>
        <div style={{overflowX:"auto"}}>
          <table style={{borderCollapse:"collapse",width:"100%",fontSize:10}}>
            <thead><tr style={{backgroundColor:"rgba(255,255,255,0.06)"}}>
              {["Rd","Role","Student","Strategy","Present","Avg","Std"].map(h=>
                <th key={h} style={{padding:"5px 6px",textAlign:h==="Student"||h==="Strategy"?"left":"right",color:"#64748b",fontWeight:600,fontSize:9}}>{h}</th>
              )}</tr></thead>
            <tbody>{submissions.sort((a,b)=>(a.round-b.round)||(a.playerRole-b.playerRole)||(a.presentDisutility-b.presentDisutility)).map((s,i)=>
              <tr key={s._id||i} style={{borderTop:"1px solid rgba(255,255,255,0.04)"}}>
                <td style={{padding:"4px 6px",textAlign:"right",fontFamily:"monospace",color:"#94a3b8"}}>{s.round}</td>
                <td style={{padding:"4px 6px",textAlign:"right",fontFamily:"monospace",color:"#94a3b8"}}>{s.playerRole}</td>
                <td style={{padding:"4px 6px",color:"#cbd5e1",fontSize:10}}>{s.displayName||s.email||s.uid}</td>
                <td style={{padding:"4px 6px",color:"#94a3b8",fontSize:10}}>{s.strategyName}</td>
                <td style={{padding:"4px 6px",textAlign:"right",fontFamily:"monospace",color:"#f59e0b",fontWeight:600}}>{s.presentDisutility?.toFixed(1)}</td>
                <td style={{padding:"4px 6px",textAlign:"right",fontFamily:"monospace",color:"#94a3b8"}}>{s.avgDisutility?.toFixed(1)}</td>
                <td style={{padding:"4px 6px",textAlign:"right",fontFamily:"monospace",color:"#94a3b8"}}>{s.stdDisutility?.toFixed(1)}</td>
              </tr>
            )}</tbody>
          </table>
        </div>
      </div>}
    </div>
  );
}
