# Como colocar o app no ar

## 1. Banco de dados (Supabase)
1. Crie uma conta em supabase.com e um projeto novo.
2. Abra **SQL Editor**, cole todo o `banco.sql` e clique em **Run**.
3. Em **Authentication**, nas opções do login por e-mail, desative **Confirm email**.
4. Copie a **Project URL** e a chave **publishable** (ou **anon**) para dentro das aspas em `config.js`.
   Nunca use a chave **secret/service_role**.

## 2. Publicar (GitHub Pages)
1. Crie uma conta em github.com e um repositório **público** (ex.: `manutencao`).
2. **Add file > Upload files**: envie os arquivos da pasta (soltos, não o ZIP) e clique em **Commit changes**.
3. **Settings > Pages**: em Source, escolha **Deploy from a branch**, branch `main`, pasta `/ (root)`, e **Save**.
4. Em alguns minutos aparece o link `https://SEU-USUARIO.github.io/manutencao/`.

## 3. Liberar usuários
Cada pessoa toca em **Criar conta**. Depois, no Supabase: **Table Editor > perfis**, mude `aprovado` para `true` (comece pela sua conta).

## 4. Instalar no celular
- Android (Chrome): menu ⋮ > **Instalar app** ou **Adicionar à tela inicial**.
- iPhone (Safari): **Compartilhar > Adicionar à Tela de Início**.

## 5. Trazer os dados antigos
No app antigo, baixe o backup JSON. No novo, restaure em **Base de referências**. A restauração substitui o que estiver no banco.
