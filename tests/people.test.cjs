const { test, before, after } = require("node:test")
const assert = require("node:assert/strict")
const { PGlite } = require("@electric-sql/pglite")
const { readFileSync } = require("node:fs")

const db = new PGlite()
const id = n => "00000000-0000-0000-0000-" + String(n).padStart(12,"0")
const [actor,company,other] = [1,2,3].map(id)
before(async()=>{
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema supabase_migrations;
    create table supabase_migrations.schema_migrations(version text,name text);
    insert into supabase_migrations.schema_migrations values('20261218163513','atlas_demo_policy_compatibility');
    create schema auth;
    create function auth.uid() returns uuid language sql as $$ select '${actor}'::uuid $$;
    create table companies(id uuid primary key,name text,code text,color text);
    insert into companies values ('${company}','Empresa A','ABC',null),('${other}','Empresa B','XYZ',null);
    create table departments(id uuid primary key,name text,description text,company_id uuid,color text,created_at timestamp);
    insert into departments select md5(n::text)::uuid,'Ventas','Área '||n,'${company}',null,now() from generate_series(1,52) n;
    insert into departments values ('${other}','Compras',null,'${other}',null,now());
    create table profiles(id uuid primary key,role text,department_id uuid,company_id uuid,full_name text,email text,
      avatar_url text,created_at timestamp,phone text);
    insert into profiles values ('${actor}','admin',null,'${company}','Admin',null,null,now(),null),
      ('${other}','user','${other}','${other}','Otro',null,null,now(),null);
    insert into profiles select md5(n::text)::uuid,'user',md5('1')::uuid,'${company}','Nombre','correo-'||n,null,now(),null
      from generate_series(1,1203) n;
    create table hr_employee_details(id uuid primary key,status text,job_title text,start_date date,
      salary_amount numeric,bank_account_number text);
    insert into hr_employee_details values(md5('1')::uuid,'on_leave','Analista',current_date,500,'prueba'),
      (md5('2')::uuid,'terminated',null,null,null,null);
    create table hr_documents(id uuid,profile_id uuid,name text,created_at timestamp);
    insert into hr_documents select gen_random_uuid(),'${actor}',n::text,timestamp '2026-01-01'+n*interval '1 day'
      from generate_series(1,8) n;
    create table attendance(attendance_date date,is_late boolean);
    set timezone='America/Lima';
    insert into attendance values(current_date,true),(current_date,false),(current_date-4,true),(current_date-5,true);
  `)
  await db.exec(readFileSync("database/20261219171925_atlas_edu_people_reads.sql","utf8"))
})
after(()=>db.close())
async function read(name,...args) {
  const params=args.map((_,i)=>"$"+(i+1)).join(",")
  return (await db.query(`select atlas_${name}(${params}) result`,args)).rows[0].result
}
test("RR. HH. completa cinco días de Lima y limita los documentos recientes", async()=>{
  const data=await read("hr_summary")
  assert.equal(data.activeEmployees,1205)
  assert.deepEqual(data.days.map(d=>d.present),[1,0,0,0,2])
  assert.deepEqual(data.days.map(d=>d.late),[1,0,0,0,1])
  assert.deepEqual(data.documents.map(f=>f.name),["8","7","6","5","4"])
})
test("Personal excluye perfiles sin departamento, filtra estados y omite detalles privados", async()=>{
  const page=(n,term="",status="all")=>read("personnel_page",company,term,n,status)
  const last=await page(100)
  assert.equal(last.page,49)
  assert.equal(last.rows.length,3)
  const leave=await page(1,"VENTAS","on_leave")
  assert.equal(leave.total,1)
  assert.deepEqual(leave.stats,{total:1203,active:1201,onLeave:1,terminated:1})
  assert.deepEqual(Object.keys(leave.rows[0].hr_employee_details).sort(),["job_title","start_date","status"])
  assert.equal(leave.rows[0].hr_employee_details.job_title,"Analista")
  assert.equal((await page(1,"CORREO-1203")).total,1)
  assert.equal((await page(1,"Compras")).total,0)
  assert.equal((await page(1,"%")).total,0)
})
test("Departamentos preserva recuentos de grupo incluso cuando la página está incompleta",async()=>{
  const pages=[]
  for (let i=1;i<=3;i++) pages.push(...(await read("departments_page",company,"",i)).rows)
  assert.ok(pages.every(row=>row.groupTotal===52))
  assert.equal(new Set(pages.map(row=>row.id)).size,52)
  assert.equal(pages.reduce((n,row)=>n+row.userCount,0),1203)
  assert.equal((await read("departments_page",null,"",1)).total,53)
  assert.equal((await read("departments_page",company,"área 52",1)).total,1)
})
test("Usuarios mantiene búsquedas, empresa y orden estable con fechas repetidas",async()=>{
  const page=(company,q,n=1)=>read("users_page",company,q,n)
  assert.equal((await page(null,"xyz")).total,1)
  assert.equal((await page(company,"XYZ")).total,0)
  assert.equal((await page(company,"Empresa A")).total,1204)
  assert.equal((await page(company,"Ventas")).total,1203)
  const ids=new Set()
  for(let n=1;n<=49;n++) for(const row of (await page(company,"",n)).rows) ids.add(row.id)
  assert.equal(ids.size,1204)
})
test("Soporte solo administra usuarios y un perfil común no obtiene los listados administrativos",async()=>{
  await db.exec("begin")
  try {
    await db.query("update profiles set role='support' where id=$1",[actor])
    assert.equal((await read("users_page",company,"",1)).total,1204)
    assert.equal(await read("departments_page",company,"",1),null)
    await db.query("update profiles set role='user' where id=$1",[actor])
    assert.equal(await read("users_page",company,"",1),null)
    assert.equal(await read("departments_page",company,"",1),null)
  } finally {await db.exec("rollback")}
})
