const { test, before, after } = require("node:test")
const assert = require("node:assert/strict")
const { PGlite } = require("@electric-sql/pglite")
const { readFileSync } = require("node:fs")

const db = new PGlite()
const id = n => "00000000-0000-0000-0000-" + String(n).padStart(12,"0")
const [actor, other, company, department, room] = [1,2,3,4,5].map(id)
before(async () => {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema supabase_migrations;
    create table supabase_migrations.schema_migrations(version text,name text);
    insert into supabase_migrations.schema_migrations values('20261218163513','atlas_demo_policy_compatibility');
    create schema auth;
    create function auth.uid() returns uuid language sql as $$ select '${actor}'::uuid $$;
    create table profiles(id uuid,role text,department_id uuid,company_id uuid,full_name text,email text,avatar_url text);
    insert into profiles values ('${actor}','user','${department}','${company}','Ana',null,null),
      ('${other}','user',null,'${company}','Luis',null,null);
    create table departments(id uuid,name text);
    insert into departments values ('${department}','Ventas');
    create table companies(id uuid,name text,code text,color text);
    create table documents(id uuid,title text,description text,document_number text,created_at timestamp,
      status text,created_by uuid,current_department_id uuid,company_id uuid);
    insert into documents select md5(n::text)::uuid,'Doc','Texto '||n,n::text,'2026-12-01','pending','${other}',
      '${department}','${company}' from generate_series(1,1011) n;
    insert into documents values
      ('${id(8)}','Historial',null,'X','2026-02-01','pending','${other}',null,'${company}'),
      ('${id(9)}','Oculto',null,'X','2026-01-01','pending','${other}',null,'${company}'),
      ('${id(10)}','Otra empresa',null,'X','2026-01-01','pending','${actor}',null,'${other}'),
      ('${id(11)}','Otro año',null,'X','2027-01-01','pending','${actor}',null,'${company}');
    create table document_movements(document_id uuid,from_department_id uuid,to_department_id uuid,created_at timestamp);
    insert into document_movements values ('${id(8)}','${department}',null,'2026-02-02'),
      (md5('1')::uuid,null,'${department}','2026-12-17');
    create table attendance(id uuid,user_id uuid,company_id uuid,attendance_date date,check_in_time timestamp,
      check_out_time timestamp,lunch_start_time timestamp,lunch_end_time timestamp,is_late boolean,
      late_minutes int,worked_hours numeric,check_in_location text,check_out_location text,notes text);
    insert into attendance(id,user_id,company_id,attendance_date)
      select md5(n::text)::uuid,'${actor}','${company}','2026-12-01' from generate_series(1,1003) n;
    create table notifications(id uuid,user_id uuid,company_id uuid,read boolean,created_at timestamp);
    insert into notifications select md5(n::text)::uuid,'${actor}','${company}',n%2=0,now() from generate_series(1,103) n;
    insert into notifications values(gen_random_uuid(),'${other}','${company}',false,now()),
      (gen_random_uuid(),'${actor}','${other}',false,now());
    create table chat_participants(conversation_id uuid,user_id uuid,is_active boolean,last_read_at timestamp);
    create table chat_conversations(id uuid,created_at timestamp,last_message_at timestamp);
    create table chat_conversation_deletions(conversation_id uuid,user_id uuid);
    create table chat_messages(id uuid,conversation_id uuid,sender_id uuid,created_at timestamp);
    insert into chat_conversations values ('${room}','2026-01-01','2026-01-04'),
      ('${id(6)}',now(),now()),('${id(7)}',now(),now());
    insert into chat_participants values ('${room}','${actor}',true,'2026-01-02'),('${room}','${other}',true,null),
      ('${id(6)}','${actor}',false,null),('${id(7)}','${actor}',true,null);
    insert into chat_conversation_deletions values ('${id(7)}','${actor}');
    insert into chat_messages values(gen_random_uuid(),'${room}','${other}','2026-01-02'),
      (gen_random_uuid(),'${room}','${actor}','2026-01-03'),(gen_random_uuid(),'${room}','${other}','2026-01-04');
  `)
  await db.exec(readFileSync("database/20261219170544_atlas_edu_activity_reads.sql","utf8"))
})
after(() => db.close())
async function rpc(name,...args) {
  const params = args.map((_,i)=>"$"+(i+1)).join(",")
  return (await db.query(`select atlas_${name}(${params}) result`,args)).rows[0].result
}

test("Documentos conserva el acceso histórico, el semáforo y los indicadores anuales", async () => {
  const page = (filters,n=1) => rpc("documents_page",company,2026,
    JSON.stringify({urgentBefore:"2026-12-16",...filters}),n,9)
  const last = await page({},999)
  assert.equal(last.total,1012)
  assert.equal(last.page,113)
  assert.equal(last.rows.length,4)
  assert.equal(last.stats.urgent,1010)
  assert.equal((await page({status:"urgent"})).total,1010)
  assert.equal((await page({search:"HISTORIAL"})).total,1)
  assert.equal((await page({search:"texto 1011"})).total,1)
  assert.equal((await page({start:"2026-02-01",end:"2026-02-01"})).total,1)
  assert.equal((await page({status:"completed"})).stats.pending,1012)
})
test("Asistencia conserva el período completo y une el departamento",async()=>{
  const rows = []
  for(const offset of [0,500,1000]) rows.push(...await rpc("attendance_batch",company,"2026-12-01","2026-12-01",offset))
  assert.equal(new Set(rows.map(r=>r.id)).size,1003)
  assert.equal(rows[0].profiles.departments.name,"Ventas")
  assert.deepEqual(await rpc("attendance_batch",other,"2026-12-01","2026-12-01",0),[])
})
test("Notificaciones respeta usuario, empresa, pestaña y última página",async()=>{
  const r = await rpc("notification_page",company,"unread",4)
  assert.deepEqual(r.counts,{all:103,read:51,unread:52})
  assert.equal(r.page,3)
  assert.equal(r.rows.length,2)
  assert.ok(r.rows.every(n=>!n.read && n.user_id===actor))
  assert.equal((await rpc("notification_page",null,"all",1)).counts.all,104)
})
test("Chat excluye bajas y eliminaciones y no suma mensajes propios o ya leídos",async()=>{
  const rows = await rpc("chat_inbox",actor)
  assert.equal(rows.length,1)
  assert.equal(rows[0].participants.length,2)
  assert.equal(rows[0].unread_count,1)
  assert.equal(rows[0].last_message.sender.full_name,"Luis")
  assert.deepEqual(await rpc("chat_inbox",id(100)),[])
  await assert.rejects(db.exec("set role authenticated; select atlas_chat_inbox(null)"),/permission denied/)
  await db.exec("reset role")
})
