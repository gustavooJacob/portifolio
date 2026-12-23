const ALLOWED_ORIGINS = ['https://gustavoojacob.github.io'];
const MAX_BODY_LENGTH = 10_000;
const RESEND_TIMEOUT_MS = 8_000;

// Limite por IP. Fica na memória da função, então é uma barreira simples:
// a contagem recomeça quando a Vercel cria outra instância.
const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const attempts = new Map();

const FIELDS = {
    nome: { label: 'Nome', max: 100 },
    email: { label: 'Email', max: 254 },
    assunto: { label: 'Assunto', max: 150 },
    mensagem: { label: 'Mensagem', max: 5000 }
};

function reply(status, body, origin) {
    const headers = { 'Cache-Control': 'no-store', 'Vary': 'Origin' };
    if (origin) {
        headers['Access-Control-Allow-Origin'] = origin;
        headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
        headers['Access-Control-Allow-Headers'] = 'Content-Type';
    }
    return body ? Response.json(body, { status, headers }) : new Response(null, { status, headers });
}

function isRateLimited(ip, now = Date.now()) {
    for (const [key, times] of attempts) {
        const recent = times.filter(time => now - time < RATE_WINDOW_MS);
        if (recent.length) attempts.set(key, recent);
        else attempts.delete(key);
    }

    const times = attempts.get(ip) ?? [];
    if (times.length >= RATE_LIMIT) return true;
    attempts.set(ip, [...times, now]);
    return false;
}

function validate(data) {
    const values = {};
    const errors = {};

    for (const [name, { label, max }] of Object.entries(FIELDS)) {
        let value = typeof data[name] === 'string' ? data[name].trim() : '';
        // Só a mensagem pode ter mais de uma linha
        if (name !== 'mensagem') value = value.replace(/\s+/g, ' ');

        if (!value) errors[name] = `${label} é um campo obrigatório`;
        else if (value.length > max) errors[name] = `${label} deve ter no máximo ${max} caracteres`;
        values[name] = value;
    }

    if (!errors.email && !/^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(values.email)) {
        errors.email = 'Email inválido';
    }

    return { values, errors };
}

function sendEmail({ nome, email, assunto, mensagem }) {
    return fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
            'User-Agent': 'portfolio-contato-api/1.0'
        },
        body: JSON.stringify({
            from: 'Portfólio <onboarding@resend.dev>',
            to: [process.env.CONTACT_EMAIL],
            reply_to: email,
            subject: `[Portfólio] ${assunto}`,
            text: `Nome: ${nome}\nEmail: ${email}\nAssunto: ${assunto}\n\n${mensagem}`
        }),
        signal: AbortSignal.timeout(RESEND_TIMEOUT_MS)
    });
}

async function handle(request) {
    const origin = request.headers.get('origin');
    if (!ALLOWED_ORIGINS.includes(origin)) {
        return reply(403, { success: false, message: 'Origem não permitida' });
    }

    if (request.method === 'OPTIONS') return reply(204, null, origin);
    if (request.method !== 'POST') {
        return reply(405, { success: false, message: 'Método não permitido' }, origin);
    }

    const body = await request.text();
    if (body.length > MAX_BODY_LENGTH) {
        return reply(413, { success: false, message: 'Mensagem muito grande' }, origin);
    }

    let data;
    try {
        data = JSON.parse(body);
    } catch {
        data = null;
    }
    if (!data || typeof data !== 'object') {
        return reply(400, { success: false, message: 'JSON inválido' }, origin);
    }

    // Campo escondido no site: só robôs preenchem. Responde sucesso para não dar pista.
    if (data.website) return reply(200, { success: true }, origin);

    const { values, errors } = validate(data);
    if (Object.keys(errors).length) {
        return reply(422, { success: false, message: 'Confira os campos', errors }, origin);
    }

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'desconhecido';
    if (isRateLimited(ip)) {
        return reply(429, { success: false, message: 'Muitas mensagens seguidas. Tente mais tarde.' }, origin);
    }

    if (!process.env.RESEND_API_KEY || !process.env.CONTACT_EMAIL) {
        console.error('Faltam as variáveis RESEND_API_KEY e/ou CONTACT_EMAIL');
        return reply(500, { success: false, message: 'Serviço não configurado' }, origin);
    }

    try {
        const response = await sendEmail(values);
        if (!response.ok) throw new Error(`Resend ${response.status}: ${await response.text()}`);
    } catch (error) {
        console.error('Falha ao enviar o e-mail:', error.message);
        return reply(502, { success: false, message: 'Não foi possível enviar a mensagem' }, origin);
    }

    return reply(200, { success: true }, origin);
}

export default { fetch: handle };
