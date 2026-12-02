-- TEMPORADA DO TIME (card do Painel): gols marcados, gols sofridos, vitórias e aproveitamento na competição com jogos mais recente,
-- lidos das classificações que o site já guarda. Ignora temporada futura ainda sem jogo. Qualquer pessoa pode ler (são dados públicos de tabela).
CREATE OR REPLACE FUNCTION public.temporada_do_time(p_team integer)
RETURNS json
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT row_to_json(t)
  FROM (
    SELECT c.league_name AS liga,
           c.season AS temporada,
           (r -> 'all' ->> 'played')::int AS jogos,
           (r -> 'all' ->> 'win')::int AS vitorias,
           (r -> 'all' -> 'goals' ->> 'for')::int AS gols_pro,
           (r -> 'all' -> 'goals' ->> 'against')::int AS gols_contra,
           (r ->> 'points')::int AS pontos
    FROM public.competition_standings_cache c,
         LATERAL jsonb_path_query(c.standings_json::jsonb, '$.** ? (@.team.id == $tid)', jsonb_build_object('tid', p_team)) AS r
    WHERE p_team IS NOT NULL AND COALESCE((r -> 'all' ->> 'played')::int, 0) > 0
    ORDER BY c.season DESC, (r -> 'all' ->> 'played')::int DESC
    LIMIT 1
  ) t;
$$;
REVOKE ALL ON FUNCTION public.temporada_do_time(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.temporada_do_time(integer) TO anon, authenticated;
NOTIFY pgrst, 'reload schema';
