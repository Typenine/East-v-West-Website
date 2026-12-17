// Public application verification configuration; no Discord OAuth or bot secrets.
const appId='1467595700689703012';
const publicKey='b1829b466bfc28331b9f17f3b85f21934aff6f19f2aeeca32266f0953ed9ebd4';
const guilds=new Set(['1060344190095069249','1199011942854049956']);
const hosts=new Set(['319255380074954753']);
const snowflake=(value:unknown):value is string=>typeof value==='string'&&/^\d{16,22}$/.test(value);
export async function verifyMeetingHost(headers:Headers, now=Math.floor(Date.now()/1000)):Promise<boolean>{
  try{
    const signature=headers.get('X-Signature-Ed25519'),timestamp=headers.get('X-Signature-Timestamp'),payload=headers.get('X-Discord-Proxy-Payload');
    if(!signature||!timestamp||!payload||signature.length>128||payload.length>8192)return false;
    const bytes=Uint8Array.from(Buffer.from(payload,'base64'));
    const sig=Uint8Array.from(Buffer.from(signature,'base64'));
    if(sig.length!==64)return false;
    const key=await crypto.subtle.importKey('raw',Uint8Array.from(Buffer.from(publicKey,'hex')),{name:'Ed25519'},false,['verify']);
    if(!await crypto.subtle.verify('Ed25519',key,sig,bytes))return false;
    const p=JSON.parse(new TextDecoder().decode(bytes));
    return Number.isInteger(p.created_at)&&Number.isInteger(p.expires_at)&&String(p.created_at)===timestamp
      &&p.created_at<=now+60&&p.expires_at>now&&p.expires_at>p.created_at&&p.expires_at-p.created_at<=43200
      &&p.application_id===appId&&snowflake(p.user_id)&&hosts.has(p.user_id)
      &&snowflake(p.guild_id)&&guilds.has(p.guild_id)&&snowflake(p.channel_id);
  }catch{return false;}
}
