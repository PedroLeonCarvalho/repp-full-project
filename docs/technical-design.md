# REPP --- Technical Design

## 1. Objetivo deste documento

Este documento descreve como os requisitos definidos em
`product-spec.md` serão implementados tecnicamente.

O REPP seguirá inicialmente uma arquitetura monolítica modular
utilizando Next.js, mantendo frontend e backend no mesmo projeto.

A arquitetura deverá priorizar simplicidade, separação de
responsabilidades, TypeScript strict, baixo acoplamento, facilidade de
evolução, abordagem mobile-first, funcionamento como PWA (seção 16) e
ausência de abstrações prematuras.

## 2. Stack técnica

-   Next.js
-   React
-   TypeScript
-   Next.js App Router
-   PostgreSQL hospedado no Neon
-   Drizzle ORM
-   Zod
-   Tailwind CSS
-   shadcn/ui quando apropriado
-   Vercel
-   Git/GitHub
-   `jose` (JWT) e `bcryptjs` (hash de senha) para autenticação
-   Resend, via API REST sem SDK, para e-mails transacionais
-   LRCLIB, via `LyricsService`/`ILyricsProvider`, para busca de letras
-   Service worker próprio, sem biblioteca de PWA (seção 16)

## 3. Visão geral da arquitetura

O REPP será inicialmente uma aplicação web full-stack dentro de um único
projeto Next.js.

``` text
Browser
   |
   v
Next.js / Vercel
   |
   +-- React UI
   +-- Server-side application logic
   +-- Domain / business rules
   +-- Data access
   |
   v
Drizzle ORM
   |
   v
PostgreSQL / Neon
```

O frontend nunca deverá acessar diretamente o PostgreSQL. O acesso aos
dados deverá ocorrer através de código executado no servidor.

## 4. Organização de responsabilidades

### 4.1 Presentation Layer

Responsável por páginas, componentes React, formulários, navegação,
feedback visual e estados específicos da interface.

### 4.2 Application Layer

Responsável por coordenar casos de uso como:

-   `createMusic`
-   `updateMusic`
-   `createConcert`
-   `duplicateConcert`
-   `addMusicToSetlist`
-   `removeMusicFromSetlist`
-   `reorderSetlist`
-   `generateContract`

### 4.3 Domain Layer

Responsável pelas regras de negócio.

Exemplos:

-   uma `Music` pertence ao acervo de um `Customer`;
-   um `Concert` pertence a um `Project`;
-   cada `Concert` possui um único setlist;
-   a ordem das músicas do setlist deve ser preservada;
-   `paymentStatus` deve aceitar somente estados válidos;
-   duplicação de `Concert` deve seguir regras explícitas.

As regras de negócio não deverão depender de componentes React.

### 4.4 Data Access Layer

Responsável pela persistência usando PostgreSQL, Neon, Drizzle ORM e
migrations.

## 5. Estrutura inicial de diretórios

A estrutura poderá evoluir durante o desenvolvimento.

``` text
app/
components/
features/
db/
lib/
types/
docs/
```

Novos diretórios deverão ser criados conforme as funcionalidades forem
implementadas, evitando estruturas vazias antecipadamente.

### 5.1 `app/`

Rotas, layouts, páginas, loading states, error boundaries e integração
das páginas com os casos de uso.

### 5.2 `components/`

Componentes React reutilizáveis.

### 5.3 `features/`

Módulos organizados por funcionalidade.

Exemplo:

``` text
features/
└── music/
    ├── actions/
    ├── services/
    ├── schemas/
    ├── queries/
    └── types/
```

Essas subpastas só deverão ser criadas quando houver código que
justifique sua existência.

### 5.4 `db/`

Conexão com Neon, schemas Drizzle, migrations e infraestrutura de
persistência.

### 5.5 `lib/`

Código técnico compartilhado que não pertença claramente a uma feature:
`rate-limit.ts` (limitador por janela fixa no Postgres), `email.ts`,
`whatsapp.ts`, `request-ip.ts`, `date-utils.ts`, `lyrics/` (provedores de
letras) e `offline/` (snapshots e cache de PDFs, seção 16).

