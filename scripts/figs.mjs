import * as S from '../app/js/seed.js';
import * as E from '../app/js/engine.js';
const day=new Date('2026-12-18T00:00:00');const start=E.shiftStartOn(S.LINE,day);
const {events,openingWip}=S.simulateShift(start);
const ctx={line:S.LINE,operations:S.OPERATIONS,operators:S.OPERATORS,events,openingWip};
const now=new Date(start.getTime()+280*60000);
const a=E.analyseWindow(ctx,new Date(now-3600000),now,now);
const sug=E.suggestMoves(ctx,a);
const r=E.dayReport(ctx,day,new Date(start.getTime()+600*60000));
console.log(JSON.stringify({ops:S.OPERATIONS.map(o=>({code:o.code,name:o.name.en,sw:o.name.sw,m:o.machine,sam:o.sam,off:o.helper_offload,n:S.OPERATORS.filter(p=>p.operation===o.code).length,after:o.after})),
 sug:sug.map(s=>({kind:s.kind,st:s.operator.station,name:s.operator.name,from:s.from.code,to:s.to.code,gain:s.gain,eb:s.effBefore,ea:s.effAfter,next:s.nextLimit.code,share:s.share})),
 bott:a.bottleneck.op.code,cap:a.lineCapacity,
 rep:{out:r.output,target:r.target,eff:r.lineEff,lost:r.lostTotal,idle:r.idleTotal,top:r.topBottlenecks.map(b=>[b.op.code,b.hours,Math.round(b.piecesLost)])},
 bal:E.plannedBalance(S.OPERATIONS,S.OPERATORS),samTotal:E.totalSam(S.OPERATIONS),target:E.lineTargetPerHour(S.LINE,S.OPERATIONS,20)}));
