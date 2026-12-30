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
const baseUrl = (process.env.APP_BASE_URL || `http://localhost:${port}`).replace(/\/$/, '');
const dbPath = process.env.DATABASE_PATH || './data/email-tracking.sqlite';
fs.mkdirSync(path.dirname(dbPath), {recursive:true});
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.exec(`
CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY, recipient TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL, provider TEXT NOT NULL, sent_at TEXT NOT NULL, status TEXT NOT NULL, tracking INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT, message_id TEXT NOT NULL, kind TEXT NOT NULL, happened_at TEXT NOT NULL, detail TEXT, automated INTEGER NOT NULL DEFAULT 0, FOREIGN KEY(message_id) REFERENCES messages(id));
`);
app.use(helmet({contentSecurityPolicy:false}));
app.use(express.json({limit:'1mb'}));
app.use('/api', rateLimit({windowMs:60_000,max:120,standardHeaders:true,legacyHeaders:false}));
const now = () => new Date().toISOString();
const addEvent = db.prepare('INSERT INTO events(message_id,kind,happened_at,detail,automated) VALUES(?,?,?,?,?)');
const getMessage = db.prepare('SELECT * FROM messages WHERE id=?');

app.get('/health', (_req,res)=>res.json({ok:true,app:'AI Email Tracking Pro Max'}));
// Public, unguessable per-message pixel endpoint must remain reachable by mail clients.
const gif=Buffer.from('R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=','base64');
app.get('/t/:id.gif',(req,res)=>{
 const m=getMessage.get(req.params.id);
 if(m&&m.tracking) addEvent.run(m.id,'pixel_open',now(),'Tracking image requested; may be a proxy, cache or automated scanner.',0);
 res.set({'Content-Type':'image/gif','Cache-Control':'no-store, no-cache, must-revalidate, private','Pragma':'no-cache'}).send(gif);
});
if (!process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD.length < 20) {
  console.error('ADMIN_PASSWORD must be set to a random value of at least 20 characters.');
  process.exit(1);
}
app.use(basicAuth({ users: { [process.env.ADMIN_USER || 'owner']: process.env.ADMIN_PASSWORD }, challenge: true, realm: 'AI Email Tracking Pro Max', unauthorizedResponse: 'Authentication required.' }));
app.use(express.static(path.join(__dirname,'public')));

app.get('/api/messages', (_req,res)=>{
 const rows=db.prepare('SELECT * FROM messages ORDER BY sent_at DESC LIMIT 300').all();
 const events=db.prepare('SELECT * FROM events ORDER BY happened_at ASC').all();
 res.json(rows.map(m=>({...m,events:events.filter(e=>e.message_id===m.id)})));
});
app.get('/api/summary', (_req,res)=>{
 const total=db.prepare('SELECT count(*) n FROM messages').get().n;
 const opened=db.prepare("SELECT count(DISTINCT message_id) n FROM events WHERE kind='pixel_open'").get().n;
 const clicks=db.prepare("SELECT count(DISTINCT message_id) n FROM events WHERE kind='link_click' AND automated=0").get().n;
 const replies=db.prepare("SELECT count(DISTINCT message_id) n FROM events WHERE kind='reply'").get().n;
 res.json({total,opened,clicks,replies});
});
app.post('/api/send', async (req,res)=>{
 const {to,subject,body,provider='SMTP',tracking=false}=req.body||{};
 if(!to||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)||!subject||!body) return res.status(400).json({error:'Enter a valid recipient, subject and message.'});
 if(!process.env.SMTP_HOST||!process.env.SMTP_USER||!process.env.SMTP_PASS||!process.env.SMTP_FROM) return res.status(503).json({error:'Email sending is not connected yet. Configure SMTP credentials in the server environment. OAuth integrations are a later phase.'});
 const id=crypto.randomUUID();
 const pixel=tracking?`<img src="${baseUrl}/t/${id}.gif" width="1" height="1" alt="" style="display:none">`:'';
 const html=`<div>${String(body).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\n/g,'<br>')}</div>${pixel}`;
 try {
  const transport=nodemailer.createTransport({host:process.env.SMTP_HOST,port:Number(process.env.SMTP_PORT||587),secure:String(process.env.SMTP_SECURE)==='true',auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS}});
  await transport.sendMail({from:process.env.SMTP_FROM,to,subject,text:body,html});
  db.prepare('INSERT INTO messages(id,recipient,subject,body,provider,sent_at,status,tracking) VALUES(?,?,?,?,?,?,?,?)').run(id,to,subject,body,provider,now(),'sent',tracking?1:0);
  addEvent.run(id,'sent',now(),'Accepted by configured SMTP server',0);
  res.json({ok:true,id});
 } catch(e){res.status(502).json({error:'The configured mail server rejected or could not send the message.',detail:e.message});}
});
const gif=Buffer.from('R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=','base64');
app.get('/t/:id.gif',(req,res)=>{
 const m=getMessage.get(req.params.id);
 if(m&&m.tracking) addEvent.run(m.id,'pixel_open',now(),'Tracking image requested; may be a proxy, cache or automated scanner.',0);
 res.set({'Content-Type':'image/gif','Cache-Control':'no-store, no-cache, must-revalidate, private','Pragma':'no-cache'}).send(gif);
});
app.post('/api/demo',(_req,res)=>{
 const id=crypto.randomUUID(); const sent=new Date(Date.now()-3*3600000).toISOString();
 db.prepare('INSERT INTO messages(id,recipient,subject,body,provider,sent_at,status,tracking) VALUES(?,?,?,?,?,?,?,?)').run(id,'sample@example.com','Project proposal and next steps','Hello, here is the proposal for your review.','Demo',sent,'sent',1);
 addEvent.run(id,'sent',sent,'Sample activity only',0); addEvent.run(id,'pixel_open',new Date(Date.now()-2*3600000).toISOString(),'Sample open signal; not a real recipient event.',0);
 res.json({ok:true});
});
app.delete('/api/messages/:id', (req,res)=>{db.prepare('DELETE FROM events WHERE message_id=?').run(req.params.id);db.prepare('DELETE FROM messages WHERE id=?').run(req.params.id);res.json({ok:true});});
app.get('*',(_req,res)=>res.sendFile(path.join(__dirname,'public','index.html')));
app.listen(port,()=>console.log(`AI Email Tracking Pro Max listening on ${port}`));