## 6. Modelo de domínio inicial

### 6.1 Customer

Relacionamentos principais:

``` text
Customer
   +-- 1:N --> Project
   +-- 1:N --> Music
   +-- 1:N --> Contractor
   +-- 1:N --> AccompanyingMusician
```

### 6.2 Project

Representa um projeto artístico.

``` text
Customer
   |
   +-- Project
          |
          +-- 1:N --> Concert
```

Uma `Music` poderá estar associada a múltiplos `Project`, caracterizando
relação N:N.

### 6.3 Music

Dados principais:

-   `id`
-   `customerId`
-   `title`
-   `artist`
-   `lyrics`
-   `chords`
-   `originalKey`
-   `preferredKey`
-   `studying` (boolean; substitui o antigo `skillLevel`)
-   `genres` (lista; a coluna `genre` permanece por compatibilidade)
-   `note`
-   `sheetMusicFileId` (referência a `sheet_music_files`; a coluna
    `sheet_music_file` é legada e não é mais usada)
-   `spotifyLink`

Tabela `customer_musics`. Há um índice único por
`(customer_id, lower(title), lower(artist))`: não existem músicas
duplicadas no mesmo acervo.

### 6.4 Concert

Dados principais:

-   `id`
-   `projectId`
-   `presentationDate`
-   `startTime`
-   `finishTime`
-   `durationInHours`
-   `totalBreakTime`
-   `contractorId`
-   `agreedFee`
-   `travelCost`
-   `paymentStatus`
-   `shareToken` e `isShareEnabled` (link público do setlist)
-   `originalConcertId` (rastreia a origem de uma cópia)

Cada `Concert` possui exatamente um setlist lógico.

### 6.5 Setlist e SetlistItem

Como cada `Concert` possui somente um setlist, não é necessário assumir
inicialmente uma entidade independente `Setlist` com identidade própria.

As músicas deverão ser representadas por itens que preservem a ordem:

``` text
Concert
   |
   | possui um setlist lógico
   v
SetlistItem
   |
   v
Music
```

**Implementado como cópia (copy-on-add):** o item do setlist é a própria
linha da tabela `setlist_music`, criada copiando uma linha de
`customer_musics` no momento em que a música é adicionada. Assim, editar
o acervo não altera apresentações já montadas e vice-versa.

`setlist_music` possui: `id`, `concertId`, `sourceCustomerMusicId`
(apenas rastreabilidade, `ON DELETE SET NULL`), `position`, `note`, os
mesmos campos de conteúdo da música (`title`, `artist`, `lyrics`,
`chords`, tons, `studying`, `genres`, `spotifyLink`,
`sheetMusicFileId`) e `isConcluded` (marcação "concluída", válida apenas
para aquela apresentação). Há índice em `(concertId, position)`.

A migração `0014_setlist_music_unique_song.sql` (uma música por
apresentação, por título + artista normalizados) está escrita, mas **ainda
não foi registrada no `_journal.json` nem aplicada**; só deve ser aplicada
depois de remover as duplicatas existentes. A regra equivalente na
aplicação usa `features/concert/utils/song-key.ts`.

As cópias de uma mesma partitura compartilham a mesma linha em
`sheet_music_files`.

### 6.6 Contractor

Representa a pessoa ou organização responsável pela contratação.

`Contractor` poderá estar associado a múltiplos `Concerts`.

### 6.7 AccompanyingMusician

Representa músicos acompanhantes cadastrados pelo `Customer`.

`Concert` e `AccompanyingMusician` possuirão relação N:N.

A relação entre `AccompanyingMusician` e `Music` também poderá ser N:N
para representar músicas conhecidas pelo músico.

### 6.8 Contract

Um `Contract` deverá estar relacionado a um `Concert`.

``` text
Concert
   |
   | 1:0..1
   v
Contract
```

Editar `contractText` não deverá alterar automaticamente os dados
originais do `Concert`.

## 7. Relações principais do banco

