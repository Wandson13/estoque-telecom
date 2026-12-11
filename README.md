# Estoque por Foto

Controle de estoque de equipamentos de telecomunicações. Tire a foto da etiqueta, confira os dados e salve.
Site estático (GitHub Pages) com banco e login no Supabase.

## Arquivos

- `index.html`: o aplicativo inteiro.
- `config.js`: endereço e chave pública do Supabase.
- `supabase/schema.sql`: tabelas, regras de acesso (RLS) e função de entrada.
- `supabase/functions/ler-etiqueta/`: função que lê a etiqueta com IA.

## Como funciona o acesso

- Todo mundo precisa entrar com e-mail e senha.
- A primeira conta que entrar vira administradora.
- O administrador libera os outros e-mails pelo botão **Equipe**.
- Sem estar na lista, a pessoa não vê nem altera o estoque.

## Configuração

1. No Supabase, rode `supabase/schema.sql`.
2. Preencha `url` e `key` em `config.js` com o endereço do projeto e a chave publishable.
3. Em Authentication > URL Configuration, coloque o endereço do GitHub Pages em **Site URL**.
4. No GitHub, em Settings > Pages, publique a branch `main` na pasta raiz.

## Leitura por IA (opcional)

1. Publique a função `ler-etiqueta`.
2. Crie o segredo `ANTHROPIC_API_KEY` com uma chave da API da Anthropic.
3. Opcional: `ANTHROPIC_MODEL` para trocar o modelo.

Sem a chave, o site funciona normalmente e os campos são preenchidos à mão.
