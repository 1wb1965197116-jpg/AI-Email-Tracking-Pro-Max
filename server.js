require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const basicAuth = require('express-basic-auth');
const nodemailer = require('nodemailer');
const Database = require('better-sqlite3');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const app = express();
const port = Number(process.env.PORT || 3000);
const baseUrl = (process.env.APP_BASE_URL || 'http://localhost:' + port).replace(/\/$/, '');
const dbPath = process.env.DATABASE_PATH || './data/email-tracking.sqlite';
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(`
CREATE TABLE IF NOT EXISTS messages(
 id TEXT PRIMARY KEY, recipient TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL,
 provider TEXT NOT NULL, sent_at TEXT NOT NULL, status TEXT NOT NULL, tracking INTEGER NOT NULL DEFAULT 0,
 scheduled_at TEXT, sent_message_id TEXT
);
CREATE TABLE IF NOT EXISTS events(
 id INTEGER PRIMARY KEY AUTOINCREMENT, message_id TEXT NOT NULL, kind TEXT NOT NULL,
 happened_at TEXT NOT NULL, detail TEXT, automated INTEGER NOT NULL DEFAULT 0,
 FOREIGN KEY(message_id) REFERENCES messages(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS contacts(
 id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', email TEXT NOT NULL UNIQUE,
 company TEXT DEFAULT '', notes TEXT DEFAULT '', created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS templates(
 id TEXT PRIMARY KEY, name TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tracked_links(token TEXT PRIMARY KEY, message_id TEXT NOT NULL, url TEXT NOT NULL, FOREIGN KEY(message_id) REFERENCES messages(id) ON DELETE CASCADE);
CREATE INDEX IF NOT EXISTS idx_events_message ON events(message_id);
CREATE INDEX IF NOT EXISTS idx_messages_sent ON messages(sent_at);
`);
const now = () => new Date().toISOString();
const addEvent = db.prepare('INSERT INTO events(message_id,kind,happened_at,detail,automated) VALUES(?,?,?,?,?)');
const getMessage = db.prepare('SELECT * FROM messages WHERE id=?');
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '1mb' }));
app.use('/api', rateLimit({ windowMs: 60_000, max: 120, standardHeaders: true, legacyHeaders: false }));
app.get('/health', (_req,res) => res.json({ ok:true, app:'AI Email Tracking Pro Max', time:now() }));

// Public tracking endpoints use random message IDs. A pixel request is only an unconfirmed signal.
const gif = Buffer.from('R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=', 'base64');
app.get('/t/:id.gif', (req,res) => {
 const m = getMessage.get(req.params.id);
 if (m && m.tracking && m.status === 'sent') addEvent.run(m.id,'pixel_open',now(),'Tracking image requested; may be a proxy, cache or automated scanner.',0);
 res.set({ 'Content-Type':'image/gif', 'Cache-Control':'no-store, no-cache, must-revalidate, private', 'Pragma':'no-cache' }).send(gif);
});
app.get('/c/:token', (req,res) => {
 const link = db.prepare('SELECT * FROM tracked_links WHERE token=?').get(req.params.token);
 if (!link) return res.status(404).send('Tracking link not found');
 const m = getMessage.get(link.message_id);
 if (m && m.tracking && m.status === 'sent') addEvent.run(m.id,'link_click',now(),'Tracked link redirect; automated security scanning is possible.',0);
 return res.redirect(302, link.url);
});
console.log('Email sending: '+(process.env.RESEND_API_KEY ? 'Resend configured' : (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS && process.env.SMTP_FROM ? 'SMTP configured' : 'not configured')));
if (!process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD.length < 20) {
 console.error('ADMIN_PASSWORD must be set to a random value of at least 20 characters.');
 process.exit(1);
}
app.use(basicAuth({ authorizer:require('./auth')(process.env.ADMIN_USER || 'owner',process.env.ADMIN_PASSWORD), challenge:true, realm:'AI Email Tracking Pro Max', unauthorizedResponse:'Authentication required.' }));
app.use(express.static(path.join(__dirname,'public')));
app.use(require('./oauth-inbox'));