``` text
Customer
   |
   +------ Project
   |          |
   |          +------ Concert
   |                     |
   |                     +------ SetlistItem ------ Music
   |                     +------ Contract
   |                     +------ ConcertMusician ------ AccompanyingMusician
   |
   +------ Music
   +------ Contractor
   +------ AccompanyingMusician

Project
   |
   +------ ProjectMusic ------ Music
```

## 8. Validação

Zod deverá validar dados nas fronteiras de entrada.

``` text
Form
   |
   v
Zod validation
   |
   v
Application logic
   |
   v
Domain rules
   |
   v
Persistence
```

Validação de formato e regra de negócio não deverão ser tratadas como a
mesma responsabilidade.

## 9. Server Actions e Route Handlers

Server Actions poderão ser utilizadas para operações originadas
diretamente pela interface Next.js.

Route Handlers deverão ser utilizados quando houver necessidade real de
uma interface HTTP explícita.

Não criar uma REST API completa apenas por convenção se ainda não houver
consumidor externo.

## 10. Autenticação e autorização

Toda operação protegida deverá identificar o `Customer` autenticado.

Consultas e alterações deverão respeitar o proprietário do recurso.

Não confiar em `customerId` enviado pelo navegador como prova de
propriedade.

**Decisão (autenticação):** autenticação própria, sem biblioteca de
autenticação.

-   Senhas com `bcryptjs` (custo 12).
-   Sessão em JWT HS256 assinado com `jose`, guardado no cookie
    `repp_session` por 30 dias. O segredo vem de `AUTH_SECRET`.
-   `middleware.ts` redireciona para `/login` qualquer rota não pública
    sem sessão válida, e redireciona usuários autenticados que abrem
    `/login` ou `/register` para `/`. Rotas públicas (`PUBLIC_PATHS`):
    `/login`, `/register`, `/s` (setlist compartilhado),
    `/forgot-password`, `/reset-password`, `/offline` e `/share-target`.
    Arquivos (caminhos com `.`), `/_next` e `/api` não passam pelo gate;
    as rotas de `/api` fazem a própria verificação quando necessário.
-   Server Actions obtêm o usuário com `requireAuthCustomerId()` e nunca
    aceitam `customerId` do cliente.
-   Recuperação de senha por e-mail (Resend), com token em
    `password_reset_tokens`, resposta genérica para não revelar se o
    e-mail existe, e limitação de tentativas por `consumeRateLimit`
    (tabela `rate_limits`, funciona entre instâncias serverless).
-   Fora de produção, sem `RESEND_API_KEY`/`EMAIL_FROM`, o e-mail é
    escrito no console; em produção, a falta de configuração é erro.

Pendente: o Next 16 marca a convenção `middleware` como obsoleta em favor
de `proxy`; migrar quando oportuno.
## 11. Duplicação de Concert

A duplicação deverá ser um caso de uso explícito:

`duplicateConcert(concertId)`

A operação deverá validar propriedade, copiar somente os dados
permitidos e duplicar os `SetlistItems` quando aplicável.

Quando envolver múltiplas inserções relacionadas, deverá ocorrer de
forma transacional.

```{=html}
<!-- DECISÃO PENDENTE:
Definir quais campos serão copiados, especialmente data, horários, contractor,
agreedFee, travelCost, paymentStatus, músicos acompanhantes e contrato.
O Contract não deverá ser duplicado automaticamente sem regra explícita.
-->
```
## 12. Estratégia financeira futura

O MVP não possuirá módulo financeiro completo.

`Concert` deverá manter dados que permitam essa evolução:

-   `agreedFee`;
-   `travelCost`;
-   `paymentStatus`;
-   `presentationDate`.

Totais por período deverão inicialmente ser calculados e não persistidos
como campos derivados.

## 13. Arquivos e PDFs

`sheetMusicFile` e PDFs de contratos não deverão ser armazenados
diretamente como grandes blobs no PostgreSQL sem decisão técnica
específica.

O banco poderá armazenar referências e metadados de arquivos mantidos em
serviço apropriado.

