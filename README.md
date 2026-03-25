# Studio Lima Hair

Projeto full stack pronto para apresentacao comercial e operacao local:

- Landing page premium, mobile-first e focada em conversao
- Navegacao responsiva com menu hamburguer, CTA fixa no mobile e botao flutuante de WhatsApp
- Agendamento inteligente com horarios livres, duracao automatica e bloqueio de conflitos
- Assistente de atendimento no site que monta o link do WhatsApp com servico, data e horario
- Galeria antes/depois com slider interativo por categoria
- Simulador de visual, secao de videos, mapa integrado e promocoes com urgencia
- CTA direto para WhatsApp com mensagem pronta
- Captacao de leads integrada ao CRM
- CRM com clientes, agenda, fidelidade, historico, observacoes e status
- Backend Node.js sem dependencias externas e banco SQLite
- Headers de seguranca, CSRF, cookies `HttpOnly`, sanitizacao e validacoes

## Como executar

### Opcao recomendada neste Windows / OneDrive

Use o launcher abaixo, que cria uma copia temporaria segura para o Node executar sem o bloqueio de caminho do OneDrive:

```powershell
.\start.cmd
```

Depois abra:

- Landing page: [http://localhost:3000](http://localhost:3000)
- CRM: [http://localhost:3000/crm](http://localhost:3000/crm)

### Credenciais padrao do CRM

- Usuario: `girlene`
- Senha: `TroqueEssaSenhaAgora_2026!`

Troque antes de publicar. Voce pode sobrescrever com:

```powershell
$env:ADMIN_USERNAME="seu-usuario"
$env:ADMIN_PASSWORD="sua-senha-forte"
.\start.cmd
```

## Estrutura

```text
public/
  assets/
    crm.css
    styles.css
    images/
    js/
server/
  config.js
  index.js
  lib/
data/
start.cmd
README.md
```

## Stack

- Frontend: HTML, CSS e JavaScript moderno
- Backend: Node.js nativo com servidor HTTP proprio
- Banco: SQLite via `node:sqlite`

## Observacoes de producao

- Ajuste `ADMIN_USERNAME` e `ADMIN_PASSWORD`
- Publique atras de HTTPS para ativar HSTS e a politica CSP completa
- Defina `BASE_URL` se quiser fixar a URL canonica usada por `robots.txt` e `sitemap.xml`; sem isso, o servidor gera os links com base no host da requisicao
- Se mover o projeto para uma pasta fora do OneDrive, tambem pode iniciar direto com `node server/index.js`

## Conteudo de negocio

- Dados confirmados usados: nome do salao, Girlene, Narandiba - SP, WhatsApp e Facebook
- O ambiente nao permitiu ler o conteudo da pagina do Facebook informada; por isso o texto institucional e os servicos complementares foram criados com coerencia comercial e foco profissional, sem incluir dados pessoais