function smtpReady(){ return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS && process.env.SMTP_FROM); }
function mailProvider(){
 if (process.env.RESEND_API_KEY) return 'Resend';
 if (smtpReady()) return 'SMTP';
 throw new Error('Email sending is not configured. Add RESEND_API_KEY or SMTP_HOST, SMTP_USER, SMTP_PASS and SMTP_FROM to the server environment.');
}
async function deliverMail({to,subject,text,html}, provider){
 if (provider === 'Resend') {
  let response;
  try { response = await fetch('https://api.resend.com/emails', {
   signal:AbortSignal.timeout(20000), method:'POST', headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json'},
   body:JSON.stringify({from:process.env.RESEND_FROM || 'tracking@bnsownerfinance.com',to:[to],subject,text,html})
  }); } catch (error) { throw new Error('Resend request could not be confirmed: '+error.message+'. Check Resend before retrying to avoid duplicate emails.'); }
  const raw = await response.text();
  let result = {}; try { result = JSON.parse(raw); } catch {}
  if (!response.ok) throw new Error(result.message || raw || 'Resend request failed (HTTP '+response.status+')');
  if (!result.id) throw new Error('Resend returned success without a message ID; delivery is unconfirmed. Check Resend before retrying.');
  return {messageId:result.id};
 }
 const tx=nodemailer.createTransport({host:process.env.SMTP_HOST,port:Number(process.env.SMTP_PORT || 587),secure:String(process.env.SMTP_SECURE)==='true',auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS}});
 return tx.sendMail({from:process.env.SMTP_FROM,to,subject,text,html});
}
function htmlEscape(s){ return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
function trackedHtml(body,id,tracking){
 let safeBody = htmlEscape(body);
 if (tracking) {
  safeBody = safeBody.replace(/https?:\/\/[^\s<]+/g, raw => {
   const url = raw.replace(/&amp;/g,'&');
   const token = crypto.randomBytes(24).toString('hex');
   db.prepare('INSERT INTO tracked_links(token,message_id,url) VALUES(?,?,?)').run(token,id,url);
   return '<a href="' + baseUrl + '/c/' + token + '">' + raw + '</a>';
  });
 }
 let html = '<div style="white-space:pre-wrap;font-family:Arial,sans-serif">' + safeBody + '</div>';
 if (tracking) html += '<img src="' + baseUrl + '/t/' + id + '.gif" width="1" height="1" alt="" style="display:none">';
 return html;
}
async function sendMessage(data){
 const {to,subject,body,provider='SMTP',tracking=false,scheduledAt=null} = data;
 if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || !subject || !body) throw new Error('Enter a valid recipient, subject and message.');
 const id = crypto.randomUUID();
 if (scheduledAt && new Date(scheduledAt).getTime() > Date.now()+30000) {
  db.prepare('INSERT INTO messages(id,recipient,subject,body,provider,sent_at,status,tracking,scheduled_at) VALUES(?,?,?,?,?,?,?,?,?)')
   .run(id,to,subject,body,provider,now(),'scheduled',tracking?1:0,new Date(scheduledAt).toISOString());
  return {id,scheduled:true};
 }
 const mail = mailProvider();
 db.prepare('INSERT INTO messages(id,recipient,subject,body,provider,sent_at,status,tracking) VALUES(?,?,?,?,?,?,?,?)')
  .run(id,to,subject,body,provider,now(),'sending',tracking?1:0);
 try {
  const result = await deliverMail({to,subject,text:body,html:trackedHtml(body,id,tracking)},mail);
  db.prepare("UPDATE messages SET status='sent',sent_at=?,sent_message_id=? WHERE id=?").run(now(),result.messageId || null,id);
  addEvent.run(id,'sent',now(),'Accepted by configured '+(mail === 'SMTP' ? 'SMTP server' : 'Resend API'),0);
  return {id,scheduled:false};
 } catch(e) {
  db.prepare('DELETE FROM messages WHERE id=?').run(id);
  throw e;
 }
}
app.get('/api/settings',(_req,res)=>res.json({
 smtpConfigured:smtpReady(), smtpHost:process.env.SMTP_HOST || '', mailConfigured:Boolean(process.env.RESEND_API_KEY) || smtpReady(), mailProvider:process.env.RESEND_API_KEY ? 'Resend' : (smtpReady() ? 'SMTP' : null),
 aiConfigured:Boolean(process.env.OPENAI_API_KEY), aiModel:process.env.OPENAI_MODEL || 'gpt-4.1-mini',
 appBaseUrl:baseUrl, providers:[
  {id:'gmail',name:'Gmail',method:'OAuth 2.0 / Gmail API',status:'not_connected'},
  {id:'outlook',name:'Outlook / Hotmail',method:'Microsoft OAuth / Graph',status:'not_connected'},
  {id:'yahoo',name:'Yahoo',method:'Provider-approved SMTP or OAuth',status:'smtp_configured'},
  {id:'icloud',name:'iCloud / Apple Mail',method:'App-specific password SMTP',status:'smtp_configured'},
  {id:'other',name:'Other email services',method:'Custom SMTP',status:'smtp_configured'}
 ]
}));
app.get('/api/summary',(_req,res)=>{
 const total=db.prepare("SELECT count(*) n FROM messages WHERE status='sent'").get().n;
 const scheduled=db.prepare("SELECT count(*) n FROM messages WHERE status='scheduled'").get().n;
 const opened=db.prepare("SELECT count(DISTINCT message_id) n FROM events WHERE kind='pixel_open'").get().n;
 const clicks=db.prepare("SELECT count(DISTINCT message_id) n FROM events WHERE kind='link_click'").get().n;
 const replies=db.prepare("SELECT count(DISTINCT message_id) n FROM events WHERE kind='reply'").get().n;
 res.json({total,scheduled,opened,clicks,replies});
});
app.get('/api/messages',(req,res)=>{
 const q=String(req.query.q || '').trim();
 const rows=q ? db.prepare("SELECT * FROM messages WHERE recipient LIKE ? OR subject LIKE ? ORDER BY COALESCE(scheduled_at,sent_at) DESC LIMIT 500").all('%'+q+'%','%'+q+'%') : db.prepare('SELECT * FROM messages ORDER BY COALESCE(scheduled_at,sent_at) DESC LIMIT 500').all();
 const ids=rows.map(x=>x.id);
 const events=ids.length?db.prepare('SELECT * FROM events WHERE message_id IN ('+ids.map(()=>'?').join(',')+') ORDER BY happened_at ASC').all(...ids):[];
 res.json(rows.map(m=>({...m,events:events.filter(e=>e.message_id===m.id)})));
});
app.post('/api/send',async(req,res)=>{
 try { const result=await sendMessage(req.body||{}); res.json({ok:true,...result}); }
 catch(e){res.status(400).json({error:e.message});}
});
app.post('/api/ai/draft',async(req,res)=>{
 if(!process.env.OPENAI_API_KEY) return res.status(503).json({error:'AI is not connected. Add OPENAI_API_KEY to the server environment.'});
 const {task='write',to='',subject='',body='',tone='professional',context=''}=req.body||{};
 const prompt='You are an email writing assistant. Create a concise, useful email draft. Task: '+task+'. Recipient: '+to+'. Existing subject: '+subject+'. Existing message/context: '+body+'. Additional context: '+context+'. Tone: '+tone+'. Return JSON with subject and body only.';
 try {
  const r=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:'Bearer '+process.env.OPENAI_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({model:process.env.OPENAI_MODEL || 'gpt-4.1-mini',input:prompt})});
  const j=await r.json(); if(!r.ok) throw new Error(j.error?.message || 'AI request failed');
  const output=j.output_text || (j.output||[]).flatMap(x=>x.content||[]).map(x=>x.text||'').join('');
  let parsed; try{parsed=JSON.parse(output)}catch{parsed={subject:subject || 'Follow-up',body:output}}
  res.json({subject:parsed.subject || subject,body:parsed.body || output});
 } catch(e){res.status(502).json({error:e.message});}
});
app.get('/api/contacts',(_req,res)=>res.json(db.prepare('SELECT * FROM contacts ORDER BY name,email').all()));
app.post('/api/contacts',(req,res)=>{
 const {name='',email='',company='',notes=''}=req.body||{};
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({error:'Enter a valid email address.'});
 try{const id=crypto.randomUUID();db.prepare('INSERT INTO contacts(id,name,email,company,notes,created_at) VALUES(?,?,?,?,?,?)').run(id,name,email,company,notes,now());res.json({ok:true,id});}
 catch(e){res.status(409).json({error:'That email address already exists.'});}
});
app.delete('/api/contacts/:id',(req,res)=>{db.prepare('DELETE FROM contacts WHERE id=?').run(req.params.id);res.json({ok:true});});
app.get('/api/templates',(_req,res)=>res.json(db.prepare('SELECT * FROM templates ORDER BY name').all()));
app.post('/api/templates',(req,res)=>{
 const {id,name,subject='',body=''}=req.body||{};
 if(!name||!body)return res.status(400).json({error:'Template name and message are required.'});
 const key=id||crypto.randomUUID();
 db.prepare('INSERT INTO templates(id,name,subject,body,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,subject=excluded.subject,body=excluded.body,updated_at=excluded.updated_at').run(key,name,subject,body,now());
 res.json({ok:true,id:key});
});
app.delete('/api/templates/:id',(req,res)=>{db.prepare('DELETE FROM templates WHERE id=?').run(req.params.id);res.json({ok:true});});
app.get('/api/export.csv',(_req,res)=>{
 const rows=db.prepare('SELECT m.*, (SELECT count(*) FROM events e WHERE e.message_id=m.id AND e.kind="pixel_open") opens, (SELECT count(*) FROM events e WHERE e.message_id=m.id AND e.kind="link_click") clicks, (SELECT count(*) FROM events e WHERE e.message_id=m.id AND e.kind="reply") replies FROM messages m ORDER BY sent_at DESC').all();
 const cell=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
 const csv=['id,recipient,subject,provider,status,sent_at,scheduled_at,tracking,open_signals,link_clicks,replies',...rows.map(r=>[r.id,r.recipient,r.subject,r.provider,r.status,r.sent_at,r.scheduled_at,r.tracking,r.opens,r.clicks,r.replies].map(cell).join(','))].join('\r\n');
 res.set({'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="email-activity.csv"'}).send(csv);
});
app.post('/api/demo',(_req,res)=>{
 const id=crypto.randomUUID(); const sent=new Date(Date.now()-3*3600000).toISOString();
 db.prepare('INSERT INTO messages(id,recipient,subject,body,provider,sent_at,status,tracking) VALUES(?,?,?,?,?,?,?,?)').run(id,'sample@example.com','Project proposal and next steps','Hello, here is the proposal for your review.','Demo',sent,'sent',1);
 addEvent.run(id,'sent',sent,'Sample activity only',0);addEvent.run(id,'pixel_open',new Date(Date.now()-2*3600000).toISOString(),'Sample open signal; not a real recipient event.',0);
 res.json({ok:true});
});
app.delete('/api/messages/:id',(req,res)=>{db.prepare('DELETE FROM events WHERE message_id=?').run(req.params.id);db.prepare('DELETE FROM messages WHERE id=?').run(req.params.id);res.json({ok:true});});
let scheduledRunning=false;
async function processScheduled(){
 if(scheduledRunning) return;
 scheduledRunning=true;
 try {
 const due=db.prepare("SELECT * FROM messages WHERE status='scheduled' AND scheduled_at<=? LIMIT 10").all(now());
 for(const m of due){
  try{
   const mail=mailProvider();const result=await deliverMail({to:m.recipient,subject:m.subject,text:m.body,html:trackedHtml(m.body,m.id,Boolean(m.tracking))},mail);
   db.prepare("UPDATE messages SET status='sent',sent_at=?,sent_message_id=?,scheduled_at=NULL WHERE id=?").run(now(),result.messageId||null,m.id);
   addEvent.run(m.id,'sent',now(),'Scheduled message accepted by configured '+(mail === 'SMTP' ? 'SMTP server' : 'Resend API'),0);
  }catch(e){db.prepare("UPDATE messages SET status='failed' WHERE id=?").run(m.id);addEvent.run(m.id,'send_failed',now(),e.message,0);}
 }
 } finally { scheduledRunning=false; }
}
setInterval(()=>processScheduled().catch(e=>console.error('Scheduled sender error:',e.message)),30000).unref();
app.use('/api/v2', require('./v2'));
app.get('*',(_req,res)=>res.sendFile(path.join(__dirname,'public','index.html')));
app.listen(port,()=>console.log('AI Email Tracking Pro Max listening on '+port));