**Decisão (armazenamento de partituras):** os bytes dos PDFs são armazenados no
PostgreSQL, na tabela `sheet_music_files` (`bytea`, limite de 4 MB por arquivo, por
causa do limite de corpo de requisição de ~4,5 MB da Vercel). `customer_musics` e
`setlist_music` referenciam o arquivo por `sheet_music_file_id`; cópias do setlist
compartilham a mesma linha. Os PDFs são servidos por `GET /api/sheet-music/[id]`
com `Cache-Control: public, max-age=31536000, immutable` e ETag (sha256). Como o id é
o próprio "version" (substituir o PDF cria um novo id), não há query de versão.
Acesso público por id não adivinhável. Arquivos órfãos (não referenciados e com mais
de 36 h) são removidos pelo cron `/api/cron/cleanup-sheet-music`, protegido por
`CRON_SECRET`.

Essa mesma rota, por ser imutável e identificada por id, é a base do
cache offline (seção 16). PDFs recebidos pelo Share Target entram pelo
mesmo serviço de upload (`uploadSheetMusicFile`).

Pendente: as colunas legadas `sheet_music_file` (em `customer_musics` e
`setlist_music`) podem ser removidas em uma migração futura.
## 14. Geração de contratos

A geração deverá separar:

1.  dados estruturados do `Concert`;
2.  dados do `Contractor`;
3.  template;
4.  `contractText`;
5.  geração do PDF.

``` text
Concert + Contractor
        |
        v
Contract Template
        |
        v
contractText
        |
        v
edição
        |
        v
PDF
```

## 15. Mobile-first

A interface deverá ser projetada inicialmente para smartphones.

Prioridades:

-   controles adequados ao toque;
-   evitar ações dependentes de hover;
-   poucos cliques/toques;
-   listas legíveis;
-   navegação simples;
-   letras adequadas para leitura durante apresentações;
-   responsividade para telas maiores;
-   respeito às áreas seguras de aparelhos com notch (seção 16.10).

## 16. PWA e funcionamento offline

O REPP é uma PWA instalável que usa o mesmo código e a mesma implantação
da versão web. Nenhuma dependência foi adicionada: o service worker é
escrito à mão (`public/sw.js`, ~140 linhas) e o restante usa APIs do
navegador e recursos nativos do Next.js.

### 16.1 Arquivos

| Arquivo | Função |
|---|---|
| `app/manifest.ts` | Manifest (`name`, `short_name: "REPP"`, `display: standalone`, cores, ícones `any` e `maskable`, `share_target`). |
| `public/icons/*.png` | Ícones 192, 512, maskable 512 e `apple-touch-icon` 180. Gerados de `public/logo.svg` por `scripts/generate-pwa-icons.mjs` (usa o `sharp` que já acompanha o Next). Os PNGs são versionados. |
| `public/sw.js` | Service worker. |
| `app/offline/page.tsx` | Página estática de fallback, sem depender de JS. |
| `app/share-target/route.ts` | Recebe PDFs compartilhados (ver 16.5). |
| `components/pwa/pwa-provider.tsx` | Registra o worker, avisa de atualização, mostra o banner offline e limpa dados no `/login`. |
| `components/pwa/install-button.tsx` | Botão "Instalar app" (`beforeinstallprompt` + instruções para iOS). |
| `lib/offline/snapshot-store.ts` | Armazém chave/valor em IndexedDB (`repp-offline`). |
| `lib/offline/read-through.ts` | `readThrough(key, fetcher)`: executa uma Server Action de leitura e guarda o último resultado. |
| `lib/offline/pdf-cache.ts` | Acesso, pela página, ao cache de PDFs que o worker também lê. |
| `features/concert/components/offline-pdfs-button.tsx` | Botão "Disponibilizar offline". |

`app/layout.tsx` declara `appleWebApp` (capable, título, status bar
`black-translucent`), a meta `apple-mobile-web-app-capable` (o Next emite
apenas a versão nova, `mobile-web-app-capable`), `apple-touch-icon` e
`viewportFit: "cover"`.

### 16.2 Por que existem dois mecanismos de cache

As telas obtêm dados por **Server Actions**, que são requisições POST e
não podem ser armazenadas por um service worker. Por isso:

``` text
Casca da aplicação, JS/CSS, ícones, PDFs   -> service worker (Cache API)
Dados (músicas, projetos, shows, setlists) -> snapshots em IndexedDB, escritos pela página
```

