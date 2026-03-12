import { useState, useEffect } from 'react';
import { useAuth } from './auth.jsx';
import { loadTeams, joinTeam, leaveTeam } from './db.js';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from './firebase.js';

const sP={padding:"10px 16px",borderRadius:8,border:"none",cursor:"pointer",background:"linear-gradient(135deg,#2563eb,#3b82f6)",color:"#fff",fontSize:12,fontWeight:600};
const sS={padding:"10px 16px",borderRadius:8,border:"1px solid rgba(255,255,255,0.12)",cursor:"pointer",backgroundColor:"rgba(255,255,255,0.05)",color:"#94a3b8",fontSize:12,fontWeight:600};
const cBg="rgba(255,255,255,0.04)",cBd="1px solid rgba(255,255,255,0.07)";

export default function TeamPanel() {
  const { user, profile, setProfile } = useAuth();
  const [teams, setTeams] = useState([]);
  const [selRole, setSelRole] = useState(1);
  const courseSection = "FINA4983-Spring2026";

  useEffect(() => { loadTeams(courseSection).then(setTeams); }, []);
  const refresh = () => loadTeams(courseSection).then(setTeams);

  const handleJoin = async (teamId) => {
    // Leave current team first if in one
    if (profile.teamId) {
      await leaveTeam(profile.teamId, user.uid);
    }
    await joinTeam(teamId, user.uid, user.displayName, user.email, selRole);
    setProfile(p => ({ ...p, teamId, playerRole: selRole }));
    refresh();
  };

  const handleLeave = async () => {
    if (!profile.teamId) return;
    await leaveTeam(profile.teamId, user.uid);
    setProfile(p => ({ ...p, teamId: null, playerRole: null }));
    refresh();
  };

  const myTeam = teams.find(t => t._id === profile?.teamId);

  return (
    <div style={{padding:"12px 16px"}}>
      <div style={{fontSize:14,fontWeight:700,marginBottom:10}}>My Team</div>

      {/* Current team */}
      {myTeam ? (
        <div style={{padding:"14px",backgroundColor:"rgba(37,99,235,0.08)",borderRadius:10,border:"1px solid rgba(37,99,235,0.2)",marginBottom:14}}>
          <div style={{fontSize:14,fontWeight:700,color:"#60a5fa",marginBottom:6}}>{myTeam.name}</div>
          <div style={{fontSize:11,color:"#94a3b8",marginBottom:8}}>Your role: Player {profile.playerRole}</div>
          <div style={{marginBottom:8}}>
            {myTeam.members.map(m => (
              <div key={m.uid} style={{fontSize:11,color:m.uid===user.uid?"#60a5fa":"#cbd5e1",padding:"2px 0"}}>
                {m.displayName || m.email} — Player {m.playerRole} {m.uid===user.uid&&"(you)"}
              </div>
            ))}
          </div>
          <button onClick={handleLeave} style={{...sS,color:"#f87171",borderColor:"rgba(248,113,113,0.3)"}}>Leave Team</button>
        </div>
      ) : (
        <div style={{padding:"14px",backgroundColor:cBg,borderRadius:10,border:cBd,marginBottom:14}}>
          <div style={{fontSize:12,color:"#94a3b8",marginBottom:10}}>You're not on a team yet. Select your player role and join a team below.</div>
          <div style={{marginBottom:10}}>
            <label style={{fontSize:11,fontWeight:600,color:"#94a3b8",display:"block",marginBottom:4}}>Your Player Role</label>
            <div style={{display:"flex",gap:4}}>
              {[1,2,3,4,5].map(r => (
                <button key={r} onClick={()=>setSelRole(r)} style={{
                  padding:"8px 14px",borderRadius:6,fontSize:12,fontWeight:600,cursor:"pointer",
                  border:selRole===r?"1px solid #2563eb":"1px solid rgba(255,255,255,0.1)",
                  backgroundColor:selRole===r?"rgba(37,99,235,0.2)":"rgba(255,255,255,0.03)",
                  color:selRole===r?"#60a5fa":"#94a3b8",
                }}>Player {r}</button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Available teams */}
      {!myTeam && <>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
          <div style={{fontSize:12,fontWeight:600,color:"#94a3b8"}}>Available Teams</div>
          <button onClick={refresh} style={{...sS,padding:"4px 10px",fontSize:10}}>Refresh</button>
        </div>
        {teams.length===0&&<div style={{padding:20,textAlign:"center",color:"#475569",fontSize:12}}>No teams created yet. Ask your instructor to create teams.</div>}
        {teams.map(t => (
          <div key={t._id} style={{padding:"10px 12px",marginBottom:6,borderRadius:8,backgroundColor:cBg,border:cBd,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <div>
              <div style={{fontSize:13,fontWeight:600,color:"#e2e8f0"}}>{t.name}</div>
              <div style={{fontSize:10,color:"#64748b",marginTop:2}}>
                {t.members.length===0?"No members":t.members.map(m=>`${m.displayName||m.email} (P${m.playerRole})`).join(" · ")}
              </div>
              <div style={{fontSize:10,color:t.members.length>=5?"#f87171":"#4ade80",marginTop:2}}>{t.members.length}/5 members</div>
            </div>
            <button onClick={()=>handleJoin(t._id)} disabled={t.members.length>=5} style={{...sP,opacity:t.members.length>=5?0.4:1,padding:"8px 14px",fontSize:11}}>Join</button>
          </div>
        ))}
      </>}
    </div>
  );
}
