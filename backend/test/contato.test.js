import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import api from '../api/contato.js';

const ORIGIN = 'https://gustavoojacob.github.io';
const valid = { nome: 'Ana', email: 'ana@example.com', assunto: 'Vaga', mensagem: 'Olá!\nTudo bem?' };
let sent;
let ipCounter = 0;

// Cada chamada usa um IP novo, a não ser que o teste escolha um
function send(body, { method = 'POST', origin = ORIGIN, ip = `10.0.0.${++ipCounter}` } = {}) {
    const headers = { 'x-forwarded-for': ip };
    if (origin) headers.origin = origin;
    const hasBody = method === 'POST';
    return api.fetch(new Request('https://api.test/api/contato', {
        method,
        headers,
        body: hasBody ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined
    }));
}

function mockResend(implementation = async () => Response.json({ id: '1' })) {
    mock.method(globalThis, 'fetch', async (url, options) => {
        sent.push({ url, options, body: JSON.parse(options.body) });
        return implementation();
    });
}

beforeEach(() => {
    sent = [];
    process.env.RESEND_API_KEY = 'chave-de-teste';
    process.env.CONTACT_EMAIL = 'destino@example.com';
    mock.method(console, 'error', () => {});
    mockResend();
});

afterEach(() => mock.restoreAll());

test('envia a mensagem válida com resposta para quem escreveu', async () => {
    const response = await send(valid);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { success: true });
    assert.equal(response.headers.get('access-control-allow-origin'), ORIGIN);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].url, 'https://api.resend.com/emails');
    assert.deepEqual(sent[0].body.to, ['destino@example.com']);
    assert.equal(sent[0].body.reply_to, 'ana@example.com');
    assert.equal(sent[0].body.subject, '[Portfólio] Vaga');
    assert.match(sent[0].body.text, /Olá!\nTudo bem\?/);
});

test('responde ao preflight do navegador', async () => {
    const response = await send(null, { method: 'OPTIONS' });
    assert.equal(response.status, 204);
    assert.equal(response.headers.get('access-control-allow-headers'), 'Content-Type');
});

test('recusa outros sites e chamadas sem origem', async () => {
    for (const origin of ['https://site-estranho.com', null]) {
        const response = await send(valid, { origin });
        assert.equal(response.status, 403);
        assert.equal(response.headers.get('access-control-allow-origin'), null);
    }
    assert.equal(sent.length, 0);
});

test('recusa outros métodos', async () => {
    assert.equal((await send(null, { method: 'GET' })).status, 405);
});

test('aponta todos os campos vazios', async () => {
    const response = await send({ nome: '   ' });
    assert.equal(response.status, 422);
    assert.deepEqual(Object.keys((await response.json()).errors), ['nome', 'email', 'assunto', 'mensagem']);
    assert.equal(sent.length, 0);
});

test('recusa e-mails inválidos', async () => {
    for (const email of ['ana', 'ana@site', 'a b@site.com', 'a@x.com,b@y.com', 'Ana <a@x.com>']) {
        assert.equal((await send({ ...valid, email })).status, 422, email);
    }
});

test('respeita o limite exato de caracteres', async () => {
    assert.equal((await send({ ...valid, mensagem: 'a'.repeat(5000) })).status, 200);
    assert.equal((await send({ ...valid, mensagem: 'a'.repeat(5001) })).status, 422);
});

test('remove quebras de linha do assunto', async () => {
    await send({ ...valid, assunto: 'Vaga\r\nBcc: x@y.com' });
    assert.equal(sent[0].body.subject, '[Portfólio] Vaga Bcc: x@y.com');
});

test('recusa JSON inválido e corpo grande demais', async () => {
    for (const body of ['{quebrado', 'null', '"texto"']) assert.equal((await send(body)).status, 400, body);
    assert.equal((await send('a'.repeat(10_001))).status, 413);
});

test('ignora robôs que preenchem o campo escondido', async () => {
    const response = await send({ ...valid, website: 'http://spam.com' });
    assert.equal(response.status, 200);
    assert.equal(sent.length, 0);
});

test('bloqueia a sexta mensagem do mesmo IP e libera depois de 10 minutos', async () => {
    const start = Date.now();
    const clock = mock.method(Date, 'now', () => start);
    for (let i = 0; i < 5; i++) assert.equal((await send(valid, { ip: '1.1.1.1' })).status, 200);
    assert.equal((await send(valid, { ip: '1.1.1.1' })).status, 429);
    assert.equal((await send(valid, { ip: '2.2.2.2' })).status, 200);
    clock.mock.mockImplementation(() => start + 10 * 60 * 1000);
    assert.equal((await send(valid, { ip: '1.1.1.1' })).status, 200);
});

test('avisa quando o Resend falha, sem expor detalhes', async () => {
    const failures = [
        async () => new Response('segredo interno', { status: 403 }),
        async () => { throw new Error('segredo interno'); }
    ];
    for (const failure of failures) {
        globalThis.fetch.mock.restore();
        mockResend(failure);
        const response = await send(valid);
        assert.equal(response.status, 502);
        assert.doesNotMatch(await response.text(), /segredo/);
    }
});

test('avisa quando falta configuração', async () => {
    delete process.env.RESEND_API_KEY;
    assert.equal((await send(valid)).status, 500);
    assert.equal(sent.length, 0);
});