O worker nunca intercepta Server Actions, `/api/*` (exceto partituras) nem
rotas de autenticação.

### 16.3 Service worker

Registrado como `/sw.js?v=<BUILD_ID>` com `updateViaCache: "none"`. Só é
registrado em produção, para não esconder alterações durante o
desenvolvimento.

| Requisição | Estratégia |
|---|---|
| `/_next/static/*`, `/icons/*` | cache-first no cache `repp-shell-<versão>` (arquivos com hash no nome). |
| `/api/sheet-music/<uuid>` | cache-first no cache `repp-pdfs`; só guarda respostas 200 com `Content-Type: application/pdf`; limite de 150 arquivos (descarta os mais antigos). |
| Navegação (`mode: navigate`) | network-first. A última resposta bem-sucedida de `/` (sem redirecionamento) é guardada e usada se não houver rede; senão serve `/offline`. |
| Demais | não tratadas. |

Como o id do PDF muda quando o arquivo é substituído, o cache de PDFs não
precisa de versão e não é apagado a cada deploy. Cabeçalhos `Range` são
ignorados: a entrada em cache é o arquivo inteiro.

Recursos carregados antes de o worker assumir o controle (primeira
visita) não estariam no cache; por isso a página envia ao worker, após o
registro, a lista de `/_next/static/*` já carregados (`CACHE_URLS`).

### 16.4 Versionamento e atualização

`next.config.ts` calcula um único id por deploy
(`VERCEL_GIT_COMMIT_SHA`, ou `local-<timestamp>`), usado como
`generateBuildId` e exposto como `NEXT_PUBLIC_BUILD_ID`. A URL do worker
muda a cada deploy, então o navegador instala o novo worker; no
`activate`, todos os caches exceto o atual e o de PDFs são apagados.

Na primeira instalação o worker ativa imediatamente. Em atualizações, ele
fica em espera e a interface mostra "Nova versão disponível — Atualizar";
ao confirmar, a página envia `SKIP_WAITING` e recarrega no
`controllerchange`. `/sw.js` é servido com
`Cache-Control: no-cache, no-store, must-revalidate`.

### 16.5 Snapshots de dados (somente leitura)

`readThrough` envolve as Server Actions de leitura: em caso de sucesso,
grava o resultado no IndexedDB (Dates são preservadas pelo structured
clone); se o navegador está offline ou a chamada falha por rede, devolve o
último snapshot. Erros do servidor (validação, autenticação) não são
mascarados. Sem snapshot, devolve o erro "Sem conexão e nenhum dado salvo
neste aparelho."

Chaves usadas: `musics:<filtros>`, `projects`,
`project-concerts:<projectId>`, `concert:<concertId>`. Consequência:
listas filtradas só funcionam offline para filtros já usados; a lista sem
filtros sempre funciona.

Escritas (criar, editar, reordenar etc.) não são enfileiradas: exigem
conexão.

### 16.6 "Disponibilizar offline"

Na página da apresentação, o botão baixa (via `fetch` + `Cache.put` no
cache `repp-pdfs`) as partituras do setlist que ainda não estão em cache,
mostra progresso e a contagem `X/Y`, e informa falhas parciais. A mesma
rota `/api/sheet-music/<id>` alimenta o worker e o botão.

### 16.7 Privacidade em aparelhos compartilhados

Chegar à página `/login` significa que não há usuário autenticado. Nessa
hora o `PwaProvider` apaga o IndexedDB e envia `CLEAR_USER_DATA` ao worker,
que remove o cache de PDFs e a cópia de `/` (que contém o nome artístico).
Não há ação de logout no cliente a ser interceptada: o logout é uma Server
Action com `redirect("/login")`.

### 16.8 Web Share Target

O manifest declara `share_target` (POST, `multipart/form-data`, campo
`file`, `application/pdf`/`.pdf`) apontando para `POST /share-target`.

O handler: (1) exige sessão; sem ela, responde 303 para `/login`; (2)
valida e grava o arquivo com `uploadSheetMusicFile` (mesmas regras do
upload normal: 4 MB, tipo e assinatura `%PDF`); (3) responde 303 para
`/?sharedPdf=<id>&sharedName=<nome>`, ou `/?shareError=<mensagem>`. Sempre
303, para o navegador seguir com GET.

