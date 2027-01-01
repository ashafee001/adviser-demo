import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from './server.js';
test('dashboard authentication and live workflow response handling',async()=>{
 const env={APP_ACCESS_PASSWORD:'test',DIFY_COURSES_KEY:'courses',DIFY_STUDENT_KEY:'student',DIFY_ELIGIBILITY_KEY:'elig'};
 const requests=[];
 const fetcher=async(url,opt)=>{
  requests.push(JSON.parse(opt.body));
  let key=opt.headers.Authorization.split(' ')[1];
  let result=key==='courses'?[{course_code:'CS101',course_name:'Programming I',prerequisite:''}]:key==='student'?{student_id:'250002',name:'Omar Hassan',completed_courses:'CS101;CS102;MATH101'}:{student_id:'250002',results:[{code:'CS101',name:'Programming I',status:'already_completed',missing_prerequisites:[]}]};
  return new Response(JSON.stringify({data:{status:'succeeded',outputs:{result:JSON.stringify(result)}}}),{headers:{'Content-Type':'application/json'}});
 };
 const server=createServer(env,fetcher);
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const base='http://127.0.0.1:'+server.address().port;
  const headers={Authorization:'Basic '+Buffer.from('advisor:test').toString('base64')};
  assert.equal((await fetch(base+'/')).status,401);
  assert.equal((await fetch(base+'/',{headers})).status,200);
  assert.equal((await (await fetch(base+'/api/students',{headers})).json()).students.length,3);
  assert.equal((await (await fetch(base+'/api/courses',{headers})).json()).courses[0].course_code,'CS101');
  const student=(await (await fetch(base+'/api/student?id=250002',{headers})).json()).student;
  assert.equal(student.name,'Omar Hassan');
  assert.deepEqual(student.completed_courses,['CS101','CS102','MATH101']);
  assert.equal((await (await fetch(base+'/api/eligibility?id=250002',{headers})).json()).results[0].status,'already_completed');
  assert.equal((await fetch(base+'/api/student?id=999999',{headers})).status,404);
  assert.deepEqual(requests.map(x=>x.inputs),[{}, {student_id:'250002'}, {student_id:'250002'}]);
 }finally{await new Promise(resolve=>server.close(resolve))}
});
test('a failed eligibility request does not prevent retrieving completed courses',async()=>{
 const env={APP_ACCESS_PASSWORD:'test',DIFY_STUDENT_KEY:'student',DIFY_ELIGIBILITY_KEY:'elig'};
 const fetcher=async(url,opt)=>{
  if(opt.headers.Authorization==='Bearer elig') return new Response('{}',{status:403});
  return new Response(JSON.stringify({data:{status:'succeeded',outputs:{result:JSON.stringify({student_id:'250001',name:'Mona Ali',completed_courses:'CS101;MATH101'})}}}),{headers:{'Content-Type':'application/json'}});
 };
 const server=createServer(env,fetcher);
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const base='http://127.0.0.1:'+server.address().port;
  const headers={Authorization:'Basic '+Buffer.from('advisor:test').toString('base64')};
  const failure=await fetch(base+'/api/eligibility?id=250001',{headers});
  assert.equal(failure.status,502);
  assert.match((await failure.json()).error,/check_eligibility failed \(Dify HTTP 403\)/);
  const finished=await fetch(base+'/api/student?id=250001',{headers});
  assert.equal(finished.status,200);
  assert.deepEqual((await finished.json()).student.completed_courses,['CS101','MATH101']);
 }finally{await new Promise(resolve=>server.close(resolve))}
});
