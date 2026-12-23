# API de contato do portfólio

Função serverless que recebe o formulário de contato do [portfólio](https://gustavoojacob.github.io/portifolio/) e envia a mensagem por e-mail com o [Resend](https://resend.com). Feita em Node.js, sem dependências, para rodar na [Vercel](https://vercel.com).

## O que ela faz

- Aceita chamadas apenas do site do portfólio (CORS e checagem de origem)
- Valida os campos e limita o tamanho de cada um
- Descarta robôs com um campo escondido (honeypot)
- Limita a 5 mensagens a cada 10 minutos por IP (em memória, por instância)
- Envia o e-mail com "responder para" apontando para quem escreveu

## Uso

`POST /api/contato` com JSON:

```json
{ "nome": "Ana", "email": "ana@example.com", "assunto": "Vaga", "mensagem": "Olá!" }
```

| Status | Significado |
|---|---|
| 200 | Mensagem enviada |
| 400 / 413 | JSON inválido / corpo grande demais |
| 403 | Origem não permitida |
| 405 | Método não permitido |
| 422 | Campos inválidos (detalhes em `errors`) |
| 429 | Muitas mensagens seguidas |
| 500 / 502 | Falta configuração / falha no envio do e-mail |

## Testes

```
cd backend
npm test
```

## Publicação

1. Crie uma conta no Resend **com o e-mail que vai receber as mensagens**. Sem domínio próprio, o Resend só entrega nesse endereço.
2. Em *API Keys*, crie uma chave com a permissão *Sending access*.
3. Na Vercel, importe este repositório e escolha `backend` em *Root Directory*.
4. Em *Environment Variables*, preencha `RESEND_API_KEY` e `CONTACT_EMAIL`.
5. Publique. O endereço da API será `https://SEU-PROJETO.vercel.app/api/contato`.
