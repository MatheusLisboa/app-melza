-- Melza 014 — endurecimento de RLS
--
-- Corrige:
-- 1) workspace_members_insert aceitava qualquer linha com user_id = auth.uid():
--    quem soubesse o UUID de um workspace podia se inserir nele (inclusive
--    como owner) e ler todas as finanças. O app só cria memberships via RPCs
--    SECURITY DEFINER (create_*_workspace*, accept_workspace_invite), que
--    ignoram RLS — então INSERT direto passa a ser negado.
-- 2) workspaces_update permitia a qualquer membro renomear / trocar o tipo
--    do workspace. Agora só owner.
-- 3) seed_default_categories(uuid) estava liberada para authenticated e
--    inseria categorias em qualquer workspace. Só as RPCs internas a usam.
-- 4) workspace_invites_update: só owner pode revogar / alterar convites.

-- 1) Members: sem INSERT direto
DROP POLICY IF EXISTS workspace_members_insert ON workspace_members;
-- Sem policy de INSERT + RLS ligado = INSERT negado para anon/authenticated.

-- 2) Workspaces: UPDATE só owner
DROP POLICY IF EXISTS workspaces_update ON workspaces;
CREATE POLICY workspaces_update ON workspaces FOR UPDATE
  USING (is_workspace_owner(id))
  WITH CHECK (is_workspace_owner(id));

-- 3) Categorias padrão: só via RPCs internas
REVOKE EXECUTE ON FUNCTION public.seed_default_categories(UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.seed_default_categories(UUID) FROM anon;
REVOKE EXECUTE ON FUNCTION public.seed_default_categories(UUID) FROM authenticated;

-- 4) Invites: UPDATE só owner (aceite usa accept_workspace_invite, DEFINER)
DROP POLICY IF EXISTS workspace_invites_update ON workspace_invites;
CREATE POLICY workspace_invites_update ON workspace_invites FOR UPDATE
  USING (is_workspace_owner(workspace_id))
  WITH CHECK (is_workspace_owner(workspace_id));
