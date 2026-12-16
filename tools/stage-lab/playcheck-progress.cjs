'use strict';
const assert=require('node:assert/strict');
const kinds=['won','lost','bounded-open','not-reachable'];
function format(report){
 assert(report.ran===0&&report.simulated===0,'전투를 시작하지 않는 진행표만 출력합니다');
 assert(Array.isArray(report.rows)&&Number.isSafeInteger(report.remaining)&&report.remaining>=0,'Invalid progress');
 const observed=report.rows.map(r=>r.value), by={won:0,lost:0,'bounded-open':0,'not-reachable':0};
 for(const r of observed){assert(kinds.includes(r?.result),'Invalid trial result');by[r.result]++;}
 const idleWins=observed.filter(r=>r.input==='idle'&&r.result==='won');
 const activeLosses=observed.filter(r=>r.input!=='idle'&&r.result==='lost');
 const lines=[
  '빠른 검수 진행표 (엄격·최종 인증 아님)',
  `확인 ${observed.length}/${observed.length+report.remaining}건 · 아직 실행 전 ${report.remaining} · 새 전투 0회`,
  `입력 사용: 승리 ${observed.filter(r=>r.input!=='idle'&&r.result==='won').length} · 패배 ${activeLosses.length} / 무조작: 승리 ${idleWins.length} · 패배 ${observed.filter(r=>r.input==='idle'&&r.result==='lost').length}`,
  `미판정 ${by['bounded-open']} · 열리지 않은 판 ${by['not-reachable']}`
 ];
 const detail=r=>{
  const parts=[`${r.kills}/${r.scheduled} 처치`,`${r.seconds}초`];
  if(r.jams?.length)parts.push(`끼임 표본 ${r.jams.length}건(첫 좌표 ${r.jams[0].x},${r.jams[0].y})`);
  if(r.largestHits?.[0])parts.push(`최대 피격 ${r.largestHits[0].loss}`);
  return parts.join(' · ');
 };
 for(const [i,row] of [...idleWins,...activeLosses].slice(0,8).entries()){
  lines.push(`- ${i<idleWins.length?'무조작 승리 ':'입력 사용 패배 '}${row.stage} · ${row.save}/${row.input}: ${detail(row)}`);
 }
 if(idleWins.length+activeLosses.length>8)lines.push(`- 추가 점검 대상 ${idleWins.length+activeLosses.length-8}건`);
 if(report.signature)lines.push('현재 입력 확인: '+report.signature.slice(0,12));
 return lines.join('\n');
}
if(require.main===module){
 try{
  const [plan,checkpoint]=process.argv.slice(2);
  assert(plan&&checkpoint,'Usage: node tools/stage-lab/playcheck-progress.cjs PLAN CHECKPOINT');
  console.log(format(require('./playcheck.cjs').run(plan,checkpoint,0)));
 }catch(error){console.error(error.message);process.exitCode=1;}
}
module.exports={format};