`MusicView` lê esses parâmetros na montagem, limpa a URL e abre o
formulário "Nova música" com o PDF anexado (`MusicForm` recebe a prop
`sharedPdf`; o título é sugerido pelo nome do arquivo). Se o usuário
abandonar o formulário, o arquivo não referenciado é removido pelo cron de
órfãos (seção 13).

`/share-target` e `/offline` estão em `PUBLIC_PATHS` do middleware, porque
o POST não pode passar por um redirecionamento 307 para `/login`; o
próprio handler cuida da autenticação.

O Share Target só funciona com o app instalado em navegadores que o
suportam (Android/Chromium). Não existe no iOS/Safari.

### 16.9 Instalação

`InstallButton` aparece no cabeçalho só quando o navegador disparou
`beforeinstallprompt` ou o aparelho é iOS (onde mostra instruções
manuais), e nunca em modo `standalone`. Durante o SSR assume "já
instalado", para não haver flash em usuários desktop.

### 16.10 Áreas seguras e viewport

`viewportFit: "cover"` e `env(safe-area-inset-*)` aplicados ao cabeçalho
(`pt-[env(safe-area-inset-top)]`), à barra de abas fixa
(`top-[calc(3.5rem+env(safe-area-inset-top))]`), ao `body` (laterais e
base), ao banner offline e ao aviso de atualização. `maximumScale: 1` foi
removido do viewport para não bloquear o zoom (acessibilidade).

Pendente: modais e o modo de apresentação em tela cheia ainda não aplicam
as áreas seguras.

### 16.11 Limitações conhecidas

-   Modo offline somente leitura.
-   O HTML de `/` guardado só funciona offline se o aparelho já abriu o
    REPP online com o worker ativo; chunks carregados dinamicamente só
    ficam disponíveis depois de usados uma vez online.
-   Se o cookie de sessão não for enviado no POST do Share Target, o
    compartilhamento cai no `/login` (a validar em aparelho real).
-   O limite de 4 MB por PDF e o de ~4,5 MB de corpo da Vercel valem
    também para PDFs compartilhados.

## 17. Estratégia de desenvolvimento

As funcionalidades deverão ser implementadas verticalmente.

Exemplo para `Music`:

``` text
Database schema
      |
      v
validation
      |
      v
application logic
      |
      v
UI
      |
      v
tests
```

Evitar implementar antecipadamente toda a infraestrutura de todas as
entidades.

## 18. Qualidade e validação

Para mudanças significativas:

1.  compreender o requisito;
2.  inspecionar o código existente;
3.  identificar ambiguidades;
4.  apresentar plano curto;
5.  implementar somente o escopo aprovado;
6.  executar lint;
7.  executar build;
8.  executar testes relevantes;
9.  resumir arquivos alterados e decisões tomadas.

O código deverá manter TypeScript strict.

SOLID e orientação a objetos deverão ser utilizados quando melhorarem
efetivamente a separação de responsabilidades e a manutenção, evitando
abstrações desnecessárias.

## 19. Decisões técnicas pendentes

Antes ou durante a implementação das respectivas features, deverão ser
definidos:

Decididas (ver seções indicadas): autenticação (10), armazenamento de
partituras (13), `skillLevel` substituído por `studying`, `genres` como
lista, músicas duplicadas no acervo (índice único, 6.3) e cache/offline
(16).

Ainda em aberto:

-   aplicar a migração 0014 (unicidade da música por apresentação) após
    limpar duplicatas;
-   valores definitivos de `paymentStatus`;
-   campos copiados ao duplicar um `Concert`;
-   estratégia de geração de PDF de contratos e detalhes do template;
-   ícone definitivo do app (hoje reaproveita `logo.svg`);
-   suporte a escrita offline com sincronização, se for necessário;
-   áreas seguras em modais e no modo de apresentação;
-   migração de `middleware` para `proxy`;
-   remoção das colunas legadas `sheet_music_file`.
