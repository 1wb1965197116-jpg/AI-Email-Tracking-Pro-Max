const express=require('express');
const Database=require('better-sqlite3');
const crypto=require('crypto');
const path=require('path');
const fs=require('fs');
const router=express.Router();
const dbPath=process.env.DATABASE_PATH||'./data/email-tracking.sqlite';
fs.mkdirSync(path.dirname(dbPath),{recursive:true});
const db=new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(`
CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY,title TEXT NOT NULL,description TEXT DEFAULT '',due_at TEXT,priority TEXT DEFAULT 'normal',status TEXT DEFAULT 'open',message_id TEXT,created_at TEXT NOT NULL,completed_at TEXT);
CREATE TABLE IF NOT EXISTS contact_notes(id TEXT PRIMARY KEY,contact_id TEXT NOT NULL,note TEXT NOT NULL,created_at TEXT NOT NULL,FOREIGN KEY(contact_id) REFERENCES contacts(id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS followup_rules(id TEXT PRIMARY KEY,name TEXT NOT NULL,delay_days INTEGER NOT NULL DEFAULT 2,second_delay_days INTEGER DEFAULT 5,enabled INTEGER NOT NULL DEFAULT 0,auto_send INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audit_log(id INTEGER PRIMARY KEY AUTOINCREMENT,action TEXT NOT NULL,detail TEXT,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS user_preferences(key TEXT PRIMARY KEY,value TEXT NOT NULL,updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_tasks_status_due ON tasks(status,due_at);
`);
const now=()=>new Date().toISOString();
const audit=db.prepare('INSERT INTO audit_log(action,detail,created_at) VALUES(?,?,?)');
router.use(express.json({limit:'1mb'}));
router.get('/status',(_q,res)=>res.json({version:'2.0',modules:{tasks:true,crmNotes:true,followupRules:true,commandCenter:true,auditLog:true,reporting:true},mailbox:{gmail:'oauth_required',microsoft:'oauth_required',yahoo:'smtp_only_until_oauth',icloud:'smtp_only_until_oauth'},automation:{default:'draft_only',autoSendEnabled:false}}));
router.post('/command', (req,res)=>{
 const command=String(req.body.command||'').trim(); if(!command)return res.status(400).json({error:'Enter a command.'});
 const q=command.toLowerCase();let messages=[],contacts=[],tasks=[];
 if(/unanswered|haven.t replied|no reply|follow.?up|waiting/.test(q)){
  messages=db.prepare("SELECT m.* FROM messages m WHERE m.status='sent' AND NOT EXISTS(SELECT 1 FROM events e WHERE e.message_id=m.id AND e.kind='reply') ORDER BY m.sent_at DESC LIMIT 100").all();
 }else if(/money|owed|invoice|payment|receipt|amazon/.test(q)){
  messages=db.prepare("SELECT * FROM messages WHERE recipient LIKE ? OR subject LIKE ? ORDER BY sent_at DESC LIMIT 100").all('%'+(q.includes('amazon')?'amazon':'payment')+'%','%'+(q.includes('amazon')?'amazon':'invoice')+'%');
 }else{
  messages=db.prepare('SELECT * FROM messages WHERE recipient LIKE ? OR subject LIKE ? ORDER BY sent_at DESC LIMIT 100').all('%'+command+'%','%'+command+'%');
  contacts=db.prepare('SELECT * FROM contacts WHERE name LIKE ? OR email LIKE ? OR company LIKE ? LIMIT 100').all('%'+command+'%','%'+command+'%','%'+command+'%');
 }
 tasks=db.prepare("SELECT * FROM tasks WHERE status='open' ORDER BY CASE priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END,due_at LIMIT 50").all();
 audit.run('command_center',command,now());
 res.json({command,results:{messages,contacts,tasks},notice:'Results are limited to data currently stored in this app. Connect and authorize mailbox providers for a true unified inbox and incoming-reply detection.'});
});
router.get('/tasks',(_q,res)=>res.json(db.prepare('SELECT * FROM tasks ORDER BY CASE status WHEN \'open\' THEN 0 ELSE 1 END,COALESCE(due_at,created_at)').all()));
// Export a task for import into a calendar. This does not sync calendars.
router.get('/tasks/:id/calendar.ics',(req,res)=>{
 const t=db.prepare('SELECT * FROM tasks WHERE id=?').get(req.params.id);
 if(!t)return res.status(404).json({error:'Task not found.'});
 const d=new Date(t.due_at||''); if(!t.due_at||!Number.isFinite(d.getTime()))return res.status(400).json({error:'Add a due date before exporting to a calendar.'});
 const esc=x=>String(x||'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');
 const stamp=x=>x.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//AI Email Tracking Pro Max//Tasks//EN','BEGIN:VEVENT','UID:'+t.id+'@ai-email-tracking','DTSTAMP:'+stamp(new Date()),'DTSTART:'+stamp(d),'SUMMARY:'+esc(t.title),'DESCRIPTION:'+esc(t.description),'END:VEVENT','END:VCALENDAR',''];
 res.set({'Content-Type':'text/calendar; charset=utf-8','Content-Disposition':'attachment; filename="task.ics"','Cache-Control':'no-store'}).send(lines.join('\r\n'));
});
router.post('/tasks',(req,res)=>{const {title,description='',due_at=null,priority='normal',message_id=null}=req.body||{};if(!title)return res.status(400).json({error:'Task title is required.'});const id=crypto.randomUUID();db.prepare('INSERT INTO tasks(id,title,description,due_at,priority,status,message_id,created_at) VALUES(?,?,?,?,?,?,?,?)').run(id,title,description,due_at,priority,'open',message_id,now());audit.run('task_created',title,now());res.json({ok:true,id});});
router.patch('/tasks/:id',(req,res)=>{const task=db.prepare('SELECT * FROM tasks WHERE id=?').get(req.params.id);if(!task)return res.status(404).json({error:'Task not found.'});const status=req.body.status==='completed'?'completed':'open';db.prepare('UPDATE tasks SET status=?,completed_at=? WHERE id=?').run(status,status==='completed'?now():null,req.params.id);audit.run('task_status',req.params.id+':'+status,now());res.json({ok:true});});
router.delete('/tasks/:id',(req,res)=>{db.prepare('DELETE FROM tasks WHERE id=?').run(req.params.id);audit.run('task_deleted',req.params.id,now());res.json({ok:true});});
router.get('/followups',(_q,res)=>res.json(db.prepare('SELECT * FROM followup_rules ORDER BY created_at').all()));
router.post('/followups',(req,res)=>{const {name='No-reply follow-up',delay_days=2,second_delay_days=5,enabled=false}=req.body||{};const id=crypto.randomUUID();db.prepare('INSERT INTO followup_rules(id,name,delay_days,second_delay_days,enabled,auto_send,created_at) VALUES(?,?,?,?,?,0,?)').run(id,name,Math.max(1,Math.min(60,Number(delay_days)||2)),Math.max(1,Math.min(90,Number(second_delay_days)||5)),enabled?1:0,now());audit.run('followup_rule_created',name,now());res.json({ok:true,id,auto_send:false});});
router.patch('/followups/:id',(req,res)=>{const enabled=req.body.enabled?1:0;db.prepare('UPDATE followup_rules SET enabled=?,auto_send=0 WHERE id=?').run(enabled,req.params.id);audit.run('followup_rule_updated',req.params.id+':'+enabled,now());res.json({ok:true,auto_send:false});});
router.delete('/followups/:id',(req,res)=>{db.prepare('DELETE FROM followup_rules WHERE id=?').run(req.params.id);res.json({ok:true});});
router.get('/report',(_q,res)=>{const totals=db.prepare("SELECT status,count(*) count FROM messages GROUP BY status").all();const kinds=db.prepare("SELECT kind,count(*) count FROM events GROUP BY kind").all();const tasks=db.prepare("SELECT status,count(*) count FROM tasks GROUP BY status").all();res.json({generated_at:now(),messages:totals,events:kinds,tasks,trackingDisclaimer:'Pixel and link events are unconfirmed technical signals, not proof of human engagement.'});});
router.get('/audit',(_q,res)=>res.json(db.prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT 200').all()));
router.get('/notes/:contactId', (req,res)=>{if(!db.prepare('SELECT id FROM contacts WHERE id=?').get(req.params.contactId))return res.status(404).json({error:'Contact not found.'});res.json(db.prepare('SELECT * FROM contact_notes WHERE contact_id=? ORDER BY created_at DESC').all(req.params.contactId));});
router.post('/notes/:contactId',(req,res)=>{const note=String(req.body.note||'').trim();if(!note)return res.status(400).json({error:'Note is required.'});const id=crypto.randomUUID();try{db.prepare('INSERT INTO contact_notes(id,contact_id,note,created_at) VALUES(?,?,?,?)').run(id,req.params.contactId,note,now());audit.run('contact_note_added',req.params.contactId,now());res.json({ok:true,id});}catch(e){res.status(404).json({error:'Contact not found.'});}});
router.get('/preferences',(_q,res)=>{const rows=db.prepare('SELECT key,value FROM user_preferences').all();res.json(Object.fromEntries(rows.map(x=>[x.key,x.value])));});
router.put('/preferences',(req,res)=>{for(const [key,value] of Object.entries(req.body||{})){if(!/^(notifications|retention_days|language|timezone|digest_enabled)$/.test(key))continue;db.prepare('INSERT INTO user_preferences(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at').run(key,String(value),now());}audit.run('preferences_updated','Owner preferences updated',now());res.json({ok:true});});
router.post('/messages/:id/reply-event',(req,res)=>{const m=db.prepare('SELECT id FROM messages WHERE id=?').get(req.params.id);if(!m)return res.status(404).json({error:'Message not found.'});db.prepare('INSERT INTO events(message_id,kind,happened_at,detail,automated) VALUES(?,?,?,?,0)').run(m.id,'reply',now(),String(req.body.detail||'Reply manually recorded by owner'));audit.run('reply_manually_recorded',m.id,now());res.json({ok:true,source:'manual'});});
module.exports=router;
