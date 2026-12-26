import React from "react";

const calls = { 4: "Four", 6: "Six", Nb: "No ball", W: "Out", Wd: "Wide" };

// Each arm pivots around the shoulder. The boundary sweep crosses the torso.
function Arm({ side, call }) {
  const left = side === -1;
  const raised = call === "Six" || (left && call === "Out");
  const level = call === "Wide" || (left && call === "No ball");
  const sweep = left && call === "Four";
  const angle = raised ? -72 : level ? 0 : sweep ? 45 : 76;
  return <g transform={`translate(${64 + 14*side} 69) scale(${side} 1)`}>
    <g className="shoulder" style={{"--angle": angle+"deg", "--reach": raised ? 1.24 : 1}}>
      <path d="M0 0H20" stroke="#d6e3ec" strokeWidth="13" strokeLinecap="round"/>
      <path d="M0 -2H20" stroke="white" strokeWidth="9" strokeLinecap="round"/>
      <g transform="translate(20 0)">
        <g className={sweep ? "sweep" : ""}>
          <path d="M0 0H17" stroke="#f5fbff" strokeLinecap="round" strokeWidth="11"/>
          <path d="M12 0h4" stroke="#26394b" strokeWidth="11"/>
          <rect x="17" y="-4" width="9" height="8" rx="3" fill="#dc9268"/>
          <path d="M20 -2l3 -4" stroke="#f4ad7f" strokeWidth="3" strokeLinecap="round"/>
          {raised && call==="Out" && <path d="M23 -2h11" stroke="#ffb485" strokeWidth="3.8" strokeLinecap="round"/>}
        </g>
      </g>
    </g>
  </g>;
}

export function Umpire({ outcome }) {
  const call = calls[outcome];
  if (!call) return null;
  return <div className={"signal call"+outcome} role="status" aria-label={"Umpire signals "+call}>
    <svg viewBox="0 0 128 116" aria-hidden="true">
      <circle cx="64" cy="66" r="47" fill="currentColor" opacity=".12"/>
      <circle cx="64" cy="66" r="46" stroke="currentColor" fill="none" opacity=".3" strokeDasharray="2 4"/>
      <path d="M43 110l3-42q0-8 18-8t18 8l3 42Z" fill="#f7fcff"/>
      <path d="M43 110l3-42 8 36h20l8-36 3 42" fill="#cbdde7"/>
      <path d="M56 60l8 14 8-14" fill="#163243"/>
      <path d="M52 60l3 12 9-5 9 5 3-12" fill="#b6cdd8"/>
      <path d="M59 54v8l5 5 5-5v-8" fill="#b9704d"/>
      <path d="M51 40q-2 19 13 20 14 0 13-20" fill="#f2a477"/>
      <path d="M50 40h28l-2 8q-8 5-12-3-5 8-12 3Z" fill="#132c40"/>
      <path d="M53 43h7m7 0h7" stroke="#8adadd" strokeWidth="2"/>
      <path d="M60 53q4 3 8 0" stroke="#874932" strokeWidth="2" fill="none"/>
      <ellipse cx="64" cy="38" rx="23" ry="4" fill="#d2e3e7"/>
      <path d="M49 37l4-13q11-4 22 0l4 13" fill="white"/>
      <path d="M50 32h28v5H50z" fill="#183644"/>
      <path d="M68 78h9v8l-4.5 3-4.5-3z" fill="#167960"/>
      <circle cx="64" cy="81" r="1.4" fill="#789399"/>
      <circle cx="64" cy="92" r="1.4" fill="#789399"/>
      <Arm side={1} call={call}/><Arm side={-1} call={call}/>
    </svg>
    <strong>{call === "Out" ? "Wicket!" : call}</strong>
  </div>;
}
