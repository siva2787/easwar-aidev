const ALLOWED = (Deno.env.get('ALLOWED_ORIGINS') ?? 'https://easwar-dev.vercel.app,http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

const esc = (s: string) =>
    s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

const cors = (origin: string | null) => ({
    'Access-Control-Allow-Origin': origin && ALLOWED.includes(origin) ? origin : ALLOWED[0],
    'Access-Control-Allow-Headers': 'content-type, authorization, apikey, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
});

const json = (body: unknown, status: number, origin: string | null) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors(origin), 'Content-Type': 'application/json' } });

const hits = new Map<string, number[]>();
let globalHits: number[] = [];
const WINDOW = 10 * 60_000;
const PER_IP = 3;
const GLOBAL_PER_HOUR = 30;

const limited = (ip: string) => {
    const now = Date.now();
    globalHits = globalHits.filter((t) => now - t < 3_600_000);
    const mine = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW);
    if (hits.size > 5000) hits.clear();
    if (mine.length >= PER_IP || globalHits.length >= GLOBAL_PER_HOUR) {
        hits.set(ip, mine);
        return true;
    }
    mine.push(now);
    globalHits.push(now);
    hits.set(ip, mine);
    return false;
};

Deno.serve(async (req) => {
    const origin = req.headers.get('origin');
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) });
    if (req.method !== 'POST') return json({ success: false, message: 'Method not allowed.' }, 405, origin);

    const ip = (req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for') ?? 'unknown').split(',')[0].trim();
    if (limited(ip)) return json({ success: false, message: 'Too many messages. Please try again later.' }, 429, origin);

    let b: Record<string, unknown>;
    try {
        b = await req.json();
    } catch {
        return json({ success: false, message: 'Invalid request.' }, 400, origin);
    }

    const name = String(b.name ?? '').trim();
    const email = String(b.email ?? '').trim();
    const message = String(b.message ?? '').trim();
    const subject = String(b.subject ?? 'Portfolio inquiry').trim().slice(0, 120) || 'Portfolio inquiry';

    if (String(b.honeypot ?? '')) return json({ success: true, message: 'Thanks!' }, 200, origin);

    if (name.length < 2 || name.length > 80) return json({ success: false, message: 'Please enter a valid name.' }, 400, origin);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 120)
        return json({ success: false, message: 'Please enter a valid email address.' }, 400, origin);
    if (message.length < 10 || message.length > 3000)
        return json({ success: false, message: 'Message must be 10–3000 characters.' }, 400, origin);

    const key = Deno.env.get('RESEND_API_KEY');
    const to = Deno.env.get('CONTACT_TO_EMAIL');
    if (!key || !to) return json({ success: false, message: 'Email delivery is not configured.' }, 503, origin);

    const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
            from: Deno.env.get('CONTACT_FROM_EMAIL') ?? 'Portfolio <onboarding@resend.dev>',
            to: [to],
            reply_to: email,
            subject: `[Portfolio] ${subject}`,
            html: `<p><b>${esc(name)}</b> &lt;${esc(email)}&gt;</p><p>${esc(message).replace(/\n/g, '<br>')}</p>`,
        }),
    });

    if (!res.ok) {
        console.error('[contact] resend', res.status, await res.text());
        return json({ success: false, message: 'Your message could not be delivered right now.' }, 502, origin);
    }
    return json({ success: true, message: 'Thank you! Your message has been sent.' }, 200, origin);
});