-- Restore the existing scoring helper in the isolated staging database.
CREATE OR REPLACE FUNCTION public.nardino_v77_award(p_state jsonb, p_winner text, p_level integer, p_reason text, p_target integer, p_forfeit boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare
 s jsonb:=p_state; sw integer:=coalesce((s->>'scoreWhite')::integer,0);
 sb integer:=coalesce((s->>'scoreBlack')::integer,0);
 cube integer:=case when p_target<=1 or coalesce((s->>'crawfordThisGame')::boolean,false) then 1 else greatest(1,coalesce((s->>'cubeValue')::integer,1)) end;
 awarded integer; used boolean:=coalesce((s->>'crawfordUsed')::boolean,false);
 crawford boolean; game_no integer:=coalesce((s->>'gameNumber')::integer,1);
 summary jsonb;
begin
 if p_winner not in ('w','b') or p_level not between 1 and 3 then raise exception 'Invalid result';end if;
 awarded:=case when p_forfeit then 0 when p_target<=1 then 1 else cube*p_level end;
 if p_winner='w' then sw:=case when p_forfeit then greatest(sw,p_target) else sw+awarded end;
 else sb:=case when p_forfeit then greatest(sb,p_target) else sb+awarded end;end if;
 summary:=jsonb_build_object('winner',p_winner,'level',p_level,'points',awarded,
   'reason',p_reason,'game',game_no,'forfeit',p_forfeit);
 if sw>=p_target or sb>=p_target or p_forfeit then
  return s||jsonb_build_object('phase','finished','winner',p_winner,'matchFinished',true,
   'scoreWhite',sw,'scoreBlack',sb,'pendingOffer',null,'offerPausedAt',null,
   'lastGame',summary,'last','Match finished: '||p_reason,'undoStack','[]'::jsonb);
 end if;
 crawford:=p_target>1 and not used and (sw=p_target-1 or sb=p_target-1);
 return jsonb_build_object(
  'points','[-2,0,0,0,0,5,0,3,0,0,0,-5,5,0,0,0,-3,0,-5,0,0,0,0,2]'::jsonb,
  'barW',0,'barB',0,'offW',0,'offB',0,'phase','opening','turn',null,
  'remaining','[]'::jsonb,'dice','[]'::jsonb,'openingWhite',null,'openingBlack',null,
  'openingRule',coalesce(s->>'openingRule','higher'),
  'winner',null,'scoreWhite',sw,'scoreBlack',sb,'matchFinished',false,
  'gameNumber',game_no+1,'cubeValue',1,'cubeOwner',null,
  'crawfordThisGame',crawford,'crawfordUsed',used or crawford,
  'bankW',coalesce(s->'bankW','120'::jsonb),'bankB',coalesce(s->'bankB','120'::jsonb),
  'pendingOffer',null,'offerPausedAt',null,'undoStack','[]'::jsonb,
  'resignMinW',1,'resignMinB',1,'lastGame',summary,
  'last','Game '||(game_no)||' ended ('||p_reason||'). Roll to begin game '||(game_no+1)||'.');
end;$function$;

REVOKE EXECUTE ON FUNCTION public.nardino_v77_award(jsonb, text, integer, text, integer, boolean)
  FROM PUBLIC, anon, authenticated, service_role;
