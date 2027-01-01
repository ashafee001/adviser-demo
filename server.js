import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { timingSafeEqual } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const demoStudents = [
 {student_id:'250001',name:'Mona Ali'},
 {student_id:'250002',name:'Omar Hassan'},
 {student_id:'250003',name:'Sara Ahmed'}
];

const keys = {
 courses:'DIFY_COURSES_KEY',
 student:'DIFY_STUDENT_KEY',
 eligibility:'DIFY_ELIGIBILITY_KEY',
 students:'DIFY_STUDENTS_KEY'
};
function same(a,b){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length && timingSafeEqual(x,y);}
function send(res,status,body,type='application/json; charset=utf-8'){
 res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'});
 res.end(type.startsWith('application/json')?JSON.stringify(body):body);
}
function validStudent(x){return x && typeof x.student_id==='string' && typeof x.name==='string';}
function validCourse(x){return x && typeof x.course_code==='string' && typeof x.course_name==='string' && typeof x.prerequisite==='string';}
export function createServer(env=process.env, fetcher=fetch){
 async function run(kind,inputs){
  const key=env[keys[kind]];
  if(!key) throw new Error('Configure '+keys[kind]+' on the hosting server.');
  let response;
  try {
   response=await fetcher('https://api.dify.ai/v1/workflows/run',{
    method:'POST',
    headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
    body:JSON.stringify({inputs,response_mode:'blocking',user:'advisor101-workshop-dashboard'}),
    signal:AbortSignal.timeout(70000)
   });
  } catch { throw new Error('Dify could not be reached. Try again.'); }
  if(!response.ok) {
   const workflow={student:'get_student',courses:'get_courses',eligibility:'check_eligibility',students:'get_students'}[kind];
   throw new Error(workflow+' failed (Dify HTTP '+response.status+'). Check its publication, Backend Service API, and '+keys[kind]+'.');
  }
  let body;
  try {body=await response.json();} catch {throw new Error('Dify returned an invalid response.');}
  const data=body.data ?? body;
  if(data.status!=='succeeded') throw new Error('Dify workflow did not succeed. Inspect its logs.');
  let result=data.outputs?.result;
  if(typeof result==='string'){try {result=JSON.parse(result);} catch {throw new Error('Workflow output result must contain valid JSON.');}}
  if(result?.error) throw new Error('Dify workflow reported an error. Verify the input and CSV source.');
  if(result===undefined) throw new Error('Workflow must expose an output variable named result.');
  return result;
 }
 return http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/health') return send(res,200,{ok:true});
  if(!env.APP_ACCESS_PASSWORD) return send(res,503,'Set APP_ACCESS_PASSWORD on the hosting service.','text/plain; charset=utf-8');
  const expected='Basic '+Buffer.from('advisor:'+env.APP_ACCESS_PASSWORD).toString('base64');
  if(!same(req.headers.authorization||'',expected)){
   res.writeHead(401,{'WWW-Authenticate':'Basic realm="Advisor101"','Cache-Control':'no-store'});
   return res.end('Sign in with username advisor and the configured dashboard password.');
  }
  if(req.method!=='GET') return send(res,405,{error:'Method not allowed'});
  try{
   if(url.pathname==='/') return send(res,200,await readFile(new URL('./public/index.html',import.meta.url)),'text/html; charset=utf-8');
   if(url.pathname==='/api/students'){
    const rows=env.DIFY_STUDENTS_KEY?await run('students',{}):demoStudents;
    if(!Array.isArray(rows)||!rows.every(validStudent)) throw new Error('Student directory must return a JSON array of student_id and name.');
    return send(res,200,{students:rows.map(({student_id,name})=>({student_id,name})),source:env.DIFY_STUDENTS_KEY?'Dify':'Bundled synthetic student directory'});
   }
   if(url.pathname==='/api/courses'){
    const rows=await run('courses',{});
    if(!Array.isArray(rows)||!rows.every(validCourse)) throw new Error('get_courses returned an unexpected schema.');
    return send(res,200,{courses:rows});
   }
   if(url.pathname==='/api/student'||url.pathname==='/api/eligibility'){
    const id=url.searchParams.get('id');
    if(!id || !/^[0-9]{1,20}$/.test(id)) return send(res,400,{error:'Invalid student ID.'});
    // Restrict IDs to the demo directory unless a live directory is explicitly configured.
    if(!env.DIFY_STUDENTS_KEY&&!demoStudents.some(s=>s.student_id===id)) return send(res,404,{error:'Student is not in the demo directory.'});
    if(url.pathname==='/api/student'){
     const s=await run('student',{student_id:id});
     if(!validStudent(s)||s.student_id!==id) throw new Error('get_student returned an unexpected record.');
     const completed=typeof s.completed_courses==='string'
      ? s.completed_courses.split(';').map(x=>x.trim()).filter(Boolean)
      : Array.isArray(s.completed_courses)&&s.completed_courses.every(x=>typeof x==='string')
      ? s.completed_courses.map(x=>x.trim()).filter(Boolean)
      : null;
     if(completed===null) throw new Error('get_student must return completed_courses as a semicolon-separated string or an array of course codes.');
     return send(res,200,{student:{student_id:s.student_id,name:s.name,completed_courses:[...new Set(completed)]}});
    }
    const report=await run('eligibility',{student_id:id});
    const allowed=['already_completed','eligible','not_eligible'];
    if(report?.student_id!==id || !Array.isArray(report.results) ||
      !report.results.every(r=>typeof r.code==='string'&&typeof r.name==='string'&&allowed.includes(r.status)&&Array.isArray(r.missing_prerequisites)&&r.missing_prerequisites.every(x=>typeof x==='string')))
      throw new Error('check_eligibility returned an unexpected schema.');
    return send(res,200,{student_id:id,results:report.results});
   }
   return send(res,404,{error:'Not found'});
  }catch(e){return send(res,502,{error:e.message||'Could not load data.'});}
 });
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
 createServer().listen(Number(process.env.PORT)||3000,'0.0.0.0',()=>console.log('Advisor101 server ready'));
}
